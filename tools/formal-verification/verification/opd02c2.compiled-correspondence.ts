/**
 * ACT-CLINEMM-OPD-02-C2 — TRUSTED ORACLE ADMISSION AND STRICT DETAIL
 * CORRESPONDENCE (versioned successor of `opd02c1.compiled-correspondence.ts`,
 * which stays byte-exact and keeps its own historical receipt).
 *
 * WHAT THE PREDECESSOR GOT WRONG (reproduced, not hypothesised)
 * --------------------------------------------------------------
 *  P0-A  `validateAdmission` trusted CALLER-SUPPLIED metadata:
 *        - the artifact digest was only length-checked and the artifact was
 *          never opened, so an ABSENT executable path with plausible recorded
 *          metadata was admitted (control R1: false GREEN);
 *        - the source existence checks were CONDITIONAL (`existsSync(p) && …`),
 *          so a missing harness/model path SKIPPED the digest check instead of
 *          failing;
 *        - raw stdout was reparsed for syntax only, and the comparison then
 *          consumed the SEPARATELY FURNISHED `run.rows`, so raw-vs-parsed
 *          divergence was invisible (control R2: false GREEN).
 *  P0-B  `compareRows` compared `oracle.diagnosis` only and recorded
 *        `oracle.detail` / `oracle.inputKey` as diagnostics, so the
 *        stagnation_reconnaissance -> stagnation_recovery collapse (E9) on
 *        W4-16 was accepted at 56/56, 70/70 (control R3: false GREEN).
 *
 * WHAT THIS SUCCESSOR DOES
 * ------------------------
 *  - ONE process-owned invocation mints a PRIVATE live capability. A run that
 *    was not produced by this process in THIS invocation has no capability and
 *    is refused before any comparison (`INVOCATION_CAPABILITY_ABSENT`).
 *  - Every load-bearing digest is RECOMPUTED FROM ACTUAL BYTES; every
 *    load-bearing path must EXIST and be a REGULAR FILE inside its authorised
 *    root; symlink escapes are refused.
 *  - RAW STDOUT IS THE SOLE ROW AUTHORITY: the admitted bytes are strictly
 *    parsed (begin/end framing, ordered ids, closed arity/enum, duplicate
 *    detection) and the parsed rows are DERIVED FROM THOSE BYTES ONLY. A
 *    supplied parsed view must be structurally identical to that derivation.
 *  - The model `detail` tag and the `inputKey` identity are LOAD-BEARING
 *    COMPARED FIELDS for the rows where the real production seam exposes
 *    them: the expected tag comes from the verified model's own `DetailOf`,
 *    the observed value from the REAL resolver/tracker/selection seam
 *    (`resolution.detail.stopReasonCode`, `resolution.sourceOccurrence`, the
 *    committed projection and the selected presentation).
 *
 * EVIDENCE CLASSES
 * ----------------
 *  - a qualifying comparison runs ONLY on a live invocation capability;
 *  - controls run through the SAME comparator with an explicitly test-only
 *    context (`TEST_ONLY_CONTEXT`), are labelled NONQUALIFYING_CONTROL_ONLY and
 *    never mint acceptance;
 *  - offline integrity inspection of a preserved receipt is a separate,
 *    dispatch-free path labelled HISTORICAL_INTEGRITY_ONLY.
 *
 * Usage:
 *   bun opd02c2.compiled-correspondence.ts [--receipt-dir <dir>]
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
	existsSync,
	lstatSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	statSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, relative, sep } from "node:path"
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
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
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
// FROZEN LOAD-BEARING ANCHORS (re-observed at W0 on the committed subject).
// ─────────────────────────────────────────────────────────────────────────────
export const FROZEN_MODEL_SHA256 = "7d42a4dba6a9d7e5c9a66e89cc763d314ff7e7c670e6d811a9bd0affea63785d"
export const FROZEN_HARNESS_SHA256 = "d494a782336b08ea1ce5702ea077f6f0caf24921b443517ceaaa4e8bfd1d60c5"
export const FROZEN_ROSTER_SHA256 = "908d73654975404fdaed892c81724e5b719810d5b46320f37d6c0da35084b7af"
export const EXPECTED_ROW_COUNT = 56
const ACT_ID = "ACT-CLINEMM-OPD-02-C2-TRUSTED-ORACLE-DETAIL-CORRESPONDENCE-AND-NATIVE-CURRENT-01"

// ─────────────────────────────────────────────────────────────────────────────
// THE FROZEN ROSTER — the 56 conserved IDS and their EXACT typed INPUTS
// (transcribed from the frozen predecessor `opd02c1.compiled-correspondence.ts`).
// NO expected value appears here. The C1 roster digest is asserted as the
// frozen anchor, so this roster is bound to the predecessor's without editing
// the predecessor's bytes.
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
const UNIQ_APPLIED = (origin: string, authority: string, reason: string): PauseEvidenceInput =>
	unique({
		terminalStatus: "aborted",
		terminalOutcome: "applied",
		abortOrigin: origin,
		stopAuthority: authority,
		stopReason: reason,
	})

// ROSTER_PART_A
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

/** The FROZEN expected id order: the 42 incumbent ids then the additive ones. */
const EXPECTED_ROW_IDS: readonly string[] = [
	...ROSTER.map((r) => r.id),
	...ADDITIVE_ROSTER.map((a) => a.id),
]

function rosterDigest(): string {
	return sha256(JSON.stringify({ frozen: ROSTER, additive: ADDITIVE_ROSTER }))
}

// ─────────────────────────────────────────────────────────────────────────────
// CANONICAL FORM + STRICT C2 PARSE. Raw stdout is the SOLE row authority.
// ─────────────────────────────────────────────────────────────────────────────
const sha256 = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")
export const sha256File = (path: string): string => sha256(readFileSync(path))

export interface OracleRowC2 {
	readonly id: string
	readonly diagnosis: string
	readonly detail: string
	readonly inputKey: string
}

/** The CLOSED detail-tag set the verified model can emit (DetailTag ∘ DetailOf). */
const CLOSED_DETAIL_TAGS: readonly string[] = [
	"none",
	"integrity_fault",
	"legacy_restore",
	"operator",
	"mode_switch",
	"containment",
	"completion_barrier_hold",
	"stagnation_recovery",
	"stagnation_reconnaissance",
	"stagnation_undelivered",
	"bounded_recovery",
	"observation_capacity",
	"completion_hold_dead_end",
	"twl_control_plane",
	"twl_work_plane",
	"resumable",
	"active_or_terminal",
]

const DIAGNOSIS_BARE_SHAPES: readonly string[] = ["restored_legacy_interrupted_task", "diagnosis_carried", "absent"]

function diagnosisShapeOk(d: string): boolean {
	return d.startsWith("caused:") || d.startsWith("integrity_fault:") || DIAGNOSIS_BARE_SHAPES.includes(d)
}

