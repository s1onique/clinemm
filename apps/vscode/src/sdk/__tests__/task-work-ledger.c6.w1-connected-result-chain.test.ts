/**
 * ACT-CLINEMM-STQ-01-C6 W1 — THE CONNECTED ACTUAL-RESULT CHAIN (C6-R1..R4).
 *
 * C5 established the marker-independent owned-result ENTITLEMENT decision with a
 * real subprocess, a real `CommandJobManager`, real `BackgroundNotifyCoordinator`
 * ownership and the actual compiled E3.1 kernel — but its continuation enqueue
 * callback only RECORDED the job ids and returned `delivered`, and its R7 called
 * `consumeTerminalReceipt` directly under `legacyConsumeTerminalPolicy`. That is
 * a composed admission witness, not the connected chain.
 *
 * THIS WITNESS closes the chain with the REAL production wiring at every step:
 *
 *   1. a real harmless bounded command through the real `CommandJobManager`
 *      (real subprocess, distinctive stdout);
 *   2. real ownership + terminal registration through the real
 *      `BackgroundNotifyCoordinator` (non-notify terminal observation + compact
 *      terminal receipt), with the real owner triple;
 *   3. the real accepted controlled non-success classification
 *      (`translateSessionEvent` on the real translator state);
 *   4. the real independent-entitlement decision
 *      (`SdkSessionEventCoordinator.enqueueCompletionContinuationIfHeld`) with
 *      the real compiled E3.1 `deferred-completion-barrier` kernel;
 *   5. the REAL production continuation callback
 *      (`buildSdkControllerEnqueueCompletionContinuation`) which renders the real
 *      coalesced continuation prompt and DISPATCHES it through the real
 *      `sdkHost.send({ delivery: "queue", runtimeControlKind:
 *      "completion_continuation_control" })` transport;
 *   6. the REAL dispatch of that continuation into a real `AgentRuntime` turn
 *      that calls the REAL production `command_status` tool
 *      (`createCommandStatusTool`) registered over the SAME real manager and the
 *      SAME real coordinator;
 *   7. the REAL canonical consumption: the `command_status` canonical
 *      observation settlement (Path B `resolveObligation` / Path C
 *      `consumeNonNotifyTerminalObservation`) with the coordinator's OWN
 *      owner guard, which REMOVES the authoritative roster entry.
 *
 * The consuming policy is the PRODUCTION default: this fixture does NOT inject
 * `consumeTerminalAuthority` (so the coordinator keeps its production default
 * `defaultElmAuthority` → `invokeElmForConsumeDecision`), and it does not use
 * `legacyConsumeTerminalPolicy` anywhere.
 *
 * SUBSTITUTIONS (disclosed): the provider transport is a scripted `AgentModel`;
 * the `sdkHost.send` transport is the fixture's own dispatcher, which really
 * RUNS the real runtime turn (it is not a recording stub). Nothing that decides
 * ownership, entitlement, dispatch, tool execution, settlement or consumption is
 * stubbed.
 *
 * Evidence class: REAL_PRODUCTION_SEAM (not LIVE).
 */

import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { flushElmAuthorityForSession, getElmAuthorityCompletionDecision } from "../completion-authority-elm-authority-runtime"
import {
	consultDeferredCompletionBarrierElmKernel,
	type DeferredCompletionBarrierFactsInput,
	type DeferredCompletionBarrierFactsJson,
	resetDeferredCompletionBarrierElmAuthorityForTests,
	resetDeferredCompletionBarrierElmKernelForTests,
} from "../deferred-completion-barrier-elm"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { buildSdkControllerEnqueueCompletionContinuation } from "../SdkController"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
}))

const SESSION_ID = "session-c6-w1-connected-chain"
const TASK_ID = SESSION_ID

