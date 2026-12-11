/**
 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01 (SPM-01) — W1 RED.
 *
 * THE DEFECT THIS WITNESS REPRODUCES
 * ----------------------------------
 * The production policy carries TWO independent recovery bounds: a
 * REPLENISHABLE per-episode allowance (`maxRecoveryInstructions: 2`) and a
 * FINITE, never-replenished run-wide ceiling
 * (`maxTotalRecoveryInstructions: 4`). Qualified progress RESOLVES a recovery
 * episode, so the episode counter returns to zero while the run-wide counter
 * is conserved.
 *
 * Once a trajectory has spent four recovery instructions across episodes that
 * were EACH resolved by accepted progress, the run-wide counter alone refuses
 * every further recovery admission — even though the CURRENT episode has its
 * entire local allowance unused (0 of 2). The same counter independently
 * terminates the run through the terminal evaluator. Three live incidents
 * ended exactly there (`manual-incident-mxh6ymds-1-ba4mdz` at iteration 82,
 * `manual-incident-mxheszsx-1-tv31qk` at iteration 100,
 * `manual-incident-mxhihlde-1-h3e6xr` at iteration 57), each reporting
 * `episode 0/2` and `run 4/4`.
 *
 * WHAT IS EXERCISED — ALL REAL PRODUCTION SEAMS
 * --------------------------------------------
 *   - the accounting transitions are the REAL `foldExecutionRound` and
 *     `applyExecutionStagnationDecision`, so the incident shape is PRODUCED by
 *     the production transitions rather than hand-written;
 *   - the recovery ADMISSION evaluator is the REAL `decideExecutionStagnation`;
 *   - the stagnation TERMINAL evaluator is the REAL
 *     `decideExecutionStagnationTermination`;
 *   - the availability arithmetic is the REAL `isCorrectiveInstructionAvailable`
 *     / `resolveAbsoluteRecoveryCeiling`, the single calculation all three
 *     production consumers share.
 *
 * The terminal observation is built exactly as the runtime builds it
 * (`AgentRuntime.buildTerminalAuthorityObservation()`), so the evaluator
 * receives the facts production actually supplies.
 *
 * NO MODEL REQUEST, NO NETWORK REQUEST AND NO SEMANTIC ORACLE is involved.
 *
 * ATTRIBUTION DISCIPLINE
 * ----------------------
 * The assertions are not "the counters look spent". Each claim is established
 * by an INDEPENDENT DISCRIMINATOR that changes exactly ONE consumed input and
 * observes the returned DECISION change:
 *
 *   - the run-wide ceiling decides the ADMISSION: with the episode counter
 *     fixed at 0 and everything else identical, run 3 admits and run 4 refuses;
 *   - the run-wide ceiling decides the TERMINATION: with the episode counter
 *     fixed at 0 and the productivity verdict fixed at `inspected`, run 3
 *     continues and run 4 terminates.
 *
 * That is what makes the run-wide ceiling — and not the episode authority, the
 * progress classification or the global inference entitlement — the
 * attributable cause.
 */

import { describe, expect, it } from "vitest";
import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	decideExecutionStagnation,
	decideExecutionStagnationTermination,
	EXECUTION_STAGNATION_TERMINATION_REASON,
	type ExecutionRoundObservation,
	type ExecutionStagnationAccounting,
	type ExecutionStagnationContainment,
	type ExecutionStagnationPolicy,
	type ExecutionStagnationTerminalObservation,
	foldExecutionRound,
	isCorrectiveInstructionAvailable,
	resolveAbsoluteRecoveryCeiling,
	resolveRunWideRecoveryAuthorityRetired,
} from "./execution-stagnation";

/**
 * THE PRODUCTION POLICY (5 / 2 / 4, enabled).
 *
 * The exact shape `PRODUCTION_EXECUTION_STAGNATION_POLICY` installs in the
 * VS Code session factory, which hands this object to BOTH the runtime and the
 * terminal authority.
 */
const PRODUCTION_POLICY: ExecutionStagnationPolicy = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
};

/**
 * THE QUALIFIED CONTAINMENT COMPOSITION.
 *
 * The `AgentRuntime` resolves this from effective production facts
 * (`resolveExecutionStagnationContainment()`): a FINITE task-global logical
 * ceiling is actually in force on the task-owned envelope, and the effective
 * tool set carries no delegation tool, so execution is single-agent.
 */
