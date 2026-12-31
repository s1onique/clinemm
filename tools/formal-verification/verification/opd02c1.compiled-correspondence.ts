/**
 * ACT-CLINEMM-OPD-02-C1 (W1b) — STRICT ORDERED BIDIRECTIONAL COMPARATOR.
 *
 * QUALIFICATION-ONLY (versioned successor of `opd02.formal-verify.ts`; the
 * frozen predecessor stays byte-exact and keeps its own receipt).
 *
 * WHAT IT COMPARES
 * ----------------
 *  EXPECTED : the rows emitted by the COMPILED VERIFIED DAFNY MODEL
 *             (`opd02c1.compiled-oracle.harness.dfy` -> `dafny build --target:js`
 *             -> executed under the pinned Node). Every expected value is
 *             computed by the model's own `Decide` — NOT by a handwritten
 *             TypeScript restatement (that was the predecessor's provenance).
 *  OBSERVED : the REAL production seam, captured independently here:
 *             the compiled Elm classifier through the strict bridge
 *             (`classifyPauseAuthority`) and, for the host-owned rows, the
 *             REAL atomic commit (`TurnStateTracker.setWithWriter` +
 *             `resolvePauseCauseForWriter`) and the REAL consumer selection
 *             (`selectSelectedPauseReason`).
 *
 * STRICTNESS
 * ----------
 *  - ordered, bidirectional: a missing, extra, duplicate or reordered row
 *    FAILS the comparison (no set-difference shortcut);
 *  - per-field exact equality on the closed canonical tokens;
 *  - an EMPTY roster is refused;
 *  - unknown fields / malformed enum values / duplicate row ids and duplicate
 *    JSON keys are refused BEFORE any row is consumed;
 *  - the owned INVOCATION RECEIPT (source digests, toolchain identity,
 *    artifact digests, exact argv/cwd/exit) is validated BEFORE any row is
 *    consumed — a refusal consumes ZERO rows (`dispatch: 0`).
 *
 * COUNTS: required/executed/compared/passed ROWS and FIELDS, per family and
 * total, plus the exact mismatch list and the raw sides.
 *
 * Usage:
 *   bun opd02c1.compiled-correspondence.ts [--receipt-dir <dir>]
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import {
	classifyPauseAuthority,
	decodePauseAuthorityOutbound,
	type PauseEvidenceInput,
} from "../../../apps/vscode/src/sdk/pause-authority-elm.ts"
import { MessageIdMinter } from "../../../apps/vscode/src/sdk/message-id-minter.ts"
import {
	buildPauseAuthorityFacts,
	resolvePauseCauseForWriter,
} from "../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import { TurnStateTracker } from "../../../apps/vscode/src/sdk/turn-state-tracker.ts"
import { RUNTIME_INTERRUPTION_WRITER } from "../../../apps/vscode/src/shared/pause-reason.ts"
import { selectSelectedPauseReason } from "../../../apps/vscode/webview-ui/src/components/chat/pause-reason-selection.ts"
// The REAL retained-snapshot seam. These are resolved from the workspace
// package's own built entry (the same module instance the production
// `turn-abort-origin.ts` resolves through `@cline/core`), so the additive
// ACQUISITION rows are observed on the incumbent retention path and not on a
// local stand-in. Their loaded digests are recorded in the receipt.
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	getSdkAbortCauseSnapshots,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "../../../sdk/packages/core/dist/index.js"
import { ModelBehaviorTraceRecorder } from "../../../sdk/packages/shared/dist/index.js"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "..", "..", "..")
const HARNESS = join(HERE, "opd02c1.compiled-oracle.harness.dfy")
const MODEL = join(HERE, "opd02.pause-authority.dfy")
const FLAKE = join(REPO, "tools", "formal-verification")
const NODE_PATH_DIR = join(FLAKE, "node_modules")

// ─────────────────────────────────────────────────────────────────────────────
// THE FROZEN ORDERED ROSTER — the 42 incumbent IDs and their EXACT typed
// inputs, transcribed from the frozen predecessor `opd02.formal-verify.ts`
// (`ROSTER`). The INPUTS are data; NO expected value appears here.
// ─────────────────────────────────────────────────────────────────────────────
interface RosterRow {
	readonly id: string
	readonly family: string
	readonly writerId: string
	readonly holdReason?: string
	readonly evidence: PauseEvidenceInput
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

const ROSTER: RosterRow[] = [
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
	{ id: "W4-15-rt-stagnation-recovery", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority", stopReason: "execution_stagnation_recovery_exhausted" }) },
	{ id: "W4-16-rt-reconnaissance", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority", stopReason: "execution_stagnation_reconnaissance_continuation_exhausted" }) },
	{ id: "W4-17-rt-undelivered", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority", stopReason: "execution_stagnation_recovery_undelivered" }) },
	{ id: "W4-18-rt-operator-cancellation", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority", stopReason: "operator_cancellation" }) },
	{ id: "W4-19-rt-bounded-recovery", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "bounded_recovery_latch", stopReason: "bounded_recovery_exhausted" }) },
	{ id: "W4-20-rt-observation-capacity", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "observation_capacity", stopReason: "observation_capacity_exhausted" }) },
	{ id: "W4-21-rt-completion-gate-typed", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "completion_gate", stopReason: "completion_hold_dead_end" }) },
	{ id: "W4-22-rt-completion-gate-prefixed", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "completion_gate", stopReason: "twl_completion_hold_dead_end:item-1: prerequisite" }) },
	{ id: "W4-23-rt-twl-workplane", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_work_plane_admission_denied" }) },
	{ id: "W4-24-rt-twl-workplane-detail", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_work_plane_admission_denied:work_plane_admission_denied" }) },
	{ id: "W4-25-rt-twl-controlplane", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_control_plane_bound_exhausted" }) },
	{ id: "W4-26-rt-twl-controlplane-noitem", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum" }) },
	{ id: "W4-27-rt-twl-controlplane-nosuccessor", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_control_plane_bound_exhausted:no_admissible_successor" }) },
	{ id: "W4-28-rt-twl-completion-detail", family: "F4-applied-runtime", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_completion_hold_dead_end:item-1: prerequisite" }) },
	{ id: "W4-29-rt-identity-missing", family: "F5-adverse-evidence", writerId: RT, evidence: HM },
	{ id: "W4-30-rt-no-evidence", family: "F5-adverse-evidence", writerId: RT, evidence: EV_NONE },
	{ id: "W4-31-rt-ambiguous", family: "F5-adverse-evidence", writerId: RT, evidence: EV_AMB },
	{ id: "W4-32-rt-not-applied-outcome", family: "F5-adverse-evidence", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "not_applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_work_plane_admission_denied" }) },
	{ id: "W4-33-rt-not-aborted-terminal", family: "F5-adverse-evidence", writerId: RT, evidence: unique({ terminalStatus: "failed", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_work_plane_admission_denied" }) },
	{ id: "W4-34-rt-request-only", family: "F5-adverse-evidence", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "not_applied", abortOrigin: "explicit_abort_request" }) },
	{ id: "W4-35-rt-wrong-authority", family: "F6-unadmitted-tuple", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "bounded_recovery_latch", stopReason: "execution_stagnation_recovery_exhausted" }) },
	{ id: "W4-36-rt-wrong-authority-2", family: "F6-unadmitted-tuple", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "observation_capacity", stopReason: "execution_stagnation_recovery_exhausted" }) },
	{ id: "W4-37-rt-unsupported-token", family: "F6-unadmitted-tuple", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority", stopReason: "some_unsupported_token" }) },
	{ id: "W4-38-rt-absent-reason", family: "F6-unadmitted-tuple", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority" }) },
	{ id: "W4-39-rt-wrong-origin", family: "F6-unadmitted-tuple", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "some_other_origin", stopAuthority: "terminal_authority", stopReason: "execution_stagnation_recovery_exhausted" }) },
	{ id: "W4-40-rt-gate-wrong-reason", family: "F6-unadmitted-tuple", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "completion_gate", stopReason: "twl_work_plane_admission_denied" }) },
	{ id: "W4-41-rt-hook-wrong-reason", family: "F6-unadmitted-tuple", writerId: RT, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "observation_capacity_exhausted" }) },
	{ id: "W4-42-unknown-writer", family: "F6c-unknown-writer", writerId: "some-unknown-writer-token", evidence: HM },
]

// ─────────────────────────────────────────────────────────────────────────────
// CANONICAL FORM — identical on both sides (exact string equality, no
// normalization that could hide a mismatch).
// ─────────────────────────────────────────────────────────────────────────────
type Expected =
	| { readonly kind: "caused"; readonly cause: string; readonly holdReason?: string }
	| { readonly kind: "restored_legacy_interrupted_task" }
	| { readonly kind: "integrity_fault"; readonly fault: string }

const canon = (d: Expected | undefined): string =>
	d === undefined
		? "absent"
		: d.kind === "caused"
			? `caused:${d.cause}${d.holdReason !== undefined ? `|${d.holdReason}` : ""}`
			: d.kind === "restored_legacy_interrupted_task"
				? "restored_legacy_interrupted_task"
				: `integrity_fault:${d.fault}`

// ─────────────────────────────────────────────────────────────────────────────
// OBSERVED SIDE — the REAL production seam, captured independently here.
// ─────────────────────────────────────────────────────────────────────────────

/** The compiled Elm classifier through the strict bridge. */
function observeBridge(row: RosterRow): string {
	const observed = classifyPauseAuthority({
		writerId: row.writerId,
		...(row.holdReason !== undefined ? { holdReason: row.holdReason } : {}),
		evidence: row.evidence,
	})
	if (observed.kind === "restored_legacy_interrupted_task") return canon({ kind: "restored_legacy_interrupted_task" })
	if (observed.kind === "integrity_fault") return canon({ kind: "integrity_fault", fault: observed.fault })
	return canon(
		observed.holdReason !== undefined
			? { kind: "caused", cause: observed.cause, holdReason: observed.holdReason }
			: { kind: "caused", cause: observed.cause },
	)
}

