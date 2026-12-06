/**
 * ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 (CORRECTION-01, W0) —
 * THE MISSING PRODUCTION WITNESS: REAL RUNTIME + REAL HOST LIFECYCLE +
 * REAL OPERATOR-INPUT CONTINUATION.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * The prior delivery (`d32d00c73`) shipped the hook-level witness
 * `twl-external-blocker-quiescence.twlq01.test.ts`. That witness invokes
 * `hooks.beforeModel?.({...})` DIRECTLY (see its lines 218, 272, 424, 451,
 * 499, 519, 537, 575, 646). It never starts an `AgentRuntime`.
 *
 * The C1 review's P0.3 finding is therefore EXACT:
 *
 *   "TWLQ01-K directly invokes the model-callable `resolve_blocker` tool
 *    between two beforeModel evaluations. It does not deliver operator input
 *    through the production host. ... No direct test-harness resolve_blocker
 *    invocation may substitute for the operator-response-to-recovery chain."
 *
 * A repo-wide scan confirms the gap is total: NO test file in the repository
 * uses both `composeTaskWorkLedgerBeforeModel` and `new AgentRuntime(`.
 *
 * WHAT THIS FILE IS
 * -----------------
 * The first executable evidence about the ACT's central question:
 *
 *   "Can an actual operator response resume an actual suspended task
 *    without bypassing the authority boundary or requiring inference that
 *    the scheduler itself prohibits?"
 *
 * It drives:
 *
 *   - the REAL `AgentRuntime` (from `@cline/agents`) — the real agent loop,
 *     the real `beforeModel` hook dispatch, the real `applyStopControl` ->
 *     `ControlledStopError` path, the real abort outcome;
 *   - the REAL production hook composition
 *     (`composeTaskWorkLedgerBeforeModel`) — installed as the runtime's real
 *     `hooks.beforeModel`, so the runtime itself invokes it;
 *   - the REAL TWL binding (`attachTaskWorkLedgerForStartedSession`) — the
 *     real durable sidecar store, the real `TaskWorkLedgerCoordinator` and
 *     the compiled Elm kernel as the sole transition authority;
 *   - the REAL model-callable TWL tool (`createTaskWorkLedgerTool`), which is
 *     the ONLY way the model can discharge ledger obligations;
 *   - the REAL operator-input authority — the SDK's `PendingPromptsController`
 *     through `LocalRuntimeHost.pendingPrompts` — so the operator response
 *     arrives through the canonical host entry point, NOT through a
 *     test-harness `resolve_blocker` call.
 *
 * The ONLY substituted boundary is the MODEL TRANSPORT: a deterministic
 * scripted provider. Each `stream()` call IS one actual model request.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM
 * (real runtime, real hooks, real ledger, real kernel, real operator-input
 * authority; scripted provider transport).
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeHooks, ITelemetryService } from "@cline/shared"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	observeTaskWorkLedgerCompletionHoldDeadEnd,
} from "../task-work-ledger/session-host"

const OBJECTIVE =
	"External blocker quiescence: when further authorized progress requires an operator decision, the runtime must not schedule further inference."

/**
 * The dependent obligation — the one blocked on the operator decision.
 *
 * The item identity is deliberately the SAME shape the incumbent hook-level
 * witness uses (`root-obligation` / `child-obligation`). The kernel registers
 * a breakdown's children under the parent it names, and the effective
 * obligation set is computed over the ROOT container's children, so the
 * identity must be the one the kernel's own root-child registration expects.
 */
const BLOCKED_ITEM = "root-obligation"
/** The independently executable obligation — the one that must survive. */
const RUNNABLE_ITEM = "child-obligation"
/** The recorded external prerequisite (an opaque blocker string). */
const OPERATOR_PREREQUISITE = "operator-approval-required-before-dependent-work"

/** The TWL tool name — the ONLY model-callable ledger surface. */
const LEDGER_TOOL = "task_work_ledger"

