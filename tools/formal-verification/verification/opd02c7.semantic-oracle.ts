/**
 * ACT-CLINEMM-OPD-02-C7 W1a — VERSIONED C7 SEMANTIC-ORACLE COMPARATOR
 * (QD2 residual closure).
 *
 * THE DEFECT THIS SUCCESSOR CLOSES
 * --------------------------------
 * The frozen C6 gate never CONSUMED the model's own W4-15/W4-16 detail and
 * matched-publication cause. Reproduced against the frozen C6 comparator with a
 * freshly compiled oracle (opd02c7.semantic-oracle.reproduce.ts):
 *   QD2-C7-A  C6T_W415_DETAIL Recovery -> Reconnaissance  => 28/28 FALSE GREEN
 *   QD2-C7-B  C6T_P5_MATCH  Caused(OperatorInterruption) ->
 *                           Caused(TwlControlPlaneBoundExhausted) => FALSE GREEN
 * C6 used `C6T_W416_DETAIL` only for the W4-16 label, used C6T_W415_DIAGNOSIS
 * only for a distinctness bit, and reduced C6T_P5_MATCH to
 * `modelMatched.includes("Caused")` (a substring presence test).
 *
 * WHAT THIS MODULE ADDS
 * ---------------------
 * Rows whose EXPECTED side is the EXACT model tag mapped through a CLOSED
 * TYPED REPRESENTATION MAP to the production closed vocabulary, and whose
 * OBSERVED side is the REAL production seam (recorder retention -> resolver ->
 * committed turn state -> selection -> panel formatter):
 *   - W4-15 and W4-16 committed diagnosis cause,
 *   - W4-15 and W4-16 committed detail stop-reason code,
 *   - W4-15 and W4-16 selected presentation label,
 *   - W4-15 and W4-16 selected presentation detail PRESENCE relation,
 *   - the matched publication's preserved cause and diagnosis kind,
 *   - the alien selection's EXACT integrity fault,
 *   - an ADDITIONAL committed-detail distinctness relation (never a replacement
 *     for either exact field).
 *
 * STIMULUS INDEPENDENCE
 * ---------------------
 * The stimulus token is read from the FROZEN TYPED STIMULUS ROSTER
 * (`opd02c6.frozen-roster.ts::ROSTER_C6`, whose digest is anchored), NOT from
 * the oracle token under test and NOT from any observation: an oracle token
 * can never be used self-confirmingly as its own input.
 *
 * HONEST CLASSIFICATION
 * ---------------------
 * The seam is driven by a bounded SYNTHETIC invocation of the REAL production
 * functions (recorder retention, resolver, committed turn state, selection,
 * formatter). It is SYNTHETIC_REAL, not LIVE, and this module claims nothing
 * about a real wrapper/publication boundary — that witness is a separate W1a
 * increment. Nothing frozen is edited.
 */
import {
	PAUSE_CAUSE_LABELS,
	PAUSE_INTEGRITY_FAULT_LABELS,
	PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL,
	PAUSE_RECONNAISSANCE_EXHAUSTED_STOP_REASON,
	PAUSE_STAGNATION_STOP_REASON,
	RUNTIME_INTERRUPTION_WRITER,
	pauseReasonPresentation,
} from "../../../apps/vscode/src/shared/pause-reason.ts"
import { selectSelectedPauseReason } from "../../../apps/vscode/webview-ui/src/components/chat/pause-reason-selection.ts"
import { MessageIdMinter } from "../../../apps/vscode/src/sdk/message-id-minter.ts"
import {
	buildPauseAuthorityFacts,
	resolvePauseCauseForWriter,
} from "../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import { TurnStateTracker } from "../../../apps/vscode/src/sdk/turn-state-tracker.ts"
import { ModelBehaviorTraceRecorder } from "../../../sdk/packages/shared/dist/index.js"
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "../../../sdk/packages/core/dist/index.js"
import { ROSTER_C6 } from "./opd02c6.frozen-roster.ts"

const C7_SESSION = "1798999000701_opd02c7_c7"
const RT = RUNTIME_INTERRUPTION_WRITER
const MODEL_TAG_PREFIX = "Opd02PauseAuthority."