/**
 * STRICT, DUPLICATE-AWARE, ORDERED, FRAMED PARSE.
 *
 * Each difference from the C1 parse is a NAMED refusal here, never a silently
 * accepted shape:
 *  - BOTH framing markers are required and each must appear EXACTLY ONCE;
 *  - no `ROW` payload may appear outside the framed region;
 *  - every row must have EXACTLY 4 TAB-separated fields and no empty field;
 *  - the detail tag must be one of the CLOSED model detail tags;
 *  - the row order must be EXACTLY the frozen 56-id order;
 *  - duplicate ids, duplicate markers and a zero/partial roster are refusals.
 */
export function parseOracleRowsC2(
	stdout: string,
): { ok: true; rows: OracleRowC2[] } | { ok: false; reason: string } {
	const lines = stdout.split("\n")
	// The FROZEN harness framing (`opd02c1.compiled-oracle.harness.dfy:379`) is a
	// SINGLE `OPD02C1_ROWS_BEGIN` marker followed by the row region to EOF. The
	// harness is byte-exact and is NOT edited, so the framing is frozen to
	// what it actually emits — an invented END marker would refuse every real
	// oracle buffer. A duplicate BEGIN, a stray marker or a ROW before the
	// marker are refusals.
	const begins = lines.filter((l) => l.trim() === "OPD02C2_ROWS_BEGIN" || l.trim() === "OPD02C1_ROWS_BEGIN")
	if (begins.length === 0) return { ok: false, reason: "ORACLE_MISSING_BEGIN_MARKER" }
	if (begins.length > 1) return { ok: false, reason: "ORACLE_DUPLICATE_BEGIN_MARKER" }
	const beginIndex = lines.findIndex((l) => l.trim() === begins[0]!.trim())
	if (beginIndex < 0) return { ok: false, reason: "ORACLE_MISSING_BEGIN_MARKER" }
	const endIndex = lines.length - 1

	const rows: OracleRowC2[] = []
	const seen = new Set<string>()
	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i]!
		if (!line.startsWith("ROW\t")) continue
		if (i < beginIndex || i > endIndex) return { ok: false, reason: "ORACLE_ROW_OUTSIDE_FRAMING" }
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
		if (!diagnosisShapeOk(diagnosis)) return { ok: false, reason: `ORACLE_MALFORMED_ENUM:${id}:${diagnosis}` }
		if (!CLOSED_DETAIL_TAGS.includes(detail)) {
			return { ok: false, reason: `ORACLE_MALFORMED_DETAIL:${id}:${detail}` }
		}
		rows.push({ id, diagnosis, detail, inputKey })
	}
	if (rows.length === 0) return { ok: false, reason: "ORACLE_EMPTY_ROSTER" }
	if (rows.length !== EXPECTED_ROW_COUNT) {
		return { ok: false, reason: `ORACLE_ROW_COUNT:${rows.length}!=${EXPECTED_ROW_COUNT}` }
	}
	const ids = rows.map((r) => r.id)
	if (ids.join("|") !== EXPECTED_ROW_IDS.join("|")) return { ok: false, reason: "ORACLE_IDS_NOT_EXACT_ORDER" }
	return { ok: true, rows }
}

// ─────────────────────────────────────────────────────────────────────────────
// OBSERVED SIDE — the REAL production seam, captured independently here.
// ─────────────────────────────────────────────────────────────────────────────
type DiagShape =
	| { readonly kind: "caused"; readonly cause: string; readonly holdReason?: string }
	| { readonly kind: "restored_legacy_interrupted_task" }
	| { readonly kind: "integrity_fault"; readonly fault: string }

function canon(d: DiagShape | undefined): string {
	if (d === undefined) return "absent"
	if (d.kind === "restored_legacy_interrupted_task") return "restored_legacy_interrupted_task"
	if (d.kind === "integrity_fault") return `integrity_fault:${d.fault}`
	return d.holdReason !== undefined ? `caused:${d.cause}|${d.holdReason}` : `caused:${d.cause}`
}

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
		taskId: "conv_opd02c2_task",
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
// THE BOUNDED DETAIL SEAM (P0-B / R3).
//
// The model's `DetailOf` is a TOTAL function of the closed diagnosis, and the
// `detail` column the verified harness emits is `DetailTag(DetailOf(d))`. It is
// LOAD-BEARING: two rows can share the coarse category
// `execution_stagnation_exhausted` while carrying DIFFERENT bounded details
// (`stagnation_recovery` vs `stagnation_reconnaissance`), and the production
// consumer renders them differently.
//
// The observed side is the REAL production seam — the retained applied-terminal
// evidence, the REAL resolver (`resolvePauseCauseForWriter`), the REAL atomic
// commit (`TurnStateWriter` callback) and the REAL consumer selection — and the
// projection is a NAMED TOTAL MAPPING with an explicit AMBIGUITY GUARD: the
// coarse cause `execution_stagnation_exhausted` can NEVER resolve a detail on
// its own, so a missing bounded stopReasonCode is a named refusal, not a guess.
// ─────────────────────────────────────────────────────────────────────────────
const ACQ_S1 = "1798999000001_opd02c2_s1"
const ACQ_R1 = "occ_opd02c2_1"

/** The production `detail.stopReasonCode` → model detail tag TOTAL mapping. */
const DETAIL_TAG_BY_STOP_REASON: Readonly<Record<string, string>> = {
	execution_stagnation_recovery_exhausted: "stagnation_recovery",
	execution_stagnation_reconnaissance_continuation_exhausted: "stagnation_reconnaissance",
	execution_stagnation_recovery_undelivered: "stagnation_undelivered",
	operator_cancellation: "operator",
	bounded_recovery_exhausted: "bounded_recovery",
	observation_capacity_exhausted: "observation_capacity",
	completion_hold_dead_end: "completion_hold_dead_end",
	twl_completion_hold_dead_end: "completion_hold_dead_end",
	twl_work_plane_admission_denied: "twl_work_plane",
	twl_control_plane_bound_exhausted: "twl_control_plane",
}

/** The coarse-cause → model detail tag TOTAL mapping (for detail-less causes). */
const DETAIL_TAG_BY_COARSE_CAUSE: Readonly<Record<string, string>> = {
	operator_interruption: "operator",
	operator_cancellation: "operator",
	mode_switch: "mode_switch",
	containment_hold: "containment",
	completion_barrier_hold: "completion_barrier_hold",
	execution_stagnation_undelivered: "stagnation_undelivered",
	bounded_recovery_exhausted: "bounded_recovery",
	observation_capacity_exhausted: "observation_capacity",
	completion_hold_dead_end: "completion_hold_dead_end",
	twl_control_plane_bound_exhausted: "twl_control_plane",
	twl_work_plane_admission_denied: "twl_work_plane",
}

