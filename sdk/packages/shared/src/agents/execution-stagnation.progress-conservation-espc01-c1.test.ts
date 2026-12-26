/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-PROGRESS-CONSERVATION-01 — CORRECTION-01
 * (ESPC-01-C1) — THE FACTUAL / AUTHORITY BOUNDARY.
 *
 * WHAT THIS FILE PROVES
 * ----------------------
 * The committed ESPC-01 subject separated the NEW-EVIDENCE FACT from the
 * novelty allowance in its DOCUMENTATION, but not in its CODE:
 * `observationAdvanced` still answered a SINGLE boolean and short-circuited
 * on the allowance BEFORE the new-evidence comparison was reached. So the
 * allowance's exhaustion silently answered "did this round establish
 * anything new?" with "no", and the round was charged to the stagnation
 * streak exactly as if it had REPEATED what the run had already seen.
 *
 * The fact boundary is therefore still INCORRECT in the committed subject,
 * and this file is the executable witness for the correction.
 *
 * THE THREE CONCERNS, SEPARATED BY CONSTRUCTION
 * ----------------------------------------------
 *   1. THE NEW-EVIDENCE FACT — did this round produce an observation the run
 *      had not seen before? A property of the OBSERVATION.
 *   2. THE CONTINUATION-GRACE ENTITLEMENT — is the run still entitled to a
 *      reconnaissance grace? A property of the run's FINITE budget.
 *   3. THE INDEPENDENT EXECUTION LIMIT — does the streak / episode
 *      allowance / run-scoped ceiling require termination? Owned by the
 *      incumbent recovery machinery, never by the novelty path.
 *
 * THE CLAIM UNDER PROBE
 * ----------------------
 * A trusted observation that establishes novelty is STILL REPORTED as
 * establishing novelty after the continuation allowance is exhausted. The
 * allowance's exhaustion bounds the GRACE; it never erases the FACT.
 *
 * EVERYTHING BELOW IS THE REAL PRODUCTION SEAM
 * -------------------------------------------
 *   - the observations are produced by the REAL trusted observation producer
 *     (`readVerifiedObservationIdentities`) reading the REAL production
 *     envelope shape, so the producer-to-runtime path is exercised rather
 *     than simulated;
 *   - the fold is the REAL `foldExecutionRound`;
 *   - the injection admission is the REAL `decideExecutionStagnation`;
 *   - the recovery transition is the REAL `applyExecutionStagnationDecision`;
 *   - the termination is the REAL `decideExecutionStagnationTermination`.
 *
 * NO MODEL REQUEST, NO NETWORK REQUEST AND NO SEMANTIC ORACLE is involved.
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
	type ExecutionStagnationPolicy,
	type ExecutionStagnationTerminalObservation,
	foldExecutionRound,
	MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
	readVerifiedObservationIdentities,
	remainingReconnaissanceContinuationRounds,
	TRUSTED_OBSERVATION_PRODUCERS,
} from "./execution-stagnation";

/**
 * The PRODUCTION policy (threshold 5 / per-episode 2 / absolute run 4).
 *
 * This is the exact shape the production runtime installs
 * (`PRODUCTION_EXECUTION_STAGNATION_POLICY` in the VS Code session factory).
 */
const PRODUCTION_POLICY: ExecutionStagnationPolicy = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
};

/**
 * A REAL observation producer result, in the production envelope shape.
 *
 * The production read and search tools return one `ToolOperationResult` per
 * operation, each carrying its own `observation: { observationId }` fact. The
 * `observationId` is a plain SHA-256 hex digest, so this helper produces a
 * well-formed digest for the given content.
 */
function producerEnvelope(content: string): unknown {
	let accumulator = 0x811c9dc5;
	for (let index = 0; index < content.length; index += 1) {
		accumulator ^= content.charCodeAt(index);
		accumulator = Math.imul(accumulator, 0x01000193) >>> 0;
	}
	const observationId = accumulator.toString(16).padStart(8, "0").repeat(8);
	return [
		{
			success: true,
			observation: { observationId },
		},
	];
}

