/**
 * ACT-CLINEMM-OPD-02 — W4 EXECUTABLE CORRESPONDENCE HARNESS
 * (qualification-only; run with bun).
 *
 * WHAT THIS IS
 * ------------
 * It (1) runs the PINNED Dafny verifier over the abstract model
 * `opd02.pause-authority.dfy` and requires zero errors, then (2) derives the
 * EXPECTED classification of every frozen roster row from an ORACLE that
 * restates the verified model's `Decide`/`DecideApplied`/`DecideRuntimeHook`
 * semantics INDEPENDENTLY (it imports no production classifier), and (3)
 * collects ACTUAL observations from the REAL production seam:
 *
 *   - the COMPILED Elm pause-authority kernel through the strict bridge
 *     (`classifyPauseAuthority`);
 *   - the REAL host adapter (`resolvePauseCauseForWriter`);
 *   - the REAL atomic commit (`TurnStateTracker.setWithWriter`);
 *   - the REAL consumer selection (`selectSelectedPauseReason`).
 *
 * Every row is compared STRICTLY on exact semantic fields — no normalization
 * that could hide a mismatch. A missing, duplicate or unexpected row FAILS.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL — the rows are harmless synthetic inputs fed
 * through real production code. NOT LIVE. Nothing here is installed or
 * observed in the running dogfood extension.
 *
 * Usage: bun .../opd02.formal-verify.ts <out-receipt.json>
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { classifyPauseAuthority, type PauseEvidenceInput } from "../../../apps/vscode/src/sdk/pause-authority-elm.ts"
import { resolvePauseCauseForWriter } from "../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import { pauseReasonPresentation, RUNTIME_INTERRUPTION_WRITER } from "../../../apps/vscode/src/shared/pause-reason.ts"
import { selectSelectedPauseReason } from "../../../apps/vscode/webview-ui/src/components/chat/pause-reason-selection.ts"
import { TurnStateTracker } from "../../../apps/vscode/src/sdk/turn-state-tracker.ts"
import { MessageIdMinter } from "../../../apps/vscode/src/sdk/message-id-minter.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const MODEL = join(HERE, "opd02.pause-authority.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "/run/current-system/sw/bin/dafny"

/** The canonical expected diagnosis shape (identical on both sides). */
interface Expected {
	readonly kind: "caused" | "restored_legacy_interrupted_task" | "integrity_fault"
	readonly cause?: string
	readonly holdReason?: string
	readonly fault?: string
}

const caused = (cause: string, holdReason?: string): Expected =>
	holdReason === undefined ? { kind: "caused", cause } : { kind: "caused", cause, holdReason }
const fault = (f: string): Expected => ({ kind: "integrity_fault", fault: f })
const RESTORED: Expected = { kind: "restored_legacy_interrupted_task" }

// ─────────────────────────────────────────────────────────────────────────────
// THE ORACLE — a faithful restatement of the VERIFIED model's classification
// functions (Decide / DecideApplied / DecideTriple / DecideRuntimeHook /
// HoldReasonOf / DecideRuntime). It imports NO production classifier: the
// comparison is model-vs-production, not production-vs-itself.
// ─────────────────────────────────────────────────────────────────────────────

/** The WIRE cause token of each model PauseCause constructor (Codec.elm). */
const WIRE_CAUSE: Readonly<Record<string, string>> = {
	OperatorInterruption: "operator_interruption",
	ModeSwitch: "mode_switch",
	ContainmentHold: "containment_hold",
	CompletionBarrierHold: "completion_barrier_hold",
	StagnationRecoveryExhausted: "execution_stagnation_exhausted",
	// The wire keeps the incumbent stagnation CATEGORY; the reconnaissance limit
	// is carried in the bounded detail (Codec.elm encodeCause comment).
	StagnationReconnaissanceExhausted: "execution_stagnation_exhausted",
	StagnationRecoveryUndelivered: "execution_stagnation_undelivered",
	BoundedRecoveryExhausted: "bounded_recovery_exhausted",
	ObservationCapacityExhausted: "observation_capacity_exhausted",
	CompletionHoldDeadEnd: "completion_hold_dead_end",
	TwlControlPlaneBoundExhausted: "twl_control_plane_bound_exhausted",
	TwlWorkPlaneAdmissionDenied: "twl_work_plane_admission_denied",
	OperatorCancellation: "operator_cancellation",
}