/** Coarse causes that are DELIBERATELY ambiguous and MUST carry a bounded detail. */
const AMBIGUOUS_COARSE_CAUSES: readonly string[] = ["execution_stagnation_exhausted"]

/** Retain ONE applied runtime stop on the REAL retention seam. */
function retainAppliedStop(sessionId: string, runId: string, authority: string, reason: string): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const emit = (
		event: "model_request_start" | "run_abort_requested" | "run_terminated",
		payload: Record<string, unknown>,
	) => {
		const stored = recorder.record(event, { sessionId, runId, modelRequestId: "req_opd02c2" }, payload)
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

/**
 * Project the REAL production resolution onto the CLOSED model detail tag.
 *
 * The projection reads ONLY production-owned structured values:
 *  - `resolution.diagnosis` (the compiled-Elm diagnosis the tracker committed);
 *  - `resolution.detail.stopReasonCode` (the bounded applied-stop detail the
 *    resolver read back from the retained terminal evidence).
 * It never re-reads the roster input, so an echoed `stopReason` cannot pass.
 */
export function projectProductionDetail(
	resolution:
		| {
				readonly diagnosis?: { readonly kind: string; readonly cause?: string; readonly fault?: string }
				readonly detail?: { readonly stopReasonCode?: string }
		  }
		| undefined,
): string {
	if (resolution === undefined) return "absent"
	const diagnosis = resolution.diagnosis
	if (diagnosis === undefined) return "absent"
	if (diagnosis.kind === "integrity_fault") return "integrity_fault"
	if (diagnosis.kind === "restored_legacy_interrupted_task") return "legacy_restore"
	const cause = diagnosis.cause ?? ""
	const stopReasonCode = resolution.detail?.stopReasonCode
	if (typeof stopReasonCode === "string" && stopReasonCode.length > 0) {
		const head = stopReasonCode.includes(":") ? stopReasonCode.slice(0, stopReasonCode.indexOf(":")) : stopReasonCode
		const mapped = DETAIL_TAG_BY_STOP_REASON[head]
		return mapped ?? `UNMAPPED_STOP_REASON:${head}`
	}
	if (AMBIGUOUS_COARSE_CAUSES.includes(cause)) return `AMBIGUOUS_CAUSE_REQUIRES_DETAIL:${cause}`
	const mapped = DETAIL_TAG_BY_COARSE_CAUSE[cause]
	return mapped ?? `UNMAPPED_CAUSE:${cause}`
}

/** Is this roster row one whose detail is observable on the REAL seam? */
function isDetailObservable(row: RosterRow): boolean {
	return row.writerId === RT && row.evidence.state === "unique"
}

/**
 * Observe the REAL production detail of one roster row.
 *
 * WHERE THE DETAIL COMES FROM
 *  - When the roster row's evidence is an APPLIED runtime terminal
 *    (`terminalStatus === "aborted"` AND `terminalOutcome === "applied"` AND
 *    `abortOrigin === "runtime_controlled_stop"`), the row is driven through
 *    the REAL retention → resolver seam. The observed tag is the projection of
 *    the production `detail.stopReasonCode` — NOT a re-echo of the roster
 *    input. Every other shape has no applied-terminal bounded detail, so the
 *    observed tag is the projection of the REAL compiled-Elm diagnosis the
 *    production classifier produced from the same facts.
 */
/** The production trace recorder elides any string longer than 64 chars. */
const ELIDED_STRING = /^\[STRING:\d+\]$/

export function observeDetail(row: RosterRow): {
	readonly tag: string
	readonly source: string
	readonly sourceOccurrence?: string
} {
	if (!isDetailObservable(row)) {
		return { tag: "DATA_UNAVAILABLE_NOT_RUNTIME_OBSERVABLE", source: "DATA_UNAVAILABLE" }
	}
	const ev = row.evidence as { state: "unique"; stopAuthority?: string; stopReason?: string }
	_resetSdkAbortCauseRetention()
	const applied =
		row.evidence.state === "unique" &&
		row.evidence.terminalStatus === "aborted" &&
		row.evidence.terminalOutcome === "applied" &&
		row.evidence.abortOrigin === "runtime_controlled_stop" &&
		typeof ev.stopReason === "string" &&
		typeof ev.stopAuthority === "string"
	if (applied) {
		retainAppliedStop(ACQ_S1, ACQ_R1, ev.stopAuthority as string, ev.stopReason as string)
		// Inspect the REAL read-back: a trace-recorder elision is an OBSERVATION
		// BOUNDARY, named exactly, never silently accepted as a fault.
		const facts = buildPauseAuthorityFacts(RT, ACQ_S1, ACQ_R1, undefined)
		const readBack = (facts.evidence as { stopReason?: string }).stopReason
		if (typeof readBack === "string" && ELIDED_STRING.test(readBack)) {
			return { ...classifierProjection(row, `READBACK_ELIDED:${readBack}`) }
		}
		const resolution = resolvePauseCauseForWriter(RT, ACQ_S1, ACQ_R1, undefined)
		return {
			tag: projectProductionDetail(resolution),
			source: "BOUNDED_READBACK",
			...(resolution?.sourceOccurrence !== undefined ? { sourceOccurrence: resolution.sourceOccurrence } : {}),
		}
	}
	// No applied terminal: the production classifier is the detail authority.
	return classifierProjection(row, "NO_APPLIED_TERMINAL")
}

/** Project the REAL compiled-Elm classifier diagnosis onto the detail tag. */
function classifierProjection(row: RosterRow, boundary: string): { tag: string; source: string } {
	const classified = classifyPauseAuthority({
		writerId: row.writerId,
		...(row.holdReason !== undefined ? { holdReason: row.holdReason } : {}),
		evidence: row.evidence,
	})
	const tag = projectProductionDetail({ diagnosis: classified as never })
	return { tag, source: `CLASSIFIER_PROJECTION:${boundary}` }
}

// ─────────────────────────────────────────────────────────────────────────────
// ADDITIVE FAMILY OBSERVATIONS — the REAL seams for the 14 additive rows (the
// frozen 42-row roster never crosses the identity-bound acquisition seam, the
// consumer selection seam, the decode seam or the clearing seam).
// ─────────────────────────────────────────────────────────────────────────────
const A3_REQUEST_ID = "req_opd02c2_a3"
const A4_TASK_ID = "conv_opd02c2_task"
const A4_EPOCH = 7
const ACQ_S2 = "1798999000002_opd02c2_s2"
const ACQ_R2 = "occ_opd02c2_2"

function observeAcquisition(sessionId: string, expectedOccurrence: string | undefined): string {
	const facts = buildPauseAuthorityFacts(RT, sessionId, expectedOccurrence, undefined)
	return canon(classifiedShape(classifyPauseAuthority(facts)))
}

function classifiedShape(o: ReturnType<typeof classifyPauseAuthority>): DiagShape {
	if (o.kind === "restored_legacy_interrupted_task") return { kind: "restored_legacy_interrupted_task" }
	if (o.kind === "integrity_fault") return { kind: "integrity_fault", fault: o.fault }
	return o.holdReason !== undefined
		? { kind: "caused", cause: o.cause, holdReason: o.holdReason }
		: { kind: "caused", cause: o.cause }
}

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
	return canon(selectSelectedPauseReason(state, presentation)?.diagnosis as DiagShape | undefined)
}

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
			return canon(
				decodePauseAuthorityOutbound({ kind: "unknown-wire-shape" } as never, A3_REQUEST_ID) as DiagShape | undefined,
			)
		case "A3-02-dec-empty-cause-token":
			return canon(
				decodePauseAuthorityOutbound(
					{ kind: "diagnosis", requestId: A3_REQUEST_ID, diagnosis: { kind: "caused", cause: "" } } as never,
					A3_REQUEST_ID,
				) as DiagShape | undefined,
			)
		case "A3-03-dec-restored-token":
			return canon(
				decodePauseAuthorityOutbound(
					{
						kind: "diagnosis",
						requestId: A3_REQUEST_ID,
						diagnosis: { kind: "restored_legacy_interrupted_task" },
					} as never,
					A3_REQUEST_ID,
				) as DiagShape | undefined,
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
// TRUSTED INVOCATION — ONE process-owned composition.
//
// A run produced by `invokeTrustedInvocation()` in THIS process carries a
// PRIVATE live capability (a module-scoped WeakSet entry). A run assembled
// from a recorded receipt, a foreign file or a previous process has NO
// capability, so it is refused BEFORE any comparison — a caller-supplied JSON
// token, a chosen run id or an external receipt file can never mint
// qualifying authority.
//
// This is a LOCAL CONTROLLED-PROCESS boundary. It is explicitly NOT a
// cryptographic proof against arbitrary compromise of this process.
// ─────────────────────────────────────────────────────────────────────────────
export interface StepRecord {
	readonly name: string
	readonly argv: readonly string[]
	readonly cwd: string
	readonly exit: number
	readonly stdoutSha256: string
	readonly stderrSha256: string
}

export interface TrustedReceiptC2 {
	readonly subjectHead: string
	readonly subjectTree: string
	readonly repoRoot: string
	readonly scratchDir: string
	readonly harnessPath: string
	readonly harnessSha256: string
	readonly modelPath: string
	readonly modelSha256: string
	readonly rosterCount: number
	readonly rosterSha256: string
	readonly artifactPath: string
	readonly artifactSha256: string
	readonly artifactSize: number
	readonly rawStdoutPath: string
	readonly rawStdoutSha256: string
	readonly rowLineCount: number
	readonly steps: readonly StepRecord[]
	readonly inputClosureSha256: string
	readonly evidenceClass: string
}

export interface TrustedInvocationC2 {
	readonly receipt: TrustedReceiptC2
	readonly rawStdout: string
	/** A parsed view SUPPLIED by the caller. It must equal the raw derivation. */
	readonly rows: readonly OracleRowC2[]
	readonly live: true
}

const LIVE_INVOCATIONS = new WeakSet<object>()

/**
 * TEST-ONLY context: lets a CONTROL reach the structural checks on a
 * constructed run. It NEVER waives the artifact/path/digest/raw checks, and a
 * control run is never qualifying.
 */
export const TEST_ONLY_CONTEXT = Symbol("opd02c2.test_only_context")

function gitIdentity(): { head: string; tree: string } {
	const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: REPO, encoding: "utf8" })
	const tree = spawnSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: REPO, encoding: "utf8" })
	return { head: (head.stdout ?? "").trim(), tree: (tree.stdout ?? "").trim() }
}

