/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-RECOVERY-COMPOSITION-01 (W2) —
 * THE PRODUCTION-SEAM DISCRIMINATION WITNESSES.
 *
 * WHAT THIS FILE DOES
 * -------------------
 * It exercises the INCUMBENT production classifier
 * (`foldExecutionRound`), the INCUMBENT production recovery evaluator
 * (`decideExecutionStagnation` + `applyExecutionStagnationDecision`) and
 * the INCUMBENT production terminal authority
 * (`decideExecutionStagnationTermination`) — NOT a replacement model.
 *
 * The eight cases are exactly the eight the ACT names:
 *
 *   D1  Advancing read-only adversarial reconnaissance.
 *   D2  Repeated equivalent reconnaissance.
 *   D3  Distinct commands that add no meaningful evidence.
 *   D4  Multiple independent stagnation episodes separated by qualified
 *       progress.
 *   D5  Continuous stagnation with ineffective recovery.
 *   D6  Repeated superficial mutations intended to evade stagnation
 *       detection.
 *   D7  Exhaustion of the independent execution resource envelope.
 *   D8  Explicit operator stop.
 *
 * THE QUESTION THE FILE ANSWERS
 * -----------------------------
 * Does the incumbent composition TERMINATE PRODUCTIVE long-running
 * reconnaissance prematurely? Each case asserts the incumbent's OWN
 * behaviour, so a divergence from the ACT's expectation shows up as a
 * failing assertion rather than as a narrative.
 *
 * WHAT IS REAL HERE
 * -----------------
 * The real policy constants and the real pure decision functions. The
 * OPERATOR STOP case (D8) is asserted at the policy boundary, because the
 * operator-stop authority is the runtime's, and the incumbent preserves it
 * independently of the stagnation policy.
 */

import { describe, expect, it } from "vitest";
import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	DEFAULT_EXECUTION_STAGNATION_POLICY,
	decideExecutionStagnation,
	decideExecutionStagnationTermination,
	EXECUTION_STAGNATION_TERMINATION_REASON,
	type ExecutionRoundObservation,
	type ExecutionRoundProductivity,
	type ExecutionStagnationAccounting,
	type ExecutionStagnationPolicy,
	foldExecutionRound,
} from "./execution-stagnation";

/**
 * The INCUMBENT production policy shape used by the incident: threshold 5,
 * per-episode allowance 2, absolute run ceiling 4.
 *
 * These are the exact numbers the incident's abort payload reported
 * (`stagnationUnproductiveRoundThreshold: 5`,
 * `stagnationMaxRecoveryInstructions: 2`,
 * `stagnationMaxTotalRecoveryInstructions: 4`).
 */
const INCIDENT_POLICY: ExecutionStagnationPolicy = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
};

function round(
	productivity: ExecutionRoundProductivity,
	observationIds?: readonly string[],
	toolNames: readonly string[] = ["run_commands"],
): ExecutionRoundObservation {
	return {
		productivity,
		toolNames,
		editAttempts: 0,
		successfulEdits: 0,
		...(observationIds !== undefined ? { observationIds } : {}),
	};
}

/**
 * Fold one round and apply the incumbent recovery decision, returning the
 * next accounting plus what the evaluator decided.
 *
 * It also returns the streak AS FOLDED, before the injection is applied.
 * The incumbent injection RESETS the streak, so the post-apply streak is 0
 * and the pre-apply streak is the one that shows how far the run had
 * actually climbed.
 */
function step(
	accounting: ExecutionStagnationAccounting,
	observation: ExecutionRoundObservation,
	policy: ExecutionStagnationPolicy = INCIDENT_POLICY,
): {
	readonly accounting: ExecutionStagnationAccounting;
	readonly injected: boolean;
	readonly exhausted: boolean;
	readonly streakAsFolded: number;
} {
	const folded = foldExecutionRound(accounting, observation, policy);
	const decision = decideExecutionStagnation(folded, policy);
	const applied = applyExecutionStagnationDecision(folded, decision);
	return {
		accounting: applied,
		injected: decision.kind === "inject",
		exhausted: decision.kind === "allowance_exhausted",
		streakAsFolded: folded.unproductiveRounds,
	};
}

/**
 * Ask the incumbent TERMINAL authority whether the run must stop.
 */