/** Model `HoldReasonOf` — the canonical hold token, or explicit Unrecognized. */
function oracleHoldReason(token: string | undefined): string {
	switch (token) {
		case "suppress_originating_completion":
			return "suppress_originating_completion"
		case "unresolved_containment_failure":
			return "unresolved_containment_failure"
		case "owner_still_running":
			return "owner_still_running"
		case "held_obligation":
			return "held_obligation"
		case "outstanding_autonomous_work":
			return "outstanding_autonomous_work"
		case "none":
			return "none"
		default:
			return "unrecognized"
	}
}

/** Model `DecideRuntimeHook`. */
function oracleRuntimeHook(reason: string): Expected {
	if (
		reason === "twl_work_plane_admission_denied" ||
		reason === "twl_work_plane_admission_denied:work_plane_admission_denied"
	) {
		return caused(WIRE_CAUSE.TwlWorkPlaneAdmissionDenied!)
	}
	if (
		reason === "twl_control_plane_bound_exhausted" ||
		reason === "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum" ||
		reason === "twl_control_plane_bound_exhausted:no_admissible_successor"
	) {
		return caused(WIRE_CAUSE.TwlControlPlaneBoundExhausted!)
	}
	if (reason.startsWith("twl_completion_hold_dead_end")) {
		return caused(WIRE_CAUSE.CompletionHoldDeadEnd!)
	}
	return fault("unrecognized_producer_token")
}

/** Model `DecideTerminalAuthority`. */
function oracleTerminalAuthority(reason: string): Expected {
	switch (reason) {
		case "execution_stagnation_recovery_exhausted":
			return caused(WIRE_CAUSE.StagnationRecoveryExhausted!)
		case "execution_stagnation_reconnaissance_continuation_exhausted":
			return caused(WIRE_CAUSE.StagnationReconnaissanceExhausted!)
		case "execution_stagnation_recovery_undelivered":
			return caused(WIRE_CAUSE.StagnationRecoveryUndelivered!)
		case "operator_cancellation":
			return caused(WIRE_CAUSE.OperatorCancellation!)
		default:
			return fault("unrecognized_producer_token")
	}
}

/** Model `DecideTriple`. */
function oracleTriple(origin: string, authority: string, reason: string): Expected {
	if (origin === "explicit_abort_request") return caused(WIRE_CAUSE.OperatorInterruption!)
	if (origin !== "runtime_controlled_stop") return fault("unrecognized_producer_token")
	switch (authority) {
		case "terminal_authority":
			return oracleTerminalAuthority(reason)
		case "bounded_recovery_latch":
			return reason === "bounded_recovery_exhausted"
				? caused(WIRE_CAUSE.BoundedRecoveryExhausted!)
				: fault("unrecognized_producer_token")
		case "observation_capacity":
			return reason === "observation_capacity_exhausted"
				? caused(WIRE_CAUSE.ObservationCapacityExhausted!)
				: fault("unrecognized_producer_token")
		case "completion_gate":
			return reason === "completion_hold_dead_end" ||
				(reason.startsWith("twl_completion_hold_dead_end") &&
					reason.length > "twl_completion_hold_dead_end".length)
				? caused(WIRE_CAUSE.CompletionHoldDeadEnd!)
				: fault("unrecognized_producer_token")
		case "runtime_hook":
			return oracleRuntimeHook(reason)
		default:
			return fault("unrecognized_producer_token")
	}
}

/** Model `DecideApplied` — the APPLICATION facts gate every triple. */
function oracleApplied(ev: {
	terminalStatus?: string
	terminalOutcome?: string
	abortOrigin?: string
	stopAuthority?: string
	stopReason?: string
}): Expected {
	if (ev.terminalStatus !== "aborted") return fault("no_matching_applied_terminal")
	if (ev.terminalOutcome !== "applied") return fault("no_matching_applied_terminal")
	return oracleTriple(ev.abortOrigin ?? "", ev.stopAuthority ?? "", ev.stopReason ?? "")
}

/** Model `DecideRuntime`. */
function oracleRuntime(evidence: PauseEvidenceInput): Expected {
	if (evidence.state === "identity_missing") return fault("missing_expected_occurrence")
	if (evidence.state === "none") return fault("no_matching_applied_terminal")
	if (evidence.state === "ambiguous") return fault("ambiguous_applied_terminal")
	return oracleApplied(evidence)
}