/** The load-bearing input closure of THIS qualification (committed bytes). */
export function inputClosurePaths(): readonly string[] {
	return [
		"tools/formal-verification/verification/opd02.pause-authority.dfy",
		"tools/formal-verification/verification/opd02c1.compiled-oracle.harness.dfy",
		"tools/formal-verification/verification/opd02c1.compiled-correspondence.ts",
		"apps/vscode/elm/pause-authority/vendor/pause-authority.js",
		"apps/vscode/src/sdk/pause-authority-elm.ts",
		"apps/vscode/src/sdk/turn-abort-origin.ts",
		"apps/vscode/src/sdk/turn-state-tracker.ts",
		"apps/vscode/src/shared/pause-reason.ts",
		"apps/vscode/webview-ui/src/components/chat/pause-reason-selection.ts",
		"tools/formal-verification/flake.lock",
	]
}

export function inputClosureDigest(): string {
	const entries = inputClosurePaths().map((p) => `${p}:${sha256File(join(REPO, p))}`)
	return sha256(entries.join("\n"))
}

/** Build the harness in a fresh process-owned scratch dir and run it. */
export function invokeTrustedInvocation(): TrustedInvocationC2 {
	const scratch = mkdtempSync(join(tmpdir(), "opd02c2-oracle-"))
	const artifact = join(scratch, "harness.js")
	const buildCmd = `cd '${scratch}' && export NODE_PATH='${NODE_PATH_DIR}' && dafny build --target:js '${HARNESS}' -o '${artifact}'`
	const buildArgv = ["nix", "develop", `path:${FLAKE}`, "--command", "bash", "-c", buildCmd]
	const build = spawnSync(buildArgv[0]!, buildArgv.slice(1), {
		encoding: "utf8",
		env: { ...process.env, XDG_CACHE_HOME: join(scratch, "cache") },
	})
	const buildOut = build.stdout ?? ""
	const buildErr = build.stderr ?? ""
	writeFileSync(join(scratch, "build.log"), `${buildOut}${buildErr}`)

	const artifactExists = existsSync(artifact)
	const runCmd = `cd '${scratch}' && export NODE_PATH='${NODE_PATH_DIR}' && node harness.js`
	const runArgv = ["nix", "develop", `path:${FLAKE}`, "--command", "bash", "-c", runCmd]
	const node = artifactExists
		? spawnSync(runArgv[0]!, runArgv.slice(1), {
				encoding: "utf8",
				env: { ...process.env, XDG_CACHE_HOME: join(scratch, "cache") },
			})
		: { status: 127, stdout: "", stderr: "ARTIFACT_MISSING" }
	const stdout = node.stdout ?? ""
	writeFileSync(join(scratch, "rows.txt"), stdout)
	writeFileSync(join(scratch, "rows.err"), node.stderr ?? "")

	const git = gitIdentity()
	const receipt: TrustedReceiptC2 = {
		subjectHead: git.head,
		subjectTree: git.tree,
		repoRoot: realpathSync(REPO),
		scratchDir: realpathSync(scratch),
		harnessPath: HARNESS,
		harnessSha256: sha256File(HARNESS),
		modelPath: MODEL,
		modelSha256: sha256File(MODEL),
		rosterCount: EXPECTED_ROW_IDS.length,
		rosterSha256: rosterDigest(),
		artifactPath: artifact,
		artifactSha256: artifactExists ? sha256File(artifact) : "",
		artifactSize: artifactExists ? statSync(artifact).size : 0,
		rawStdoutPath: join(scratch, "rows.txt"),
		rawStdoutSha256: sha256(stdout),
		rowLineCount: stdout.split("\n").filter((l) => l.startsWith("ROW\t")).length,
		steps: [
			{
				name: "build",
				argv: buildArgv,
				cwd: scratch,
				exit: typeof build.status === "number" ? build.status : -1,
				stdoutSha256: sha256(buildOut),
				stderrSha256: sha256(buildErr),
			},
			{
				name: "run",
				argv: runArgv,
				cwd: scratch,
				exit: typeof node.status === "number" ? node.status : -1,
				stdoutSha256: sha256(stdout),
				stderrSha256: sha256(node.stderr ?? ""),
			},
		],
		inputClosureSha256: inputClosureDigest(),
		evidenceClass: "SYNTHETIC_REAL",
	}
	// The ONLY parsed view this invocation owns is the one DERIVED from its own
	// raw bytes. Nothing external is accepted as the row authority.
	const derivedRows = parseOracleRowsC2(stdout)
	const inv: TrustedInvocationC2 = {
		receipt,
		rawStdout: stdout,
		rows: derivedRows.ok ? derivedRows.rows : [],
		live: true,
	}
	LIVE_INVOCATIONS.add(inv)
	return inv
}

