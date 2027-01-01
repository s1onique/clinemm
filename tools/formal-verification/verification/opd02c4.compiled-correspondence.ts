/**
 * ACT-CLINEMM-OPD-02-C4-TYPED-STOP-REASON-EXECUTABLE-CORRESPONDENCE-AND-NATIVE-CURRENT-CLOSURE-01
 * — W2a-2 VERSIONED STRICT COMPARATOR successor of
 * `opd02c2.compiled-correspondence.ts` (whose bytes stay frozen and are
 * IMPORTED, never edited).
 *
 * WHAT THIS ADDS OVER THE INCUMBENT
 * ---------------------------------
 * The incumbent C2 comparison is REUSED verbatim for the frozen 56-row roster
 * (fresh compiled oracle, raw-stdout row authority, diagnosis + detail +
 * inputKey comparison). On top of that the C4 successor removes the
 * qualification comparator's FALSE-GREEN fallback:
 *
 *   - the incumbent `observeDetail` may answer a LOST required read-back with
 *     `CLASSIFIER_PROJECTION:READBACK_ELIDED:…`. C4 runs the STRICT
 *     observation (`observeDetailStrict`) for EVERY detail-REQUIRED roster row
 *     and requires `status === "OBSERVED"` with `source === "BOUNDED_READBACK"`.
 *     A REFUSED row FAILS the run (RED) — it is never replaced by a
 *     classifier substitution.
 *   - C4 additionally asserts that NO detail-REQUIRED row is served by ANY
 *     `CLASSIFIER_PROJECTION:` source in the incumbent observation, so a
 *     regression of the fallback is a hard failure rather than a silent pass.
 *
 * BINDING WITHOUT EDITING THE PREDECESSOR
 * ---------------------------------------
 * The frozen roster is RE-TRANSCRIBED here from the predecessor and the exact
 * predecessor roster digest
 * (`FROZEN_ROSTER_SHA256 = 908d73654975404fdaed892c81724e5b719810d5b46320f37d6c0da35084b7af`)
 * is ASSERTED over the re-transcription. A transcription error therefore
 * refuses the run instead of silently testing a different roster.
 *
 * NOT CLAIMED HERE (owed): the NEW required wrapper/selection/commit/privacy
 * rows and the W2a-2 control roster. This comparator is the strict 56-row
 * baseline successor; its denominator is the frozen 56.
 */
import {
	FROZEN_MODEL_SHA256,
	FROZEN_ROSTER_SHA256,
	FROZEN_HARNESS_SHA256,
	admitC2,
	compareRowsC2,
	invokeTrustedInvocation,
	parseOracleRowsC2,
	postCompareReverify,
} from "./opd02c2.compiled-correspondence.ts"
import { createHash } from "node:crypto"
import {
	observeDetailStrict,
	strictDetailQualifies,
} from "./opd02c4.strict-correspondence.ts"
import { observeDetail as observeDetailC2 } from "./opd02c2.compiled-correspondence.ts"
import type { PauseEvidenceInput } from "../../../apps/vscode/src/sdk/pause-authority-elm.ts"
import { RUNTIME_INTERRUPTION_WRITER } from "../../../apps/vscode/src/shared/pause-reason.ts"
import { MessageIdMinter } from "../../../apps/vscode/src/sdk/message-id-minter.ts"
import {
	buildPauseAuthorityFacts,
	resolvePauseCauseForWriter,
} from "../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import { TurnStateTracker } from "../../../apps/vscode/src/sdk/turn-state-tracker.ts"
import { selectSelectedPauseReason } from "../../../apps/vscode/webview-ui/src/components/chat/pause-reason-selection.ts"
import {
	pauseReasonPresentation,
	PAUSE_INTEGRITY_FAULT_LABELS,
	PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL,
} from "../../../apps/vscode/src/shared/pause-reason.ts"
// NOTE: `taskHeaderPresentationStateLabel` is deliberately NOT imported here.
// It runtime-imports `@shared/pause-reason`, an alias this bun entry point
// cannot resolve (the webview module's alias lives in the vitest route). The
// REAL header formatter is qualified by the W2a-1 vitest witness under the
// alias route; the C4 rows below express the SAME composition through the
// already-imported REAL `pauseReasonPresentation` and they are labelled as
// PANEL_FORMATTER, never as a header observation.
import { ModelBehaviorTraceRecorder } from "../../../sdk/packages/shared/dist/index.js"
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "../../../sdk/packages/core/dist/index.js"

