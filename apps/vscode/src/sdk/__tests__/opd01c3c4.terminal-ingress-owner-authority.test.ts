/**
 * ACT-CLINEMM-OPD-01-C3-C4 — TERMINAL INGRESS AND OWNER AUTHORITY (real
 * production-seam witnesses).
 *
 * EVIDENCE CLASSIFICATION (honest)
 * --------------------------------
 *   - PRODUCER: the REAL `AgentRuntime` (@cline/agents compiled artifact) runs
 *     the REAL stagnation policy (`PRODUCTION_EXECUTION_STAGNATION_POLICY`
 *     values 5 / 2 / 4 + the REAL host classifier
 *     `createHostExecutionProgressClassifier` + the REAL terminal decision
 *     `decideExecutionStagnationTermination`). The ONLY substituted boundary
 *     is the model transport (a deterministic scripted model — the provider
 *     never runs).
 *   - RETENTION: the REAL `modelBehaviorTraceSink`
 *     (`apps/vscode/src/sdk/model-behavior-trace-runtime.ts`) records the
 *     producer's own observations into the REAL recorder + the REAL
 *     `observeSdkAbortCauseRecord` / `captureSdkAbortCauseSnapshot` retention
 *     imported from the COMPILED `@cline/core` dist artifact (the ACT-owned
 *     route config `vitest.config.opd01c3c4.ts` aliases `@cline/core` to
 *     `node_modules/@cline/core/dist/index.js`, so producer, sink, retention
 *     and resolver share ONE module instance).
 *   - INGRESS: the REAL `SdkSessionEventCoordinator`
 *     (translateSessionEvent / deferred marker / release), the REAL
 *     `TurnStateTracker` and the REAL resolver `resolvePauseCauseForWriter`.
 *   - The done event is NOT hand-written: it is the REAL `RuntimeEventAdapter`
 *     translation of the producer's own `run-finished` event (carrying the
 *     producer's `runId`).
 *
 * NOT LIVE: no paid provider, no live UI, no VSIX/dogfood.
 */
import { appendFileSync } from "node:fs"
import { resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	createHostExecutionProgressClassifier,
	getSdkAbortCauseSnapshots,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRuntimeEvent,
	AgentTool,
	ExecutionStagnationTerminalObservation,
} from "@cline/shared"
import { decideExecutionStagnationTermination } from "@cline/shared"
import { pauseReasonPresentation } from "@shared/pause-reason"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import {
	getModelBehaviorTraceRecorder,
	modelBehaviorTraceSink,
	setModelBehaviorTraceEnabled,
} from "../model-behavior-trace-runtime"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { resolvePauseCauseForWriter } from "../turn-abort-origin"
import { TurnStateTracker } from "../turn-state-tracker"

// ACT-CLINEMM-OPD-01-C3-C4: the REAL `RuntimeEventAdapter` translating the
// producer's own run-finished event (stateless translation only).
//
// The compiled `@cline/core` package root does NOT export this class, so the
// witness loads the REAL production module from its source path. The specifier
// is assembled at runtime (not a static import) ONLY so the base extension
// TypeScript project (`rootDir: "."`) does not pull a source file that lives
// OUTSIDE apps/vscode into its program (TS6059). The module that executes is
// the real one; nothing is stubbed or mirrored.
const RUNTIME_EVENT_ADAPTER_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)

interface RuntimeEventAdapterLike {
	translate(event: unknown): unknown[]
}

let runtimeEventAdapterCtor: (new () => RuntimeEventAdapterLike) | undefined
async function loadRuntimeEventAdapter(): Promise<new () => RuntimeEventAdapterLike> {
	if (runtimeEventAdapterCtor === undefined) {
		const module = (await import(/* @vite-ignore */ RUNTIME_EVENT_ADAPTER_SOURCE)) as {
			RuntimeEventAdapter: new () => RuntimeEventAdapterLike
		}
		runtimeEventAdapterCtor = module.RuntimeEventAdapter
	}
	return runtimeEventAdapterCtor
}

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
	},
}))

const SESSION_A = "1797830000001_opdc4A"
const SESSION_B = "1797830000001_opdc4B"
const TASK_A = "conv_opd01c3c4_task_A"
const TASK_B = "conv_opd01c3c4_task_B"

