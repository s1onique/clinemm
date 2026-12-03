/**
 * ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01 — Amendment A (W1).
 *
 * PURPOSE
 * -------
 * The CORRECTED aggregation of the MiniMax M3.1 reasoning-effort live
 * experiment.
 *
 * The predecessor ACT (MM-RG-01) aggregated the raw JSONL receipts with
 * logic that is DEFECTIVE in five demonstrated ways. This module is the
 * corrected aggregation, expressed as a PURE, DETERMINISTIC, OFFLINE
 * function of the raw receipts. It performs NO network access and NO
 * credential access, so it is directly testable against the frozen
 * receipts.
 *
 * THE FIVE DEMONSTRATED DEFECTS (all reproduced by the RED witnesses)
 * -----------------------------------------------------------------
 * D1  Reasoning-token observation loss.
 *     The predecessor aggregation reported the FIRST non-zero
 *     provider-reported token value of a run and discarded the rest.
 *     Arm A / F2 / repetition 2 holds 74 AND 30; the predecessor returned
 *     74. Arm E / F2 / repetition 2 holds 118 AND 124; the predecessor
 *     returned 118. The corrected aggregation SUMS the reported
 *     observations across the invocations of a run.
 *
 * D2  Missing usage information silently became zero.
 *     A run whose provider reported no usage at all was reported as `0`
 *     tokens, indistinguishable from "the provider reported zero reasoning
 *     tokens". The corrected aggregation PRESERVES the missing
 *     information (a run with no reported usage has NO token total) and
 *     distinguishes a COMPLETE reported total (every invocation reported
 *     usage) from a PARTIAL reported sum (some invocations reported
 *     usage, others did not).
 *
 * D3  The primary metric divided a MEDIAN by a COUNT.
 *     The predecessor computed `median(durationMs) / accepted`. The
 *     corrected metric is `SUM(elapsed across ALL runs) / accepted runs`,
 *     and the elapsed time of FAILED runs is preserved in the numerator
 *     (a failed run still consumed time).
 *
 * D4  F2-only arm summaries were POOLED.
 *     Every arm's F2-only summary in the predecessor comparison carried
 *     the same pooled numbers instead of its own.
 *
 * D5  Context-scale per-arm summaries were POOLED.
 *     Arm A's and arm E's context-scale summaries carried the same pooled
 *     numbers instead of their own.
 *
 * GROUPING AND POOLING RULES
 * --------------------------
 *  - Observations are grouped by (experiment, arm, fixture, repetition).
 *  - Arms are pooled ONLY under their DOCUMENTED wire equivalence. The
 *    only documented equivalence in this experiment is A (the persisted
 *    incumbent request) and C (explicit `low`): both serialize the
 *    IDENTICAL body `{wireThinkingMode:adaptive,
 *    wireOutputConfigEffort:low, wireOutputTokenLimit:32768}`. No other
 *    pair may be pooled.
 *
 * PRODUCTION BOUNDARY
 * -------------------
 * This module is a TEST/QUALIFICATION artifact. It contains no production
 * instrumentation and changes no production source.
 */

/** A single invocation record, as persisted in the raw JSONL receipts. */
export interface InvocationRecord {
	kind?: string;
	arm: string;
	fixture: string;
	repetition: number;
	turn?: number;
	/** The provider-reported reasoning tokens, or null when not reported. */
	providerThinkingTokens?: number | null;
	/** The provider-reported thinking bytes, or null when not reported. */
	providerThinkingBytes?: number | null;
	/** The observed (non-provider-reported) reasoning bytes. */
	reasoningBytes?: number | null;
	/** The observed first valid tool call offset, or null. */
	firstValidToolCallMs?: number | null;
	/** The observed first reasoning event offset, or null. */
	firstReasoningEventMs?: number | null;
	durationMs?: number | null;
	correct?: boolean | null;
	providerRequests?: number | null;
	outputTokens?: number | null;
}

/**
 * The completeness of a run's provider-reported reasoning-token accounting.
 *
 * - `complete`: EVERY invocation of the run reported usage. The reported
 *   sum IS the run's total.
 * - `partial`: SOME invocations reported usage and others did not. The
 *   reported sum is a PARTIAL sum and is NOT the run's total.
 * - `missing`: NO invocation of the run reported usage. There is no
 *   reported total at all (and it is NOT zero).
 */
export type UsageCoverage = "complete" | "partial" | "missing";

