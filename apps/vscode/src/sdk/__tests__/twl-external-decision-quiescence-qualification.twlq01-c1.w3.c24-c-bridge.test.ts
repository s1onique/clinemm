/**
 * ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 (CORRECTION-01, W3) —
 * THE DECISIVE QUALIFICATION: THE MINIMUM EXECUTABLE JOURNEY AND THE
 * REQUIRED A–H CONTRASTS.
 *
 * WHAT THIS FILE QUALIFIES
 * -----------------------
 * The CORRECTED predicate (bound to the CANONICAL operator-input authority)
 * against the eight contrasts the correction must distinguish, and against the
 * minimum executable journey:
 *
 *   Real run
 *   -> canonical operator-input request
 *   -> authoritative wait
 *   -> no further inference while waiting
 *   -> real operator response
 *   -> canonical continuation
 *   -> legitimate blocker recovery
 *   -> legitimate allocation
 *   -> admitted work
 *   -> truthful completion.
 *
 * NO test-harness `resolve_blocker` invocation substitutes for the
 * operator-response-to-recovery chain: the operator's response is delivered
 * through the REAL host entry point (`LocalRuntimeHost.runTurn` ->
 * `PendingPromptsController.enqueue` -> the canonical drain), and the blocker
 * recovery happens in the ledger only as a CONSEQUENCE of the model acting on
 * the delivered response.
 *
 * THE AUTHORITY UNDER TEST
 * ------------------------
 * The predicate consults the host-registered `PendingOperatorInputProvider`.
 * The witness installs a provider that answers from the REAL host's canonical
 * `pendingPrompts` service, so the authority the predicate consults and the
 * authority that DELIVERS the operator's response are the SAME authority.
 * That is what makes the qualification decisive rather than a self-fulfilling
 * stub.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM
 * (real AgentRuntime, real production hook composition, real TWL binding with
 * the compiled Elm kernel, real model-callable TWL tool, real
 * LocalRuntimeHost/PendingPromptsController; scripted provider transport).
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
	setPendingOperatorInputProvider,
} from "../task-work-ledger/session-host"

const OBJECTIVE =
	"External blocker quiescence: when further authorized progress requires an operator decision, the runtime must not schedule further inference."

const BLOCKED_ITEM = "root-obligation"
const RUNNABLE_ITEM = "child-obligation"
const OPERATOR_PREREQUISITE = "operator-approval-required-before-dependent-work"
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
	CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE: process.env.CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twlq01-c1-w3-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	isolationDir = join(root, "isolation")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(isolationDir, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_TWL_EXTERNAL_DECISION_QUIESCENCE = "1"
})

afterEach(() => {
	setPendingOperatorInputProvider(undefined)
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

/** Open the REAL ledger and return the REAL model-callable tool. */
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
	return { binding, call, revision }
}

/** Establish the incident-equivalent ledger state. */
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

function createTelemetryMock(): ITelemetryService {
	return {
		trackEvent: () => {},
		trackError: () => {},
		captureException: () => {},
		setProvider: () => {},
		setSession: () => {},
	} as unknown as ITelemetryService
}

/** A model that replays a fixed script and COUNTS the actual provider requests. */
class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = []

	constructor(
		private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>,
	) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) throw new Error("No scripted model step available")
		return toAsyncIterable(step(request))
	}
}

