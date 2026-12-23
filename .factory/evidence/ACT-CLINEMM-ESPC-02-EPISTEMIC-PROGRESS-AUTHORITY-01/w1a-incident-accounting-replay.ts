/**
 * ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01 — W1a.
 *
 * INCIDENT ACCOUNTING REPLAY (RECORDED_VERDICT_REPLAY / STRUCTURAL).
 *
 * The incident bundle's stopped run (`run_E5xDMJDp`, session
 * `1798065350865_6qurh`) reported a 21-round accounting trajectory with
 * threshold 5 / episode allowance 2 / run ceiling 4 and a terminal
 * `execution_stagnation_recovery_exhausted` at application record 52.
 *
 * The trace is PARTIAL-IDENTITY: it carries tool category, argument
 * fingerprint, outcome and output size, never a tool name and never an
 * observation identity. This script therefore does NOT replay tool results.
 * It replays the RECORDED CLASSIFICATIONS against the REAL production fold
 * (`foldExecutionRound`), the REAL admission decision
 * (`decideExecutionStagnation`), the REAL recovery transition
 * (`applyExecutionStagnationDecision`) and the REAL terminal predicate
 * (`decideExecutionStagnationTermination`).
 *
 * The per-round observation identity sets are DERIVED from the recorded
 * streak transition and the trace category:
 *   - a round the record shows as STREAK-PRESERVED must have established new
 *     evidence AND held continuation entitlement;
 *   - a trusted-producer category (read/search) that the record shows as
 *     streak-ADVANCING either repeated an identity already seen or produced
 *     none;
 *   - a non-trusted category (other/command) can never produce an identity.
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
	readVerifiedObservationIdentities,
} from "../../../sdk/packages/shared/src/agents/execution-stagnation";

const PRODUCTION_POLICY: ExecutionStagnationPolicy = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
};

/** The recorded stopped-run trajectory (reviewer-derived incident summary). */
interface RecordedRound {
	readonly iteration: number;
	readonly category: "other" | "command" | "search" | "read";
	readonly productivity: ExecutionRoundProductivity;
	readonly recordedBefore: number;
	readonly recordedAfter: number;
	readonly recordedPreserved: boolean;
}

function r(
	iteration: number,
	category: RecordedRound["category"],
	productivity: ExecutionRoundProductivity,
	recordedBefore: number,
	recordedAfter: number,
): RecordedRound {
	return {
		iteration,
		category,
		productivity,
		recordedBefore,
		recordedAfter,
		recordedPreserved: recordedBefore === recordedAfter,
	};
}

const RECORDED: readonly RecordedRound[] = [
	r(1, "other", "inspected", 0, 1),
	r(2, "other", "inspected", 1, 2),
	r(3, "command", "failed", 2, 3),
	r(4, "other", "inspected", 3, 4),
	r(5, "command", "inspected", 4, 5),
	r(6, "search", "inspected", 0, 1),
	r(7, "read", "inspected", 1, 1),
	r(8, "search", "inspected", 1, 1),
	r(9, "search", "inspected", 1, 1),
	r(10, "other", "inspected", 1, 2),
	r(11, "other", "inspected", 2, 3),
	r(12, "read", "inspected", 3, 3),
	r(13, "other", "inspected", 3, 4),
	r(14, "search", "inspected", 4, 4),
	r(15, "search", "inspected", 4, 5),
	r(16, "search", "inspected", 0, 0),
	r(17, "command", "inspected", 0, 1),
	r(18, "command", "inspected", 1, 2),
	r(19, "other", "inspected", 2, 3),
	r(20, "command", "inspected", 3, 4),
	r(21, "command", "inspected", 4, 5),
];

/** The production tool name a trace category stands for, where one exists. */
function producerToolFor(
	category: RecordedRound["category"],
): string | undefined {
	if (category === "read") return "read_files";
	if (category === "search") return "search_codebase";
	return undefined;
}

/** A well-formed SHA-256-shaped digest for a synthetic observation content. */
function digestFor(content: string): string {
	let accumulator = 0x811c9dc5;
	for (let index = 0; index < content.length; index += 1) {
		accumulator ^= content.charCodeAt(index);
		accumulator = Math.imul(accumulator, 0x01000193) >>> 0;
	}
	const hex = accumulator.toString(16).padStart(8, "0");
	return hex.repeat(8);
}