const sha256 = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")

const HM: PauseEvidenceInput = { state: "identity_missing" }
const EV_NONE: PauseEvidenceInput = { state: "none" }
const EV_AMB: PauseEvidenceInput = { state: "ambiguous" }
const unique = (ev: {
	terminalStatus?: string
	terminalOutcome?: string
	abortOrigin?: string
	stopAuthority?: string
	stopReason?: string
}): PauseEvidenceInput => ({ state: "unique", ...ev })

const RT = RUNTIME_INTERRUPTION_WRITER
const BCB = "session-event-bcb-hold-resumable"
const UNIQ_APPLIED = (origin: string, authority: string, reason: string): PauseEvidenceInput =>
	unique({
		terminalStatus: "aborted",
		terminalOutcome: "applied",
		abortOrigin: origin,
		stopAuthority: authority,
		stopReason: reason,
	})

interface RosterRow {
	readonly id: string
	readonly family: string
	readonly writerId: string
	readonly holdReason?: string
	readonly evidence: PauseEvidenceInput
}

// ─────────────────────────────────────────────────────────────────────────────
// THE FROZEN ROSTER — re-transcribed from the frozen predecessor. The digest
// assertion below binds it to `FROZEN_ROSTER_SHA256`, so a transcription error
// refuses the run.
// ─────────────────────────────────────────────────────────────────────────────
const ROSTER_A: RosterRow[] = [
	{ id: "W4-01-controller-cancel", family: "F1-operator-cancel", writerId: "controller-cancel-task", evidence: HM },
	{ id: "W4-02-cancel-no-active-session", family: "F1-operator-cancel", writerId: "task-control-cancel-no-active-session", evidence: HM },
	{ id: "W4-03-mode-switch", family: "F2-mode-switch-legacy", writerId: "mode-coordinator-mode-switch-resumable", evidence: HM },
	{ id: "W4-04-legacy-restore", family: "F2-mode-switch-legacy", writerId: "task-control-resumable-ask", evidence: HM },
	{ id: "W4-05-containment-hold", family: "F3a-containment-hold", writerId: "session-event-turn-complete-containment-failed-resumable", evidence: HM },
	{ id: "W4-06-hold-suppress", family: "F3b-bcb-hold", writerId: BCB, holdReason: "suppress_originating_completion", evidence: HM },
	{ id: "W4-07-hold-unresolved", family: "F3b-bcb-hold", writerId: BCB, holdReason: "unresolved_containment_failure", evidence: HM },
	{ id: "W4-08-hold-owner-running", family: "F3b-bcb-hold", writerId: BCB, holdReason: "owner_still_running", evidence: HM },
	{ id: "W4-09-hold-held-obligation", family: "F3b-bcb-hold", writerId: BCB, holdReason: "held_obligation", evidence: HM },
	{ id: "W4-10-hold-outstanding", family: "F3b-bcb-hold", writerId: BCB, holdReason: "outstanding_autonomous_work", evidence: HM },
	{ id: "W4-11-hold-none", family: "F3b-bcb-hold", writerId: BCB, holdReason: "none", evidence: HM },
	{ id: "W4-12-hold-absent", family: "F3b-bcb-hold", writerId: BCB, evidence: HM },
	{ id: "W4-13-hold-unrecognized", family: "F3b-bcb-hold", writerId: BCB, holdReason: "some_other_token", evidence: HM },
	{ id: "W4-14-rt-explicit-abort", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "explicit_abort_request" }) },
	{ id: "W4-15-rt-stagnation-recovery", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "terminal_authority", "execution_stagnation_recovery_exhausted") },
	{ id: "W4-16-rt-reconnaissance", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "terminal_authority", "execution_stagnation_reconnaissance_continuation_exhausted") },
	{ id: "W4-17-rt-undelivered", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "terminal_authority", "execution_stagnation_recovery_undelivered") },
	{ id: "W4-18-rt-operator-cancellation", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "terminal_authority", "operator_cancellation") },
	{ id: "W4-19-rt-bounded-recovery", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "bounded_recovery_latch", "bounded_recovery_exhausted") },
	{ id: "W4-20-rt-observation-capacity", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "observation_capacity", "observation_capacity_exhausted") },
	{ id: "W4-21-rt-completion-gate-typed", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "completion_gate", "completion_hold_dead_end") },
	{ id: "W4-22-rt-completion-gate-prefixed", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "completion_gate", "twl_completion_hold_dead_end:item-1: prerequisite") },
]
const ROSTER_B: RosterRow[] = [
	{ id: "W4-23-rt-twl-workplane", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "runtime_hook", "twl_work_plane_admission_denied") },
	{ id: "W4-24-rt-twl-workplane-detail", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "runtime_hook", "twl_work_plane_admission_denied:work_plane_admission_denied") },
	{ id: "W4-25-rt-twl-controlplane", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "runtime_hook", "twl_control_plane_bound_exhausted") },
	{ id: "W4-26-rt-twl-controlplane-noitem", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "runtime_hook", "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum") },
	{ id: "W4-27-rt-twl-controlplane-nosuccessor", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "runtime_hook", "twl_control_plane_bound_exhausted:no_admissible_successor") },
	{ id: "W4-28-rt-twl-completion-detail", family: "F4-applied-runtime", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "runtime_hook", "twl_completion_hold_dead_end:item-1: prerequisite") },
	{ id: "W4-29-rt-identity-missing", family: "F5-adverse-evidence", writerId: RT, evidence: HM },
	{ id: "W4-30-rt-no-evidence", family: "F5-adverse-evidence", writerId: RT, evidence: EV_NONE },
	{ id: "W4-31-rt-ambiguous", family: "F5-adverse-evidence", writerId: RT, evidence: EV_AMB },
	{ id: "W4-32-rt-not-applied-outcome", family: "F5-adverse-evidence", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "not_applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_work_plane_admission_denied" }) },
	{ id: "W4-33-rt-not-aborted-terminal", family: "F5-adverse-evidence", writerId: RT, evidence: unique({ terminalStatus: "failed", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_work_plane_admission_denied" }) },
	{ id: "W4-34-rt-request-only", family: "F5-adverse-evidence", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "not_applied", abortOrigin: "explicit_abort_request" }) },
	{ id: "W4-35-rt-wrong-authority", family: "F6-unadmitted-tuple", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "bounded_recovery_latch", "execution_stagnation_recovery_exhausted") },
	{ id: "W4-36-rt-wrong-authority-2", family: "F6-unadmitted-tuple", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "observation_capacity", "execution_stagnation_recovery_exhausted") },
	{ id: "W4-37-rt-unsupported-token", family: "F6-unadmitted-tuple", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "terminal_authority", "some_unsupported_token") },
	{ id: "W4-38-rt-absent-reason", family: "F6-unadmitted-tuple", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority" }) },
	{ id: "W4-39-rt-wrong-origin", family: "F6-unadmitted-tuple", writerId: RT, evidence: UNIQ_APPLIED("some_other_origin", "terminal_authority", "execution_stagnation_recovery_exhausted") },
	{ id: "W4-40-rt-gate-wrong-reason", family: "F6-unadmitted-tuple", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "completion_gate", "twl_work_plane_admission_denied") },
	{ id: "W4-41-rt-hook-wrong-reason", family: "F6-unadmitted-tuple", writerId: RT, evidence: UNIQ_APPLIED("runtime_controlled_stop", "runtime_hook", "observation_capacity_exhausted") },
	{ id: "W4-42-unknown-writer", family: "F6c-unknown-writer", writerId: "some-unknown-writer-token", evidence: HM },
]