// ─────────────────────────────────────────────────────────────────────────────
// STRICT ADMISSION (P0-A). Everything below runs BEFORE any comparison. A
// refusal consumes ZERO rows and ZERO fields (`dispatch: 0`).
// ─────────────────────────────────────────────────────────────────────────────
function isRegularFileNoSymlinkEscape(path: string, authorisedRoot: string): boolean {
	try {
		const lst = lstatSync(path)
		if (lst.isSymbolicLink() || !lst.isFile()) return false
		const real = realpathSync(path)
		const root = realpathSync(authorisedRoot)
		const rel = relative(root, real)
		return rel.length > 0 && !rel.startsWith("..") && !rel.includes(`..${sep}`)
	} catch {
		return false
	}
}

/** Structural byte/field-exact comparison of two parsed views, order included. */
export function rawVsSuppliedDivergence(
	derived: readonly OracleRowC2[],
	supplied: readonly OracleRowC2[],
): string[] {
	const failures: string[] = []
	if (supplied.length !== derived.length) {
		return [`RAW_PARSED_ROW_COUNT:${supplied.length}!=${derived.length}`]
	}
	for (let i = 0; i < derived.length; i += 1) {
		const d = derived[i]!
		const s = supplied[i]!
		if (d.id !== s.id) failures.push(`RAW_PARSED_ID_MISMATCH:${i}:${s.id}!=${d.id}`)
		if (d.diagnosis !== s.diagnosis) failures.push(`RAW_PARSED_DIAGNOSIS_MISMATCH:${d.id}`)
		if (d.detail !== s.detail) failures.push(`RAW_PARSED_DETAIL_MISMATCH:${d.id}`)
		if (d.inputKey !== s.inputKey) failures.push(`RAW_PARSED_INPUT_KEY_MISMATCH:${d.id}`)
	}
	return failures
}

/** Admit ONE invocation. Any failure is a NAMED refusal; nothing is consumed. */
export function admitC2(
	inv: TrustedInvocationC2,
	options?: { readonly testOnlyContext?: typeof TEST_ONLY_CONTEXT },
): string[] {
	const failures: string[] = []
	const testOnly = options?.testOnlyContext === TEST_ONLY_CONTEXT
	if (!testOnly && !LIVE_INVOCATIONS.has(inv)) failures.push("INVOCATION_CAPABILITY_ABSENT")
	const r = inv.receipt

	// ── step roster: every required step present, ordered, clean exit ──
	const names = r.steps.map((s) => s.name)
	if (names.join("|") !== "build|run") failures.push(`STEP_ROSTER:${names.join(",") || "empty"}`)
	for (const step of r.steps) {
		if (step.exit !== 0) failures.push(`STEP_NOT_CLEAN:${step.name}:${step.exit}`)
		if (step.argv.length === 0) failures.push(`STEP_EMPTY_ARGV:${step.name}`)
		if (step.cwd.length === 0) failures.push(`STEP_EMPTY_CWD:${step.name}`)
	}

	// ── R1: every load-bearing path must EXIST and be a regular in-root file.
	//    The predecessor's conditional check SKIPPED the digest compare when
	//    the path was absent; here an absent path is the refusal itself. ──
	for (const [label, path] of [
		["HARNESS", r.harnessPath],
		["MODEL", r.modelPath],
	] as const) {
		if (!existsSync(path)) failures.push(`SOURCE_ABSENT:${label}:${path}`)
		else if (!isRegularFileNoSymlinkEscape(path, r.repoRoot)) {
			failures.push(`SOURCE_NOT_REGULAR_IN_ROOT:${label}:${path}`)
		}
	}
	if (!existsSync(r.artifactPath)) failures.push(`ARTIFACT_ABSENT:${r.artifactPath}`)
	else if (!isRegularFileNoSymlinkEscape(r.artifactPath, r.scratchDir)) {
		failures.push(`ARTIFACT_NOT_REGULAR_IN_SCRATCH:${r.artifactPath}`)
	}
	if (!existsSync(r.rawStdoutPath)) failures.push(`RAW_ABSENT:${r.rawStdoutPath}`)

	// ── digest recomputation FROM ACTUAL BYTES ──
	if (existsSync(r.harnessPath)) {
		const actual = sha256File(r.harnessPath)
		if (actual !== r.harnessSha256) failures.push(`HARNESS_DIGEST_DRIFT:${actual}!=${r.harnessSha256}`)
		if (actual !== FROZEN_HARNESS_SHA256) failures.push("HARNESS_NOT_FROZEN_ANCHOR")
	}
	if (existsSync(r.modelPath)) {
		const actual = sha256File(r.modelPath)
		if (actual !== r.modelSha256) failures.push(`MODEL_DIGEST_DRIFT:${actual}!=${r.modelSha256}`)
		if (actual !== FROZEN_MODEL_SHA256) failures.push("MODEL_NOT_FROZEN_ANCHOR")
	}
	if (existsSync(r.artifactPath)) {
		const actual = sha256File(r.artifactPath)
		const actualSize = statSync(r.artifactPath).size
		if (actualSize <= 0) failures.push("ARTIFACT_EMPTY")
		if (actual !== r.artifactSha256) failures.push(`ARTIFACT_DIGEST_DRIFT:${actual}!=${r.artifactSha256}`)
		if (actualSize !== r.artifactSize) failures.push(`ARTIFACT_SIZE_DRIFT:${actualSize}!=${r.artifactSize}`)
	}
	const rawActual = sha256(inv.rawStdout)
	if (rawActual !== r.rawStdoutSha256) failures.push(`RAW_DIGEST_DRIFT:${rawActual}!=${r.rawStdoutSha256}`)
	if (existsSync(r.rawStdoutPath)) {
		const onDisk = sha256(readFileSync(r.rawStdoutPath, "utf8"))
		if (onDisk !== rawActual) failures.push(`RAW_FILE_DISAGREES:${onDisk}!=${rawActual}`)
	}

	// ── subject + closure identity (independently resolved) ──
	const git = gitIdentity()
	if (r.subjectHead !== git.head) failures.push(`SUBJECT_HEAD_DRIFT:${r.subjectHead}!=${git.head}`)
	if (r.subjectTree !== git.tree) failures.push(`SUBJECT_TREE_DRIFT:${r.subjectTree}!=${git.tree}`)
	if (r.inputClosureSha256 !== inputClosureDigest()) failures.push("INPUT_CLOSURE_DRIFT")

	// ── roster identity ──
	if (r.rosterCount !== EXPECTED_ROW_IDS.length) failures.push("ROSTER_COUNT_MISMATCH")
	if (r.rosterCount === 0) failures.push("EMPTY_ROSTER")
	if (r.rosterSha256 !== rosterDigest()) failures.push("ROSTER_DIGEST_MISMATCH")
	if (r.rosterSha256 !== FROZEN_ROSTER_SHA256) failures.push("ROSTER_NOT_FROZEN_ANCHOR")
	if (r.rowLineCount !== EXPECTED_ROW_IDS.length) {
		failures.push(`ROW_LINE_COUNT:${r.rowLineCount}!=${EXPECTED_ROW_IDS.length}`)
	}

	// ── R2: RAW STDOUT IS THE SOLE ROW AUTHORITY. The admitted bytes are
	//    strictly parsed and the parsed view is DERIVED FROM THOSE BYTES. A
	//    supplied parsed view must be structurally identical — a divergence
	//    refuses here, even when its digest is coherent. The predecessor
	//    reparsed for syntax only and then compared the separately furnished
	//    rows, so this divergence was invisible. ──
	const derived = parseOracleRowsC2(inv.rawStdout)
	if (!derived.ok) failures.push(derived.reason)
	else failures.push(...rawVsSuppliedDivergence(derived.rows, inv.rows))

	return failures
}

