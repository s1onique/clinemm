/**
 * Bound historical dataset loader for ACT-CLINEMM-HRE-02-C1.
 *
 * The loader reads the frozen predecessor records, applies ONLY the corrections
 * recorded below, and exposes the joined population. Every aggregate is derived
 * downstream by `derive-metrics.ts`; no percentage table, ranking or count lives here.
 *
 * Input layout (`--input <root>`):
 *   <root>/hre01/    extracted HRE-01 archive (58 manifest members verified)
 *   <root>/hre02/    HRE-02 (+A1) evidence tree, read-only
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type CsvRow, csvBool, parseCsv } from "./csv.ts";

export interface CensusRecord {
	sha: string;
	author_timestamp: string;
	subject: string;
	origin: string;
	population: string;
	is_merge: boolean;
	domain_primary: string;
	purpose_primary: string;
	act_ids: string[];
	act_families: string[];
	production_changed: boolean;
	tests_changed: boolean;
	process_changed: boolean;
	evidence_changed: boolean;
	documentation_changed: boolean;
	category_files: Record<string, number>;
}

export interface AttributionRecord {
	sha: string;
	authorDayLocal: string;
	primaryFeatureId: string;
	secondaryFeatureIds: string[];
	confidence: string;
	basis: string;
	purposePrimary: string;
	domainPrimary: string;
	productionChanged: boolean;
	testsChanged: boolean;
	categoryFiles: Record<string, number>;
	subject: string;
	/** true when a recorded C1 correction touched this record */
	corrected: boolean;
}

export interface WitnessRecord {
	sha: string;
	subject: string;
	assigned: string;
	basis: string;
	confidence: string;
	competingCandidate: string | null;
	verdict: string;
}

export interface AuthorityRecord {
	DOMAIN: string;
	DECISION_OWNER: string;
	ROLE: string;
	FINDING: string;
	EVIDENCE_LEVEL: string;
}

export interface CatalogueRecord {
	FEATURE_ID: string;
	PARENT_FEATURE_FAMILY: string;
	DISPLAY_NAME_EN: string;
	DISPLAY_NAME_RU: string;
	CURRENT_SOURCE_PATHS: string;
	IMPLEMENTATION_STATUS: string;
	QUALIFICATION_STATUS: string;
	STABLE_DEFAULT: boolean | null;
	DOGFOOD_DEFAULT: boolean | null;
	LIVE_ACTIVATION_STATUS: string;
	MATURITY_STATE: string;
	EVIDENCE_LEVEL: string;
}

export interface EpochRecord {
	id: string;
	label: string;
	startDay: string;
	endDay: string;
	days: number;
	milestone: string;
	reportedForkCommits: number;
	reportedPerDayFork: number;
	reportedPerDayProduction: number;
}

/** Allowed enumerations (schema guard, not a suggestion). */
export const CONFIDENCE_VALUES = ["HIGH", "MEDIUM", "LOW", "UNKNOWN"] as const;
export const BASIS_VALUES = [
	"EXPLICIT_ACT_FAMILY",
	"SUBJECT_VOCABULARY",
	"SOURCE_PATH",
	"DOMAIN_FALLBACK",
	"UNRESOLVED",
] as const;