const ROSTER: RosterRow[] = [...ROSTER_A, ...ROSTER_B]

interface AdditiveRow {
	readonly id: string
	readonly family: string
}

const ADDITIVE_ROSTER: readonly AdditiveRow[] = [
	{ id: "A1-01-acq-exact-occurrence-binds", family: "A1-occurrence-acquisition" },
	{ id: "A1-02-acq-stale-occurrence-never-binds", family: "A1-occurrence-acquisition" },
	{ id: "A1-03-acq-foreign-session-never-binds", family: "A1-occurrence-acquisition" },
	{ id: "A1-04-acq-duplicate-retained-ambiguous", family: "A1-occurrence-acquisition" },
	{ id: "A1-05-acq-expected-not-latest-identity", family: "A1-occurrence-acquisition" },
	{ id: "A1-06-acq-no-expected-occurrence", family: "A1-occurrence-acquisition" },
	{ id: "A1-07-acq-request-only-no-application", family: "A1-occurrence-acquisition" },
	{ id: "A2-01-sel-matching-seq", family: "A2-consumer-selection" },
	{ id: "A2-02-sel-mismatched-seq", family: "A2-consumer-selection" },
	{ id: "A3-01-dec-unknown-shape", family: "A3-decode-fail-closed" },
	{ id: "A3-02-dec-empty-cause-token", family: "A3-decode-fail-closed" },
	{ id: "A3-03-dec-restored-token", family: "A3-decode-fail-closed" },
	{ id: "A4-01-published-resumable-carries", family: "A4-non-pause-clearing" },
	{ id: "A4-02-published-terminal-clears", family: "A4-non-pause-clearing" },
]