/**
 * THE PRODUCER-TO-RUNTIME PATH.
 *
 * A trusted producer's raw result is read by the REAL
 * `readVerifiedObservationIdentities`, exactly as the runtime's
 * `recordVerifiedObservationIdentity` does, and the identities become the
 * round's observation evidence.
 */
function inspectedRoundFromProducer(
	toolName: string,
	content: string,
): ExecutionRoundObservation {
	expect(TRUSTED_OBSERVATION_PRODUCERS).toContain(toolName);
	const identities = readVerifiedObservationIdentities(
		producerEnvelope(content),
	);
	return {
		productivity: "inspected",
		toolNames: [toolName],
		editAttempts: 0,
		successfulEdits: 0,
		observationIds: identities,
	};
}

/** The REAL terminal predicate's observation, built as the runtime builds it. */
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
		exhaustedContinuationRounds: accounting.exhaustedContinuationRounds,
		// The R2 bounded-objective authority is absent in ordinary
		// production, so no intervention remains reachable once R1 is
		// exhausted.
		authorizedInterventionReachable: false,
	};
}

/** The identity the producer reports for the given content. */
function producerIdentity(content: string): string {
	const identity = readVerifiedObservationIdentities(
		producerEnvelope(content),
	)[0];
	expect(identity).toBeDefined();
	return identity;
}

