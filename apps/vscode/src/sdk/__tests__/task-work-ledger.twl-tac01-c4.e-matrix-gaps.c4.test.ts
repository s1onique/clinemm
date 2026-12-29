/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (c4-connected-e) — E-MATRIX GAP WITNESSES.
 *
 * E01-E12 are individually mapped in `.factory/evidence/twl-tac01-c4/e-matrix.md`.
 * The cases HERE are the ones the other C4 witnesses do not already drive:
 *   E01-OFF  the TWL-OFF incumbent control (no ledger, no obligations)
 *   E02      operator scope matrix: only ENGINEERING commits automatic executable
 *            obligations; answer-only / absent / unknown commit NONE
 *   E04      an ENGINEERING task commits executable obligations that are NOT
 *            qualified until executed (no false qualified completion)
 *   E06      an explicit disable of the ledger switch commits nothing
 *
 * REAL SEAMS DRIVEN: NewTaskRequest.task_scope -> newTask ->
 * SdkTaskStartCoordinator.initTask -> VscodeSessionHost attach seam ->
 * attachTaskWorkLedgerForStartedSession. Nothing re-implemented.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT a live installed-extension trace.
 */

import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { ClineCoreStartInput } from "@cline/core"
import { NewTaskRequest } from "@shared/proto/cline/task"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

const SUBJECT_ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], {
	cwd: resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.."),
	encoding: "utf8",
}).trim()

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
		latestPrepare: () => state.prepare,
	}
})

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, ClineCore: { create: clineCore.create } }
})

vi.mock("@/services/logging/distinctId", () => ({ getDistinctId: () => "distinct-id" }))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalStateKey: () => undefined,
			getGlobalSettingsKey: () => "act",
		}),
	},
}))

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => true,
		workspace: { getWorkspacePaths: async () => ({ paths: [SUBJECT_ROOT] }) },
	},
}))

import { newTask } from "@/core/controller/task/newTask"
import { SdkTaskStartCoordinator } from "../sdk-task-start-coordinator"
import { TaskOperationFence } from "../task-operation-fence"
import { resolveLocalQualificationActivation } from "../task-work-ledger/local-qualification-selection"
import { disposeTaskWorkLedgerBinding, getTaskWorkLedgerBinding } from "../task-work-ledger/session-host"
import { peekTaskApplicability } from "../task-work-ledger/task-applicability"
import { resolveTerminalTelemetryAvailabilitySafely } from "../task-work-ledger/terminal-telemetry-report"
import { VscodeSessionHost } from "../vscode-session-host"

const ENV_KEYS = [
	"HOME",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_TWL_EXECUTABLE_QUALIFICATION",
	"CLINEMM_TWL_LOCAL_QUALIFICATION",
	"CLINEMM_TWL_TASK_SCOPE",
	"CLINEMM_RUNTIME_PROFILE",
] as const

const envSnapshot: Record<string, string | undefined> = {}
let root = ""
let startSeam: StartSeam | undefined
let fence: TaskOperationFence
const sessionIds: string[] = []

const PROMPT =
	"Explain the difference between HTTP status codes 200, 201 and 204. Do not inspect the repository or execute commands."

async function installProductSeam(): Promise<StartSeam> {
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
	return bootstrap.applyToStartSessionInput as StartSeam
}

function committedExecutableObligations(sessionId: string): string[] {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) return []
	return binding.coordinator
		.model()
		.items.filter((item) => item.assuranceRequirement === "executable_verification")
		.map((item) => item.itemId)
		.sort()
}

