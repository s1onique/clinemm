/**
 * ACT-CLINEMM-OPD-02-C4-TYPED-STOP-REASON-EXECUTABLE-CORRESPONDENCE-AND-NATIVE-CURRENT-CLOSURE-01
 * — W2a-1 EXECUTABLE CORRESPONDENCE witness (isolated; OWN route config
 * `vitest.config.opd02c4.ts`; EXCLUDED from the base suite).
 *
 * WHAT THIS CLOSES (the two remaining P1 qualification gaps on the ALREADY
 * REPAIRED C3 production subject — no production byte is changed here)
 * ----------------------------------------------------------------------
 *  Q2  The C3 witness constructed a fresh `ModelBehaviorTraceRecorder` and
 *      called `recorder.record` / `observeSdkAbortCauseRecord` /
 *      `captureSdkAbortCauseSnapshot` BY HAND. The real functions were used,
 *      but the incumbent production WRAPPER
 *      `recordModelBehaviorTrace` (the single registered ingestion chain that
 *      installs the retention record provider itself) was never exercised.
 *      This witness drives the ACTUAL wrapper on the module-level SINGLETON
 *      recorder and reads the retained value back out of the REAL retention.
 *
 *  Q3  The C3 witness compared surfaces through the LEGACY fallback
 *      `selectSelectedPauseReason(turnState, undefined)`, which ignores the
 *      publication identity entirely. That cannot prove that a selected
 *      publication and the carried reason describe the SAME commit. This
 *      witness drives the NON-LEGACY path with a real publication seq, and
 *      requires the typed `publication_identity_mismatch` fault on a
 *      mismatched seq (with NO borrowed detail and NO borrowed occurrence).
 *
 * WHAT IS ASSERTED
 * ----------------
 *  - POSITIVE (real wrapper): the exact admitted 68-character runtime-hook
 *    reason survives `recordModelBehaviorTrace` -> retention -> compiled-Elm
 *    resolver -> committed pause -> selected publication, together with the
 *    exact occurrence and the exact committed seq.
 *  - NEGATIVE (real wrapper): an over-long NON-member reason is still elided
 *    by the repaired sanitizer, so the same chain yields an explicit
 *    integrity fault and NO detail / NO occurrence.
 *  - SELECTION: a matched seq selects the committed reason; a foreign or
 *    stale seq yields the TYPED fault, never a borrowed reason.
 *  - PRESENTATION: W4-15 and W4-16 differ in BOTH label and detail; the three
 *    control-plane rows share ONE coarse label but keep DISTINCT selected
 *    `detail.stopReasonCode` values.
 *
 * CLASSIFICATION: the accepted-interruption stimuli are SYNTHETIC_REAL —
 * injected through the REAL production ingestion wrapper. Everything they
 * flow through afterwards is REAL production code. NOT LIVE.
 */
import type { TaskHeaderPresentationProjection, TurnState } from "@shared/ExtensionMessage"
import {
	PAUSE_INTEGRITY_FAULT_LABELS,
	PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL,
	pauseReasonPresentation,
	RUNTIME_INTERRUPTION_WRITER,
} from "@shared/pause-reason"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { selectSelectedPauseReason } from "../../../webview-ui/src/components/chat/pause-reason-selection"
import { taskHeaderPresentationStateLabel } from "../../../webview-ui/src/components/chat/task-header/taskHeaderTelemetryHelpers"
import { MessageIdMinter } from "../message-id-minter"
import {
	_resetModelBehaviorTrace,
	getModelBehaviorTraceRecords,
	recordModelBehaviorTrace,
	setModelBehaviorTraceEnabled,
} from "../model-behavior-trace-runtime"
import { buildPauseAuthorityFacts, resolvePauseCauseForWriter } from "../turn-abort-origin"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION_ID = "1798910000000_opd02c4"
const TASK_ID = "conv_opd02c4_task"
const EPOCH = 7
const REQUEST_ID = "req_opd02c4"

/** The 68-character admitted runtime-hook token the C3 repair conserves. */
const LONG_CONTROL_PLANE = "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum"
const SHORT_CONTROL_PLANE = "twl_control_plane_bound_exhausted"
const NO_SUCCESSOR_CONTROL_PLANE = "twl_control_plane_bound_exhausted:no_admissible_successor"
/** Over-long NON-member: must still be elided (privacy unchanged). */
const LONG_UNRECOGNIZED = `unrecognized_runtime_stop_${"x".repeat(50)}`