/** The host-owned rows are additionally asserted at the committed snapshot. */
function isHostOwned(row: RosterRow): boolean {
	return row.evidence.state === "identity_missing" && row.writerId !== RUNTIME_INTERRUPTION_WRITER
}

/** The REAL atomic commit + REAL consumer selection observation. */
function observeCommitted(row: RosterRow): string {
	const tracker = new TurnStateTracker(new MessageIdMinter(), (writerId, expectedOccurrence, holdReason) =>
		resolvePauseCauseForWriter(writerId, undefined, expectedOccurrence, holdReason),
	)
	tracker.setWithWriter("resumable", undefined, {
		writerId: row.writerId as never,
		taskId: "conv_opd02c1_w1b_task",
		epoch: 7,
		...(row.holdReason !== undefined ? { holdReason: row.holdReason } : {}),
	})
	const selected = selectSelectedPauseReason(tracker.get(), undefined)
	const diagnosis = selected?.diagnosis
	if (diagnosis === undefined) return "absent"
	if (diagnosis.kind === "restored_legacy_interrupted_task") return canon({ kind: "restored_legacy_interrupted_task" })
	if (diagnosis.kind === "integrity_fault") return canon({ kind: "integrity_fault", fault: diagnosis.fault })
	return canon(
		diagnosis.holdReason !== undefined
			? { kind: "caused", cause: diagnosis.cause, holdReason: diagnosis.holdReason }
			: { kind: "caused", cause: diagnosis.cause },
	)
}