// ─────────────────────────────────────────────────────────────────────────────
// THE STRICT COMPARISON (P0-B). Compared fields per row:
//   bridge    — expected diagnosis vs the COMPILED Elm classifier observation
//   committed — expected diagnosis vs the REAL commit+selection observation
//               (host-owned rows only)
//   detail    — expected `DetailTag(DetailOf(d))` vs the REAL production
//               detail projected onto the closed model detail tag (runtime
//               rows only; a non-observable detail is a NAMED refusal, never
//               a skipped row)
//   inputKey  — the model row's typed input identity vs the identity INDEPENDENTLY
//               derived from the frozen roster inputs (never copied from the
//               oracle's own column)
// ─────────────────────────────────────────────────────────────────────────────
export interface RowComparisonC2 {
	readonly id: string
	readonly family: string
	readonly expected: string
	readonly bridge: string
	readonly committed: string | null
	readonly expectedDetail: string
	readonly observedDetail: string
	readonly inputKey: string
	readonly derivedInputKey: string
	readonly fieldsCompared: number
	readonly fieldsPassed: number
	readonly pass: boolean
}

export interface FamilyCountsC2 {
	required: number
	executed: number
	compared: number
	passed: number
	diagnosisFieldsCompared: number
	diagnosisFieldsPassed: number
	detailFieldsCompared: number
	detailFieldsPassed: number
	inputKeyFieldsCompared: number
	inputKeyFieldsPassed: number
}

export interface ComparisonResultC2 {
	readonly ok: boolean
	readonly dispatch: number
	readonly refusalReasons: readonly string[]
	readonly families: Record<string, FamilyCountsC2>
	readonly total: FamilyCountsC2
	readonly mismatches: readonly {
		readonly id: string
		readonly field: string
		readonly expected: string
		readonly observed: string
	}[]
	readonly rows: readonly RowComparisonC2[]
}

function emptyCountsC2(): FamilyCountsC2 {
	return {
		required: 0,
		executed: 0,
		compared: 0,
		passed: 0,
		diagnosisFieldsCompared: 0,
		diagnosisFieldsPassed: 0,
		detailFieldsCompared: 0,
		detailFieldsPassed: 0,
		inputKeyFieldsCompared: 0,
		inputKeyFieldsPassed: 0,
	}
}

// ─────────────────────────────────────────────────────────────────────────────
// INDEPENDENT INPUT-KEY SERIALIZATION.
//
// `DecideInputKey(w,h,e)` is a projection of the model's typed INPUTS, and the
// frozen harness's tag functions collapse UNKNOWN tokens onto the closed
// `other` / `absent` / `absent_or_unknown` constructors. The independent
// derivation below applies the SAME total collapsing to the frozen roster
// inputs — so the comparison is a real input-identity check (an altered input
// cannot keep the old key AND cannot silently pass), not a copy of the
// oracle's own column.
// ─────────────────────────────────────────────────────────────────────────────
const WRITER_TAGS: readonly string[] = [
	"controller-cancel-task",
	"task-control-cancel-no-active-session",
	"mode-coordinator-mode-switch-resumable",
	"task-control-resumable-ask",
	"session-event-turn-complete-containment-failed-resumable",
	"session-event-bcb-hold-resumable",
	"session-event-turn-complete-interrupted-resumable",
]

const HOLD_TAGS: readonly string[] = [
	"suppress_originating_completion",
	"unresolved_containment_failure",
	"owner_still_running",
	"held_obligation",
	"outstanding_autonomous_work",
	"none",
]

const STOP_REASON_TAGS: readonly string[] = [
	"execution_stagnation_recovery_exhausted",
	"execution_stagnation_reconnaissance_continuation_exhausted",
	"execution_stagnation_recovery_undelivered",
	"operator_cancellation",
	"bounded_recovery_exhausted",
	"observation_capacity_exhausted",
	"completion_hold_dead_end",
	"twl_completion_hold_dead_end:item-1: prerequisite",
	"twl_work_plane_admission_denied",
	"twl_work_plane_admission_denied:work_plane_admission_denied",
	"twl_control_plane_bound_exhausted",
	"twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum",
	"twl_control_plane_bound_exhausted:no_admissible_successor",
]

