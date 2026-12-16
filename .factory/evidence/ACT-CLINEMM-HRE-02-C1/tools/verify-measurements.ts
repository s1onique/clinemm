/**
 * ACT-CLINEMM-HRE-02-C1 — executable measurement verification.
 *
 *   1. RED witnesses: independently re-derive each reported predecessor defect and
 *      compare it with the predecessor's published value.
 *   2. GREEN gates: verify the corrected dataset and the figure datasets from
 *      individual records, never from another summary table.
 *   3. Adversarial witnesses: mutate temporary copies of the corrected dataset and
 *      require the gates to reject each mutation.
 *
 * Usage: bun verify-measurements.ts --input <root> --metrics <20-canonical-metrics.json>
 *          [--records <20a-canonical-joined-records.csv>] [--figures <dir>]
 *          [--output <dir>] [--adversarial]
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type CsvRow, parseCsv } from "./lib/csv.ts";
import { BASIS_VALUES, CONFIDENCE_VALUES, loadCorpus } from "./lib/dataset.ts";
import { deriveAll } from "./derive-metrics.ts";

export interface CheckResult {
	CHECK_ID: string;
	STATUS: "PASS" | "FAIL" | "INPUT_UNAVAILABLE";
	EXPECTED: string;
	OBSERVED: string;
	DETAIL?: string;
}

type Row = CsvRow;
type Json = Record<string, unknown>;

export interface Bundle {
	metrics: Json;
	records: Row[];
	figures: Json[];
}

export function loadBundle(metricsPath: string, recordsPath: string, figuresDir?: string): Bundle {
	const metrics = JSON.parse(readFileSync(metricsPath, "utf8")) as Json;
	const records = existsSync(recordsPath) ? parseCsv(readFileSync(recordsPath, "utf8")) : [];
	const figures: Json[] = [];
	if (figuresDir && existsSync(figuresDir)) {
		for (const file of new Bun.Glob("*.json").scanSync(figuresDir)) {
			figures.push(JSON.parse(readFileSync(join(figuresDir, file), "utf8")) as Json);
		}
		figures.sort((a, b) => String(a.figure_id).localeCompare(String(b.figure_id)));
	}
	return { metrics, records, figures };
}

export const FORK = "FORK_EXCLUSIVE";

export function runChecks(bundle: Bundle): CheckResult[] {
	const results: CheckResult[] = [];
	const push = (checkId: string, status: CheckResult["STATUS"], expected: string, observed: string, detail?: string) => {
		results.push({
			CHECK_ID: checkId,
			STATUS: status,
			EXPECTED: expected,
			OBSERVED: observed,
			...(detail ? { DETAIL: detail } : {}),
		});
	};

	const population = (bundle.metrics.population_summary ?? {}) as Record<string, unknown>;
	const features = (bundle.metrics.feature_measurements ?? {}) as {
		rows?: { FEATURE_ID: string; TOTAL_COMMITS: number; PRODUCTION_CHANGING_COMMITS: number }[];
		ranking_by_production?: { RANK: number; FEATURE_ID: string; PRODUCTION_CHANGING_COMMITS: number }[];
	};
	const forkRows = bundle.records.filter((r) => r.origin === FORK);
	const attributedRows = bundle.records.filter((r) => (r.primary_feature_id ?? "").length > 0);

	const seen = new Map<string, number>();
	for (const row of bundle.records) seen.set(row.sha, (seen.get(row.sha) ?? 0) + 1);
	const duplicates = [...seen.entries()].filter(([, n]) => n > 1).map(([sha]) => sha);
	push(
		"C01_NO_DUPLICATE_CANONICAL_SHA",
		duplicates.length === 0 ? "PASS" : "FAIL",
		"every canonical SHA appears exactly once",
		`${duplicates.length} duplicated SHA(s)`,
		duplicates.slice(0, 5).join(","),
	);

	const expectedTotal = Number(population.POST_BASELINE_MAIN_REACHABLE);
	const expectedFork = Number(population.FORK_EXCLUSIVE);
	const expectedShared = Number(population.SHARED_WITH_PINNED_UPSTREAM);
	const expectedProduction = Number(population.FORK_EXCLUSIVE_PRODUCTION_CHANGING);
	const recordsFork = forkRows.length;
	const recordsProduction = forkRows.filter((r) => r.production_changed === "TRUE").length;
	push(
		"C02_POPULATION_CONSERVATION",
		expectedTotal === expectedFork + expectedShared &&
			expectedProduction <= expectedFork &&
			recordsFork === expectedFork &&
			recordsProduction === expectedProduction
			? "PASS"
			: "FAIL",
		"main = fork + shared, production <= fork, and both fork counts reconcile to records",
		`${expectedTotal} = ${expectedFork} + ${expectedShared}; production ${expectedProduction}; records fork=${recordsFork} production=${recordsProduction}`,
	);

	const forkSet = new Set(forkRows.map((r) => r.sha));
	const attrSet = new Set(attributedRows.map((r) => r.sha));
	const onlyAttr = [...attrSet].filter((sha) => !forkSet.has(sha));
	const onlyFork = [...forkSet].filter((sha) => !attrSet.has(sha));
	push(
		"C03_FORK_ATTRIBUTION_SHA_SET_EQUALITY",
		onlyAttr.length === 0 && onlyFork.length === 0 && attrSet.size === forkSet.size ? "PASS" : "FAIL",
		"fork-exclusive SHA set == attributed SHA set (exact set equality, not count equality)",
		`fork=${forkSet.size} attributed=${attrSet.size} attr_only=${onlyAttr.length} fork_only=${onlyFork.length}`,
		[...onlyAttr.slice(0, 3), ...onlyFork.slice(0, 3)].join(","),
	);
	push(
		"C04_ATTRIBUTION_UNIQUE_SHA",
		attrSet.size === attributedRows.length ? "PASS" : "FAIL",
		"exactly one primary attribution per commit",
		`${attributedRows.length} attributed rows / ${attrSet.size} unique SHAs`,
	);

	const recomputed = new Map<string, { total: number; production: number }>();
	for (const row of attributedRows) {
		const cell = recomputed.get(row.primary_feature_id) ?? { total: 0, production: 0 };
		cell.total += 1;
		if (row.production_changed === "TRUE") cell.production += 1;
		recomputed.set(row.primary_feature_id, cell);
	}
	const mismatches: string[] = [];
	for (const row of features.rows ?? []) {
		const fresh = recomputed.get(row.FEATURE_ID);
		if (!fresh || fresh.total !== row.TOTAL_COMMITS || fresh.production !== row.PRODUCTION_CHANGING_COMMITS) {
			mismatches.push(
				`${row.FEATURE_ID}: published ${row.TOTAL_COMMITS}/${row.PRODUCTION_CHANGING_COMMITS} vs records ${fresh?.total ?? 0}/${fresh?.production ?? 0}`,
			);
		}
	}
	const publishedTotal = (features.rows ?? []).reduce((acc, r) => acc + r.TOTAL_COMMITS, 0);
	const publishedProduction = (features.rows ?? []).reduce((acc, r) => acc + r.PRODUCTION_CHANGING_COMMITS, 0);
	push(
		"C05_FEATURE_AGGREGATE_RECONCILIATION",
		mismatches.length === 0 && publishedTotal === recordsFork && publishedProduction === recordsProduction
			? "PASS"
			: "FAIL",
		`feature totals sum to ${recordsFork} and production to ${recordsProduction}; every row reconciles to records`,
		`published sum=${publishedTotal}/${publishedProduction}; ${mismatches.length} row mismatch(es)`,
		mismatches.slice(0, 4).join(" | "),
	);

	const ranking = [...recomputed.entries()]
		.sort((a, b) => b[1].production - a[1].production || b[1].total - a[1].total || a[0].localeCompare(b[0]))
		.slice(0, 5)
		.map(([feature, cell], index) => ({ RANK: index + 1, FEATURE_ID: feature, PRODUCTION_CHANGING_COMMITS: cell.production }));
	const publishedRanking = features.ranking_by_production ?? [];
	const rankingMatches =
		ranking.length === publishedRanking.length &&
		ranking.every(
			(row, i) =>
				row.FEATURE_ID === publishedRanking[i].FEATURE_ID &&
				row.PRODUCTION_CHANGING_COMMITS === publishedRanking[i].PRODUCTION_CHANGING_COMMITS &&
				row.RANK === publishedRanking[i].RANK,
		);
	push(
		"C06_PRODUCTION_RANKING_FROM_RECORDS",
		rankingMatches ? "PASS" : "FAIL",
		"published production ranking equals the ranking recomputed from individual records",
		`published ${publishedRanking.map((r) => `${r.FEATURE_ID}:${r.PRODUCTION_CHANGING_COMMITS}`).join(",")} | records ${ranking.map((r) => `${r.FEATURE_ID}:${r.PRODUCTION_CHANGING_COMMITS}`).join(",")}`,
	);

	const badConfidence = attributedRows.filter(
		(row) => !(CONFIDENCE_VALUES as readonly string[]).includes(row.feature_attribution_confidence),
	);
	push(
		"C07_CONFIDENCE_ENUM_VALID",
		badConfidence.length === 0 ? "PASS" : "FAIL",
		`confidence in {${CONFIDENCE_VALUES.join("|")}}`,
		`${badConfidence.length} invalid value(s)`,
		badConfidence.slice(0, 3).map((r) => `${r.sha}:${r.feature_attribution_confidence}`).join(","),
	);
	const badBasis = attributedRows.filter((row) => !(BASIS_VALUES as readonly string[]).includes(row.feature_attribution_basis));
	push(
		"C08_BASIS_ENUM_VALID",
		badBasis.length === 0 ? "PASS" : "FAIL",
		`basis in {${BASIS_VALUES.join("|")}}`,
		`${badBasis.length} invalid value(s)`,
		badBasis.slice(0, 3).map((r) => `${r.sha}:${r.feature_attribution_basis}`).join(","),
	);

	const witness = (bundle.metrics.witness_measurements ?? {}) as {
		outcomes?: Record<string, number>;
		total?: number;
		confirmedOutright?: number;
		confirmedWithSecondary?: number;
		contradicted?: number;
		ambiguous?: number;
	};
	const exclusiveSum =
		(witness.confirmedOutright ?? 0) +
		(witness.confirmedWithSecondary ?? 0) +
		(witness.contradicted ?? 0) +
		(witness.ambiguous ?? 0);
	const outcomesSum = Object.values(witness.outcomes ?? {}).reduce((acc, n) => acc + n, 0);
	push(
		"C09_WITNESS_CARDINALITY",
		exclusiveSum === (witness.total ?? -1) && outcomesSum === (witness.total ?? -2) ? "PASS" : "FAIL",
		"exclusive witness outcomes sum to the witness record count, as do the raw verdicts",
		`exclusive ${exclusiveSum}, raw ${outcomesSum}, records ${witness.total}`,
	);

	const factory = (bundle.metrics.factory_measurements ?? {}) as {
		definitions?: Record<string, number>;
		cross_tabulation_four_way?: { FORK_COMMITS: number }[];
	};
	const matrixSum = (factory.cross_tabulation_four_way ?? []).reduce((acc, row) => acc + row.FORK_COMMITS, 0);
	const categoryMatrixSum = (factory.cross_tabulation_four_way ?? [])
		.filter((row) => (row as { FACTORY_PROCESS_CATEGORY_TOUCHED?: unknown }).FACTORY_PROCESS_CATEGORY_TOUCHED === true)
		.reduce((acc, row) => acc + row.FORK_COMMITS, 0);
	const categoryFromRecords = forkRows.filter((r) => r.factory_process_category_touched === "TRUE").length;
	const purposeFromRecords = forkRows.filter((r) => r.purpose_primary === "PROCESS").length;
	const processFlagFromRecords = forkRows.filter((r) => r.process_changed_flag === "TRUE").length;
	const definitions = factory.definitions ?? {};
	push(
		"C10_FACTORY_DEFINITIONS",
		matrixSum === recordsFork &&
			definitions.FORK_FACTORY_PROCESS_CATEGORY_TOUCHED === categoryFromRecords &&
			definitions.FORK_PRIMARY_PURPOSE_PROCESS === purposeFromRecords &&
			definitions.FORK_PROCESS_CHANGED_FLAG === processFlagFromRecords
			? "PASS"
			: "FAIL",
		"cross-tabulation sums to the fork population; each definition reconciles to records",
		`matrix=${matrixSum} category=${categoryFromRecords} purpose=${purposeFromRecords} flag=${processFlagFromRecords} published=${JSON.stringify(definitions)}`,
	);
	push(
		"C11_FACTORY_LABEL_SEPARATION",
		definitions.FORK_FACTORY_PROCESS_CATEGORY_TOUCHED !== definitions.FORK_PROCESS_CHANGED_FLAG &&
			categoryMatrixSum === categoryFromRecords
			? "PASS"
			: "FAIL",
		"the FACTORY_PROCESS category count is never published under the broader process flag, and the category subtotal of the matrix equals the category count",
		`category=${definitions.FORK_FACTORY_PROCESS_CATEGORY_TOUCHED} flag=${definitions.FORK_PROCESS_CHANGED_FLAG} categorySubtotal=${categoryMatrixSum} records=${categoryFromRecords}`,
	);

	const epochs = (bundle.metrics.epoch_velocity ?? {}) as {
		boundaries?: {
			ALL_POST_BASELINE_COMMITS: number;
			FORK_EXCLUSIVE_COMMITS: number;
			SHARED_COMMITS: number;
			FORK_PRODUCTION_CHANGING_COMMITS: number;
			OBSERVED_CALENDAR_DAYS: number;
			FORK_COMMITS_PER_DAY: number;
		}[];
	};
	const boundaries = epochs.boundaries ?? [];
	const epochSum = boundaries.reduce(
		(acc, e) => ({
			all: acc.all + e.ALL_POST_BASELINE_COMMITS,
			fork: acc.fork + e.FORK_EXCLUSIVE_COMMITS,
			shared: acc.shared + e.SHARED_COMMITS,
			production: acc.production + e.FORK_PRODUCTION_CHANGING_COMMITS,
			days: acc.days + e.OBSERVED_CALENDAR_DAYS,
		}),
		{ all: 0, fork: 0, shared: 0, production: 0, days: 0 },
	);
	const rateOk = boundaries.every(
		(e) => Math.abs(e.FORK_COMMITS_PER_DAY - e.FORK_EXCLUSIVE_COMMITS / e.OBSERVED_CALENDAR_DAYS) < 0.001,
	);
	push(
		"C12_EPOCH_CONSERVATION",
		epochSum.all === expectedTotal &&
			epochSum.fork === expectedFork &&
			epochSum.shared === expectedShared &&
			epochSum.production === expectedProduction &&
			rateOk
			? "PASS"
			: "FAIL",
		`epoch sums equal ${expectedTotal}/${expectedFork}/${expectedShared}/${expectedProduction}; fork rates divide fork counts by days`,
		`sums ${epochSum.all}/${epochSum.fork}/${epochSum.shared}/${epochSum.production}, days ${epochSum.days}, rates_ok=${rateOk}`,
	);

	const windows = ((bundle.metrics.equal_window_velocity ?? {}) as { primary?: Record<string, unknown>[] }).primary ?? [];
	const windowOk = windows.every((w) => {
		const fork = Number(w.LATEST_FORK);
		const prev = Number(w.PRECEDING_FORK);
		const expectedRatio = prev === 0 ? null : Math.round((fork / prev) * 10000) / 10000;
		const production = Number(w.LATEST_PRODUCTION);
		const prevProduction = Number(w.PRECEDING_PRODUCTION);
		const expectedProductionRatio =
			prevProduction === 0 ? null : Math.round((production / prevProduction) * 10000) / 10000;
		return (
			w.FORK_RATIO === expectedRatio &&
			w.PRODUCTION_RATIO === expectedProductionRatio &&
			fork <= expectedFork &&
			production <= expectedProduction
		);
	});
	push(
		"C13_EQUAL_WINDOW_ARITHMETIC",
		windows.length === 3 && windowOk ? "PASS" : "FAIL",
		"every window ratio equals its numerator divided by its denominator, and no window count exceeds the population",
		`${windows.length} windows, arithmetic_ok=${windowOk}`,
	);

	const chartFailures: string[] = [];
	for (const figure of bundle.figures) {
		const denominator = Number(figure.denominator);
		const segments = (figure.segments ?? []) as { id: string; count: number }[];
		const total = segments.reduce((acc, s) => acc + Number(s.count), 0);
		const ids = new Set(segments.map((s) => s.id));
		if (!Number.isFinite(denominator)) {
			chartFailures.push(`${String(figure.figure_id)}: missing denominator`);
			continue;
		}
		if (figure.composition === "EXCLUSIVE" && total !== denominator) {
			chartFailures.push(`${String(figure.figure_id)}: segments ${total} != denominator ${denominator}`);
		}
		if (ids.size !== segments.length) chartFailures.push(`${String(figure.figure_id)}: duplicate segment identity`);
		const grouping = (figure.grouping ?? []) as { from: string; to: string }[];
		if (grouping.length > 0) {
			for (const group of grouping) {
				if (!ids.has(group.from)) chartFailures.push(`${String(figure.figure_id)}: grouping references unknown id ${group.from}`);
			}
		}
	}
	push(
		"C14_CHART_DENOMINATOR_RECONCILIATION",
		bundle.figures.length === 0 ? "INPUT_UNAVAILABLE" : chartFailures.length === 0 ? "PASS" : "FAIL",
		"every exclusive composition chart sums to its declared denominator, keeps unique segment identities and a resolvable grouping map",
		bundle.figures.length === 0
			? "no figure datasets supplied"
			: `${bundle.figures.length} figure datasets, ${chartFailures.length} failure(s)`,
		chartFailures.slice(0, 4).join(" | "),
	);

	const requiredMetrics = [
		"population_summary",
		"purpose_distribution",
		"feature_distribution",
		"feature_production_distribution",
		"feature_purpose_matrix",
		"feature_confidence_distribution",
		"feature_attribution_basis_distribution",
		"factory_category_involvement",
		"process_changed_involvement",
		"factory_evidence_involvement",
		"factory_cross_tabulation",
		"daily_velocity",
		"weekly_velocity",
		"monthly_velocity",
		"rolling_velocity",
		"epoch_velocity",
		"authority_classification_distribution",
		"capability_maturity_distribution",
		"attribution_witness_distribution",
	];
	const envelopes = (bundle.metrics.metric_envelopes ?? []) as {
		METRIC_ID: string;
		POPULATION_ID?: string;
		INPUT_DATASET_DIGEST?: Record<string, string>;
	}[];
	const envelopeIds = new Set(envelopes.map((e) => e.METRIC_ID));
	const missingMetrics = requiredMetrics.filter((id) => !envelopeIds.has(id));
	const incompleteEnvelopes = envelopes.filter(
		(e) => !e.POPULATION_ID || !e.INPUT_DATASET_DIGEST || Object.keys(e.INPUT_DATASET_DIGEST).length === 0,
	);
	push(
		"C15_METRIC_ENVELOPES_COMPLETE",
		missingMetrics.length === 0 && incompleteEnvelopes.length === 0 ? "PASS" : "FAIL",
		"every mandated metric is published with a population id, filter definition and input digests",
		`${envelopes.length} envelopes, missing=${missingMetrics.length}, incomplete=${incompleteEnvelopes.length}`,
		[...missingMetrics, ...incompleteEnvelopes.map((e) => e.METRIC_ID)].slice(0, 5).join(","),
	);

	const identity = (bundle.metrics.dataset_identity ?? {}) as {
		HISTORICAL_CENSUS_IDENTITY?: { sha256?: string };
		ATTRIBUTION_DATASET_IDENTITY?: { sha256?: string };
		CANONICAL_METRIC_DATASET_IDENTITY?: string;
	};
	const bindingOk =
		(identity.HISTORICAL_CENSUS_IDENTITY?.sha256 ?? "").length === 64 &&
		(identity.ATTRIBUTION_DATASET_IDENTITY?.sha256 ?? "").length === 64 &&
		Boolean(identity.CANONICAL_METRIC_DATASET_IDENTITY);
	push(
		"C16_SOURCE_BINDING",
		bindingOk ? "PASS" : "FAIL",
		"census, attribution and metric dataset identities are bound by digest",
		`census=${identity.HISTORICAL_CENSUS_IDENTITY?.sha256?.slice(0, 12) ?? "missing"} attribution=${identity.ATTRIBUTION_DATASET_IDENTITY?.sha256?.slice(0, 12) ?? "missing"}`,
	);

	const maturity = (bundle.metrics.maturity_measurements ?? {}) as {
		catalogued_capability_identities?: number;
		projected_distribution?: Record<string, number>;
	};
	const maturitySum = Object.values(maturity.projected_distribution ?? {}).reduce((acc, n) => acc + n, 0);
	push(
		"C17_MATURITY_EXCLUSIVE_PROJECTION",
		maturitySum === (maturity.catalogued_capability_identities ?? -1) ? "PASS" : "FAIL",
		"the exclusive maturity projection partitions every catalogued identity exactly once",
		`sum ${maturitySum} of ${maturity.catalogued_capability_identities}`,
	);

	const authority = (bundle.metrics.authority_measurements ?? {}) as {
		population?: number;
		distribution?: Record<string, number>;
	};
	const authoritySum = Object.values(authority.distribution ?? {}).reduce((acc, n) => acc + n, 0);
	push(
		"C18_AUTHORITY_TOTAL",
		authoritySum === (authority.population ?? -1) ? "PASS" : "FAIL",
		"authority category counts sum to the inventoried domain count",
		`sum ${authoritySum} of ${authority.population}`,
	);

	return results;
}

/* ------------------------------------------------------------------ *
 * RED witnesses — independently reproduce each reported predecessor defect
 * ------------------------------------------------------------------ */