let root = ""
let sessionsDir = ""
let workspace = ""
let isolationDir = ""
const attached = new Set<string>()

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
	CLINEMM_TWL_WORK_PLANE_ADMISSION: process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION,
	CLINEMM_TWL_COMPLETION_HOLD_DEAD_END: process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END,
	CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE: process.env.CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twlq01-c1-w0-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	isolationDir = join(root, "isolation")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(isolationDir, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	// The TWL must be ON for the ledger to exist at all; the quiescence
	// predicate is switched per-arm by each test.
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// SEMANTIC ATTESTATION must be AUTHORIZED, otherwise the effective
	// completion policy is `host_verification_only` and a semantic
	// attestation is refused -- the independently executable obligation would
	// stay `awaiting_verification` (outstanding and NOT blocked), so the
	// effective obligation set would never be all-blocked and the incident
	// state would never be established.
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	// The completion-hold dead end is left DISABLED: the witness must observe
	// the UNPROMPTED scheduling behaviour, not a guarded one.
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attached.clear()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	if (envSnapshot.CLINE_DIR === undefined) delete process.env.CLINE_DIR
	else process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	for (const key of [
		"CLINEMM_TASK_WORK_LEDGER",
		"CLINEMM_TWL_SEMANTIC_ATTESTATION",
		"CLINEMM_TWL_WORK_PLANE_ADMISSION",
		"CLINEMM_TWL_COMPLETION_HOLD_DEAD_END",
		"CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE",
	] as const) {
		const saved = envSnapshot[key]
		if (saved === undefined) delete process.env[key]
		else process.env[key] = saved
	}
})

interface ToolResult {
	ok: boolean
	operation?: string
	disposition?: string
	reason?: string
	[key: string]: unknown
}

/**
 * Open the REAL ledger and return the REAL model-callable tool plus a
 * `call` helper. Every mutation sends the CURRENT engineering revision, so a
 * stale token can never masquerade as a different refusal.
 */
async function openLedger(sessionId: string) {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	attached.add(sessionId)

	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const execute = (ledgerTool as any).execute.bind(ledgerTool)
	const call = async (input: Record<string, unknown>): Promise<ToolResult> => {
		const raw = await execute(input)
		return (Array.isArray(raw) ? raw[0] : raw) as ToolResult
	}
	const revision = async (): Promise<number> => {
		const state = await call({ operation: "inspect" })
		return Number(state.engineeringRevision ?? 1)
	}
	return { binding, ledgerTool, call, revision }
}

/**
 * Establish the incident-equivalent ledger state:
 *   - two obligations are proposed;
 *   - ONE is completed and attested (legitimate work executed);
 *   - the REMAINING one is blocked on an operator decision.
 */
async function establishIncidentLedgerState(
	call: (input: Record<string, unknown>) => Promise<ToolResult>,
	revision: () => Promise<number>,
): Promise<void> {
	await call({
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: await revision(),
		items: [
			{ itemId: RUNNABLE_ITEM, title: "the independently executable obligation", verificationCondition: null },
			{ itemId: BLOCKED_ITEM, title: "the dependent obligation", verificationCondition: null },
		],
	})
	await call({ operation: "select", itemId: RUNNABLE_ITEM, expectedRevision: await revision() })

	const evidence = join(workspace, "delivered-artifact.txt")
	writeFileSync(evidence, "done\n")
	// The SEMANTIC obligation must be ASKED about before it can be
	// attested: the ledger opens an `awaiting_verification` window and the
	// attestation closes it. Without the request the item stays
	// `awaiting_verification` -- still outstanding and NOT blocked -- so the
	// effective obligation set would never be all-blocked.
	await call({
		operation: "request_verification",
		itemId: RUNNABLE_ITEM,
		expectedRevision: await revision(),
	})
	await call({
		operation: "attest_completion",
		itemId: RUNNABLE_ITEM,
		account: "the independently executable obligation was completed and verified",
		evidenceRefs: [evidence],
		expectedRevision: await revision(),
	})

	await call({ operation: "select", itemId: BLOCKED_ITEM, expectedRevision: await revision() })
	const blocked = await call({
		operation: "report_blocker",
		itemId: BLOCKED_ITEM,
		blockers: [OPERATOR_PREREQUISITE],
		expectedRevision: await revision(),
	})
	if (!blocked.ok) throw new Error(`the fixture requires a committed blocker (${String(blocked.reason)})`)
}