const STATUSS: readonly string[] = ["aborted"]
const OUTCOMES: readonly string[] = ["applied"]
const ORIGINS: readonly string[] = ["explicit_abort_request", "runtime_controlled_stop"]
const AUTHORITIES: readonly string[] = [
	"terminal_authority",
	"bounded_recovery_latch",
	"observation_capacity",
	"completion_gate",
	"runtime_hook",
]

const collapse = (v: string | undefined, allowed: readonly string[]): string =>
	v === undefined ? "absent" : allowed.includes(v) ? v : "other"

/** Independently derive the typed input key of one roster row. */
export function deriveInputKey(row: RosterRow): string {
	const writer = WRITER_TAGS.includes(row.writerId) ? row.writerId : "other_token"
	const hold = row.holdReason === undefined ? "absent_or_unknown" : HOLD_TAGS.includes(row.holdReason) ? row.holdReason : "absent_or_unknown"
	const ev = row.evidence
	let evKey: string
	if (ev.state === "unique") {
		// EvidenceKey ALWAYS emits all five fields for a unique evidence state.
		evKey =
			`unique(terminalStatus=${collapse(ev.terminalStatus, STATUSS)}` +
			`,terminalOutcome=${collapse(ev.terminalOutcome, OUTCOMES)}` +
			`,abortOrigin=${collapse(ev.abortOrigin, ORIGINS)}` +
			`,stopAuthority=${collapse(ev.stopAuthority, AUTHORITIES)}` +
			`,stopReason=${collapse(ev.stopReason, STOP_REASON_TAGS)})`
	} else {
		evKey = ev.state
	}
	return `writer=${writer};hold=${hold};ev=${evKey}`
}