const ELIDED_STRING = /^\[STRING:\d+\]$/
const GENERIC_LABEL = "Paused — reason unavailable"
const MISMATCH_LABEL = PAUSE_INTEGRITY_FAULT_LABELS.publication_identity_mismatch

interface AppliedStopRow {
	readonly id: string
	readonly authority: string
	readonly reason: string
	readonly runId: string
	readonly cause: string
	readonly detailCode: string
}

const APPLIED_ROWS: readonly AppliedStopRow[] = [
	{
		id: "W4-25",
		authority: "runtime_hook",
		reason: SHORT_CONTROL_PLANE,
		runId: "run_opd02c4_w425",
		cause: "twl_control_plane_bound_exhausted",
		detailCode: SHORT_CONTROL_PLANE,
	},
	{
		id: "W4-26",
		authority: "runtime_hook",
		reason: LONG_CONTROL_PLANE,
		runId: "run_opd02c4_w426",
		cause: "twl_control_plane_bound_exhausted",
		detailCode: LONG_CONTROL_PLANE,
	},
	{
		id: "W4-27",
		authority: "runtime_hook",
		reason: NO_SUCCESSOR_CONTROL_PLANE,
		runId: "run_opd02c4_w427",
		cause: "twl_control_plane_bound_exhausted",
		detailCode: NO_SUCCESSOR_CONTROL_PLANE,
	},
	{
		id: "W4-15",
		authority: "terminal_authority",
		reason: "execution_stagnation_recovery_exhausted",
		runId: "run_opd02c4_w415",
		cause: "execution_stagnation_exhausted",
		detailCode: "execution_stagnation_recovery_exhausted",
	},
	{
		id: "W4-16",
		authority: "terminal_authority",
		reason: "execution_stagnation_reconnaissance_continuation_exhausted",
		runId: "run_opd02c4_w416",
		cause: "execution_stagnation_exhausted",
		detailCode: "execution_stagnation_reconnaissance_continuation_exhausted",
	},
]

/** Monotonic driver counter: every drive gets its OWN occurrence identity. */
let driveCounter = 0

/**
 * Drive ONE applied runtime stop through the REAL PRODUCTION INGESTION
 * WRAPPER (`recordModelBehaviorTrace`) — NOT by replaying its component calls.
 *
 * The wrapper `setSdkAbortCauseRecordProvider` was installed at module load by
 * `model-behavior-trace-runtime.ts` over the SINGLETON recorder, so the record
 * the retention layer reads back is the one THIS exact call produced.
 */
function ingestThroughProductionWrapper(
	authority: string,
	reason: string,
	terminalOutcome = "applied",
): { readonly runId: string; readonly records: readonly unknown[] } {
	// The abort-cause retention accumulator is keyed by session + occurrence
	// and is a SEPARATE module-level ring from the recorder (the recorder is
	// only its record PROVIDER, installed once at module load by
	// `model-behavior-trace-runtime.ts`). `_resetSdkAbortCauseRetention()`
	// would clear that provider — production never does that — so this driver
	// instead mints a FRESH occurrence per drive, exactly as production gives
	// every run its own occurrence identity.
	driveCounter += 1
	const runId = `run_opd02c4_${driveCounter}`
	const observation = { sessionId: SESSION_ID, runId, modelRequestId: `req_opd02c4_${driveCounter}` }
	recordModelBehaviorTrace("model_request_start", { ...observation, payload: {} })
	recordModelBehaviorTrace("run_abort_requested", {
		...observation,
		payload: {
			abortOrigin: "runtime_controlled_stop",
			initiator: "agent_runtime",
			stopAuthority: authority,
			stopReason: reason,
		},
	})
	recordModelBehaviorTrace("run_terminated", {
		...observation,
		payload: {
			status: "aborted",
			terminalPath: "controlled_stop",
			stopReason: reason,
			stagnationTerminalOutcome: terminalOutcome,
			stagnationTerminalEvaluationSeq: 1,
		},
	})
	return { runId, records: getModelBehaviorTraceRecords() }
}

/** Commit one `resumable` transition through the REAL mutation seam. */
function commitResumable(writerId: string, occurrence: string): TurnState {
	const tracker = new TurnStateTracker(new MessageIdMinter(), (w, expectedOccurrence) =>
		resolvePauseCauseForWriter(w, SESSION_ID, expectedOccurrence),
	)
	tracker.setWithWriter("resumable", undefined, {
		writerId: writerId as never,
		taskId: TASK_ID,
		epoch: EPOCH,
		interruptionOccurrence: occurrence,
	})
	return tracker.get()
}

