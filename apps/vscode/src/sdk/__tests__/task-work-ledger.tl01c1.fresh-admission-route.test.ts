/**
 * ACT-CLINEMM-TWL-TL01-C1-ADMISSION-CONSISTENCY-AND-NATIVE-EXECUTABLE-CLOSURE-01
 * (TL01-C1) — R01: FRESH ADMISSION OF A REQUIRED TASK THAT HAS NO APPLICABLE
 * AUTHORIZED QUALIFICATION ROUTE.
 *
 * THE CONTRACT UNDER TEST (A1)
 * ----------------------------
 * A FRESH task whose executable qualification is authoritatively REQUIRED must
 * either
 *   (a) commit the required lawful, applicable, reachable executable route and
 *       then admit ordinary engineering dispatch, or
 *   (b) refuse admission explicitly and truthfully BEFORE any ordinary
 *       model/work round, conserving the requirement and granting nothing.
 *
 * WHAT IS REAL HERE (evidence class: REAL_PRODUCTION_SEAM)
 * --------------------------------------------------------
 *   VscodeSessionHost.create -> prepare() -> applyToStartSessionInput
 *        <-- the REAL host start seam (`prepareStartSessionInput`: the same
 *            function the ordinary fresh task start calls)
 *     -> resolveLocalQualificationActivation           <-- REAL composition
 *     -> attachTaskWorkLedgerForStartedSession         <-- REAL attach ingress
 *     -> the compiled Elm kernel (TaskWorkLedgerCoordinator)
 *   AgentRuntime + the REAL task_work_ledger tool + the REAL host completion
 *   gate (`taskWorkLedgerCompletionGate`).
 *
 * SUBSTITUTED (external edges only)
 * ---------------------------------
 *   - the ClineCore runtime handle (the start seam is captured and driven
 *     directly — the same shape the PAG-01/TAC-01-C2 host-boundary witnesses
 *     use);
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

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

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

import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import { composeTaskWorkLedgerBeforeTool } from "../task-work-ledger/before-tool-admission"
import {
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	hasApplicableAuthorizedQualificationRoute,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { VscodeSessionHost } from "../vscode-session-host"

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

const envSnapshot: Record<string, string | undefined> = {}
let root = ""
let workspace = ""
let startSeam: StartSeam | undefined
const sessionIds: string[] = []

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

async function startFreshTask(sessionId: string): Promise<ClineCoreStartInput> {
	const seam = startSeam
	if (!seam) throw new Error("the product seam was not installed")
	sessionIds.push(sessionId)
	return (await seam({
		prompt: OBJECTIVE,
		config: { sessionId, cwd: workspace, providerId: "anthropic", modelId: "claude-sonnet-4-6" },
	} as unknown as ClineCoreStartInput)) as ClineCoreStartInput
}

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

/** Drive the REAL runtime on the session the start seam produced. */
async function driveRealRuntime(sessionId: string): Promise<DispatchObservation> {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error("no TWL binding was attached for the started session")
	const ledgerTool = createTaskWorkLedgerTool(binding)
	const model = new ScriptedModel(() => plainCompletion("THE-PARTIAL-REPORT: ordinary dispatch happened."))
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

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "twl-tl01c1-fresh-admission-"))
	workspace = join(root, "workspace")
	mkdirSync(workspace, { recursive: true })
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

describe("TL01-C1 R01 — fresh required admission with NO applicable authorized route", () => {
	it("must refuse before ordinary model/work dispatch (0 invocations), conserving the requirement", async () => {
		const sessionId = "tl01c1-fresh-no-route"

		// 1. THE REAL HOST START SEAM, on the operator's own mandate.
		let refusal: unknown = null
		try {
			await startFreshTask(sessionId)
		} catch (error) {
			refusal = error
		}

		// 2. THE REQUIREMENT IS AUTHORITATIVELY IN FORCE, and there is no
		//    applicable authorized route for it.
		const binding = getTaskWorkLedgerBinding(sessionId) ?? null
		const requirement = binding?.coordinator.model().qualificationRequirement ?? null
		const routeApplicable = hasApplicableAuthorizedQualificationRoute(sessionId)

		// 3. ORDINARY MODEL/WORK DISPATCH COUNT on the started session.
		const dispatched: DispatchObservation =
			binding === null ? { modelInvocations: 0, status: null, lastError: null } : await driveRealRuntime(sessionId)

		// A FRESH REQUIRED TASK WITH NO ROUTE MUST NOT START.
		expect(
			refusal !== null
				? "refused"
				: `admitted: requirement=${String(requirement)} routeApplicable=${routeApplicable} modelInvocations=${dispatched.modelInvocations} status=${String(dispatched.status)}`,
		).toBe("refused")
		expect(dispatched.modelInvocations).toBe(0)
	}, 240_000)

	it("R02 — the SAME fresh task with a lawful authorized route (one variable) is admitted and dispatches", async () => {
		// ONE CAUSAL VARIABLE DIFFERS from the refusal arm above: the dedicated
		// experimental profile is selected, which is exactly the authorization
		// the isolated producer requires. Everything else is identical — same
		// operator mandate, same registered executor, same admitted workspace,
		// same real host start seam.
		process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION = "experimental-demonstration"
		const sessionId = "tl01c1-fresh-lawful-route"

		let refusal: unknown = null
		try {
			await startFreshTask(sessionId)
		} catch (error) {
			refusal = error
		}

		expect(refusal).toBeNull()
		const binding = getTaskWorkLedgerBinding(sessionId) ?? null
		expect(binding).not.toBeNull()
		expect(binding?.coordinator.model().qualificationRequirement).toBe("executable_qualification_required")
		// The route is now actually applicable.
		expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(true)

		// ...and ordinary dispatch is admitted for it.
		const dispatched = await driveRealRuntime(sessionId)
		expect(dispatched.modelInvocations).toBeGreaterThan(0)
	}, 240_000)
})