const QUALIFIED_CONTAINMENT: ExecutionStagnationContainment = {
	finiteTaskGlobalLogicalAuthority: true,
	singleAgentExecution: true,
};

/**
 * ONE unproductive round in the production shape.
 *
 * The verdict is `inspected` and it carries NO observation identities, so no
 * reconnaissance grace can apply: the round is charged to the streak exactly
 * as a repeated, evidence-free inspection is charged in production.
 */
function stalledRound(): ExecutionRoundObservation {
	return {
		productivity: "inspected",
		toolNames: ["read_files"],
		editAttempts: 0,
		successfulEdits: 0,
		observationIds: [],
	};
}

/**
 * ONE QUALIFIED PROGRESS round: a successful native edit.
 *
 * `edited` is one of the three verdicts that RESOLVE a recovery episode, so
 * this is what discharges the EPISODE allowance while conserving the run-wide
 * ceiling.
 */
function productiveRound(): ExecutionRoundObservation {
	return {
		productivity: "edited",
		toolNames: ["editor"],
		editAttempts: 1,
		successfulEdits: 1,
		observationIds: [],
	};
}

/**
 * Drive the REAL fold until the unproductive streak reaches the production
 * intervention threshold, then assert that it really did.
 */
function atThreshold(
	accounting: ExecutionStagnationAccounting,
	policy: ExecutionStagnationPolicy,
): ExecutionStagnationAccounting {
	let next = accounting;
	const threshold = Math.max(1, Math.floor(policy.unproductiveRoundThreshold));
	// Fold ONLY until the threshold is reached. A REFUSED admission does not
	// reset the streak, so a caller that keeps folding would overshoot the
	// threshold and stop describing the production decision boundary.
	while (next.unproductiveRounds < threshold) {
		next = foldExecutionRound(next, stalledRound());
	}
	expect(next.unproductiveRounds).toBeGreaterThanOrEqual(threshold);
	return next;
}

/**
 * Spend ONE recovery instruction through the REAL admission decision and the
 * REAL accounting transition, asserting that the admission was GRANTED.
 */
function spendOneRecovery(
	accounting: ExecutionStagnationAccounting,
	policy: ExecutionStagnationPolicy,
): ExecutionStagnationAccounting {
	const atDecisionBoundary = atThreshold(accounting, policy);
	const admission = decideExecutionStagnation(atDecisionBoundary, policy);
	expect(admission.kind).toBe("inject");
	return applyExecutionStagnationDecision(atDecisionBoundary, admission);
}

/**
 * Resolve the current recovery episode with accepted progress.
 *
 * The episode's debt is discharged and the run-wide ceiling is CONSERVED —
 * the exact transition the three live incidents exhibit.
 */
function resolveEpisode(
	accounting: ExecutionStagnationAccounting,
): ExecutionStagnationAccounting {
	return foldExecutionRound(accounting, productiveRound());
}

/**
 * The terminal observation, built EXACTLY as the runtime builds it in
 * `AgentRuntime.buildTerminalAuthorityObservation()`.
 */
function terminationObservation(
	accounting: ExecutionStagnationAccounting,
	roundProductivity: ExecutionRoundObservation["productivity"],
	authorizedInterventionReachable: boolean,
): ExecutionStagnationTerminalObservation {
	return {
		unproductiveRounds: accounting.unproductiveRounds,
		toolNames: accounting.toolNames,
		editAttempts: accounting.editAttempts,
		roundProductivity,
		recoveryInstructionsInjected: accounting.instructionsInjected,
		runRecoveryInstructionsInjected: accounting.runInstructionsInjected,
		authorizedInterventionReachable,
		runId: "run_spm01_witness",
	};
}

/**
 * THE INCIDENT SHAPE, produced entirely by the production transitions.
 *
 * Two recovery episodes each spend BOTH local instructions and are each
 * RESOLVED by accepted progress. The run-wide ceiling therefore reaches its
 * finite limit of FOUR while the current episode is fresh (0 injected), and
 * the current unproductive streak then reaches the intervention threshold.
 */