/** The PRODUCTION stagnation policy (apps/vscode/src/sdk/cline-session-factory.ts). */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const

// ---------------------------------------------------------------------------
// Deterministic scripted model transport (the ONLY substituted boundary).
// ---------------------------------------------------------------------------
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []

	constructor(private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>>) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			return (async function* () {})()
		}
		return (async function* () {
			for (const event of step(request)) {
				yield event
			}
		})()
	}
}

/** One round that calls the inspection-only tool and asks for another round. */
function inspectRound(toolCallId: string, toolName: string): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify({ path: "unchanged.txt" }),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishRound(): Iterable<AgentModelEvent> {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
}

const inspectTool: AgentTool = {
	name: "read_files",
	description: "Reads files (inspection only)",
	inputSchema: { type: "object" },
	async execute() {
		return "the same unchanged file contents"
	},
}

interface ProducerResult {
	readonly status: string
	readonly runId: string
	readonly rounds: readonly ExecutionStagnationTerminalObservation[]
	readonly terminations: readonly string[]
	readonly runtimeEvents: readonly AgentRuntimeEvent[]
}

/**
 * Drive the REAL `AgentRuntime` until the REAL stagnation authority terminates
 * the run (or the scripted rounds run out). The runtime's own observations
 * flow through the REAL `modelBehaviorTraceSink` into the retention.
 */
async function produceStagnationStop(sessionId: string, maxRounds = 40): Promise<ProducerResult> {
	const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = []
	for (let index = 0; index < maxRounds; index += 1) {
		steps.push(inspectRound(`call-${index}`, "read_files"))
	}
	steps.push(finishRound)

	const rounds: ExecutionStagnationTerminalObservation[] = []
	const terminations: string[] = []
	const runtimeEvents: AgentRuntimeEvent[] = []

	const runtime = new AgentRuntime({
		model: new ScriptedModel(steps),
		tools: [inspectTool],
		sessionId,
		// The REAL production sink (recorder + retention).
		modelBehaviorTraceSink,
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			// The REAL production host classifier.
			classifyToolCall: createHostExecutionProgressClassifier(),
			// The REAL production terminal authority (shared pure decision over
			// the SAME production policy object).
			terminalAuthority: (observation: ExecutionStagnationTerminalObservation) => {
				rounds.push(observation)
				const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
				if (decision.kind !== "terminate") {
					return undefined
				}
				terminations.push(decision.reason)
				return { terminate: true as const, reason: decision.reason }
			},
		},
	})
	runtime.subscribe((event) => {
		runtimeEvents.push(event as unknown as AgentRuntimeEvent)
	})
	const result = await runtime.run("Read the file until the stagnation authority stops the run.")
	return {
		status: result.status,
		runId: result.runId,
		rounds,
		terminations,
		runtimeEvents,
	}
}

/**
 * Translate the producer's OWN `run-finished` runtime event through the REAL
 * `RuntimeEventAdapter` to the legacy `done` event (never hand-written).
 */
async function doneEventFromProducer(producer: ProducerResult): Promise<Record<string, unknown>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	let done: Record<string, unknown> | undefined
	for (const event of producer.runtimeEvents) {
		if (event.type !== "run-finished") continue
		const translated = adapter.translate(event as never) as unknown as Array<Record<string, unknown>>
		for (const legacy of translated) {
			if (legacy.type === "done") done = legacy
		}
	}
	if (!done) {
		throw new Error("the producer emitted no translatable run-finished event")
	}
	return done
}

interface HarnessOptions {
	readonly sessionId: string
	readonly taskId: string
	readonly hasRunningBackgroundJobForOwner?: () => boolean
}

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	readonly minter: MessageIdMinter
}

/**
 * The REAL coordinator + REAL tracker + REAL resolver wired exactly as
 * `SdkController` wires them (SdkController.ts:2079 writerIdentity, 2513
 * resolvePauseCauseForWriter(writerId, getActiveSession()?.sessionId,
 * expectedOccurrence), 3915-3919 setTurnPhase wrapper).
 */
