/**
 * ACT-CLINEMM-TWL-TL01-C1-ADMISSION-CONSISTENCY-AND-NATIVE-EXECUTABLE-CLOSURE-01
 * (TL01-C1) — R01: FRESH ADMISSION OF A REQUIRED TASK THAT HAS NO APPLICABLE
 * AUTHORIZED QUALIFICATION ROUTE.
 *
 * ACT-CLINEMM-TWL-TL01-C2-REGRESSION-CONSERVATION-AND-FORMAL-EXECUTABLE-CLOSURE-01
 * (TL01-C2, W1 §3.2) — STRENGTHENED REAL-INGRESS WITNESS.
 *
 * THE CONTRACT UNDER TEST (A1/A2/A3)
 * ----------------------------------
 * A FRESH task whose executable qualification is authoritatively REQUIRED must
 * either
 *   (a) commit the required lawful, applicable, reachable executable route and
 *       then admit ordinary engineering dispatch, or
 *   (b) refuse admission explicitly and truthfully BEFORE any ordinary
 *       model/work round, conserving the requirement and granting nothing.
 *
 * WHAT IS STRENGTHENED HERE (relative to the C1 witness)
 * ------------------------------------------------------
 *   - the REAL caller is driven: `VscodeSessionHost.start` (prepare seam + the
 *     runtime dispatch boundary), not only the prepare seam;
 *   - the refusal is asserted by its EXACT typed reason
 *     (`executable_qualification_required_without_applicable_authorized_route`)
 *     and by the matching attachment-requirement record — an unspecified
 *     exception can no longer satisfy it;
 *   - ordinary dispatch is INDEPENDENTLY COUNTED at the runtime dispatch
 *     boundary (`inner.start`) with a counter that exists BEFORE the attempted
 *     start, plus a scripted model created before the attempt. A manually
 *     omitted runtime call is never treated as a measured zero;
 *   - both lawful routes are covered: the dedicated EXPERIMENTAL DEMONSTRATION
 *     profile through the host start seam AND the host-authorized LOCAL CHECK
 *     CONTRACT through the real attach composition boundary;
 *   - the negatives distinguish registry-without-authorization (executor
 *     supplied, no authorization), missing executor, missing workspace, WRONG
 *     profile token and a NON-AUTHORIZED look-alike local contract;
 *   - lifecycle: TWL-off, no-requirement and PLAN mode are NOT misread as an
 *     explicit refusal; a refusal is conserved while the requirement stands,
 *     does not contaminate a later lawfully admitted occurrence, and a
 *     genuinely RESTORED ledger whose route later disappeared is NOT falsely
 *     refused (late loss is not a fresh admission).
 *
 * WHAT IS REAL HERE (evidence class: REAL_PRODUCTION_SEAM)
 * --------------------------------------------------------
 *   VscodeSessionHost.create -> host.start -> prepareStartSessionInput
 *        <-- the REAL host start seam (the same function the ordinary fresh
 *            task start calls)
 *     -> resolveLocalQualificationActivation           <-- REAL composition
 *     -> attachTaskWorkLedgerForStartedSession         <-- REAL attach ingress
 *     -> the compiled Elm kernel (TaskWorkLedgerCoordinator)
 *   AgentRuntime + the REAL task_work_ledger tool + the REAL host completion
 *   gate (`taskWorkLedgerCompletionGate`).
 *
 * SUBSTITUTED (external edges only)
 * ---------------------------------
 *   - the ClineCore runtime handle (the dispatch boundary is instrumented to
 *     COUNT invocations; the same shape the PAG-01/TAC-01-C2 host-boundary
 *     witnesses use);
 *   - the model transport (a deterministic scripted model).
 * Nothing in the disputed authority, the attach ingress, the kernel or the
 * completion gate is mocked, and the requirement is the operator's OWN mandate
 * (`CLINEMM_TWL_EXECUTABLE_QUALIFICATION=1`), not an injected registry entry.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { ClineCoreStartInput } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE } from "../task-work-ledger/activation-policy"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import { composeTaskWorkLedgerBeforeTool } from "../task-work-ledger/before-tool-admission"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, type TWLQualificationRequirement } from "../task-work-ledger/contracts"
import { declareAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getAuthorizedQualificationWorkspaceRoot,
	getTaskWorkLedgerBinding,
	hasApplicableAuthorizedQualificationRoute,
	hasAuthorizedQualificationExecutor,
	observeTaskWorkLedgerAdmissionRefusal,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { VscodeSessionHost } from "../vscode-session-host"

const clineCore = vi.hoisted(() => {
	const state: {
		prepare?: () => Promise<{ applyToStartSessionInput: (input: unknown) => Promise<unknown> }>
		dispatch: { innerStarts: number; innerSends: number }
		onInnerStart?: (input: { config: { sessionId: string } }) => Promise<void>
	} = { dispatch: { innerStarts: 0, innerSends: 0 } }
	const fakeInner = {
		runtimeAddress: undefined,
		subscribe: () => () => {},
		start: async (input: { config: { sessionId: string } }) => {
			state.dispatch.innerStarts += 1
			if (state.onInnerStart) await state.onInnerStart(input)
			return { sessionId: input.config.sessionId }
		},
		stop: async () => undefined,
		dispose: async () => undefined,
		send: async () => {
			state.dispatch.innerSends += 1
			return undefined
		},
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

const hostState = vi.hoisted(() => ({ workspacePaths: [] as string[] }))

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
		workspace: { getWorkspacePaths: async () => ({ paths: hostState.workspacePaths }) },
	},
}))

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

const OBJECTIVE = "Report the observed state of the subject."
const ENV_KEYS = [
	"HOME",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_TWL_EXECUTABLE_QUALIFICATION",
	"CLINEMM_TWL_LOCAL_QUALIFICATION",
	"CLINEMM_TWL_QUALIFICATION_DEMONSTRATION",
	"CLINEMM_TWL_TASK_SCOPE",
	"CLINEMM_RUNTIME_PROFILE",
] as const

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly plan: (index: number) => AgentModelEvent[]) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const events = this.plan(this.requests.length - 1)
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function plainCompletion(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

interface DispatchObservation {
	readonly modelInvocations: number
	readonly status: string | null
	readonly lastError: string | null
}

const envSnapshot: Record<string, string | undefined> = {}
let root = ""
let workspace = ""
let sessionsDir = ""
let host: VscodeSessionHost | undefined
let dispatchModel: ScriptedModel
let runtimeOutcome: DispatchObservation | null = null
const sessionIds: string[] = []
const attached: string[] = []
const managers: CommandJobManager[] = []

async function installProductHost(): Promise<void> {
	clineCore.state.prepare = undefined
	host = await VscodeSessionHost.create({
		// biome-ignore lint/suspicious/noExplicitAny: minimal MCP hub surface for the tool builder
		mcpHub: { getServers: () => [] } as any,
		// biome-ignore lint/suspicious/noExplicitAny: the SDK boundary is stubbed above
		telemetry: {} as any,
	})
	if (!clineCore.latestPrepare()) throw new Error("VscodeSessionHost.create did not install the start-input seam")
}

function startInput(sessionId: string): ClineCoreStartInput {
	return {
		prompt: OBJECTIVE,
		config: { sessionId, cwd: workspace, providerId: "anthropic", modelId: "claude-sonnet-4-6" },
	} as unknown as ClineCoreStartInput
}

async function startViaHost(sessionId: string): Promise<unknown> {
	if (!host) throw new Error("the product host was not installed")
	sessionIds.push(sessionId)
	return host.start(startInput(sessionId))
}

/** Drive the REAL runtime on the session the host start produced. */
async function driveRealRuntime(sessionId: string, model: ScriptedModel): Promise<DispatchObservation> {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error("no TWL binding was attached for the started session")
	const ledgerTool = createTaskWorkLedgerTool(binding)
	const { AgentRuntime } = await import("@cline/agents")
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool],
		maxIterations: 3,
		completionPolicy: {
			completionGate: async (sid: string | undefined) => taskWorkLedgerCompletionGate(sid),
		},
		hooks: composeTaskWorkLedgerBeforeTool(composeTaskWorkLedgerBeforeModel({})),
		sessionId,
	})
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		await (runtime as any).run(OBJECTIVE)
	} catch {
		// a controlled stop is an expected runtime outcome, not a fixture error
	}
	// biome-ignore lint/suspicious/noExplicitAny: the runtime is structurally typed
	const snapshot = runtime.snapshot() as { lastError?: string; status?: string }
	return {
		modelInvocations: model.requests.length,
		status: typeof snapshot.status === "string" ? snapshot.status : null,
		lastError: typeof snapshot.lastError === "string" ? snapshot.lastError : null,
	}
}