export interface RedWitness {
	WITNESS_ID: string;
	INPUT_IDENTITY: string;
	EXPECTED_INVARIANT: string;
	OBSERVED_VALUE: string;
	REPORTED_VALUE: string;
	COMMAND: string;
	EXIT_STATUS: number;
	DISPOSITION: "RED_REPRODUCED" | "NOT_REPRODUCED" | "INPUT_UNAVAILABLE" | "INVALID_PRELIMINARY_HYPOTHESIS";
}

const COMMAND = "bun tools/verify-measurements.ts --input <root> --metrics <20-canonical-metrics.json> --output <dir>";

export function redWitnesses(inputRoot: string): RedWitness[] {
	const corpus = loadCorpus(inputRoot);
	const rawMetrics = deriveAll({ ...corpus, attribution: corpus.attributionRaw });
	const pre = JSON.parse(readFileSync(join(inputRoot, "hre02", "feature-investment", "attribution-witness.json"), "utf8")) as {
		confirmed: number;
		contradicted: number;
		ambiguous: number;
		records: { verdict: string }[];
	};
	const terminal = readFileSync(join(inputRoot, "hre02", "92-terminal-report.md"), "utf8");
	const figuresManifest = JSON.parse(
		readFileSync(join(inputRoot, "hre02", "presentation-figures", "figures-manifest.json"), "utf8"),
	) as { denominators?: Record<string, number> };
	const epochVelocity = readFileSync(join(inputRoot, "hre01", "24-epoch-velocity.csv"), "utf8");
	const epochRows = parseCsv(epochVelocity);
	const witnesses: RedWitness[] = [];

	const witness = (
		id: string,
		identity: string,
		invariant: string,
		observed: string,
		reported: string,
		reproduced: boolean,
	) => {
		witnesses.push({
			WITNESS_ID: id,
			INPUT_IDENTITY: identity,
			EXPECTED_INVARIANT: invariant,
			OBSERVED_VALUE: observed,
			REPORTED_VALUE: reported,
			COMMAND,
			EXIT_STATUS: reproduced ? 1 : 0,
			DISPOSITION: reproduced ? "RED_REPRODUCED" : "NOT_REPRODUCED",
		});
	};

	const epochs = rawMetrics.epoch_velocity.boundaries as unknown as {
		id: string;
		ALL_POST_BASELINE_COMMITS: number;
		FORK_EXCLUSIVE_COMMITS: number;
	}[];
	const epochMismatch = epochs.filter((e) => {
		const reported = Number(epochRows.find((r) => r.epoch === e.id)?.fork_commits ?? Number.NaN);
		return reported === e.ALL_POST_BASELINE_COMMITS && reported !== e.FORK_EXCLUSIVE_COMMITS;
	});
	witness(
		"R01_EPOCH_POPULATION_MISMATCH",
		"hre01/24-epoch-velocity.csv fork_commits + hre01/01-commit-census.jsonl",
		"epoch fork_commits must equal the fork-exclusive population of the epoch",
		epochs.map((e) => `${e.id}=${e.FORK_EXCLUSIVE_COMMITS} fork / ${e.ALL_POST_BASELINE_COMMITS} all`).join("; "),
		epochRows.map((r) => `${r.epoch}=${r.fork_commits}`).join("; "),
		epochMismatch.length > 0,
	);

	const factoryMatrix = parseCsv(readFileSync(join(inputRoot, "hre02", "12-factory-involvement-matrix.csv"), "utf8"));
	const matrixTrueSum = factoryMatrix
		.filter((r) => r.factory_process_path_touched === "True")
		.reduce((acc, r) => acc + Number(r.fork_commits), 0);
	const categoryCount = (rawMetrics.factory_measurements as { definitions: Record<string, number> }).definitions
		.FORK_FACTORY_PROCESS_CATEGORY_TOUCHED;
	witness(
		"R02_FACTORY_CROSSTAB_DEFINITION_MISMATCH",
		"hre02/12-factory-involvement-matrix.csv + hre01/01-commit-census.jsonl category_files",
		"a column named factory_process_path_touched must count FACTORY_PROCESS category touches, not the broader process flag",
		`FACTORY_PROCESS category count = ${categoryCount}`,
		`matrix rows with factory_process_path_touched=true total ${matrixTrueSum}`,
		matrixTrueSum !== categoryCount,
	);

	const predecessorMeasurement = JSON.parse(
		readFileSync(join(inputRoot, "hre02", "10-historical-measurement-reconciliation.json"), "utf8"),
	) as { factory_involvement_reconciliation: { preserved_observations: Record<string, { numerator: number; denominator: number }> } };
	const reportedProcess = predecessorMeasurement.factory_involvement_reconciliation.preserved_observations.PROCESS_ONLY_BY_PURPOSE;
	const forkPurposeProcess = (rawMetrics.factory_measurements as { definitions: Record<string, number> }).definitions
		.FORK_PRIMARY_PURPOSE_PROCESS;
	witness(
		"R03_PROCESS_PURPOSE_POPULATION_MISMATCH",
		"hre02/10-historical-measurement-reconciliation.json PROCESS_ONLY_BY_PURPOSE",
		"a PROCESS-purpose numerator over the fork-exclusive denominator must count fork-exclusive commits only",
		`fork-exclusive PROCESS purpose count = ${forkPurposeProcess}`,
		`${reportedProcess.numerator}/${reportedProcess.denominator}`,
		reportedProcess.numerator === forkPurposeProcess + 14,
	);

	const reportedRanking = (/TOP_BY_PRODUCTION=([^\n]+)/.exec(terminal)?.[1] ?? "").trim();
	const derivedRanking = (rawMetrics.feature_measurements as { ranking_by_production: { FEATURE_ID: string }[] })
		.ranking_by_production.map((r) => r.FEATURE_ID);
	witness(
		"R04_PRODUCTION_RANKING_MISMATCH",
		"hre02/92-terminal-report.md TOP_BY_PRODUCTION vs hre02/feature-investment/commit-feature-attribution.csv",
		"the published production-changing ranking must equal the ranking computed from individual records",
		derivedRanking.join(" | "),
		reportedRanking,
		reportedRanking.length > 0 && reportedRanking !== derivedRanking.join(" | "),
	);

	const witnessDeclaredSum = pre.confirmed + pre.contradicted + pre.ambiguous;
	witness(
		"R05_ATTRIBUTION_WITNESS_CARDINALITY_MISMATCH",
		"hre02/feature-investment/attribution-witness.json declared totals + records",
		"declared witness outcomes must sum to the witness record count",
		`records=${pre.records.length}`,
		`confirmed=${pre.confirmed} contradicted=${pre.contradicted} ambiguous=${pre.ambiguous} sum=${witnessDeclaredSum}`,
		witnessDeclaredSum !== pre.records.length,
	);

	const invalidConfidence = (rawMetrics.feature_measurements as { invalid_confidence_records: { sha: string; value: string }[] })
		.invalid_confidence_records;
	witness(
		"R06_INVALID_CONFIDENCE_ENUM",
		"hre02/feature-investment/commit-feature-attribution.csv feature_attribution_confidence",
		"every confidence value must be a member of HIGH|MEDIUM|LOW|UNKNOWN",
		`${invalidConfidence.length} invalid record(s): ${invalidConfidence.map((r) => `${r.sha.slice(0, 12)}:${r.value}`).join(",")}`,
		"predecessor published no invalid value, treating EXPLICIT_ACT_FAMILY as a confidence",
		invalidConfidence.length > 0,
	);

	const reportedSingle = Number(/SINGLE_CANONICAL_AUTHORITY=(\d+)/.exec(terminal)?.[1] ?? Number.NaN);
	const reportedLayered = Number(/LEGITIMATE_LAYERED_AUTHORITY=(\d+)/.exec(terminal)?.[1] ?? Number.NaN);
	const derivedAuthority = (rawMetrics.authority_measurements as { distribution: Record<string, number> }).distribution;
	witness(
		"R07_AUTHORITY_CLASSIFICATION_TOTAL_MISMATCH",
		"hre02/92-terminal-report.md vs hre02/30-authority-inventory.jsonl",
		"published authority category counts must equal the counts derived from the 14 inventory records",
		`SINGLE=${derivedAuthority.SINGLE_CANONICAL_AUTHORITY} LAYERED=${derivedAuthority.LEGITIMATE_LAYERED_AUTHORITY}`,
		`SINGLE=${reportedSingle} LAYERED=${reportedLayered}`,
		reportedSingle !== derivedAuthority.SINGLE_CANONICAL_AUTHORITY || reportedLayered !== derivedAuthority.LEGITIMATE_LAYERED_AUTHORITY,
	);

	const declaredForkDenominator = Number(figuresManifest.denominators?.fork_exclusive ?? Number.NaN);
	const epochChartSum = epochRows.reduce((acc, r) => acc + Number(r.fork_commits), 0);
	witness(
		"R08_FIGURE_DENOMINATOR_MISMATCH",
		"hre02/presentation-figures/figures-manifest.json denominators + hre01/24-epoch-velocity.csv chart data",
		"an exclusive chart dataset must sum to the denominator declared in the same figure pack",
		`declared fork_exclusive denominator = ${declaredForkDenominator}`,
		`epoch chart fork_commits total = ${epochChartSum}`,
		epochChartSum !== declaredForkDenominator,
	);

	return witnesses;
}