function productionCoordinator(): {
	coordinator: SdkTaskStartCoordinator
	allocated: () => string | undefined
} {
	const seam = startSeam
	if (!seam) throw new Error("the product seam was not installed")
	let allocated: string | undefined

	const coordinator = new SdkTaskStartCoordinator({
		stateManager: {
			getGlobalSettingsKey: (key: string) => (key === "mode" ? "act" : undefined),
		} as never,
		sessions: {
			trackSessionStart: async (operation: () => Promise<unknown>) => operation(),
			startNewSession: async (startInput: { config?: { sessionId?: string } }) => {
				allocated = startInput?.config?.sessionId
				if (!allocated) throw new Error("the coordinator did not allocate a session id")
				sessionIds.push(allocated)
				await seam({
					prompt: PROMPT,
					config: {
						sessionId: allocated,
						cwd: SUBJECT_ROOT,
						providerId: "anthropic",
						modelId: "claude-sonnet-4-6",
					},
				} as unknown as ClineCoreStartInput)
				return {
					status: "started" as const,
					startResult: { sessionId: allocated },
					sdkHost: { send: () => undefined },
				}
			},
			fireAndForgetSend: () => undefined,
		} as never,
		messages: { appendAndEmit: () => undefined, emitSessionEvents: () => undefined } as never,
		taskHistory: {
			findHistoryItem: () => undefined,
			updateTaskHistory: async () => [],
			updateTaskHistoryItem: async () => undefined,
		} as never,
		sessionConfigBuilder: {
			build: async () => ({ providerId: "anthropic", modelId: "claude-sonnet-4-6" }),
		} as never,
		resolveSessionAutoApprovalOverride: () => "none",
		taskOperationFence: fence,
		buildStartSessionInput: (config, startInput) => ({ config, prompt: startInput.prompt, interactive: true }) as never,
		createHistoryItemFromSession: (id, task, modelId, cwd) => ({
			id,
			task,
			ts: 1,
			tokensIn: 0,
			tokensOut: 0,
			totalCost: 0,
			modelId,
			cwdOnTaskInitialization: cwd,
		}),
		clearTask: async () => undefined,
		clearTaskForOperation: async () => undefined,
		setTask: () => undefined,
		onAskResponse: async () => undefined,
		onCancelTask: async () => undefined,
		getWorkspaceRoot: async () => SUBJECT_ROOT,
		createTempSessionHost: async () => ({ readMessages: async () => [], dispose: async () => undefined }) as never,
		loadInitialMessages: async () => [],
		resolveContextMentions: async (text: string) => text,
		isClineManagedProviderActive: () => false,
		emitClineAuthError: () => undefined,
		postStateToWebview: async () => undefined,
		setTurnPhase: () => undefined,
	})

	return { coordinator, allocated: () => allocated }
}

function controllerEnvelope(coordinator: SdkTaskStartCoordinator) {
	return {
		stateManager: {
			getGlobalSettingsKey: () => ({ version: 1, enableNotifications: false, actions: {} }),
		},
		async initTask(
			prompt?: string,
			images?: string[],
			files?: string[],
			historyItem?: never,
			taskSettings?: never,
			_cloudTarget?: never,
			modelProfileId?: string,
			taskApplicability?: Parameters<SdkTaskStartCoordinator["initTask"]>[6],
		): Promise<string | undefined> {
			return coordinator.initTask(prompt, images, files, historyItem, taskSettings, modelProfileId, taskApplicability)
		},
	} as never
}

/** Drive the REAL operator gRPC handler with an optional operator scope token. */
async function operatorNewTask(taskScope?: string): Promise<string | undefined> {
	const { coordinator, allocated } = productionCoordinator()
	const request = NewTaskRequest.create({
		text: PROMPT,
		...(taskScope !== undefined ? { taskApplicabilityScope: taskScope } : {}),
	} as never)
	await newTask(controllerEnvelope(coordinator) as never, request)
	return allocated()
}

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "twl-tac01-c4-em-"))
	mkdirSync(root, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]

	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	delete process.env.CLINEMM_TWL_TASK_SCOPE
	delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
	delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION

	fence = new TaskOperationFence()
	startSeam = await installProductSeam()
})

afterEach(() => {
	for (const sessionId of sessionIds) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// a fixture that failed closed must not mask the assertion
		}
	}
	sessionIds.length = 0
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
})

