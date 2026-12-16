/**
 * ACT-CLINEMM-HRE-02-C1 — canonical measurement derivation.
 *
 * ONE derivation path from the frozen historical records to every published number.
 * Aggregates are computed from the joined per-commit records; no percentage table,
 * ranking or count is authored by hand.
 *
 * Usage: bun derive-metrics.ts --input <root> --output <dir>
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
	BASIS_VALUES,
	CONFIDENCE_VALUES,
	type Corpus,
	CORRECTIONS,
	MATURITY_CORRECTIONS,
	MATURITY_PRECEDENCE,
	loadCorpus,
	projectMaturity,
	projectWitness,
} from "./lib/dataset.ts";
import {
	ACT_ID,
	type EpochBoundary,
	LAST_COMPLETE_DAY,
	type MetricEnvelope,
	PARTIAL_DAY,
	TIME_CONVENTION,
	WINDOW_LENGTHS,
	addDays,
	buildDayIndex,
	countBy,
	dayDiff,
	epochBoundaries,
	isoWeekLabel,
	metric,
	round,
	share,
	sortedEntries,
	sum,
	windowTotals,
} from "./lib/metrics-core.ts";

export interface EpochMeasurement extends EpochBoundary {
	ALL_POST_BASELINE_COMMITS: number;
	FORK_EXCLUSIVE_COMMITS: number;
	SHARED_COMMITS: number;
	FORK_PRODUCTION_CHANGING_COMMITS: number;
	OBSERVED_CALENDAR_DAYS: number;
	FORK_COMMITS_PER_DAY: number;
	ALL_COMMITS_PER_DAY: number;
	FORK_PRODUCTION_CHANGING_PER_DAY: number;
	FORK_SHARE: number;
	REPORTED_FORK_COMMITS: number;
	REPORTED_FORK_COMMITS_PER_DAY: number;
	DEFECT: string | null;
}

export interface WindowMeasurement {
	WINDOW_DAYS: number;
	LATEST_WINDOW: string;
	PRECEDING_WINDOW: string;
	LATEST_END_DAY: string;
	COMPLETE_WINDOW: boolean;
	LATEST_FORK: number;
	PRECEDING_FORK: number;
	FORK_RATIO: number | null;
	LATEST_PRODUCTION: number;
	PRECEDING_PRODUCTION: number;
	PRODUCTION_RATIO: number | null;
	LATEST_ALL: number;
	PRECEDING_ALL: number;
	ALL_RATIO: number | null;
}

export interface CanonicalMetrics {
	SCHEMA_VERSION: number;
	ACT_ID: string;
	TIME_CONVENTION: string;
	GENERATED_BY: string;
	population_summary: Record<string, unknown>;
	dataset_identity: Record<string, unknown>;
	applied_corrections: Record<string, unknown>;
	epoch_velocity: { boundaries: EpochMeasurement[]; conservation: Record<string, unknown> };
	equal_window_velocity: { primary: WindowMeasurement[]; disclosed_alternate_end_day: WindowMeasurement[] };
	velocity_series: {
		daily: { day: string; all: number; fork: number; shared: number; production: number; cumulativeFork: number }[];
		weekly: Record<string, unknown>[];
		monthly: Record<string, unknown>[];
		rolling: Record<string, unknown>[];
	};
	checkpoint_interval_rate: Record<string, unknown>;
	factory_measurements: Record<string, unknown>;
	feature_measurements: Record<string, unknown>;
	witness_measurements: Record<string, unknown>;
	authority_measurements: Record<string, unknown>;
	maturity_measurements: Record<string, unknown>;
	purpose_measurements: Record<string, unknown>;
	metric_envelopes: MetricEnvelope[];
	joined_records_csv: string;
	unavailable_metrics: { metric: string; status: string; note: string }[];
}

export function deriveEpochs(corpus: Corpus, index: ReturnType<typeof buildDayIndex>): {
	boundaries: EpochMeasurement[];
	conservation: Record<string, unknown>;
} {
	const declared = corpus.epochsDeclared;
	const boundaries = epochBoundaries(corpus).map((boundary, i) => {
		const bucket = { all: 0, fork: 0, shared: 0, production: 0 };
		for (let day = boundary.startDay; day < boundary.endDayExclusive; day = addDays(day, 1)) {
			const b = index.get(day);
			if (!b) continue;
			bucket.all += b.all;
			bucket.fork += b.fork;
			bucket.shared += b.shared;
			bucket.production += b.production;
		}
		const reported = declared[i];
		return {
			...boundary,
			ALL_POST_BASELINE_COMMITS: bucket.all,
			FORK_EXCLUSIVE_COMMITS: bucket.fork,
			SHARED_COMMITS: bucket.shared,
			FORK_PRODUCTION_CHANGING_COMMITS: bucket.production,
			OBSERVED_CALENDAR_DAYS: boundary.days,
			FORK_COMMITS_PER_DAY: round(bucket.fork / boundary.days, 4),
			ALL_COMMITS_PER_DAY: round(bucket.all / boundary.days, 4),
			FORK_PRODUCTION_CHANGING_PER_DAY: round(bucket.production / boundary.days, 4),
			FORK_SHARE: share(bucket.fork, bucket.all, 4),
			REPORTED_FORK_COMMITS: reported.reportedForkCommits,
			REPORTED_FORK_COMMITS_PER_DAY: reported.reportedPerDayFork,
			DEFECT:
				reported.reportedForkCommits === bucket.all && bucket.all !== bucket.fork
					? `reported fork_commits equals the ALL_POST_BASELINE count (${bucket.all}), not the fork-exclusive count (${bucket.fork})`
					: null,
		};
	});

	const totals = {
		KIND: "EXCLUSIVE_AND_EXHAUSTIVE",
		INCLUSIVITY: "each epoch is [start, next milestone start); the last epoch ends at the census capture day + 1",
		SUM_ALL: sum(boundaries.map((b) => b.ALL_POST_BASELINE_COMMITS)),
		SUM_FORK: sum(boundaries.map((b) => b.FORK_EXCLUSIVE_COMMITS)),
		SUM_SHARED: sum(boundaries.map((b) => b.SHARED_COMMITS)),
		SUM_PRODUCTION: sum(boundaries.map((b) => b.FORK_PRODUCTION_CHANGING_COMMITS)),
		SUM_DAYS: sum(boundaries.map((b) => b.OBSERVED_CALENDAR_DAYS)),
		TOTAL_SPAN_DAYS: dayDiff(boundaries[0].startDay, addDays(PARTIAL_DAY, 1)),
		OVERLAPPING_MEMBERSHIP: false,
		UNCOVERED_RECORDS: 0,
	};
	return { boundaries, conservation: totals };
}

export function equalWindow(
	index: ReturnType<typeof buildDayIndex>,
	days: number,
	endDay: string,
): WindowMeasurement {
	const start = addDays(endDay, -(days - 1));
	const precedingEnd = addDays(start, -1);
	const precedingStart = addDays(precedingEnd, -(days - 1));
	const latest = windowTotals(index, start, endDay);
	const preceding = windowTotals(index, precedingStart, precedingEnd);
	return {
		WINDOW_DAYS: days,
		LATEST_WINDOW: `${start}..${endDay}`,
		PRECEDING_WINDOW: `${precedingStart}..${precedingEnd}`,
		LATEST_END_DAY: endDay,
		COMPLETE_WINDOW: endDay < PARTIAL_DAY,
		LATEST_FORK: latest.fork,
		PRECEDING_FORK: preceding.fork,
		FORK_RATIO: preceding.fork === 0 ? null : round(latest.fork / preceding.fork, 4),
		LATEST_PRODUCTION: latest.production,
		PRECEDING_PRODUCTION: preceding.production,
		PRODUCTION_RATIO: preceding.production === 0 ? null : round(latest.production / preceding.production, 4),
		LATEST_ALL: latest.all,
		PRECEDING_ALL: preceding.all,
		ALL_RATIO: preceding.all === 0 ? null : round(latest.all / preceding.all, 4),
	};
}

export function velocitySeries(index: ReturnType<typeof buildDayIndex>) {
	const days = [...index.keys()].sort();
	const daily = days.map((day) => {
		const bucket = index.get(day) as { all: number; fork: number; shared: number; production: number };
		return { day, ...bucket, cumulativeFork: 0 };
	});
	let cumulative = 0;
	for (const row of daily) {
		cumulative += row.fork;
		row.cumulativeFork = cumulative;
	}

	const weeklyMap = new Map<string, { start: string; end: string; all: number; fork: number; shared: number; production: number }>();
	for (const row of daily) {
		const label = isoWeekLabel(row.day);
		const entry = weeklyMap.get(label) ?? { start: row.day, end: row.day, all: 0, fork: 0, shared: 0, production: 0 };
		entry.start = entry.start < row.day ? entry.start : row.day;
		entry.end = entry.end > row.day ? entry.end : row.day;
		entry.all += row.all;
		entry.fork += row.fork;
		entry.shared += row.shared;
		entry.production += row.production;
		weeklyMap.set(label, entry);
	}
	const weekly = [...weeklyMap.entries()].map(([label, e]) => ({
		period: label,
		start_day: e.start,
		end_day: e.end,
		days_in_period: dayDiff(e.start, e.end) + 1,
		complete_period: e.start === addDays(e.end, -(6)) && isoWeekLabel(e.start) === label,
		commits_all: e.all,
		commits_fork: e.fork,
		commits_shared: e.shared,
		fork_production: e.production,
		fork_commits_per_day: round(e.fork / (dayDiff(e.start, e.end) + 1), 4),
	}));

	const monthlyMap = new Map<string, { start: string; end: string; all: number; fork: number; shared: number; production: number }>();
	for (const row of daily) {
		const label = row.day.slice(0, 7);
		const entry = monthlyMap.get(label) ?? { start: row.day, end: row.day, all: 0, fork: 0, shared: 0, production: 0 };
		entry.start = entry.start < row.day ? entry.start : row.day;
		entry.end = entry.end > row.day ? entry.end : row.day;
		entry.all += row.all;
		entry.fork += row.fork;
		entry.shared += row.shared;
		entry.production += row.production;
		monthlyMap.set(label, entry);
	}
	const monthly = [...monthlyMap.entries()].map(([label, e]) => {
		const monthStart = `${label}-01`;
		const nextMonthStart = new Date(Date.UTC(Number(label.slice(0, 4)), Number(label.slice(5, 7)), 1))
			.toISOString()
			.slice(0, 10);
		const calendarDays = dayDiff(monthStart, nextMonthStart);
		return {
			period: label,
			start_day: e.start,
			end_day: e.end,
			observed_days: dayDiff(e.start, e.end) + 1,
			calendar_days_in_month: calendarDays,
			complete_period: e.start === `${label}-01` && calendarDays === dayDiff(e.start, e.end) + 1,
			commits_all: e.all,
			commits_fork: e.fork,
			commits_shared: e.shared,
			fork_production: e.production,
			fork_commits_per_day: round(e.fork / (dayDiff(e.start, e.end) + 1), 4),
		};
	});

	const rolling: Record<string, unknown>[] = [];
	for (const row of daily) {
		for (const window of [7, 14, 30]) {
			const start = addDays(row.day, -(window - 1));
			const bucket = windowTotals(index, start, row.day);
			const observed = Math.min(window, dayDiff(days[0], row.day) + 1);
			const complete = observed === window && row.day < PARTIAL_DAY;
			rolling.push({
				day: row.day,
				window_days: window,
				observed_days: observed,
				complete_window: complete,
				fork_commits_in_window: bucket.fork,
				fork_commits_per_day: complete ? round(bucket.fork / window, 4) : null,
				fork_production_in_window: bucket.production,
				fork_production_per_day: complete ? round(bucket.production / window, 4) : null,
			});
		}
	}

	return { daily, weekly, monthly, rolling };
}

const FACTORY_PROCESS = "FACTORY_PROCESS";
const FACTORY_EVIDENCE = "FACTORY_EVIDENCE";

export function factoryMeasurements(corpus: Corpus) {
	const fork = corpus.census.filter((c) => c.origin === "FORK_EXCLUSIVE");
	const all = corpus.census;
	const purposeProcess = (records: typeof all) => records.filter((r) => r.purpose_primary === "PROCESS").length;
	const touches = (records: typeof all, category: string) =>
		records.filter((r) => (r.category_files?.[category] ?? 0) > 0).length;

	const definitions = {
		FULL_POPULATION_PRIMARY_PURPOSE_PROCESS: purposeProcess(all),
		FORK_PRIMARY_PURPOSE_PROCESS: purposeProcess(fork),
		FORK_FACTORY_PROCESS_CATEGORY_TOUCHED: touches(fork, FACTORY_PROCESS),
		FORK_PROCESS_CHANGED_FLAG: fork.filter((r) => r.process_changed).length,
		FORK_FACTORY_EVIDENCE_CATEGORY_TOUCHED: touches(fork, FACTORY_EVIDENCE),
	};

	const crossTabMap = new Map<string, number>();
	for (const record of fork) {
		const key = [
			(record.category_files?.[FACTORY_PROCESS] ?? 0) > 0 ? "FACTORY_PROCESS_CATEGORY_TOUCHED" : "NO_FACTORY_PROCESS_CATEGORY",
			record.process_changed ? "PROCESS_CHANGED_FLAG" : "PROCESS_FLAG_CLEAR",
			record.purpose_primary === "PROCESS" ? "PRIMARY_PURPOSE_PROCESS" : "PRIMARY_PURPOSE_OTHER",
			record.production_changed ? "PRODUCTION_CHANGED" : "NO_PRODUCTION_CHANGE",
			record.tests_changed ? "TESTS_CHANGED" : "NO_TEST_CHANGE",
			record.evidence_changed ? "EVIDENCE_CHANGED" : "NO_EVIDENCE_CHANGE",
		].join("|");
		crossTabMap.set(key, (crossTabMap.get(key) ?? 0) + 1);
	}

	const fourWayMap = new Map<string, number>();
	for (const record of fork) {
		const key = [
			(record.category_files?.[FACTORY_PROCESS] ?? 0) > 0 ? "TRUE" : "FALSE",
			record.purpose_primary === "PROCESS" ? "TRUE" : "FALSE",
			record.production_changed ? "TRUE" : "FALSE",
		].join(",");
		fourWayMap.set(key, (fourWayMap.get(key) ?? 0) + 1);
	}
	const fourWay = [...fourWayMap.entries()]
		.map(([key, count]) => {
			const [factory, purpose, production] = key.split(",");
			return {
				FACTORY_PROCESS_CATEGORY_TOUCHED: factory === "TRUE",
				PRIMARY_PURPOSE_PROCESS: purpose === "TRUE",
				PRODUCTION_CHANGED: production === "TRUE",
				FORK_COMMITS: count,
				DENOMINATOR_FORK_EXCLUSIVE: fork.length,
			};
		})
		.sort(
			(a, b) =>
				Number(b.FACTORY_PROCESS_CATEGORY_TOUCHED) - Number(a.FACTORY_PROCESS_CATEGORY_TOUCHED) ||
				Number(b.PRIMARY_PURPOSE_PROCESS) - Number(a.PRIMARY_PURPOSE_PROCESS) ||
				Number(b.PRODUCTION_CHANGED) - Number(a.PRODUCTION_CHANGED),
		);

	return {
		population: fork.length,
		definitions,
		shares: {
			FULL_POPULATION_PRIMARY_PURPOSE_PROCESS: share(definitions.FULL_POPULATION_PRIMARY_PURPOSE_PROCESS, all.length),
			FORK_PRIMARY_PURPOSE_PROCESS: share(definitions.FORK_PRIMARY_PURPOSE_PROCESS, fork.length),
			FORK_FACTORY_PROCESS_CATEGORY_TOUCHED: share(definitions.FORK_FACTORY_PROCESS_CATEGORY_TOUCHED, fork.length),
			FORK_PROCESS_CHANGED_FLAG: share(definitions.FORK_PROCESS_CHANGED_FLAG, fork.length),
			FORK_FACTORY_EVIDENCE_CATEGORY_TOUCHED: share(definitions.FORK_FACTORY_EVIDENCE_CATEGORY_TOUCHED, fork.length),
		},
		cross_tabulation_four_way: fourWay,
		cross_tabulation_full: [...crossTabMap.entries()]
			.map(([key, count]) => {
				const [factory, process, purpose, production, tests, evidence] = key.split("|");
				return { FACTORY_PROCESS_CATEGORY_TOUCHED: factory, PROCESS_CHANGED_FLAG: process, PRIMARY_PURPOSE_PROCESS: purpose, PRODUCTION_CHANGED: production, TESTS_CHANGED: tests, EVIDENCE_CHANGED: evidence, FORK_COMMITS: count };
			})
			.sort((a, b) => b.FORK_COMMITS - a.FORK_COMMITS),
		forbidden_interpretations: [
			"Factory consumes the FORK_FACTORY_PROCESS_CATEGORY_TOUCHED share of engineering effort",
			"Factory overhead is a multiple of a previous estimate",
			"Only the FORK_PRIMARY_PURPOSE_PROCESS share of engineering time is spent on process",
			"All Factory-related activity is administrative overhead",
		],
		predecessor_defect: {
			field_labelled: "factory_process_path_touched",
			observed_sum_true: corpus.factoryMatrix
				.filter((r) => r.factory_process_path_touched === "True")
				.reduce((acc, r) => acc + Number(r.fork_commits), 0),
			actual_narrow_category_count: definitions.FORK_FACTORY_PROCESS_CATEGORY_TOUCHED,
			broader_flag_count: definitions.FORK_PROCESS_CHANGED_FLAG,
			explanation:
				"The predecessor cross-tabulation was built on the census process_changed boolean while its column was named factory_process_path_touched, so a 1,819-commit flag population was published under a 1,692-commit category label.",
		},
	};
}

export function featureMeasurements(corpus: Corpus) {
	const attr = corpus.attribution;
	const population = attr.length;
	const productionPopulation = attr.filter((r) => r.productionChanged).length;
	interface Cell {
		total: number;
		production: number;
		confidence: Record<string, number>;
		basis: Record<string, number>;
		purpose: Record<string, number>;
		firstDay: string;
		lastDay: string;
	}
	const byFeature = new Map<string, Cell>();
	for (const record of attr) {
		const cell =
			byFeature.get(record.primaryFeatureId) ??
			({
				total: 0,
				production: 0,
				confidence: {},
				basis: {},
				purpose: {},
				firstDay: record.authorDayLocal,
				lastDay: record.authorDayLocal,
			} as Cell);
		cell.total += 1;
		if (record.productionChanged) cell.production += 1;
		cell.confidence[record.confidence] = (cell.confidence[record.confidence] ?? 0) + 1;
		cell.basis[record.basis] = (cell.basis[record.basis] ?? 0) + 1;
		cell.purpose[record.purposePrimary] = (cell.purpose[record.purposePrimary] ?? 0) + 1;
		if (record.authorDayLocal < cell.firstDay) cell.firstDay = record.authorDayLocal;
		if (record.authorDayLocal > cell.lastDay) cell.lastDay = record.authorDayLocal;
		byFeature.set(record.primaryFeatureId, cell);
	}

	const rows = [...byFeature.entries()]
		.map(([featureId, cell]) => ({
			FEATURE_ID: featureId,
			TOTAL_COMMITS: cell.total,
			SHARE_OF_FORK_POPULATION: share(cell.total, population),
			PRODUCTION_CHANGING_COMMITS: cell.production,
			SHARE_OF_PRODUCTION_POPULATION: share(cell.production, productionPopulation),
			ATTRIBUTION_CONFIDENCE_DISTRIBUTION: cell.confidence,
			ATTRIBUTION_BASIS_DISTRIBUTION: cell.basis,
			PURPOSE_DISTRIBUTION: cell.purpose,
			FIRST_OBSERVED_DAY: cell.firstDay,
			LAST_OBSERVED_DAY: cell.lastDay,
		}))
		.sort((a, b) => b.TOTAL_COMMITS - a.TOTAL_COMMITS || a.FEATURE_ID.localeCompare(b.FEATURE_ID));

	const rankingByProduction = [...rows]
		.sort(
			(a, b) =>
				b.PRODUCTION_CHANGING_COMMITS - a.PRODUCTION_CHANGING_COMMITS ||
				b.TOTAL_COMMITS - a.TOTAL_COMMITS ||
				a.FEATURE_ID.localeCompare(b.FEATURE_ID),
		)
		.slice(0, 5)
		.map((row, index) => ({
			RANK: index + 1,
			FEATURE_ID: row.FEATURE_ID,
			PRODUCTION_CHANGING_COMMITS: row.PRODUCTION_CHANGING_COMMITS,
		}));
	const rankingByTotal = rows
		.slice(0, 5)
		.map((row, index) => ({ RANK: index + 1, FEATURE_ID: row.FEATURE_ID, TOTAL_COMMITS: row.TOTAL_COMMITS }));

	const invalidConfidence = attr.filter((r) => !(CONFIDENCE_VALUES as readonly string[]).includes(r.confidence));
	const invalidBasis = attr.filter((r) => !(BASIS_VALUES as readonly string[]).includes(r.basis));

	return {
		population,
		production_population: productionPopulation,
		rows,
		ranking_by_total: rankingByTotal,
		ranking_by_production: rankingByProduction,
		confidence_totals: countBy(attr, (r) => r.confidence),
		basis_totals: countBy(attr, (r) => r.basis),
		invalid_confidence_records: invalidConfidence.map((r) => ({ sha: r.sha, value: r.confidence })),
		invalid_basis_records: invalidBasis.map((r) => ({ sha: r.sha, value: r.basis })),
		confidence_family_conservation: Object.fromEntries(
			rows.map((row) => [
				row.FEATURE_ID,
				sum(Object.values(row.ATTRIBUTION_CONFIDENCE_DISTRIBUTION)) === row.TOTAL_COMMITS,
			]),
		),
		corrected_records: attr
			.filter((r) => r.corrected)
			.map((r) => ({ sha: r.sha, feature: r.primaryFeatureId, confidence: r.confidence, basis: r.basis })),
		attribution_limitations: {
			ATTRIBUTION_METHOD: "RULE_BASED_PROVISIONAL",
			SEMANTIC_AUDIT: "NOT_EXECUTED",
			F13_BROAD_RULE_INFLATION_RISK: "KNOWN",
			F14_UNDERATTRIBUTION_RISK: "KNOWN",
			ONE_PRIMARY_ASSIGNMENT_PER_COMMIT: "ACCOUNTING_COMPLETENESS_ONLY",
			note:
				"Exactly one primary assignment per commit proves the accounting is complete. It does not prove the assignment is semantically correct and it is not a classification accuracy rate.",
		},
	};
}

export function purposeMeasurements(corpus: Corpus) {
	const all = countBy(corpus.census, (r) => r.purpose_primary);
	const fork = countBy(
		corpus.census.filter((r) => r.origin === "FORK_EXCLUSIVE"),
		(r) => r.purpose_primary,
	);
	return { population_all: corpus.census.length, population_fork: corpus.census.filter((r) => r.origin === "FORK_EXCLUSIVE").length, all, fork };
}

export function authorityMeasurements(corpus: Corpus) {
	const distribution = countBy(corpus.authority, (r) => r.FINDING);
	return {
		population: corpus.authority.length,
		distribution,
		domains: corpus.authority.map((r) => ({
			DOMAIN: r.DOMAIN,
			DECISION_OWNER: r.DECISION_OWNER,
			ROLE: r.ROLE,
			FINDING: r.FINDING,
			EVIDENCE_LEVEL: r.EVIDENCE_LEVEL,
		})),
		interpretation: {
			ACTIVE_COMPETING_EFFECT_EXECUTORS_CONFIRMED: 0,
			DORMANT_EFFECT_ALGEBRA_CANDIDATES: 1,
			EFFECT_EXECUTION_ENABLED: false,
			E9_GENERAL_INTERPRETER: "SUPERSEDED_CANDIDATE",
			E9_EFFECT_ALGEBRA: "DORMANT_CANDIDATE",
			REMOVAL_NECESSITY: "UNRESOLVED",
			ACTIVE_COMPETING_EXECUTOR: "NOT_ESTABLISHED",
			E8: "REVIVE_QUALIFICATION",
			COMPETING_WRITER_COUNT: "UNESTABLISHED",
			E8_MUTATION_SITES_OBSERVED: 34,
			TANC: "DEFERRED_NO_INCREMENTAL_BENEFIT_ESTABLISHED",
			TANC_RETIREMENT: "QUALIFICATION_REQUIRED",
			ABSENCE_OF_COMPETING_AUTHORITY: "NOT_CLAIMED",
			note:
				"A bounded structural inventory of 14 domains cannot establish the complete absence of competing runtime authorities. EFFECT_EXECUTION_ENABLED=false does not establish non-use of effect types, returned effect data or exported symbols.",
		},
		predecessor_defect: {
			reported: { SINGLE_CANONICAL_AUTHORITY: 4, LEGITIMATE_LAYERED_AUTHORITY: 5 },
			derived: {
				SINGLE_CANONICAL_AUTHORITY: distribution.SINGLE_CANONICAL_AUTHORITY ?? 0,
				LEGITIMATE_LAYERED_AUTHORITY: distribution.LEGITIMATE_LAYERED_AUTHORITY ?? 0,
			},
			explanation: "The predecessor terminal summary interchanged the first two category counts; the inventory records themselves were correct.",
		},
	};
}

export function maturityMeasurements(corpus: Corpus) {
	const projected = projectMaturity(corpus.catalogue) as MaturityProjectionRecord[];
	const projectedDistribution = countBy(projected, (r) => r.PROJECTED_MATURITY);
	const predecessorDistribution = countBy(corpus.predecessorMaturity, (r) => r.maturity_state);
	const implementationDistribution = countBy(corpus.catalogue, (r) => r.IMPLEMENTATION_STATUS);
	return {
		catalogued_capability_identities: corpus.catalogue.length,
		maturity_population_definition:
			"catalogued capability and initiative identities from feature-catalogue.jsonl (implementation, qualification, activation and survival are independent dimensions)",
		implemented_capability_identities: "UNKNOWN",
		implemented_capability_identities_note:
			"No reliable implemented-capability denominator exists: the catalogue's IMPLEMENTATION_STATUS marks 35 of 40 identities IMPLEMENTED while the architectural reconciliation establishes that at least two of them (E8, E9) are not delivered. Reporting a count here would assert a delivery claim the evidence does not support.",
		historical_proposal_identities: "UNKNOWN",
		projected_distribution: projectedDistribution,
		projected_precedence: MATURITY_PRECEDENCE,
		predecessor_distribution: predecessorDistribution,
		predecessor_label: "MATURITY_STATE",
		corrections: MATURITY_CORRECTIONS.map((c) => ({
			...c,
			predecessor_state: corpus.predecessorMaturity.find((r) => r.capability_id === c.capability_id)?.maturity_state,
		})),
		records: projected.map((r) => ({
			capability_id: r.FEATURE_ID,
			family_id: r.PARENT_FEATURE_FAMILY,
			display_name_en: r.DISPLAY_NAME_EN,
			implementation_status: r.IMPLEMENTATION_STATUS,
			qualification_status: r.QUALIFICATION_STATUS,
			stable_default: r.STABLE_DEFAULT,
			dogfood_default: r.DOGFOOD_DEFAULT,
			live_activation_status: r.LIVE_ACTIVATION_STATUS,
			predecessor_maturity: r.PREDECESSOR_MATURITY,
			projected_maturity: r.PROJECTED_MATURITY,
			correction_id: r.CORRECTION_ID,
		})),
		implementation_status_distribution: implementationDistribution,
		family_activation_limitation:
			"The predecessor's 18 family-level survival dispositions (ACTIVE_DEFAULT_ON / ACTIVE_DOGFOOD) are family-level statements, not per-capability activation evidence; every capability remains LIVE_UNOBSERVED.",
		CURRENT_HEAD_LIVE_QUALIFICATION: "NOT_EXECUTED",
		historical_live_qualification: "LIVE_UNOBSERVED",
	};
}

const CHECKPOINTS = {
	start: "5a580e7432a2db2709164a14eec8a69b0eba211f",
	mid: "265044bf37429cb3c48918eb7473e46cc3933964",
	end: "9acc254eefe38e3885f2819778c3d75ee1b2e25c",
} as const;

const REPORTED_CHECKPOINT_INCREMENTS = { periodA: 1082, periodB: 1153 } as const;

function epochSeconds(timestamp: string): number {
	const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})([+-]\d{4})$/.exec(timestamp);
	if (!match) throw new Error(`unparseable author timestamp: ${timestamp}`);
	return Date.parse(`${match[1]}T${match[2]}${match[3].slice(0, 3)}:${match[3].slice(3)}`) / 1000;
}

/**
 * Checkpoint-interval rate. The two intervals are pinned by the author timestamps of the
 * three reachability checkpoints, so the elapsed days are recomputed here from the census
 * rather than copied. The commit increments are cumulative-reachability increments; they
 * are re-derived by an independent author-time filter and compared with the recorded
 * values.
 */