// ─────────────────────────────────────────────────────────────────────────────
// ADDITIVE FAMILIES — source-required discriminators the frozen 42-row roster
// cannot reach. Everything the frozen roster covers is `Decide(writer, hold,
// evidence)` on a SUPPLIED evidence state: it never crosses the identity-bound
// ACQUISITION seam, the consumer SELECTION seam, the DECODE seam or the
// non-pause CLEARING seam. These rows do, on BOTH sides:
//   EXPECTED = the verified model (`Resolve` / `SelectDiagnosis` / `DecodeWire`
//              / `CarriesDiagnosis`) executed from its compiled JavaScript;
//   OBSERVED = the real production seam (`buildPauseAuthorityFacts` over the
//              real retained-snapshot store, `selectSelectedPauseReason`,
//              `decodePauseAuthorityOutbound`, the real `TurnStateTracker`
//              commit).
// Representation projection P4: the model identity is a `nat`; the host
// identity is an opaque string. The roster's own pairs are the bijection
// (session 1/2 ↔ ACQ_S1/ACQ_S2, occurrence 1/2 ↔ ACQ_R1/ACQ_R2).
// ─────────────────────────────────────────────────────────────────────────────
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

const ACQ_S1 = "1798999000001_opd02c1_s1"
const ACQ_S2 = "1798999000002_opd02c1_s2"
const ACQ_R1 = "occ_opd02c1_1"
const ACQ_R2 = "occ_opd02c1_2"
const A3_REQUEST_ID = "req_opd02c1_a3"
const A4_TASK_ID = "conv_opd02c1_w1b_task"
const A4_EPOCH = 7

/** The canonical token of a diagnosis (identical shape to the model side). */
function canonDiagnosis(
	d:
		| { readonly kind: "caused"; readonly cause: string; readonly holdReason?: string }
		| { readonly kind: "restored_legacy_interrupted_task" }
		| { readonly kind: "integrity_fault"; readonly fault: string }
		| undefined,
): string {
	if (d === undefined) return "absent"
	if (d.kind === "restored_legacy_interrupted_task") return "restored_legacy_interrupted_task"
	if (d.kind === "integrity_fault") return `integrity_fault:${d.fault}`
	return d.holdReason !== undefined ? `caused:${d.cause}|${d.holdReason}` : `caused:${d.cause}`
}

