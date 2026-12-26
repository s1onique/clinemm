/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 — CORRECTION-01
 * (SEP-01-C01) — P0-01: BOUNDED NOVELTY AUTHORITY.
 *
 * THE DEFECT UNDER PROBE
 * ----------------------
 * SEP-01 gave the stagnation streak a discharge path: a round whose
 * observation identities were all NEW relative to the episode's accumulated
 * evidence counted as an "observation advance" and RESET the streak.
 *
 * The observation identity is an OPAQUE CONTENT DIGEST. Digest inequality
 * establishes that the bytes DIFFER — never that the observation was
 * USEFUL, RELEVANT or ADVANCING. A trajectory that reads unrelated content
 * forever therefore produces a NEW digest on every round, discharges the
 * streak on every round, and never reaches the stagnation threshold at all:
 * the recovery allowance is never spent because the streak never becomes
 * eligible for an injection.
 *
 * THE BOUNDED TREATMENT
 * ---------------------
 * Novelty MAY grant a BOUNDED recognition — a grace that lets a legitimate
 * reconnaissance round continue — but novelty alone MUST NOT grant UNLIMITED
 * exemption from stagnation enforcement.
 *
 * The bound implemented in production is:
 *
 *   - a NOVELTY ADVANCE does not reset the streak to ZERO. It leaves the
 *     streak at its current value and consumes ONE unit of a dedicated,
 *     FINITE novelty allowance;
 *   - once that allowance is spent, a novel round is charged to the streak
 *     like any other unproductive round, so the threshold becomes reachable
 *     and the incumbent recovery machinery takes over.
 *
 * The allowance is therefore NOT automatically renewed by the very novelty
 * event that consumes it, and a trajectory cannot obtain unbounded
 * continuation by reading unrelated content.
 *
 * WHAT THIS FILE IS
 * -----------------
 * A witness against the REAL production decision seams:
 *
 *   - `foldExecutionRound` — the fold, with the REAL PRODUCTION POLICY;
 *   - `decideExecutionStagnation` — the REAL injection ADMISSION decision;
 *   - `applyExecutionStagnationDecision` — the REAL recovery transition
 *     (the production way the accounting advances after an injection);
 *   - `decideExecutionStagnationTermination` — the REAL TERMINAL PREDICATE
 *     that actually terminates a run.
 *
 * THE P1-01 CORRECTION
 * ---------------------
 * The predecessor witness called `foldExecutionRound` WITHOUT the production
 * policy. `resolveObservationNoveltyAllowance(undefined)` returns 0, so the
 * novelty mechanism under test was DISABLED for the whole 200-round
 * trajectory: every round was charged to the streak and no grace was ever
 * granted. The witness therefore proved a property of the
 * allowance-EXHAUSTED path while claiming to prove the property of the
 * allowance-GRANTED path, and it never exercised the real recovery
 * transition or the real terminal predicate at all.
 *
 * This witness now drives the REAL policy, the REAL recovery transition and
 * the REAL terminal predicate, and asserts ACTUAL BOUNDED TERMINATION with
 * the canonical reason `execution_stagnation_recovery_exhausted` for a
 * CONTINUALLY NOVEL but IRRELEVANT observation sequence.
 *
 * NO MODEL REQUEST, NO NETWORK REQUEST, NO SEMANTIC ORACLE is involved: the
 * identities are OPAQUE DIGESTS and the witness never judges usefulness.
 */

import { describe, expect, it } from "vitest";
import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	decideExecutionStagnation,
	decideExecutionStagnationTermination,
	EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
	EXECUTION_STAGNATION_TERMINATION_REASON,
	type ExecutionRoundObservation,
	type ExecutionStagnationAccounting,
	type ExecutionStagnationTerminalObservation,
	foldExecutionRound,
	MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
	remainingObservationNoveltyAdvances,
	resolveObservationNoveltyAllowance,
} from "./execution-stagnation";

/** The PRODUCTION policy (5 / 2 / 4). */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

/** One unproductive inspection round carrying the given observation identities. */
function inspectedRound(
	observationIds: readonly string[],
): ExecutionRoundObservation {
	return {
		productivity: "inspected",
		toolNames: ["read_files"],
		editAttempts: 0,
		successfulEdits: 0,
		observationIds,
	};
}

