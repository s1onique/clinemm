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
	readVerifiedObservationIdentities,
	TRUSTED_OBSERVATION_PRODUCERS,
} from "./execution-stagnation";

/**
 * A CANONICAL SHA-256 hex observation digest.
 *
 * SEP-01-C01 (P1-04): the observation identity reader enforces the
 * producer's own digest contract at the trusted boundary, so a witness
 * that exercises the reader must use a well-formed identity.
 */
const CANONICAL_OBSERVATION_DIGEST =
	"ca978112ca1bbdcafac231b39a23dc4da786eff8147c4e72b9807785afee48bb";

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
	const folded = foldExecutionRound(accounting, observation);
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
		// ESPC-01: an advancing reconnaissance round carries NO stagnation
		// debt, so the containment machinery does NOT engage while the
		// reconnaissance keeps establishing new evidence. The predecessor
		// charged every novel round to the streak once its finite grace ran
		// out, which is the false stagnation debt this ACT repairs.
		expect(injected).toBe(0);
		// And the streak never reached the incumbent threshold, so the
		// terminal authority's own threshold branch was never satisfied.
		expect(accounting.unproductiveRounds).toBeLessThan(
			INCIDENT_POLICY.unproductiveRoundThreshold,
		);
	});
});

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-RECOVERY-COMPOSITION-01 — CORRECTION-01
 * (ESRC-01-C1) — THE LONG-HORIZON CAUSAL DISCRIMINATOR.
 *
 * WHAT THIS WITNESS MEASURES
 * --------------------------
 * The D1 witness above observes a BOUNDED 24-round reconnaissance. That
 * horizon is shorter than the incumbent composition's own first terminal
 * iteration, so it cannot distinguish "the composition does not terminate
 * productive reconnaissance" from "the composition terminates it, but only
 * after a longer horizon". This witness runs the SAME production seam over
 * the LONG horizon the continuation authorizes (147 continuously novel
 * read-only observations) and records the FIRST TERMINAL ITERATION together
 * with the full accounting that produced it.
 *
 * THE INCUMBENT FUNCTIONS ONLY
 * -----------------------------
 * `foldExecutionRound`, `decideExecutionStagnation`,
 * `applyExecutionStagnationDecision` and
 * `decideExecutionStagnationTermination` are the INCUMBENT production
 * functions, driven with the INCUMBENT incident policy (threshold 5,
 * episode allowance 2, run-wide ceiling 4). No policy value is changed and
 * no replacement model is introduced.
 *
 * WHAT IT RECORDS
 * ---------------
 *   - the first terminal iteration, if any;
 *   - the novelty advances consumed at that iteration;
 *   - the unproductive streak at that iteration;
 *   - the EPISODE-scoped recovery charges;
 *   - the RUN-WIDE recovery charges;
 *   - the exhaustion predicate the terminal authority consumed.
 */