export function sha256Bytes(bytes: Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Recorded record-level corrections. Each entry is a deliberate, evidenced metadata
 * repair of a frozen predecessor record. Nothing else is rewritten.
 */
export const CORRECTIONS = [
	{
		correction_id: "C1-CONFIDENCE-ENUM-F14",
		sha: "bc17f09e3001f113a76f3dd047499096a8b766b2",
		field: "feature_attribution_confidence",
		previous: "EXPLICIT_ACT_FAMILY",
		corrected: "UNKNOWN",
		evidence:
			"feature_attribution_confidence held the attribution-BASIS token EXPLICIT_ACT_FAMILY, which is not a confidence value. The commit subject carries an explicit ACT identity (ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01) and the sibling F14 record (972a5ef2) already reads HIGH/EXPLICIT_ACT_FAMILY. The original confidence is not recoverable from the committed records, so D06 requires UNKNOWN rather than an inferred HIGH.",
	},
	{
		correction_id: "C1-BASIS-ENUM-F14",
		sha: "bc17f09e3001f113a76f3dd047499096a8b766b2",
		field: "feature_attribution_basis",
		previous: "F14",
		corrected: "EXPLICIT_ACT_FAMILY",
		evidence:
			"feature_attribution_basis held the feature id F14; the two columns were transposed on this single row. The subject is an explicit ACT identity, which is exactly the EXPLICIT_ACT_FAMILY basis declared in feature-attribution-rules.json.",
	},
] as const;

export const MATURITY_CORRECTIONS = [
	{
		correction_id: "C1-MATURITY-E8",
		capability_id: "CAP-E8-LEGACY-WRITER-RETIREMENT",
		previous: "EXPERIMENTAL_OR_DISABLED",
		corrected: "IMPLEMENTATION_INCOMPLETE",
		evidence:
			"40-elmization-reconciliation.md records E8 as UNFINISHED with 34 live TurnStateTracker mutation sites and recommends QUALIFY_BEFORE_RETIREMENT; 51-necessity-matrix.csv records the E8 invariant as still necessary. The identity is an incomplete retirement initiative, not a disabled capability.",
	},
	{
		correction_id: "C1-MATURITY-E9",
		capability_id: "CAP-E9-EFFECT-INTERPRETER",
		previous: "EXPERIMENTAL_OR_DISABLED",
		corrected: "DORMANT_CANDIDATE",
		evidence:
			"42-effect-interpreter-reconciliation.md classifies E9 as PARTIALLY_SATISFIED/SUPERSEDED as a general mechanism with EFFECT_EXECUTION_ENABLED=false, and records the residual algebra as a DORMANT_CANDIDATE. EXPERIMENTAL_OR_DISABLED conflated a superseded general interpreter with an experimental feature; removal necessity stays UNRESOLVED so the identity is neither retired nor delivered.",
	},
] as const;

/**
 * Exclusive maturity projection precedence. Applied in order; the first matching rule
 * wins, so every catalogued identity lands in exactly one bucket.
 */
export const MATURITY_PRECEDENCE = [
	"SUPERSEDED_OR_RETIRED",
	"DORMANT_CANDIDATE",
	"IMPLEMENTATION_INCOMPLETE",
	"EXPERIMENTAL_OR_DISABLED",
	"SOURCE_QUALIFIED_LIVE_PENDING",
	"UNRESOLVED_STATUS",
] as const;

export type MaturityState = (typeof MATURITY_PRECEDENCE)[number];

export interface WitnessCounts {
	total: number;
	outcomes: Record<string, number>;
	confirmedOutright: number;
	confirmedWithSecondary: number;
	contradicted: number;
	ambiguous: number;
	exclusiveSum: number;
	declaredOverlapNote: string | null;
}

function readJsonl<T>(path: string): T[] {
	return readFileSync(path, "utf8")
		.split("\n")
		.filter((l) => l.trim().length > 0)
		.map((l) => JSON.parse(l) as T);
}

export const INPUT_FILES = {
	census: "01-commit-census.jsonl",
	classification: "02-commit-classification.csv",
	epochs: "41-architectural-epochs.json",
	epochVelocity: "24-epoch-velocity.csv",
	acceleration: "25-acceleration-comparisons.json",
	purposeInvestment: "11-purpose-investment.csv",
	factoryInvestment: "35-factory-investment.csv",
	categoryChurn: "13-file-category-churn.csv",
} as const;

export const PREDECESSOR_FILES = {
	attribution: "feature-investment/commit-feature-attribution.csv",
	witness: "feature-investment/attribution-witness.json",
	catalogue: "feature-investment/feature-catalogue.jsonl",
	maturity: "feature-investment/feature-maturity.csv",
	authority: "30-authority-inventory.jsonl",
	factoryMatrix: "12-factory-involvement-matrix.csv",
	familyInventory: "20-capability-family-inventory.jsonl",
	measurement: "10-historical-measurement-reconciliation.json",
	gates: "91-acceptance-gates.json",
	figuresManifest: "presentation-figures/figures-manifest.json",
} as const;

export interface Corpus {
	census: CensusRecord[];
	classificationBySha: Map<string, CsvRow>;
	attribution: AttributionRecord[];
	attributionRaw: AttributionRecord[];
	witness: { declared: Record<string, number>; records: WitnessRecord[] };
	authority: AuthorityRecord[];
	catalogue: CatalogueRecord[];
	predecessorMaturity: CsvRow[];
	epochsDeclared: EpochRecord[];
	purposeInvestment: CsvRow[];
	categoryChurn: CsvRow[];
	factoryMatrix: CsvRow[];
	familyInventory: Record<string, unknown>[];
	figuresManifest: Record<string, unknown>;
	digests: Record<string, string>;
}

export function loadCorpus(inputRoot: string): Corpus {
	const h1 = join(inputRoot, "hre01");
	const h2 = join(inputRoot, "hre02");
	const readH1 = (name: string) => readFileSync(join(h1, name));
	const readH2 = (name: string) => readFileSync(join(h2, name));

	const digests: Record<string, string> = {};
	for (const [key, name] of Object.entries(INPUT_FILES)) digests[`hre01:${key}`] = sha256Bytes(readH1(name));
	for (const [key, name] of Object.entries(PREDECESSOR_FILES)) digests[`hre02:${key}`] = sha256Bytes(readH2(name));

	const census = readJsonl<CensusRecord>(join(h1, INPUT_FILES.census));
	const classification = parseCsv(readH1(INPUT_FILES.classification).toString("utf8"));
	const classificationBySha = new Map(classification.map((r) => [r.sha, r]));
	const categoryIndex = new Map(census.map((c) => [c.sha, c.category_files ?? {}]));

	const toAttribution = (r: CsvRow): AttributionRecord => ({
		sha: r.sha,
		authorDayLocal: r.author_day_local,
		primaryFeatureId: r.primary_feature_id,
		secondaryFeatureIds: r.secondary_feature_ids ? r.secondary_feature_ids.split("|").filter(Boolean) : [],
		confidence: r.feature_attribution_confidence,
		basis: r.feature_attribution_basis,
		purposePrimary: r.purpose_primary,
		domainPrimary: r.domain_primary,
		productionChanged: csvBool(r.production_changed),
		testsChanged: csvBool(r.tests_changed),
		categoryFiles: categoryIndex.get(r.sha) ?? {},
		subject: r.subject_excerpt ?? "",
		corrected: false,
	});

	const attributionRaw = parseCsv(readH2(PREDECESSOR_FILES.attribution).toString("utf8")).map(toAttribution);
	const attribution = attributionRaw.map((row) => {
		const applied = CORRECTIONS.filter((c) => c.sha === row.sha);
		if (applied.length === 0) return row;
		const next = { ...row, corrected: true };
		for (const c of applied) {
			if (c.field === "feature_attribution_confidence") next.confidence = c.corrected;
			if (c.field === "feature_attribution_basis") next.basis = c.corrected;
		}
		return next;
	});

	const witnessJson = JSON.parse(readH2(PREDECESSOR_FILES.witness).toString("utf8")) as {
		sample_size: number;
		confirmed: number;
		contradicted: number;
		ambiguous: number;
		records: WitnessRecord[];
	};
	const authority = readJsonl<AuthorityRecord>(join(h2, PREDECESSOR_FILES.authority));
	const catalogue = readJsonl<CatalogueRecord>(join(h2, PREDECESSOR_FILES.catalogue));
	const predecessorMaturity = parseCsv(readH2(PREDECESSOR_FILES.maturity).toString("utf8"));

	const epochsJson = JSON.parse(readH1(INPUT_FILES.epochs).toString("utf8")) as {
		boundary_families: { id: string; d: string }[];
		epochs: { id: string; label: string; start_day: string; end_day: string; days: number; fork_commits: number }[];
	};
	const epochVelocity = parseCsv(readH1(INPUT_FILES.epochVelocity).toString("utf8"));
	const perDay = new Map(epochVelocity.map((r) => [r.epoch, r]));
	const epochsDeclared: EpochRecord[] = epochsJson.epochs.map((e) => ({
		id: e.id,
		label: e.label,
		startDay: e.start_day,
		endDay: e.end_day,
		days: e.days,
		milestone: epochsJson.boundary_families.find((b) => b.d === e.start_day)?.id ?? "HISTORY_START",
		reportedForkCommits: e.fork_commits,
		reportedPerDayFork: Number(perDay.get(e.id)?.per_day_fork_commits ?? Number.NaN),
		reportedPerDayProduction: Number(perDay.get(e.id)?.per_day_fork_production ?? Number.NaN),
	}));

	return {
		census,
		classificationBySha,
		attribution,
		attributionRaw,
		witness: {
			declared: {
				sample_size: witnessJson.sample_size,
				confirmed: witnessJson.confirmed,
				contradicted: witnessJson.contradicted,
				ambiguous: witnessJson.ambiguous,
			},
			records: witnessJson.records,
		},
		authority,
		catalogue,
		predecessorMaturity,
		epochsDeclared,
		purposeInvestment: parseCsv(readH1(INPUT_FILES.purposeInvestment).toString("utf8")),
		categoryChurn: parseCsv(readH1(INPUT_FILES.categoryChurn).toString("utf8")),
		factoryMatrix: parseCsv(readH2(PREDECESSOR_FILES.factoryMatrix).toString("utf8")),
		familyInventory: readJsonl<Record<string, unknown>>(join(h2, PREDECESSOR_FILES.familyInventory)),
		figuresManifest: JSON.parse(readH2(PREDECESSOR_FILES.figuresManifest).toString("utf8")) as Record<string, unknown>,
		digests,
	};
}

/** Exclusive witness projection. Secondary confirmations stay visible but never double-count. */
export function projectWitness(records: WitnessRecord[]): WitnessCounts {
	const outcomes: Record<string, number> = {};
	for (const r of records) outcomes[r.verdict] = (outcomes[r.verdict] ?? 0) + 1;
	const confirmedOutright = outcomes.CONFIRMED ?? 0;
	const confirmedWithSecondary = outcomes.CONFIRMED_WITH_SECONDARY ?? 0;
	const contradicted = outcomes.CONTRADICTED ?? 0;
	const ambiguous = outcomes.AMBIGUOUS ?? 0;
	return {
		total: records.length,
		outcomes,
		confirmedOutright,
		confirmedWithSecondary,
		contradicted,
		ambiguous,
		exclusiveSum: confirmedOutright + confirmedWithSecondary + contradicted + ambiguous,
		declaredOverlapNote:
			"The predecessor headline counted CONFIRMED_WITH_SECONDARY into BOTH confirmed (18 = 11 + 7) and ambiguous (28 = 21 + 7), so the three published outcomes sum to 55 against 48 records. The exclusive projection below keeps the two confirmation classes distinct.",
	};
}

export interface MaturityProjectionRecord extends CatalogueRecord {
	PROJECTED_MATURITY: MaturityState;
	PREDECESSOR_MATURITY: string;
	CORRECTION_ID: string | null;
}

/**
 * Projected maturity state. Precedence is structural, not editorial:
 * a retired source outranks a dormant candidate, which outranks an incomplete
 * initiative, which outranks a disabled experiment, which outranks a source-qualified
 * capability awaiting live observation. Unknown implementation never claims delivery.
 */
export function projectMaturityState(record: CatalogueRecord): { state: MaturityState; correctionId: string | null } {
	const correction = MATURITY_CORRECTIONS.find((c) => c.capability_id === record.FEATURE_ID);
	if (correction) return { state: correction.corrected as MaturityState, correctionId: correction.correction_id };

	if (record.IMPLEMENTATION_STATUS === "SUPERSEDED" || record.MATURITY_STATE === "SUPERSEDED_OR_RETIRED") {
		return { state: "SUPERSEDED_OR_RETIRED", correctionId: null };
	}
	if (record.IMPLEMENTATION_STATUS === "UNRESOLVED" || record.MATURITY_STATE === "UNRESOLVED_STATUS") {
		return { state: "UNRESOLVED_STATUS", correctionId: null };
	}
	if (record.IMPLEMENTATION_STATUS === "EXPERIMENTAL") return { state: "EXPERIMENTAL_OR_DISABLED", correctionId: null };
	if (record.IMPLEMENTATION_STATUS === "PARTIALLY_IMPLEMENTED") return { state: "IMPLEMENTATION_INCOMPLETE", correctionId: null };
	if (record.QUALIFICATION_STATUS === "SOURCE_QUALIFIED") return { state: "SOURCE_QUALIFIED_LIVE_PENDING", correctionId: null };
	return { state: "IMPLEMENTATION_INCOMPLETE", correctionId: null };
}

export function projectMaturity(catalogue: CatalogueRecord[]): MaturityProjectionRecord[] {
	return catalogue.map((record) => {
		const { state, correctionId } = projectMaturityState(record);
		return {
			...record,
			PROJECTED_MATURITY: state,
			PREDECESSOR_MATURITY: record.MATURITY_STATE,
			CORRECTION_ID: correctionId,
		};
	});
}