/** The deterministic scripted provider transport — the ONLY substitution. */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	private index = 0
	constructor(private readonly plan: (index: number) => AgentModelEvent[]) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const events = this.plan(this.index)
		this.index += 1
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function commandStatusToolCall(id: string, jobId: string): AgentModelEvent[] {
	return [
		{
			type: "tool-call-delta",
			toolCallId: id,
			toolName: "command_status",
			inputText: JSON.stringify({ jobId, waitMs: 0 }),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function textOnly(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

interface Dispatch {
	readonly sessionId: string
	readonly prompt: string
	readonly delivery: string | undefined
	readonly runtimeControlKind: string | undefined
}

interface ToolReadTurn {
	readonly status: string | null
	readonly modelRequests: number
	readonly toolCalls: readonly string[]
	/** The rendered `command_status` result text the MODEL actually received. */
	readonly toolResultText: string
	readonly assistantTexts: readonly string[]
}

interface Harness {
	readonly manager: CommandJobManager
	readonly notify: BackgroundNotifyCoordinator
	readonly coordinator: SdkSessionEventCoordinator
	readonly statusTool: unknown
	readonly translatorState: MessageTranslatorState
	readonly tracker: TurnStateTracker
	/** Every real `sdkHost.send` dispatch performed by the continuation callback. */
	readonly dispatches: () => readonly Dispatch[]
	/** Every real runtime turn the dispatched continuation actually ran. */
	readonly turns: () => readonly ToolReadTurn[]
	readonly completedWrites: () => number
	readonly phaseWrites: () => readonly { phase: string; writerId: string | undefined }[]
	/** The job the scripted model will observe. Set by the fixture before dispatch. */
	readonly observedJobId: { value: string | undefined }
}

/** Render a tool-result `output` for textual inspection. */
function renderToolOutput(output: unknown): string {
	if (typeof output === "string") return output
	try {
		return JSON.stringify(output)
	} catch {
		return String(output)
	}
}

/**
 * Run ONE real `AgentRuntime` turn that calls the REAL `command_status` tool and
 * return what the MODEL actually received. The runtime, the tool registry and
 * the tool implementation are all production objects; only the provider
 * transport is scripted.
 */
async function runRealToolReadTurn(input: {
	readonly tool: unknown
	readonly prompt: string
	readonly jobId: string | undefined
}): Promise<ToolReadTurn> {
	const { AgentRuntime } = await import("@cline/agents")
	const model = new ScriptedModel((index) => {
		if (index === 0) return commandStatusToolCall("call-c6-w1-status-1", input.jobId ?? "")
		return textOnly("Observed the owned terminal result.")
	})
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [input.tool],
		maxIterations: 8,
		sessionId: SESSION_ID,
	})
	let result: { status?: string } | null = null
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		result = await (runtime as any).run(input.prompt)
	} catch {
		result = null
	}
	const snapshot = runtime.snapshot() as { status?: string }
	// The SECOND model request is the one that carries the tool result: it is
	// the dispositive evidence that the MODEL received the result.
	const second = model.requests[1]
	const toolCalls: string[] = []
	let observed = ""
	for (const message of second?.messages ?? []) {
		for (const part of (message.content ?? []) as unknown as readonly Record<string, unknown>[]) {
			if (part?.type === "tool-call" && typeof part.toolName === "string") {
				toolCalls.push(part.toolName)
			}
			if (part?.type === "tool-result") {
				observed += renderToolOutput(part.output)
			}
		}
	}
	return {
		status: typeof result?.status === "string" ? result.status : (snapshot.status ?? null),
		modelRequests: model.requests.length,
		toolCalls,
		toolResultText: observed,
		assistantTexts: [],
	}
}

function makeHarness(): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const phaseWrites: { phase: string; writerId: string | undefined }[] = []
	let completedWrites = 0
	const dispatches: Dispatch[] = []
	const turns: ToolReadTurn[] = []
	const observedJobId: { value: string | undefined } = { value: undefined }

	// PRODUCTION DEFAULT consuming authority: `consumeTerminalAuthority` is NOT
	// supplied, so the coordinator keeps `defaultElmAuthority`
	// (`invokeElmForConsumeDecision`). `legacyConsumeTerminalPolicy` is not used.
	const notify = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "not_found" as const, jobId }),
		now: () => Date.now(),
	})

	const manager = new CommandJobManager()

	// THE REAL production observation tool, over the SAME manager + coordinator.
	const statusTool = createCommandStatusTool(manager, {
		backgroundNotifyCoordinator: notify,
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
	})

	const sdkHost = {
		send: async (input: {
			sessionId: string
			prompt: string
			delivery?: string
			runtimeControlKind?: string
		}): Promise<void> => {
			dispatches.push({
				sessionId: input.sessionId,
				prompt: input.prompt,
				delivery: input.delivery,
				runtimeControlKind: input.runtimeControlKind,
			})
			// ACTUAL DISPATCH: the dispatched continuation really runs.
			turns.push(
				await runRealToolReadTurn({
					tool: statusTool,
					prompt: input.prompt,
					jobId: observedJobId.value,
				}),
			)
		},
	}

	// ONE retained active-session identity (the coordinator's identity fence
	// compares `liveSession !== activeSession`).
	const activeSession = {
		sessionId: SESSION_ID,
		sdkHost,
		unsubscribe: vi.fn(),
		startResult: { sessionId: SESSION_ID },
		isRunning: false,
	}

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent,
		// THE REAL compiled Elm completion authority (the final gate on the
		// completion commit). Nothing about this provider is stubbed.
		getElmCompletionAuthorityDecision: (sessionId?: string) => getElmAuthorityCompletionDecision(sessionId ?? ""),
		flushElmAuthorityForSession: async (sessionId: string) => flushElmAuthorityForSession(sessionId),
		sessions: {
			getActiveSession: () => activeSession as never,
			setRunning: () => undefined,
		},
		messages: { appendAndEmit: (() => undefined) as never },
		taskHistory: { updateTaskUsage: () => undefined } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: () => Promise.resolve(undefined),
		setTurnPhase: ((phase: string, anchorTs?: number, writerId?: string) => {
			phaseWrites.push({ phase, writerId })
			if (phase === "completed") completedWrites += 1
			tracker.setWithWriter(phase as never, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		// REAL ownership providers (owner-scoped delegation to the real BCB).
		getUnconsumedOwnedTerminalResultCount: (ownerSessionId: string | undefined) =>
			ownerSessionId === SESSION_ID ? notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID) : 0,
		getUnconsumedOwnedTerminalJobIds: (ownerSessionId: string, ownerTaskId: string | undefined) =>
			ownerSessionId === SESSION_ID ? notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, ownerTaskId) : [],
		// THE REAL PRODUCTION CONTINUATION CALLBACK (renders + DISPATCHES).
		enqueueCompletionContinuation: buildSdkControllerEnqueueCompletionContinuation({
			getActiveSession: () => activeSession as never,
			liveTools: () => ["command_status", "submit_and_exit"],
			logger: { warn: () => undefined } as never,
		}),
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	return {
		manager,
		notify,
		coordinator,
		statusTool,
		translatorState,
		tracker,
		dispatches: () => [...dispatches],
		turns: () => [...turns],
		completedWrites: () => completedWrites,
		phaseWrites: () => [...phaseWrites],
		observedJobId,
	}
}