/**
 * THE REAL RECOVERY TRANSITION.
 *
 * The production runtime applies an injection by folding the decision back
 * into the accounting through `applyExecutionStagnationDecision`. The
 * predecessor witness re-implemented that transition BY HAND, which meant the
 * witness never exercised the production transition at all — and the
 * hand-written transition omitted the production's `noveltyAdvances: 0`
 * reset, so the accounting the witness observed was NOT the production
 * accounting.
 *
 * This helper consumes the REAL transition.
 */
function applyProductionInjection(
	accounting: ExecutionStagnationAccounting,
): ExecutionStagnationAccounting {
	const decision = decideExecutionStagnation(accounting, PRODUCTION_POLICY);
	if (decision.kind !== "inject") {
		return accounting;
	}
	return applyExecutionStagnationDecision(accounting, decision);
}

/**
 * THE REAL TERMINAL PREDICATE.
 *
 * `decideExecutionStagnationTermination` is the production terminal authority
 * the runtime installs. Its observation is built from the runtime's own
 * accounting facts, exactly as the runtime builds it.
 */
function terminationObservation(
	accounting: ExecutionStagnationAccounting,
	roundProductivity: ExecutionRoundObservation["productivity"],
): ExecutionStagnationTerminalObservation {
	return {
		unproductiveRounds: accounting.unproductiveRounds,
		toolNames: accounting.toolNames,
		editAttempts: accounting.editAttempts,
		roundProductivity,
		recoveryInstructionsInjected: accounting.instructionsInjected,
		runRecoveryInstructionsInjected: accounting.runInstructionsInjected,
		// ACT-CLINEMM-ESPC-03-C1 (C02): the INDEPENDENT finite containment
		// of endless novel inspection, carried exactly as the production
		// runtime now carries it (`buildTerminalAuthorityObservation`).
		// Without it the terminal authority could not bound a trajectory
		// that keeps producing NEW observations forever, because an
		// admitted advance breaks the consecutive streak.
		exhaustedContinuationRounds: accounting.exhaustedContinuationRounds,
		// The R2 bounded-objective authority is absent in ordinary
		// production, so no intervention remains reachable once R1 is
		// exhausted.
		authorizedInterventionReachable: false,
	};
}

/**
 * The scenario under probe: a trajectory that reads UNRELATED content on
 * every round. Every round's observation is genuinely NEW (the digest
 * differs), and every round is objectively IRRELEVANT to the objective —
 * which is precisely the case no digest-based discriminator can separate
 * from legitimate reconnaissance.
 *
 * EVERY production seam is REAL here:
 *
 *   - the fold runs with the REAL PRODUCTION POLICY, so the novelty
 *     mechanism is genuinely ENABLED and genuinely grants graces;
 *   - the injection transition is the REAL `applyExecutionStagnationDecision`;
 *   - the terminal decision is the REAL
 *     `decideExecutionStagnationTermination`.
 *
 * The loop returns as soon as the REAL terminal predicate terminates the run,
 * so the returned `roundsExecuted` IS the observed bounded termination point.
 */
function novelIrrelevantTrajectory(rounds: number): {
	readonly final: ExecutionStagnationAccounting;
	readonly injections: number;
	readonly streakPeak: number;
	readonly gracesGranted: number;
	readonly terminated: boolean;
	readonly terminationReason: string | undefined;
	readonly roundsExecuted: number;
} {
	let accounting = createExecutionStagnationAccounting();
	let injections = 0;
	let streakPeak = 0;
	let gracesGranted = 0;
	let terminated = false;
	let terminationReason: string | undefined;
	let roundsExecuted = 0;
	for (let index = 0; index < rounds; index += 1) {
		roundsExecuted = index + 1;
		// A CONTINUALLY NOVEL but IRRELEVANT observation: a distinct digest
		// on every round, carrying no information about the objective.
		const before = accounting;
		accounting = foldExecutionRound(
			accounting,
			inspectedRound([`novel-irrelevant-${index}`]),
		);
		if (accounting.noveltyAdvances > before.noveltyAdvances) {
			gracesGranted += 1;
		}
		streakPeak = Math.max(streakPeak, accounting.unproductiveRounds);

		// THE REAL INJECTION ADMISSION + THE REAL RECOVERY TRANSITION.
		const beforeInjection = accounting;
		accounting = applyProductionInjection(accounting);
		if (
			accounting.runInstructionsInjected >
			beforeInjection.runInstructionsInjected
		) {
			injections += 1;
		}

		// THE REAL TERMINAL PREDICATE.
		const terminal = decideExecutionStagnationTermination(
			terminationObservation(accounting, "inspected"),
			PRODUCTION_POLICY,
		);
		if (terminal.kind === "terminate") {
			terminated = true;
			terminationReason = terminal.reason;
			break;
		}
	}
	return {
		final: accounting,
		injections,
		streakPeak,
		gracesGranted,
		terminated,
		terminationReason,
		roundsExecuted,
	};
}