function rosterDigest(): string {
	return sha256(JSON.stringify({ frozen: ROSTER, additive: ADDITIVE_ROSTER }))
}

// ─────────────────────────────────────────────────────────────────────────────
// THE C4 STRICT DETAIL GATE — the no-fallback qualification decision.
// ─────────────────────────────────────────────────────────────────────────────
/**
 * Is this roster row's detail REQUIRED to come from the APPLIED read-back?
 *
 * The condition is the incumbent's APPLIED predicate EXACTLY (a unique
 * runtime-writer evidence that is an ABORTED, APPLIED, `runtime_controlled_stop`
 * terminal carrying BOTH a stop authority and a stop reason). Only then does a
 * bounded read-back EXIST to be required. A unique runtime-writer evidence that
 * is NOT an applied runtime-controlled terminal has NO read-back at all: its
 * closed model detail comes from the compiled-Elm classifier and is EXPLICITLY
 * typed as a model-only diagnostic, NOT counted as a production observation.
 */
function isDetailRequired(row: RosterRow): boolean {
	if (row.writerId !== RT || row.evidence.state !== "unique") return false
	const ev = row.evidence as {
		terminalStatus?: string
		terminalOutcome?: string
		abortOrigin?: string
		stopAuthority?: string
		stopReason?: string
	}
	return (
		ev.terminalStatus === "aborted" &&
		ev.terminalOutcome === "applied" &&
		ev.abortOrigin === "runtime_controlled_stop" &&
		typeof ev.stopAuthority === "string" &&
		typeof ev.stopReason === "string"
	)
}

interface StrictGateResult {
	readonly required: number
	readonly observed: number
	readonly refused: number
	readonly substituted: number
	readonly failures: readonly string[]
	readonly refusals: readonly string[]
	readonly substitutions: readonly string[]
}

/**
 * Run the STRICT side of the detail column for EVERY detail-REQUIRED row.
 *
 *  - `observeDetailStrict` must be OBSERVED from BOUNDED_READBACK. A REFUSED
 *    row is a HARD FAILURE (RED) — never a classifier substitution.
 *  - the incumbent `observeDetail` is ALSO consulted: if it answers with ANY
 *    `CLASSIFIER_PROJECTION:` source for a REQUIRED row, the fallback has
 *    regressed and the run FAILS.
 */
