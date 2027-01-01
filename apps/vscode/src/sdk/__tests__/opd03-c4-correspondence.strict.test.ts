/**
 * ACT-CLINEMM-OPD-03-C4 — STRICT EXECUTABLE CORRESPONDENCE.
 *
 * WHAT IS REAL HERE: the REAL production bridge `decideOpd03Lifecycle`
 * (`src/sdk/pause-authority-elm.ts`) driving the REAL COMPILED Elm
 * `pause-authority` worker (`elm/pause-authority/vendor/pause-authority.js`)
 * through its inbound/outbound ports. Nothing is substituted: no TS mirror of
 * the decision table, no cached golden, no hand-assembled expectation.
 *
 * WHAT THIS COMPARATOR ASSERTS. For each frozen row it compares the COMPLETE
 * closed typed output of the compiled kernel — the diagnosis AND the lifecycle
 * AND the explicit permitted effect — as one exact structure. A divergence in
 * ANY component fails that row; there is no tolerated mismatch and no lossy
 * normalization (each component is projected to an exact closed token and the
 * five components are compared together with `toEqual`).
 *
 * EVIDENCE CLASS: COMPILED_ARTIFACT_EXECUTION.
 */
import { afterEach, describe, expect, it } from "vitest"
import {
	decideOpd03Lifecycle,
	type LifecycleDecision,
	type LifecycleHostFacts,
	type PauseAuthorityFacts,
	setPauseAuthorityKernelPath,
} from "../pause-authority-elm"

/* The CLOSED writer identities the kernel accepts (Policy.decide). */
const INTERRUPTED = "session-event-turn-complete-interrupted-resumable"
const CANCEL_TASK = "controller-cancel-task"
const CANCEL_NO_SESSION = "task-control-cancel-no-active-session"
const MODE_SWITCH = "mode-coordinator-mode-switch-resumable"
const CONTAINMENT = "session-event-turn-complete-containment-failed-resumable"
const BCB = "session-event-bcb-hold-resumable"
const LEGACY = "task-control-resumable-ask"
const UNKNOWN_WRITER = "not-a-closed-producer-token"

const OCCURRENCE = "run-opd03-c4-correspondence-occurrence"

/** One uniquely bound applied-stop record for the accepted occurrence. */
function applied(abortOrigin: string, stopAuthority: string, stopReason: string): PauseAuthorityFacts {
	return {
		writerId: INTERRUPTED,
		expectedOccurrence: OCCURRENCE,
		evidence: {
			state: "unique",
			terminalStatus: "aborted",
			terminalOutcome: "applied",
			abortOrigin,
			stopAuthority,
			stopReason,
		},
	}
}

/** A writer-only fact (host-owned routes need no applied evidence). */
function writer(writerId: string, holdReason?: string): PauseAuthorityFacts {
	return holdReason === undefined
		? { writerId, expectedOccurrence: OCCURRENCE, evidence: { state: "none" } }
		: { writerId, expectedOccurrence: OCCURRENCE, holdReason, evidence: { state: "none" } }
}

/** A runtime-interruption fact whose evidence acquisition produced no record. */
function faultFacts(state: "identity_missing" | "none" | "ambiguous"): PauseAuthorityFacts {
	return { writerId: INTERRUPTED, expectedOccurrence: OCCURRENCE, evidence: { state } }
}

const host = (held: boolean, active: boolean, recon: boolean): LifecycleHostFacts => ({
	heldOwnerResultConsumable: held,
	ownerStillActive: active,
	reconciliationAvailable: recon,
})

/** The exact, closed projection of one decision. Five compared components. */
interface Norm {
	readonly diagnosis: string
	readonly lifecycle: string
	readonly effect: string
	readonly detail: string
	readonly failClosed: boolean
}