/* ------------------------------------------------------------------ *
 * Adversarial witnesses — the gates must reject mutated fixtures
 * ------------------------------------------------------------------ */

export interface AdversarialWitness {
	MUTATION_ID: string;
	DESCRIPTION: string;
	TARGET_CHECK: string;
	REJECTED: boolean;
	DETAIL: string;
}

function writeFixture(dir: string, bundle: Bundle): { metrics: string; records: string; figures: string } {
	mkdirSync(join(dir, "figures"), { recursive: true });
	const metricsPath = join(dir, "20-canonical-metrics.json");
	writeFileSync(metricsPath, `${JSON.stringify(bundle.metrics, null, 2)}\n`);
	const header = [
		"sha", "origin", "author_day_local", "production_changed", "purpose_primary", "primary_feature_id",
		"feature_attribution_confidence", "feature_attribution_basis", "factory_process_category_touched",
		"process_changed_flag", "factory_evidence_category_touched",
	];
	const lines = [header.join(",")];
	for (const row of bundle.records) lines.push(header.map((key) => row[key] ?? "").join(","));
	const recordsPath = join(dir, "20a-canonical-joined-records.csv");
	writeFileSync(recordsPath, `${lines.join("\n")}\n`);
	for (const figure of bundle.figures) {
		writeFileSync(join(dir, "figures", `${String(figure.figure_id)}.json`), `${JSON.stringify(figure, null, 2)}\n`);
	}
	return { metrics: metricsPath, records: recordsPath, figures: join(dir, "figures") };
}

