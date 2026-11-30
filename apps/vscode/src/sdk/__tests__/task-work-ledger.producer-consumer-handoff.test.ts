/**
 * ACT-CLINEMM-TWL-REPAIRED-DOGFOOD-PACKAGING-01 (W1) — PRODUCER → CONSUMER WITNESS.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * `task-work-ledger.fresh-activation-discriminator.test.ts` proves the IDENTITY
 * BOUNDARY (the consumer) is correct, but it reaches it by calling
 * `registerTaskWorkLedgerObjective()` BY HAND. That bypasses the newly repaired
 * PRODUCER in `SdkTaskStartCoordinator.initTask`, so it cannot detect the
 * production regression the repair fixed (a fresh ACT start that never hands the
 * objective over leaves the ledger uninitialized, the tool unregistered and
 * completion permanently held).
 *
 * This witness exercises the ORDINARY FRESH-ACT PATH with nothing manufactured:
 *
 *   SdkTaskStartCoordinator.initTask(taskText)          <-- REAL coordinator
 *     → sessionConfigBuilder.build()                    (stub: allocates the id)
 *     → registerTaskWorkLedgerObjective(sessionId, ...) <-- the REAL producer
 *     → buildStartSessionInput()                        <-- REAL factory fn:
 *                                                            prompt === undefined
 *     → sessions.startNewSession(startInput)            (delegates to the host seam)
 *       → bootstrap.applyToStartSessionInput(startInput) <-- REAL
 *           VscodeSessionHost.prepareStartSessionInput
 *         → attachTaskWorkLedgerForStartedSession(...)   <-- the REAL consumer
 *         → createVscodeExtraTools(...)                  <-- the REAL tool surface
 *
 * The objective is NEVER registered by this test. The only stubs are the SDK
 * boundary (`ClineCore.create`, exactly as the existing host tests stub it) and
 * the coordinator's sibling collaborators (exactly as
 * `sdk-task-start-coordinator.test.ts` stubs them). No new runtime harness is
 * introduced and the bounded handoff is not redesigned.
 *
 * ABLATION (recorded in the ACT evidence): deleting ONLY the
 * `registerTaskWorkLedgerObjective(...)` call from
 * `sdk-task-start-coordinator.ts` makes this file fail — the consumer reaches
 * `requested_without_objective`, no durable ledger appears and the tool is not
 * registered. Restoring the call returns the file to GREEN.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { ClineCoreStartInput } from "@cline/core"
import { resolveSessionDataDir } from "@cline/shared/storage"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { StateManager } from "@/core/storage/StateManager"
import { buildStartSessionInput } from "../cline-session-factory"
import { SdkTaskStartCoordinator, type SdkTaskStartCoordinatorOptions } from "../sdk-task-start-coordinator"
import { TaskOperationFence } from "../task-operation-fence"
import {
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { twlInitializationMarkerPath, twlSnapshotPath } from "../task-work-ledger/snapshot-store"
import { VscodeSessionHost } from "../vscode-session-host"

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

/**
 * The REAL `ClineCore.create` is the SDK boundary this file does not own. It is
 * stubbed exactly as `vscode-session-host.test.ts` / the A2A production-shape
 * tests stub it, purely so `VscodeSessionHost.create()` can complete and hand
 * back the production `prepareStartSessionInput` lambda.
 */
const clineCore = vi.hoisted(() => {
	const state: { prepare?: () => Promise<{ applyToStartSessionInput: (input: unknown) => Promise<unknown> }> } = {}
	const fakeInner = {
		runtimeAddress: undefined,
		subscribe: () => () => {},
		start: async (input: { config: { sessionId: string } }) => ({ sessionId: input.config.sessionId }),
		stop: async () => undefined,
		dispose: async () => undefined,
		send: async () => undefined,
		updateSessionModel: async () => undefined,
		getAccumulatedUsage: async () => ({ usage: {} }),
		abort: async () => undefined,
		captureHostOwnershipFacts: () => null,
		get: () => undefined,
	}
	return {
		state,
		create: (options: { prepare?: () => Promise<never> }) => {
			if (options.prepare) state.prepare = options.prepare as never
			return Promise.resolve(fakeInner)
		},
		// Read through a call so TypeScript does not narrow the property to
		// `undefined` from the reset assignment in `beforeEach`.
		latestPrepare: () => state.prepare,
	}
})

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, ClineCore: { create: clineCore.create } }
})

vi.mock("@/services/logging/distinctId", () => ({ getDistinctId: () => "distinct-id" }))

// `prepareStartSessionInput` reads the authoritative mode from StateManager.
// Only the two readers it uses on this path are provided (the same shape the
// existing production-shape host tests provide). Mode "act" is what the
// ordinary fresh-ACT path reads.
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalStateKey: () => undefined,
			getGlobalSettingsKey: () => "act",
		}),
	},
}))

const SESSION_A = "twl-handoff-witness-session-a"
const SESSION_B = "twl-handoff-witness-session-b"
const OBJECTIVE_A = "Ship the deterministic amount parser with its contract documentation"
const OBJECTIVE_B = "Add the cross-session isolation control for the ledger handoff"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINE_SESSION_DATA_DIR: process.env.CLINE_SESSION_DATA_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

