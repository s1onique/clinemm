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

	line(`FAILURES=${failures.length}`)
	for (const f of failures) console.error(`FAILURE ${f}`)
	const allPass = failures.length === 0
	line(`ALL_PASS=${allPass}`)
	if (!allPass) process.exit(1)
}

if (import.meta.main) main()