/** One run: the group of invocations of one (experiment, arm, fixture, repetition). */
export interface RunAggregate {
	experiment: string;
	arm: string;
	fixture: string;
	repetition: number;
	/** The number of invocations in the run. */
	invocations: number;
	/** The acceptance verdict of the run (the final invocation carries it). */
	accepted: boolean;
	/** The total elapsed time of the run, across ALL its invocations. */
	elapsedMs: number;
	/** The number of invocations that reported provider usage. */
	invocationsWithReportedUsage: number;
	/** The completeness of the run's reported reasoning-token accounting. */
	usageCoverage: UsageCoverage;
	/**
	 * The SUM of the provider-reported reasoning-token observations of the
	 * run, or null when no invocation reported usage.
	 */
	providerThinkingTokens: number | null;
	/** The provider-reported thinking bytes, or null when not reported. */
	providerThinkingBytes: number | null;
	/** The observed reasoning bytes across the run. */
	reasoningBytes: number;
	/**
	 * The sum of the reported output tokens of the run, or null when no
	 * invocation reported usage.
	 */
	outputTokens: number | null;
	/** The observed first valid tool call offset of the run, or null. */
	firstValidToolCallMs: number | null;
	/** The number of provider requests the run consumed. */
	providerRequests: number;
}

/** One arm's (or one pooled group of arms') aggregate over a set of runs. */
export interface ArmAggregate {
	/** The experiment the aggregate belongs to. */
	experiment: string;
	/** The arms whose runs were aggregated (a single arm, or a pooled group). */
	arms: string[];
	/** The fixture filter, or null when every fixture is included. */
	fixture: string | null;
	/** The number of runs. */
	runs: number;
	/** The number of accepted runs. */
	accepted: number;
	/** The number of rejected runs. */
	rejected: number;
	/**
	 * The total elapsed time across ALL runs, INCLUDING the elapsed time of
	 * the failed runs.
	 */
	totalElapsedMs: number;
	/**
	 * The primary metric: the total elapsed time divided by the number of
	 * ACCEPTED runs. Null when nothing was accepted.
	 */
	msPerAcceptedFixture: number | null;
	/** The number of runs whose reported reasoning-token total is complete. */
	runsWithCompleteUsage: number;
	/** The number of runs whose reported reasoning-token total is partial. */
	runsWithPartialUsage: number;
	/** The number of runs with no reported usage at all. */
	runsWithMissingUsage: number;
	/** The observation coverage of the reported token accounting. */
	usageCoverage: {
		/** The number of invocations in the aggregate. */
		invocations: number;
		/** The number of invocations that reported provider usage. */
		invocationsWithReportedUsage: number;
		/** The coverage ratio in [0, 1]. */
		ratio: number;
	};
	/** The sum of the reported reasoning-token totals of the accepted runs. */
	providerThinkingTokens: number | null;
	/** The sum of the reported reasoning-token totals of every run. */
	providerThinkingTokensAllRuns: number | null;
	/** The number of provider requests the aggregate consumed. */
	providerRequests: number;
}

/** The documented wire equivalence that permits pooling two arms. */
export interface WireEquivalence {
	arms: [string, string];
	/** The serialized control projection that is IDENTICAL for both arms. */
	control: Record<string, unknown>;
	/** The document that records the equivalence. */
	documentedIn: string;
}

/**
 * The ONLY documented wire equivalence of this experiment.
 *
 * Arm A (the persisted incumbent request, whose persisted effort is
 * `low`) and arm C (explicit `low`) serialize IDENTICAL bodies. Their
 * observations may therefore be pooled. No other pair may be pooled.
 */
export const A_C_WIRE_EQUIVALENCE: WireEquivalence = {
	arms: ["A", "C"],
	control: {
		wireThinkingMode: "adaptive",
		wireOutputConfigEffort: "low",
		wireOutputTokenLimit: 32768,
	},
	documentedIn:
		".factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01/comparison.json#wire_equivalence.A_vs_C",
};