/** Retain ONE applied runtime stop on the REAL retention seam. */
function retainAppliedStop(sessionId: string, runId: string, authority: string, reason: string): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const emit = (
		event: "model_request_start" | "run_abort_requested" | "run_terminated",
		payload: Record<string, unknown>,
	) => {
		const stored = recorder.record(event, { sessionId, runId, modelRequestId: "req_opd02c1" }, payload)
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

/** Acquire facts through the REAL production acquisition path and classify. */
function observeAcquisition(sessionId: string, expectedOccurrence: string | undefined): string {
	const facts = buildPauseAuthorityFacts(RUNTIME_INTERRUPTION_WRITER, sessionId, expectedOccurrence, undefined)
	return canonDiagnosis(classifyPauseAuthority(facts))
}

/** Commit a real `resumable` phase and select against a presentation seq. */
function observeSelection(presentationOffset: number | null): string {
	const tracker = new TurnStateTracker(new MessageIdMinter(), (writerId, expectedOccurrence, holdReason) =>
		resolvePauseCauseForWriter(writerId, undefined, expectedOccurrence, holdReason),
	)
	tracker.setWithWriter("resumable", undefined, {
		writerId: "controller-cancel-task" as never,
		taskId: A4_TASK_ID,
		epoch: A4_EPOCH,
	})
	const state = tracker.get()
	const presentation = presentationOffset === null ? undefined : { seq: state.seq + presentationOffset }
	return canonDiagnosis(selectSelectedPauseReason(state, presentation)?.diagnosis)
}

/** Does the committed publication carry a diagnosis (legacy selection mode)? */
function observeCarried(phase: "resumable" | "terminal"): string {
	const tracker = new TurnStateTracker(new MessageIdMinter(), (writerId, expectedOccurrence, holdReason) =>
		resolvePauseCauseForWriter(writerId, undefined, expectedOccurrence, holdReason),
	)
	tracker.setWithWriter("resumable", undefined, {
		writerId: "controller-cancel-task" as never,
		taskId: A4_TASK_ID,
		epoch: A4_EPOCH,
	})
	if (phase === "terminal") {
		tracker.setWithWriter("completed", undefined, {
			writerId: "controller-cancel-task" as never,
			taskId: A4_TASK_ID,
			epoch: A4_EPOCH,
		})
	}
	return selectSelectedPauseReason(tracker.get(), undefined) === undefined ? "absent" : "diagnosis_carried"
}

/** The OBSERVED side of one additive row (real production seams only). */
function observeAdditiveRow(id: string): string {
	switch (id) {
		case "A1-01-acq-exact-occurrence-binds": {
			_resetSdkAbortCauseRetention()
			retainAppliedStop(ACQ_S1, ACQ_R1, "terminal_authority", "execution_stagnation_recovery_exhausted")
			return observeAcquisition(ACQ_S1, ACQ_R1)
		}
		case "A1-02-acq-stale-occurrence-never-binds": {
			_resetSdkAbortCauseRetention()
			retainAppliedStop(ACQ_S1, ACQ_R1, "terminal_authority", "execution_stagnation_recovery_exhausted")
			return observeAcquisition(ACQ_S1, ACQ_R2)
		}
		case "A1-03-acq-foreign-session-never-binds": {
			_resetSdkAbortCauseRetention()
			retainAppliedStop(ACQ_S2, ACQ_R1, "terminal_authority", "execution_stagnation_recovery_exhausted")
			return observeAcquisition(ACQ_S1, ACQ_R1)
		}
		case "A1-04-acq-duplicate-retained-ambiguous": {
			_resetSdkAbortCauseRetention()
			retainAppliedStop(ACQ_S1, ACQ_R1, "terminal_authority", "execution_stagnation_recovery_exhausted")
			retainAppliedStop(ACQ_S1, ACQ_R1, "observation_capacity", "observation_capacity_exhausted")
			return observeAcquisition(ACQ_S1, ACQ_R1)
		}
		case "A1-05-acq-expected-not-latest-identity": {
			_resetSdkAbortCauseRetention()
			retainAppliedStop(ACQ_S1, ACQ_R1, "terminal_authority", "execution_stagnation_recovery_exhausted")
			retainAppliedStop(ACQ_S1, ACQ_R2, "observation_capacity", "observation_capacity_exhausted")
			return observeAcquisition(ACQ_S1, ACQ_R1)
		}
		case "A1-06-acq-no-expected-occurrence": {
			_resetSdkAbortCauseRetention()
			retainAppliedStop(ACQ_S1, ACQ_R1, "terminal_authority", "execution_stagnation_recovery_exhausted")
			return observeAcquisition(ACQ_S1, undefined)
		}
		case "A1-07-acq-request-only-no-application": {
			_resetSdkAbortCauseRetention()
			return observeAcquisition(ACQ_S1, ACQ_R1)
		}
		case "A2-01-sel-matching-seq":
			return observeSelection(0)
		case "A2-02-sel-mismatched-seq":
			return observeSelection(1)
		case "A3-01-dec-unknown-shape":
			return canonDiagnosis(decodePauseAuthorityOutbound({ kind: "unknown-wire-shape" }, A3_REQUEST_ID))
		case "A3-02-dec-empty-cause-token":
			return canonDiagnosis(
				decodePauseAuthorityOutbound(
					{ kind: "diagnosis", requestId: A3_REQUEST_ID, diagnosis: { kind: "caused", cause: "" } },
					A3_REQUEST_ID,
				),
			)
		case "A3-03-dec-restored-token":
			return canonDiagnosis(
				decodePauseAuthorityOutbound(
					{
						kind: "diagnosis",
						requestId: A3_REQUEST_ID,
						diagnosis: { kind: "restored_legacy_interrupted_task" },
					},
					A3_REQUEST_ID,
				),
			)
		case "A4-01-published-resumable-carries":
			return observeCarried("resumable")
		case "A4-02-published-terminal-clears":
			return observeCarried("terminal")
		default:
			return `UNKNOWN_ADDITIVE_ROW:${id}`
	}
}

// ─────────────────────────────────────────────────────────────────────────────
// EXPECTED SIDE — the compiled oracle, invoked in its OWN process-owned
// scratch. The receipt binds source digests, toolchain identity, artifact
// digests and exact argv/cwd/exit; it is validated BEFORE any row is consumed.
// ─────────────────────────────────────────────────────────────────────────────
const sha256 = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")
const sha256File = (path: string): string => sha256(readFileSync(path))

interface OracleReceipt {
	readonly harnessPath: string
	readonly harnessSha256: string
	readonly modelPath: string
	readonly modelSha256: string
	readonly rosterCount: number
	readonly rosterSha256: string
	readonly scratchDir: string
	readonly buildArgv: readonly string[]
	readonly buildExit: number
	readonly buildLogSha256: string
	readonly artifactPath: string
	readonly artifactSha256: string
	readonly artifactSize: number
	readonly runArgv: readonly string[]
	readonly runExit: number
	readonly stdoutSha256: string
	readonly rowLineCount: number
}

export interface OracleRun {
	readonly receipt: OracleReceipt
	readonly rawStdout: string
	readonly rows: readonly OracleRow[]
}

interface OracleRow {
	readonly id: string
	readonly diagnosis: string
	readonly detail: string
	readonly inputKey: string
}

/**
 * Strict parse: duplicate ids, malformed lines and an empty roster FAIL.
 *
 * The row delimiter is TAB, NOT `|`: the canonical diagnosis itself contains a
 * `|` for the completion-barrier hold reason
 * (`caused:completion_barrier_hold|held_obligation`), so a `|`-delimited row is
 * ambiguous. That defect was observed as an admission refusal (`dispatch: 0`)
 * before the delimiter was corrected.
 */
export function parseOracleRows(stdout: string): { ok: true; rows: OracleRow[] } | { ok: false; reason: string } {
	const lines = stdout.split("\n")
	if (!lines.some((l) => l.trim() === "OPD02C1_ROWS_BEGIN")) {
		return { ok: false, reason: "ORACLE_MISSING_BEGIN_MARKER" }
	}
	const rows: OracleRow[] = []
	const seen = new Set<string>()
	for (const line of lines) {
		if (!line.startsWith("ROW\t")) continue
		const body = line.slice(4)
		const parts = body.split("\t")
		if (parts.length !== 4) return { ok: false, reason: `ORACLE_MALFORMED_ROW_LINE:${body.slice(0, 60)}` }
		const [id, diagnosis, detail, inputKey] = parts as [string, string, string, string]
		if (id.length === 0) return { ok: false, reason: "ORACLE_EMPTY_ROW_ID" }
		if (seen.has(id)) return { ok: false, reason: `ORACLE_DUPLICATE_ROW_ID:${id}` }
		seen.add(id)
		if (diagnosis.length === 0 || detail.length === 0 || inputKey.length === 0) {
			return { ok: false, reason: `ORACLE_EMPTY_FIELD:${id}` }
		}
		// Closed-enum guard: an expected diagnosis MUST be one of the three
		// canonical shapes; anything else is a malformed enum, not a mismatch.
		const okShape =
			diagnosis.startsWith("caused:") ||
			diagnosis === "restored_legacy_interrupted_task" ||
			diagnosis.startsWith("integrity_fault:") ||
			// A4 rows are the model's own `CarriesDiagnosis` projection: a
			// NON-resumable publication carries NO diagnosis.
			diagnosis === "diagnosis_carried" ||
			diagnosis === "absent"
		if (!okShape) return { ok: false, reason: `ORACLE_MALFORMED_ENUM:${id}:${diagnosis}` }
		rows.push({ id, diagnosis, detail, inputKey })
	}
	if (rows.length === 0) return { ok: false, reason: "ORACLE_EMPTY_ROSTER" }
	return { ok: true, rows }
}

/** The FROZEN expected id order: the 42 incumbent ids then the additive ones. */
const EXPECTED_ROW_IDS: readonly string[] = [
	...ROSTER.map((r) => r.id),
	...ADDITIVE_ROSTER.map((a) => a.id),
]

function rosterDigest(): string {
	return sha256(JSON.stringify({ frozen: ROSTER, additive: ADDITIVE_ROSTER }))
}

/** Build the harness in a fresh process-owned scratch dir and run it. */
export function invokeCompiledOracle(): OracleRun {
	const scratch = mkdtempSync(join(tmpdir(), "opd02c1-oracle-"))
	const artifact = join(scratch, "harness.js")
	const buildArgv = ["nix", "develop", `path:${FLAKE}`, "--command", "bash", "-c",
		`cd '${scratch}' && export NODE_PATH='${NODE_PATH_DIR}' && dafny build --target:js '${HARNESS}' -o '${artifact}'`]
	const build = spawnSync(buildArgv[0]!, buildArgv.slice(1), {
		encoding: "utf8",
		env: { ...process.env, XDG_CACHE_HOME: "/tmp/opd02c1-cache" },
	})
	const buildLog = `${build.stdout ?? ""}${build.stderr ?? ""}`
	writeFileSync(join(scratch, "build.log"), buildLog)

	const artifactExists = existsSync(artifact)
	const runArgv = ["nix", "develop", `path:${FLAKE}`, "--command", "bash", "-c",
		`cd '${scratch}' && export NODE_PATH='${NODE_PATH_DIR}' && node harness.js`]
	const run = artifactExists
		? spawnSync(runArgv[0]!, runArgv.slice(1), {
				encoding: "utf8",
				env: { ...process.env, XDG_CACHE_HOME: "/tmp/opd02c1-cache" },
			})
		: { status: 127, stdout: "", stderr: "ARTIFACT_MISSING" }
	const stdout = run.stdout ?? ""
	writeFileSync(join(scratch, "rows.txt"), stdout)
	writeFileSync(join(scratch, "rows.err"), run.stderr ?? "")

	const rowLineCount = stdout.split("\n").filter((l) => l.startsWith("ROW\t")).length
	const receipt: OracleReceipt = {
		harnessPath: HARNESS,
		harnessSha256: sha256File(HARNESS),
		modelPath: MODEL,
		modelSha256: sha256File(MODEL),
		rosterCount: EXPECTED_ROW_IDS.length,
		rosterSha256: rosterDigest(),
		scratchDir: scratch,
		buildArgv,
		buildExit: typeof build.status === "number" ? build.status : -1,
		buildLogSha256: sha256(buildLog),
		artifactPath: artifact,
		artifactSha256: artifactExists ? sha256File(artifact) : "",
		artifactSize: artifactExists ? statSync(artifact).size : 0,
		runArgv,
		runExit: typeof run.status === "number" ? run.status : -1,
		stdoutSha256: sha256(stdout),
		rowLineCount,
	}
	const parsed = parseOracleRows(stdout)
	return { receipt, rawStdout: stdout, rows: parsed.ok ? parsed.rows : [] }
}

// ─────────────────────────────────────────────────────────────────────────────
// ADMISSION — validate the owned invocation receipt BEFORE consuming rows.
// A refusal dispatches ZERO row comparisons (`dispatch: 0`).
// ─────────────────────────────────────────────────────────────────────────────
export function validateAdmission(run: OracleRun): string[] {
	const failures: string[] = []
	const r = run.receipt
	if (r.buildExit !== 0) failures.push(`BUILD_NOT_CLEAN:${r.buildExit}`)
	if (r.runExit !== 0) failures.push(`RUN_NOT_CLEAN:${r.runExit}`)
	if (r.artifactSha256.length !== 64) failures.push("ARTIFACT_ABSENT_OR_UNDIGESTED")
	if (r.artifactSize <= 0) failures.push("ARTIFACT_EMPTY")
	if (existsSync(r.harnessPath) && sha256File(r.harnessPath) !== r.harnessSha256) failures.push("HARNESS_DIGEST_DRIFT")
	if (existsSync(r.modelPath) && sha256File(r.modelPath) !== r.modelSha256) failures.push("MODEL_DIGEST_DRIFT")
	if (r.modelSha256 !== FROZEN_MODEL_SHA256) failures.push("MODEL_NOT_FROZEN_ANCHOR")
	if (r.rosterSha256 !== rosterDigest()) failures.push("ROSTER_DIGEST_MISMATCH")
	if (r.rosterCount !== EXPECTED_ROW_IDS.length) failures.push("ROSTER_COUNT_MISMATCH")
	if (r.rosterCount === 0) failures.push("EMPTY_ROSTER")
	if (r.rowLineCount !== EXPECTED_ROW_IDS.length) {
		failures.push(`ROW_LINE_COUNT:${r.rowLineCount}!=${EXPECTED_ROW_IDS.length}`)
	}
	const parsed = parseOracleRows(run.rawStdout)
	if (!parsed.ok) failures.push(parsed.reason)
	return failures
}

/** The frozen load-bearing anchor of the model bytes. */
const FROZEN_MODEL_SHA256 = "7d42a4dba6a9d7e5c9a66e89cc763d314ff7e7c670e6d811a9bd0affea63785d"

// ─────────────────────────────────────────────────────────────────────────────
// THE STRICT ORDERED BIDIRECTIONAL COMPARISON.
//
// Fields compared per row:
//   bridge    — expected diagnosis vs the COMPILED Elm classifier observation
//   committed — expected diagnosis vs the REAL commit+selection observation
//               (host-owned rows only; a runtime row's evidence cannot be
//               injected on the incumbent route)
// Model-side diagnostic fields (`detail`, `inputKey`) are recorded, NEVER
// called compared production state.
// ─────────────────────────────────────────────────────────────────────────────
interface RowComparison {
	readonly id: string
	readonly family: string
	readonly expected: string
	readonly bridge: string
	readonly committed: string | null
	readonly detail: string
	readonly inputKey: string
	readonly fieldsCompared: number
	readonly fieldsPassed: number
	readonly pass: boolean
}

interface FamilyCounts {
	required: number
	executed: number
	compared: number
	passed: number
	fieldsCompared: number
	fieldsPassed: number
}

interface ComparisonResult {
	readonly ok: boolean
	readonly dispatch: number
	readonly refusalReasons: readonly string[]
	readonly families: Record<string, FamilyCounts>
	readonly total: FamilyCounts
	readonly mismatches: readonly {
		readonly id: string
		readonly expected: string
		readonly observed: string
		readonly field: string
	}[]
	readonly rows: readonly RowComparison[]
}

function emptyCounts(): FamilyCounts {
	return { required: 0, executed: 0, compared: 0, passed: 0, fieldsCompared: 0, fieldsPassed: 0 }
}

function compareRows(rows: readonly OracleRow[]): ComparisonResult {
	const refusalReasons: string[] = []
	const families: Record<string, FamilyCounts> = {}
	const total = emptyCounts()
	const mismatches: ComparisonResult["mismatches"][number][] = []
	const out: RowComparison[] = []

	if (ROSTER.length === 0) refusalReasons.push("EMPTY_ROSTER")
	if (rows.length !== EXPECTED_ROW_IDS.length) {
		refusalReasons.push(`ORACLE_ROW_COUNT:${rows.length}!=${EXPECTED_ROW_IDS.length}`)
	}
	const oracleIds = rows.map((r) => r.id)
	if (oracleIds.join("|") !== EXPECTED_ROW_IDS.join("|")) refusalReasons.push("ORACLE_IDS_NOT_EXACT_ORDER")
	if (refusalReasons.length > 0) {
		return { ok: false, dispatch: 0, refusalReasons, families, total, mismatches, rows: out }
	}

	for (let i = 0; i < ROSTER.length; i += 1) {
		const row = ROSTER[i]!
		const oracle = rows[i]!
		const fam = (families[row.family] ??= emptyCounts())
		fam.required += 1
		total.required += 1

		const expected = oracle.diagnosis
		const bridge = observeBridge(row)
		const committed = isHostOwned(row) ? observeCommitted(row) : null
		fam.executed += 1
		total.executed += 1

		const fieldChecks: [string, string, string][] = [["bridge", expected, bridge]]
		if (committed !== null) fieldChecks.push(["committed", expected, committed])
		let fieldsPassed = 0
		for (const [field, exp, obs] of fieldChecks) {
			if (exp === obs) fieldsPassed += 1
			else mismatches.push({ id: row.id, expected: exp, observed: obs, field })
		}
		fam.compared += 1
		total.compared += 1
		fam.fieldsCompared += fieldChecks.length
		total.fieldsCompared += fieldChecks.length
		fam.fieldsPassed += fieldsPassed
		total.fieldsPassed += fieldsPassed
		const pass = fieldsPassed === fieldChecks.length
		if (pass) {
			fam.passed += 1
			total.passed += 1
		}
		out.push({
			id: row.id,
			family: row.family,
			expected,
			bridge,
			committed,
			detail: oracle.detail,
			inputKey: oracle.inputKey,
			fieldsCompared: fieldChecks.length,
			fieldsPassed,
			pass,
		})
	}

	// ── ADDITIVE FAMILIES: one compared field (`observed`), the real
	//    production seam on the other side of the SAME compiled-model row.
	for (let i = 0; i < ADDITIVE_ROSTER.length; i += 1) {
		const additive = ADDITIVE_ROSTER[i]!
		const oracle = rows[ROSTER.length + i]!
		const fam = (families[additive.family] ??= emptyCounts())
		fam.required += 1
		total.required += 1

		const expected = oracle.diagnosis
		// Refusal-before-consumption: an unobservable additive row is a named
		// refusal, never a silently dropped or fabricated observation.
		let observed: string
		try {
			observed = observeAdditiveRow(additive.id)
		} catch (error) {
			observed = `OBSERVATION_THREW:${error instanceof Error ? error.message : String(error)}`
		}
		fam.executed += 1
		total.executed += 1

		const fieldChecks: [string, string, string][] = [["observed", expected, observed]]
		let fieldsPassed = 0
		for (const [field, exp, obs] of fieldChecks) {
			if (exp === obs) fieldsPassed += 1
			else mismatches.push({ id: additive.id, expected: exp, observed: obs, field })
		}
		fam.compared += 1
		total.compared += 1
		fam.fieldsCompared += fieldChecks.length
		total.fieldsCompared += fieldChecks.length
		fam.fieldsPassed += fieldsPassed
		total.fieldsPassed += fieldsPassed
		const pass = fieldsPassed === fieldChecks.length
		if (pass) {
			fam.passed += 1
			total.passed += 1
		}
		out.push({
			id: additive.id,
			family: additive.family,
			expected,
			bridge: observed,
			committed: null,
			detail: oracle.detail,
			inputKey: oracle.inputKey,
			fieldsCompared: fieldChecks.length,
			fieldsPassed,
			pass,
		})
	}
	return {
		ok: refusalReasons.length === 0 && mismatches.length === 0 && total.passed === total.required,
		dispatch: total.compared,
		refusalReasons,
		families,
		total,
		mismatches,
		rows: out,
	}
}

// ─────────────────────────────────────────────────────────────────────────────
// STRICT JSON ADMISSION — `JSON.parse` silently keeps the LAST duplicate key,
// so a strict recursive-descent reader is used for the owned invocation
// receipt. A duplicate key, unknown field or altered digest is a NAMED refusal
// that consumes ZERO rows (`dispatch: 0`).
// ─────────────────────────────────────────────────────────────────────────────
export function strictJsonParse(text: string): { ok: true; value: unknown } | { ok: false; reason: string } {
	let i = 0
	let duplicateKey: string | undefined
	const ws = (): void => {
		while (i < text.length && " \t\n\r".includes(text[i]!)) i += 1
	}
	const parseString = (): string => {
		if (text[i] !== '"') throw new Error("EXPECTED_STRING")
		i += 1
		let out = ""
		for (;;) {
			const c = text[i]
			if (c === undefined) throw new Error("UNTERMINATED_STRING")
			if (c === '"') {
				i += 1
				return out
			}
			if (c === "\\") {
				const n = text[i + 1]
				i += 2
				if (n === "n") out += "\n"
				else if (n === "t") out += "\t"
				else if (n === "r") out += "\r"
				else if (n === "b") out += "\b"
				else if (n === "f") out += "\f"
				else if (n === "u") {
					out += String.fromCharCode(Number.parseInt(text.slice(i, i + 4), 16))
					i += 4
				} else out += n ?? ""
				continue
			}
			out += c
			i += 1
		}
	}
	const parseValue = (): unknown => {
		ws()
		const c = text[i]
		if (c === "{") {
			i += 1
			const obj: Record<string, unknown> = {}
			ws()
			if (text[i] === "}") {
				i += 1
				return obj
			}
			for (;;) {
				ws()
				const key = parseString()
				if (Object.prototype.hasOwnProperty.call(obj, key) && duplicateKey === undefined) duplicateKey = key
				ws()
				if (text[i] !== ":") throw new Error("EXPECTED_COLON")
				i += 1
				obj[key] = parseValue()
				ws()
				if (text[i] === ",") {
					i += 1
					continue
				}
				if (text[i] === "}") {
					i += 1
					return obj
				}
				throw new Error("EXPECTED_OBJECT_END")
			}
		}
		if (c === "[") {
			i += 1
			const arr: unknown[] = []
			ws()
			if (text[i] === "]") {
				i += 1
				return arr
			}
			for (;;) {
				arr.push(parseValue())
				ws()
				if (text[i] === ",") {
					i += 1
					continue
				}
				if (text[i] === "]") {
					i += 1
					return arr
				}
				throw new Error("EXPECTED_ARRAY_END")
			}
		}
		if (c === '"') return parseString()
		if (text.startsWith("true", i)) {
			i += 4
			return true
		}
		if (text.startsWith("false", i)) {
			i += 5
			return false
		}
		if (text.startsWith("null", i)) {
			i += 4
			return null
		}
		const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i))
		if (m === null) throw new Error("EXPECTED_VALUE")
		i += m[0].length
		return Number(m[0])
	}
	try {
		const value = parseValue()
		ws()
		if (i !== text.length) return { ok: false, reason: "JSON_TRAILING_CONTENT" }
		if (duplicateKey !== undefined) return { ok: false, reason: `JSON_DUPLICATE_KEY:${duplicateKey}` }
		return { ok: true, value }
	} catch (error) {
		return { ok: false, reason: `JSON_MALFORMED:${error instanceof Error ? error.message : String(error)}` }
	}
}