interface ObservedStop {
	/** The occurrence identity THIS drive minted and used end to end. */
	readonly runId: string
	readonly records: readonly unknown[]
	readonly readBackStopReason: unknown
	readonly resolution: ReturnType<typeof resolvePauseCauseForWriter>
	readonly state: TurnState
}

function driveAppliedStop(authority: string, reason: string, terminalOutcome?: string): ObservedStop {
	const { runId, records } = ingestThroughProductionWrapper(authority, reason, terminalOutcome)
	const facts = buildPauseAuthorityFacts(RUNTIME_INTERRUPTION_WRITER, SESSION_ID, runId, undefined)
	const resolution = resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER, SESSION_ID, runId, undefined)
	const state = commitResumable(RUNTIME_INTERRUPTION_WRITER, runId)
	return {
		runId,
		records,
		readBackStopReason: (facts.evidence as { stopReason?: string }).stopReason,
		resolution,
		state,
	}
}

function diagnosisCause(diagnosis: unknown): string | undefined {
	return (diagnosis as { cause?: string } | undefined)?.cause
}

function diagnosisFault(diagnosis: unknown): string | undefined {
	return (diagnosis as { fault?: string } | undefined)?.fault
}

describe("ACT-CLINEMM-OPD-02-C4 W2a-1 — Q2: the ACTUAL production ingestion wrapper retains the exact typed reason", () => {
	beforeEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
	})

	afterEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(false)
	})

	it("P1: the real wrapper records the three-event stream and the exact 68-char reason survives to the committed publication", () => {
		for (const row of APPLIED_ROWS) {
			_resetModelBehaviorTrace()
			setModelBehaviorTraceEnabled(true)
			const observed = driveAppliedStop(row.authority, row.reason)
			// The wrapper produced REAL records on the SINGLETON recorder.
			expect(`${row.id}:recordCount:${observed.records.length}`).toBe(`${row.id}:recordCount:3`)
			// The diagnostic read-back carries the EXACT token (never elided).
			expect(`${row.id}:readBack:${observed.readBackStopReason}`).toBe(`${row.id}:readBack:${row.reason}`)
			expect(`${row.id}:elided:${ELIDED_STRING.test(String(observed.readBackStopReason))}`).toBe(`${row.id}:elided:false`)
			// The compiled-Elm resolver establishes the coarse cause.
			expect(`${row.id}:cause:${observed.resolution?.diagnosis?.kind}`).toBe(`${row.id}:cause:caused`)
			expect(`${row.id}:causeCode:${diagnosisCause(observed.resolution?.diagnosis)}`).toBe(
				`${row.id}:causeCode:${row.cause}`,
			)
			// The bounded detail is the EXACT applied reason.
			expect(`${row.id}:detail:${observed.resolution?.detail?.stopReasonCode}`).toBe(`${row.id}:detail:${row.detailCode}`)
			// The source occurrence is the accepted interruption occurrence.
			expect(`${row.id}:occurrence:${observed.resolution?.sourceOccurrence}`).toBe(`${row.id}:occurrence:${observed.runId}`)
			// The COMMIT carries the same diagnosis / detail / occurrence and a
			// REAL committed seq stamped by the tracker mutation.
			expect(`${row.id}:committedSeqPositive:${typeof observed.state.seq === "number" && observed.state.seq > 0}`).toBe(
				`${row.id}:committedSeqPositive:true`,
			)
			expect(`${row.id}:reasonSeqIsCommittedSeq:${observed.state.pauseReason?.seq === observed.state.seq}`).toBe(
				`${row.id}:reasonSeqIsCommittedSeq:true`,
			)
			expect(`${row.id}:committedCause:${observed.state.pauseReason?.cause}`).toBe(`${row.id}:committedCause:${row.cause}`)
			expect(`${row.id}:committedDetail:${observed.state.pauseReason?.detail?.stopReasonCode}`).toBe(
				`${row.id}:committedDetail:${row.detailCode}`,
			)
			expect(`${row.id}:committedOccurrence:${observed.state.pauseReason?.sourceOccurrence}`).toBe(
				`${row.id}:committedOccurrence:${observed.runId}`,
			)
		}
	})

	it("N1: an over-long NON-member reason is STILL elided, so the wrapper yields an explicit integrity fault with no detail and no occurrence", () => {
		const observed = driveAppliedStop("runtime_hook", LONG_UNRECOGNIZED)
		expect(`n1:recordCount:${observed.records.length}`).toBe("n1:recordCount:3")
		expect(`n1:readBack:${observed.readBackStopReason}`).toBe(`n1:readBack:[STRING:${LONG_UNRECOGNIZED.length}]`)
		expect(`n1:kind:${observed.resolution?.diagnosis?.kind}`).toBe("n1:kind:integrity_fault")
		expect(`n1:fault:${diagnosisFault(observed.resolution?.diagnosis)}`).toBe("n1:fault:unrecognized_producer_token")
		expect(`n1:detail:${observed.resolution?.detail?.stopReasonCode}`).toBe("n1:detail:undefined")
		expect(`n1:occurrence:${observed.resolution?.sourceOccurrence}`).toBe("n1:occurrence:undefined")
		expect(`n1:committedDetail:${observed.state.pauseReason?.detail?.stopReasonCode}`).toBe("n1:committedDetail:undefined")
		expect(`n1:committedCause:${observed.state.pauseReason?.cause}`).toBe("n1:committedCause:unavailable")
	})

	it("N2: a DISABLED recorder produces no record and no minted cause through the wrapper", () => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(false)
		const observed = driveAppliedStop("runtime_hook", LONG_CONTROL_PLANE)
		expect(`n2:recordCount:${observed.records.length}`).toBe("n2:recordCount:0")
		expect(`n2:committedCause:${observed.state.pauseReason?.cause}`).toBe("n2:committedCause:unavailable")
		expect(`n2:committedDetail:${observed.state.pauseReason?.detail?.stopReasonCode}`).toBe("n2:committedDetail:undefined")
		expect(`n2:committedOccurrence:${observed.state.pauseReason?.sourceOccurrence}`).toBe("n2:committedOccurrence:undefined")
	})
})