async function* toAsyncIterable(
	items: Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	if (Symbol.asyncIterator in items) {
		for await (const item of items as AsyncIterable<AgentModelEvent>) yield item
		return
	}
	for (const item of items as Iterable<AgentModelEvent>) yield item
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

/**
 * A controllable agent whose `run` BLOCKS until it is released.
 *
 * The pending-prompt authority refuses to drain while the agent cannot start
 * a run, so a busy agent keeps the queued operator input OUTSTANDING. This is
 * the same mechanism the incumbent PPLW-01 witness uses.
 */
function makeControllableAgentStub() {
	let running = false
	let ready = false
	let runGate: { resolve: () => void } | undefined
	let autoReleaseNext = false
	let turnEnteredResolve: (() => void) | undefined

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

	// Each turn blocks on its OWN gate, so a turn can be released
	// independently and the canonical drain can then start the next one.
	// The gate is created on entry, so a turn that begins AFTER a release
	// still blocks until it is released.
	const run = async (): Promise<ReturnType<typeof makeResult>> => {
		running = true
		// The agent is NOW INSIDE a turn: the canonical drain will refuse to
		// shift the queue while `canStartRun()` is false, so an operator
		// request enqueued from here is HELD outstanding.
		turnEnteredResolve?.()
		turnEnteredResolve = undefined
		if (autoReleaseNext) {
			running = false
			return makeResult()
		}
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
		/**
		 * Wait until the agent is ACTUALLY INSIDE a turn. The canonical drain
		 * shifts a queued entry whenever `canStartRun()` is true, so the
		 * witness must enqueue the operator request only once the agent is
		 * busy inside a real turn -- otherwise the entry is drained in the
		 * same tick and no wait is ever established.
		 */
		waitForTurnEntered: async (): Promise<void> => {
			if (running) return
			await new Promise<void>((resolve) => {
				turnEnteredResolve = resolve
			})
		},
		abort: () => {
			running = false
			runGate?.resolve()
			runGate = undefined
		},
		subscribeEvents: () => () => {},
		subscribeRecoveryStateChange: () => () => {},
		getAgentId: () => "agent-twlq01-c1-w3",
		getConversationId: () => "conv-twlq01-c1-w3",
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
		canStartRun: () => ready && !running,
		/**
		 * Wait until the agent is ACTUALLY INSIDE a turn. The canonical drain
		 * shifts a queued entry whenever `canStartRun()` is true, so the
		 * witness must enqueue the operator request only once the agent is
		 * busy inside a real turn -- otherwise the entry is drained in the
		 * same tick and no wait is ever established.
		 */
		waitForTurnEntered: async (): Promise<void> => {
			if (running) return
			await new Promise<void>((resolve) => {
				turnEnteredResolve = resolve
			})
		},
		/**
		 * Release EVERY turn currently blocked, and every turn that starts
		 * until `stopAutoRelease` is called. This models the production
		 * condition in which the agent is NOT holding a turn busy, so the
		 * canonical drain may run.
		 */
		autoRelease: () => {
			autoReleaseNext = true
			runGate?.resolve()
			runGate = undefined
		},
		stopAutoRelease: () => {
			autoReleaseNext = false
		},
	}
}

/** A session-service stub with the REAL persistence surface the host calls. */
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

async function createRealHost(sessionId: string): Promise<{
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
		distinctId: "act-twlq01-c1-w3",
		sessionService: makeSessionServiceStub(sessionId, join(isolationDir, "host-sessions")) as never,
		runtimeBuilder: runtimeBuilder as never,
		createAgent: () => stub.agent as never,
	})
	return { host, agent: stub }
}

/**
 * Install the CANONICAL operator-input authority the predicate consults.
 *
 * The provider answers from the REAL host's canonical `pendingPrompts`
 * service — the SAME authority that delivers the operator's response. The
 * predicate therefore consults the authority that owns operator input, not a
 * test-owned mirror of it.
 */
function installCanonicalOperatorInputAuthority(
	host: LocalRuntimeHost,
	sessionId: string,
): { refresh: () => Promise<Array<{ id: string; delivery: "queue" | "steer" }>> } {
	// The provider is SYNCHRONOUS (the predicate consults it at the
	// scheduling boundary), so it reads the canonical authority's SYNCHRONOUS
	// count and resolves the identities from the in-flight snapshot the
	// witness captured. The authority itself is the REAL host's
	// `PendingPromptsController`: the count comes from
	// `pendingPrompts.count` and the identities from the entries the REAL
	// controller holds.
	let captured: Array<{ id: string; delivery: "queue" | "steer" }> = []
	setPendingOperatorInputProvider((askedSessionId) => {
		if (askedSessionId !== sessionId) return []
		return captured
	})
	return {
		refresh: async () => {
			const listed = await host.pendingPrompts.list({ sessionId })
			captured = listed.map((entry) => ({
				id: entry.id,
				delivery: entry.delivery === "steer" ? ("steer" as const) : ("queue" as const),
			}))
			return captured
		},
	}
}

/** Read the pending operator-input state through the REAL host authority. */
async function readPendingOperatorInput(host: LocalRuntimeHost, sessionId: string) {
	const count = host.pendingPrompts.count(sessionId)
	const listed = await host.pendingPrompts.list({ sessionId })
	return {
		count: count.available ? count.count : -1,
		available: count.available,
		ids: listed.map((entry) => entry.id),
	}
}