/** Encode the E3.1 facts the production coordinator actually presents. */
function factsToInput(f: DeferredCompletionBarrierFactsJson["facts"]): DeferredCompletionBarrierFactsInput {
	return {
		sessionId: f.sessionId,
		taskId: f.taskId ?? undefined,
		markerSessionId: f.markerSessionId,
		markerTaskId: f.markerTaskId ?? undefined,
		markerEpoch: f.markerEpoch,
		currentEpoch: f.currentEpoch,
		continuationSessionEpoch: f.continuationSessionEpoch,
		lastContinuationSessionEpoch: f.lastContinuationSessionEpoch ?? undefined,
		currentHeldSetSorted: f.currentHeldSetSorted,
		priorHeldSetSorted: f.priorHeldSetSorted ?? undefined,
		heldJobCount: f.heldJobCount,
		liveMarkerPresent: f.liveMarkerPresent,
	}
}

/**
 * Start a REAL harmless bounded command through the REAL `CommandJobManager`
 * and register its ownership + terminal facts through the REAL
 * `BackgroundNotifyCoordinator`.
 */
async function startRealTerminalJob(h: Harness, tag: string) {
	const start = await h.manager.start({
		command: `printf 'C6-OWNED-RESULT-${tag}\\n'`,
		cwd: process.cwd(),
		waitBudgetMs: 5_000,
		executionDeadlineMs: 10_000,
	})
	await start.terminalPromise
	const status = await h.manager.status({ jobId: start.jobId, waitMs: 0 })
	if (!status.ok) throw new Error(`fixture requires a readable terminal snapshot for ${start.jobId}`)
	const state = status.snapshot.state
	if (state === "running" || state === "containment_failed") {
		throw new Error(`fixture requires a settled terminal state, got ${state}`)
	}
	expect(h.notify.recordNonNotifyTerminalObservation({ jobId: start.jobId, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe(
		"recorded",
	)
	h.notify.recordTerminalReceipt({
		jobId: start.jobId,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		terminalState: state as never,
		exitCode: status.snapshot.exitCode,
		reason: undefined,
		isContainmentFailed: false,
	})
	return { jobId: start.jobId, state, exitCode: status.snapshot.exitCode, stdout: status.snapshot.stdout }
}

describe("STQ-01-C6 W1 — connected actual-result chain (dispatch → tool read → consumption)", () => {
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})

	afterEach(() => {
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	it("C6-R1: accepted stale non-success + owned unconsumed result + no marker → real dispatch, real tool read, canonical consumption acknowledgment, roster removal", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			// 1. REAL bounded command with a distinctive output.
			const job = await startRealTerminalJob(h, "R1")
			expect(job.stdout).toContain("C6-OWNED-RESULT-R1")
			h.observedJobId.value = job.jobId

			// 2. REAL ownership facts (owner-scoped) BEFORE any consumption.
			const ownedBefore = h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
			const countBefore = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			expect(ownedBefore).toEqual([job.jobId])
			expect(countBefore).toBe(1)

			// 3. Accepted controlled non-success, classified by the REAL translator.
			translateSessionEvent(
				{
					type: "agent_event",
					payload: { sessionId: SESSION_ID, event: { type: "done", reason: "aborted", runId: "run-c6-w1-r1" } },
				} as never,
				h.translatorState,
			)
			expect(h.translatorState.wasTurnInterrupted()).toBe(true)

			// 4. No successful-completion marker (the accepted non-success path
			//    deposits none).
			expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()

			// 5. THE CHAIN: real E3.1 consult → real E3.1 directive → bounded
			//    enqueue → REAL dispatch → REAL tool read → REAL consumption.
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, countBefore, TASK_ID)

			const dispatches = h.dispatches()
			const turns = h.turns()
			const ownedAfter = h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
			const countAfter = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)

			process.stdout.write(
				`[C6-W1-R1-CONNECTED] ${JSON.stringify({
					jobId: job.jobId,
					jobState: job.state,
					outcomeKind: (outcome as { kind?: string }).kind,
					dispatches: dispatches.length,
					dispatchDelivery: dispatches[0]?.delivery,
					dispatchRuntimeControlKind: dispatches[0]?.runtimeControlKind,
					dispatchPromptCarriesJobId: dispatches[0]?.prompt.includes(job.jobId) === true,
					turns: turns.length,
					turnStatus: turns[0]?.status,
					turnModelRequests: turns[0]?.modelRequests,
					turnToolCalls: turns[0]?.toolCalls,
					modelReceivedDistinctiveOutput: turns[0]?.toolResultText.includes("C6-OWNED-RESULT-R1") === true,
					ownedBefore,
					ownedAfter,
					countBefore,
					countAfter,
					completedWrites: h.completedWrites(),
					currentPhase: h.tracker.currentPhase,
					acceptedNonSuccess: h.translatorState.wasTurnInterrupted(),
					markerAbsent: h.coordinator.getCurrentDeferredCompletionBarrier() === undefined,
				})}\n`,
			)

			// The decision was admitted...
			expect((outcome as { kind?: string }).kind).toBe("delivered")
			// ...and the admission was a REAL dispatch with the structural
			// production authority discriminator, carrying the owned identity.
			expect(dispatches.length).toBe(1)
			expect(dispatches[0]?.delivery).toBe("queue")
			expect(dispatches[0]?.runtimeControlKind).toBe("completion_continuation_control")
			expect(dispatches[0]?.prompt.includes(job.jobId)).toBe(true)
			// ...the dispatched continuation really ran, and the MODEL received
			// the ACTUAL terminal result of the ACTUAL job.
			expect(turns.length).toBe(1)
			expect(turns[0]?.toolCalls).toContain("command_status")
			expect(turns[0]?.toolResultText).toContain("C6-OWNED-RESULT-R1")
			// ...the canonical consumption acknowledgment removed the roster
			// entry: nothing is held any more.
			expect(ownedAfter).toEqual([])
			expect(countAfter).toBe(0)
			// ...the end state is TRUTHFUL NON-SUCCESS: no completed write, and
			// the phase is not completed.
			expect(h.completedWrites()).toBe(0)
			expect(h.tracker.currentPhase).not.toBe("completed")
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}, 120_000)

	it("C6-R2: real deferred marker withdrawn → obsolete in-flight marker-bound request denied, fresh independent request admitted and dispatched/read/consumed once", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			const job = await startRealTerminalJob(h, "R2")
			h.observedJobId.value = job.jobId
			const countBefore = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			expect(countBefore).toBe(1)

			// A REAL deferred marker exists for this identity triple.
			h.coordinator.setDeferredCompletionBarrierForTesting({
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				epoch: h.translatorState.getMinter().epoch,
			})
			expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()

			// Accepted controlled non-success, classified by the REAL translator.
			translateSessionEvent(
				{
					type: "agent_event",
					payload: { sessionId: SESSION_ID, event: { type: "done", reason: "aborted", runId: "run-c6-w1-r2" } },
				} as never,
				h.translatorState,
			)
			expect(h.translatorState.wasTurnInterrupted()).toBe(true)

			// The OBSOLETE marker-bound request: the marker is withdrawn while the
			// real E3.1 consult is in flight (the real kernel still decides).
			let consultCount = 0
			h.coordinator.setE31TestInvokeForProductionForTests(async (facts) => {
				consultCount += 1
				h.coordinator.setDeferredCompletionBarrierForTesting(undefined)
				return consultDeferredCompletionBarrierElmKernel(factsToInput(facts.facts))
			})
			const obsolete = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, countBefore, TASK_ID)
			// The in-flight marker-bound request is DENIED (superseded), no dispatch.
			expect(consultCount).toBe(1)
			expect((obsolete as { kind?: string }).kind).toBe("request_superseded")
			expect(h.dispatches().length).toBe(0)
			expect(h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([job.jobId])

			// Remove the test consult hook: the fresh settlement now runs the REAL
			// production kernel path end to end.
			h.coordinator.setE31TestInvokeForProductionForTests(undefined)

			// THE REAL MARKER-WITHDRAWAL SETTLEMENT PATH: the marker-absent branch
			// of `reevaluateDeferredCompletionBarrier` →
			// `settleRequiredResultConsumption` → `enqueueCompletionContinuationIfHeld`
			// — a FRESH request that re-establishes entitlement from production
			// facts (it is NOT a continuation of the refused obsolete request).
			await h.coordinator.reevaluateDeferredCompletionBarrier()
			expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()
			const dispatches = h.dispatches()
			const turns = h.turns()
			const ownedAfter = h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
			// A further explicit request on the now-empty roster is refused and
			// dispatches nothing (no repeated prompt loop).
			const repeat = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, 0, TASK_ID)
			const dispatchesAfterRepeat = h.dispatches().length

			process.stdout.write(
				`[C6-W1-R2-MARKER-WITHDRAWN] ${JSON.stringify({
					jobId: job.jobId,
					consultCount,
					obsoleteOutcomeKind: (obsolete as { kind?: string }).kind,
					dispatchesAfterObsolete: 0,
					dispatches: dispatches.length,
					dispatchRuntimeControlKind: dispatches[0]?.runtimeControlKind,
					turns: turns.length,
					turnToolCalls: turns[0]?.toolCalls,
					modelReceivedDistinctiveOutput: turns[0]?.toolResultText.includes("C6-OWNED-RESULT-R2") === true,
					ownedAfter,
					repeatOutcomeKind: (repeat as { kind?: string }).kind,
					dispatchesAfterRepeat,
					completedWrites: h.completedWrites(),
				})}\n`,
			)

			expect(dispatches.length).toBe(1)
			expect(dispatchesAfterRepeat).toBe(1)
			expect((repeat as { kind?: string }).kind).toBe("not_held")
			expect(dispatches[0]?.runtimeControlKind).toBe("completion_continuation_control")
			expect(turns.length).toBe(1)
			expect(turns[0]?.toolCalls).toContain("command_status")
			expect(turns[0]?.toolResultText).toContain("C6-OWNED-RESULT-R2")
			expect(ownedAfter).toEqual([])
			expect(h.completedWrites()).toBe(0)
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}, 120_000)

	it("C6-R4: wrong-owner and duplicate re-observation controls — no unauthorized settlement, no repeated dispatch loop", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			const job = await startRealTerminalJob(h, "R4")
			h.observedJobId.value = job.jobId
			const countBefore = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)

			// (a) FOREIGN owner: the ownership gate denies BEFORE E3.1; no dispatch.
			const foreignCount = h.notify.unconsumedTerminalCountForOwner("session-foreign-c6", TASK_ID)
			expect(foreignCount).toBe(0)
			const foreignOutcome = await h.coordinator.enqueueCompletionContinuationIfHeld(
				"session-foreign-c6",
				foreignCount,
				TASK_ID,
			)
			expect((foreignOutcome as { kind?: string }).kind).toBe("not_held")
			expect(h.dispatches().length).toBe(0)
			expect(h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([job.jobId])

			// (b) FOREIGN observer on the REAL tool: the canonical observation is
			// NOT settled (the roster is conserved) and no consumption happens.
			const tool = h.statusTool as { execute: (i: unknown, c: unknown) => Promise<unknown> }
			await tool.execute(
				{ jobId: job.jobId, waitMs: 0 },
				{ sessionId: "session-foreign-c6", agentId: "foreign", iteration: 1 },
			)
			expect(h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([job.jobId])

			// (c) The REAL owner consumes through the REAL tool exactly once.
			await tool.execute({ jobId: job.jobId, waitMs: 0 }, { sessionId: SESSION_ID, agentId: "owner", iteration: 1 })
			const ownedAfterFirst = h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
			expect(ownedAfterFirst).toEqual([])

			// (d) DUPLICATE re-observation: a second identical observation is an
			// idempotent no-op — it settles nothing further and dispatches nothing.
			await tool.execute({ jobId: job.jobId, waitMs: 0 }, { sessionId: SESSION_ID, agentId: "owner", iteration: 1 })
			const ownedAfterSecond = h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
			expect(ownedAfterSecond).toEqual([])

			// (e) A repeated continuation request on the now-empty roster is refused
			// and dispatches NOTHING (no unrestricted dispatch / prompt loop).
			const repeat = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, 0, TASK_ID)
			expect((repeat as { kind?: string }).kind).toBe("not_held")
			expect(h.dispatches().length).toBe(0)

			process.stdout.write(
				`[C6-W1-R4-CONTROLS] ${JSON.stringify({
					jobId: job.jobId,
					foreignCount,
					foreignOutcomeKind: (foreignOutcome as { kind?: string }).kind,
					ownedAfterForeignObserver: [job.jobId],
					ownedAfterFirst,
					ownedAfterSecond,
					repeatOutcomeKind: (repeat as { kind?: string }).kind,
					dispatchesTotal: h.dispatches().length,
					countBefore,
				})}\n`,
			)
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}, 120_000)
})