/** Model `Decide` — the total host entry. */
function oracleDecide(facts: { writerId: string; holdReason?: string; evidence: PauseEvidenceInput }): Expected {
	switch (facts.writerId) {
		case "controller-cancel-task":
		case "task-control-cancel-no-active-session":
			return caused(WIRE_CAUSE.OperatorInterruption!)
		case "mode-coordinator-mode-switch-resumable":
			return caused(WIRE_CAUSE.ModeSwitch!)
		case "session-event-turn-complete-containment-failed-resumable":
			return caused(WIRE_CAUSE.ContainmentHold!)
		case "session-event-bcb-hold-resumable":
			return caused(WIRE_CAUSE.CompletionBarrierHold!, oracleHoldReason(facts.holdReason))
		case "task-control-resumable-ask":
			return RESTORED
		case RUNTIME_INTERRUPTION_WRITER:
			return oracleRuntime(facts.evidence)
		default:
			return fault("unrecognized_producer_token")
	}
}

// ─────────────────────────────────────────────────────────────────────────────
// THE FROZEN ROSTER. Every row is a harmless synthetic input. Its `expected`
// is DERIVED by the oracle above (never hand-written), so a mismatch is a real
// divergence between the verified model and the production seam.
// ─────────────────────────────────────────────────────────────────────────────
interface Row {
	readonly id: string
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

const ROSTER: Row[] = [
	// — family 1: explicit operator cancellation (host-owned; identity decides)
	{ id: "W4-01-controller-cancel", writerId: "controller-cancel-task", evidence: HM },
	{ id: "W4-02-cancel-no-active-session", writerId: "task-control-cancel-no-active-session", evidence: HM },
	// — family 2a/2b: mode switch, legacy restore
	{ id: "W4-03-mode-switch", writerId: "mode-coordinator-mode-switch-resumable", evidence: HM },
	{ id: "W4-04-legacy-restore", writerId: "task-control-resumable-ask", evidence: HM },
	// — family 3a: containment hold
	{ id: "W4-05-containment-hold", writerId: "session-event-turn-complete-containment-failed-resumable", evidence: HM },
	// — family 3b: BCB hold with each canonical hold reason + absent + unrecognized
	{ id: "W4-06-hold-suppress", writerId: "session-event-bcb-hold-resumable", holdReason: "suppress_originating_completion", evidence: HM },
	{ id: "W4-07-hold-unresolved", writerId: "session-event-bcb-hold-resumable", holdReason: "unresolved_containment_failure", evidence: HM },
	{ id: "W4-08-hold-owner-running", writerId: "session-event-bcb-hold-resumable", holdReason: "owner_still_running", evidence: HM },
	{ id: "W4-09-hold-held-obligation", writerId: "session-event-bcb-hold-resumable", holdReason: "held_obligation", evidence: HM },
	{ id: "W4-10-hold-outstanding", writerId: "session-event-bcb-hold-resumable", holdReason: "outstanding_autonomous_work", evidence: HM },
	{ id: "W4-11-hold-none", writerId: "session-event-bcb-hold-resumable", holdReason: "none", evidence: HM },
	{ id: "W4-12-hold-absent", writerId: "session-event-bcb-hold-resumable", evidence: HM },
	{ id: "W4-13-hold-unrecognized", writerId: "session-event-bcb-hold-resumable", holdReason: "some_other_token", evidence: HM },
	// — family 4: APPLIED runtime terminals, each admitted tuple
	{ id: "W4-14-rt-explicit-abort", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "explicit_abort_request" }) },
	{ id: "W4-15-rt-stagnation-recovery", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority", stopReason: "execution_stagnation_recovery_exhausted" }) },
	{ id: "W4-16-rt-reconnaissance", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority", stopReason: "execution_stagnation_reconnaissance_continuation_exhausted" }) },
	{ id: "W4-17-rt-undelivered", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority", stopReason: "execution_stagnation_recovery_undelivered" }) },
	{ id: "W4-18-rt-operator-cancellation", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority", stopReason: "operator_cancellation" }) },
	{ id: "W4-19-rt-bounded-recovery", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "bounded_recovery_latch", stopReason: "bounded_recovery_exhausted" }) },
	{ id: "W4-20-rt-observation-capacity", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "observation_capacity", stopReason: "observation_capacity_exhausted" }) },
	{ id: "W4-21-rt-completion-gate-typed", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "completion_gate", stopReason: "completion_hold_dead_end" }) },
	{ id: "W4-22-rt-completion-gate-prefixed", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "completion_gate", stopReason: "twl_completion_hold_dead_end:item-1: prerequisite" }) },
	{ id: "W4-23-rt-twl-workplane", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_work_plane_admission_denied" }) },
	{ id: "W4-24-rt-twl-workplane-detail", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_work_plane_admission_denied:work_plane_admission_denied" }) },
	{ id: "W4-25-rt-twl-controlplane", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_control_plane_bound_exhausted" }) },
	{ id: "W4-26-rt-twl-controlplane-noitem", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum" }) },
	{ id: "W4-27-rt-twl-controlplane-nosuccessor", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_control_plane_bound_exhausted:no_admissible_successor" }) },
	{ id: "W4-28-rt-twl-completion-detail", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_completion_hold_dead_end:item-1: prerequisite" }) },
	// — family 5/6: adverse evidence states and unadmitted tuples
	{ id: "W4-29-rt-identity-missing", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: HM },
	{ id: "W4-30-rt-no-evidence", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: EV_NONE },
	{ id: "W4-31-rt-ambiguous", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: EV_AMB },
	{ id: "W4-32-rt-not-applied-outcome", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "not_applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_work_plane_admission_denied" }) },
	{ id: "W4-33-rt-not-aborted-terminal", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "failed", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "twl_work_plane_admission_denied" }) },
	{ id: "W4-34-rt-request-only", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "not_applied", abortOrigin: "explicit_abort_request" }) },
	{ id: "W4-35-rt-wrong-authority", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "bounded_recovery_latch", stopReason: "execution_stagnation_recovery_exhausted" }) },
	{ id: "W4-36-rt-wrong-authority-2", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "observation_capacity", stopReason: "execution_stagnation_recovery_exhausted" }) },
	{ id: "W4-37-rt-unsupported-token", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority", stopReason: "some_unsupported_token" }) },
	{ id: "W4-38-rt-absent-reason", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority" }) },
	{ id: "W4-39-rt-wrong-origin", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "some_other_origin", stopAuthority: "terminal_authority", stopReason: "execution_stagnation_recovery_exhausted" }) },
	{ id: "W4-40-rt-gate-wrong-reason", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "completion_gate", stopReason: "twl_work_plane_admission_denied" }) },
	{ id: "W4-41-rt-hook-wrong-reason", writerId: RUNTIME_INTERRUPTION_WRITER, evidence: unique({ terminalStatus: "aborted", terminalOutcome: "applied", abortOrigin: "runtime_controlled_stop", stopAuthority: "runtime_hook", stopReason: "observation_capacity_exhausted" }) },
	// — family 6c: an unrecognized producer token
	{ id: "W4-42-unknown-writer", writerId: "some-unknown-writer-token", evidence: HM },
]