/** The structural view of a compiled oracle this comparator consumes. */
export interface CompiledOracleView {
	readonly rows: ReadonlyMap<string, string>
}

export interface C7SemanticRow {
	readonly id: string
	readonly family: string
	readonly bound: boolean
	readonly expected: string
	readonly expectedSource: string
	readonly observed: string
	readonly observedSource: string
}

/**
 * CLOSED TYPED REPRESENTATION MAP — model `PauseCause` tag -> production
 * `PauseCauseCode`. `null` declares a construction the map deliberately does NOT
 * represent (a constructor carrying a payload we do not model here); an oracle
 * that selects it yields PENDING, never a pass.
 */
const CAUSE_CODE_BY_MODEL_CAUSE: Readonly<Record<string, string | null>> = {
	OperatorInterruption: "operator_interruption",
	OperatorCancellation: "operator_cancellation",
	ModeSwitch: "mode_switch",
	ContainmentHold: "containment_hold",
	CompletionBarrierHold: null,
	// The model's OWN total cause-code function
	// (`opd02c1.compiled-oracle.harness.dfy::CauseTag`) maps BOTH stagnation
	// causes onto the incumbent `execution_stagnation_exhausted` category; the
	// reconnaissance case is distinguished by its DETAIL identity, not by a
	// second cause (see the ESPC-03-C1-C2 F02 note in `pause-reason.ts`). The
	// map below is that authoritative function, not an invented collapse.
	StagnationRecoveryExhausted: "execution_stagnation_exhausted",
	StagnationReconnaissanceExhausted: "execution_stagnation_exhausted",
	StagnationRecoveryUndelivered: "execution_stagnation_undelivered",
	BoundedRecoveryExhausted: "bounded_recovery_exhausted",
	ObservationCapacityExhausted: "observation_capacity_exhausted",
	CompletionHoldDeadEnd: "completion_hold_dead_end",
	TwlControlPlaneBoundExhausted: "twl_control_plane_bound_exhausted",
	TwlWorkPlaneAdmissionDenied: "twl_work_plane_admission_denied",
}

/** CLOSED TYPED REPRESENTATION MAP — model `PauseIntegrityFault` -> production code. */
const FAULT_CODE_BY_MODEL_FAULT: Readonly<Record<string, string>> = {
	MissingExpectedOccurrence: "missing_expected_occurrence",
	NoMatchingAppliedTerminal: "no_matching_applied_terminal",
	AmbiguousAppliedTerminal: "ambiguous_applied_terminal",
	UnrecognizedProducerToken: "unrecognized_producer_token",
	PublicationIdentityMismatch: "publication_identity_mismatch",
	KernelExecutionFailure: "kernel_execution_failure",
}

/**
 * CLOSED TYPED REPRESENTATION MAP — model `PauseDetail` -> the PRODUCTION
 * closed stop-reason identity constant. The values are the production module's
 * own constants, not re-typed literals; `null` declares the details that carry
 * no closed stop-reason identity.
 */
const DETAIL_CODE_BY_MODEL_DETAIL: Readonly<Record<string, string | null>> = {
	DetailStagnationRecovery: PAUSE_STAGNATION_STOP_REASON,
	DetailStagnationReconnaissance: PAUSE_RECONNAISSANCE_EXHAUSTED_STOP_REASON,
	DetailNone: null,
	DetailOperator: null,
	DetailModeSwitch: null,
	DetailContainment: null,
	DetailCompletionBarrierHold: null,
	DetailStagnationUndelivered: null,
	DetailBoundedRecovery: null,
	DetailObservationCapacity: null,
	DetailCompletionHoldDeadEnd: null,
	DetailTwlWorkPlane: null,
	DetailTwlControlPlane: null,
	DetailLegacyRestore: null,
	DetailIntegrityFault: null,
}

/**
 * CLOSED TYPED REPRESENTATION MAP — model `PauseDetail` -> the operator
 * presentation LABEL the production formatter must produce.
 */