let root = ""
let workspace = ""
let startSeam: StartSeam | undefined

interface FreshActRun {
	allocatedSessionId: string
	/** The start input the coordinator BUILT (prompt must still be undefined). */
	startInput: ClineCoreStartInput
	/** The start input the PRODUCTION identity boundary returned. */
	prepared: ClineCoreStartInput
}

/**
 * Drive one ORDINARY fresh ACT start through the real coordinator and the real
 * host identity boundary. The only thing this helper supplies is the
 * collaborators the coordinator always receives from `SdkController`; the
 * objective handoff is produced by the coordinator itself.
 */
async function runFreshActStart(taskText: string, allocatedSessionId: string): Promise<FreshActRun> {
	let startInput: ClineCoreStartInput | undefined
	let prepared: ClineCoreStartInput | undefined
	const sdkHost = { send: vi.fn() }

	const options = {
		stateManager: { getGlobalSettingsKey: vi.fn(() => "act") } as unknown as StateManager,
		sessions: {
			startNewSession: vi.fn(async (input: ClineCoreStartInput) => {
				startInput = input
				// The production lifecycle's `host.start(prepared)` runs the real
				// `prepareStartSessionInput` lambda before the SDK sees anything.
				const seam = startSeam
				if (!seam) throw new Error("host identity boundary was not captured")
				prepared = await seam(input)
				return {
					status: "started",
					startResult: { sessionId: prepared.config.sessionId ?? allocatedSessionId },
					sdkHost,
				}
			}),
			fireAndForgetSend: vi.fn(),
			trackSessionStart: vi.fn((operation: () => Promise<unknown>) => operation()),
		},
		messages: { appendAndEmit: vi.fn(), emitSessionEvents: vi.fn() },
		taskHistory: {
			findHistoryItem: vi.fn(() => undefined),
			updateTaskHistory: vi.fn().mockResolvedValue([]),
			updateTaskHistoryItem: vi.fn().mockResolvedValue(undefined),
		},
		sessionConfigBuilder: {
			// Session-id allocation: the authority immediately followed by the
			// objective handoff in the producer.
			build: vi.fn().mockResolvedValue({
				providerId: "anthropic",
				modelId: "model",
				apiKey: "key",
				sessionId: allocatedSessionId,
				cwd: workspace,
			}),
		},
		// The REAL start-input factory — `prompt` is structurally omitted here.
		buildStartSessionInput,
		createHistoryItemFromSession: vi.fn((sessionId: string, task: string, modelId?: string, cwd?: string) => ({
			id: sessionId,
			task,
			ts: 1,
			tokensIn: 0,
			tokensOut: 0,
			totalCost: 0,
			modelId,
			cwdOnTaskInitialization: cwd,
		})),
		setTurnPhase: vi.fn(),
		resolveSessionAutoApprovalOverride: vi.fn(() => ({ kind: "none" as const })),
		clearTask: vi.fn().mockResolvedValue(undefined),
		clearTaskForOperation: vi.fn().mockResolvedValue(undefined),
		taskOperationFence: new TaskOperationFence(),
		setTask: vi.fn(),
		onAskResponse: vi.fn().mockResolvedValue(undefined),
		onCancelTask: vi.fn().mockResolvedValue(undefined),
		getWorkspaceRoot: vi.fn().mockResolvedValue(workspace),
		createTempSessionHost: vi.fn().mockResolvedValue({ readMessages: vi.fn(), dispose: vi.fn() }),
		loadInitialMessages: vi.fn().mockResolvedValue(undefined),
		resolveContextMentions: vi.fn(async (text: string) => text),
		isClineManagedProviderActive: vi.fn(() => false),
		emitClineAuthError: vi.fn(),
		captureProviderApiError: vi.fn(),
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
	} as unknown as SdkTaskStartCoordinatorOptions

	const coordinator = new SdkTaskStartCoordinator(options)
	const returned = await coordinator.initTask(taskText)

	if (!startInput || !prepared) throw new Error("the coordinator never reached the production start boundary")
	return { allocatedSessionId: returned ?? "", startInput, prepared }
}

function toolNamesOf(input: ClineCoreStartInput): string[] {
	const tools = (input.config as { extraTools?: Array<{ name?: string }> }).extraTools ?? []
	return tools.map((tool) => tool.name ?? "")
}

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "twl-handoff-witness-"))
	workspace = join(root, "workspace")
	mkdirSync(workspace, { recursive: true })
	// Production default resolution (<CLINE_DIR>/data/sessions); no override, so
	// the durable artifacts are asserted at the SAME location the installed
	// extension uses.
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"

	clineCore.state.prepare = undefined
	await VscodeSessionHost.create({
		// biome-ignore lint/suspicious/noExplicitAny: minimal MCP hub surface for the tool builder
		mcpHub: { getServers: () => [] } as any,
		// biome-ignore lint/suspicious/noExplicitAny: the SDK boundary is stubbed above
		telemetry: {} as any,
	})
	const prepare = clineCore.latestPrepare()
	if (!prepare) throw new Error("VscodeSessionHost.create did not install the start-input seam")
	const bootstrap = await prepare()
	startSeam = bootstrap.applyToStartSessionInput as StartSeam
})