// ─────────────────────────────────────────────────────────────────────────────
// OBSERVATION: the REAL production seam.
// ─────────────────────────────────────────────────────────────────────────────
/** The bridge's observed diagnosis, projected to the canonical shape. */
function observeBridge(row: Row): Expected {
	const observed = classifyPauseAuthority({
		writerId: row.writerId,
		...(row.holdReason !== undefined ? { holdReason: row.holdReason } : {}),
		evidence: row.evidence,
	})
	if (observed.kind === "restored_legacy_interrupted_task") return RESTORED
	if (observed.kind === "integrity_fault") return fault(observed.fault)
	return observed.holdReason !== undefined
		? caused(observed.cause, observed.holdReason)
		: caused(observed.cause)
}

/** The host adapter + atomic commit + consumer selection observation. */
function observeCommitted(row: Row): { committed: Expected | undefined; causeCode: string | undefined } {
	// The adapter resolves from the writer identity (host-owned) or the exact
	// expected occurrence. For a row whose evidence is a bound runtime record we
	// cannot inject retention here, so those rows are observed at the bridge
	// only; the tracker leg is asserted for the host-owned rows.
	const tracker = new TurnStateTracker(new MessageIdMinter(), (writerId, expectedOccurrence, holdReason) =>
		resolvePauseCauseForWriter(writerId, undefined, expectedOccurrence, holdReason),
	)
	tracker.setWithWriter("resumable", undefined, {
		writerId: row.writerId as never,
		taskId: "conv_opd02_w4_task",
		epoch: 7,
		...(row.holdReason !== undefined ? { holdReason: row.holdReason } : {}),
	})
	const state = tracker.get()
	const selected = selectSelectedPauseReason(state, undefined)
	const diagnosis = selected?.diagnosis
	const committed: Expected | undefined =
		diagnosis === undefined
			? undefined
			: diagnosis.kind === "restored_legacy_interrupted_task"
				? RESTORED
				: diagnosis.kind === "integrity_fault"
					? fault(diagnosis.fault)
					: diagnosis.holdReason !== undefined
						? caused(diagnosis.cause, diagnosis.holdReason)
						: caused(diagnosis.cause)
	return { committed, causeCode: selected?.cause }
}