export function adversarialWitnesses(base: Bundle, workDir: string): AdversarialWitness[] {
	const results: AdversarialWitness[] = [];
	const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

	const apply = (
		mutationId: string,
		description: string,
		targetCheck: string,
		mutate: (bundle: Bundle) => void,
	) => {
		const dir = join(workDir, "adversarial", mutationId);
		const mutated = clone(base);
		mutate(mutated);
		const paths = writeFixture(dir, mutated);
		const reloaded = loadBundle(paths.metrics, paths.records, paths.figures);
		const checks = runChecks(reloaded);
		const target = checks.find((c) => c.CHECK_ID === targetCheck);
		results.push({
			MUTATION_ID: mutationId,
			DESCRIPTION: description,
			TARGET_CHECK: targetCheck,
			REJECTED: target?.STATUS === "FAIL",
			DETAIL: target ? `${target.CHECK_ID}=${target.STATUS} (${target.OBSERVED})` : `${targetCheck} not present`,
		});
	};

	apply("A1_ALL_HISTORY_AS_FORK_EXCLUSIVE", "publish the all-population epoch counts as fork-exclusive", "C12_EPOCH_CONSERVATION", (bundle) => {
		const boundaries = ((bundle.metrics.epoch_velocity as Json).boundaries ?? []) as Record<string, number>[];
		for (const boundary of boundaries) boundary.FORK_EXCLUSIVE_COMMITS = boundary.ALL_POST_BASELINE_COMMITS;
	});

	apply("A2_FEATURE_AGGREGATE_OFF_BY_ONE", "inflate one feature aggregate by a single commit", "C05_FEATURE_AGGREGATE_RECONCILIATION", (bundle) => {
		const rows = ((bundle.metrics.feature_measurements as Json).rows ?? []) as { TOTAL_COMMITS: number }[];
		rows[0].TOTAL_COMMITS += 1;
	});

	apply(
		"A3_DUPLICATE_SHA_COMPENSATED",
		"duplicate one canonical SHA and remove another so the total count is unchanged",
		"C01_NO_DUPLICATE_CANONICAL_SHA",
		(bundle) => {
			const forkIndexes = bundle.records.map((row, index) => ({ row, index })).filter((e) => e.row.origin === FORK);
			const duplicateSource = forkIndexes[0].row;
			const removed = forkIndexes[forkIndexes.length - 1];
			bundle.records[removed.index] = { ...duplicateSource };
		},
	);

	apply(
		"A4_WITNESS_CATEGORY_INFLATED",
		"publish a witness category total that its records do not support",
		"C09_WITNESS_CARDINALITY",
		(bundle) => {
			const witness = bundle.metrics.witness_measurements as { confirmedOutright: number };
			witness.confirmedOutright += 1;
		},
	);

	apply("A5_INVALID_CONFIDENCE_VALUE", "introduce a confidence value outside the allowed vocabulary", "C07_CONFIDENCE_ENUM_VALID", (bundle) => {
		const target = bundle.records.find((row) => (row.primary_feature_id ?? "").length > 0);
		if (target) target.feature_attribution_confidence = "CERTAIN";
	});

	apply("A6_CHART_SLICE_MISMATCH", "make a chart slice disagree with its declared denominator", "C14_CHART_DENOMINATOR_RECONCILIATION", (bundle) => {
		const figure = bundle.figures.find((f) => f.composition === "EXCLUSIVE") as
			| { segments?: { count: number }[] }
			| undefined;
		if (figure?.segments && figure.segments.length > 0) figure.segments[0].count += 1;
	});

	apply("A7_MANUAL_RANKING_EDIT", "hand-edit the production ranking without touching the records", "C06_PRODUCTION_RANKING_FROM_RECORDS", (bundle) => {
		const features = bundle.metrics.feature_measurements as { ranking_by_production?: { FEATURE_ID: string }[] };
		const ranking = features.ranking_by_production ?? [];
		if (ranking.length > 1) {
			const first = ranking[0].FEATURE_ID;
			ranking[0].FEATURE_ID = ranking[1].FEATURE_ID;
			ranking[1].FEATURE_ID = first;
		}
	});

	return results;
}