function terminalDecision(
	accounting: ExecutionStagnationAccounting,
	roundProductivity: ExecutionRoundProductivity,
	policy: ExecutionStagnationPolicy = INCIDENT_POLICY,
	authorizedInterventionReachable = false,
) {
	return decideExecutionStagnationTermination(
		{
			unproductiveRounds: accounting.unproductiveRounds,
			toolNames: accounting.toolNames,
			editAttempts: accounting.editAttempts,
			roundProductivity,
			recoveryInstructionsInjected: accounting.instructionsInjected,
			runRecoveryInstructionsInjected: accounting.runInstructionsInjected,
			authorizedInterventionReachable,
		},
		policy,
	);
}

describe("D1 — advancing read-only adversarial reconnaissance", () => {
	it("is NOT terminated while the reconnaissance keeps establishing new evidence", () => {
		let accounting = createExecutionStagnationAccounting();

		// 24 rounds of read-only reconnaissance, EVERY round establishing a
		// genuinely new observation. The novelty allowance is finite (the
		// incumbent threshold, 5), so after it is spent the streak starts
		// climbing again — but the run must NOT be terminated while the
		// reconnaissance is still advancing AND the recovery allowance is
		// still available.
		let terminated = false;
		let injected = 0;
		for (let index = 0; index < 24; index += 1) {
			const observation = round("inspected", [`obs-${index}`]);
			const result = step(accounting, observation);
			accounting = result.accounting;
			if (result.injected) {
				injected += 1;
			}
			const decision = terminalDecision(accounting, "inspected");
			if (decision.kind === "terminate") {
				terminated = true;
				break;
			}
		}

		// The run was NOT terminated during genuinely advancing
		// reconnaissance.
		expect(terminated).toBe(false);
		// The bounded novelty allowance was consumed, so the containment
		// machinery DID engage at least once.
		expect(injected).toBeGreaterThan(0);
	});
});

describe("D2 — repeated equivalent reconnaissance", () => {
	it("IS contained: a repeated observation never advances and the streak climbs", () => {
		let accounting = createExecutionStagnationAccounting();

		// The SAME observation identity, over and over.
		let streak = 0;
		for (let index = 0; index < 5; index += 1) {
			const result = step(accounting, round("inspected", ["obs-same"]));
			accounting = result.accounting;
			streak = result.streakAsFolded;
		}

		// The streak climbed to the threshold: a repetition is charged in
		// full, because the observation identity did not change. (The
		// incumbent injection resets the streak, so the streak is read AS
		// FOLDED, before the injection is applied.)
		expect(streak).toBeGreaterThanOrEqual(
			INCIDENT_POLICY.unproductiveRoundThreshold,
		);
		// And the novelty allowance was NOT consumed by a repetition.
		expect(accounting.noveltyAdvances).toBe(0);
	});
});

describe("D3 — distinct commands that add no meaningful evidence", () => {
	it("IS contained: distinct ARGUMENTS without new evidence do not advance", () => {
		let accounting = createExecutionStagnationAccounting();

		// Every round uses a DIFFERENT command identity, but establishes NO
		// observation at all — the arguments differ while the evidence does
		// not.
		let streak = 0;
		for (let index = 0; index < 5; index += 1) {
			const result = step(
				accounting,
				round("inspected", undefined, [`run_commands#${index}`]),
			);
			accounting = result.accounting;
			streak = result.streakAsFolded;
		}

		// Distinct tool arguments did not buy any grace.
		expect(streak).toBeGreaterThanOrEqual(
			INCIDENT_POLICY.unproductiveRoundThreshold,
		);
		expect(accounting.noveltyAdvances).toBe(0);
	});
});

describe("D4 — multiple independent stagnation episodes separated by qualified progress", () => {
	it("replenishes the EPISODE allowance but never the RUN ceiling", () => {
		let accounting = createExecutionStagnationAccounting();

		// Episode 1: the injection fires on the fold that REACHES the
		// threshold (round 5), and the incumbent injection RESETS the
		// streak so a fresh streak is required for the next injection.
		for (let index = 0; index < 4; index += 1) {
			accounting = step(accounting, round("inspected")).accounting;
		}
		const first = step(accounting, round("inspected"));
		expect(first.injected).toBe(true);
		accounting = first.accounting;
		expect(accounting.runInstructionsInjected).toBe(1);
		// The injection reset the streak, so a FRESH streak is required.
		expect(accounting.unproductiveRounds).toBe(0);

		// Qualified progress RESOLVES the episode: the episode allowance is
		// discharged, the run ceiling is NOT.
		accounting = step(accounting, round("executed")).accounting;
		expect(accounting.instructionsInjected).toBe(0);
		expect(accounting.runInstructionsInjected).toBe(1);

		// Episode 2: a fresh episode gets its OWN allowance.
		for (let index = 0; index < 4; index += 1) {
			accounting = step(accounting, round("inspected")).accounting;
		}
		const second = step(accounting, round("inspected"));
		expect(second.injected).toBe(true);
		accounting = second.accounting;
		expect(accounting.runInstructionsInjected).toBe(2);

		// The RUN ceiling is the independent containment envelope: it is
		// never replenished, so it strictly climbs with the episodes.
		expect(accounting.runInstructionsInjected).toBeGreaterThan(
			accounting.instructionsInjected,
		);
	});
});