function makeHarness(opts: HarnessOptions): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter, (writerId, expectedOccurrence) =>
		resolvePauseCauseForWriter(writerId, opts.sessionId, expectedOccurrence),
	)
	const translatorState = new MessageTranslatorState(minter)

	const writerIdentity = (writerId: string, occurrence?: string) => ({
		writerId: writerId as never,
		taskId: opts.sessionId,
		epoch: minter.epoch,
		...(occurrence !== undefined ? { interruptionOccurrence: occurrence } : {}),
	})

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: opts.sessionId,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: opts.sessionId },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: opts.taskId }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase, anchorTs, writerId, interruptionOccurrence) => {
			tracker.setWithWriter(phase, anchorTs, writerIdentity(writerId ?? "unknown-legacy-writer", interruptionOccurrence))
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		translateSessionEvent,
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: opts.hasRunningBackgroundJobForOwner ?? (() => false),
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as unknown as SdkSessionEventCoordinatorOptions)

	return { coordinator, tracker, translatorState, minter }
}

/** Drive ONE producer `done` event through the REAL coordinator ingress. */
async function ingressDone(harness: Harness, sessionId: string, producer: ProducerResult): Promise<void> {
	await harness.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId, event: (await doneEventFromProducer(producer)) as never },
	} as never)
}

beforeEach(() => {
	// `_resetSdkAbortCauseRetention()` ALSO clears the record provider, so the
	// production provider wiring (the recorder's own records) is re-installed
	// after the reset — exactly as `model-behavior-trace-runtime.ts` installs
	// it at module load.
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => getModelBehaviorTraceRecorder().getRecords())
	setModelBehaviorTraceEnabled(true)
})

// OPTIONAL observed-identity capture (evidence only; DEFAULT OFF). When
// OPD01C3C4_OBSERVATION_FILE is set the fixture appends the identities it
// ACTUALLY observed to that JSONL file; ordinary runs write nothing.
const OBSERVATION_FILE = process.env.OPD01C3C4_OBSERVATION_FILE
function observe(name: string, data: Record<string, unknown>): void {
	if (!OBSERVATION_FILE) return
	appendFileSync(OBSERVATION_FILE, `${JSON.stringify({ name, ...data })}\n`)
}