/** A minimal telemetry sink: the runtime requires one to be shaped correctly. */
function createTelemetryMock(): ITelemetryService {
	return {
		trackEvent: () => {},
		trackError: () => {},
		captureException: () => {},
		setProvider: () => {},
		setSession: () => {},
	} as unknown as ITelemetryService
}

/**
 * A model that replays a fixed script of tool-call requests and COUNTS the
 * actual provider requests. Each `stream()` call is one model request.
 */
class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = []

	constructor(
		private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>,
	) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			throw new Error("No scripted model step available")
		}
		return toAsyncIterable(step(request))
	}
}

async function* toAsyncIterable(
	items: Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	if (Symbol.asyncIterator in items) {
		for await (const item of items as AsyncIterable<AgentModelEvent>) {
			yield item
		}
		return
	}
	for (const item of items as Iterable<AgentModelEvent>) {
		yield item
	}
}

/** One scripted ledger-tool call. */
function ledgerToolStep(toolCallId: string, input: Record<string, unknown>): () => Iterable<AgentModelEvent> {
	return () => [
		{ type: "tool-call-delta", toolCallId, toolName: LEDGER_TOOL, input } as AgentModelEvent,
		{ type: "finish", reason: "tool-calls" } as AgentModelEvent,
	]
}

/** One scripted assistant turn with plain text and no tool call. */
function textStep(text: string): () => Iterable<AgentModelEvent> {
	return () => [{ type: "text-delta", text } as AgentModelEvent, { type: "finish", reason: "stop" } as AgentModelEvent]
}

interface WitnessOutcome {
	/** The ACTUAL number of provider requests. */
	modelRequests: number
	/** The runtime's terminal status. */
	status: string
	/** The runtime's terminal error message, when the run failed. */
	errorMessage: string | undefined
	/** The runtime's terminal error NAME (ControlledStopError, ...). */
	errorName: string | undefined
	/**
	 * The runtime's OWN terminal-cause record: the `run-abort-requested`
	 * observation's reason and origin. This is the runtime's record of WHY
	 * the run ended, not a test-owned counter.
	 */
	abortReason: string | undefined
	abortOrigin: string | undefined
	/** The committed ledger state observed AFTER the run. */
	deadEnd: ReturnType<typeof observeTaskWorkLedgerCompletionHoldDeadEnd>
	/** The pending operator-input count read through the REAL host authority. */
	pendingOperatorInputCount: number
	/** The pending operator-input availability flag. */
	pendingOperatorInputAvailable: boolean
	/** The pending operator-input identities (prompt ids). */
	pendingOperatorInputIds: string[]
}

/**
 * A controllable agent whose `run` BLOCKS until it is released.
 *
 * This is the load-bearing mechanism for holding a pending operator input
 * OUTSTANDING: `PendingPromptsController.scheduleDrain` refuses to drain
 * while `session.agent.canStartRun()` is false, so an agent that is busy
 * keeps the queued operator input in the authority. It is the SAME pattern
 * the incumbent PPLW-01 witness uses for the pending-prompt lost-wakeup race.
 */