describe("D5 — continuous stagnation with ineffective recovery", () => {
	it("terminates with the canonical reason once both allowances are spent", () => {
		let accounting = createExecutionStagnationAccounting();

		let decision = terminalDecision(accounting, "inspected");
		for (
			let index = 0;
			index < 60 && decision.kind !== "terminate";
			index += 1
		) {
			accounting = step(accounting, round("inspected")).accounting;
			decision = terminalDecision(accounting, "inspected");
		}

		// The run IS terminated — continuous stagnation is contained.
		expect(decision.kind).toBe("terminate");
		expect(decision.kind === "terminate" ? decision.reason : undefined).toBe(
			EXECUTION_STAGNATION_TERMINATION_REASON,
		);
		// The PER-EPISODE allowance is what bounded this run: with no
		// qualified progress the episode never resolves, so the episode
		// allowance (2) is exhausted before the absolute run ceiling (4)
		// is reached. The evaluator reported `allowance_exhausted` and the
		// terminal authority then terminated.
		expect(accounting.instructionsInjected).toBe(
			INCIDENT_POLICY.maxRecoveryInstructions,
		);
		expect(accounting.runInstructionsInjected).toBeLessThan(
			INCIDENT_POLICY.maxTotalRecoveryInstructions ?? 0,
		);
	});
});

describe("D6 — repeated superficial mutations intended to evade stagnation detection", () => {
	it("does NOT evade: a write that advances nothing is not progress", () => {
		let accounting = createExecutionStagnationAccounting();

		// The host classifier reports the write as `inspected`, because the
		// verified pre/post content comparison established no advance. This
		// is the ESFP-02 host-owned mutation fact.
		let streak = 0;
		for (let index = 0; index < 5; index += 1) {
			const result = step(
				accounting,
				round("inspected", undefined, ["write_to_file"]),
			);
			accounting = result.accounting;
			streak = result.streakAsFolded;
		}

		// The superficial mutations did NOT reset the streak: the streak
		// climbed to the threshold exactly like a read-only inspection.
		expect(streak).toBeGreaterThanOrEqual(
			INCIDENT_POLICY.unproductiveRoundThreshold,
		);
	});
});

describe("D7 — exhaustion of the independent execution resource envelope", () => {
	it("is a SEPARATE authority: the stagnation policy does not grant or deny it", () => {
		// The stagnation policy's terminal authority speaks ONLY about the
		// stagnation condition. A run whose resource envelope is exhausted
		// is governed by the incumbent execution-budget authority (EBQ-01),
		// which is untouched by anything asserted here.
		const accounting = createExecutionStagnationAccounting();
		const decision = terminalDecision(accounting, "executed");

		// A successful execution is progress: the stagnation authority
		// declines to terminate, leaving the resource envelope authority to
		// govern the run.
		expect(decision.kind).toBe("continue");
	});
});

describe("D8 — explicit operator stop", () => {
	it("is preserved independently of the stagnation policy", () => {
		// The stagnation policy is DISABLED for this assertion: an
		// operator stop must not depend on the stagnation mechanism at all.
		const disabledPolicy: ExecutionStagnationPolicy = {
			...INCIDENT_POLICY,
			enabled: false,
		};
		const accounting = createExecutionStagnationAccounting();
		const decision = terminalDecision(accounting, "inspected", disabledPolicy);

		// The stagnation authority does not terminate, and therefore cannot
		// pre-empt or obscure the operator's own stop.
		expect(decision.kind).toBe("continue");
	});
});

describe("the incumbent default policy is the one the incident ran under", () => {
	it("agrees with the incident's effective policy shape", () => {
		expect(DEFAULT_EXECUTION_STAGNATION_POLICY.unproductiveRoundThreshold).toBe(
			5,
		);
		expect(DEFAULT_EXECUTION_STAGNATION_POLICY.maxRecoveryInstructions).toBe(2);
		expect(DEFAULT_EXECUTION_STAGNATION_POLICY.enabled).toBe(true);
	});
});