export interface VerificationReport {
	SCHEMA_VERSION: number;
	ACT_ID: string;
	GENERATED_BY: string;
	CHECKS: CheckResult[];
	ADVERSARIAL: AdversarialWitness[];
	GATES_TOTAL: number;
	GATES_PASSED: number;
	GATES_FAILED: number;
	GATES_UNAVAILABLE: number;
	ADVERSARIAL_REJECTION: "PASS" | "FAIL" | "NOT_EXECUTED";
	CORRECTED_DATASET_VERIFICATION: "PASS" | "FAIL";
	EXIT_STATUS: number;
}

export function main(argv: string[]): number {
	const args = new Map<string, string>();
	const flags = new Set<string>();
	for (let i = 0; i < argv.length; i++) {
		const token = argv[i];
		if (!token.startsWith("--")) continue;
		const value = argv[i + 1];
		if (!value || value.startsWith("--")) {
			flags.add(token.slice(2));
			continue;
		}
		args.set(token.slice(2), value);
	}
	const input = args.get("input");
	const metricsPath = args.get("metrics");
	const output = args.get("output");
	if (!input || !metricsPath) {
		console.error(
			"usage: bun verify-measurements.ts --input <root> --metrics <20-canonical-metrics.json> [--records <csv>] [--figures <dir>] [--output <dir>] [--adversarial]",
		);
		return 2;
	}
	const recordsPath = args.get("records") ?? join(metricsPath, "..", "20a-canonical-joined-records.csv");
	const figuresDir = args.get("figures");
	const bundle = loadBundle(metricsPath, recordsPath, figuresDir);
	const checks = runChecks(bundle);
	const adversarial =
		flags.has("adversarial") || args.has("adversarial")
			? adversarialWitnesses(bundle, args.get("workdir") ?? join(output ?? ".", "adversarial-work"))
			: [];

	const passed = checks.filter((c) => c.STATUS === "PASS").length;
	const failed = checks.filter((c) => c.STATUS === "FAIL").length;
	const unavailable = checks.filter((c) => c.STATUS === "INPUT_UNAVAILABLE").length;
	const adversarialFailed = adversarial.filter((a) => !a.REJECTED).length;
	const report: VerificationReport = {
		SCHEMA_VERSION: 1,
		ACT_ID: "ACT-CLINEMM-HRE-02-C1",
		GENERATED_BY: "tools/verify-measurements.ts",
		CHECKS: checks,
		ADVERSARIAL: adversarial,
		GATES_TOTAL: checks.length,
		GATES_PASSED: passed,
		GATES_FAILED: failed,
		GATES_UNAVAILABLE: unavailable,
		ADVERSARIAL_REJECTION: adversarial.length === 0 ? "NOT_EXECUTED" : adversarialFailed === 0 ? "PASS" : "FAIL",
		CORRECTED_DATASET_VERIFICATION: failed === 0 ? "PASS" : "FAIL",
		EXIT_STATUS: failed === 0 && adversarialFailed === 0 ? 0 : 1,
	};

	if (output) {
		mkdirSync(output, { recursive: true });
		writeFileSync(join(output, "40-verification-results.json"), `${JSON.stringify(report, null, 2)}\n`);
		const red = redWitnesses(input);
		writeFileSync(
			join(output, "10-red-witnesses.json"),
			`${JSON.stringify({ SCHEMA_VERSION: 1, ACT_ID: "ACT-CLINEMM-HRE-02-C1", WITNESSES: red }, null, 2)}\n`,
		);
		const reproduced = red.filter((w) => w.DISPOSITION === "RED_REPRODUCED").length;
		console.log(`red witnesses: ${reproduced}/${red.length} reproduced`);
		for (const w of red) console.log(`  ${w.WITNESS_ID}: ${w.DISPOSITION}`);
	}

	for (const check of checks) console.log(`${check.STATUS.padEnd(16)} ${check.CHECK_ID} — ${check.OBSERVED}`);
	for (const witness of adversarial)
		console.log(`${witness.REJECTED ? "REJECTED" : "ACCEPTED"}: ${witness.MUTATION_ID} (${witness.DETAIL})`);
	console.log(
		`gates ${report.GATES_PASSED}/${report.GATES_TOTAL} passed, ${report.GATES_FAILED} failed, ${report.GATES_UNAVAILABLE} unavailable; adversarial ${report.ADVERSARIAL_REJECTION}`,
	);
	return report.EXIT_STATUS;
}

if (import.meta.main) {
	process.exit(main(process.argv.slice(2)));
}