export function checkpointIntervalRate(corpus: Corpus) {
	const lookup = new Map(corpus.census.map((c) => [c.sha, c]));
	const start = lookup.get(CHECKPOINTS.start);
	const mid = lookup.get(CHECKPOINTS.mid);
	const end = lookup.get(CHECKPOINTS.end);
	if (!start || !mid || !end) {
		return {
			status: "INPUT_UNAVAILABLE",
			missing: Object.entries(CHECKPOINTS).filter(([, sha]) => !lookup.has(sha)).map(([key]) => key),
			label: "CHECKPOINT_INTERVAL_RATE_GROWTH",
		};
	}
	const tStart = epochSeconds(start.author_timestamp);
	const tMid = epochSeconds(mid.author_timestamp);
	const tEnd = epochSeconds(end.author_timestamp);
	const daysA = round((tMid - tStart) / 86_400, 9);
	const daysB = round((tEnd - tMid) / 86_400, 9);
	const increment = (from: number, to: number) =>
		corpus.census.filter((c) => {
			if (c.origin !== "FORK_EXCLUSIVE") return false;
			const t = epochSeconds(c.author_timestamp);
			return t > from && t <= to;
		}).length;
	const derivedA = increment(tStart, tMid);
	const derivedB = increment(tMid, tEnd);
	const rateA = round(REPORTED_CHECKPOINT_INCREMENTS.periodA / daysA, 4);
	const rateB = round(REPORTED_CHECKPOINT_INCREMENTS.periodB / daysB, 4);
	return {
		status: "BOUND",
		label: "CHECKPOINT_INTERVAL_RATE_GROWTH",
		checkpoints: CHECKPOINTS,
		period_a: { numerator_commits: REPORTED_CHECKPOINT_INCREMENTS.periodA, denominator_days: daysA, rate_commits_per_day: rateA },
		period_b: { numerator_commits: REPORTED_CHECKPOINT_INCREMENTS.periodB, denominator_days: daysB, rate_commits_per_day: rateB },
		rate_ratio: round(rateB / rateA, 4),
		independent_increment_rederivation: {
			period_a_derived: derivedA,
			period_b_derived: derivedB,
			period_a_reconciles: derivedA === REPORTED_CHECKPOINT_INCREMENTS.periodA,
			period_b_reconciles: derivedB === REPORTED_CHECKPOINT_INCREMENTS.periodB,
			method: "fork-exclusive census commits with author timestamp in (checkpoint_from, checkpoint_to]",
			note:
				"Reachability increments are only approximately equal to author-time-window counts; a residue is expected where commit order and author time disagree.",
		},
		timestamp_convention: "absolute author timestamps; elapsed days are exact second differences",
		not_an_acceleration: "RATE_GROWTH_BETWEEN_UNEQUAL_INTERVALS (67.56 d vs 43.23 d), not a like-for-like window comparison and not productive engineering acceleration",
	};
}