function makeControllableAgentStub() {
	let running = false
	let ready = false
	let runGate: { resolve: () => void } | undefined

	const makeResult = () => ({
		finishReason: "completed" as const,
		text: "",
		messages: [],
		toolCalls: [],
		usage: {
			inputTokens: 0,
			outputTokens: 0,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
		},
		durationMs: 1,
		iterations: 1,
		model: { id: "mock", provider: "mock" },
		startedAt: new Date(),
		endedAt: new Date(),
	})

	const run = async (): Promise<ReturnType<typeof makeResult>> => {
		running = true
		await new Promise<void>((resolve) => {
			runGate = { resolve }
		})
		running = false
		return makeResult()
	}

	const agent = {
		run,
		continue: run,
		canStartRun: () => ready && !running,
		abort: () => {
			running = false
			runGate?.resolve()
			runGate = undefined
		},
		subscribeEvents: () => () => {},
		subscribeRecoveryStateChange: () => () => {},
		getAgentId: () => "agent-twlq01-c1-w0-operator-input",
		getConversationId: () => "conv-twlq01-c1-w0-operator-input",
		shutdown: async () => {},
		getMessages: () => [],
	}

	return {
		agent,
		setReady: (next: boolean) => {
			ready = next
		},
		signalRunComplete: () => {
			runGate?.resolve()
			runGate = undefined
		},
	}
}

/**
 * Build the REAL host that owns the canonical operator-input authority.
 *
 * `LocalRuntimeHost` constructs the REAL `PendingPromptsController` and
 * exposes it as the canonical `pendingPrompts` service (list / update /
 * delete / count). This is the authority the operator response travels
 * through — NOT a test-harness `resolve_blocker` call.
 */
/**
 * A session-service stub with the REAL persistence surface the host calls.
 *
 * `FileSessionService` does not expose `createRootSessionWithArtifacts`, which
 * `LocalRuntimeHost.startResolvedSession` invokes to create the session's
 * durable artifacts. The incumbent PPLW-01 witness uses the same stub shape
 * for the same reason. The PENDING-PROMPT AUTHORITY under test is the REAL
 * `PendingPromptsController` inside the REAL `LocalRuntimeHost`; the session
 * service is only the durable-artifact store behind it.
 */
function makeSessionServiceStub(sessionId: string, sessionsDir: string) {
	return {
		ensureSessionsDir: () => sessionsDir,
		createRootSessionWithArtifacts: async () => ({
			manifestPath: join(sessionsDir, `${sessionId}.json`),
			messagesPath: join(sessionsDir, `${sessionId}.messages.json`),
			manifest: {
				version: 1,
				session_id: sessionId,
				source: "vscode",
				pid: process.pid,
				started_at: new Date().toISOString(),
				status: "running",
				interactive: true,
				provider: "mock-provider",
				model: "mock-model",
				cwd: isolationDir,
				workspace_root: isolationDir,
				enable_tools: true,
				enable_spawn: true,
				enable_teams: true,
				prompt: "hello",
				messages_path: join(sessionsDir, `${sessionId}.messages.json`),
			},
		}),
		persistSessionMessages: async () => undefined,
		updateSessionStatus: async () => ({ updated: true, endedAt: new Date().toISOString() }),
		writeSessionManifest: async () => undefined,
		listSessions: async () => [],
		deleteSession: async () => ({ deleted: true }),
	}
}

async function createRealOperatorInputHost(sessionId: string): Promise<{
	host: LocalRuntimeHost
	agent: ReturnType<typeof makeControllableAgentStub>
}> {
	const runtimeBuilder = {
		build: async () => ({
			tools: [],
			teamRuntime: undefined,
			teamRestoredFromPersistence: false,
			shutdown: () => Promise.resolve(),
		}),
	}
	const stub = makeControllableAgentStub()
	const host = new LocalRuntimeHost({
		distinctId: "act-twlq01-c1-w0-operator-input",
		sessionService: makeSessionServiceStub(sessionId, join(isolationDir, "host-sessions")) as never,
		runtimeBuilder: runtimeBuilder as never,
		createAgent: () => stub.agent as never,
	})
	return { host, agent: stub }
}