describe("ACT-CLINEMM-OPD-02-C4 W2a-1 — Q3: NON-LEGACY selected-publication identity and the real operator formatters", () => {
	beforeEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
	})

	afterEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(false)
	})

	it("S1: a MATCHED publication seq selects the exact committed reason, detail and occurrence on BOTH real surfaces", () => {
		for (const row of APPLIED_ROWS) {
			_resetModelBehaviorTrace()
			setModelBehaviorTraceEnabled(true)
			const observed = driveAppliedStop(row.authority, row.reason)
			const state = observed.state
			const publication: TaskHeaderPresentationProjection = {
				phase: state.phase,
				source: "host",
				seq: state.seq,
			}
			const selected = selectSelectedPauseReason(state, publication)
			// Non-legacy path: the selection is the committed reason itself.
			expect(`${row.id}:selectedIsCommitted:${selected === state.pauseReason}`).toBe(`${row.id}:selectedIsCommitted:true`)
			expect(`${row.id}:selectedCause:${diagnosisCause(selected?.diagnosis)}`).toBe(`${row.id}:selectedCause:${row.cause}`)
			expect(`${row.id}:selectedDetail:${selected?.detail?.stopReasonCode}`).toBe(
				`${row.id}:selectedDetail:${row.detailCode}`,
			)
			expect(`${row.id}:selectedOccurrence:${selected?.sourceOccurrence}`).toBe(
				`${row.id}:selectedOccurrence:${observed.runId}`,
			)
			expect(`${row.id}:selectedSeqIsPublication:${selected?.seq === publication.seq}`).toBe(
				`${row.id}:selectedSeqIsPublication:true`,
			)
			// Both REAL operator surfaces read the SAME selected projection.
			const header = taskHeaderPresentationStateLabel(publication, state)
			const panel = pauseReasonPresentation(selected)
			expect(`${row.id}:headerIsGeneric:${header.label === GENERIC_LABEL}`).toBe(`${row.id}:headerIsGeneric:false`)
			expect(`${row.id}:headerIsMismatch:${header.label === MISMATCH_LABEL}`).toBe(`${row.id}:headerIsMismatch:false`)
			expect(`${row.id}:headerPanelAgree:${header.label === panel.label}`).toBe(`${row.id}:headerPanelAgree:true`)
		}
	})

	it("S2: a STALE/FOREIGN publication seq yields the TYPED publication_identity_mismatch fault with NO borrowed detail and NO borrowed occurrence", () => {
		for (const row of APPLIED_ROWS) {
			_resetModelBehaviorTrace()
			setModelBehaviorTraceEnabled(true)
			const observed = driveAppliedStop(row.authority, row.reason)
			const state = observed.state
			for (const offset of [-1, 1, 99]) {
				const publication: TaskHeaderPresentationProjection = {
					phase: state.phase,
					source: "host",
					seq: state.seq + offset,
				}
				const selected = selectSelectedPauseReason(state, publication)
				expect(`${row.id}:off${offset}:kind:${selected?.diagnosis?.kind}`).toBe(
					`${row.id}:off${offset}:kind:integrity_fault`,
				)
				expect(`${row.id}:off${offset}:fault:${diagnosisFault(selected?.diagnosis)}`).toBe(
					`${row.id}:off${offset}:fault:publication_identity_mismatch`,
				)
				// The stale committed reason is NOT borrowed.
				expect(`${row.id}:off${offset}:detail:${selected?.detail?.stopReasonCode}`).toBe(
					`${row.id}:off${offset}:detail:undefined`,
				)
				expect(`${row.id}:off${offset}:occurrence:${selected?.sourceOccurrence}`).toBe(
					`${row.id}:off${offset}:occurrence:undefined`,
				)
				expect(`${row.id}:off${offset}:cause:${selected?.cause}`).toBe(`${row.id}:off${offset}:cause:unavailable`)
				// `seq` is the SELECTED publication's sequence, never the reason's.
				expect(`${row.id}:off${offset}:seq:${selected?.seq}`).toBe(`${row.id}:off${offset}:seq:${publication.seq}`)
				const header = taskHeaderPresentationStateLabel(publication, state)
				expect(`${row.id}:off${offset}:header:${header.label}`).toBe(`${row.id}:off${offset}:header:${MISMATCH_LABEL}`)
			}
		}
	})

	it("S3: a committed reason stamped with a FOREIGN seq is refused even when the turnState seq matches (adverse control only)", () => {
		const observed = driveAppliedStop("runtime_hook", LONG_CONTROL_PLANE)
		const state = observed.state
		const committedReason = state.pauseReason
		expect(`s3:hasCommittedReason:${committedReason !== undefined}`).toBe("s3:hasCommittedReason:true")
		// Construct an adverse carrier: the reason's OWN seq drifted away from
		// the committed phase seq. This is a CONTROL projection (never a
		// positive production observation).
		const drifted: TurnState = {
			...state,
			pauseReason: { ...(committedReason as object), seq: state.seq + 5 } as TurnState["pauseReason"],
		}
		const publication = { seq: state.seq }
		const selected = selectSelectedPauseReason(drifted, publication)
		expect(`s3:kind:${selected?.diagnosis?.kind}`).toBe("s3:kind:integrity_fault")
		expect(`s3:fault:${diagnosisFault(selected?.diagnosis)}`).toBe("s3:fault:publication_identity_mismatch")
		expect(`s3:detail:${selected?.detail?.stopReasonCode}`).toBe("s3:detail:undefined")
		expect(`s3:occurrence:${selected?.sourceOccurrence}`).toBe("s3:occurrence:undefined")
	})

	it("S4: the LEGACY fallback is CONSERVED but is NOT the non-legacy evidence (it ignores the publication identity)", () => {
		const observed = driveAppliedStop("runtime_hook", LONG_CONTROL_PLANE)
		const state = observed.state
		// Legacy: no presentation projection -> the carried reason is used.
		const legacy = selectSelectedPauseReason(state, undefined)
		expect(`s4:legacyDetail:${legacy?.detail?.stopReasonCode}`).toBe(`s4:legacyDetail:${LONG_CONTROL_PLANE}`)
		expect(`s4:legacyProjectionSeqIsCommittedSeq:${legacy?.seq === state.seq}`).toBe(
			"s4:legacyProjectionSeqIsCommittedSeq:true",
		)
		// The legacy projection carries the reason's own seq, so it can never
		// prove a publication identity match — which is exactly why the
		// non-legacy observation above is the admissible one.
		expect(`s4:legacyMintsNoFault:${legacy?.diagnosis?.kind}`).toBe("s4:legacyMintsNoFault:caused")
	})
})