function incidentAccounting(
	policy: ExecutionStagnationPolicy = PRODUCTION_POLICY,
): ExecutionStagnationAccounting {
	let accounting = createExecutionStagnationAccounting();
	for (let episode = 0; episode < 2; episode += 1) {
		accounting = spendOneRecovery(accounting, policy);
		accounting = spendOneRecovery(accounting, policy);
		accounting = resolveEpisode(accounting);
	}
	return atThreshold(accounting, policy);
}

describe("SPM-01 W1 — the incident shape is reachable through the production transitions", () => {
	it("conserves the run-wide ceiling at 4 while the current episode allowance is UNUSED", () => {
		const policy = PRODUCTION_POLICY;
		const accounting = incidentAccounting(policy);
		const absolute = resolveAbsoluteRecoveryCeiling(policy);

		// THE TWO COUNTERS KEEP THEIR OWN MEANINGS.
		//
		// The run-wide ceiling is ACCURATE and EXHAUSTED: 4 of 4, never
		// replenished by the progress that resolved each episode.
		expect(accounting.runInstructionsInjected).toBe(4);
		expect(accounting.runInstructionsInjected).toBe(absolute);

		// The CURRENT episode is fresh: its entire local allowance is unused,
		// because each earlier episode's debt was discharged by progress.
		expect(accounting.instructionsInjected).toBe(0);
		expect(accounting.instructionsInjected).toBeLessThan(
			policy.maxRecoveryInstructions,
		);

		// The current unproductive streak has reached the intervention
		// threshold, so the recovery authority is genuinely ELIGIBLE.
		expect(accounting.unproductiveRounds).toBe(
			policy.unproductiveRoundThreshold,
		);
	});

	it("shows the run-wide ceiling ALONE decides: one consumed input flips the answer", () => {
		const policy = PRODUCTION_POLICY;
		const accounting = incidentAccounting(policy);

		// The EPISODE authority alone would ADMIT: 0 of 2 local instructions
		// are spent. The run-wide ceiling alone REFUSES: 4 of 4 are spent.
		expect(
			isCorrectiveInstructionAvailable(
				accounting.instructionsInjected,
				accounting.runInstructionsInjected,
				policy.maxRecoveryInstructions,
				resolveAbsoluteRecoveryCeiling(policy),
			),
		).toBe(false);

		// HOLD THE EPISODE COUNTER FIXED AT 0 and move ONLY the run counter one
		// unit back inside its ceiling: the SAME calculation now admits.
		expect(
			isCorrectiveInstructionAvailable(
				accounting.instructionsInjected,
				3,
				policy.maxRecoveryInstructions,
				resolveAbsoluteRecoveryCeiling(policy),
			),
		).toBe(true);
	});

	it("keeps the run-wide ceiling the SOLE influence: the episode bound alone still admits", () => {
		const policy = PRODUCTION_POLICY;
		const accounting = incidentAccounting(policy);

		// The episode bound, read on its own, has room. This rules out the
		// episode authority as the cause of the refusal above.
		expect(accounting.instructionsInjected).toBeLessThan(
			policy.maxRecoveryInstructions,
		);
		// And the streak really has reached the threshold, ruling out the
		// progress classification as the cause.
		expect(accounting.unproductiveRounds).toBeGreaterThanOrEqual(
			policy.unproductiveRoundThreshold,
		);
	});
});

describe("SPM-01 W1 — the REAL recovery admission evaluator, incumbent behaviour", () => {
	it("returns `allowance_exhausted` for the incident inputs", () => {
		const policy = PRODUCTION_POLICY;
		const accounting = incidentAccounting(policy);

		// THE INPUTS ACTUALLY CONSUMED, asserted BEFORE the decision so the
		// decision cannot be explained by anything else.
		expect(accounting.instructionsInjected).toBe(0);
		expect(accounting.runInstructionsInjected).toBe(4);
		expect(accounting.unproductiveRounds).toBe(5);

		const admission = decideExecutionStagnation(accounting, policy);

		// Under the INCUMBENT policy no recovery intervention is possible: the
		// runtime may inject NOTHING, despite a fully unused local allowance.
		expect(admission).toEqual({
			kind: "allowance_exhausted",
			unproductiveRounds: 5,
		});
	});

	it("admits the SAME episode once only the run-wide ceiling has one unit left", () => {
		const policy = PRODUCTION_POLICY;
		const accounting = incidentAccounting(policy);

		// The SAME episode state, with ONLY the run-wide counter moved back
		// inside its ceiling. The admission flips from refusal to `inject`:
		// the independent discriminator for the run-wide ceiling's influence
		// over RECOVERY ADMISSION.
		const insideCeiling: ExecutionStagnationAccounting = {
			...accounting,
			runInstructionsInjected: 3,
		};

		const admission = decideExecutionStagnation(insideCeiling, policy);
		expect(admission.kind).toBe("inject");
	});
});