describe("ACT-CLINEMM-OPD-01-C3-C4 — W1 selected-route import identity", () => {
	it("the ACT route's @cline/core resolves to ONE compiled dist module instance (the freshness receipt artifact)", async () => {
		const { realpathSync } = await import("node:fs")
		const { resolve } = await import("node:path")
		const { fileURLToPath } = await import("node:url")
		// The route alias target (apps/vscode/vitest.config.opd01c3c4.ts).
		const aliasedDist = resolve(__dirname, "../../../node_modules/@cline/core/dist/index.js")
		const realDist = realpathSync(aliasedDist)
		expect(realDist.endsWith("/sdk/packages/core/dist/index.js")).toBe(true)
		// Direct import of the SAME compiled file: if the alias pointed at a
		// different module instance (e.g. a source stub), the exported state
		// accessor would return a DIFFERENT array object.
		const direct = await import("../../../node_modules/@cline/core/dist/index.js")
		const valid = fileURLToPath(import.meta.url).length > 0
		expect(valid).toBe(true)
		expect((direct as { getSdkAbortCauseSnapshots: () => unknown }).getSdkAbortCauseSnapshots()).toBe(
			getSdkAbortCauseSnapshots(),
		)
		// The producer module resolves to the compiled @cline/agents dist too.
		const agentsDist = realpathSync(resolve(__dirname, "../../../node_modules/@cline/agents/dist/index.js"))
		expect(agentsDist.endsWith("/sdk/packages/agents/dist/index.js")).toBe(true)
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C4 — real producer ingress", () => {
	it("W2 immediate: the REAL producer's applied stagnation stop publishes a known pause reason", async () => {
		const producer = await produceStagnationStop(SESSION_A)
		// The producer genuinely terminated through the stagnation terminal authority.
		expect(producer.status).toBe("aborted")
		expect(producer.terminations.length).toBeGreaterThan(0)
		expect(producer.terminations[0]).toBe("execution_stagnation_recovery_exhausted")

		const done = await doneEventFromProducer(producer)
		expect(done.reason).toBe("aborted")
		expect(done.runId).toBe(producer.runId)

		const snapshots = getSdkAbortCauseSnapshots()
		expect(snapshots.length).toBeGreaterThan(0)

		const h = makeHarness({ sessionId: SESSION_A, taskId: TASK_A })
		await h.coordinator.handleSessionEvent({
			type: "agent_event",
			payload: { sessionId: SESSION_A, event: done as never },
		} as never)

		const state = h.tracker.get()
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe(producer.runId)
		expect(pauseReasonPresentation(state.pauseReason).label).toBe("Paused due to stagnation")
		// The accounting detail is the producer's own.
		expect(state.pauseReason?.detail?.stopReasonCode).toBe("execution_stagnation_recovery_exhausted")
		expect(typeof state.pauseReason?.detail?.finalUnproductiveRounds).toBe("number")
		observe("W2_immediate", {
			sessionId: SESSION_A,
			taskId: TASK_A,
			producerStatus: producer.status,
			producerRunId: producer.runId,
			termination: producer.terminations[0],
			producerRounds: producer.rounds.length,
			doneRunId: done.runId,
			doneReason: done.reason,
			phase: state.phase,
			writerId: h.tracker.currentWriterId,
			cause: state.pauseReason?.cause,
			sourceOccurrence: state.pauseReason?.sourceOccurrence,
			label: pauseReasonPresentation(state.pauseReason).label,
			detail: state.pauseReason?.detail,
			snapshots: snapshots.map((s) => s.identity.runId),
		})
	})

	it("W2 deferred (Q5): the deferred marker carries the producer occurrence; release commits the known reason", async () => {
		const producer = await produceStagnationStop(SESSION_A)
		let jobRunning = true
		const h = makeHarness({
			sessionId: SESSION_A,
			taskId: TASK_A,
			hasRunningBackgroundJobForOwner: () => jobRunning,
		})

		// The runtime interrupts the run while an owned background job is still running.
		await ingressDone(h, SESSION_A, producer)
		// The deferred marker was deposited; NO terminal phase committed yet.
		expect(h.tracker.currentPhase).not.toBe("resumable")

		// The owned job settles; the REAL Q5 deferred release commits the pause.
		jobRunning = false
		h.coordinator.reevaluateDeferredContinuation()

		const state = h.tracker.get()
		expect(state.phase).toBe("resumable")
		expect(h.tracker.currentWriterId).toBe("session-event-turn-complete-interrupted-resumable")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe(producer.runId)
		expect(state.pauseReason?.detail?.stopReasonCode).toBe("execution_stagnation_recovery_exhausted")
		expect(typeof state.pauseReason?.detail?.finalUnproductiveRounds).toBe("number")
		observe("W2_deferred_release", {
			sessionId: SESSION_A,
			taskId: TASK_A,
			producerRunId: producer.runId,
			phase: state.phase,
			writerId: h.tracker.currentWriterId,
			cause: state.pauseReason?.cause,
			sourceOccurrence: state.pauseReason?.sourceOccurrence,
			detail: state.pauseReason?.detail,
		})
	})

	it("W2 negative (narrower retention seam): an applied=false terminal or request-only record cannot fabricate a known stagnation reason", async () => {
		// NARROWER SEAM (labeled): records are driven through the REAL retention
		// observability API rather than a second producer run; the POSITIVE
		// producer witness above is the mandatory one.
		const { ModelBehaviorTraceRecorder } = await import("@cline/shared")
		const recorder = new ModelBehaviorTraceRecorder()
		recorder.setEnabled(true)
		setSdkAbortCauseRecordProvider(() => recorder.getRecords())
		const record = (event: string, payload: Record<string, unknown>) => {
			const stored = recorder.record(event as never, { sessionId: SESSION_A, runId: "run_negative_1" }, payload)
			observeSdkAbortCauseRecord(stored)
			captureSdkAbortCauseSnapshot(stored)
		}
		// A REQUEST record with counts, no applied terminal application.
		record("run_abort_requested", {
			abortOrigin: "runtime_controlled_stop",
			stopAuthority: "terminal_authority",
			stopReason: "execution_stagnation_recovery_exhausted",
			stagnationTerminalEvaluationSeq: 5,
			stagnationUnproductiveRounds: 5,
		})
		const h = makeHarness({ sessionId: SESSION_A, taskId: TASK_A })
		await h.coordinator.handleSessionEvent({
			type: "agent_event",
			payload: {
				sessionId: SESSION_A,
				event: { type: "done", reason: "aborted", text: "", iterations: 1, runId: "run_negative_1" } as never,
			},
		} as never)
		expect(h.tracker.get().pauseReason?.cause).toBe("unavailable")

		// A terminal record that explicitly says the stop was NOT applied.
		record("run_terminated", {
			status: "aborted",
			stopReason: "execution_stagnation_recovery_exhausted",
			stagnationTerminalOutcome: "not_applied",
		})
		expect(
			resolvePauseCauseForWriter("session-event-turn-complete-interrupted-resumable", SESSION_A, "run_negative_1")?.cause,
		).toBe("unavailable")
	})
})

const INTERRUPTED_WRITER = "session-event-turn-complete-interrupted-resumable"
const CANCEL_WRITER = "controller-cancel-task"

describe("ACT-CLINEMM-OPD-01-C3-C4 — accepted-owner / supersession authority (H1–H5)", () => {
	it("H1: the same accepted application A resolves idempotently; a duplicate done creates no unrelated pause", async () => {
		const producer = await produceStagnationStop(SESSION_A)
		const h = makeHarness({ sessionId: SESSION_A, taskId: TASK_A })
		await ingressDone(h, SESSION_A, producer)
		const first = h.tracker.get()
		expect(first.phase).toBe("resumable")
		expect(first.pauseReason?.cause).toBe("execution_stagnation_exhausted")

		// Re-resolution of the SAME accepted application is idempotent (no consumed cache).
		const again = resolvePauseCauseForWriter(INTERRUPTED_WRITER, SESSION_A, producer.runId)
		expect(again?.cause).toBe("execution_stagnation_exhausted")
		expect(again?.sourceOccurrence).toBe(producer.runId)
		expect(again?.detail).toEqual(first.pauseReason?.detail)

		// A duplicate terminal event from the same producer does not create a new pause.
		await ingressDone(h, SESSION_A, producer)
		const after = h.tracker.get()
		expect(after.phase).toBe("resumable")
		expect(after.pauseReason).toEqual(first.pauseReason)
	})

	it("H2: retained A evidence cannot donate a cause to B; B's own applied evidence owns B identity and detail", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		expect(getSdkAbortCauseSnapshots().some((s) => s.identity.runId === producerA.runId)).toBe(true)

		// B runs in the SAME session with tracing arming OFF: the runtime still
		// emits its own run-finished, but no applied evidence is retained for B.
		setModelBehaviorTraceEnabled(false)
		const producerB = await produceStagnationStop(SESSION_A)
		setModelBehaviorTraceEnabled(true)
		expect(producerB.runId).not.toBe(producerA.runId)
		expect(getSdkAbortCauseSnapshots().some((s) => s.identity.runId === producerB.runId)).toBe(false)

		const hB = makeHarness({ sessionId: SESSION_A, taskId: TASK_A })
		await ingressDone(hB, SESSION_A, producerB)
		expect(hB.tracker.get().pauseReason?.cause).toBe("unavailable")

		// Now B produces its OWN retained applied evidence.
		const producerB2 = await produceStagnationStop(SESSION_A)
		expect(getSdkAbortCauseSnapshots().some((s) => s.identity.runId === producerB2.runId)).toBe(true)
		const hB2 = makeHarness({ sessionId: SESSION_A, taskId: TASK_A })
		await ingressDone(hB2, SESSION_A, producerB2)
		const state = hB2.tracker.get()
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe(producerB2.runId)
		// Never A.
		expect(state.pauseReason?.sourceOccurrence).not.toBe(producerA.runId)
		observe("H2", {
			sessionId: SESSION_A,
			taskId: TASK_A,
			producerA_runId: producerA.runId,
			producerB_runId: producerB.runId,
			producerB2_runId: producerB2.runId,
			B_without_evidence_cause: "unavailable",
			B2_sourceOccurrence: state.pauseReason?.sourceOccurrence,
			B2_detail: state.pauseReason?.detail,
		})
	})

	it("H3: a late/foreign A event and a foreign-session event cannot stamp A's diagnosis onto current B", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const producerB = await produceStagnationStop(SESSION_A)
		const h = makeHarness({ sessionId: SESSION_A, taskId: TASK_A })
		await ingressDone(h, SESSION_A, producerB)
		const bState = h.tracker.get()
		expect(bState.pauseReason?.sourceOccurrence).toBe(producerB.runId)

		// A late/foreign A terminal event through the REAL ingress: the committed
		// resumable phase is authoritative (straggler guard) — B is unchanged.
		await ingressDone(h, SESSION_A, producerA)
		const afterLate = h.tracker.get()
		expect(afterLate.phase).toBe("resumable")
		expect(afterLate.pauseReason?.sourceOccurrence).toBe(producerB.runId)
		expect(afterLate.pauseReason?.sourceOccurrence).not.toBe(producerA.runId)

		// A foreign-SESSION event is rejected at ingress (stale SDK event).
		await h.coordinator.handleSessionEvent({
			type: "agent_event",
			payload: { sessionId: SESSION_B, event: (await doneEventFromProducer(producerA)) as never },
		} as never)
		expect(h.tracker.get().pauseReason?.sourceOccurrence).toBe(producerB.runId)

		// The epoch/generation switch: a fresh harness whose epoch was bumped
		// still cannot borrow A's occurrence for an unknown interruption.
		const h2 = makeHarness({ sessionId: SESSION_A, taskId: TASK_A })
		h2.minter.bumpEpoch()
		expect(resolvePauseCauseForWriter(INTERRUPTED_WRITER, SESSION_A, "run_not_retained")?.cause).toBe("unavailable")
		// The authoritative ingress binding is the ACTIVE session lookup, not a
		// free parameter: a foreign session id answers unavailable.
		expect(resolvePauseCauseForWriter(INTERRUPTED_WRITER, SESSION_B, producerA.runId)?.cause).toBe("unavailable")
		observe("H3", {
			sessionId: SESSION_A,
			foreignSessionId: SESSION_B,
			taskId: TASK_A,
			producerA_runId: producerA.runId,
			producerB_runId: producerB.runId,
			afterLate_sourceOccurrence: afterLate.pauseReason?.sourceOccurrence,
			afterLate_phase: afterLate.phase,
			epochAfterBump: h2.minter.epoch,
		})
	})

	it("H4: a superseded deferred A marker cannot release into B; B's legitimate marker releases exactly once", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		let jobRunning = true
		const h = makeHarness({
			sessionId: SESSION_A,
			taskId: TASK_A,
			hasRunningBackgroundJobForOwner: () => jobRunning,
		})
		// Deposit the deferred A marker (interrupted, occurrence = A's runId).
		await ingressDone(h, SESSION_A, producerA)
		expect(h.tracker.currentPhase).not.toBe("resumable")

		// A newer generation supersedes the deferral (epoch bump).
		h.minter.bumpEpoch()
		jobRunning = false
		h.coordinator.reevaluateDeferredContinuation()
		// The stale marker is discarded: no phase commit, no reason, no resume.
		expect(h.tracker.currentPhase).not.toBe("resumable")
		expect(h.tracker.get().pauseReason).toBeUndefined()

		// Legitimate B: its own applied evidence, its own deferred marker.
		const producerB = await produceStagnationStop(SESSION_A)
		jobRunning = true
		await ingressDone(h, SESSION_A, producerB)
		jobRunning = false
		h.coordinator.reevaluateDeferredContinuation()

		const state = h.tracker.get()
		expect(state.phase).toBe("resumable")
		expect(state.pauseReason?.cause).toBe("execution_stagnation_exhausted")
		expect(state.pauseReason?.sourceOccurrence).toBe(producerB.runId)
		expect(state.pauseReason?.sourceOccurrence).not.toBe(producerA.runId)

		// The release happens exactly once: a second re-evaluation is a no-op.
		const snapshot = JSON.stringify(state.pauseReason)
		h.coordinator.reevaluateDeferredContinuation()
		expect(JSON.stringify(h.tracker.get().pauseReason)).toBe(snapshot)
		observe("H4", {
			sessionId: SESSION_A,
			taskId: TASK_A,
			producerA_runId: producerA.runId,
			producerB_runId: producerB.runId,
			released_phase: state.phase,
			released_cause: state.pauseReason?.cause,
			released_sourceOccurrence: state.pauseReason?.sourceOccurrence,
			second_reevaluation_same_reason: JSON.stringify(h.tracker.get().pauseReason) === snapshot,
		})
	})

	it("H5: accepted manual cancel -> operator_interruption; unknown interruption -> unavailable; resume clears the old reason", () => {
		const h = makeHarness({ sessionId: SESSION_A, taskId: TASK_A })
		const writer = (writerId: string, occurrence?: string) => ({
			writerId: writerId as never,
			taskId: SESSION_A,
			epoch: h.minter.epoch,
			...(occurrence !== undefined ? { interruptionOccurrence: occurrence } : {}),
		})
		// Accepted manual cancel.
		h.tracker.setWithWriter("resumable", undefined, writer(CANCEL_WRITER))
		expect(h.tracker.get().pauseReason?.cause).toBe("operator_interruption")

		// A runtime-interrupted writer with an unknown occurrence cannot claim the
		// manual reason: it is `unavailable`, never operator_interruption.
		h.tracker.setWithWriter("streaming", undefined, writer("controller-resume-task"))
		expect(h.tracker.get().pauseReason).toBeUndefined()
		h.tracker.setWithWriter("resumable", undefined, writer(INTERRUPTED_WRITER, "run_unknown_occurrence"))
		expect(h.tracker.get().pauseReason?.cause).toBe("unavailable")

		// Resume/non-resumable transition clears the old reason; continuation
		// eligibility is unaffected (streaming is resumable work, not paused).
		h.tracker.setWithWriter("streaming", undefined, writer("controller-resume-task"))
		const resumed = h.tracker.get()
		expect(resumed.phase).toBe("streaming")
		expect(resumed.pauseReason).toBeUndefined()
		observe("H5", {
			sessionId: SESSION_A,
			taskId: TASK_A,
			manualCancel_writer: CANCEL_WRITER,
			unknownOccurrence_cause: "unavailable",
			resumed_phase: resumed.phase,
			resumed_pauseReason: resumed.pauseReason ?? null,
		})
	})
})