const LABEL_BY_MODEL_DETAIL: Readonly<Record<string, string>> = {
	DetailStagnationRecovery: PAUSE_CAUSE_LABELS.execution_stagnation_exhausted,
	DetailStagnationReconnaissance: PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL,
}

/**
 * CLOSED TYPED REPRESENTATION MAP — model `PauseDetail` -> whether the
 * production operator presentation carries a DETAIL sentence at all.
 *
 * `pause-reason.ts` renders the DETAIL sentence ONLY from MEASURED counters:
 * `formatStagnationDetail` returns `undefined` when no counter was committed
 * (a row carrying only `stopReasonCode`), while `formatReconnaissanceDetail`
 * ALWAYS states the actual limit. The map therefore encodes, per model detail,
 * whether the production formatter emits a sentence — it is a representation
 * fact, not a preference, and it is load-bearing: it is the row the QD2-C7-A
 * mutation also breaks.
 */
const PRESENTATION_DETAIL_PRESENCE_BY_MODEL_DETAIL: Readonly<Record<string, string>> = {
	DetailStagnationRecovery: "absent",
	DetailStagnationReconnaissance: "present",
}

/** The model `PauseCause` vocabulary this map claims to cover, in closed form. */
const MODEL_CAUSE_VOCABULARY: readonly string[] = [
	"OperatorInterruption",
	"OperatorCancellation",
	"ModeSwitch",
	"ContainmentHold",
	"CompletionBarrierHold",
	"StagnationRecoveryExhausted",
	"StagnationReconnaissanceExhausted",
	"StagnationRecoveryUndelivered",
	"BoundedRecoveryExhausted",
	"ObservationCapacityExhausted",
	"CompletionHoldDeadEnd",
	"TwlControlPlaneBoundExhausted",
	"TwlWorkPlaneAdmissionDenied",
]
const MODEL_FAULT_VOCABULARY: readonly string[] = [
	"MissingExpectedOccurrence",
	"NoMatchingAppliedTerminal",
	"AmbiguousAppliedTerminal",
	"UnrecognizedProducerToken",
	"PublicationIdentityMismatch",
	"KernelExecutionFailure",
]
const MODEL_DETAIL_VOCABULARY: readonly string[] = [
	"DetailNone",
	"DetailOperator",
	"DetailModeSwitch",
	"DetailContainment",
	"DetailCompletionBarrierHold",
	"DetailStagnationRecovery",
	"DetailStagnationReconnaissance",
	"DetailStagnationUndelivered",
	"DetailBoundedRecovery",
	"DetailObservationCapacity",
	"DetailCompletionHoldDeadEnd",
	"DetailTwlWorkPlane",
	"DetailTwlControlPlane",
	"DetailLegacyRestore",
	"DetailIntegrityFault",
]

export const C7_SEMANTIC_MAP_FAILURES: readonly string[] = (() => {
	const failures: string[] = []
	const check = (name: string, map: Readonly<Record<string, unknown>>, vocab: readonly string[]): void => {
		for (const v of vocab) if (!(v in map)) failures.push(`MAP_INCOMPLETE:${name}:${v}`)
		for (const k of Object.keys(map)) if (!vocab.includes(k)) failures.push(`MAP_EXTRA_KEY:${name}:${k}`)
	}
	check("CAUSE_CODE_BY_MODEL_CAUSE", CAUSE_CODE_BY_MODEL_CAUSE, MODEL_CAUSE_VOCABULARY)
	check("FAULT_CODE_BY_MODEL_FAULT", FAULT_CODE_BY_MODEL_FAULT, MODEL_FAULT_VOCABULARY)
	check("DETAIL_CODE_BY_MODEL_DETAIL", DETAIL_CODE_BY_MODEL_DETAIL, MODEL_DETAIL_VOCABULARY)
	return failures
})()