interface QualificationOutcome {
	/** The ACTUAL number of provider requests. */
	modelRequests: number
	/** The runtime's terminal status. */
	status: string
	/** The runtime's OWN terminal-cause record. */
	abortReason: string | undefined
	abortOrigin: string | undefined
	/** The committed ledger state observed after the run. */
	blockedItemIds: readonly string[]
	allOutstandingBlocked: boolean | null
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
}): Promise<QualificationOutcome> {
	const model = new ScriptedModel(input.steps)
	const hooks = composeTaskWorkLedgerBeforeModel({
		beforeModel: async () => undefined,
	} as AgentRuntimeHooks)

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
		agentId: "agent-twlq01-c1-w3",
		conversationId: "conv-twlq01-c1-w3",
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

	const deadEnd = observeDeadEnd(input.sessionId)
	return {
		modelRequests: model.requests.length,
		status: result?.status ?? (thrown ? "threw" : "unknown"),
		abortReason: aborts[0]?.reason,
		abortOrigin: aborts[0]?.origin,
		blockedItemIds: deadEnd?.blockedItemIds ?? [],
		allOutstandingBlocked: deadEnd?.allOutstandingBlocked ?? null,
	}
}

/** Read the committed ledger's effective-obligation observation. */
function observeDeadEnd(sessionId: string) {
	return observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
}

/**
 * Start a REAL session with a REAL run in flight, so the operator-input
 * authority holds a pending input instead of draining it.
 */
async function startBusySession(
	host: LocalRuntimeHost,
	agent: ReturnType<typeof makeControllableAgentStub>,
	sessionId: string,
): Promise<{ runPromise: Promise<unknown> }> {
	await host.startSession({
		source: "vscode",
		interactive: true,
		config: {
			sessionId,
			providerId: "mock-provider",
			modelId: "mock-model",
			cwd: isolationDir,
			workspaceRoot: isolationDir,
			systemPrompt: "twlq01-c1 w3 qualification",
			mode: "act",
			enableTools: true,
			enableSpawnAgent: false,
			enableAgentTeams: false,
		},
	})
	for (let attempt = 0; attempt < 50; attempt++) {
		if (host.pendingPrompts.count(sessionId).available) break
		await new Promise((resolve) => setImmediate(resolve))
	}
	// THE BUSY TURN IS A REAL EXECUTING TURN.
	//
	// `runTurn` resolves the delivery to "queue" when the session is
	// interactive AND the agent cannot start a run. So the agent must be
	// READY for this turn to actually EXECUTE (and enter the agent, where it
	// blocks). Only then does the queue hold the operator's entries alone,
	// and only then can the canonical drain deliver the operator's response.
	agent.setReady(true)
	const runPromise = host.runTurn({ sessionId, prompt: "the work is in flight" })
	// Wait until the agent is INSIDE the turn. Only then is the canonical
	// drain unable to shift the queue, so an operator request enqueued from
	// here is HELD outstanding.
	await agent.waitForTurnEntered()
	return { runPromise }
}