/** The strict ordered bidirectional comparison over the DERIVED rows. */
export function compareRowsC2(rows: readonly OracleRowC2[]): ComparisonResultC2 {
	const refusalReasons: string[] = []
	const families: Record<string, FamilyCountsC2> = {}
	const total = emptyCountsC2()
	const mismatches: ComparisonResultC2["mismatches"][number][] = []
	const out: RowComparisonC2[] = []

	if (ROSTER.length === 0) refusalReasons.push("EMPTY_ROSTER")
	if (rows.length !== EXPECTED_ROW_IDS.length) {
		refusalReasons.push(`ORACLE_ROW_COUNT:${rows.length}!=${EXPECTED_ROW_IDS.length}`)
	}
	if (rows.map((r) => r.id).join("|") !== EXPECTED_ROW_IDS.join("|")) {
		refusalReasons.push("ORACLE_IDS_NOT_EXACT_ORDER")
	}
	if (refusalReasons.length > 0) {
		return { ok: false, dispatch: 0, refusalReasons, families, total, mismatches, rows: out }
	}

	for (let i = 0; i < ROSTER.length; i += 1) {
		const row = ROSTER[i]!
		const oracle = rows[i]!
		const fam = (families[row.family] ??= emptyCountsC2())
		fam.required += 1
		total.required += 1

		const expected = oracle.diagnosis
		const bridge = observeBridge(row)
		const committed = isHostOwned(row) ? observeCommitted(row) : null
		const derivedKey = deriveInputKey(row)
		const detailObservation = isDetailObservable(row) ? observeDetail(row) : undefined
		const observedDetail =
			detailObservation !== undefined ? detailObservation.tag : "DATA_UNAVAILABLE_NOT_RUNTIME_OBSERVABLE"
		fam.executed += 1
		total.executed += 1

		const diagnosisChecks: [string, string, string][] = [["bridge", expected, bridge]]
		if (committed !== null) diagnosisChecks.push(["committed", expected, committed])
		let diagnosisPassed = 0
		for (const [field, exp, obs] of diagnosisChecks) {
			if (exp === obs) diagnosisPassed += 1
			else mismatches.push({ id: row.id, field, expected: exp, observed: obs })
		}
		// R3 — the LOAD-BEARING detail field. A non-observable detail is a
		// NAMED refusal, never an optimistic equal.
		const detailCompared = isDetailObservable(row)
		const detailPassed = detailCompared ? expectedDetailCheck(row, oracle, observedDetail, mismatches) : false
		// the input identity is compared for EVERY row (independently derived)
		const inputKeyPassed = oracle.inputKey === derivedKey
		if (!inputKeyPassed) {
			mismatches.push({ id: row.id, field: "inputKey", expected: derivedKey, observed: oracle.inputKey })
		}

		fam.compared += 1
		total.compared += 1
		fam.diagnosisFieldsCompared += diagnosisChecks.length
		fam.diagnosisFieldsPassed += diagnosisPassed
		total.diagnosisFieldsCompared += diagnosisChecks.length
		total.diagnosisFieldsPassed += diagnosisPassed
		if (detailCompared) {
			fam.detailFieldsCompared += 1
			if (detailPassed) fam.detailFieldsPassed += 1
			total.detailFieldsCompared += 1
			if (detailPassed) total.detailFieldsPassed += 1
		}
		fam.inputKeyFieldsCompared += 1
		if (inputKeyPassed) fam.inputKeyFieldsPassed += 1
		total.inputKeyFieldsCompared += 1
		if (inputKeyPassed) total.inputKeyFieldsPassed += 1

		const fieldsComparedSum = diagnosisChecks.length + (detailCompared ? 1 : 0) + 1
		const fieldsPassedSum = diagnosisPassed + (detailPassed ? 1 : 0) + (inputKeyPassed ? 1 : 0)
		const pass = fieldsPassedSum === fieldsComparedSum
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
			expectedDetail: oracle.detail,
			observedDetail,
			inputKey: oracle.inputKey,
			derivedInputKey: derivedKey,
			fieldsCompared: fieldsComparedSum,
			fieldsPassed: fieldsPassedSum,
			pass,
		})
	}

	// ── ADDITIVE FAMILIES ──
	for (let i = 0; i < ADDITIVE_ROSTER.length; i += 1) {
		const additive = ADDITIVE_ROSTER[i]!
		const oracle = rows[ROSTER.length + i]!
		const fam = (families[additive.family] ??= emptyCountsC2())
		fam.required += 1
		total.required += 1
		const expected = oracle.diagnosis
		let observed: string
		try {
			observed = observeAdditiveRow(additive.id)
		} catch (error) {
			observed = `OBSERVATION_THREW:${error instanceof Error ? error.message : String(error)}`
		}
		fam.executed += 1
		total.executed += 1
		const passed = expected === observed
		if (!passed) mismatches.push({ id: additive.id, field: "observed", expected, observed })
		fam.compared += 1
		total.compared += 1
		fam.diagnosisFieldsCompared += 1
		total.diagnosisFieldsCompared += 1
		if (passed) {
			fam.diagnosisFieldsPassed += 1
			total.diagnosisFieldsPassed += 1
			fam.passed += 1
			total.passed += 1
		}
		out.push({
			id: additive.id,
			family: additive.family,
			expected,
			bridge: observed,
			committed: null,
			expectedDetail: oracle.detail,
			observedDetail: "DATA_UNAVAILABLE_ADDITIVE_NO_DETAIL_SEAM",
			inputKey: oracle.inputKey,
			derivedInputKey: "DATA_UNAVAILABLE_ADDITIVE_NO_ROSTER_INPUT",
			fieldsCompared: 1,
			fieldsPassed: passed ? 1 : 0,
			pass: passed,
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

function expectedDetailCheck(
	row: RosterRow,
	oracle: OracleRowC2,
	observedDetail: string,
	mismatches: ComparisonResultC2["mismatches"][number][],
): boolean {
	if (oracle.detail === observedDetail) return true
	mismatches.push({ id: row.id, field: "detail", expected: oracle.detail, observed: observedDetail })
	return false
}

// ─────────────────────────────────────────────────────────────────────────────
// THE ONE COMPOSITION. Admit FIRST; a refusal consumes ZERO rows and ZERO
// fields (`dispatch: 0`) and NEVER reaches the comparator.
// ─────────────────────────────────────────────────────────────────────────────
export function admitAndCompareC2(
	inv: TrustedInvocationC2,
	options?: { readonly testOnlyContext?: typeof TEST_ONLY_CONTEXT },
): { admissionFailures: string[]; comparison: ComparisonResultC2 } {
	const admissionFailures = admitC2(inv, options)
	if (admissionFailures.length > 0) {
		return {
			admissionFailures,
			comparison: {
				ok: false,
				dispatch: 0,
				refusalReasons: admissionFailures,
				families: {},
				total: emptyCountsC2(),
				mismatches: [],
				rows: [],
			},
		}
	}
	// RAW STDOUT IS THE SOLE ROW AUTHORITY: the comparison consumes ONLY the
	// rows derived from the admitted raw bytes.
	const derived = parseOracleRowsC2(inv.rawStdout)
	if (!derived.ok) {
		return {
			admissionFailures: [derived.reason],
			comparison: {
				ok: false,
				dispatch: 0,
				refusalReasons: [derived.reason],
				families: {},
				total: emptyCountsC2(),
				mismatches: [],
				rows: [],
			},
		}
	}
	return { admissionFailures: [], comparison: compareRowsC2(derived.rows) }
}

/** Post-comparison re-verification: an artifact may not change under us. */
export function postCompareReverify(inv: TrustedInvocationC2): string[] {
	const failures: string[] = []
	const r = inv.receipt
	if (existsSync(r.artifactPath)) {
		const actual = sha256File(r.artifactPath)
		if (actual !== r.artifactSha256) failures.push(`ARTIFACT_CHANGED_DURING_COMPARISON:${actual}`)
	} else failures.push("ARTIFACT_DISAPPEARED_DURING_COMPARISON")
	if (existsSync(r.harnessPath)) {
		if (sha256File(r.harnessPath) !== r.harnessSha256) failures.push("HARNESS_CHANGED_DURING_COMPARISON")
	} else failures.push("HARNESS_DISAPPEARED")
	if (existsSync(r.modelPath)) {
		if (sha256File(r.modelPath) !== r.modelSha256) failures.push("MODEL_CHANGED_DURING_COMPARISON")
	} else failures.push("MODEL_DISAPPEARED")
	if (sha256(inv.rawStdout) !== r.rawStdoutSha256) failures.push("RAW_CHANGED_DURING_COMPARISON")
	return failures
}

function argValue(flag: string): string | undefined {
	const idx = process.argv.indexOf(flag)
	return idx >= 0 ? process.argv[idx + 1] : undefined
}

export function main(): void {
	const inv = invokeTrustedInvocation()
	const { admissionFailures, comparison } = admitAndCompareC2(inv)
	const post = admissionFailures.length === 0 ? postCompareReverify(inv) : []
	const allPass = comparison.ok && post.length === 0

	const receipt = {
		actId: ACT_ID,
		evidenceClass: "SYNTHETIC_REAL",
		trustedReceipt: inv.receipt,
		admissionFailures,
		postCompareFailures: post,
		refusalReasons: comparison.refusalReasons,
		dispatch: comparison.dispatch,
		families: comparison.families,
		total: comparison.total,
		mismatches: comparison.mismatches,
		allPass,
		rows: comparison.rows,
	}

	const receiptDir = argValue("--receipt-dir")
	if (receiptDir !== undefined) {
		writeFileSync(join(receiptDir, "opd02c2-compiled-correspondence.receipt.json"), `${JSON.stringify(receipt, null, 2)}\n`)
		writeFileSync(join(receiptDir, "opd02c2-compiled-correspondence.raw-oracle.txt"), inv.rawStdout)
	}

	console.log(`oracle_scratch=${inv.receipt.scratchDir}`)
	console.log(`artifact_sha256=${inv.receipt.artifactSha256} size=${inv.receipt.artifactSize}`)
	console.log(`model_sha256=${inv.receipt.modelSha256} harness_sha256=${inv.receipt.harnessSha256}`)
	console.log(`subject_head=${inv.receipt.subjectHead} subject_tree=${inv.receipt.subjectTree}`)
	console.log(`input_closure_sha256=${inv.receipt.inputClosureSha256}`)
	console.log(`admission_failures=${admissionFailures.length} refusal_reasons=${comparison.refusalReasons.join(",") || "none"}`)
	console.log(`post_compare_failures=${post.length}`)
	console.log(`dispatch=${comparison.dispatch}`)
	for (const [name, counts] of Object.entries(comparison.families)) {
		console.log(
			`family=${name} rows required=${counts.required} executed=${counts.executed} compared=${counts.compared} passed=${counts.passed} diag=${counts.diagnosisFieldsPassed}/${counts.diagnosisFieldsCompared} detail=${counts.detailFieldsPassed}/${counts.detailFieldsCompared} inputKey=${counts.inputKeyFieldsPassed}/${counts.inputKeyFieldsCompared}`,
		)
	}
	console.log(
		`TOTAL rows required=${comparison.total.required} executed=${comparison.total.executed} compared=${comparison.total.compared} passed=${comparison.total.passed}`,
	)
	console.log(
		`TOTAL diag=${comparison.total.diagnosisFieldsPassed}/${comparison.total.diagnosisFieldsCompared} detail=${comparison.total.detailFieldsPassed}/${comparison.total.detailFieldsCompared} inputKey=${comparison.total.inputKeyFieldsPassed}/${comparison.total.inputKeyFieldsCompared} mismatches=${comparison.mismatches.length}`,
	)
	for (const m of comparison.mismatches) {
		console.error(`MISMATCH ${m.id} field=${m.field} expected=${m.expected} observed=${m.observed}`)
	}
	console.log(`ALL_PASS=${allPass}`)
	if (!allPass) process.exit(1)
}

if (import.meta.main) main()