describe("ESPC-01-C1 — the factual / authority boundary", () => {
	it("keeps the NEW-EVIDENCE FACT observable after the continuation grace is exhausted", () => {
		// Drive the run PAST the allowance so the grace is provably
		// exhausted, then observe what the production seam still reports.
		let accounting = createExecutionStagnationAccounting();

		// Seed the episode's evidence reference so a later observation is
		// comparable against something the run has already seen.
		accounting = foldExecutionRound(
			accounting,
			inspectedRoundFromProducer("read_files", "seed"),
		);

		// Advance until the allowance is spent. Each round carries a
		// genuinely NEW observation, so each one is a real advance while
		// the grace lasts.
		let gracesGranted = 0;
		for (
			let index = 0;
			index < MAX_RECONNAISSANCE_CONTINUATION_ROUNDS;
			index++
		) {
			const before = accounting;
			accounting = foldExecutionRound(
				accounting,
				inspectedRoundFromProducer("read_files", `advance-${index}`),
			);
			if (accounting.noveltyAdvances > before.noveltyAdvances) {
				gracesGranted += 1;
			}
		}

		// THE ALLOWANCE IS EXHAUSTED.
		expect(accounting.noveltyAdvances).toBeGreaterThanOrEqual(
			MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
		);
		expect(gracesGranted).toBeGreaterThan(0);

		// THE TELEMETRY AGREES WITH THE EFFECTIVE BOUND.
		//
		// The remaining-allowance telemetry is a DERIVED read of the same
		// counter the entitlement reads, so it must report exactly zero
		// once the bound is spent.
		expect(
			remainingReconnaissanceContinuationRounds(accounting, PRODUCTION_POLICY),
		).toBe(0);

		// THE CORRECTION: a genuinely NEW observation is STILL NEW.
		//
		// The predecessor short-circuited here and reported "not advanced",
		// which charged the round to the streak as if it had REPEATED what
		// the run had already seen. The new-evidence fact must survive.
		const newIdentity = producerIdentity("new-after-exhaustion");
		expect(accounting.seenObservationIds).not.toContain(newIdentity);

		const afterExhaustion = foldExecutionRound(
			accounting,
			inspectedRoundFromProducer("search_codebase", "new-after-exhaustion"),
		);

		// THE NEW-EVIDENCE FACT IS OBSERVABLE.
		//
		// The identity was ABSENT from the episode's evidence before the
		// fold and PRESENT after it: the round established something the
		// run had not seen. The allowance's exhaustion did not erase that
		// fact, and it did not turn new evidence into a repetition.
		expect(afterExhaustion.seenObservationIds).toContain(newIdentity);

		// THE GRACE IS GONE: the counter did NOT advance, because the
		// continuation entitlement was exhausted. The two concerns are
		// separated, so one can hold while the other does not.
		expect(afterExhaustion.noveltyAdvances).toBe(accounting.noveltyAdvances);
		expect(
			remainingReconnaissanceContinuationRounds(
				afterExhaustion,
				PRODUCTION_POLICY,
			),
		).toBe(0);

		// THE INDEPENDENT EXECUTION LIMIT IS UNTOUCHED.
		//
		// The run-scoped ceiling and the episode allowance are conserved
		// across the ungraced fold: the novelty path never grants an
		// authority and never consumes one.
		expect(afterExhaustion.runInstructionsInjected).toBe(
			accounting.runInstructionsInjected,
		);
		expect(afterExhaustion.instructionsInjected).toBe(
			accounting.instructionsInjected,
		);
	});

	it("distinguishes CONTINUATION-BUDGET EXHAUSTION from OBSERVED REPETITION", () => {
		let accounting = createExecutionStagnationAccounting();
		accounting = foldExecutionRound(
			accounting,
			inspectedRoundFromProducer("read_files", "seed"),
		);
		// The MOST RECENT advance's identity is retained in the episode's
		// BOUNDED evidence window (MAX_RETAINED_OBSERVATION_IDS), so it is
		// still part of "what the run has already seen" when the round that
		// repeats it arrives. An identity older than the window was EVICTED,
		// so it is no longer part of the episode's evidence — the incumbent's
		// documented, bounded-retention behaviour.
		let lastAdvanceContent = "seed";
		for (
			let index = 0;
			index < MAX_RECONNAISSANCE_CONTINUATION_ROUNDS;
			index++
		) {
			lastAdvanceContent = `advance-${index}`;
			accounting = foldExecutionRound(
				accounting,
				inspectedRoundFromProducer("read_files", lastAdvanceContent),
			);
		}

		// THE REPEATED OBSERVATION.
		//
		// The most recent advance's identity is repeated. This is the
		// OBSERVED REPETITION case: the round genuinely re-produced evidence
		// the run had already seen.
		const repeatedIdentity = producerIdentity(lastAdvanceContent);
		const repeated = foldExecutionRound(
			accounting,
			inspectedRoundFromProducer("read_files", lastAdvanceContent),
		);

		// THE NOVEL OBSERVATION, at the same exhausted budget.
		const novelIdentity = producerIdentity("brand-new");
		const novel = foldExecutionRound(
			accounting,
			inspectedRoundFromProducer("read_files", "brand-new"),
		);

		// ACT-CLINEMM-ESPC-03-C1 — SUPERSEDED SEMANTICS NOTE (before/after).
		//
		// BEFORE (ESPC-01-C1): BOTH rounds were charged to the streak, so the
		// NOVEL round and the REPEATED round were indistinguishable in the
		// streak even though only one of them was a non-advancing round.
		//
		// AFTER (ESPC-03-C1 / C02): only the genuine REPEAT is charged. The
		// novel round really did establish something the run had not seen, so
		// it is NOT a non-advancing round: it BREAKS the streak. The
		// continuation bound is still enforced — by the independent
		// `exhaustedContinuationRounds` containment, which is what keeps
		// novel-but-irrelevant activity bounded — and NO grace is charged
		// beyond the finite entitlement.
		expect(repeated.unproductiveRounds).toBe(accounting.unproductiveRounds + 1);
		expect(novel.unproductiveRounds).toBe(0);
		expect(novel.noveltyAdvances).toBe(accounting.noveltyAdvances);
		expect(novel.exhaustedContinuationRounds).toBe(
			accounting.exhaustedContinuationRounds + 1,
		);
		expect(repeated.exhaustedContinuationRounds).toBe(
			accounting.exhaustedContinuationRounds,
		);

		// ...but they are DISTINGUISHABLE, and this is the ACT's
		// requirement that continuation-budget exhaustion must not be
		// confused with observed repetition.
		//
		// THE DISCRIMINATOR IS THE EPISODE'S EVIDENCE.
		//
		// A REPEATED observation is one the run has ALREADY SEEN, so the
		// episode's seen-set already contains it. A NOVEL observation is one
		// the run has NOT seen, so its identity is ABSENT from the seen-set
		// before the fold and PRESENT after it.
		expect(accounting.seenObservationIds).toContain(repeatedIdentity);
		expect(accounting.seenObservationIds).not.toContain(novelIdentity);
		expect(novel.seenObservationIds).toContain(novelIdentity);
	});

	it("contains an ALWAYS-NOVEL trajectory within the independent execution limit", () => {
		// A run that reads UNRELATED content forever: every round's
		// observation is genuinely new, so no digest-based discriminator can
		// separate it from legitimate reconnaissance.
		//
		// The independent execution limit must still terminate it.
		let accounting = createExecutionStagnationAccounting();
		let terminated = false;
		let terminationReason: string | undefined;
		let roundsExecuted = 0;

		const horizon = MAX_RECONNAISSANCE_CONTINUATION_ROUNDS + 200;
		for (let index = 0; index < horizon; index++) {
			roundsExecuted = index + 1;
			accounting = foldExecutionRound(
				accounting,
				inspectedRoundFromProducer("read_files", `irrelevant-${index}`),
			);
			const decision = decideExecutionStagnation(accounting, PRODUCTION_POLICY);
			accounting = applyExecutionStagnationDecision(accounting, decision);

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

		// THE INDEPENDENT EXECUTION LIMIT FIRED.
		expect(terminated).toBe(true);
		// ACT-CLINEMM-ESPC-03-C1 — SUPERSEDED SEMANTICS NOTE (before/after).
		//
		// BEFORE (ESPC-01-C1): an ALWAYS-NOVEL trajectory was terminated
		// under the STAGNATION reason, which asserts consecutive
		// non-advancement — a thing this trajectory never exhibited.
		//
		// AFTER (ESPC-03-C1 / C02): the stop is still bounded and still
		// fires at the incumbent finite limit; it now names the limit that
		// actually binds.
		expect(terminationReason).toBe(
			EXECUTION_STAGNATION_RECONNAISSANCE_EXHAUSTED_REASON,
		);
		expect(terminationReason).toBe(
			"execution_stagnation_reconnaissance_continuation_exhausted",
		);

		// IT IS BOUNDED: the run stopped FAR short of the horizon it was
		// given, so the termination is the bound's own effect.
		expect(roundsExecuted).toBeLessThan(horizon);
	});

	it("keeps a REPEATED observation and a MISSING observation contained", () => {
		let accounting = createExecutionStagnationAccounting();
		accounting = foldExecutionRound(
			accounting,
			inspectedRoundFromProducer("read_files", "same"),
		);

		// THE REPEATED OBSERVATION is charged to the streak: the grace is
		// available, but the round established nothing new.
		const repeated = foldExecutionRound(
			accounting,
			inspectedRoundFromProducer("read_files", "same"),
		);
		expect(repeated.unproductiveRounds).toBe(accounting.unproductiveRounds + 1);
		expect(repeated.noveltyAdvances).toBe(accounting.noveltyAdvances);

		// THE MISSING OBSERVATION is charged to the streak too.
		//
		// Absence is "NOT ESTABLISHED" — never "repeated" and never
		// "advanced". A round whose only tool call was NOT a trusted
		// observation producer establishes nothing.
		const missing = foldExecutionRound(accounting, {
			productivity: "inspected",
			toolNames: ["run_commands"],
			editAttempts: 0,
			successfulEdits: 0,
		});
		expect(missing.unproductiveRounds).toBe(accounting.unproductiveRounds + 1);
		expect(missing.noveltyAdvances).toBe(accounting.noveltyAdvances);
	});
});