/** The CLOSED receipt schema (unknown fields are a refusal, never ignored). */
const RECEIPT_TOP_FIELDS = [
	"actId",
	"evidenceClass",
	"oracleReceipt",
	"admissionFailures",
	"refusalReasons",
	"dispatch",
	"families",
	"total",
	"mismatches",
	"allPass",
	"rows",
] as const

const ORACLE_RECEIPT_FIELDS = [
	"harnessPath",
	"harnessSha256",
	"modelPath",
	"modelSha256",
	"rosterCount",
	"rosterSha256",
	"scratchDir",
	"buildArgv",
	"buildExit",
	"buildLogSha256",
	"artifactPath",
	"artifactSha256",
	"artifactSize",
	"runArgv",
	"runExit",
	"stdoutSha256",
	"rowLineCount",
] as const

/**
 * Admit an ALREADY-WRITTEN owned invocation receipt against THIS invocation.
 * Any mismatch is a named refusal that consumes ZERO rows.
 */
export function validateReceiptAdmission(text: string, run: OracleRun): string[] {
	const failures: string[] = []
	const parsed = strictJsonParse(text)
	if (!parsed.ok) return [parsed.reason]
	const receiptValue = parsed.value
	if (receiptValue === null || typeof receiptValue !== "object" || Array.isArray(receiptValue)) {
		return ["RECEIPT_NOT_AN_OBJECT"]
	}
	const top = receiptValue as Record<string, unknown>
	for (const key of Object.keys(top)) {
		if (!(RECEIPT_TOP_FIELDS as readonly string[]).includes(key)) failures.push(`RECEIPT_UNKNOWN_FIELD:${key}`)
	}
	for (const key of RECEIPT_TOP_FIELDS) {
		if (!Object.prototype.hasOwnProperty.call(top, key)) failures.push(`RECEIPT_MISSING_FIELD:${key}`)
	}
	if (top.actId !== ACT_ID) failures.push("RECEIPT_WRONG_ACT")
	const oracleValue = top.oracleReceipt
	if (oracleValue === null || typeof oracleValue !== "object" || Array.isArray(oracleValue)) {
		failures.push("RECEIPT_ORACLE_MISSING")
		return failures
	}
	const oracle = oracleValue as Record<string, unknown>
	for (const key of Object.keys(oracle)) {
		if (!(ORACLE_RECEIPT_FIELDS as readonly string[]).includes(key)) {
			failures.push(`RECEIPT_ORACLE_UNKNOWN_FIELD:${key}`)
		}
	}
	for (const key of Object.keys(run.receipt)) {
		const actual = (run.receipt as unknown as Record<string, unknown>)[key]
		const admitted = oracle[key]
		// Structural equality: `buildArgv` / `runArgv` are ARRAYS, so a
		// reference comparison would refuse a faithful JSON round-trip. The
		// comparison is exact (same order, same values), never a coercion.
		const equal =
			actual !== null && typeof actual === "object"
				? JSON.stringify(admitted) === JSON.stringify(actual)
				: admitted === actual
		if (!equal) failures.push(`RECEIPT_DIGEST_MISMATCH:${key}`)
	}
	if (top.allPass !== true) failures.push("RECEIPT_NOT_PASS")
	return failures
}