interface AttachOptions {
	readonly producerComposed?: boolean
	readonly taskRequirement?: TWLQualificationRequirement
	readonly workspaceRoots?: string[] | undefined
	readonly localContract?: { readonly check: object; readonly requiredAssurance: string }
	readonly mode?: "act" | "plan"
}

async function attach(sessionId: string, options: AttachOptions = {}) {
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(manager)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: options.mode ?? "act",
		sessionsDir,
		workspaceRoots: "workspaceRoots" in options ? options.workspaceRoots : [workspace],
		...(options.producerComposed === true ? { qualificationExecutor: manager } : {}),
		...(options.taskRequirement === undefined ? {} : { taskQualificationRequirement: options.taskRequirement }),
		...(options.localContract === undefined ? {} : { localQualificationContract: options.localContract as never }),
	})
	if (binding) attached.push(sessionId)
	return binding
}

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "twl-tl01c1-fresh-admission-"))
	workspace = join(root, "workspace")
	sessionsDir = join(root, "sessions")
	mkdirSync(workspace, { recursive: true })
	mkdirSync(sessionsDir, { recursive: true })
	hostState.workspacePaths = [workspace]
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	// The operator's OWN mandate: this is the real authoritative requirement.
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	// No demonstration authorization and no local qualification contract: the
	// mandate is in force while NO applicable authorized route exists.
	delete process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION
	delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION
	delete process.env.CLINEMM_TWL_TASK_SCOPE
	delete process.env.CLINEMM_RUNTIME_PROFILE
	clineCore.state.dispatch.innerStarts = 0
	clineCore.state.dispatch.innerSends = 0
	runtimeOutcome = null
	dispatchModel = new ScriptedModel(() => plainCompletion("THE-PARTIAL-REPORT: ordinary dispatch happened."))
	clineCore.state.onInnerStart = async (input) => {
		try {
			runtimeOutcome = await driveRealRuntime(input.config.sessionId, dispatchModel)
		} catch (error) {
			runtimeOutcome = {
				modelInvocations: dispatchModel.requests.length,
				status: null,
				lastError: String(error),
			}
		}
	}
	await installProductHost()
})