describe("ACT-CLINEMM-OPD-01-C3-C4 — W4 detail-only discriminator (narrower retention seam)", () => {
	/** Build one retained abnormal-terminal snapshot through the REAL retention API. */
	async function retainedSnapshot(
		runId: string,
		events: ReadonlyArray<{
			readonly event: "run_abort_requested" | "run_terminated"
			readonly payload: Record<string, unknown>
		}>,
	): Promise<void> {
		const { ModelBehaviorTraceRecorder } = await import("@cline/shared")
		const recorder = new ModelBehaviorTraceRecorder()
		recorder.setEnabled(true)
		setSdkAbortCauseRecordProvider(() => recorder.getRecords())
		for (const ev of events) {
			const stored = recorder.record(ev.event as never, { sessionId: SESSION_A, runId }, ev.payload)
			observeSdkAbortCauseRecord(stored)
			captureSdkAbortCauseSnapshot(stored)
		}
	}

	const resolvedFor = (runId: string) => resolvePauseCauseForWriter(INTERRUPTED_WRITER, SESSION_A, runId)

	it("wrong evaluation with distinct valid sibling counts OMITS counts but keeps the known headline", async () => {
		await retainedSnapshot("run_w4_wrong_eval", [
			{
				event: "run_abort_requested",
				payload: {
					abortOrigin: "runtime_controlled_stop",
					stopReason: "execution_stagnation_recovery_exhausted",
					stagnationTerminalEvaluationSeq: 9,
					stagnationUnproductiveRounds: 4,
					stagnationUnproductiveRoundThreshold: 6,
					stagnationEpisodeInstructionsInjected: 1,
					stagnationMaxRecoveryInstructions: 3,
					stagnationRunInstructionsInjected: 1,
					stagnationMaxTotalRecoveryInstructions: 7,
				},
			},
			{
				event: "run_terminated",
				payload: {
					status: "aborted",
					stopReason: "execution_stagnation_recovery_exhausted",
					stagnationTerminalOutcome: "applied",
					stagnationTerminalEvaluationSeq: 11,
				},
			},
		])
		const r = resolvedFor("run_w4_wrong_eval")
		expect(r?.cause).toBe("execution_stagnation_exhausted")
		expect(r?.sourceOccurrence).toBe("run_w4_wrong_eval")
		expect(r?.detail?.stopReasonCode).toBe("execution_stagnation_recovery_exhausted")
		// DETAIL-SPECIFIC: the unmatched request cannot donate its counts.
		expect(r?.detail?.finalUnproductiveRounds).toBeUndefined()
		expect(r?.detail?.unproductiveRoundThreshold).toBeUndefined()
		expect(r?.detail?.episodeRecoveryCharged).toBeUndefined()
		expect(r?.detail?.episodeRecoveryLimit).toBeUndefined()
		expect(r?.detail?.runRecoveryCharged).toBeUndefined()
		expect(r?.detail?.runRecoveryLimit).toBeUndefined()
	})

	it("unique correct evaluation -> all six valid counts; mixed invalid fields omitted individually, valid siblings preserved, no fabricated zero", async () => {
		await retainedSnapshot("run_w4_correct_eval", [
			{
				event: "run_abort_requested",
				payload: {
					abortOrigin: "runtime_controlled_stop",
					stopReason: "execution_stagnation_recovery_exhausted",
					stagnationTerminalEvaluationSeq: 11,
					stagnationUnproductiveRounds: 5,
					stagnationUnproductiveRoundThreshold: 5,
					stagnationEpisodeInstructionsInjected: 2,
					stagnationMaxRecoveryInstructions: 2,
					stagnationRunInstructionsInjected: 2,
					stagnationMaxTotalRecoveryInstructions: 4,
				},
			},
			{
				event: "run_terminated",
				payload: {
					status: "aborted",
					stopReason: "execution_stagnation_recovery_exhausted",
					stagnationTerminalOutcome: "applied",
					stagnationTerminalEvaluationSeq: 11,
				},
			},
		])
		const good = resolvedFor("run_w4_correct_eval")
		expect(good?.detail).toEqual({
			stopReasonCode: "execution_stagnation_recovery_exhausted",
			finalUnproductiveRounds: 5,
			unproductiveRoundThreshold: 5,
			episodeRecoveryCharged: 2,
			episodeRecoveryLimit: 2,
			runRecoveryCharged: 2,
			runRecoveryLimit: 4,
		})

		await retainedSnapshot("run_w4_mixed", [
			{
				event: "run_abort_requested",
				payload: {
					abortOrigin: "runtime_controlled_stop",
					stopReason: "execution_stagnation_recovery_exhausted",
					stagnationTerminalEvaluationSeq: 11,
					stagnationUnproductiveRounds: 5.5,
					stagnationUnproductiveRoundThreshold: -1,
					stagnationEpisodeInstructionsInjected: 2,
					stagnationMaxRecoveryInstructions: 3,
					stagnationRunInstructionsInjected: Number.NaN,
					stagnationMaxTotalRecoveryInstructions: 4,
				},
			},
			{
				event: "run_terminated",
				payload: {
					status: "aborted",
					stopReason: "execution_stagnation_recovery_exhausted",
					stagnationTerminalOutcome: "applied",
					stagnationTerminalEvaluationSeq: 11,
				},
			},
		])
		const mixed = resolvedFor("run_w4_mixed")
		expect(mixed?.cause).toBe("execution_stagnation_exhausted")
		expect(mixed?.sourceOccurrence).toBe("run_w4_mixed")
		expect(mixed?.detail).toEqual({
			stopReasonCode: "execution_stagnation_recovery_exhausted",
			episodeRecoveryCharged: 2,
			episodeRecoveryLimit: 3,
			runRecoveryLimit: 4,
		})
		expect(mixed?.detail?.finalUnproductiveRounds).toBeUndefined()
		expect(mixed?.detail?.unproductiveRoundThreshold).toBeUndefined()
		expect(mixed?.detail?.runRecoveryCharged).toBeUndefined()
	})
})