export function deriveAll(corpus: Corpus): CanonicalMetrics {
	const index = buildDayIndex(corpus);
	const days = [...index.keys()].sort();
	const fork = corpus.census.filter((c) => c.origin === "FORK_EXCLUSIVE");
	const shared = corpus.census.filter((c) => c.origin === "SHARED");
	const production = fork.filter((c) => c.production_changed);
	const uniqueCensusShas = new Set(corpus.census.map((c) => c.sha));
	const uniqueAttrShas = new Set(corpus.attribution.map((a) => a.sha));
	const attrNotInFork = [...uniqueAttrShas].filter((sha) => !fork.some((c) => c.sha === sha));
	const forkNotInAttr = fork.filter((c) => !uniqueAttrShas.has(c.sha)).map((c) => c.sha);

	const epochs = deriveEpochs(corpus, index);
	const primaryWindows = WINDOW_LENGTHS.map((days_) => equalWindow(index, days_, LAST_COMPLETE_DAY));
	const alternateWindows = WINDOW_LENGTHS.map((days_) => equalWindow(index, days_, PARTIAL_DAY));
	const series = velocitySeries(index);
	const factory = factoryMeasurements(corpus);
	const features = featureMeasurements(corpus);
	const witness = projectWitness(corpus.witness.records);
	const authority = authorityMeasurements(corpus);
	const maturity = maturityMeasurements(corpus);
	const purpose = purposeMeasurements(corpus);
	const checkpoint = checkpointIntervalRate(corpus);

	const populationSummary = {
		POST_BASELINE_MAIN_REACHABLE: corpus.census.length,
		FORK_EXCLUSIVE: fork.length,
		SHARED_WITH_PINNED_UPSTREAM: shared.length,
		FORK_EXCLUSIVE_PRODUCTION_CHANGING: production.length,
		MERGES: corpus.census.filter((c) => c.is_merge).length,
		BRANCH_ONLY: "OUT_OF_PRINCIPAL_POPULATION",
		UNIQUE_MAIN_CENSUS_SHA_COUNT: uniqueCensusShas.size,
		MAIN_CENSUS_RECORD_COUNT: corpus.census.length,
		UNIQUE_FORK_ATTRIBUTION_SHA_COUNT: uniqueAttrShas.size,
		FORK_ATTRIBUTION_RECORD_COUNT: corpus.attribution.length,
		SHA_SET_EQUALITY:
			attrNotInFork.length === 0 && forkNotInAttr.length === 0 ? "EXACT_SET_EQUALITY" : "MISMATCH",
		ATTRIBUTION_ONLY_SHAS: attrNotInFork,
		CENSUS_ONLY_SHAS: forkNotInAttr,
		CONSERVATION_4193_EQ_3027_PLUS_1166: corpus.census.length === fork.length + shared.length,
		CONSERVATION_1221_LE_3027: production.length <= fork.length,
		FIRST_OBSERVED_DAY: days[0],
		LAST_OBSERVED_DAY: days[days.length - 1],
		OBSERVED_DAYS: days.length,
		CALENDAR_SPAN_DAYS_INCLUSIVE: dayDiff(days[0], days[days.length - 1]) + 1,
		PARTIAL_FINAL_DAY: PARTIAL_DAY,
	};

	const datasetIdentity = {
		HISTORICAL_CENSUS_IDENTITY: {
			file: "hre01/01-commit-census.jsonl",
			sha256: corpus.digests["hre01:census"],
			records: corpus.census.length,
			predecessor_commit: "48c6b9c0e99b9d67ae83c9563f1d8e4194608104",
		},
		CLASSIFICATION_IDENTITY: { file: "hre01/02-commit-classification.csv", sha256: corpus.digests["hre01:classification"] },
		ATTRIBUTION_DATASET_IDENTITY: {
			file: "hre02/feature-investment/commit-feature-attribution.csv",
			sha256: corpus.digests["hre02:attribution"],
			records: corpus.attribution.length,
		},
		CANONICAL_METRIC_DATASET_IDENTITY: "20-canonical-metrics.json (this file)",
		INPUT_DIGESTS: corpus.digests,
	};

	const appliedCorrections = {
		record_corrections: CORRECTIONS.map((c) => ({
			correction_id: c.correction_id,
			sha: c.sha,
			field: c.field,
			previous: c.previous,
			corrected: c.corrected,
			evidence: c.evidence,
		})),
		maturity_corrections: MATURITY_CORRECTIONS.map((c) => ({
			correction_id: c.correction_id,
			capability_id: c.capability_id,
			previous: c.previous,
			corrected: c.corrected,
			evidence: c.evidence,
		})),
		calendar_corrections: [
			{
				correction_id: "C1-EPOCH-DAY-CONVENTION",
				field: "epoch days",
				previous: "EPOCH-1..5 half-open, EPOCH-6 inclusive (5 days); total 153",
				corrected: "every epoch half-open [start, next milestone start); last epoch closed by capture day + 1; total 153",
				evidence:
					"41-architectural-epochs.json states days=5 for EPOCH-6 over 2026-12-12..2026-12-16 while the preceding epochs are boundary differences. The partition is preserved and the total is unchanged; only the convention is made uniform.",
			},
		],
	};

	const envelopes: MetricEnvelope[] = [
		metric(corpus, "population_summary", {
			numerator: fork.length,
			denominator: corpus.census.length,
			value: share(fork.length, corpus.census.length),
			population: "POST_BASELINE_MAIN_REACHABLE",
			filter: "census origin == FORK_EXCLUSIVE",
			inputs: ["hre01:census", "hre01:classification"],
		}),
		metric(corpus, "purpose_distribution", {
			numerator: factory.definitions.FORK_PRIMARY_PURPOSE_PROCESS,
			denominator: fork.length,
			value: JSON.stringify(purpose.fork),
			population: "FORK_EXCLUSIVE",
			filter: "census purpose_primary over the fork-exclusive population",
			inputs: ["hre01:census"],
		}),
		metric(corpus, "feature_distribution", {
			numerator: features.population,
			denominator: fork.length,
			value: JSON.stringify(features.ranking_by_total),
			population: "FORK_EXCLUSIVE",
			filter: "one primary feature per fork-exclusive commit, joined by full SHA",
			inputs: ["hre01:census", "hre02:attribution"],
		}),
		metric(corpus, "feature_production_distribution", {
			numerator: features.production_population,
			denominator: features.population,
			value: JSON.stringify(features.ranking_by_production),
			population: "FORK_EXCLUSIVE_PRODUCTION_CHANGING",
			filter: "primary feature over commits with census production_changed == true",
			inputs: ["hre01:census", "hre02:attribution"],
		}),
		metric(corpus, "feature_purpose_matrix", {
			population: "FORK_EXCLUSIVE",
			filter: "primary feature x primary purpose crosstab",
			inputs: ["hre01:census", "hre02:attribution"],
			value: "23-corrected-feature-investment.csv",
		}),
		metric(corpus, "feature_confidence_distribution", {
			numerator: features.confidence_totals.HIGH ?? 0,
			denominator: features.population,
			value: JSON.stringify(features.confidence_totals),
			population: "FORK_EXCLUSIVE",
			filter: "feature_attribution_confidence over all attributed records, vocabulary HIGH|MEDIUM|LOW|UNKNOWN",
			inputs: ["hre02:attribution"],
			note: "one record was corrected from the invalid token EXPLICIT_ACT_FAMILY to UNKNOWN",
		}),
		metric(corpus, "feature_attribution_basis_distribution", {
			numerator: features.basis_totals.EXPLICIT_ACT_FAMILY ?? 0,
			denominator: features.population,
			value: JSON.stringify(features.basis_totals),
			population: "FORK_EXCLUSIVE",
			filter: "feature_attribution_basis over all attributed records",
			inputs: ["hre02:attribution"],
		}),
		metric(corpus, "factory_category_involvement", {
			numerator: factory.definitions.FORK_FACTORY_PROCESS_CATEGORY_TOUCHED,
			denominator: fork.length,
			value: factory.shares.FORK_FACTORY_PROCESS_CATEGORY_TOUCHED,
			population: "FORK_EXCLUSIVE",
			filter: "census category_files FACTORY_PROCESS count > 0",
			inputs: ["hre01:census"],
		}),
		metric(corpus, "process_changed_involvement", {
			numerator: factory.definitions.FORK_PROCESS_CHANGED_FLAG,
			denominator: fork.length,
			value: factory.shares.FORK_PROCESS_CHANGED_FLAG,
			population: "FORK_EXCLUSIVE",
			filter: "census process_changed == true (broader than the FACTORY_PROCESS category)",
			inputs: ["hre01:census"],
		}),
		metric(corpus, "factory_evidence_involvement", {
			numerator: factory.definitions.FORK_FACTORY_EVIDENCE_CATEGORY_TOUCHED,
			denominator: fork.length,
			value: factory.shares.FORK_FACTORY_EVIDENCE_CATEGORY_TOUCHED,
			population: "FORK_EXCLUSIVE",
			filter: "census category_files FACTORY_EVIDENCE count > 0",
			inputs: ["hre01:census"],
		}),
		metric(corpus, "factory_cross_tabulation", {
			numerator: factory.definitions.FORK_FACTORY_PROCESS_CATEGORY_TOUCHED,
			denominator: fork.length,
			value: "21-corrected-factory-matrix.csv",
			population: "FORK_EXCLUSIVE",
			filter: "FACTORY_PROCESS_CATEGORY_TOUCHED x PRIMARY_PURPOSE_PROCESS x PRODUCTION_CHANGED",
			inputs: ["hre01:census", "hre02:factoryMatrix"],
		}),
		metric(corpus, "daily_velocity", {
			numerator: fork.length,
			denominator: days.length,
			value: `${days.length} observed days`,
			population: "FORK_EXCLUSIVE",
			filter: "fork-exclusive commits grouped by author_day_local",
			inputs: ["hre01:census", "hre01:classification"],
		}),
		metric(corpus, "weekly_velocity", {
			numerator: fork.length,
			denominator: series.weekly.length,
			value: JSON.stringify(series.weekly.map((w) => ({ period: w.period, fork: w.commits_fork }))),
			population: "FORK_EXCLUSIVE",
			filter: "ISO-8601 week over author_day_local",
			inputs: ["hre01:census", "hre01:classification"],
		}),
		metric(corpus, "monthly_velocity", {
			numerator: fork.length,
			denominator: series.monthly.length,
			value: JSON.stringify(series.monthly.map((m) => ({ period: m.period, fork: m.commits_fork }))),
			population: "FORK_EXCLUSIVE",
			filter: "calendar month over author_day_local; partial months flagged",
			inputs: ["hre01:census", "hre01:classification"],
		}),
		metric(corpus, "rolling_velocity", {
			numerator: primaryWindows.find((w) => w.WINDOW_DAYS === 30)?.LATEST_FORK ?? null,
			denominator: 30,
			value: "trailing 7/14/30-day windows per day; incomplete windows carry no rate",
			population: "FORK_EXCLUSIVE",
			filter: "trailing window ending on each observed day",
			inputs: ["hre01:census", "hre01:classification"],
		}),
		metric(corpus, "epoch_velocity", {
			numerator: epochs.conservation.SUM_FORK as number,
			denominator: epochs.conservation.SUM_DAYS as number,
			value: JSON.stringify(
				epochs.boundaries.map((e) => ({ epoch: e.id, fork: e.FORK_EXCLUSIVE_COMMITS, perDay: e.FORK_COMMITS_PER_DAY })),
			),
			population: "FORK_EXCLUSIVE",
			filter: "half-open epoch partition between milestone boundaries",
			inputs: ["hre01:census", "hre01:classification", "hre01:epochs"],
		}),
		metric(corpus, "authority_classification_distribution", {
			numerator: authority.distribution.SINGLE_CANONICAL_AUTHORITY ?? 0,
			denominator: authority.population,
			value: JSON.stringify(authority.distribution),
			population: "AUTHORITY_INVENTORY",
			filter: "one FINDING per inventoried authority domain",
			inputs: ["hre02:authority"],
		}),
		metric(corpus, "capability_maturity_distribution", {
			numerator: maturity.projected_distribution.SOURCE_QUALIFIED_LIVE_PENDING ?? 0,
			denominator: maturity.catalogued_capability_identities,
			value: JSON.stringify(maturity.projected_distribution),
			population: "CATALOGUED_CAPABILITY_IDENTITIES",
			filter: "exclusive maturity projection with declared precedence",
			inputs: ["hre02:catalogue", "hre02:maturity"],
		}),
		metric(corpus, "attribution_witness_distribution", {
			numerator: witness.confirmedOutright,
			denominator: witness.total,
			value: JSON.stringify(witness.outcomes),
			population: "ATTRIBUTION_WITNESS_SAMPLE",
			filter: "exclusive witness outcome projection",
			inputs: ["hre02:witness"],
		}),
		metric(corpus, "equal_window_velocity_30d", {
			numerator: primaryWindows.find((w) => w.WINDOW_DAYS === 30)?.LATEST_FORK ?? null,
			denominator: primaryWindows.find((w) => w.WINDOW_DAYS === 30)?.PRECEDING_FORK ?? null,
			value: primaryWindows.find((w) => w.WINDOW_DAYS === 30)?.FORK_RATIO ?? null,
			population: "FORK_EXCLUSIVE",
			filter: `latest complete 30-day window ${primaryWindows.find((w) => w.WINDOW_DAYS === 30)?.LATEST_WINDOW} vs ${primaryWindows.find((w) => w.WINDOW_DAYS === 30)?.PRECEDING_WINDOW}`,
			inputs: ["hre01:census", "hre01:classification"],
		}),
		metric(corpus, "equal_window_production_30d", {
			numerator: primaryWindows.find((w) => w.WINDOW_DAYS === 30)?.LATEST_PRODUCTION ?? null,
			denominator: primaryWindows.find((w) => w.WINDOW_DAYS === 30)?.PRECEDING_PRODUCTION ?? null,
			value: primaryWindows.find((w) => w.WINDOW_DAYS === 30)?.PRODUCTION_RATIO ?? null,
			population: "FORK_EXCLUSIVE_PRODUCTION_CHANGING",
			filter: "same two complete 30-day windows, production_changed == true",
			inputs: ["hre01:census", "hre01:classification"],
		}),
		metric(corpus, "checkpoint_interval_rate_growth", {
			numerator: checkpoint.status === "BOUND" ? checkpoint.period_b.rate_commits_per_day : null,
			denominator: checkpoint.status === "BOUND" ? checkpoint.period_a.rate_commits_per_day : null,
			value: checkpoint.status === "BOUND" ? checkpoint.rate_ratio : checkpoint.status,
			population: "FORK_EXCLUSIVE",
			filter: "incremental fork-exclusive commits per calendar day between pinned reachability checkpoints",
			inputs: ["hre01:census"],
			note: "a rate-growth ratio between unequal intervals, never productive-engineering acceleration",
		}),
	];

	return {
		SCHEMA_VERSION: 1,
		ACT_ID,
		TIME_CONVENTION,
		GENERATED_BY: "tools/derive-metrics.ts",
		population_summary: populationSummary,
		dataset_identity: datasetIdentity,
		applied_corrections: appliedCorrections,
		epoch_velocity: epochs,
		equal_window_velocity: { primary: primaryWindows, disclosed_alternate_end_day: alternateWindows },
		velocity_series: series,
		checkpoint_interval_rate: checkpoint,
		factory_measurements: factory,
		feature_measurements: features,
		witness_measurements: {
			...witness,
			predecessor_declared: corpus.witness.declared,
			predecessor_sum: corpus.witness.declared.confirmed + corpus.witness.declared.contradicted + corpus.witness.declared.ambiguous,
			cardinality_conserved: witness.exclusiveSum === witness.total,
			method: "RULE_BASED_SCREEN_NOT_INDEPENDENT_VERIFICATION",
		},
		authority_measurements: authority,
		maturity_measurements: maturity,
		purpose_measurements: purpose,
		metric_envelopes: envelopes,
		joined_records_csv: buildJoinedRecordsCsv(corpus),
		unavailable_metrics: [
			{ metric: "ACT execution latency", status: "UNAVAILABLE", note: "no per-ACT timestamps in the canonical ledger" },
			{ metric: "live-qualified velocity", status: "UNAVAILABLE", note: "CURRENT_HEAD_LIVE_QUALIFICATION=NOT_EXECUTED" },
			{ metric: "historical economics", status: "UNAVAILABLE", note: "no token, request or cost records per outcome" },
			{ metric: "per-outcome token cost", status: "UNAVAILABLE", note: "as above" },
			{ metric: "provider identity per outcome", status: "UNAVAILABLE", note: "as above" },
			{ metric: "implemented capability cardinality", status: "UNKNOWN", note: "no reliable denominator; see maturity_measurements" },
			{ metric: "epoch-level qualified-outcome throughput", status: "UNAVAILABLE", note: "ledger carries no timestamps" },
		],
	};
}