describe("ACT-CLINEMM-OPD-02-C4 W2a-1 — Q3: W4-15 vs W4-16 and W4-25/26/27 PRESENTATION distinctions on the real formatter", () => {
	beforeEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
	})

	afterEach(() => {
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(false)
	})

	it("D1: W4-15 and W4-16 share ONE coarse cause but differ in BOTH the real label and the real detail", () => {
		const w415 = driveAppliedStop("terminal_authority", APPLIED_ROWS[3].reason)
		_resetModelBehaviorTrace()
		setModelBehaviorTraceEnabled(true)
		const w416 = driveAppliedStop("terminal_authority", APPLIED_ROWS[4].reason)

		const sel15 = selectSelectedPauseReason(w415.state, { seq: w415.state.seq })
		const sel16 = selectSelectedPauseReason(w416.state, { seq: w416.state.seq })
		const pres15 = pauseReasonPresentation(sel15)
		const pres16 = pauseReasonPresentation(sel16)

		// Same coarse cause ...
		expect(`d1:sameCause:${diagnosisCause(sel15?.diagnosis) === diagnosisCause(sel16?.diagnosis)}`).toBe("d1:sameCause:true")
		// ... distinct retained stop reason codes ...
		expect(`d1:distinctDetail:${sel15?.detail?.stopReasonCode !== sel16?.detail?.stopReasonCode}`).toBe(
			"d1:distinctDetail:true",
		)
		// ... and DISTINCT real operator presentation on BOTH label and detail.
		expect(`d1:distinctLabel:${pres15.label !== pres16.label}`).toBe("d1:distinctLabel:true")
		expect(`d1:distinctPresentationDetail:${pres15.detail !== pres16.detail}`).toBe("d1:distinctPresentationDetail:true")
		// The reconnaissance row is the one the incumbent taxonomy names.
		expect(`d1:w416Label:${pres16.label}`).toBe(`d1:w416Label:${PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL}`)
		expect(`d1:w415LabelIsReconnaissance:${pres15.label === PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL}`).toBe(
			"d1:w415LabelIsReconnaissance:false",
		)
		// The real header agrees with the real panel for each row.
		const w415Publication: TaskHeaderPresentationProjection = {
			phase: w415.state.phase,
			source: "host",
			seq: w415.state.seq,
		}
		const w416Publication: TaskHeaderPresentationProjection = {
			phase: w416.state.phase,
			source: "host",
			seq: w416.state.seq,
		}
		expect(`d1:w415Header:${taskHeaderPresentationStateLabel(w415Publication, w415.state).label}`).toBe(
			`d1:w415Header:${pres15.label}`,
		)
		expect(`d1:w416Header:${taskHeaderPresentationStateLabel(w416Publication, w416.state).label}`).toBe(
			`d1:w416Header:${pres16.label}`,
		)
	})

	it("D2: the three control-plane rows share ONE coarse presentation label but keep DISTINCT selected stopReasonCode values", () => {
		const selected: Record<string, string | undefined> = {}
		const labels: Record<string, string> = {}
		for (const row of APPLIED_ROWS.slice(0, 3)) {
			_resetModelBehaviorTrace()
			setModelBehaviorTraceEnabled(true)
			const observed = driveAppliedStop(row.authority, row.reason)
			const projection = selectSelectedPauseReason(observed.state, { seq: observed.state.seq })
			selected[row.id] = projection?.detail?.stopReasonCode
			labels[row.id] = pauseReasonPresentation(projection).label
		}
		// One coarse label across the three variants ...
		expect(`d2:label25eq26:${labels["W4-25"] === labels["W4-26"]}`).toBe("d2:label25eq26:true")
		expect(`d2:label26eq27:${labels["W4-26"] === labels["W4-27"]}`).toBe("d2:label26eq27:true")
		expect(`d2:labelIsGeneric:${labels["W4-25"] === GENERIC_LABEL}`).toBe("d2:labelIsGeneric:false")
		// ... and THREE DISTINCT exact selected stop reason codes.
		expect(`d2:distinct25_26:${selected["W4-25"] !== selected["W4-26"]}`).toBe("d2:distinct25_26:true")
		expect(`d2:distinct26_27:${selected["W4-26"] !== selected["W4-27"]}`).toBe("d2:distinct26_27:true")
		expect(`d2:distinct25_27:${selected["W4-25"] !== selected["W4-27"]}`).toBe("d2:distinct25_27:true")
		// None of them degrades into an elision placeholder.
		for (const id of ["W4-25", "W4-26", "W4-27"]) {
			expect(`${id}:placeholder:${ELIDED_STRING.test(String(selected[id]))}`).toBe(`${id}:placeholder:false`)
		}
		// The exact long tokens are conserved on the SELECTED publication.
		expect(`d2:w426Selected:${selected["W4-26"]}`).toBe(`d2:w426Selected:${LONG_CONTROL_PLANE}`)
		expect(`d2:w427Selected:${selected["W4-27"]}`).toBe(`d2:w427Selected:${NO_SUCCESSOR_CONTROL_PLANE}`)
	})
})