afterEach(() => {
	for (const sessionId of [SESSION_A, SESSION_B]) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that failed closed must not mask the assertion.
		}
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINE_SESSION_DATA_DIR === undefined) {
		delete process.env.CLINE_SESSION_DATA_DIR
	} else {
		process.env.CLINE_SESSION_DATA_DIR = envSnapshot.CLINE_SESSION_DATA_DIR
	}
	for (const key of ["CLINEMM_TASK_WORK_LEDGER", "CLINEMM_TWL_SEMANTIC_ATTESTATION"] as const) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
})

describe("TWL fresh ACT producer → consumer handoff", () => {
	it("delivers the real task objective to the correct session and initializes durable authority", async () => {
		const run = await runFreshActStart(OBJECTIVE_A, SESSION_A)

		// 1. The coordinator allocated the identity the ledger is bound to.
		expect(run.allocatedSessionId).toBe(SESSION_A)
		expect(run.prepared.config.sessionId).toBe(SESSION_A)
		// 2. The start input STILL omits the SDK prompt (start() must return
		//    immediately; the first turn is sent later through send()). The
		//    objective therefore reached the ledger through the HOST HANDOFF,
		//    never through the prompt.
		expect(run.startInput.prompt).toBeUndefined()
		expect(run.prepared.prompt).toBeUndefined()

		// 3. The ACTUAL task objective reached the correct session's ledger.
		const binding = getTaskWorkLedgerBinding(SESSION_A)
		expect(binding).toBeDefined()
		expect(binding?.coordinator.model().sessionId).toBe(SESSION_A)
		expect(binding?.coordinator.model().parent?.objective).toBe(OBJECTIVE_A)
		expect(binding?.projection().activeObjective).toBe(OBJECTIVE_A)

		// 4. Durable authority exists where the installed extension expects it.
		const sessionsDir = resolveSessionDataDir()
		expect(existsSync(twlSnapshotPath(sessionsDir, SESSION_A))).toBe(true)
		expect(existsSync(twlInitializationMarkerPath(sessionsDir, SESSION_A))).toBe(true)

		// 5. The model-visible tool surface handed to the SDK carries the tool.
		expect(toolNamesOf(run.prepared)).toContain(TASK_WORK_LEDGER_TOOL_NAME)

		// 6. The effective completion policy is the HOST's decision, not a default.
		expect(binding?.projection().completionPolicy).toBe("semantic_attestation_authorized")

		// 7. A ledger that initialized is not held for "no authority at all".
		const hold = await taskWorkLedgerCompletionGate(SESSION_A)
		expect(hold ?? "").not.toContain("requested_without_objective")
	})

	it("consumes the handoff once and never leaks it to another session", async () => {
		await runFreshActStart(OBJECTIVE_A, SESSION_A)

		// Take-once: the identity boundary already consumed A's handoff. A SECOND
		// boundary crossing for the same session finds no pending objective, so a
		// re-attach must resolve to the SAME live binding (idempotent) and must
		// never re-initialize from stale text.
		const revisionBeforeReattach = getTaskWorkLedgerBinding(SESSION_A)?.coordinator.model().revision
		const reattached = await startSeam?.({
			config: { sessionId: SESSION_A, cwd: workspace } as unknown as ClineCoreStartInput["config"],
		} as ClineCoreStartInput)
		expect(reattached).toBeDefined()
		expect(getTaskWorkLedgerBinding(SESSION_A)?.coordinator.model().parent?.objective).toBe(OBJECTIVE_A)
		expect(getTaskWorkLedgerBinding(SESSION_A)?.coordinator.model().revision).toBe(revisionBeforeReattach)

		// Isolation: a DIFFERENT session reaching the same boundary with no
		// handoff of its own must NOT inherit A's objective. It fails closed.
		const leaked = await startSeam?.({
			config: { sessionId: SESSION_B, cwd: workspace } as unknown as ClineCoreStartInput["config"],
		} as ClineCoreStartInput)
		expect(leaked).toBeDefined()
		expect(getTaskWorkLedgerBinding(SESSION_B)).toBeUndefined()
		expect(await taskWorkLedgerCompletionGate(SESSION_B)).toContain("requested_without_objective")
		expect(existsSync(twlSnapshotPath(resolveSessionDataDir(), SESSION_B))).toBe(false)

		// Two ordinary fresh ACT starts keep independent objectives.
		await runFreshActStart(OBJECTIVE_B, SESSION_B)
		expect(getTaskWorkLedgerBinding(SESSION_B)?.coordinator.model().parent?.objective).toBe(OBJECTIVE_B)
		expect(getTaskWorkLedgerBinding(SESSION_A)?.coordinator.model().parent?.objective).toBe(OBJECTIVE_A)
	})
})