describe("SPM-01 W1 — the REAL terminal evaluator, incumbent behaviour", () => {
	it("terminates the incident trajectory with the stagnation termination reason", () => {
		const policy = PRODUCTION_POLICY;
		const accounting = incidentAccounting(policy);

		// The current round made no meaningful progress and no authorized
		// intervention is reachable, so only the recovery-spent guard can save
		// the run — and the run-wide ceiling refuses it.
		const observation = terminationObservation(accounting, "inspected", false);

		expect(observation.unproductiveRounds).toBe(5);
		expect(observation.recoveryInstructionsInjected).toBe(0);
		expect(observation.runRecoveryInstructionsInjected).toBe(4);

		const decision = decideExecutionStagnationTermination(observation, policy);

		expect(decision).toEqual({
			kind: "terminate",
			reason: EXECUTION_STAGNATION_TERMINATION_REASON,
		});
	});

	it("continues the SAME observation when only the run-wide counter is inside its ceiling", () => {
		const policy = PRODUCTION_POLICY;
		const accounting = incidentAccounting(policy);

		// EVERY other input is held fixed: the same streak, the same
		// productivity verdict, the same unreachable intervention and the same
		// UNUSED episode allowance. Only the run-wide counter differs.
		const observation = terminationObservation(
			{ ...accounting, runInstructionsInjected: 3 },
			"inspected",
			false,
		);

		expect(observation.recoveryInstructionsInjected).toBe(0);
		expect(observation.runRecoveryInstructionsInjected).toBe(3);

		const decision = decideExecutionStagnationTermination(observation, policy);
		expect(decision).toEqual({ kind: "continue" });
	});
});

/**
 * Spend ONE recovery instruction under an EXPLICIT authority composition.
 *
 * This is the same production transition pair as {@link spendOneRecovery},
 * with the composition the runtime resolves passed through, so each witness
 * below states WHICH authority composition it exercises.
 */
function spendOneRecoveryUnder(
	accounting: ExecutionStagnationAccounting,
	policy: ExecutionStagnationPolicy,
	containment: ExecutionStagnationContainment | undefined,
): { readonly accounting: ExecutionStagnationAccounting; readonly admitted: boolean } {
	const atDecisionBoundary = atThreshold(accounting, policy);
	const admission = decideExecutionStagnation(
		atDecisionBoundary,
		policy,
		containment,
	);
	if (admission.kind !== "inject") {
		return { accounting: atDecisionBoundary, admitted: false };
	}
	return {
		accounting: applyExecutionStagnationDecision(atDecisionBoundary, admission),
		admitted: true,
	};
}