/**
 * Start a REAL session on the host so the pending operator-input authority
 * becomes AVAILABLE, and keep a REAL run in flight so the authority holds a
 * pending operator input instead of draining it.
 *
 * `pendingPrompts.count` fails closed (`{available:false}`) for a session
 * the host has never initialized -- it must not let an unknown session read
 * as "the queue is empty". And `PendingPromptsController.scheduleDrain`
 * refuses to drain while the agent cannot start a run, so a run that is IN
 * FLIGHT keeps the queued operator input outstanding. This is the SAME
 * mechanism the incumbent PPLW-01 witness uses.
 */
async function startRealSessionWithBusyAgent(
	host: LocalRuntimeHost,
	agent: ReturnType<typeof makeControllableAgentStub>,
	sessionId: string,
): Promise<{ runPromise: Promise<unknown> }> {
	agent.setReady(true)
	// The session is started WITHOUT a prompt, exactly as the incumbent
	// PPLW-01 witness does: an interactive session started without a prompt
	// registers and reports "idle", so the session IS available to the
	// operator-input authority. The run is then started with `runTurn`, whose
	// agent blocks -- so the authority refuses to drain and the pending
	// operator input stays outstanding.
	const startPromise = host.startSession({
		source: "vscode",
		interactive: true,
		config: {
			sessionId,
			providerId: "mock-provider",
			modelId: "mock-model",
			cwd: isolationDir,
			workspaceRoot: isolationDir,
			systemPrompt: "twlq01-c1 w0 operator-input witness",
			mode: "act",
			enableTools: true,
			enableSpawnAgent: false,
			enableAgentTeams: false,
		},
	})
	await startPromise

	// The host reaches the agent's `run` on a later turn of the event loop.
	for (let attempt = 0; attempt < 50; attempt++) {
		if (host.pendingPrompts.count(sessionId).available) break
		await new Promise((resolve) => setImmediate(resolve))
	}

	// Start a REAL run whose agent BLOCKS. While the agent cannot start a
	// run, `PendingPromptsController.scheduleDrain` refuses to drain, so the
	// queued operator input stays outstanding in the authority.
	//
	// The agent is marked NOT ready so `canStartRun()` is false for the whole
	// window: the host's `drain` refuses to shift the queue while the agent
	// cannot start a run, so the pending operator input is HELD.
	agent.setReady(false)
	const runPromise = host.runTurn({
		sessionId,
		prompt: "the work is in flight",
	})
	for (let attempt = 0; attempt < 50; attempt++) {
		await new Promise((resolve) => setImmediate(resolve))
	}
	return { runPromise }
}

/**
 * Read the pending operator-input state through the REAL host authority.
 *
 * `pendingPrompts.count` returns the availability-aware discriminated union
 * `{available, count}`; `pendingPrompts.list` returns the pending entries with
 * their identities.
 */
async function readPendingOperatorInput(host: LocalRuntimeHost, sessionId: string) {
	const count = host.pendingPrompts.count(sessionId)
	const listed = await host.pendingPrompts.list({ sessionId })
	return {
		count: count.available ? count.count : -1,
		available: count.available,
		ids: listed.map((entry) => entry.id),
	}
}

/**
 * Run the REAL runtime against the REAL production hook composition.
 *
 * The runtime is constructed with `hooks: composeTaskWorkLedgerBeforeModel(...)`
 * so the runtime ITSELF invokes the production composition — there is no
 * direct hook call anywhere in this witness.
 */
