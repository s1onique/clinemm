/**
 * ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01 — W1b.
 *
 * ISOLATED REAL-SEAM RED HARNESS (not part of the default suite).
 *
 * THE OBLIGATION UNDER PROBE (the qualifying contract)
 * ----------------------------------------------------
 * A trusted production observation producer (`search_codebase` /
 * `read_files`) that SUCCEEDS and establishes an observation identity the
 * run has NOT seen before has established NEW EVIDENCE. While the run's
 * finite reconnaissance continuation entitlement is available, that round
 * must not be charged to the stagnation streak.
 *
 * THE INCIDENT'S OWN TRANSITION
 * -----------------------------
 * Stopped run `run_E5xDMJDp`, iteration 6: `search_codebase`, successful,
 * streak recorded 0 -> 1 (CHARGED). It was the run's FIRST trusted
 * observation and the run had seen no observation identity before it.
 *
 * The real production path exercised here:
 *   - `readVerifiedObservationIdentities` reads the REAL producer envelope
 *     shape (a ToolOperationResult array carrying `observation`);
 *   - `foldExecutionRound` is the REAL fold;
 *   - `decideExecutionStagnation` / `applyExecutionStagnationDecision` /
 *     `decideExecutionStagnationTermination` are the REAL recovery and
 *     terminal authorities;
 *   - the PRODUCTION policy (threshold 5 / episode 2 / run ceiling 4).
 *
 * Run: bun <this file>
 */
import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	decideExecutionStagnation,
	decideExecutionStagnationTermination,
	type ExecutionRoundProductivity,
	type ExecutionStagnationAccounting,
	type ExecutionStagnationPolicy,
	foldExecutionRound,
	MAX_RECONNAISSANCE_CONTINUATION_ROUNDS,
	readVerifiedObservationIdentities,
	remainingReconnaissanceContinuationRounds,
} from "../../../sdk/packages/shared/src/agents/execution-stagnation";

const PRODUCTION_POLICY: ExecutionStagnationPolicy = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
};

/** A SHA-256-shaped digest for a synthetic producer observation content. */
function digestFor(content: string): string {
	let accumulator = 0x811c9dc5;
	for (let index = 0; index < content.length; index += 1) {
		accumulator ^= content.charCodeAt(index);
		accumulator = Math.imul(accumulator, 0x01000193) >>> 0;
	}
	return accumulator.toString(16).padStart(8, "0").repeat(8);
}

/** Read a producer identity through the REAL producer-to-runtime reader. */
function producerIdentities(content: string): readonly string[] {
	return readVerifiedObservationIdentities([
		{ success: true, observation: { observationId: digestFor(content) } },
	]);
}

function inspectedRound(
	toolName: string,
	observationIds: readonly string[],
): Parameters<typeof foldExecutionRound>[1] {
	return {
		productivity: "inspected" as ExecutionRoundProductivity,
		toolNames: [toolName],
		editAttempts: 0,
		successfulEdits: 0,
		observationIds,
	};
}

const failures: string[] = [];
function expect(condition: boolean, label: string): void {
	console.log(`${condition ? "PASS" : "FAIL"}  ${label}`);
	if (!condition) failures.push(label);
}

function main(): void {
	// ---- RED-A: THE INCIDENT'S ITERATION-6 SHAPE -------------------------
	//
	// A fresh run. The FIRST trusted observation producer succeeds and
	// establishes an observation identity the run has never seen (the
	// episode's seen-set is empty, so EVERY identity is unseen). The run's
	// continuation entitlement is fully available.
	const fresh = createExecutionStagnationAccounting();
	const firstIdentities = producerIdentities("search-result-at-iteration-6");
	expect(
		firstIdentities.length === 1,
		"RED-A precondition: the real producer reader returned an identity",
	);
	const afterFirst = foldExecutionRound(
		fresh,
		inspectedRound("search_codebase", firstIdentities),
	);
	console.log(
		`RED-A observed: streak ${fresh.unproductiveRounds} -> ${afterFirst.unproductiveRounds}, noveltyAdvances=${afterFirst.noveltyAdvances}, remainingEntitlement=${remainingReconnaissanceContinuationRounds(afterFirst, PRODUCTION_POLICY)}/${MAX_RECONNAISSANCE_CONTINUATION_ROUNDS}`,
	);
	expect(
		afterFirst.unproductiveRounds === fresh.unproductiveRounds,
		"RED-A: a NEW trusted observation with entitlement available must not be charged to the stagnation streak",
	);

	// ---- CTRL-B: THE MATCHED REPEATED CONTROL ---------------------------
	const repeatIdentities = producerIdentities("search-result-at-iteration-6");
	const afterRepeat = foldExecutionRound(
		afterFirst,
		inspectedRound("search_codebase", repeatIdentities),
	);
	console.log(
		`CTRL-B observed: streak ${afterFirst.unproductiveRounds} -> ${afterRepeat.unproductiveRounds}`,
	);
	expect(
		afterRepeat.unproductiveRounds === afterFirst.unproductiveRounds + 1,
		"CTRL-B: the SAME observation repeated must still be charged",
	);

	// ---- CTRL-C: NO OBSERVATION FACT ------------------------------------
	const noFact = foldExecutionRound(
		createExecutionStagnationAccounting(),
		inspectedRound("run_commands", []),
	);
	expect(
		noFact.unproductiveRounds === 1,
		"CTRL-C: a round with NO observation fact is charged",
	);

	// ---- CTRL-D: MALFORMED / UNTRUSTED FACT -----------------------------
	const malformed = readVerifiedObservationIdentities([
		{ success: true, observation: { observationId: "not-a-digest" } },
	]);
	expect(
		malformed.length === 0,
		"CTRL-D: a malformed observation identity contributes nothing",
	);
	const failed = readVerifiedObservationIdentities([
		{ success: false, observation: { observationId: digestFor("x") } },
	]);
	expect(
		failed.length === 0,
		"CTRL-D: a FAILED operation contributes no identity",
	);

	console.log(
		JSON.stringify(
			{
				kind: "W1B_REAL_SEAM_RED",
				failures,
				red: failures.includes(
					"RED-A: a NEW trusted observation with entitlement available must not be charged to the stagnation streak",
				),
			},
			null,
			2,
		),
	);
	if (failures.length > 0) process.exitCode = 1;
}

main();