/** The exact ordered roster of C7 semantic rows this comparator claims. */
export const REQUIRED_C7_SEMANTIC_IDS: readonly string[] = [
	"C7-01-w415-committed-cause-exact",
	"C7-02-w416-committed-cause-exact",
	"C7-03-w415-committed-detail-exact",
	"C7-04-w416-committed-detail-exact",
	"C7-05-w415-selected-label-exact",
	"C7-06-w416-selected-label-exact",
	"C7-07-w415-presentation-detail-presence",
	"C7-08-w416-presentation-detail-presence",
	"C7-09-matched-publication-cause-exact",
	"C7-10-matched-publication-kind-exact",
	"C7-11-alien-selection-fault-exact",
	"C7-12-w415-w416-committed-detail-distinct-additional",
]

/**
 * The model `PauseDetail` tag -> the PRODUCTION closed stop-reason identity,
 * through the same closed typed map the gate uses. Exported so the independent
 * wrapper witness consumes the SAME representation relation rather than
 * re-deriving its own.
 */
export function modelDetailStopReason(modelDetailTag: string | undefined): string | undefined {
	const detail = detailOfTag(modelDetailTag)
	if (detail === undefined) return undefined
	const mapped = DETAIL_CODE_BY_MODEL_DETAIL[detail]
	return mapped === null ? undefined : mapped
}

/** Strip the compiled tag prefix; `undefined` for a foreign tag. */
const stripPrefix = (tag: string | undefined): string | undefined =>
	tag !== undefined && tag.startsWith(MODEL_TAG_PREFIX)
		? tag.slice(MODEL_TAG_PREFIX.length)
		: undefined

/** Model `Caused(<PauseCause>)` -> the bare cause constructor name. */
const causeOfCausedTag = (tag: string | undefined): string | undefined => {
	const body = stripPrefix(tag)
	if (body === undefined) return undefined
	const m = /^PauseDiagnosis\.Caused\((.*)\)$/.exec(body)
	if (m === null || m[1] === undefined) return undefined
	const cause = stripPrefix(m[1])
	if (cause === undefined) return undefined
	const c = /^PauseCause\.([A-Za-z]+)$/.exec(cause)
	return c === null ? undefined : c[1]
}

/** Model `DiagnosisIntegrityFault(<PauseIntegrityFault>)` -> the bare fault name. */
const faultOfTag = (tag: string | undefined): string | undefined => {
	const body = stripPrefix(tag)
	if (body === undefined) return undefined
	const m = /^PauseDiagnosis\.DiagnosisIntegrityFault\((.*)\)$/.exec(body)
	if (m === null || m[1] === undefined) return undefined
	const fault = stripPrefix(m[1])
	if (fault === undefined) return undefined
	const f = /^PauseIntegrityFault\.([A-Za-z]+)$/.exec(fault)
	return f === null ? undefined : f[1]
}

/** Model `PauseDetail.<X>` -> the bare detail name. */
const detailOfTag = (tag: string | undefined): string | undefined => {
	const body = stripPrefix(tag)
	if (body === undefined) return undefined
	const d = /^PauseDetail\.([A-Za-z]+)$/.exec(body)
	return d === null ? undefined : d[1]
}

/** The frozen typed STIMULUS roster row (independent of any observation). */
interface Stimulus {
	readonly id: string
	readonly authority: string
	readonly reason: string
}

const stimulusFromRoster = (rowId: string): Stimulus => {
	const row = ROSTER_C6.find((r) => r.id === rowId)
	if (row === undefined) throw new Error(`STIMULUS_ROW_ABSENT:${rowId}`)
	const ev = row.evidence as {
		state?: string
		stopAuthority?: string
		stopReason?: string
	}
	if (ev.state !== "unique" || typeof ev.stopAuthority !== "string" || typeof ev.stopReason !== "string") {
		throw new Error(`STIMULUS_ROW_NOT_TYPED_UNIQUE:${rowId}`)
	}
	return { id: rowId, authority: ev.stopAuthority, reason: ev.stopReason }
}

const STIMULUS_W415 = stimulusFromRoster("W4-15-rt-stagnation-recovery")
const STIMULUS_W416 = stimulusFromRoster("W4-16-rt-reconnaissance")
/** The frozen operator-interruption writer whose committed resumable transition
 * IS an accepted operator interruption (the model's P5 matched cause). */
const OPERATOR_INTERRUPTION_WRITER = "controller-cancel-task"