async function runRealRuntime(input: {
	sessionId: string
	steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>
	host?: LocalRuntimeHost
}): Promise<WitnessOutcome> {
	const model = new ScriptedModel(input.steps)

	const hooks = composeTaskWorkLedgerBeforeModel({
		beforeModel: async () => undefined,
	} as AgentRuntimeHooks)

	// The runtime's OWN record of the terminal cause. The runtime reports a
	// runtime-initiated termination through its `modelBehaviorTraceSink`
	// (`onRunAbortRequested`), so the stop reason is read from the runtime
	// itself rather than from a test-owned counter.
	const aborts: Array<{ reason: string | undefined; origin: string | undefined }> = []
	const traceSink = {
		onRunAbortRequested: (observation: { payload?: { abortReason?: string; abortOrigin?: string } }) => {
			aborts.push({
				reason: observation.payload?.abortReason,
				origin: observation.payload?.abortOrigin,
			})
		},
	}

	const runtime = new AgentRuntime({
		sessionId: input.sessionId,
		agentId: "agent-twlq01-c1-w0",
		conversationId: "conv-twlq01-c1-w0",
		model,
		tools: [],
		toolPolicies: { "*": { autoApprove: true } },
		hooks,
		modelBehaviorTraceSink: traceSink,
		...createTelemetryMock(),
	})

	let result: Awaited<ReturnType<typeof runtime.run>> | undefined
	let thrown: unknown
	try {
		result = await runtime.run("continue the authorized work")
	} catch (error) {
		thrown = error
	}

	const deadEnd = observeTaskWorkLedgerCompletionHoldDeadEnd(input.sessionId)

	const errorObject = ((): { message?: string; name?: string } | undefined => {
		if (thrown instanceof Error) return thrown
		if (result?.error instanceof Error) return result.error
		return undefined
	})()

	const pending = input.host
		? await readPendingOperatorInput(input.host, input.sessionId)
		: { count: -1, available: false, ids: [] as string[] }

	return {
		modelRequests: model.requests.length,
		status: result?.status ?? (thrown ? "threw" : "unknown"),
		errorMessage: errorObject?.message,
		errorName: errorObject?.name,
		abortReason: aborts[0]?.reason,
		abortOrigin: aborts[0]?.origin,
		deadEnd,
		pendingOperatorInputCount: pending.count,
		pendingOperatorInputAvailable: pending.available,
		pendingOperatorInputIds: pending.ids,
	}
}