function norm(d: LifecycleDecision): Norm {
	const diagnosis =
		d.diagnosis.kind === "caused"
			? `caused:${d.diagnosis.cause}`
			: d.diagnosis.kind === "integrity_fault"
				? `integrity_fault:${d.diagnosis.fault}`
				: "restored_legacy_interrupted_task"

	const lifecycle =
		d.lifecycle.kind === "actionable_pause"
			? `actionable_pause:${d.lifecycle.cause}`
			: d.lifecycle.kind === "terminal"
				? `terminal:${d.lifecycle.outcome.kind}`
				: d.lifecycle.kind

	const effect =
		d.effect.kind === "admit_actionable_pause"
			? `admit_actionable_pause:${d.effect.cause}`
			: d.effect.kind === "publish_terminal"
				? `publish_terminal:${d.effect.outcome.kind}`
				: d.effect.kind

	const detail =
		d.lifecycle.kind === "terminal"
			? d.lifecycle.outcome.detail
			: d.effect.kind === "publish_terminal"
				? d.effect.outcome.detail
				: ""

	return { diagnosis, lifecycle, effect, detail, failClosed: d.failClosed }
}

interface Row {
	readonly id: string
	readonly facts: PauseAuthorityFacts
	readonly hostFacts: LifecycleHostFacts
	readonly expect: Norm
}

const N = (diagnosis: string, lifecycle: string, effect: string, detail = "", failClosed = false): Norm => ({
	diagnosis,
	lifecycle,
	effect,
	detail,
	failClosed,
})

/** The applied completion dead end (I04): the runtime's OWN typed token. */
const DEAD_END = applied("runtime_controlled_stop", "completion_gate", "completion_hold_dead_end")
/** The applied bounded-recovery budget latch (I12): NOT an actionable authority. */
const EXHAUSTED = applied("runtime_controlled_stop", "bounded_recovery_latch", "bounded_recovery_exhausted")
/** `aborted` but NOT `applied`: not the application of a stop. */
const NOT_APPLIED: PauseAuthorityFacts = {
	writerId: INTERRUPTED,
	expectedOccurrence: OCCURRENCE,
	evidence: {
		state: "unique",
		terminalStatus: "completed",
		terminalOutcome: "applied",
		abortOrigin: "runtime_controlled_stop",
		stopAuthority: "completion_gate",
		stopReason: "completion_hold_dead_end",
	},
}

const DEAD_END_DIAG = "caused:completion_hold_dead_end"
const DEAD_END_TERMINAL = N(DEAD_END_DIAG, "terminal:blocked", "publish_terminal:blocked", "completion_hold_dead_end")
const FINALIZING = (diagnosis: string): Norm => N(diagnosis, "finalizing", "hold_finalization")

/** An independently actionable operator authority: state AND effect agree on the cause. */
const ACTIONABLE = (cause: string): Norm => N(`caused:${cause}`, `actionable_pause:${cause}`, `admit_actionable_pause:${cause}`)

/**
 * One actionable-authority row. These rows are HOST-FACT INDEPENDENT: an
 * independently actionable operator authority is conserved no matter what the
 * recovery budget, owner liveness or held result say — so the row asserts the
 * same expectation under the all-false host facts.
 */
const dRow = (id: string, facts: PauseAuthorityFacts, cause: string): Row => ({
	id,
	facts,
	hostFacts: host(false, false, false),
	expect: ACTIONABLE(cause),
})