/** Read an observation identity through the REAL producer-to-runtime reader. */
function producerIdentity(content: string): readonly string[] {
	return readVerifiedObservationIdentities([
		{ success: true, observation: { observationId: digestFor(content) } },
	]);
}

/**
 * The observation identities the trace category supports.
 *
 * `preserved` rounds MUST carry a genuinely-new trusted identity for the
 * production fold to reproduce the recorded transition by the novelty path.
 * The remaining trusted rounds carry a REPEATED identity (a search that
 * returned what the run had already seen).
 */
function observationIdsFor(
	round: RecordedRound,
	seen: readonly string[],
): readonly string[] {
	if (producerToolFor(round.category) === undefined) {
		// `other` / `command`: the incumbent trusted-producer set contains
		// neither, so NO observation fact can be produced by this round.
		return [];
	}
	if (round.recordedPreserved) {
		return producerIdentity(`obs-${round.iteration}`);
	}
	if (round.iteration === 6) {
		// The FIRST trusted observation of the run: its identity is new by
		// construction (nothing had been seen yet). The replay feeds the
		// real producer envelope and the fold decides.
		return producerIdentity(`obs-${round.iteration}`);
	}
	const repeat = seen[seen.length - 1] ?? digestFor("obs-1");
	return readVerifiedObservationIdentities([
		{ success: true, observation: { observationId: repeat } },
	]);
}

function main(): void {
	let accounting: ExecutionStagnationAccounting =
		createExecutionStagnationAccounting();
	const charges: number[] = [];
	const mismatches: number[] = [];
	let terminal = "NONE";

	for (const round of RECORDED) {
		const before = accounting.unproductiveRounds;
		const observationIds = observationIdsFor(
			round,
			accounting.seenObservationIds,
		);
		accounting = foldExecutionRound(accounting, {
			productivity: round.productivity,
			toolNames: [producerToolFor(round.category) ?? round.category],
			editAttempts: 0,
			successfulEdits: 0,
			observationIds,
		});
		const after = accounting.unproductiveRounds;
		const preserved = before === after;
		const matches = preserved === round.recordedPreserved;
		if (!matches) mismatches.push(round.iteration);
		const decision = decideExecutionStagnation(accounting, PRODUCTION_POLICY);
		let injected = "";
		if (decision.kind === "inject") {
			charges.push(round.iteration);
			accounting = applyExecutionStagnationDecision(accounting, decision);
			injected = " INJECT";
		}
		const termination = decideExecutionStagnationTermination(
			{
				unproductiveRounds: accounting.unproductiveRounds,
				toolNames: accounting.toolNames,
				editAttempts: accounting.editAttempts,
				roundProductivity: round.productivity,
				recoveryInstructionsInjected: accounting.instructionsInjected,
				runRecoveryInstructionsInjected: accounting.runInstructionsInjected,
				authorizedInterventionReachable: false,
			},
			PRODUCTION_POLICY,
		);
		if (termination.kind === "terminate") {
			terminal = `iteration=${round.iteration} reason=${termination.reason}`;
		}
		console.log(
			`it=${String(round.iteration).padStart(2)} ${round.category.padEnd(7)} ${round.productivity.padEnd(9)} fold=${before}->${after} recorded=${round.recordedBefore}->${round.recordedAfter} ${matches ? "MATCH" : "MISMATCH"} advances=${accounting.noveltyAdvances} ep=${accounting.instructionsInjected} run=${accounting.runInstructionsInjected}${injected}${termination.kind === "terminate" ? " TERMINATE" : ""}`,
		);
	}

	console.log(
		JSON.stringify(
			{
				kind: "RECORDED_VERDICT_REPLAY",
				evidenceBoundary: "STRUCTURAL",
				charges,
				terminal,
				finalNoveltyAdvances: accounting.noveltyAdvances,
				finalSeenObservationIds: accounting.seenObservationIds.length,
				mismatchedIterations: mismatches,
				allRecordedTransitionsReproduced: mismatches.length === 0,
			},
			null,
			2,
		),
	);
}

main();