const ACT_ID = "ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01"

// ─────────────────────────────────────────────────────────────────────────────
// MAIN
// ─────────────────────────────────────────────────────────────────────────────
function argValue(flag: string): string | undefined {
	const idx = process.argv.indexOf(flag)
	return idx >= 0 ? process.argv[idx + 1] : undefined
}

/**
 * THE ONE COMPOSITION: admit the owned invocation receipt, then — ONLY if
 * admitted — run the strict comparison. A refusal consumes ZERO rows.
 * Exported so the CONTROL witnesses drive this exact path, not a copy.
 */
export function admitAndCompare(run: OracleRun): {
	admissionFailures: string[]
	comparison: ComparisonResult
} {
	const admissionFailures = validateAdmission(run)
	const comparison: ComparisonResult =
		admissionFailures.length > 0
			? {
					ok: false,
					dispatch: 0,
					refusalReasons: admissionFailures,
					families: {},
					total: emptyCounts(),
					mismatches: [],
					rows: [],
				}
			: compareRows(run.rows)
	return { admissionFailures, comparison }
}

export function main(): void {
const run = invokeCompiledOracle()
const { admissionFailures, comparison } = admitAndCompare(run)

const receipt = {
	actId: "ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01",
	evidenceClass: "SYNTHETIC_REAL",
	oracleReceipt: run.receipt,
	admissionFailures,
	refusalReasons: comparison.refusalReasons,
	dispatch: comparison.dispatch,
	families: comparison.families,
	total: comparison.total,
	mismatches: comparison.mismatches,
	allPass: comparison.ok,
	rows: comparison.rows,
}

const receiptDir = argValue("--receipt-dir")
if (receiptDir !== undefined) {
	writeFileSync(join(receiptDir, "opd02c1-compiled-correspondence.receipt.json"), `${JSON.stringify(receipt, null, 2)}\n`)
	writeFileSync(join(receiptDir, "opd02c1-compiled-correspondence.raw-oracle.txt"), run.rawStdout)
}

console.log(`oracle_scratch=${run.receipt.scratchDir}`)
console.log(`oracle_artifact_sha256=${run.receipt.artifactSha256} size=${run.receipt.artifactSize}`)
console.log(`model_sha256=${run.receipt.modelSha256} harness_sha256=${run.receipt.harnessSha256}`)
console.log(`admission_failures=${admissionFailures.length} refusal_reasons=${comparison.refusalReasons.join(",") || "none"}`)
console.log(`dispatch=${comparison.dispatch}`)
for (const [name, counts] of Object.entries(comparison.families)) {
	console.log(
		`family=${name} rows required=${counts.required} executed=${counts.executed} compared=${counts.compared} passed=${counts.passed} fields compared=${counts.fieldsCompared} passed=${counts.fieldsPassed}`,
	)
}
console.log(
	`TOTAL rows required=${comparison.total.required} executed=${comparison.total.executed} compared=${comparison.total.compared} passed=${comparison.total.passed}`,
)
console.log(
	`TOTAL fields compared=${comparison.total.fieldsCompared} passed=${comparison.total.fieldsPassed} mismatches=${comparison.mismatches.length}`,
)
for (const m of comparison.mismatches) {
	console.error(`MISMATCH ${m.id} field=${m.field} expected=${m.expected} observed=${m.observed}`)
}
console.log(`ALL_PASS=${comparison.ok}`)
if (!comparison.ok) process.exit(1)
}

if (import.meta.main) main()