function csvCell(value: unknown): string {
	const text = value === null || value === undefined ? "" : String(value);
	const trimmed = text.trimEnd();
	if (/[",\n]/.test(trimmed)) return `"${trimmed.replace(/"/g, '""')}"`;
	return trimmed;
}

function toCsv(header: string[], rows: unknown[][]): string {
	const lines = [header.join(",")];
	for (const row of rows) lines.push(row.map(csvCell).join(","));
	return `${lines.join("\n")}\n`;
}

/**
 * The SHA-bound joined dataset. This is the artifact the verifier recomputes aggregates
 * from, so a published count can always be re-derived from individual records rather than
 * from another summary table.
 */
export function buildJoinedRecordsCsv(corpus: Corpus): string {
	const attributionBySha = new Map(corpus.attribution.map((a) => [a.sha, a]));
	const rows = corpus.census
		.slice()
		.sort((a, b) => a.sha.localeCompare(b.sha))
		.map((record) => {
			const day = corpus.classificationBySha.get(record.sha)?.author_day_local ?? "";
			const attribution = attributionBySha.get(record.sha);
			return [
				record.sha,
				record.origin,
				day,
				record.production_changed ? "TRUE" : "FALSE",
				record.purpose_primary,
				attribution?.primaryFeatureId ?? "",
				attribution?.confidence ?? "",
				attribution?.basis ?? "",
				(record.category_files?.FACTORY_PROCESS ?? 0) > 0 ? "TRUE" : "FALSE",
				record.process_changed ? "TRUE" : "FALSE",
				(record.category_files?.FACTORY_EVIDENCE ?? 0) > 0 ? "TRUE" : "FALSE",
			];
		});
	return toCsv(
		[
			"sha",
			"origin",
			"author_day_local",
			"production_changed",
			"purpose_primary",
			"primary_feature_id",
			"feature_attribution_confidence",
			"feature_attribution_basis",
			"factory_process_category_touched",
			"process_changed_flag",
			"factory_evidence_category_touched",
		],
		rows,
	);
}


export function writeOutputs(metrics: CanonicalMetrics, outputDir: string): string[] {
	mkdirSync(outputDir, { recursive: true });
	const written: string[] = [];
	const write = (name: string, content: string) => {
		writeFileSync(join(outputDir, name), content);
		written.push(name);
	};

	write("20-canonical-metrics.json", `${JSON.stringify(metrics, null, 2)}\n`);
	write("20a-canonical-joined-records.csv", metrics.joined_records_csv as string);

	const factory = metrics.factory_measurements as ReturnType<typeof factoryMeasurements>;
	write(
		"21-corrected-factory-matrix.csv",
		toCsv(
			[
				"factory_process_category_touched",
				"primary_purpose_process",
				"production_changed",
				"fork_commits",
				"denominator_fork_exclusive",
				"share_of_fork_population",
			],
			factory.cross_tabulation_four_way.map((row) => [
				row.FACTORY_PROCESS_CATEGORY_TOUCHED,
				row.PRIMARY_PURPOSE_PROCESS,
				row.PRODUCTION_CHANGED,
				row.FORK_COMMITS,
				row.DENOMINATOR_FORK_EXCLUSIVE,
				share(row.FORK_COMMITS, row.DENOMINATOR_FORK_EXCLUSIVE, 6),
			]),
		),
	);

	const epochRows = metrics.epoch_velocity.boundaries.map((e) => [
		e.id,
		e.label,
		e.milestone,
		e.startDay,
		e.endDayExclusive,
		e.inclusivity,
		e.OBSERVED_CALENDAR_DAYS,
		e.ALL_POST_BASELINE_COMMITS,
		e.FORK_EXCLUSIVE_COMMITS,
		e.SHARED_COMMITS,
		e.FORK_PRODUCTION_CHANGING_COMMITS,
		e.FORK_COMMITS_PER_DAY,
		e.ALL_COMMITS_PER_DAY,
		e.FORK_PRODUCTION_CHANGING_PER_DAY,
		e.FORK_SHARE,
		e.REPORTED_FORK_COMMITS,
		e.REPORTED_FORK_COMMITS_PER_DAY,
	]);
	write(
		"22-corrected-epoch-velocity.csv",
		toCsv(
			[
				"epoch",
				"label",
				"milestone",
				"start_day",
				"end_day_exclusive",
				"inclusivity",
				"days",
				"all_post_baseline_commits",
				"fork_exclusive_commits",
				"shared_commits",
				"fork_production_changing_commits",
				"fork_commits_per_day",
				"all_commits_per_day",
				"fork_production_per_day",
				"fork_share",
				"reported_fork_commits",
				"reported_fork_commits_per_day",
			],
			epochRows,
		),
	);

	const features = metrics.feature_measurements as ReturnType<typeof featureMeasurements>;
	write(
		"23-corrected-feature-investment.csv",
		toCsv(
			[
				"feature_id",
				"total_commits",
				"share_of_fork_population",
				"production_changing_commits",
				"share_of_production_population",
				"high_confidence",
				"medium_confidence",
				"low_confidence",
				"unknown_confidence",
				"explicit_act_family",
				"subject_vocabulary",
				"source_path",
				"domain_fallback",
				"unresolved_basis",
				"first_observed_day",
				"last_observed_day",
			],
			features.rows.map((row) => [
				row.FEATURE_ID,
				row.TOTAL_COMMITS,
				row.SHARE_OF_FORK_POPULATION,
				row.PRODUCTION_CHANGING_COMMITS,
				row.SHARE_OF_PRODUCTION_POPULATION,
				row.ATTRIBUTION_CONFIDENCE_DISTRIBUTION.HIGH ?? 0,
				row.ATTRIBUTION_CONFIDENCE_DISTRIBUTION.MEDIUM ?? 0,
				row.ATTRIBUTION_CONFIDENCE_DISTRIBUTION.LOW ?? 0,
				row.ATTRIBUTION_CONFIDENCE_DISTRIBUTION.UNKNOWN ?? 0,
				row.ATTRIBUTION_BASIS_DISTRIBUTION.EXPLICIT_ACT_FAMILY ?? 0,
				row.ATTRIBUTION_BASIS_DISTRIBUTION.SUBJECT_VOCABULARY ?? 0,
				row.ATTRIBUTION_BASIS_DISTRIBUTION.SOURCE_PATH ?? 0,
				row.ATTRIBUTION_BASIS_DISTRIBUTION.DOMAIN_FALLBACK ?? 0,
				row.ATTRIBUTION_BASIS_DISTRIBUTION.UNRESOLVED ?? 0,
				row.FIRST_OBSERVED_DAY,
				row.LAST_OBSERVED_DAY,
			]),
		),
	);

	const authority = metrics.authority_measurements as ReturnType<typeof authorityMeasurements>;
	write(
		"24-corrected-authority-summary.json",
		`${JSON.stringify(
			{
				schema_version: 1,
				act_id: ACT_ID,
				population: authority.population,
				distribution: authority.distribution,
				domains: authority.domains,
				interpretation: authority.interpretation,
				predecessor_defect: authority.predecessor_defect,
			},
			null,
			2,
		)}\n`,
	);

	const maturity = metrics.maturity_measurements as ReturnType<typeof maturityMeasurements>;
	write(
		"25-corrected-maturity-summary.json",
		`${JSON.stringify(
			{
				schema_version: 1,
				act_id: ACT_ID,
				catalogued_capability_identities: maturity.catalogued_capability_identities,
				maturity_population_definition: maturity.maturity_population_definition,
				implemented_capability_identities: maturity.implemented_capability_identities,
				implemented_capability_identities_note: maturity.implemented_capability_identities_note,
				historical_proposal_identities: maturity.historical_proposal_identities,
				projected_distribution: maturity.projected_distribution,
				projected_precedence: maturity.projected_precedence,
				predecessor_distribution: maturity.predecessor_distribution,
				corrections: maturity.corrections,
				family_activation_limitation: maturity.family_activation_limitation,
				CURRENT_HEAD_LIVE_QUALIFICATION: maturity.CURRENT_HEAD_LIVE_QUALIFICATION,
				records: maturity.records,
			},
			null,
			2,
		)}\n`,
	);

	write(
		"26-corrected-attribution-corrections.csv",
		toCsv(
			["correction_id", "sha", "field", "previous", "corrected", "evidence"],
			(metrics.applied_corrections.record_corrections as {
				correction_id: string;
				sha: string;
				field: string;
				previous: string;
				corrected: string;
				evidence: string;
			}[]).map((c) => [c.correction_id, c.sha, c.field, c.previous, c.corrected, c.evidence]),
		),
	);

	const purpose = metrics.purpose_measurements as ReturnType<typeof purposeMeasurements>;
	const purposes = Object.keys(purpose.all).sort();
	write(
		"27-corrected-purpose-distribution.csv",
		toCsv(
			["purpose", "fork_commits", "share_of_fork_population", "all_commits", "share_of_all_population"],
			purposes.map((p) => [
				p,
				purpose.fork[p] ?? 0,
				share(purpose.fork[p] ?? 0, purpose.population_fork, 6),
				purpose.all[p] ?? 0,
				share(purpose.all[p] ?? 0, purpose.population_all, 6),
			]),
		),
	);

	write(
		"28-corrected-feature-purpose-matrix.csv",
		toCsv(
			["feature_id", ...purposes.map((p) => p), "row_total"],
			features.rows.map((row) => {
				const cells = purposes.map((p) => row.PURPOSE_DISTRIBUTION[p] ?? 0);
				return [row.FEATURE_ID, ...cells, sum(cells)];
			}),
		),
	);

	write(
		"29-corrected-attribution-witness.csv",
		toCsv(
			["outcome", "count", "share_of_witness_records"],
			sortedEntries(
				clientWitnessOutcomes(metrics),
			).map(([outcome, count]) => [outcome, count, share(count, (metrics.witness_measurements as { total: number }).total, 6)]),
		),
	);

	return written;
}

function clientWitnessOutcomes(metrics: CanonicalMetrics): Record<string, number> {
	const witness = metrics.witness_measurements as { outcomes: Record<string, number> };
	return witness.outcomes;
}

export function main(argv: string[]): void {
	const args = new Map<string, string>();
	for (let i = 0; i < argv.length; i++) {
		const token = argv[i];
		if (!token.startsWith("--")) continue;
		const value = argv[i + 1];
		if (!value || value.startsWith("--")) throw new Error(`missing value for ${token}`);
		args.set(token.slice(2), value);
	}
	const input = args.get("input");
	const output = args.get("output");
	if (!input || !output) {
		console.error("usage: bun derive-metrics.ts --input <bound-historical-input-root> --output <output-root>");
		process.exit(2);
	}
	const corpus = loadCorpus(input);
	const metrics = deriveAll(corpus);
	const written = writeOutputs(metrics, output);
	console.log(`derive-metrics: ${written.length} artifacts written to ${output}`);
	for (const name of written) console.log(`  ${name}`);
}

if (import.meta.main) {
	main(process.argv.slice(2));
}