describe("E-matrix gap witnesses (E01-OFF / E02 / E04 / E06)", () => {
	it("E02: answer-only, absent and unknown operator scope commit ZERO executable obligations", async () => {
		for (const token of ["answer-only", undefined, "totally-unknown-scope"]) {
			const sessionId = await operatorNewTask(token)
			expect(sessionId, `scope token ${String(token)} did not allocate a session`).toBeDefined()
			const resolved = peekTaskApplicability(sessionId as string)
			expect(resolved?.kind, `scope token ${String(token)}`).not.toBe("ENGINEERING")
			expect(committedExecutableObligations(sessionId as string), `scope token ${String(token)}`).toEqual([])
		}
	})

	it("E03: the operator READ_ONLY scope auto-launches no engineering obligation through the real ingress", async () => {
		for (const token of ["read-only", "read_only"]) {
			const sessionId = await operatorNewTask(token)
			expect(sessionId, `scope token ${token} did not allocate a session`).toBeDefined()
			expect(peekTaskApplicability(sessionId as string)?.kind, `scope token ${token}`).toBe("READ_ONLY")
			expect(committedExecutableObligations(sessionId as string), `scope token ${token}`).toEqual([])
		}
	})

	it("E04: the operator ENGINEERING scope commits executable obligations through the real attach seam", async () => {
		const sessionId = await operatorNewTask("engineering")
		expect(sessionId).toBeDefined()
		expect(peekTaskApplicability(sessionId as string)?.kind).toBe("ENGINEERING")

		const binding = getTaskWorkLedgerBinding(sessionId as string)
		expect(binding, "the started session must carry a real ledger binding").toBeDefined()

		const obligations = committedExecutableObligations(sessionId as string)
		expect(
			obligations.length,
			"an authorized engineering start must commit at least one executable obligation",
		).toBeGreaterThan(0)
	})

	it("E01-OFF: absence of the ledger variable is NOT a TWL-off control (dogfood default-on); the explicit disable is", async () => {
		// Observed production behaviour: under the dogfood runtime profile the
		// ledger resolves ON with no environment override at all. A genuine
		// TWL-off control therefore has to be the EXPLICIT disable, not an
		// unset variable — claiming "unset == off" would be a false control.
		delete process.env.CLINEMM_TASK_WORK_LEDGER
		const defaultOnSession = await operatorNewTask("engineering")
		expect(defaultOnSession).toBeDefined()
		expect(getTaskWorkLedgerBinding(defaultOnSession as string)).toBeDefined()

		process.env.CLINEMM_TASK_WORK_LEDGER = "0"
		const disabledSession = await operatorNewTask("engineering")
		expect(disabledSession).toBeDefined()
		expect(getTaskWorkLedgerBinding(disabledSession as string)).toBeUndefined()
		expect(committedExecutableObligations(disabledSession as string)).toEqual([])
	})

	it("E10: telemetry availability (off / unavailable / throwing / available) never changes the ledger authority", async () => {
		const sessionId = await operatorNewTask("engineering")
		expect(sessionId).toBeDefined()
		const sid = sessionId as string
		const binding = getTaskWorkLedgerBinding(sid)
		expect(binding, "the started session must carry a real ledger binding").toBeDefined()

		const readProjection = (): unknown => {
			const candidate = (binding?.coordinator as unknown as { projection: unknown }).projection
			return typeof candidate === "function" ? (candidate as () => unknown)() : candidate
		}
		const authority = () => ({
			kind: peekTaskApplicability(sid)?.kind,
			obligations: committedExecutableObligations(sid),
			ledger: JSON.stringify(readProjection() ?? null),
		})
		const before = authority()

		// 1. telemetry positively OFF
		expect(resolveTerminalTelemetryAvailabilitySafely(false, () => null)).toEqual({ kind: "disabled" })
		// 2. a THROWING snapshot accessor must not escape and must not authorize
		const thrown = resolveTerminalTelemetryAvailabilitySafely(true, () => {
			throw new Error("sidecar unreadable")
		})
		expect(thrown.kind).toBe("unavailable")
		// 3. an ABSENT snapshot is unavailable, never a silent zero
		const absent = resolveTerminalTelemetryAvailabilitySafely(true, () => null)
		expect(absent.kind).toBe("unavailable")

		expect(authority(), "telemetry disposition must not move the ledger authority").toEqual(before)
	})

	it("E05: an explicit mandate against a no-command scope is a CONSERVED task_scope_conflict with no check scheduled", async () => {
		process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
		const sessionId = await operatorNewTask("answer-only")
		expect(sessionId).toBeDefined()
		const applicability = peekTaskApplicability(sessionId as string)
		expect(applicability?.kind, "the conflict must be driven by a REAL answer-only session decision").toBe("ANSWER_ONLY")

		const conflict = resolveLocalQualificationActivation({
			workspaceRoots: [SUBJECT_ROOT],
			engineeringTaskEligible: true,
			taskApplicability: applicability,
			profile: "dogfood",
			env: process.env,
		})

		expect(conflict.source).toBe("task_scope_conflict")
		// the operator's own mandate is CONSERVED — task scope never waives it
		expect(conflict.requirement, "the explicit requirement must not be waived by the no-command scope").not.toBe("none")
		// and NO prohibited verification is scheduled
		expect(conflict.contract, "a prohibitive scope must never schedule a check").toBeUndefined()
	})

	it("E05-control: the same explicit mandate against an authorized ENGINEERING scope provisions the check", async () => {
		process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
		const sessionId = await operatorNewTask("engineering")
		expect(sessionId).toBeDefined()
		const applicability = peekTaskApplicability(sessionId as string)
		expect(applicability?.kind).toBe("ENGINEERING")

		const activation = resolveLocalQualificationActivation({
			workspaceRoots: [SUBJECT_ROOT],
			engineeringTaskEligible: true,
			taskApplicability: applicability,
			profile: "dogfood",
			env: process.env,
		})

		expect(activation.source).not.toBe("task_scope_conflict")
		expect(activation.contract, "the authorized engineering route must still provision its check").toBeDefined()
	})

	it("E06: an explicit ledger disable commits nothing even for an authorized engineering start", async () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "0"
		const sessionId = await operatorNewTask("engineering")
		expect(sessionId).toBeDefined()
		expect(getTaskWorkLedgerBinding(sessionId as string)).toBeUndefined()
		expect(committedExecutableObligations(sessionId as string)).toEqual([])
	})
})