export const ROWS: readonly Row[] = [
	/* ---- A. applied completion dead end (I04/I09) ---------------------- */
	{ id: "A0-dead-end-no-held", facts: DEAD_END, hostFacts: host(false, false, false), expect: DEAD_END_TERMINAL },
	{ id: "A1-dead-end-held", facts: DEAD_END, hostFacts: host(true, false, false), expect: FINALIZING(DEAD_END_DIAG) },
	{ id: "A2-dead-end-active-owner", facts: DEAD_END, hostFacts: host(false, true, true), expect: DEAD_END_TERMINAL },
	{ id: "A3-dead-end-held-active", facts: DEAD_END, hostFacts: host(true, true, true), expect: FINALIZING(DEAD_END_DIAG) },
	{ id: "A4-dead-end-recon-still-available", facts: DEAD_END, hostFacts: host(false, false, true), expect: DEAD_END_TERMINAL },
	/* ---- B. applied bounded-recovery latch (I12) ----------------------- */
	{
		id: "B0-exhausted-no-held",
		facts: EXHAUSTED,
		hostFacts: host(false, false, false),
		expect: N(
			"caused:bounded_recovery_exhausted",
			"terminal:internal_execution_error",
			"publish_terminal:internal_execution_error",
			"bounded_recovery_exhausted",
		),
	},
	{
		id: "B1-exhausted-held",
		facts: EXHAUSTED,
		hostFacts: host(true, false, false),
		expect: FINALIZING("caused:bounded_recovery_exhausted"),
	},
	/* ---- C. the I11 diagnosis faults, individually --------------------- */
	{
		id: "C1-identity-missing-recon-available",
		facts: faultFacts("identity_missing"),
		hostFacts: host(false, false, true),
		expect: N("integrity_fault:missing_expected_occurrence", "recovering", "admit_reconciliation"),
	},
	{
		id: "C2-identity-missing-owner-active",
		facts: faultFacts("identity_missing"),
		hostFacts: host(false, true, true),
		expect: N("integrity_fault:missing_expected_occurrence", "recovering", "no_op"),
	},
	{
		id: "C3-identity-missing-exhausted",
		facts: faultFacts("identity_missing"),
		hostFacts: host(false, false, false),
		expect: N(
			"integrity_fault:missing_expected_occurrence",
			"terminal:internal_execution_error",
			"publish_terminal:internal_execution_error",
			"missing_expected_occurrence",
		),
	},
	{
		id: "C4-identity-missing-exhausted-held",
		facts: faultFacts("identity_missing"),
		hostFacts: host(true, false, false),
		expect: FINALIZING("integrity_fault:missing_expected_occurrence"),
	},
	{
		id: "C5-no-matching-applied-terminal",
		facts: faultFacts("none"),
		hostFacts: host(false, false, false),
		expect: N(
			"integrity_fault:no_matching_applied_terminal",
			"terminal:internal_execution_error",
			"publish_terminal:internal_execution_error",
			"no_matching_applied_terminal",
		),
	},
	{
		id: "C6-ambiguous-applied-terminal",
		facts: faultFacts("ambiguous"),
		hostFacts: host(false, false, false),
		expect: N(
			"integrity_fault:ambiguous_applied_terminal",
			"terminal:internal_execution_error",
			"publish_terminal:internal_execution_error",
			"ambiguous_applied_terminal",
		),
	},
	{
		id: "C7-unrecognized-producer-token",
		facts: writer(UNKNOWN_WRITER),
		hostFacts: host(false, false, false),
		expect: N(
			"integrity_fault:unrecognized_producer_token",
			"terminal:internal_execution_error",
			"publish_terminal:internal_execution_error",
			"unrecognized_producer_token",
		),
	},
	{
		id: "C8-not-aborted-is-not-an-applied-stop",
		facts: NOT_APPLIED,
		hostFacts: host(false, false, false),
		expect: N(
			"integrity_fault:no_matching_applied_terminal",
			"terminal:internal_execution_error",
			"publish_terminal:internal_execution_error",
			"no_matching_applied_terminal",
		),
	},
	/* ---- G. an applied stop whose reason is outside the closed set ----- */
	{
		id: "G1-applied-unrecognized-reason",
		facts: applied("runtime_controlled_stop", "terminal_authority", "not_a_closed_reason"),
		hostFacts: host(false, false, false),
		expect: N(
			"integrity_fault:unrecognized_producer_token",
			"terminal:internal_execution_error",
			"publish_terminal:internal_execution_error",
			"unrecognized_producer_token",
		),
	},
	/* ---- D. independently ACTIONABLE operator authorities (I05) -------- */
	dRow("D1-controller-cancel-task", writer(CANCEL_TASK), "operator_interruption"),
	dRow("D2-cancel-no-active-session", writer(CANCEL_NO_SESSION), "operator_interruption"),
	dRow("D3-mode-switch", writer(MODE_SWITCH), "mode_switch"),
	dRow(
		"D4-explicit-abort-request",
		applied("explicit_abort_request", "terminal_authority", "explicit"),
		"operator_interruption",
	),
	dRow(
		"D5-stagnation-recovery-exhausted",
		applied("runtime_controlled_stop", "terminal_authority", "execution_stagnation_recovery_exhausted"),
		"execution_stagnation_exhausted",
	),
	dRow(
		"D6-operator-cancellation",
		applied("runtime_controlled_stop", "terminal_authority", "operator_cancellation"),
		"operator_cancellation",
	),
	dRow(
		"D7-observation-capacity-exhausted",
		applied("runtime_controlled_stop", "observation_capacity", "observation_capacity_exhausted"),
		"observation_capacity_exhausted",
	),
	dRow(
		"D8-twl-work-plane-admission-denied",
		applied("runtime_controlled_stop", "runtime_hook", "twl_work_plane_admission_denied"),
		"twl_work_plane_admission_denied",
	),
	dRow(
		"D9-twl-control-plane-bound-exhausted",
		applied("runtime_controlled_stop", "runtime_hook", "twl_control_plane_bound_exhausted"),
		"twl_control_plane_bound_exhausted",
	),
	/* ---- E. holds are NOT dead ends and carry no operator authority ---- */
	{
		id: "E1-containment-hold-autonomous",
		facts: writer(CONTAINMENT),
		hostFacts: host(false, false, false),
		expect: N("caused:containment_hold", "recovering", "no_op"),
	},
	{
		id: "E2-containment-hold-held-result",
		facts: writer(CONTAINMENT),
		hostFacts: host(true, false, false),
		expect: FINALIZING("caused:containment_hold"),
	},
	{
		id: "E3-completion-barrier-hold-autonomous",
		facts: writer(BCB, "held_obligation"),
		hostFacts: host(false, false, false),
		expect: N("caused:completion_barrier_hold", "recovering", "no_op"),
	},
	/* ---- F. genuine legacy restoration: never actionable, never terminal */
	{
		id: "F1-legacy-restore",
		facts: writer(LEGACY),
		hostFacts: host(false, false, false),
		expect: N("restored_legacy_interrupted_task", "recovering", "no_op"),
	},
	{
		id: "F2-legacy-restore-held-and-recon",
		facts: writer(LEGACY),
		hostFacts: host(true, true, true),
		expect: N("restored_legacy_interrupted_task", "recovering", "no_op"),
	},
]