let c7Counter = 0

interface C7Drive {
	readonly runId: string
	readonly readBack: unknown
	/** The WHOLE committed turn state: the selector takes the state, not the
	 * projection, exactly as the incumbent consumer calls it. */
	readonly state: unknown
	readonly pauseReason: unknown
	readonly seq: number
}

function c7Retain(authority: string, reason: string, runId: string): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const emit = (
		event: "model_request_start" | "run_abort_requested" | "run_terminated",
		payload: Record<string, unknown>,
	): void => {
		const stored = recorder.record(
			event,
			{ sessionId: C7_SESSION, runId, modelRequestId: `req_opd02c7_c7_${c7Counter}` },
			payload,
		)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
	emit("model_request_start", {})
	emit("run_abort_requested", {
		abortOrigin: "runtime_controlled_stop",
		initiator: "agent_runtime",
		stopAuthority: authority,
		stopReason: reason,
	})
	emit("run_terminated", {
		status: "aborted",
		terminalPath: "controlled_stop",
		stopReason: reason,
		stagnationTerminalOutcome: "applied",
		stagnationTerminalEvaluationSeq: 1,
	})
}

/** Drive the REAL retention -> resolver -> committed turn state for one stimulus. */
function c7RuntimeDrive(authority: string, reason: string): C7Drive {
	c7Counter += 1
	const runId = `occ_opd02c7_c7_${c7Counter}`
	_resetSdkAbortCauseRetention()
	c7Retain(authority, reason, runId)
	const facts = buildPauseAuthorityFacts(RT, C7_SESSION, runId, undefined)
	const tracker = new TurnStateTracker(new MessageIdMinter(), (w, occ) =>
		resolvePauseCauseForWriter(w, C7_SESSION, occ),
	)
	tracker.setWithWriter("resumable", undefined, {
		writerId: RT as never,
		taskId: "conv_opd02c7_c7",
		epoch: 7,
		interruptionOccurrence: runId,
	})
	const state = tracker.get()
	return {
		runId,
		readBack: (facts.evidence as { stopReason?: string }).stopReason,
		state,
		pauseReason: state.pauseReason,
		seq: state.seq,
	}
}

/** Drive the REAL committed turn state for an OPERATOR-INTERRUPTION writer. */
function c7OperatorDrive(): C7Drive {
	c7Counter += 1
	const runId = `occ_opd02c7_c7_${c7Counter}`
	_resetSdkAbortCauseRetention()
	const tracker = new TurnStateTracker(new MessageIdMinter(), (w, occ) =>
		resolvePauseCauseForWriter(w, C7_SESSION, occ),
	)
	tracker.setWithWriter("resumable", undefined, {
		writerId: OPERATOR_INTERRUPTION_WRITER as never,
		taskId: "conv_opd02c7_c7",
		epoch: 7,
		interruptionOccurrence: runId,
	})
	const state = tracker.get()
	return { runId, readBack: undefined, state, pauseReason: state.pauseReason, seq: state.seq }
}

interface PauseReasonShape {
	readonly diagnosis?: { readonly kind?: string; readonly cause?: string; readonly fault?: string }
	readonly cause?: string
	readonly detail?: { readonly stopReasonCode?: string }
}

const diagnosisOf = (drive: C7Drive): PauseReasonShape["diagnosis"] =>
	(drive.pauseReason as PauseReasonShape | undefined)?.diagnosis

const detailCodeOf = (drive: C7Drive): string | undefined =>
	(drive.pauseReason as PauseReasonShape | undefined)?.detail?.stopReasonCode

/**
 * The C7 semantic gate. Every row's EXPECTED side is the model tag through a
 * closed typed representation map; the OBSERVED side is the real seam.
 * An unmapped/absent model fact makes the row PENDING (never a pass).
 */