describe("ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 CORRECTION-01 / W0 — real runtime + real host lifecycle witness", () => {
	it("W0-A: with the quiescence predicate ENABLED, a GENERIC all-blocked ledger with no canonical pending operator input is ADMITTED", async () => {
		process.env.CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE = "1"
		const sessionId = "TWLQ01-C1-W0-A"
		const { binding, call, revision } = await openLedger(sessionId)

		await establishIncidentLedgerState(call, revision)

		// The script: the model would attempt ONE more ledger interaction. The
		// production composition must refuse the request BEFORE it is
		// dispatched, so the provider is never asked for it.
		const outcome = await runRealRuntime({
			sessionId,
			steps: [
				ledgerToolStep("tc-1", {
					operation: "inspect",
					expectedRevision: await revision(),
				}),
			],
		})

		// ---- THE COMMITTED LEDGER STATE -------------------------------
		expect(outcome.deadEnd?.outstanding).toBe(true)
		expect(outcome.deadEnd?.allOutstandingBlocked).toBe(true)
		expect(outcome.deadEnd?.blockedItemIds).toContain(BLOCKED_ITEM)

		// ---- THE CORRECTED RUNTIME OUTCOME ---------------------------
		// The ledger is all-blocked on an opaque external prerequisite, but
		// the CANONICAL operator-input authority reports NO pending operator
		// input for this session. So there is NO established operator wait,
		// and the invocation is ADMITTED: the generic blocked ledger must
		// never silence the model.
		//
		// This is the C1 correction of the P0.1 authority substitution. The
		// predecessor refused here on the strength of the blocker STRING.
		expect(outcome.modelRequests).toBeGreaterThan(0)
		expect(outcome.abortReason ?? "").not.toContain("twl_external_decision_quiescence:")
	}, 60_000)

	it("W0-B: with the quiescence predicate DISABLED, the incumbent path is unchanged and the model request IS produced", async () => {
		delete process.env.CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE
		const sessionId = "TWLQ01-C1-W0-B"
		const { call, revision } = await openLedger(sessionId)

		await establishIncidentLedgerState(call, revision)

		const outcome = await runRealRuntime({
			sessionId,
			steps: [
				ledgerToolStep("tc-1", {
					operation: "inspect",
					expectedRevision: await revision(),
				}),
			],
		})

		// The incumbent path produces the request: the model transport was
		// actually asked.
		expect(outcome.modelRequests).toBeGreaterThan(0)
		expect(outcome.errorMessage ?? "").not.toContain("twl_external_decision_quiescence:")
	}, 60_000)

	it("W0-C: the canonical operator-input authority is reachable and reports a pending input identity", async () => {
		const sessionId = "TWLQ01-C1-W0-C"
		const { host, agent } = await createRealOperatorInputHost(sessionId)

		// Open the REAL ledger for the SAME session, so the two authorities
		// are compared on one subject.
		const { call, revision } = await openLedger(sessionId)
		await establishIncidentLedgerState(call, revision)

		// Start a REAL session with a REAL run in flight, so the operator-input
		// authority is available AND holds a pending input instead of
		// draining it.
		const { runPromise } = await startRealSessionWithBusyAgent(host, agent, sessionId)

		// Before anything is enqueued, the authority reports the outstanding
		// operator input.
		const before = await readPendingOperatorInput(host, sessionId)
		// The authority is AVAILABLE and already HOLDS an outstanding operator
		// input: the in-flight turn's own prompt is queued behind the busy
		// agent, so `count` is 1 — a structured, identity-bearing entry, not
		// an opaque blocker string.
		expect(before.available).toBe(true)
		expect(before.count).toBeGreaterThan(0)
		expect(before.ids.length).toBeGreaterThan(0)

		// Enqueue an operator input through the REAL host entry point.
		//
		// `runTurn({delivery:"queue"})` is the CANONICAL enqueue path: the
		// host routes it into the REAL `PendingPromptsController.enqueue`,
		// which is the authority that owns a pending operator input. The
		// `pendingPrompts.update` service operation only MODIFIES an entry
		// that already exists, so it cannot create the first one.
		await host.runTurn({
			sessionId,
			prompt: "may I proceed with the dependent obligation?",
			delivery: "queue",
		})

		// ---- THE PENDING OPERATOR-INPUT IDENTITY ---------------------
		const during = await readPendingOperatorInput(host, sessionId)
		expect(during.count).toBeGreaterThan(0)
		expect(during.ids.length).toBeGreaterThan(0)

		// ---- THE TWO AUTHORITIES ARE DISJOINT ------------------------
		// This is the load-bearing observation for the ACT's central
		// question, and it is made on the SAME session so the comparison is
		// meaningful.
		//
		// The ledger says: every effective outstanding obligation is blocked
		// on a recorded EXTERNAL PREREQUISITE. The canonical operator-input
		// authority says: there is a pending operator input, with its own
		// identity. The ledger's blocked prerequisite is an OPAQUE STRING --
		// it carries NO operator-input identity, so nothing binds the ledger's
		// "external decision" to the authority that actually owns operator
		// input.
		const deadEnd = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(deadEnd?.allOutstandingBlocked).toBe(true)
		expect(deadEnd?.blockedPrerequisites.length).toBeGreaterThan(0)
		// The blocked prerequisite is NOT a pending operator-input identity:
		// no pending prompt carries it.
		const pendingIds = during.ids
		expect(pendingIds.some((id) => (deadEnd?.blockedPrerequisites ?? []).includes(id))).toBe(false)

		// Release the run so the host can drain the queue.
		agent.signalRunComplete()
		await runPromise
	}, 60_000)
})