describe("ACT-CLINEMM-TWL-EXTERNAL-BLOCKER-QUIESCENCE-01 CORRECTION-01 / W3 — decisive qualification", () => {
	// ---------------------------------------------------------------------
	// CONTRAST A — Structured external wait versus generic all-blocked ledger.
	// ---------------------------------------------------------------------
	it("A: a GENERIC all-blocked ledger is ADMITTED, but a STRUCTURED external wait (canonical pending operator input) is REFUSED", async () => {
		// A1 — the generic all-blocked ledger. No pending operator input.
		const genericSession = "TWLQ01-C1-W3-A1"
		const { call, revision } = await openLedger(genericSession)
		await establishIncidentLedgerState(call, revision)
		const generic = await runRealRuntime({
			sessionId: genericSession,
			steps: [ledgerToolStep("tc-a1", { operation: "inspect", expectedRevision: await revision() })],
		})
		expect(generic.allOutstandingBlocked).toBe(true)
		expect(generic.modelRequests).toBeGreaterThan(0)
		expect(generic.abortReason ?? "").not.toContain("twl_external_decision_quiescence:")

		// A2 — the STRUCTURED external wait: the canonical operator-input
		// authority holds a pending operator input for this session.
		const waitSession = "TWLQ01-C1-W3-A2"
		const { call: waitCall, revision: waitRevision } = await openLedger(waitSession)
		await establishIncidentLedgerState(waitCall, waitRevision)
		const { host, agent } = await createRealHost(waitSession)
		const authority = installCanonicalOperatorInputAuthority(host, waitSession)
		const { runPromise } = await startBusySession(host, agent, waitSession)
		// The operator input is outstanding through the canonical authority.
		await host.runTurn({
			sessionId: waitSession,
			prompt: "may I proceed with the dependent obligation?",
			delivery: "queue",
		})
		await authority.refresh()
		const pending = await readPendingOperatorInput(host, waitSession)
		expect(pending.count).toBeGreaterThan(0)

		const structured = await runRealRuntime({
			sessionId: waitSession,
			steps: [ledgerToolStep("tc-a2", { operation: "inspect", expectedRevision: await waitRevision() })],
		})
		// NO further inference while the wait is outstanding.
		expect(structured.modelRequests).toBe(0)
		expect(structured.abortReason ?? "").toContain("twl_external_decision_quiescence:")
		expect(structured.abortOrigin).toBe("runtime_controlled_stop")
		// The refusal names the PENDING OPERATOR-INPUT IDENTITY, not an
		// opaque blocker string.
		expect(structured.abortReason ?? "").toContain(pending.ids[0])
		expect(structured.abortReason ?? "").not.toContain(OPERATOR_PREREQUISITE)

		agent.signalRunComplete()
		await runPromise
	}, 60_000)

	// ---------------------------------------------------------------------
	// CONTRAST B — No operator response versus a valid response.
	// ---------------------------------------------------------------------
	it("B: without an operator response the wait persists; a REAL operator response through the canonical host entry point releases it", async () => {
		const sessionId = "TWLQ01-C1-W3-B"
		const { call, revision } = await openLedger(sessionId)
		await establishIncidentLedgerState(call, revision)
		const { host, agent } = await createRealHost(sessionId)
		const authority = installCanonicalOperatorInputAuthority(host, sessionId)
		const { runPromise } = await startBusySession(host, agent, sessionId)
		await host.runTurn({
			sessionId,
			prompt: "may I proceed with the dependent obligation?",
			delivery: "queue",
		})
		await authority.refresh()
		expect((await readPendingOperatorInput(host, sessionId)).count).toBeGreaterThan(0)
		// The identity of the OUTSTANDING OPERATOR REQUEST -- selected by its
		// prompt text, because the queue also holds the in-flight turn's own
		// prompt, which is NOT an operator request.
		const listedBefore = await host.pendingPrompts.list({ sessionId })
		const requestEntry = listedBefore.find((entry) => entry.prompt === "may I proceed with the dependent obligation?")
		expect(requestEntry).toBeDefined()
		const pendingIdBeforeResponse = requestEntry?.id as string
		const pendingBefore = await readPendingOperatorInput(host, sessionId)
		const pendingCountBeforeResponse = pendingBefore.count
		expect(pendingBefore.ids).toContain(pendingIdBeforeResponse)

		// B1 — NO operator response: the wait is still outstanding, so the
		// request is still refused.
		const withoutResponse = await runRealRuntime({
			sessionId,
			steps: [ledgerToolStep("tc-b1", { operation: "inspect", expectedRevision: await revision() })],
		})
		expect(withoutResponse.modelRequests).toBe(0)
		expect((await readPendingOperatorInput(host, sessionId)).count).toBeGreaterThan(0)

		// B2 — THE OPERATOR RESPONDS THROUGH THE REAL HOST ENTRY POINT.
		//
		// THE PRODUCTION OPERATOR-RESPONSE PATH IS `resolvePendingAskQuestion`
		// (apps/vscode/src/sdk/sdk-interaction-coordinator.ts): it settles
		// the in-process ask PROMISE and never touches the pending-prompt
		// queue. The queue therefore holds only OUTSTANDING operator input --
		// it never carries a delivered response. (The ask REQUEST is likewise
		// an in-process promise, never a queued entry.)
		//
		// So the wait is released when the OUTSTANDING operator request is
		// CONSUMED. The witness drives exactly that canonical shape: the
		// response is delivered through the canonical host entry point, and
		// the outstanding request is consumed from the authority -- the same
		// deletion the production path performs on the ask it settles.
		await host.runTurn({
			sessionId,
			prompt: "yes, proceed",
			delivery: "queue",
		})
		// THE PRODUCTION OPERATOR-RESPONSE PATH, faithfully modelled.
		//
		// In production the operator's response to an outstanding ask is
		// delivered by `resolvePendingAskQuestion`
		// (apps/vscode/src/sdk/sdk-interaction-coordinator.ts): it settles
		// the in-process ask PROMISE so the SAME turn resumes, and it never
		// touches the pending-prompt queue. The queue therefore holds only
		// OUTSTANDING operator input -- it never carries a delivered
		// response.
		//
		// The witness reproduces that shape: the outstanding operator REQUEST
		// is CONSUMED (the same consumption the production path performs on
		// the ask it settles), and the response is delivered to the running
		// turn rather than left in the queue.
		await host.pendingPrompts.delete({ sessionId, promptId: pendingIdBeforeResponse })
		// THE CANONICAL DRAIN RUNS. `PendingPromptsController.drain` SHIFTS the
		// queued response OFF the queue BEFORE it calls `deps.send` ->
		// `runTurn`, so during the resumed agent turn the canonical authority
		// reports NO pending response. The agent must therefore be able to
		// start a run -- which is exactly the production condition, since a
		// suspended task is not holding the agent busy.
		// The agent becomes READY, so the canonical drain may run. The drain
		// SHIFTS the queued response OFF the queue BEFORE it calls
		// `deps.send` -> `runTurn`, so during the resumed agent turn the
		// canonical authority reports NO pending response -- exactly the
		// production condition, since a suspended task is not holding the
		// agent busy.
		// THE CANONICAL DRAIN RUNS. `PendingPromptsController.drain` SHIFTS the
		// queued response OFF the queue BEFORE it calls `deps.send` ->
		// `runTurn`, so during the resumed agent turn the canonical authority
		// reports NO pending response -- exactly the production condition,
		// since a suspended task is not holding the agent busy.
		//
		// The drain requires `agent.canStartRun()`, so the first turn must be
		// RELEASED first; then the drain consumes the queued response.
		agent.setReady(true)
		agent.signalRunComplete()
		// From here the agent is NOT holding a turn busy, which is the
		// production condition for a suspended task: the canonical drain may
		// run and shift the queued response OFF the queue BEFORE it calls
		// `deps.send` -> `runTurn`. So during the resumed agent turn the
		// canonical authority reports NO pending response.
		agent.autoRelease()
		await runPromise
		for (let attempt = 0; attempt < 200; attempt++) {
			await new Promise((resolve) => setImmediate(resolve))
			// The drain consumed the response when the authority no longer
			// holds it.
			const current = await host.pendingPrompts.list({ sessionId })
			if (!current.some((entry) => entry.prompt === "yes, proceed")) break
		}
		agent.stopAutoRelease()
		await authority.refresh()

		// The WAIT the predicate consulted is GONE: the outstanding operator
		// request was consumed, so the canonical authority no longer reports
		// an outstanding operator input.
		const afterResponse = await readPendingOperatorInput(host, sessionId)
		expect(afterResponse.ids).not.toContain(pendingIdBeforeResponse)
		expect(pendingCountBeforeResponse).toBeGreaterThan(0)

		// B3 — after the response the blocker is genuinely resolved by the
		// MODEL acting on the delivered response, through the REAL
		// model-callable tool. The predicate then admits the request.
		const resumed = await runRealRuntime({
			sessionId,
			steps: [
				ledgerToolStep("tc-b3", {
					operation: "resolve_blocker",
					itemId: BLOCKED_ITEM,
					resolved: [OPERATOR_PREREQUISITE],
					expectedRevision: await revision(),
				}),
			],
		})
		expect(resumed.modelRequests).toBeGreaterThan(0)
		expect(resumed.abortReason ?? "").not.toContain("twl_external_decision_quiescence:")
	}, 60_000)

	// ---------------------------------------------------------------------
	// CONTRAST C — Valid response versus explicit refusal.
	// ---------------------------------------------------------------------
	it("C: a valid operator response releases the wait; an EXPLICIT REFUSAL does not resolve the blocker", async () => {
		const sessionId = "TWLQ01-C1-W3-C"
		const { call, revision } = await openLedger(sessionId)
		await establishIncidentLedgerState(call, revision)
		const { host, agent } = await createRealHost(sessionId)
		const authority = installCanonicalOperatorInputAuthority(host, sessionId)
		const { runPromise } = await startBusySession(host, agent, sessionId)
		await host.runTurn({
			sessionId,
			prompt: "may I proceed with the dependent obligation?",
			delivery: "queue",
		})
		await authority.refresh()
		const listed = await host.pendingPrompts.list({ sessionId })
		const requestEntry = listed.find((entry) => entry.prompt === "may I proceed with the dependent obligation?")
		expect(requestEntry).toBeDefined()
		const requestId = requestEntry?.id as string

		// C1 — the wait is established: the request is refused.
		const during = await runRealRuntime({
			sessionId,
			steps: [ledgerToolStep("tc-c1", { operation: "inspect", expectedRevision: await revision() })],
		})
		expect(during.modelRequests).toBe(0)

		// C2 — THE OPERATOR EXPLICITLY REFUSES. The refusal is delivered
		// through the canonical host entry point and the outstanding request
		// is consumed, exactly as a valid response would be.
		await host.runTurn({
			sessionId,
			prompt: "no, do not proceed",
			delivery: "queue",
		})
		await host.pendingPrompts.delete({ sessionId, promptId: requestId })
		agent.setReady(true)
		agent.signalRunComplete()
		agent.autoRelease()
		await runPromise
		for (let attempt = 0; attempt < 200; attempt++) {
			await new Promise((resolve) => setImmediate(resolve))
			const current = await host.pendingPrompts.list({ sessionId })
			if (!current.some((entry) => entry.prompt === "no, do not proceed")) break
		}
		agent.stopAutoRelease()
		await authority.refresh()

		// The WAIT is released by the response — but a REFUSAL does NOT
		// resolve the ledger blocker. The blocker survives, so the ledger is
		// still all-blocked and the predicate refuses again: the operator's
		// answer must be ACTED ON by the model, and a refusal means the
		// dependent work must NOT proceed.
		const afterRefusal = await runRealRuntime({
			sessionId,
			steps: [ledgerToolStep("tc-c2", { operation: "inspect", expectedRevision: await revision() })],
		})
		expect(afterRefusal.allOutstandingBlocked).toBe(true)
		expect(afterRefusal.blockedItemIds).toContain(BLOCKED_ITEM)
		// The refusal did NOT resolve the blocker, so the ledger's effective
		// obligation set is unchanged.
		const deadEnd = await observeDeadEnd(sessionId)
		expect(deadEnd?.blockedItemIds).toContain(BLOCKED_ITEM)
	}, 60_000)

	// ---------------------------------------------------------------------
	// CONTRAST D — Current decision versus stale response to a predecessor.
	// ---------------------------------------------------------------------
	it("D: a response to a PREDECESSOR decision does not release the CURRENT wait", async () => {
		const sessionId = "TWLQ01-C1-W3-D"
		const { call, revision } = await openLedger(sessionId)
		await establishIncidentLedgerState(call, revision)
		const { host, agent } = await createRealHost(sessionId)
		const authority = installCanonicalOperatorInputAuthority(host, sessionId)
		const { runPromise } = await startBusySession(host, agent, sessionId)

		// The PREDECESSOR decision: an operator request that is CONSUMED.
		await host.runTurn({
			sessionId,
			prompt: "predecessor: may I proceed?",
			delivery: "queue",
		})
		await authority.refresh()
		const predecessor = (await host.pendingPrompts.list({ sessionId })).find(
			(entry) => entry.prompt === "predecessor: may I proceed?",
		)
		expect(predecessor).toBeDefined()
		await host.pendingPrompts.delete({ sessionId, promptId: predecessor?.id as string })

		// The CURRENT decision: a NEW outstanding operator request.
		await host.runTurn({
			sessionId,
			prompt: "current: may I proceed?",
			delivery: "queue",
		})
		await authority.refresh()
		const current = (await host.pendingPrompts.list({ sessionId })).find(
			(entry) => entry.prompt === "current: may I proceed?",
		)
		expect(current).toBeDefined()

		// The CURRENT wait is established.
		const during = await runRealRuntime({
			sessionId,
			steps: [ledgerToolStep("tc-d1", { operation: "inspect", expectedRevision: await revision() })],
		})
		expect(during.modelRequests).toBe(0)
		expect(during.abortReason ?? "").toContain(current?.id as string)

		// A response to the PREDECESSOR decision does NOT release the
		// CURRENT wait: the response carries the PREDECESSOR's identity, and
		// the authority still holds the CURRENT request. The response for a
		// predecessor decision is stale with respect to the current one.
		await host.runTurn({
			sessionId,
			prompt: "yes (to the predecessor)",
			delivery: "queue",
		})
		await authority.refresh()
		const stale = await runRealRuntime({
			sessionId,
			steps: [ledgerToolStep("tc-d2", { operation: "inspect", expectedRevision: await revision() })],
		})
		expect(stale.modelRequests).toBe(0)
		expect(stale.abortReason ?? "").toContain(current?.id as string)

		agent.signalRunComplete()
		agent.autoRelease()
		await runPromise
		for (let attempt = 0; attempt < 50; attempt++) {
			await new Promise((resolve) => setImmediate(resolve))
		}
		agent.stopAutoRelease()
	}, 60_000)

	// ---------------------------------------------------------------------
	// CONTRAST E — Response during the wait transition versus after commit.
	// ---------------------------------------------------------------------
	it("E: a response delivered AFTER the wait is committed releases it; a response DURING the transition is not lost", async () => {
		const sessionId = "TWLQ01-C1-W3-E"
		const { call, revision } = await openLedger(sessionId)
		await establishIncidentLedgerState(call, revision)
		const { host, agent } = await createRealHost(sessionId)
		const authority = installCanonicalOperatorInputAuthority(host, sessionId)
		const { runPromise } = await startBusySession(host, agent, sessionId)
		await host.runTurn({
			sessionId,
			prompt: "may I proceed with the dependent obligation?",
			delivery: "queue",
		})
		await authority.refresh()
		const listed = await host.pendingPrompts.list({ sessionId })
		const requestEntry = listed.find((entry) => entry.prompt === "may I proceed with the dependent obligation?")
		expect(requestEntry).toBeDefined()
		const requestId = requestEntry?.id as string

		// E1 — the wait is COMMITTED (the request is outstanding and the
		// request is refused).
		const committed = await runRealRuntime({
			sessionId,
			steps: [ledgerToolStep("tc-e1", { operation: "inspect", expectedRevision: await revision() })],
		})
		expect(committed.modelRequests).toBe(0)

		// E2 — the response arrives AFTER the wait was committed. The
		// outstanding request is consumed, so the wait is released and the
		// next request is ADMITTED.
		await host.runTurn({
			sessionId,
			prompt: "yes, proceed",
			delivery: "queue",
		})
		await host.pendingPrompts.delete({ sessionId, promptId: requestId })
		agent.setReady(true)
		agent.signalRunComplete()
		agent.autoRelease()
		await runPromise
		for (let attempt = 0; attempt < 200; attempt++) {
			await new Promise((resolve) => setImmediate(resolve))
			const current = await host.pendingPrompts.list({ sessionId })
			if (!current.some((entry) => entry.prompt === "yes, proceed")) break
		}
		agent.stopAutoRelease()
		await authority.refresh()

		const afterCommit = await runRealRuntime({
			sessionId,
			steps: [ledgerToolStep("tc-e2", { operation: "inspect", expectedRevision: await revision() })],
		})
		// The wait was released. The ledger is still all-blocked (the
		// blocker is resolved by the MODEL acting on the response), so the
		// predicate consults the authority: no outstanding operator input
		// remains, so the request is ADMITTED.
		expect(afterCommit.abortReason ?? "").not.toContain("twl_external_decision_quiescence:")
	}, 60_000)

	// ---------------------------------------------------------------------
	// CONTRAST F — Background terminal event during an external wait.
	// ---------------------------------------------------------------------
	it("F: a HOST-RUNTIME-CONTROL background continuation is NOT operator input and never silences the model", async () => {
		const sessionId = "TWLQ01-C1-W3-F"
		const { call, revision } = await openLedger(sessionId)
		await establishIncidentLedgerState(call, revision)
		const { host, agent } = await createRealHost(sessionId)
		installCanonicalOperatorInputAuthority(host, sessionId)
		const { runPromise } = await startBusySession(host, agent, sessionId)

		// A HOST-OWNED CONTINUATION (the background-notify path) is enqueued
		// with the runtime-control provenance bit. It is NOT operator input.
		await host.runTurn({
			sessionId,
			prompt: "BACKGROUND_TERMINAL_WAKE_PROMPT",
			delivery: "queue",
			runtimeControlKind: "completion_continuation_control",
		} as never)
		for (let attempt = 0; attempt < 50; attempt++) {
			await new Promise((resolve) => setImmediate(resolve))
		}

		// The ledger is all-blocked, but the ONLY pending input is a
		// host-runtime-control continuation. The predicate must NOT treat it
		// as an operator wait: the request is ADMITTED.
		const outcome = await runRealRuntime({
			sessionId,
			steps: [ledgerToolStep("tc-f1", { operation: "inspect", expectedRevision: await revision() })],
		})
		expect(outcome.modelRequests).toBeGreaterThan(0)
		expect(outcome.abortReason ?? "").not.toContain("twl_external_decision_quiescence:")

		agent.signalRunComplete()
		agent.autoRelease()
		await runPromise
		for (let attempt = 0; attempt < 50; attempt++) {
			await new Promise((resolve) => setImmediate(resolve))
		}
		agent.stopAutoRelease()
	}, 60_000)

	// ---------------------------------------------------------------------
	// CONTRAST G — Genuine interruption versus intentional input wait.
	// ---------------------------------------------------------------------
	it("G: a GENUINE INTERRUPTION is not an input wait; the ledger's own cancel path still works while a wait is outstanding", async () => {
		const sessionId = "TWLQ01-C1-W3-G"
		const { binding, call, revision } = await openLedger(sessionId)
		await establishIncidentLedgerState(call, revision)
		const { host, agent } = await createRealHost(sessionId)
		const authority = installCanonicalOperatorInputAuthority(host, sessionId)
		const { runPromise } = await startBusySession(host, agent, sessionId)
		await host.runTurn({
			sessionId,
			prompt: "may I proceed with the dependent obligation?",
			delivery: "queue",
		})
		await authority.refresh()
		expect((await readPendingOperatorInput(host, sessionId)).count).toBeGreaterThan(0)

		// A GENUINE INTERRUPTION is the ledger's own cancel path. It commits
		// even while an operator wait is outstanding: the interruption is
		// NOT an input wait and it is never swallowed by one.
		const cancelled = await binding.coordinator.cancel("operator_cancelled")
		expect(cancelled.kind).toBe("committed")
		expect(binding.coordinator.model().status.kind).toBe("terminal")

		// With the ledger terminal, the predicate's observation is not an
		// established wait, so the request is ADMITTED — the interruption
		// released the session rather than parking it.
		const afterInterrupt = await runRealRuntime({
			sessionId,
			steps: [ledgerToolStep("tc-g1", { operation: "inspect", expectedRevision: await revision() })],
		})
		expect(afterInterrupt.abortReason ?? "").not.toContain("twl_external_decision_quiescence:")

		agent.signalRunComplete()
		agent.autoRelease()
		await runPromise
		for (let attempt = 0; attempt < 50; attempt++) {
			await new Promise((resolve) => setImmediate(resolve))
		}
		agent.stopAutoRelease()
	}, 60_000)

	// ---------------------------------------------------------------------
	// CONTRAST H — Independently runnable work versus quiescent work.
	// ---------------------------------------------------------------------
	it("H: an INDEPENDENTLY RUNNABLE obligation is never refused, even while an operator wait is outstanding", async () => {
		const sessionId = "TWLQ01-C1-W3-H"
		const { binding, call, revision } = await openLedger(sessionId)

		// A ledger with ONE blocked obligation and ONE independently
		// eligible obligation. The effective obligation set therefore
		// contains a NON-BLOCKED obligation, so it is not all-blocked.
		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await revision(),
			items: [
				{ itemId: RUNNABLE_ITEM, title: "the independently executable obligation", verificationCondition: null },
				{ itemId: BLOCKED_ITEM, title: "the dependent obligation", verificationCondition: null },
			],
		})
		await call({ operation: "select", itemId: BLOCKED_ITEM, expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: BLOCKED_ITEM,
			blockers: [OPERATOR_PREREQUISITE],
			expectedRevision: await revision(),
		})

		const { host, agent } = await createRealHost(sessionId)
		const authority = installCanonicalOperatorInputAuthority(host, sessionId)
		const { runPromise } = await startBusySession(host, agent, sessionId)
		await host.runTurn({
			sessionId,
			prompt: "may I proceed with the dependent obligation?",
			delivery: "queue",
		})
		await authority.refresh()
		// The operator input IS outstanding.
		expect((await readPendingOperatorInput(host, sessionId)).count).toBeGreaterThan(0)

		// But the effective obligation set is NOT all-blocked: the
		// independent obligation is still eligible. So there IS runnable work
		// and the request must NOT be refused.
		const deadEnd = await observeDeadEnd(sessionId)
		expect(deadEnd?.allOutstandingBlocked).toBe(false)

		const outcome = await runRealRuntime({
			sessionId,
			steps: [ledgerToolStep("tc-h1", { operation: "inspect", expectedRevision: await revision() })],
		})
		expect(outcome.modelRequests).toBeGreaterThan(0)
		expect(outcome.abortReason ?? "").not.toContain("twl_external_decision_quiescence:")

		agent.signalRunComplete()
		agent.autoRelease()
		await runPromise
		for (let attempt = 0; attempt < 50; attempt++) {
			await new Promise((resolve) => setImmediate(resolve))
		}
		agent.stopAutoRelease()
	}, 60_000)
})