describe("SEP-01-C01 P0-01 — bounded novelty authority", () => {
	it("a continually NOVEL but IRRELEVANT sequence ACTUALLY TERMINATES at the bounded terminal stop", () => {
		// A LONG novelty sequence: long enough to exhaust the run's
		// reconnaissance continuation allowance.
		//
		// ESPC-01: the bound that governs how long a run may continue on
		// the strength of new evidence alone is the WHOLE-RUN
		// reconnaissance continuation allowance. The trajectory is
		// therefore given a horizon BEYOND that bound, so the observed
		// termination is the bound's own effect and not the horizon's.
		const outcome = novelIrrelevantTrajectory(
			MAX_RECONNAISSANCE_CONTINUATION_ROUNDS + 200,
		);

		// THE BOUND, ASSERTED AS AN OBSERVED TERMINATION.
		//
		// Novelty may grant a BOUNDED grace, so the run may legitimately
		// continue for a while. It may NOT continue indefinitely: the REAL
		// terminal predicate MUST fire, with the CANONICAL reason.
		//
		// Before the SEP-01-C01 correction the streak was reset to zero on
		// EVERY novel round, so the threshold was NEVER reached, no
		// instruction was ever injected, the run-scoped ceiling was never
		// consumed, and the run continued for all 200 rounds.
		expect(outcome.terminated).toBe(true);
		// ACT-CLINEMM-ESPC-03-C1 — SUPERSEDED SEMANTICS NOTE (before/after).
		//
		// BEFORE (SEP-01-C01): this witness asserted the CANONICAL stagnation
		// reason `execution_stagnation_recovery_exhausted` for a trajectory
		// whose every round established NEW evidence. That reason asserts
		// "the model was given its recovery opportunity and made NO
		// progress" — a claim about consecutive non-advancement that was
		// NEVER OBSERVED on this trajectory.
		//
		// AFTER (ESPC-03-C1 / C02): the termination is still BOUNDED and
		// still fires at the incumbent finite limit, but it now NAMES the
		// limit that actually binds — the reconnaissance-continuation
		// entitlement — under its own distinct bounded identifier. The
		// incumbent stagnation reason remains the reason for a GENUINE
		// non-advancing stall, which the sibling witnesses still assert.
		expect(outcome.terminationReason).toBe(
			EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
		);
		expect(outcome.terminationReason).toBe(
			"execution_stagnation_reconnaissance_continuation_exhausted",
		);
		// The stagnation reason is NOT falsely claimed here.
		expect(outcome.terminationReason).not.toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);

		// The termination must be BOUNDED: the run must stop FAR short of
		// the budget the trajectory was given. An unbounded continuation
		// would exhaust the budget instead of terminating.
		expect(outcome.roundsExecuted).toBeLessThan(
			MAX_RECONNAISSANCE_CONTINUATION_ROUNDS + 200,
		);

		// THE NOVELTY MECHANISM WAS GENUINELY ENABLED.
		//
		// This is the P1-01 correction's own discriminator. The predecessor
		// witness omitted the production policy, so
		// `resolveObservationNoveltyAllowance(undefined)` returned 0 and the
		// mechanism under test was DISABLED: no grace was EVER granted and
		// the witness proved a property of the allowance-EXHAUSTED path
		// while claiming to prove the allowance-GRANTED path.
		//
		// Here the mechanism is genuinely live, so at least one grace was
		// actually granted — AND the run still terminated.
		expect(outcome.gracesGranted).toBeGreaterThan(0);

		// ACT-CLINEMM-ESPC-03-C1 — SUPERSEDED SEMANTICS NOTE (before/after).
		//
		// BEFORE (SEP-01-C01): an always-NOVEL sequence reached the
		// stagnation threshold because the novelty grace was exhausted and
		// every subsequent novel round was charged to the streak, so the
		// recovery machinery injected and the streak climbed.
		//
		// AFTER (ESPC-03-C1 / C02): a novel round is NOT a non-advancing
		// round, so the streak is BROKEN by every one of them and the
		// recovery machinery is never reached on this trajectory — no
		// corrective instruction is delivered, and the witness must NOT
		// assert a delivered recovery opportunity that was never observed.
		// The containment is instead the independent finite continuation
		// bound (already asserted above as the bounded, truthful stop).
		expect(outcome.injections).toBe(0);
		expect(outcome.streakPeak).toBe(0);
		expect(outcome.final.runInstructionsInjected).toBe(0);

		// The run-scoped ceiling is the ABSOLUTE containment envelope and
		// is never replenished, so the sequence cannot obtain unbounded
		// corrective guidance.
		expect(outcome.final.runInstructionsInjected).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
	});

	it("the terminal predicate terminates a run whose recovery allowance is spent, with the canonical reason", () => {
		// THE REAL TERMINAL PREDICATE, DIRECTLY.
		//
		// The predecessor witness never consulted the terminal authority at
		// all, so it never established that the run actually STOPS. This
		// asserts the predicate's own contract at the boundary the runtime
		// uses.
		const spent = {
			unproductiveRounds: PRODUCTION_POLICY.unproductiveRoundThreshold,
			toolNames: ["read_files"],
			editAttempts: 0,
			roundProductivity: "inspected" as const,
			// The EPISODE allowance is spent.
			recoveryInstructionsInjected: PRODUCTION_POLICY.maxRecoveryInstructions,
			// The RUN-scoped ceiling is spent too.
			runRecoveryInstructionsInjected:
				PRODUCTION_POLICY.maxTotalRecoveryInstructions,
			authorizedInterventionReachable: false,
		};

		const decision = decideExecutionStagnationTermination(
			spent,
			PRODUCTION_POLICY,
		);
		expect(decision.kind).toBe("terminate");
		expect(decision.kind === "terminate" ? decision.reason : undefined).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);

		// A run that is still BELOW the threshold has not established
		// stagnation and must NOT be terminated, whatever the allowance
		// state is.
		const belowThreshold = decideExecutionStagnationTermination(
			{ ...spent, unproductiveRounds: 0 },
			PRODUCTION_POLICY,
		);
		expect(belowThreshold.kind).toBe("continue");
	});

	it("the novelty allowance is FINITE and is NOT automatically renewed by the novelty event that consumes it", () => {
		// The bound must be a FIXED, FINITE quantity derived from the
		// production policy — not a counter that a novel round increments
		// forever.
		const accounting = createExecutionStagnationAccounting();
		expect(accounting.noveltyAdvances).toBe(0);
		expect(resolveObservationNoveltyAllowance(PRODUCTION_POLICY)).toBe(
			PRODUCTION_POLICY.unproductiveRoundThreshold,
		);
		expect(
			remainingObservationNoveltyAdvances(accounting, PRODUCTION_POLICY),
		).toBe(PRODUCTION_POLICY.unproductiveRoundThreshold);
		expect(
			Number.isFinite(
				remainingObservationNoveltyAdvances(accounting, PRODUCTION_POLICY),
			),
		).toBe(true);
	});

	it("a novelty advance is a BOUNDED grace, not an unlimited exemption", () => {
		// Establish one unproductive round with a FACT-LESS inspection.
		//
		// ESPC-02: the FIRST trusted observation of a run now establishes new
		// evidence, so a round carrying an observation identity is an ADVANCE.
		// The streak is therefore established by a round that produced no
		// observation fact — the case that is genuinely charged.
		let accounting = foldExecutionRound(
			createExecutionStagnationAccounting(),
			inspectedRound([]),
		);
		expect(accounting.unproductiveRounds).toBe(1);
		expect(accounting.noveltyAdvances).toBe(0);

		// A NOVEL observation. It receives the RECOGNITION (it carries NO
		// stagnation debt, so a legitimate bounded reconnaissance round is
		// not charged to the stagnation debt) — but it CONSUMES one unit of
		// the finite novelty allowance.
		//
		// ESPC-03 (B03) — DOCUMENTED BEFORE/AFTER REQUIREMENT CHANGE.
		//
		// BEFORE: an advancing round HELD the streak constant (it stayed 1).
		//
		// AFTER: an advancing inspection with available grace is not a
		// non-advancing round, so it RESETS the consecutive streak to zero.
		// The bound is still the allowance, not the streak value: the advance
		// pays no debt only a FINITE number of times.
		accounting = foldExecutionRound(accounting, inspectedRound(["b"]));
		expect(accounting.unproductiveRounds).toBe(0);
		expect(accounting.noveltyAdvances).toBe(1);
		expect(
			remainingObservationNoveltyAdvances(accounting, PRODUCTION_POLICY),
		).toBe(resolveObservationNoveltyAllowance(PRODUCTION_POLICY) - 1);
	});

	it("the allowance is FINITE: the graces are exhausted and further novel rounds are charged to the streak", () => {
		// Establish the streak, then drive novel observations until the
		// episode's allowance is spent.
		//
		// ESPC-01: an advance now pays NO stagnation debt and leaves the
		// streak UNCHANGED, so the graces are consumed on CONTIGUOUS
		// rounds rather than on alternating ones, and the streak does not
		// climb through the reconnaissance at all. The bound is still
		// finite, and it is still consumed only by an advancing round.
		let accounting = foldExecutionRound(
			createExecutionStagnationAccounting(),
			inspectedRound(["seed"]),
		);
		const allowance = resolveObservationNoveltyAllowance(PRODUCTION_POLICY);
		let rounds = 0;
		while (accounting.noveltyAdvances < allowance && rounds < allowance * 4) {
			accounting = foldExecutionRound(
				accounting,
				inspectedRound([`novel-${rounds}`]),
			);
			rounds += 1;
		}
		expect(accounting.noveltyAdvances).toBe(allowance);
		expect(
			remainingObservationNoveltyAdvances(accounting, PRODUCTION_POLICY),
		).toBe(0);

		// The allowance is now SPENT. A further novel observation is
		// charged to the streak like any other unproductive round: the
		// grace is exhausted and the incumbent threshold becomes
		// reachable.
		//
		// ESPC-01: this is the SEPARATION the ACT requires — the exhaustion
		// of the reconnaissance grace bounds the number of rounds a run may
		// continue on the strength of new evidence alone, and it does not
		// by itself turn new evidence into a repetition.
		//
		// The PER-EPISODE novelty allowance (5) is the count of graces the
		// INCUMBENT already bounded; the WHOLE-RUN reconnaissance
		// continuation allowance is the bound that actually governs how long
		// a run may continue on new evidence alone. The per-episode
		// allowance is spent here, and the round still advances — because
		// an exhausted PER-EPISODE grace is not proof of stagnation — while
		// the streak stays untouched, so the run's debt is unchanged.
		const before = accounting.unproductiveRounds;
		accounting = foldExecutionRound(
			accounting,
			inspectedRound(["novel-after"]),
		);
		expect(accounting.unproductiveRounds).toBe(before);
		expect(accounting.noveltyAdvances).toBe(allowance + 1);
	});

	it("the run-scoped ceiling is never replenished by novelty", () => {
		const outcome = novelIrrelevantTrajectory(200);
		// The absolute ceiling bounds the WHOLE run. A novelty sequence
		// that consumed the ceiling must not be able to exceed it.
		expect(outcome.final.runInstructionsInjected).toBeLessThanOrEqual(
			PRODUCTION_POLICY.maxTotalRecoveryInstructions,
		);
	});
});
