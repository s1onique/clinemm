/**
 * ACT-CLINEMM-OPD-02-C6 — FROZEN ROSTER RE-TRANSCRIPTION (W1, 19 strict
 * readback obligations).
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * The frozen C2 and C4 comparators both keep their roster module-PRIVATE
 * (`ROSTER`/`ROSTER_A`/`ROSTER_B`/`ADDITIVE_ROSTER` are not exported). The 19
 * C4 STRICT READBACK obligations are asserted by
 * `opd02c4.strict-correspondence.ts::observeDetailStrict`, which needs the
 * roster rows. The frozen C4 comparator itself solves exactly this problem the
 * same way: "BINDING WITHOUT EDITING THE PREDECESSOR — the frozen roster is
 * RE-TRANSCRIBED here from the predecessor and the exact predecessor roster
 * digest is ASSERTED over the re-transcription. A transcription error
 * therefore refuses the run instead of silently testing a different roster."
 *
 * This file is that sanctioned re-transcription for C6. It edits NOTHING
 * frozen. The digest assertion below binds it to the frozen anchor, so any
 * transcription error REFUSES the run.
 *
 * NOTHING here is an expected value: this is the frozen INPUT roster only.
 */
import { createHash } from "node:crypto"
import type { PauseEvidenceInput } from "../../../apps/vscode/src/sdk/pause-authority-elm.ts"
import { RUNTIME_INTERRUPTION_WRITER } from "../../../apps/vscode/src/shared/pause-reason.ts"

export interface RosterRowC6 {
	readonly id: string
	readonly family: string
	readonly writerId: string
	readonly holdReason?: string
	readonly evidence: PauseEvidenceInput
}

export interface AdditiveRowC6 {
	readonly id: string
	readonly family: string
}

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

/** The FROZEN 42-row policy roster, part A. */
export const ROSTER_A_C6: RosterRowC6[] = [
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

/** The FROZEN 42-row policy roster, part B. */
export const ROSTER_B_C6: RosterRowC6[] = [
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

export const ROSTER_C6: RosterRowC6[] = [...ROSTER_A_C6, ...ROSTER_B_C6]

export const ADDITIVE_ROSTER_C6: readonly AdditiveRowC6[] = [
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

/**
 * The FROZEN roster ANCHOR (from the frozen C2 module). A transcription error
 * in this file therefore REFUSES the run instead of silently testing a
 * different roster.
 */
export const FROZEN_ROSTER_SHA256_C6 =
	"908d73654975404fdaed892c81724e5b719810d5b46320f37d6c0da35084b7af"

/** The digest over the re-transcribed roster, computed EXACTLY as the frozen
 * predecessor computes it. */
export function rosterDigestC6(): string {
	return createHash("sha256")
		.update(JSON.stringify({ frozen: ROSTER_C6, additive: ADDITIVE_ROSTER_C6 }))
		.digest("hex")
}