afterEach(() => {
	for (const sessionId of [...sessionIds, ...attached]) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// a fixture that failed closed must not mask the assertion
		}
	}
	sessionIds.length = 0
	attached.length = 0
	while (managers.length > 0) managers.pop()?.dispose?.()
	clineCore.state.onInnerStart = undefined
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
})

describe("TL01-C1 R01 (C2 strengthened) — fresh required admission with NO applicable authorized route", () => {
	it("refuses at the REAL host start caller with the exact typed reason, conserves the requirement, mints nothing and dispatches nothing (measured)", async () => {
		const sessionId = "tl01c1-fresh-no-route"
		// The dispatch counters exist BEFORE the attempted start: the runtime
		// dispatch boundary increments `innerStarts`, and the scripted model was
		// created above (before any attempt). If the caller proceeded, both would
		// show it.
		const model = dispatchModel
		const before = { ...clineCore.state.dispatch }

		// 1. THE REAL HOST START CALLER, on the operator's own mandate.
		let refusal: unknown = null
		try {
			await startViaHost(sessionId)
		} catch (error) {
			refusal = error
		}

		// 2. THE EXACT TYPED REFUSAL, observed at the start caller AND in the
		//    attachment requirement record of this occurrence.
		expect(refusal).toBeInstanceOf(Error)
		expect((refusal as Error).message).toContain(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)

		// 3. THE REQUIREMENT IS CONSERVED AND NOTHING WAS MINTED OR FABRICATED.
		expect(getTaskWorkLedgerBinding(sessionId) ?? null).toBeNull()
		expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(false)
		expect(getAuthorizedQualificationWorkspaceRoot(sessionId)).toBeUndefined()
		expect(hasAuthorizedQualificationExecutor(sessionId)).toBe(false)

		// 4. INDEPENDENTLY MEASURED DISPATCH AT THE REAL CALLER BOUNDARY.
		expect(before.innerStarts).toBe(0)
		expect(clineCore.state.dispatch.innerStarts).toBe(0)
		expect(clineCore.state.dispatch.innerSends).toBe(0)
		expect(model.requests.length).toBe(0)
		expect(runtimeOutcome).toBeNull()
	}, 240_000)

	it("CONTROL — TWL-off is NOT misread as an explicit fresh admission refusal", async () => {
		delete process.env.CLINEMM_TASK_WORK_LEDGER
		delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
		const sessionId = "tl01c1-twl-off"
		let error: unknown = null
		try {
			await startViaHost(sessionId)
		} catch (caught) {
			error = caught
		}
		expect(error).toBeNull()
		// "TWL not requested" is NOT a required-attachment record and therefore
		// NOT an explicit refusal; the caller proceeds to the runtime boundary.
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId) ?? null).toBeNull()
		expect(clineCore.state.dispatch.innerStarts).toBe(1)
	}, 240_000)

	it("CONTROL — explicit operator DISABLE (no requirement) is admitted and NOT misread as a refusal", async () => {
		process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "0"
		const sessionId = "tl01c1-no-requirement"
		let error: unknown = null
		try {
			await startViaHost(sessionId)
		} catch (caught) {
			error = caught
		}
		expect(error).toBeNull()
		const binding = getTaskWorkLedgerBinding(sessionId) ?? null
		expect(binding).not.toBeNull()
		expect(binding?.coordinator.model().qualificationRequirement).not.toBe("executable_qualification_required")
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).not.toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
		expect(clineCore.state.dispatch.innerStarts).toBe(1)
		expect(dispatchModel.requests.length).toBeGreaterThan(0)
	}, 240_000)

	it("CONTROL — PLAN mode owns no execution quantum and is NOT an explicit refusal", async () => {
		const sessionId = "tl01c1-plan-mode"
		const binding = await attach(sessionId, { producerComposed: true, mode: "plan" })
		expect(binding).toBeNull()
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId) ?? null).toBeNull()
	}, 240_000)

	it("R02 — the SAME fresh task with the dedicated EXPERIMENTAL DEMONSTRATION route is admitted, requirement retained, route applicable, ordinary dispatch observed", async () => {
		// ONE CAUSAL VARIABLE DIFFERS from the refusal arm above: the dedicated
		// experimental profile is selected, which is exactly the authorization
		// the isolated producer requires. Everything else is identical.
		process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION = "experimental-demonstration"
		const sessionId = "tl01c1-fresh-lawful-route"
		let refusal: unknown = null
		try {
			await startViaHost(sessionId)
		} catch (error) {
			refusal = error
		}
		expect(refusal).toBeNull()
		const binding = getTaskWorkLedgerBinding(sessionId) ?? null
		expect(binding).not.toBeNull()
		expect(binding?.coordinator.model().qualificationRequirement).toBe("executable_qualification_required")
		expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(true)
		expect(getAuthorizedQualificationWorkspaceRoot(sessionId)).toBe(workspace)
		expect(hasAuthorizedQualificationExecutor(sessionId)).toBe(true)
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).not.toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
		// The REAL caller dispatched to the runtime boundary exactly once, and the
		// pre-created model recorded ordinary model requests.
		expect(clineCore.state.dispatch.innerStarts).toBe(1)
		expect(dispatchModel.requests.length).toBeGreaterThan(0)
	}, 240_000)

	it("R02b — the SAME fresh task with a HOST-AUTHORIZED LOCAL CONTRACT (real attach composition boundary) is admitted, route applicable, requirement retained", async () => {
		const sessionId = "tl01c1-fresh-local-contract"
		const binding = await attach(sessionId, {
			producerComposed: true,
			taskRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			localContract: {
				check: declareAuthorizedLocalCheck({
					checkId: "tl01c2-local-check",
					executable: process.execPath,
					argv: ["-e", "process.exit(0)"],
					cwdRelative: "",
					executionDeadlineMs: 10_000,
					successCriterion: "exit_status_zero",
					relevantPaths: [],
				}),
				requiredAssurance: "LOCAL_ENGINEERING_CHECK",
			},
		})
		expect(binding).not.toBeNull()
		expect(binding?.coordinator.model().qualificationRequirement).toBe("executable_qualification_required")
		expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(true)
		expect(getAuthorizedQualificationWorkspaceRoot(sessionId)).toBe(workspace)
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).not.toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
		// Ordinary dispatch is admitted for the lawfully routed session.
		const outcome = await driveRealRuntime(sessionId, dispatchModel)
		expect(outcome.modelInvocations).toBeGreaterThan(0)
	}, 240_000)
})