describe("SPM-01 W3-E — the scope predicate is a COMPOSITION, not the presence of an envelope", () => {
	it("retires run-wide authority ONLY when BOTH effective facts hold", () => {
		// Absent composition: the incumbent policy. This is the fail-closed
		// direction every unqualified caller keeps.
		expect(resolveRunWideRecoveryAuthorityRetired(undefined)).toBe(false);
		// A finite global authority WITHOUT single-agent scope: legacy.
		expect(
			resolveRunWideRecoveryAuthorityRetired({
				finiteTaskGlobalLogicalAuthority: true,
				singleAgentExecution: false,
			}),
		).toBe(false);
		// Single-agent scope WITHOUT a finite global authority: legacy. The mere
		// existence of an (unbounded) envelope is NOT containment.
		expect(
			resolveRunWideRecoveryAuthorityRetired({
				finiteTaskGlobalLogicalAuthority: false,
				singleAgentExecution: true,
			}),
		).toBe(false);
		// Both: the migrated composition.
		expect(
			resolveRunWideRecoveryAuthorityRetired(QUALIFIED_CONTAINMENT),
		).toBe(true);
	});

	it("leaves the run-wide ceiling binding for every unqualified composition", () => {
		const policy = PRODUCTION_POLICY;
		const accounting = incidentAccounting(policy);
		const absolute = resolveAbsoluteRecoveryCeiling(policy);

		for (const containment of [
			undefined,
			{ finiteTaskGlobalLogicalAuthority: true, singleAgentExecution: false },
			{ finiteTaskGlobalLogicalAuthority: false, singleAgentExecution: true },
		] as const) {
			// The run-wide ceiling of FOUR remains EFFECTIVE: 4 of 4 refuses.
			expect(
				isCorrectiveInstructionAvailable(
					accounting.instructionsInjected,
					accounting.runInstructionsInjected,
					policy.maxRecoveryInstructions,
					absolute,
					containment,
				),
			).toBe(false);
			// And the admission evaluator still refuses under the same policy.
			expect(
				decideExecutionStagnation(accounting, policy, containment).kind,
			).toBe("allowance_exhausted");
		}
	});
});

describe("SPM-01 W3-B — GENUINE stagnation stays bounded by the EPISODE authority", () => {
	it("admits exactly 2 recoveries in one unresolved episode, then terminates on the episode bound", () => {
		const policy = PRODUCTION_POLICY;
		const absolute = resolveAbsoluteRecoveryCeiling(policy);
		let accounting = createExecutionStagnationAccounting();

		// A trajectory that NEVER makes progress opens NO new episode: the same
		// episode's allowance is spent, and only that allowance bounds it.
		for (let injection = 1; injection <= 2; injection += 1) {
			const spent = spendOneRecoveryUnder(accounting, policy, QUALIFIED_CONTAINMENT);
			expect(spent.admitted).toBe(true);
			accounting = spent.accounting;
			expect(accounting.instructionsInjected).toBe(injection);
		}

		// THE THIRD ATTEMPT IN THE SAME EPISODE IS REFUSED even though the
		// run-wide counter has only reached 2 of its ceiling of 4. The EPISODE
		// authority is therefore the attributable cause, not the retirement.
		const third = spendOneRecoveryUnder(accounting, policy, QUALIFIED_CONTAINMENT);
		expect(third.admitted).toBe(false);
		expect(third.accounting.instructionsInjected).toBe(
			policy.maxRecoveryInstructions,
		);
		expect(third.accounting.runInstructionsInjected).toBeLessThan(absolute);

		const observation = terminationObservation(
			third.accounting,
			"inspected",
			false,
		);
		expect(
			decideExecutionStagnationTermination(
				{ ...observation, containment: QUALIFIED_CONTAINMENT },
				policy,
			),
		).toEqual({
			kind: "terminate",
			reason: EXECUTION_STAGNATION_TERMINATION_REASON,
		});
	});

	it("gives NO infinite recovery within one episode, even under the migrated composition", () => {
		const policy = PRODUCTION_POLICY;
		let accounting = createExecutionStagnationAccounting();
		let admitted = 0;
		for (let attempt = 0; attempt < 10; attempt += 1) {
			const spent = spendOneRecoveryUnder(accounting, policy, QUALIFIED_CONTAINMENT);
			accounting = spent.accounting;
			if (spent.admitted) admitted += 1;
		}
		expect(admitted).toBe(policy.maxRecoveryInstructions);
	});
});