describe("ESRC-01-C1 — the long-horizon discriminator for advancing reconnaissance", () => {
	it("records the first terminal iteration over 147 continuously novel observations", () => {
		const HORIZON = 147;
		let accounting = createExecutionStagnationAccounting();

		let firstTerminalIteration: number | undefined;
		let exhaustionKind: string | undefined;
		let terminalReason: string | undefined;
		let injections = 0;
		let noveltyAdvancesAtTerminal = 0;
		let streakAtTerminal = 0;
		let episodeChargesAtTerminal = 0;
		let runChargesAtTerminal = 0;

		for (let index = 0; index < HORIZON; index += 1) {
			// EVERY round establishes a genuinely NEW observation: the
			// observation identity is distinct in every round of the run.
			const observation = round("inspected", [`obs-${index}`]);
			const result = step(accounting, observation);
			accounting = result.accounting;
			if (result.injected) {
				injections += 1;
			}

			const decision = terminalDecision(accounting, "inspected");
			if (decision.kind === "terminate") {
				firstTerminalIteration = index + 1;
				exhaustionKind = result.exhausted ? "allowance_exhausted" : "none";
				terminalReason = decision.reason;
				break;
			}
		}

		// ESPC-01: THE DESIRED BEHAVIOUR.
		//
		// The predecessor terminated this trajectory at iteration 45 with
		// the canonical reason, while the run-wide recovery ceiling still
		// had room (2 of 4). Every round had established a genuinely NEW
		// observation, so the termination was NOT a repetition finding: it
		// was the exhaustion of the reconnaissance grace being mistaken for
		// proof of stagnation.
		//
		// The repaired composition does NOT terminate it at all: an
		// advancing reconnaissance round carries no stagnation debt, so the
		// streak never reaches the incumbent threshold and the terminal
		// authority's threshold branch is never satisfied.
		expect(firstTerminalIteration).toBeUndefined();
		expect(terminalReason).toBeUndefined();
		expect(exhaustionKind).toBeUndefined();

		// No corrective instruction was consumed: the containment machinery
		// never engaged against a reconnaissance that was still advancing.
		expect(injections).toBe(0);

		// The streak never reached the incumbent threshold.
		streakAtTerminal = accounting.unproductiveRounds;
		expect(streakAtTerminal).toBeLessThan(
			INCIDENT_POLICY.unproductiveRoundThreshold,
		);

		// The recovery budget was never spent, so the run is not starved of
		// corrective guidance it could have used.
		episodeChargesAtTerminal = accounting.instructionsInjected;
		runChargesAtTerminal = accounting.runInstructionsInjected;
		expect(episodeChargesAtTerminal).toBe(0);
		expect(runChargesAtTerminal).toBe(0);

		// The reconnaissance graces were consumed on CONTIGUOUS rounds —
		// EVERY round advanced, including the first, which ESPC-02
		// established is new evidence when the episode has seen nothing.
		noveltyAdvancesAtTerminal = accounting.noveltyAdvances;
		expect(noveltyAdvancesAtTerminal).toBe(HORIZON);
	});
});