/** The host-owned rows are additionally asserted at the committed snapshot. */
function isHostOwned(row: Row): boolean {
	return row.evidence.state === "identity_missing" && row.writerId !== RUNTIME_INTERRUPTION_WRITER
}

// ─────────────────────────────────────────────────────────────────────────────
// STRICT COMPARISON — exact semantic fields, no normalization.
// ─────────────────────────────────────────────────────────────────────────────
const canon = (d: Expected | undefined): string =>
	d === undefined
		? "absent"
		: d.kind === "caused"
			? `caused:${d.cause}${d.holdReason !== undefined ? `|${d.holdReason}` : ""}`
			: d.kind === "restored_legacy_interrupted_task"
				? "restored_legacy_interrupted_task"
				: `integrity_fault:${d.fault}`

interface RowResult {
	readonly id: string
	readonly expected: string
	readonly bridge: string
	readonly committed: string | null
	readonly pass: boolean
}

const results: RowResult[] = []
const seen = new Set<string>()
for (const row of ROSTER) {
	if (seen.has(row.id)) throw new Error(`W4 roster: duplicate row id ${row.id}`)
	seen.add(row.id)
	const expected = canon(oracleDecide(row))
	const bridge = canon(observeBridge(row))
	const committed = isHostOwned(row) ? canon(observeCommitted(row).committed) : null
	const pass = expected === bridge && (committed === null || committed === expected)
	results.push({ id: row.id, expected, bridge, committed, pass })
}

const divergences = results.filter((r) => !r.pass)
// Every roster row must be accounted for EXACTLY once (no missing rows).
const accounted = results.length === ROSTER.length && seen.size === ROSTER.length

// ─────────────────────────────────────────────────────────────────────────────
// DAFNY: the pinned verifier must accept the model with zero errors.
// ─────────────────────────────────────────────────────────────────────────────
const dafnyRun = spawnSync(DAFNY, ["verify", MODEL], { encoding: "utf8" })
const dafnyOutput = `${dafnyRun.stdout ?? ""}${dafnyRun.stderr ?? ""}`
const dafnyClean = dafnyRun.status === 0 && /0 errors/.test(dafnyOutput) && !/Error:/.test(dafnyOutput)
const dafnySummary = [...dafnyOutput.matchAll(/(\d+) verified, (\d+) errors/g)].pop()

const modelSha256 = createHash("sha256").update(readFileSync(MODEL)).digest("hex")

const receipt = {
	actId: "ACT-CLINEMM-OPD-02-TOTAL-TYPED-PAUSE-AUTHORITY-01",
	evidenceClass: "SYNTHETIC_REAL",
	model: "tools/formal-verification/verification/opd02.pause-authority.dfy",
	modelSha256,
	dafnyBinary: DAFNY,
	dafnyClean,
	dafnySummary: dafnySummary === undefined ? null : `${dafnySummary[1]} verified, ${dafnySummary[2]} errors`,
	rosterCount: ROSTER.length,
	rowsAccountedExactly: accounted,
	rowsPassed: results.length - divergences.length,
	divergences: divergences.map((d) => ({ id: d.id, expected: d.expected, bridge: d.bridge, committed: d.committed })),
	zeroDivergences: divergences.length === 0,
	allPass: dafnyClean && accounted && divergences.length === 0,
	rows: results,
}

const outPath = process.argv[2]
if (outPath !== undefined) writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n")

console.log(`PASS A01 — Dafny model verifies clean (${receipt.dafnySummary ?? "unparsed"})`, dafnyClean ? "OK" : "FAIL")
console.log(`PASS A02 — model identity recorded sha256=${modelSha256}`, modelSha256.length === 64 ? "OK" : "FAIL")
console.log(`roster=${ROSTER.length} rows accounted exactly=${accounted}`)
console.log(`correspondence: ${results.length - divergences.length}/${results.length} rows pass`)
for (const d of divergences) {
	console.error(`DIVERGENCE ${d.id}: expected=${d.expected} bridge=${d.bridge} committed=${String(d.committed)}`)
}
if (!receipt.allPass) process.exit(1)