describe("SPM-01 W3-C — repeated RESOLVED episodes exceed the historical ceiling", () => {
	it("keeps the run-wide counter ACCURATE past 4 while the episode allowance resets", () => {
		const policy = PRODUCTION_POLICY;
		let accounting = createExecutionStagnationAccounting();
		const observedRunCounts: number[] = [];

		for (let episode = 0; episode < 3; episode += 1) {
			for (let injection = 0; injection < 2; injection += 1) {
				const spent = spendOneRecoveryUnder(
					accounting,
					policy,
					QUALIFIED_CONTAINMENT,
				);
				expect(spent.admitted).toBe(true);
				accounting = spent.accounting;
				observedRunCounts.push(accounting.runInstructionsInjected);
			}
			// GENUINE PROGRESS resets the EPISODE state ONLY.
			accounting = resolveEpisode(accounting);
			expect(accounting.instructionsInjected).toBe(0);
			expect(accounting.unproductiveRounds).toBe(0);
		}

		// THE HISTORICAL COUNT IS ACCURATE AND EXCEEDS THE LEGACY CEILING: one
		// unit per admitted injection, monotonically, still observable.
		expect(observedRunCounts).toEqual([1, 2, 3, 4, 5, 6]);
		expect(accounting.runInstructionsInjected).toBe(6);
		expect(accounting.runInstructionsInjected).toBeGreaterThan(
			resolveAbsoluteRecoveryCeiling(policy),
		);
	});

	it("conserves global expenditure: the SAME trajectory under the LEGACY composition stops at 4", () => {
		const policy = PRODUCTION_POLICY;
		let legacy = createExecutionStagnationAccounting();
		let admitted = 0;

		for (let episode = 0; episode < 3; episode += 1) {
			for (let injection = 0; injection < 2; injection += 1) {
				const spent = spendOneRecoveryUnder(legacy, policy, undefined);
				legacy = spent.accounting;
				if (spent.admitted) admitted += 1;
			}
			legacy = resolveEpisode(legacy);
		}

		// The incumbent ceiling still binds: FOUR admissions, never more, and
		// the counter equals the number of admissions that actually happened.
		expect(admitted).toBe(resolveAbsoluteRecoveryCeiling(policy));
		expect(legacy.runInstructionsInjected).toBe(admitted);
	});
});

/**
 * The two witnesses below assert the MIGRATED policy at the same production
 * evaluators. The PRECONDITION they encode is the qualified containment scope
 * W0 established from effective production facts:
 *
 *   (A) a FINITE task-global inference entitlement is in force (the task-owned
 *       resource envelope reports a finite logical ceiling), and
 *   (B) execution is single-agent (no delegation tool is reachable).
 *
 * Under (A)+(B) the finite global entitlement — not a retention counter — is
 * the remaining resource authority, so an UNUSED episode-local allowance must
 * still be spendable, and the run-wide counter must remain OBSERVATIONAL.
 *
 * Neither assertion holds against the incumbent seam: with episode 0/2 and
 * run 4/4 the admission refuses and the terminal evaluator terminates. They
 * therefore fail, which is the RED.
 */
describe("SPM-01 W1 — RED: the migrated policy is not yet in force", () => {
	it("RED: recovery admission is refused by run-wide exhaustion although the episode allowance is unused", () => {
		const policy = PRODUCTION_POLICY;
		const accounting = incidentAccounting(policy);

		// THE CAPTURED INPUTS the evaluator consumes.
		expect(accounting.instructionsInjected).toBe(0);
		expect(accounting.runInstructionsInjected).toBe(4);
		expect(accounting.unproductiveRounds).toBe(5);

		const admission = decideExecutionStagnation(
			accounting,
			policy,
			QUALIFIED_CONTAINMENT,
		);

		// TARGET: under qualified finite global containment the episode-local
		// allowance is still spendable, so the recovery IS ADMITTED even though
		// the run-wide counter is exhausted.
		expect(admission).toEqual({
			kind: "inject",
			unproductiveRounds: 5,
			message: expect.any(String),
			toolNames: expect.any(Array),
			editAttempts: 0,
		});
	});

	it("RED: the terminal evaluator terminates by run-wide exhaustion although the episode allowance is unused", () => {
		const policy = PRODUCTION_POLICY;
		const accounting = incidentAccounting(policy);
		const observation = terminationObservation(accounting, "inspected", false);

		// THE CAPTURED INPUTS the evaluator consumes.
		expect(observation.recoveryInstructionsInjected).toBe(0);
		expect(observation.runRecoveryInstructionsInjected).toBe(4);

		const decision = decideExecutionStagnationTermination(
			{ ...observation, containment: QUALIFIED_CONTAINMENT },
			policy,
		);

		// TARGET: the run-wide counter no longer independently TERMINATES under
		// qualified finite global containment, so the run CONTINUES and the
		// untouched episode allowance remains spendable.
		expect(decision).toEqual({ kind: "continue" });
	});
});