function strictDetailGate(): StrictGateResult {
	let required = 0
	let observed = 0
	let refused = 0
	let substituted = 0
	const failures: string[] = []
	const refusals: string[] = []
	const substitutions: string[] = []

	for (const row of ROSTER) {
		if (!isDetailRequired(row)) continue
		required += 1
		const strict = observeDetailStrict(row)
		const verdict = strictDetailQualifies(strict)
		if (strict.status !== "OBSERVED") {
			refused += 1
			refusals.push(`${row.id}:${strict.refusal ?? "UNNAMED"}`)
			failures.push(`STRICT_DETAIL_REFUSED:${row.id}:${strict.refusal ?? "UNNAMED"}`)
		} else if (!verdict.ok) {
			refused += 1
			refusals.push(`${row.id}:${verdict.reason}`)
			failures.push(`STRICT_DETAIL_NOT_QUALIFYING:${row.id}:${verdict.reason}`)
		} else {
			observed += 1
		}
		// Anti-substitution invariant over the INCUMBENT observation.
		const incumbent = observeDetailC2(row as never)
		if (incumbent.source.startsWith("CLASSIFIER_PROJECTION:")) {
			substituted += 1
			substitutions.push(`${row.id}:${incumbent.source}`)
			failures.push(`INCUMBENT_SUBSTITUTED_CLASSIFIER_FOR_REQUIRED_DETAIL:${row.id}:${incumbent.source}`)
		}
	}
	return { required, observed, refused, substituted, failures, refusals, substitutions }
}

function line(...parts: unknown[]): void {
	console.log(parts.map((p) => String(p)).join(" "))
}

// ─────────────────────────────────────────────────────────────────────────────
// THE C4 NEW REQUIRED ROWS — transport / retention / publication identity /
// presentation distinctions. EXPECTED values come from the TRANSPORT CONTRACT
// (the frozen admitted member set, the frozen typed fault vocabulary, the
// frozen presentation labels) — NEVER from an observed value.
// ─────────────────────────────────────────────────────────────────────────────
const C4_SESSION = "1798999000201_opd02c4_c4"
const ADMITTED_SHORT = "twl_control_plane_bound_exhausted"
const ADMITTED_LONG = "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum"
const ADMITTED_NO_SUCCESSOR = "twl_control_plane_bound_exhausted:no_admissible_successor"
/** A 74-char NON-member: the repaired sanitizer still elides it. */
const OVERLONG_NON_MEMBER = `${ADMITTED_LONG}:extra`
const ELIDED_RE = /^\[STRING:\d+\]$/
const MISMATCH_LABEL = PAUSE_INTEGRITY_FAULT_LABELS.publication_identity_mismatch
const GENERIC_LABEL = "Paused — reason unavailable"

let c4Counter = 0

interface C4Row {
	readonly id: string
	readonly family: string
	readonly expected: string
	readonly observed: string
	readonly source: string
}