describe("TL01-C2 R03 — the lawful route is established from REAL facts only (no route minted from capability or registry membership)", () => {
	it("executor supplied but NO authorization is refused with the exact reason", async () => {
		const sessionId = "tl01c2-registry-only"
		const binding = await attach(sessionId, {
			producerComposed: true,
			taskRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		})
		expect(binding).toBeNull()
		expect(getTaskWorkLedgerBinding(sessionId) ?? null).toBeNull()
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
		expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(false)
	}, 240_000)

	it("missing executor is refused with the exact reason", async () => {
		const sessionId = "tl01c2-no-executor"
		const binding = await attach(sessionId, { taskRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED })
		expect(binding).toBeNull()
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
	}, 240_000)

	it("missing workspace root is refused with the exact reason", async () => {
		const sessionId = "tl01c2-no-workspace"
		const binding = await attach(sessionId, {
			producerComposed: true,
			taskRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			workspaceRoots: undefined,
		})
		expect(binding).toBeNull()
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
	}, 240_000)

	it("a WRONG/generic profile token is refused with the exact reason", async () => {
		process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION = "1"
		const sessionId = "tl01c2-wrong-profile"
		const binding = await attach(sessionId, {
			producerComposed: true,
			taskRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		})
		expect(binding).toBeNull()
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
	}, 240_000)

	it("a look-alike local contract WITHOUT host authority is refused with the exact reason", async () => {
		const sessionId = "tl01c2-lookalike-contract"
		const lookAlike = {
			checkId: "tl01c2-lookalike",
			executable: process.execPath,
			argv: ["-e", "process.exit(0)"],
			cwdRelative: "",
			executionDeadlineMs: 10_000,
			successCriterion: "exit_status_zero",
			relevantPaths: [],
			definitionDigest: `sha256:${"0".repeat(64)}`,
		}
		const binding = await attach(sessionId, {
			producerComposed: true,
			taskRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			localContract: { check: lookAlike, requiredAssurance: "LOCAL_ENGINEERING_CHECK" },
		})
		expect(binding).toBeNull()
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
	}, 240_000)
})