/** Round to two decimals, avoiding binary float noise (e.g. 3204.8333333). */
export function round2(value: number): number {
	return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Group raw invocation records into runs.
 *
 * The grouping key is (experiment, arm, fixture, repetition) — NEVER a
 * pooled arm set — so that no run's observations can be attributed to
 * another arm.
 */
export function groupRuns(
	records: readonly InvocationRecord[],
	experiment: string,
): RunAggregate[] {
	const byKey = new Map<string, InvocationRecord[]>();
	for (const record of records) {
		const key = `${experiment}|${record.arm}|${record.fixture}|${record.repetition}`;
		const list = byKey.get(key) ?? [];
		list.push(record);
		byKey.set(key, list);
	}

	const runs: RunAggregate[] = [];
	for (const [key, group] of byKey) {
		const [exp, arm, fixture, repetitionText] = key.split("|");
		const sorted = [...group].sort((a, b) => (a.turn ?? 0) - (b.turn ?? 0));
		const final = sorted[sorted.length - 1];

		let withUsage = 0;
		let tokenSum = 0;
		let byteSum = 0;
		let bytesWithUsage = 0;
		let outputTokenSum = 0;
		let outputTokensWithUsage = 0;
		let reasoningBytes = 0;
		let elapsedMs = 0;
		let providerRequests = 0;
		let firstValidToolCallMs: number | null = null;

		for (const invocation of sorted) {
			elapsedMs += invocation.durationMs ?? 0;
			providerRequests += invocation.providerRequests ?? 0;
			reasoningBytes += invocation.reasoningBytes ?? 0;
			if (typeof invocation.providerThinkingTokens === "number") {
				withUsage += 1;
				tokenSum += invocation.providerThinkingTokens;
			}
			if (typeof invocation.providerThinkingBytes === "number") {
				bytesWithUsage += 1;
				byteSum += invocation.providerThinkingBytes;
			}
			if (typeof invocation.outputTokens === "number") {
				outputTokensWithUsage += 1;
				outputTokenSum += invocation.outputTokens;
			}
			if (
				firstValidToolCallMs === null &&
				typeof invocation.firstValidToolCallMs === "number"
			) {
				firstValidToolCallMs = invocation.firstValidToolCallMs;
			}
		}

		const usageCoverage: UsageCoverage =
			withUsage === 0
				? "missing"
				: withUsage === sorted.length
					? "complete"
					: "partial";

		runs.push({
			experiment: exp,
			arm,
			fixture,
			repetition: Number(repetitionText),
			invocations: sorted.length,
			accepted: final?.correct === true,
			elapsedMs,
			invocationsWithReportedUsage: withUsage,
			usageCoverage,
			// A run with NO reported usage has NO reported total: the missing
			// information is preserved rather than collapsed into zero.
			providerThinkingTokens: withUsage === 0 ? null : tokenSum,
			providerThinkingBytes: bytesWithUsage === 0 ? null : byteSum,
			reasoningBytes,
			outputTokens: outputTokensWithUsage === 0 ? null : outputTokenSum,
			firstValidToolCallMs,
			providerRequests,
		});
	}

	runs.sort((a, b) =>
		a.arm === b.arm
			? a.fixture === b.fixture
				? a.repetition - b.repetition
				: a.fixture.localeCompare(b.fixture)
			: a.arm.localeCompare(b.arm),
	);
	return runs;
}

/** Options for {@link aggregateArm}. */
export interface AggregateArmOptions {
	experiment: string;
	/**
	 * The arms to aggregate. More than one arm is permitted ONLY under a
	 * documented wire equivalence.
	 */
	arms: string[];
	/** Restrict to a single fixture, or null for every fixture. */
	fixture?: string | null;
	/** The documented wire equivalences that authorize pooling. */
	equivalences?: readonly WireEquivalence[];
}

/**
 * Aggregate the runs of one arm (or of a documented-equivalent arm group).
 *
 * Pooling more than one arm WITHOUT a documented wire equivalence is a
 * programming error and throws.
 */
export function aggregateArm(
	runs: readonly RunAggregate[],
	options: AggregateArmOptions,
): ArmAggregate {
	const { experiment, arms } = options;
	const fixture = options.fixture ?? null;
	const equivalences = options.equivalences ?? [];

	if (arms.length > 1) {
		const authorized = equivalences.some(
			(equivalence) =>
				equivalence.arms.length === arms.length &&
				equivalence.arms.every((arm) => arms.includes(arm)),
		);
		if (!authorized) {
			throw new Error(
				`pooling arms [${arms.join(", ")}] is not authorized by a documented wire equivalence`,
			);
		}
	}

	const selected = runs.filter(
		(run) =>
			run.experiment === experiment &&
			arms.includes(run.arm) &&
			(fixture === null || run.fixture === fixture),
	);

	let totalElapsedMs = 0;
	let accepted = 0;
	let complete = 0;
	let partial = 0;
	let missing = 0;
	let invocations = 0;
	let invocationsWithReportedUsage = 0;
	let acceptedTokenSum = 0;
	let allTokenSum = 0;
	let anyReported = false;
	let providerRequests = 0;

	for (const run of selected) {
		totalElapsedMs += run.elapsedMs;
		providerRequests += run.providerRequests;
		invocations += run.invocations;
		invocationsWithReportedUsage += run.invocationsWithReportedUsage;
		if (run.accepted) {
			accepted += 1;
		}
		if (run.usageCoverage === "complete") {
			complete += 1;
		} else if (run.usageCoverage === "partial") {
			partial += 1;
		} else {
			missing += 1;
		}
		if (run.providerThinkingTokens !== null) {
			anyReported = true;
			allTokenSum += run.providerThinkingTokens;
			if (run.accepted) {
				acceptedTokenSum += run.providerThinkingTokens;
			}
		}
	}

	return {
		experiment,
		arms: [...arms],
		fixture,
		runs: selected.length,
		accepted,
		rejected: selected.length - accepted,
		totalElapsedMs,
		// The primary metric: total elapsed time (INCLUDING the failed runs'
		// elapsed time) divided by the accepted runs.
		msPerAcceptedFixture:
			accepted === 0 ? null : round2(totalElapsedMs / accepted),
		runsWithCompleteUsage: complete,
		runsWithPartialUsage: partial,
		runsWithMissingUsage: missing,
		usageCoverage: {
			invocations,
			invocationsWithReportedUsage,
			ratio: invocations === 0 ? 0 : invocationsWithReportedUsage / invocations,
		},
		providerThinkingTokens: anyReported ? acceptedTokenSum : null,
		providerThinkingTokensAllRuns: anyReported ? allTokenSum : null,
		providerRequests,
	};
}

/** Round every numeric metric of an aggregate for publication. */
export function roundAggregate(aggregate: ArmAggregate): ArmAggregate {
	return {
		...aggregate,
		totalElapsedMs: round2(aggregate.totalElapsedMs),
		msPerAcceptedFixture:
			aggregate.msPerAcceptedFixture === null
				? null
				: round2(aggregate.msPerAcceptedFixture),
		usageCoverage: {
			...aggregate.usageCoverage,
			ratio: round2(aggregate.usageCoverage.ratio),
		},
	};
}

/**
 * The LEGACY (defective) aggregation, reproduced VERBATIM in shape so the
 * RED witnesses can prove the defect deterministically.
 *
 * It is retained ONLY as the RED witness. It must never be used to publish
 * a result.
 */
export function legacyAggregateArm(
	records: readonly InvocationRecord[],
	arm: string,
): {
	runs: number;
	accepted: number;
	providerThinkingTokens: number | null;
	msPerAcceptedFixture: number | null;
} {
	const runKey = (record: InvocationRecord) =>
		`${record.arm}|${record.fixture}|${record.repetition}`;
	const grouped = new Map<string, InvocationRecord[]>();
	for (const record of records) {
		if (record.arm !== arm) {
			continue;
		}
		const key = runKey(record);
		const list = grouped.get(key) ?? [];
		list.push(record);
		grouped.set(key, list);
	}
	const runs = [...grouped.values()].map((group) => {
		const sorted = [...group].sort((a, b) => (a.turn ?? 0) - (b.turn ?? 0));
		const last = sorted[sorted.length - 1];
		return {
			accepted: last.correct === true,
			// D1: the FIRST non-zero reported value wins; the rest are lost.
			providerThinkingTokens:
				sorted.find((turn) => (turn.providerThinkingTokens ?? 0) > 0)
					?.providerThinkingTokens ?? null,
			durationMs: sorted.reduce(
				(total, turn) => total + (turn.durationMs ?? 0),
				0,
			),
		};
	});
	const armRuns = runs.filter((run) => run.accepted !== undefined);
	const accepted = armRuns.filter((run) => run.accepted).length;
	const durations = armRuns.map((run) => run.durationMs).sort((a, b) => a - b);
	const middle = Math.floor(durations.length / 2);
	const medianDuration =
		durations.length === 0
			? null
			: durations.length % 2 === 0
				? (durations[middle - 1] + durations[middle]) / 2
				: durations[middle];
	return {
		runs: armRuns.length,
		accepted,
		providerThinkingTokens:
			armRuns
				.map((run) => run.providerThinkingTokens)
				.filter((value): value is number => value !== null)
				.sort((a, b) => a - b)[Math.floor(armRuns.length / 2)] ?? null,
		// D3: a MEDIAN divided by a COUNT.
		msPerAcceptedFixture:
			medianDuration === null || accepted === 0
				? null
				: round2(medianDuration / accepted),
	};
}