function c4Retain(authority: string, reason: string, runId: string): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const emit = (
		event: "model_request_start" | "run_abort_requested" | "run_terminated",
		payload: Record<string, unknown>,
	): void => {
		const stored = recorder.record(
			event,
			{ sessionId: C4_SESSION, runId, modelRequestId: `req_opd02c4_c4_${c4Counter}` },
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

interface C4Drive {
	readonly runId: string
	readonly readBack: unknown
	readonly state: ReturnType<TurnStateTracker["get"]>
}

function c4Drive(authority: string, reason: string): C4Drive {
	c4Counter += 1
	const runId = `occ_opd02c4_c4_${c4Counter}`
	_resetSdkAbortCauseRetention()
	c4Retain(authority, reason, runId)
	const facts = buildPauseAuthorityFacts(RT, C4_SESSION, runId, undefined)
	const tracker = new TurnStateTracker(new MessageIdMinter(), (w, occ) =>
		resolvePauseCauseForWriter(w, C4_SESSION, occ),
	)
	tracker.setWithWriter("resumable", undefined, {
		writerId: RT as never,
		taskId: "conv_opd02c4_c4",
		epoch: 7,
		interruptionOccurrence: runId,
	})
	return {
		runId,
		readBack: (facts.evidence as { stopReason?: string }).stopReason,
		state: tracker.get(),
	}
}

interface C4Gate {
	readonly rows: readonly C4Row[]
	readonly required: number
	readonly passed: number
	readonly failures: readonly string[]
}

function c4AdditiveGate(): C4Gate {
	const rows: C4Row[] = []
	const push = (id: string, family: string, expected: string, observed: string, source: string): void => {
		rows.push({ id, family, expected, observed, source })
	}
	const fault = (d: unknown): string | undefined => (d as { fault?: string } | undefined)?.fault

	// ── transport / retention: the exact 68-char admitted token is READ BACK
	// (not elided) and its committed detail is the exact token.
	const w426 = c4Drive("runtime_hook", ADMITTED_LONG)
	push("C4-01-retained-readback-exact-w426", "C4-transport-retention", ADMITTED_LONG, String(w426.readBack), "BOUNDED_READBACK")
	push("C4-02-readback-not-elided-w426", "C4-transport-retention", "false", String(ELIDED_RE.test(String(w426.readBack))), "BOUNDED_READBACK")
	push("C4-03-committed-detail-exact-w426", "C4-transport-retention", ADMITTED_LONG, String(w426.state.pauseReason?.detail?.stopReasonCode), "COMMITTED_PROJECTION")
	push("C4-04-committed-occurrence-exact-w426", "C4-transport-retention", w426.runId, String(w426.state.pauseReason?.sourceOccurrence), "COMMITTED_PROJECTION")

	// ── the three control-plane variants keep DISTINCT exact details.
	const w425 = c4Drive("runtime_hook", ADMITTED_SHORT)
	const w427 = c4Drive("runtime_hook", ADMITTED_NO_SUCCESSOR)
	push("C4-05-detail-w425-exact", "C4-transport-retention", ADMITTED_SHORT, String(w425.state.pauseReason?.detail?.stopReasonCode), "COMMITTED_PROJECTION")
	push("C4-06-detail-w427-exact", "C4-transport-retention", ADMITTED_NO_SUCCESSOR, String(w427.state.pauseReason?.detail?.stopReasonCode), "COMMITTED_PROJECTION")
	const three = new Set([
		String(w425.state.pauseReason?.detail?.stopReasonCode),
		String(w426.state.pauseReason?.detail?.stopReasonCode),
		String(w427.state.pauseReason?.detail?.stopReasonCode),
	])
	push("C4-07-three-distinct-controlplane-details", "C4-transport-retention", "3", String(three.size), "COMMITTED_PROJECTION")

	// ── NON-LEGACY selected publication identity.
	const sel = selectSelectedPauseReason(w426.state, { seq: w426.state.seq })
	push("C4-08-selected-is-committed", "C4-publication-identity", "true", String(sel === w426.state.pauseReason), "SELECTED_PROJECTION")
	push("C4-09-selected-seq-is-commit", "C4-publication-identity", String(w426.state.seq), String(sel?.seq), "SELECTED_PROJECTION")
	push("C4-10-selected-detail-exact", "C4-publication-identity", ADMITTED_LONG, String(sel?.detail?.stopReasonCode), "SELECTED_PROJECTION")
	push("C4-11-selected-occurrence-exact", "C4-publication-identity", w426.runId, String(sel?.sourceOccurrence), "SELECTED_PROJECTION")
	const mism = selectSelectedPauseReason(w426.state, { seq: w426.state.seq + 1 })
	push("C4-12-mismatch-fault-typed", "C4-publication-identity", "publication_identity_mismatch", String(fault(mism?.diagnosis)), "SELECTED_PROJECTION")
	push("C4-13-mismatch-no-borrowed-detail", "C4-publication-identity", "undefined", String(mism?.detail?.stopReasonCode), "SELECTED_PROJECTION")
	push("C4-14-mismatch-no-borrowed-occurrence", "C4-publication-identity", "undefined", String(mism?.sourceOccurrence), "SELECTED_PROJECTION")
	push("C4-15-mismatch-seq-is-selected", "C4-publication-identity", String(w426.state.seq + 1), String(mism?.seq), "SELECTED_PROJECTION")
	push("C4-16-mismatch-label", "C4-publication-identity", MISMATCH_LABEL, pauseReasonPresentation(mism).label, "PANEL_FORMATTER")
	push("C4-17-matched-label-not-generic", "C4-publication-identity", "false", String(pauseReasonPresentation(sel).label === GENERIC_LABEL), "PANEL_FORMATTER")
	c4AdditiveGate2(rows, push, fault)
	const failures = rows
		.filter((r) => r.expected !== r.observed)
		.map((r) => `C4_ROW:${r.id}:expected=${r.expected}:observed=${r.observed}`)
	return { rows, required: rows.length, passed: rows.filter((r) => r.expected === r.observed).length, failures }
}

type C4Push = (id: string, family: string, expected: string, observed: string, source: string) => void

/** Presentation distinctions and the UNCHANGED privacy behaviour. */
function c4AdditiveGate2(rows: C4Row[], push: C4Push, _fault: (d: unknown) => string | undefined): void {
	// ── presentation distinction W4-15 vs W4-16 on the real formatter.
	const w415 = c4Drive("terminal_authority", "execution_stagnation_recovery_exhausted")
	const w416 = c4Drive("terminal_authority", "execution_stagnation_reconnaissance_continuation_exhausted")
	const p15 = pauseReasonPresentation(selectSelectedPauseReason(w415.state, { seq: w415.state.seq }))
	const p16 = pauseReasonPresentation(selectSelectedPauseReason(w416.state, { seq: w416.state.seq }))
	push("C4-18-w416-reconnaissance-label", "C4-presentation", PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL, p16.label, "PANEL_FORMATTER")
	push("C4-19-w415-label-distinct", "C4-presentation", "distinct", p15.label === p16.label ? "same" : "distinct", "PANEL_FORMATTER")
	push("C4-20-w415-detail-distinct", "C4-presentation", "distinct", p15.detail === p16.detail ? "same" : "distinct", "PANEL_FORMATTER")

	// ── privacy unchanged: an over-long NON-member elides, no detail minted.
	const elided = c4Drive("runtime_hook", OVERLONG_NON_MEMBER)
	push("C4-21-overlong-nonmember-elided", "C4-privacy", `[STRING:${OVERLONG_NON_MEMBER.length}]`, String(elided.readBack), "BOUNDED_READBACK")
	push("C4-22-elided-no-detail", "C4-privacy", "undefined", String(elided.state.pauseReason?.detail?.stopReasonCode), "COMMITTED_PROJECTION")

	// ── the 64/65 ceiling and forbidden-key redaction stay UNCHANGED.
	const rec = new ModelBehaviorTraceRecorder()
	rec.setEnabled(true)
	const boundary = rec.record(
		"run_terminated",
		{ sessionId: C4_SESSION, runId: "run_c4_boundary", modelRequestId: "req_c4_boundary" },
		{ exactly64: "B".repeat(64), exactly65: "C".repeat(65), token: "sk-syntheticvalue0000000000" },
	)
	const bp = (boundary?.payload ?? {}) as Record<string, unknown>
	push("C4-23-boundary-64-survives", "C4-privacy", "B".repeat(64), String(bp.exactly64), "SANITIZER")
	push("C4-24-boundary-65-elides", "C4-privacy", "[STRING:65]", String(bp.exactly65), "SANITIZER")
	push("C4-25-forbidden-key-redacted", "C4-privacy", "[REDACTED_BY_TRACE_SCHEMA]", String(bp.token), "SANITIZER")
	void rows
}

function main(): void {
	const failures: string[] = []

	// 1. The re-transcribed roster must be IDENTICAL to the frozen one.
	const digest = rosterDigest()
	line(`roster_digest=${digest}`)
	line(`frozen_roster_digest=${FROZEN_ROSTER_SHA256}`)
	if (digest !== FROZEN_ROSTER_SHA256) {
		failures.push(`ROSTER_DIGEST_MISMATCH:${digest}!=${FROZEN_ROSTER_SHA256}`)
	}

	// 2. A FRESH process-owned invocation builds and runs the compiled oracle.
	const inv = invokeTrustedInvocation()
	line(`subject_head=${inv.receipt.subjectHead} subject_tree=${inv.receipt.subjectTree}`)
	line(`artifact_sha256=${inv.receipt.artifactSha256} size=${inv.receipt.artifactSize}`)
	line(`model_sha256=${inv.receipt.modelSha256} harness_sha256=${inv.receipt.harnessSha256}`)
	line(`input_closure_sha256=${inv.receipt.inputClosureSha256}`)
	line(`roster_count=${inv.receipt.rosterCount}`)

	// 3. FAIL-CLOSED admission, then the INCUMBENT comparison (reused).
	const admissionFailures = admitC2(inv)
	line(`admission_failures=${admissionFailures.length}`)
	for (const f of admissionFailures) failures.push(`ADMISSION:${f}`)

	const parsed = parseOracleRowsC2(inv.rawStdout)
	if (!parsed.ok) {
		failures.push(`ORACLE_PARSE:${parsed.reason}`)
		line(`oracle_parse=FAILED:${parsed.reason}`)
	} else {
		line(`oracle_rows=${parsed.rows.length}`)
	}

	if (parsed.ok) {
		const comparison = compareRowsC2(parsed.rows)
		line(`dispatch=${comparison.dispatch}`)
		for (const r of comparison.refusalReasons ?? []) failures.push(`COMPARE_REFUSAL:${r}`)
		for (const [name, counts] of Object.entries(comparison.families)) {
			const c = counts as Record<string, number>
			line(
				`family=${name} required=${c.required} executed=${c.executed} compared=${c.compared} passed=${c.passed} diag=${c.diagnosisFieldsPassed}/${c.diagnosisFieldsCompared} detail=${c.detailFieldsPassed}/${c.detailFieldsCompared} inputKey=${c.inputKeyFieldsPassed}/${c.inputKeyFieldsCompared}`,
			)
		}
		const t = comparison.total as unknown as Record<string, number>
		line(`TOTAL rows required=${t.required} executed=${t.executed} compared=${t.compared} passed=${t.passed}`)
		line(
			`TOTAL diag=${t.diagnosisFieldsPassed}/${t.diagnosisFieldsCompared} detail=${t.detailFieldsPassed}/${t.detailFieldsCompared} inputKey=${t.inputKeyFieldsPassed}/${t.inputKeyFieldsCompared} mismatches=${comparison.mismatches.length}`,
		)
		for (const m of comparison.mismatches) failures.push(`MISMATCH:${m.id}:${m.field}`)
	}

	// 4. THE C4 ADDITION — the strict no-fallback detail gate.
	const gate = strictDetailGate()
	line("# stage=C4-strict-detail-gate")
	line(`strict_required=${gate.required} observed=${gate.observed} refused=${gate.refused} substituted=${gate.substituted}`)
	for (const r of gate.refusals) line(`strict_refusal=${r}`)
	for (const s of gate.substitutions) line(`incumbent_substitution=${s}`)
	for (const f of gate.failures) failures.push(f)

	// 5. Post-compare re-verification of the invocation identity.
	const post = postCompareReverify(inv)
	line(`post_compare_failures=${post.length}`)
	for (const p of post) failures.push(`POST:${p}`)

	// 6. THE C4 NEW REQUIRED ROWS — transport / retention / publication
	// identity / presentation / privacy, with per-row source and evidence class.
	const c4 = c4AdditiveGate()
	line("# stage=C4-additive-required-rows")
	const c4Families = new Map<string, { required: number; passed: number }>()
	for (const row of c4.rows) {
		const f = c4Families.get(row.family) ?? { required: 0, passed: 0 }
		f.required += 1
		if (row.expected === row.observed) f.passed += 1
		c4Families.set(row.family, f)
		line(`c4_row=${row.id} family=${row.family} source=${row.source} expected_sha=${sha256(row.expected).slice(0, 12)} observed_sha=${sha256(row.observed).slice(0, 12)} pass=${row.expected === row.observed}`)
	}
	for (const [name, c] of c4Families) {
		line(`c4_family=${name} required=${c.required} compared=${c.required} passed=${c.passed}`)
	}
	line(`C4_TOTAL rows required=${c4.required} compared=${c4.required} passed=${c4.passed} failed=${c4.required - c4.passed}`)
	for (const f of c4.failures) failures.push(f)

	line(`FAILURES=${failures.length}`)
	for (const f of failures) console.error(`FAILURE ${f}`)
	const allPass = failures.length === 0
	line(`ALL_PASS=${allPass}`)
	if (!allPass) process.exit(1)
}

if (import.meta.main) main()