describe("TL01-C2 R04 — refusal-record lifecycle, occurrence retry and restored late loss", () => {
	it("a fresh refusal is conserved while required and does NOT contaminate a later lawfully admitted occurrence", async () => {
		const sessionId = "tl01c1-retry-after-refusal"
		let refusal: unknown = null
		try {
			await startViaHost(sessionId)
		} catch (error) {
			refusal = error
		}
		expect(refusal).toBeInstanceOf(Error)
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
		expect(clineCore.state.dispatch.innerStarts).toBe(0)
		// The record is NOT lost while the requirement stands.
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)

		// Now the SAME occurrence is genuinely authorized (one causal variable).
		process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION = "experimental-demonstration"
		let second: unknown = null
		try {
			await startViaHost(sessionId)
		} catch (error) {
			second = error
		}
		expect(second).toBeNull()
		const binding = getTaskWorkLedgerBinding(sessionId) ?? null
		expect(binding).not.toBeNull()
		expect(binding?.coordinator.model().qualificationRequirement).toBe("executable_qualification_required")
		expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(true)
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).not.toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
		expect(clineCore.state.dispatch.innerStarts).toBe(1)
		expect(dispatchModel.requests.length).toBeGreaterThan(0)
	}, 240_000)

	it("a genuinely RESTORED ledger whose route later disappeared is NOT falsely refused (late loss is not a fresh admission)", async () => {
		const sessionId = "tl01c1-restored-late-loss"
		process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION = "experimental-demonstration"
		const first = await attach(sessionId, { producerComposed: true })
		expect(first).not.toBeNull()
		expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(true)
		disposeTaskWorkLedgerBinding(sessionId)
		delete process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION
		const restored = await attach(sessionId, { producerComposed: true })
		expect(restored).not.toBeNull()
		expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(false)
		expect(restored?.coordinator.model().qualificationRequirement).toBe("executable_qualification_required")
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).not.toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
	}, 240_000)
})