export function c7SemanticGate(exp: CompiledOracleView): readonly C7SemanticRow[] {
	const rows: C7SemanticRow[] = []
	const push = (
		id: string,
		family: string,
		expected: string | undefined,
		expectedSource: string,
		observed: string,
		observedSource: string,
	): void => {
		if (expected === undefined) {
			rows.push({
				id,
				family,
				bound: false,
				expected: "PENDING",
				expectedSource,
				observed,
				observedSource,
			})
			return
		}
		rows.push({ id, family, bound: true, expected, expectedSource, observed, observedSource })
	}

	// ── the two runtime stimuli, driven from the FROZEN typed stimulus roster
	const d415 = c7RuntimeDrive(STIMULUS_W415.authority, STIMULUS_W415.reason)
	const d416 = c7RuntimeDrive(STIMULUS_W416.authority, STIMULUS_W416.reason)
	const dOperator = c7OperatorDrive()

	const modelW415Diag = exp.rows.get("C6T_W415_DIAGNOSIS")
	const modelW416Diag = exp.rows.get("C6T_W416_DIAGNOSIS")
	const modelW415Detail = exp.rows.get("C6T_W415_DETAIL")
	const modelW416Detail = exp.rows.get("C6T_W416_DETAIL")
	const modelP5Match = exp.rows.get("C6T_P5_MATCH")
	const modelP5Mismatch = exp.rows.get("C6T_P5_MISMATCH")

	const cause415 = causeOfCausedTag(modelW415Diag)
	const cause416 = causeOfCausedTag(modelW416Diag)
	const detail415 = detailOfTag(modelW415Detail)
	const detail416 = detailOfTag(modelW416Detail)
	const matchedCause = causeOfCausedTag(modelP5Match)
	const alienFault = faultOfTag(modelP5Mismatch)

	// ── C7-01/02 — EXACT committed diagnosis cause for both writers
	push(
		"C7-01-w415-committed-cause-exact",
		"C7-committed-cause",
		cause415 === undefined ? undefined : (CAUSE_CODE_BY_MODEL_CAUSE[cause415] ?? undefined),
		"MODEL_PAUSE_DIAGNOSIS_TAG_X_CLOSED_CAUSE_MAP:C6T_W415_DIAGNOSIS",
		String(diagnosisOf(d415)?.cause),
		"COMMITTED_PROJECTION",
	)
	push(
		"C7-02-w416-committed-cause-exact",
		"C7-committed-cause",
		cause416 === undefined ? undefined : (CAUSE_CODE_BY_MODEL_CAUSE[cause416] ?? undefined),
		"MODEL_PAUSE_DIAGNOSIS_TAG_X_CLOSED_CAUSE_MAP:C6T_W416_DIAGNOSIS",
		String(diagnosisOf(d416)?.cause),
		"COMMITTED_PROJECTION",
	)
	// ── C7-03/04 — EXACT committed detail identity for both writers. THIS is the
	//    field the QD2-C7-A mutation corrupts, and it is the field that must
	//    reject it.
	push(
		"C7-03-w415-committed-detail-exact",
		"C7-committed-detail",
		detail415 === undefined ? undefined : (DETAIL_CODE_BY_MODEL_DETAIL[detail415] ?? undefined),
		"MODEL_PAUSE_DETAIL_TAG_X_CLOSED_STOPREASON_MAP:C6T_W415_DETAIL",
		String(detailCodeOf(d415)),
		"COMMITTED_PROJECTION",
	)
	push(
		"C7-04-w416-committed-detail-exact",
		"C7-committed-detail",
		detail416 === undefined ? undefined : (DETAIL_CODE_BY_MODEL_DETAIL[detail416] ?? undefined),
		"MODEL_PAUSE_DETAIL_TAG_X_CLOSED_STOPREASON_MAP:C6T_W416_DETAIL",
		String(detailCodeOf(d416)),
		"COMMITTED_PROJECTION",
	)
	// ── C7-05/06 — EXACT selected presentation LABEL for both writers
	const sel415 = selectSelectedPauseReason(d415.state as never, { seq: d415.seq })
	const sel416 = selectSelectedPauseReason(d416.state as never, { seq: d416.seq })
	push(
		"C7-05-w415-selected-label-exact",
		"C7-selected-label",
		detail415 === undefined ? undefined : LABEL_BY_MODEL_DETAIL[detail415],
		"MODEL_PAUSE_DETAIL_TAG_X_CLOSED_LABEL_MAP:C6T_W415_DETAIL",
		pauseReasonPresentation(sel415).label,
		"PANEL_FORMATTER",
	)
	push(
		"C7-06-w416-selected-label-exact",
		"C7-selected-label",
		detail416 === undefined ? undefined : LABEL_BY_MODEL_DETAIL[detail416],
		"MODEL_PAUSE_DETAIL_TAG_X_CLOSED_LABEL_MAP:C6T_W416_DETAIL",
		pauseReasonPresentation(sel416).label,
		"PANEL_FORMATTER",
	)
	// ── C7-07/08 — presentation DETAIL PRESENCE relation derived from the model
	const presence = (p: { detail?: string }): string => (p.detail === undefined ? "absent" : "present")
	push(
		"C7-07-w415-presentation-detail-presence",
		"C7-presentation-detail-presence",
		detail415 === undefined ? undefined : PRESENTATION_DETAIL_PRESENCE_BY_MODEL_DETAIL[detail415],
		"MODEL_PAUSE_DETAIL_TAG_X_CLOSED_PRESENCE_MAP:C6T_W415_DETAIL",
		presence(pauseReasonPresentation(sel415)),
		"PANEL_FORMATTER",
	)
	push(
		"C7-08-w416-presentation-detail-presence",
		"C7-presentation-detail-presence",
		detail416 === undefined ? undefined : PRESENTATION_DETAIL_PRESENCE_BY_MODEL_DETAIL[detail416],
		"MODEL_PAUSE_DETAIL_TAG_X_CLOSED_PRESENCE_MAP:C6T_W416_DETAIL",
		presence(pauseReasonPresentation(sel416)),
		"PANEL_FORMATTER",
	)
	// ── C7-09/10 — the MATCHED publication preserves the EXACT model cause
	push(
		"C7-09-matched-publication-cause-exact",
		"C7-matched-cause",
		matchedCause === undefined ? undefined : (CAUSE_CODE_BY_MODEL_CAUSE[matchedCause] ?? undefined),
		"MODEL_PAUSE_DIAGNOSIS_TAG_X_CLOSED_CAUSE_MAP:C6T_P5_MATCH",
		String(diagnosisOf(dOperator)?.cause),
		"COMMITTED_PROJECTION",
	)
	push(
		"C7-10-matched-publication-kind-exact",
		"C7-matched-cause",
		matchedCause === undefined ? undefined : "caused",
		"MODEL_PAUSE_DIAGNOSIS_CONSTRUCTOR_TOTAL_MAP:C6T_P5_MATCH",
		String(diagnosisOf(dOperator)?.kind),
		"COMMITTED_PROJECTION",
	)
	// ── C7-11 — the ALIEN selection renders the EXACT typed integrity fault
	const alien = selectSelectedPauseReason(dOperator.state as never, { seq: dOperator.seq + 1 })
	push(
		"C7-11-alien-selection-fault-exact",
		"C7-alien-fault",
		alienFault === undefined ? undefined : FAULT_CODE_BY_MODEL_FAULT[alienFault],
		"MODEL_INTEGRITY_FAULT_TAG_X_CLOSED_FAULT_MAP:C6T_P5_MISMATCH",
		String((alien?.diagnosis as { fault?: string } | undefined)?.fault),
		"SELECTED_PROJECTION",
	)
	// ── C7-12 — ADDITIONAL relation: the two committed details are DISTINCT.
	//    It is added ALONGSIDE the two exact fields, never as their replacement.
	push(
		"C7-12-w415-w416-committed-detail-distinct-additional",
		"C7-additional-relation",
		detail415 === undefined || detail416 === undefined
			? undefined
			: detail415 === detail416
				? "same"
				: "distinct",
		"MODEL_PAUSE_DETAIL_TAGS_DISTINCT:C6T_W415_DETAIL,C6T_W416_DETAIL",
		detailCodeOf(d415) === detailCodeOf(d416) ? "same" : "distinct",
		"COMMITTED_PROJECTION",
	)
	return rows
}