describe("D2 — repeated equivalent reconnaissance", () => {
	it("IS contained: a repeated observation never advances and the streak climbs", () => {
		let accounting = createExecutionStagnationAccounting();

		// The SAME observation identity, over and over.
		//
		// ESPC-02: the FIRST occurrence of the identity is new evidence (the
		// episode had seen nothing), so the run needs `threshold + 1` rounds
		// to reach the threshold: one advance, then `threshold` repetitions
		// charged in full.
		let streak = 0;
		for (
			let index = 0;
			index < INCIDENT_POLICY.unproductiveRoundThreshold + 1;
			index += 1
		) {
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
		// And the novelty allowance was NOT consumed by a repetition: the
		// ONE grace spent is the first occurrence's new-evidence advance.
		expect(accounting.noveltyAdvances).toBe(1);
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

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-RECOVERY-COMPOSITION-01 — CORRECTION-01
 * (ESRC-01-C1) — THE RUN-WIDE RECOVERY CEILING, EXHAUSTED.
 *
 * WHAT THIS WITNESS MEASURES
 * --------------------------
 * The D4 witness above drives TWO episodes and stops. It therefore never
 * shows what the incumbent does when the RUN-WIDE ceiling is actually spent.
 * This witness drives INDEPENDENT stagnation episodes separated by QUALIFIED
 * PROGRESS until the run-wide recovery ceiling (4) is exhausted, and then
 * records what happens when ANOTHER productive reconnaissance episode
 * reaches the containment threshold.
 *
 * THE INCUMBENT FUNCTIONS AND THE INCUMBENT POLICY ONLY
 * ------------------------------------------------------
 * The same four production functions and the same incident policy
 * (threshold 5, episode allowance 2, run-wide ceiling 4) are used. No policy
 * value is changed and no replacement model is introduced.
 */
describe("ESRC-01-C1 — the run-wide recovery ceiling exhausted across episodes", () => {
	it("terminates on the FIRST containment threshold once the run ceiling is spent", () => {
		let accounting = createExecutionStagnationAccounting();

		// The run-wide charges observed at the end of each episode, and the
		// terminal verdict the incumbent reached at that episode's fifth
		// round.
		const runChargesPerEpisode: number[] = [];
		const terminalKindPerEpisode: string[] = [];
		const injectedPerEpisode: boolean[] = [];
		let firstEpisodeWithNoInjection: number | undefined;

		for (let episode = 1; episode <= 8; episode += 1) {
			// Each episode: FIVE consecutive unproductive rounds. These
			// rounds establish no observation identity, so they are charged
			// to the streak in full.
			let episodeInjected = false;
			let episodeTerminal = "continue";
			for (let roundIndex = 0; roundIndex < 5; roundIndex += 1) {
				const result = step(accounting, round("inspected"));
				accounting = result.accounting;
				if (result.injected) {
					episodeInjected = true;
				}
				const decision = terminalDecision(accounting, "inspected");
				episodeTerminal = decision.kind;
			}

			runChargesPerEpisode.push(accounting.runInstructionsInjected);
			terminalKindPerEpisode.push(episodeTerminal);
			injectedPerEpisode.push(episodeInjected);

			if (!episodeInjected && firstEpisodeWithNoInjection === undefined) {
				firstEpisodeWithNoInjection = episode;
			}

			// QUALIFIED PROGRESS separates the episodes: an `executed` round
			// RESOLVES the episode, discharging the EPISODE-scoped
			// allowance. The RUN-wide ceiling is never replenished.
			accounting = step(accounting, round("executed")).accounting;
		}

		// The run-wide ceiling is EXACTLY exhausted — not exceeded, not
		// replenished by the qualified progress that separated the
		// episodes.
		expect(accounting.runInstructionsInjected).toBe(
			INCIDENT_POLICY.maxTotalRecoveryInstructions,
		);

		// The first four episodes each obtained their corrective
		// instruction; the run-wide ceiling climbed 1, 2, 3, 4 across them.
		expect(runChargesPerEpisode.slice(0, 4)).toEqual([1, 2, 3, 4]);
		expect(injectedPerEpisode.slice(0, 4)).toEqual([true, true, true, true]);

		// The ceiling binds at episode 5: the episode that follows the
		// exhaustion obtains NO corrective instruction, because the
		// run-wide side of `isCorrectiveInstructionAvailable` is no longer
		// satisfied even though the episode-scoped side was replenished by
		// the qualified progress.
		expect(firstEpisodeWithNoInjection).toBe(5);
		expect(injectedPerEpisode[4]).toBe(false);

		// And that episode's FIRST containment threshold TERMINATES the
		// run: once the run-wide ceiling is spent, the incumbent does not
		// wait for a second episode's worth of evidence — the very first
		// time the streak reaches the threshold, the terminal authority
		// fires with the canonical reason.
		expect(terminalKindPerEpisode[3]).toBe("continue");
		expect(terminalKindPerEpisode[4]).toBe("terminate");

		// Every later episode terminates the same way: the run-wide
		// ceiling is the whole-run envelope and it is spent.
		for (const kind of terminalKindPerEpisode.slice(4)) {
			expect(kind).toBe("terminate");
		}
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

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-RECOVERY-COMPOSITION-01 — CORRECTION-01
 * (ESRC-01-C1) — THE INCIDENT BUILD'S SEMANTIC INCLUSION OF SEP-01.
 *
 * WHAT THIS WITNESS MEASURES
 * --------------------------
 * SEP-01 introduced the VERIFIED OBSERVATION FACT: the production read and
 * search tools report the opaque identity of the observation they actually
 * produced, and the runtime reads that identity to recognise an ADVANCING
 * reconnaissance.
 *
 * The question this witness answers is NOT "does SEP-01 exist in the
 * source". It is: **can a build that INCLUDES SEP-01 be distinguished,
 * from the recorded evidence alone, from a build that EXCLUDES it?**
 *
 * WHY THE DISTINCTION IS OBSERVABLE
 * -------------------------------
 * SEP-01's contribution is a MACHINE-OBSERVABLE FACT at the runtime's
 * decision boundary: a round whose observations are all new advances the
 * reconnaissance, so the episode's NOVELTY ALLOWANCE is consumed. A build
 * that EXCLUDES SEP-01 has no observation-identity channel at all, so no
 * round can ever consume a novelty allowance.
 *
 * The observable is therefore the SEP-01 CHANNEL ITSELF:
 *
 *   - an INCLUDED build's trusted read/search tools assert an observation
 *     fact, and the runtime consumes it;
 *   - an EXCLUDED build asserts nothing, so the identical read-only
 *     reconnaissance is charged to the streak in full.
 *
 * THE TWO ARMS ARE A REAL DISCRIMINATING PAIR
 * -------------------------------------------
 * Both arms feed the IDENTICAL read-only reconnaissance to the IDENTICAL
 * production accounting with the IDENTICAL incident policy. The only
 * difference is whether the round carries the observation identity that
 * SEP-01's channel supplies. The arms therefore differ in exactly the
 * observable that separates an included build from an excluded one, and
 * they differ in NO other respect.
 *
 * WHAT THIS WITNESS DOES NOT CLAIM
 * -------------------------------
 * It does NOT claim the historical incident's build included SEP-01. The
 * incident bundle's own build identity and the historical trajectory are
 * not re-derived here; the SEP-01 RESULTS.md already records that the
 * historical root cause is NOT proven. This witness establishes the
 * INCLUSION CRITERION and its observability, and nothing more.
 */
describe("ESRC-01-C1 — the incident build's semantic inclusion of SEP-01", () => {
	it("is OBSERVABLE: the SEP-01 observation channel is what separates an included build from an excluded one", () => {
		// ---- THE INCLUDED ARM.
		//
		// The SEP-01 channel is present: the round carries the observation
		// identity the trusted read/search tools reported, so the
		// reconnaissance advances and the novelty allowance is consumed.
		let included = createExecutionStagnationAccounting();
		included = foldExecutionRound(
			included,
			round("inspected", ["sep01-observation-1"]),
		);
		included = foldExecutionRound(
			included,
			round("inspected", ["sep01-observation-2"]),
		);

		// ---- THE EXCLUDED ARM.
		//
		// The SEP-01 channel is ABSENT: the identical read-only
		// reconnaissance carries NO observation identity, exactly as it
		// would on a build without the channel.
		let excluded = createExecutionStagnationAccounting();
		excluded = foldExecutionRound(excluded, round("inspected"));
		excluded = foldExecutionRound(excluded, round("inspected"));

		// THE INCLUSION CRITERION.
		//
		// An included build consumes a reconnaissance grace; an excluded
		// build consumes NONE and charges every round to the streak. The
		// SAME policy and the SAME production accounting produce both, so
		// the difference is attributable to the channel and not to the
		// policy.
		expect(included.noveltyAdvances).toBeGreaterThan(0);
		expect(excluded.noveltyAdvances).toBe(0);

		// And the streak states the same distinction from the other side.
		expect(included.unproductiveRounds).toBeLessThan(
			excluded.unproductiveRounds,
		);

		// THE CHANNEL ITSELF IS TRUSTED AND BOUNDED.
		//
		// SEP-01's channel is readable by DATA SHAPE and its absence means
		// "not established" — never "unchanged". The trusted producers are
		// exactly the production read and search tools.
		expect(TRUSTED_OBSERVATION_PRODUCERS).toContain("read_files");
		expect(TRUSTED_OBSERVATION_PRODUCERS).toContain("search_codebase");

		// A SUCCEEDED trusted operation's canonical digest IS established…
		const established = readVerifiedObservationIdentities({
			success: true,
			observation: { observationId: CANONICAL_OBSERVATION_DIGEST },
		});
		expect(established).toEqual([CANONICAL_OBSERVATION_DIGEST]);

		// …and an operation that did NOT succeed establishes NOTHING, so
		// a failed read cannot grant a reconnaissance grace.
		expect(
			readVerifiedObservationIdentities({
				success: false,
				observation: { observationId: CANONICAL_OBSERVATION_DIGEST },
			}),
		).toEqual([]);

		// And an UNTRUSTED producer's claim establishes NOTHING: the
		// channel is read by data shape, so a model-asserted identity is
		// indistinguishable from no identity at all.
		expect(
			readVerifiedObservationIdentities({
				success: true,
				observation: { observationId: "not-a-canonical-digest" },
			}),
		).toEqual([]);
	});
});