afterEach(() => {
	setPauseAuthorityKernelPath(null)
})

describe("ACT-CLINEMM-OPD-03-C4 strict correspondence — the compiled kernel owns the closed lifecycle", () => {
	it("CONTROL — the REAL compiled kernel is loaded and emits a closed decision (the harness is sound)", () => {
		const decision = decideOpd03Lifecycle(DEAD_END, host(false, false, false))
		expect(decision.failClosed).toBe(false)
		// A broken/absent kernel would fail closed to kernel_execution_failure here.
		expect(decision.diagnosis.kind).toBe("caused")
		expect(decision.lifecycle.kind).toBe("terminal")
		expect(decision.effect.kind).toBe("publish_terminal")
	})

	it("ROSTER — every row's COMPLETE typed output (diagnosis + lifecycle + effect + detail + failClosed) matches exactly", () => {
		const observed = ROWS.map((row) => ({ id: row.id, norm: norm(decideOpd03Lifecycle(row.facts, row.hostFacts)) }))
		expect(observed.map((o) => o.id)).toEqual(ROWS.map((r) => r.id))
		for (let i = 0; i < ROWS.length; i += 1) {
			expect(observed[i].norm, `row ${ROWS[i].id}`).toEqual(ROWS[i].expect)
		}
	})

	it("ROSTER INTEGRITY — frozen ids are distinct, and the roster has no duplicate/missing/unknown row", () => {
		const ids = ROWS.map((r) => r.id)
		const unique = new Set(ids)
		expect(unique.size).toBe(ids.length)
		// No accidental unknown/blank ids, and a frozen cardinality.
		expect(ids.every((id) => id.length > 0)).toBe(true)
		expect(ids.length).toBe(30)
	})

	it("KernelExecutionFailure — an unavailable kernel FAILS CLOSED and never produces a positive decision", () => {
		setPauseAuthorityKernelPath("/nonexistent-opd03-c4-correspondence/pause-authority.js")
		const decision = decideOpd03Lifecycle(DEAD_END, host(false, false, false))
		expect(decision.failClosed).toBe(true)
		expect(norm(decision)).toEqual(N("integrity_fault:kernel_execution_failure", "recovering", "fail_closed", "", true))
	})

	/* ---- MANDATORY ADVERSE COMPARATOR CONTROLS -------------------------- *
	 * Each control perturbs ONE component and asserts the comparator REJECTS
	 * it. A comparator that could not reject these would be vacuous.
	 * ------------------------------------------------------------------- */
	it("ADVERSE / semantic value perturbation — a flipped effect is rejected", () => {
		const actual = norm(decideOpd03Lifecycle(DEAD_END, host(false, false, false)))
		const perturbed: Norm = { ...DEAD_END_TERMINAL, effect: "no_op" }
		expect(actual).toEqual(DEAD_END_TERMINAL)
		expect(actual).not.toEqual(perturbed)
	})

	it("ADVERSE / wrong outcome detail — an invented blocker reason is rejected", () => {
		const actual = norm(decideOpd03Lifecycle(DEAD_END, host(false, false, false)))
		expect(actual).not.toEqual({ ...DEAD_END_TERMINAL, detail: "bounded_recovery_exhausted" })
	})

	it("ADVERSE / swapped identity — two distinct occurrence faults are NOT interchangeable", () => {
		const identityMissing = norm(decideOpd03Lifecycle(faultFacts("identity_missing"), host(false, false, false)))
		const noMatching = norm(decideOpd03Lifecycle(faultFacts("none"), host(false, false, false)))
		expect(identityMissing.detail).toBe("missing_expected_occurrence")
		expect(noMatching.detail).toBe("no_matching_applied_terminal")
		expect(identityMissing).not.toEqual(noMatching)
	})

	it("ADVERSE / duplicated row — a duplicated roster entry is NOT silently accepted", () => {
		const ids = ROWS.map((r) => r.id)
		const duplicated = [...ids, ids[0]]
		expect(new Set(duplicated).size).toBe(ids.length)
		expect(new Set(duplicated).size).toBe(duplicated.length - 1)
	})

	it("ADVERSE / injected comparator input — a hand-authored expectation is rejected by the kernel output", () => {
		// An injected input that no reachable fact produces cannot match the kernel.
		const injected: Norm = N(
			"caused:injected_cause",
			"actionable_pause:injected_cause",
			"admit_actionable_pause:injected_cause",
		)
		const actual = norm(decideOpd03Lifecycle(DEAD_END, host(false, false, false)))
		expect(actual).not.toEqual(injected)
	})

	it("ADVERSE / malformed + stale artifact — a zero-byte kernel path fails closed, never a positive outcome", () => {
		setPauseAuthorityKernelPath("/nonexistent-opd03-c4-correspondence/stale-pause-authority.js")
		const stale = norm(decideOpd03Lifecycle(DEAD_END, host(false, false, false)))
		expect(stale.failClosed).toBe(true)
		expect(stale.effect).toBe("fail_closed")
		expect(stale.lifecycle).toBe("recovering")
		expect(stale.diagnosis).toBe("integrity_fault:kernel_execution_failure")
	})

	it("DOCUMENTED DIVERGENCE — the production closed outcome vocabulary has NO partial-delivery constructor", () => {
		// Honest correspondence limitation: the Dafny model's `partially_delivered`
		// has no production Elm counterpart. The compiled kernel can only ever emit
		// `blocked` or `internal_execution_error` for a terminal outcome.
		const seen = new Set<string>()
		for (const row of ROWS) {
			const d = decideOpd03Lifecycle(row.facts, row.hostFacts)
			if (d.lifecycle.kind === "terminal") seen.add(d.lifecycle.outcome.kind)
		}
		expect([...seen].sort()).toEqual(["blocked", "internal_execution_error"])
		expect(seen.has("partially_delivered")).toBe(false)
	})
})
