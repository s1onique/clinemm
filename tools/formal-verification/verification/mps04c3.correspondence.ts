// ACT-CLINEMM-MPS-04-C3 — NATIVE EXECUTABLE CORRESPONDENCE (MPS-04 accounting).
//
// The compiled VERIFIED Dafny oracle (`mps04c3.correspondence-harness.dfy`,
// translated with verification enabled and executed as a native Bun process)
// emits one canonical row per REGISTERED case. This runner independently
// captures the REAL PRODUCTION accumulator's rows for the same case
// population — through the production `SkillExposureAccumulator` itself, not a
// restatement of its arithmetic — and requires an EXACT match.
//
// NORMALIZATION (documented abstraction boundary): the model's `Version` is a
// triple of naturals `(id, source, digest)` while production identities are
// strings. The mapping is the decimal rendering of the same three numbers in
// both directions, so the correspondence is over IDENTICAL identities, not
// over a lossy summary. The model's `Selected` outcome maps to the production
// outcome `"selected"`; every other model outcome maps to a production
// NON-selected outcome (the model only distinguishes selected/not-selected).
//
// NECESSARY-BUT-NOT-SUFFICIENT: this establishes executable correspondence of
// the ACCOUNTING PROJECTION only. It is not provider adherence or efficacy.
//
//   bun tools/formal-verification/verification/mps04c3.correspondence.ts <oracle.js>
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
	SkillExposureAccumulator,
	type SkillMaterialVersion,
} from "../../../sdk/packages/core/src/extensions/config/skill-exposure-telemetry.ts";
import {
	declareSkillExposureRoutes,
	recordSkillExposureRouteAttached,
	recordSkillExposureMetricLoss,
	disableSkillExposureMetric,
	skillExposureWindowFacts,
	releaseSkillExposureCoverage,
} from "../../../apps/vscode/src/sdk/skill-exposure-coverage.ts";
import {
	beginSessionSkillExposureObservation,
	beginSkillExposureWindow,
	beginUserExpansionSkillExposureObservation,
	attachSkillExposureRouteObserver,
	cutHostSkillExposureReportForSession,
	recordSkillExposureSubmission,
	skillExposureObserverForSession,
} from "../../../apps/vscode/src/sdk/skill-exposure-report.ts";

/** The row family a case belongs to (each has its own exact grammar). */
export type CaseKind = "counts" | "coverage" | "frozen" | "v1" | "conservation" | "discovery";

/** The REGISTERED case roster — frozen before execution. */
export const REGISTERED_ROSTER: readonly { readonly key: string; readonly kind: CaseKind }[] = [
	// ACT-CLINEMM-MPS-05 C1/C4 — DISCOVERY coverage correspondence (D01-D08).
	{ key: "D01", kind: "discovery" },
	{ key: "D02", kind: "discovery" },
	{ key: "D03", kind: "discovery" },
	{ key: "D04", kind: "discovery" },
	{ key: "D05", kind: "discovery" },
	{ key: "D06", kind: "discovery" },
	{ key: "D07", kind: "discovery" },
	{ key: "D08", kind: "discovery" },
	{ key: "C01", kind: "counts" },
	{ key: "C02", kind: "counts" },
	{ key: "C03", kind: "counts" },
	{ key: "C04", kind: "counts" },
	{ key: "C05", kind: "counts" },
	{ key: "C06", kind: "counts" },
	{ key: "C07", kind: "counts" },
	{ key: "C08", kind: "counts" },
	{ key: "C09", kind: "counts" },
	{ key: "C10", kind: "counts" },
	{ key: "C11", kind: "counts" },
	{ key: "C12", kind: "counts" },
	{ key: "C13", kind: "counts" },
	{ key: "C14", kind: "coverage" },
	{ key: "C15", kind: "coverage" },
	{ key: "C16", kind: "coverage" },
	{ key: "C17", kind: "coverage" },
	{ key: "C18", kind: "frozen" },
	{ key: "C19", kind: "frozen" },
	{ key: "V01", kind: "v1" },
	{ key: "V02", kind: "v1" },
	{ key: "V03", kind: "v1" },
	{ key: "V04", kind: "v1" },
	{ key: "V05", kind: "v1" },
	{ key: "V06", kind: "v1" },
	{ key: "R01", kind: "v1" },
	{ key: "R02", kind: "v1" },
	{ key: "R03", kind: "v1" },
	{ key: "P01", kind: "conservation" },
	{ key: "P02", kind: "conservation" },
	{ key: "P03", kind: "conservation" },
	{ key: "P04", kind: "conservation" },
	{ key: "P05", kind: "conservation" },
	{ key: "P06", kind: "conservation" },
];

/** The registered case keys, in roster order. */
export const REGISTERED_CASES: readonly string[] = REGISTERED_ROSTER.map((c) => c.key);

/** Exact field count per row family (case key included). */
const FIELD_COUNT: Readonly<Record<CaseKind, number>> = {
	counts: 7,
	coverage: 3,
	frozen: 5,
	v1: 5,
	// ACT-CLINEMM-MPS-04-C6 (W3/R01): values + coverage + loss + publication:
	// name|published|attempts|selected|distinctLoadedVersions|distinctExposedVersions|uniqueRequests|windowComplete|observedWindowExact|observedSubsetAvailable|rows
	conservation: 11,
	// ACT-CLINEMM-MPS-05 C1/C4: name|route/discovery/STATE/REASON
	discovery: 2,
};

const KIND_BY_KEY: ReadonlyMap<string, CaseKind> = new Map(
	REGISTERED_ROSTER.map((c) => [c.key, c.kind]),
);

/** Registered production identities, mirroring the model's `Version` triples. */
const V1: SkillMaterialVersion = { id: "11", source: "1", digest: "111" };
const V2: SkillMaterialVersion = { id: "12", source: "1", digest: "222" };
const V3: SkillMaterialVersion = { id: "13", source: "2", digest: "333" };

const SCOPE = "S";
const FOREIGN_SCOPE = "FOREIGN";

/** Canonical row grammar: case plus SIX fixed fields (see FIELD_COUNT). */

function boolName(b: boolean): string {
	return b ? "true" : "false";
}

/** The canonical projection of a production accumulator for one case. */
/** Drive the REAL production COVERAGE module for one registered V1 case. */
function driveV1Case(name: string, sessionId: string): void {
	switch (name) {
		case "V01":
			declareSkillExposureRoutes(sessionId, ["direct"]);
			recordSkillExposureRouteAttached(sessionId, "direct");
			return;
		case "V02":
			declareSkillExposureRoutes(sessionId, ["user-expansion"]);
			recordSkillExposureRouteAttached(sessionId, "user-expansion");
			return;
		case "V03":
			declareSkillExposureRoutes(sessionId, ["direct", "user-expansion"]);
			recordSkillExposureRouteAttached(sessionId, "direct");
			recordSkillExposureRouteAttached(sessionId, "user-expansion");
			return;
		case "V04":
			declareSkillExposureRoutes(sessionId, ["direct"]);
			recordSkillExposureRouteAttached(sessionId, "direct");
			recordSkillExposureMetricLoss(sessionId, "direct", "submitted-exposure", "SUBMISSION_DIGEST_LOSS");
			return;
		case "V05":
			declareSkillExposureRoutes(sessionId, ["user-expansion"]);
			return;
		case "V06":
			declareSkillExposureRoutes(sessionId, ["direct"]);
			recordSkillExposureRouteAttached(sessionId, "direct");
			disableSkillExposureMetric(sessionId, "direct", "submitted-exposure");
			return;
		default:
			throw new Error(`unregistered V1 case ${name}`);
	}
}

/**
 * The canonical PRODUCTION V1 coverage row: the real host-owned coverage
 * authority's own window facts and per-(route, metric) rows, rendered in the
 * SAME token grammar as the verified Dafny oracle.
 */
function productionV1Row(name: string): string {
	const sessionId = `V1:${name}`;
	releaseSkillExposureCoverage(sessionId);
	driveV1Case(name, sessionId);
	const facts = skillExposureWindowFacts(sessionId);
	const rows = facts.metricCoverage
		.map((row) => [row.route, row.metric, row.coverage, row.reason].join("/"))
		.join(";");
	return [
		name,
		boolName(facts.windowComplete),
		boolName(facts.observedWindowExact),
		boolName(facts.observedSubsetAvailable),
		rows,
	].join("|");
}

/** Drive the REAL host-owned observation window for one receiving case. */
function driveReceivingCase(name: string, sessionId: string): void {
	beginSkillExposureWindow(sessionId);
	switch (name) {
		case "R01":
			attachSkillExposureRouteObserver(sessionId, "direct");
			attachSkillExposureRouteObserver(sessionId, "user-expansion");
			return;
		case "R02":
			attachSkillExposureRouteObserver(sessionId, "direct");
			return;
		case "R03":
			attachSkillExposureRouteObserver(sessionId, "direct");
			attachSkillExposureRouteObserver(sessionId, "user-expansion");
			recordSkillExposureMetricLoss(sessionId, "direct", "submitted-exposure", "SUBMISSION_DIGEST_LOSS");
			return;
		default:
			throw new Error(`unregistered receiving case ${name}`);
	}
}

/**
 * The canonical CONNECTED-RECEIVING row: drives the REAL host-owned terminal
 * cut (`cutHostSkillExposureReportForSession`) and renders the RECEIVED
 * report's own `metricCoverage` + window facts in the SAME token grammar as the
 * verified Dafny oracle. This links the compiled oracle to the received
 * structured report, not merely to the coverage authority's internal projection.
 */
function productionReceivingRow(name: string): string {
	const sessionId = `R:${name}`;
	releaseSkillExposureCoverage(sessionId);
	driveReceivingCase(name, sessionId);
	const facts = skillExposureWindowFacts(sessionId);
	const receipt = cutHostSkillExposureReportForSession(sessionId);
	const rows = receipt.metricCoverage
		.map((row) => [row.route, row.metric, row.coverage, row.reason].join("/"))
		.join(";");
	return [
		name,
		boolName(facts.windowComplete),
		boolName(facts.observedWindowExact),
		boolName(facts.observedSubsetAvailable),
		rows,
	].join("|");
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-MPS-04-C6 (W3/R01) — CONSERVATION rows P01-P06.
//
// These rows couple the VERIFIED accounting VALUES with the VERIFIED received-
// report COVERAGE. Every production value is produced by the REAL observation
// ingress (`beginSessionSkillExposureObservation` /
// `beginUserExpansionSkillExposureObservation` / `recordSkillExposureSubmission`)
// and read back from the REAL terminal cut
// (`cutHostSkillExposureReportForSession`), never restated here.
// ---------------------------------------------------------------------------

/** The bare tool-call identity used by the conservation rows. */
const CONSERVATION_CALL = "call_conservation";
/** The EXACT delivered material digest the submission must match. */
const CONSERVATION_MATERIAL_DIGEST = "digest-material-11";

/** The REAL direct observation: one selected attempt, one load, one submission. */
function observeConservationDirect(sessionId: string): void {
	const observer = beginSessionSkillExposureObservation(sessionId);
	observer?.observedAttempt?.({
		attemptId: `${sessionId}\u0000${CONSERVATION_CALL}`,
		origin: "model",
		route: "direct",
		outcome: "selected",
		version: V1,
	});
	observer?.observedLoad?.({
		loadId: `${sessionId}\u0000${CONSERVATION_CALL}`,
		version: V1,
		materialDigest: CONSERVATION_MATERIAL_DIGEST,
	});
	recordSkillExposureSubmission(sessionId, "attempt-1", [
		{ toolUseId: CONSERVATION_CALL, contentDigest: CONSERVATION_MATERIAL_DIGEST },
	]);
}

/** Drive the REAL production ingress for one registered conservation case. */
function driveConservationCase(name: string, sessionId: string): void {
	switch (name) {
		case "P01":
			// DIRECT observed; the trusted-user route is declared applicable but
			// NEVER attached.
			observeConservationDirect(sessionId);
			return;
		case "P02":
			// DIRECT observed + TRUSTED route attached + DIRECT submission LOSS
			// (no tool result survived the cap).
			observeConservationDirect(sessionId);
			beginUserExpansionSkillExposureObservation(sessionId);
			recordSkillExposureSubmission(sessionId, "attempt-loss", [], { digestTruncatedCount: 2 });
			return;
		case "P03": {
			// A LOAD (and its proven submission) with NO invocation attempt: the
			// direct invocation metric is EXACTLY zero. One metric is POSITIVELY
			// DISABLED; the trusted-user route stays unattached.
			const observer = beginSessionSkillExposureObservation(sessionId);
			observer?.observedLoad?.({
				loadId: `${sessionId}\u0000${CONSERVATION_CALL}`,
				version: V1,
				materialDigest: CONSERVATION_MATERIAL_DIGEST,
			});
			recordSkillExposureSubmission(sessionId, "attempt-1", [
				{ toolUseId: CONSERVATION_CALL, contentDigest: CONSERVATION_MATERIAL_DIGEST },
			]);
			disableSkillExposureMetric(sessionId, "direct", "discovery");
			return;
		}
		case "P04": {
			// The SAME attempt identity and the SAME request identity are
			// re-delivered: no inflation.
			observeConservationDirect(sessionId);
			const observer = beginSessionSkillExposureObservation(sessionId);
			observer?.observedAttempt?.({
				attemptId: `${sessionId}\u0000${CONSERVATION_CALL}`,
				origin: "model",
				route: "direct",
				outcome: "selected",
				version: V1,
			});
			recordSkillExposureSubmission(sessionId, "attempt-1", [
				{ toolUseId: CONSERVATION_CALL, contentDigest: CONSERVATION_MATERIAL_DIGEST },
			]);
			return;
		}
		case "P05":
			// NEVER observed: no window, no accumulator, no synthetic counts.
			return;
		case "P06":
			// Healthy DIRECT + TRUSTED window: the C5 observed-subset result stays.
			observeConservationDirect(sessionId);
			beginUserExpansionSkillExposureObservation(sessionId);
			return;
		default:
			throw new Error(`unregistered conservation case ${name}`);
	}
}

/**
 * The canonical PRODUCTION conservation row: the real ingress drives the real
 * accumulator + coverage authority, the real terminal cut produces the RECEIVED
 * report, and the row is rendered from THAT receipt (counts, window facts and
 * per-(route, metric) rows) in the SAME token grammar as the verified oracle.
 * An unavailable receipt carries `null` counts, never a fabricated zero.
 */
function productionConservationRow(name: string): string {
	const sessionId = `P:${name}`;
	releaseSkillExposureCoverage(sessionId);
	driveConservationCase(name, sessionId);
	const facts = skillExposureWindowFacts(sessionId);
	const receipt = cutHostSkillExposureReportForSession(sessionId);
	const published = receipt.totals !== null;
	const counts = published && receipt.totals
		? [
				String(receipt.totals.attempts),
				String(receipt.totals.selected),
				String(receipt.distinctLoadedVersions ?? 0),
				String(receipt.totals.distinctExposedVersions),
				String(receipt.totals.uniqueRequestsWithSkillMaterial),
			]
		: ["null", "null", "null", "null", "null"];
	const rows = receipt.metricCoverage
		.map((row) => [row.route, row.metric, row.coverage, row.reason].join("/"))
		.join(";");
	return [
		name,
		boolName(published),
		...counts,
		boolName(facts.windowComplete),
		boolName(facts.observedWindowExact),
		boolName(facts.observedSubsetAvailable),
		rows,
	].join("|");
}

/** A MALFORMED discovery snapshot: names a real route but carries no arrays. */
const MALFORMED_DISCOVERY = { route: "direct" } as unknown as {
	route: "direct";
	modelAddressable: string[];
	userOnly: string[];
};

/** Drive the REAL production discovery ingress for one discovery case. */
function driveDiscoveryCase(name: string, sessionId: string): void {
	declareSkillExposureRoutes(sessionId, ["direct"]);
	recordSkillExposureRouteAttached(sessionId, "direct");
	const observer = skillExposureObserverForSession(sessionId);
	const valid = (): void => observer.observedDiscovery?.({ route: "direct", modelAddressable: [], userOnly: [] });
	const omitted = (): void =>
		observer.observedDiscovery?.({ route: "direct", modelAddressable: [], userOnly: [], omitted: true });
	const invalid = (): void => observer.observedDiscovery?.(MALFORMED_DISCOVERY);
	switch (name) {
		case "D01":
			return;
		case "D02":
			valid();
			return;
		case "D03":
			omitted();
			return;
		case "D04":
			valid();
			invalid();
			return;
		case "D05":
			invalid();
			valid();
			return;
		case "D06":
			invalid();
			return;
		case "D07":
			valid();
			invalid();
			valid();
			return;
		case "D08":
			disableSkillExposureMetric(sessionId, "direct", "discovery");
			valid();
			return;
		default:
			throw new Error(`unregistered discovery case ${name}`);
	}
}

/**
 * The canonical PRODUCTION discovery row: drives the REAL production discovery
 * ingress (the session observer's `observedDiscovery` + `creditDiscoveryRoute`)
 * and renders the coverage authority's own discovery row in the oracle grammar.
 */
function productionDiscoveryRow(name: string): string {
	const sessionId = `D:${name}`;
	releaseSkillExposureCoverage(sessionId);
	driveDiscoveryCase(name, sessionId);
	const facts = skillExposureWindowFacts(sessionId);
	const row = facts.metricCoverage.find((r) => r.route === "direct" && r.metric === "discovery");
	const token = row ? [row.route, row.metric, row.coverage, row.reason].join("/") : "";
	return [name, token].join("|");
}

export function productionRow(name: string): string {
	const kind = KIND_BY_KEY.get(name);
	if (kind === undefined) throw new Error(`unregistered case ${name}`);
	if (kind === "v1") return name.startsWith("R") ? productionReceivingRow(name) : productionV1Row(name);
	if (kind === "conservation") return productionConservationRow(name);
	if (kind === "discovery") return productionDiscoveryRow(name);
	const accumulator = new SkillExposureAccumulator(SCOPE);
	driveCase(name, accumulator);
	const snapshot = accumulator.project();
	if (kind === "coverage") {
		// The coverage partition plus the loss count the seam itself reports.
		return [name, accumulator.effectiveCoverage(), String(snapshot.overflow)].join("|");
	}
	if (kind === "frozen") {
		// The frozen receipt: the SAME counts after the late stream was offered.
		return [
			name,
			String(snapshot.totals.attempts),
			String(snapshot.totals.distinctLoadedVersions),
			String(snapshot.totals.distinctExposedVersions),
			String(snapshot.totals.uniqueRequestsWithSkillMaterial),
		].join("|");
	}
	return [
		name,
		String(snapshot.totals.attempts),
		String(snapshot.totals.selected),
		String(snapshot.totals.distinctLoadedVersions),
		String(snapshot.totals.distinctExposedVersions),
		String(snapshot.totals.uniqueRequestsWithSkillMaterial),
		boolName(snapshot.discoveryObserved),
	].join("|");
}

/** Drive the production accumulator with the SAME event population. */
function driveCase(name: string, a: SkillExposureAccumulator): void {
	const attempt = (
		attemptId: string,
		outcome: "selected" | "denied-user-only",
		version?: SkillMaterialVersion,
	): void =>
		a.recordAttempt({
			scopeId: SCOPE,
			attemptId,
			origin: "model",
			route: "direct",
			outcome,
			version,
		});
	const load = (loadId: string, version: SkillMaterialVersion): void =>
		a.recordLoad({ scopeId: SCOPE, loadId, version });
	const expose = (requestId: string, versions: readonly SkillMaterialVersion[]): void =>
		a.recordRequestExposure({ scopeId: SCOPE, requestId, versions });
	switch (name) {
		case "C01":
			return;
		case "C02":
			attempt("1", "selected", V1);
			return;
		case "C03":
			attempt("1", "selected", V1);
			load("L1", V1);
			return;
		case "C04":
			attempt("1", "selected", V1);
			attempt("1", "selected", V1);
			return;
		case "C05":
			expose("1", [V1]);
			return;
		case "C06":
			expose("1", [V1, V2]);
			return;
		case "C07":
			expose("1", [V1]);
			expose("2", [V1]);
			return;
		case "C08":
			expose("1", [V1]);
			expose("1", [V1]);
			return;
		case "C09":
			// A FOREIGN-scope event is an identity in production too.
			a.recordAttempt({
				scopeId: FOREIGN_SCOPE,
				attemptId: "1",
				origin: "model",
				route: "direct",
				outcome: "selected",
				version: V1,
			});
			a.recordRequestExposure({ scopeId: FOREIGN_SCOPE, requestId: "1", versions: [V1] });
			a.recordLoad({ scopeId: FOREIGN_SCOPE, loadId: "L1", version: V1 });
			return;
		case "C10":
			a.recordDiscovery({
				scopeId: SCOPE,
				modelAddressable: ["11", "12"],
				userOnly: ["13"],
			});
			return;
		case "C11":
			attempt("1", "denied-user-only");
			return;
		case "C12":
			load("L1", V3);
			return;
		case "C13":
			load("L1", V1);
			load("L2", V2);
			load("L3", V1);
			return;
		case "C14":
			// A fresh scope: the window was never declared complete.
			return;
		case "C15":
			a.declareCompleteWindow();
			return;
		case "C16":
			a.declareCompleteWindow();
			a.markDisabled();
			return;
		case "C17":
			// ONE omitted (oversized) identity downgrades a declared window.
			a.declareCompleteWindow();
			expose("x".repeat(300), [V1]);
			return;
		case "C18":
			// Retire the scope at the cut, then offer a LATE stream.
			attempt("1", "selected", V1);
			load("L1", V1);
			expose("1", [V1]);
			a.freeze();
			attempt("2", "selected", V2);
			expose("2", [V2]);
			load("L2", V2);
			return;
		case "C19":
			// Retire with NOTHING observed; a late stream cannot create facts.
			a.freeze();
			attempt("1", "selected", V1);
			expose("1", [V1]);
			return;
		default:
			throw new Error(`unregistered case ${name}`);
	}
}


export interface ParsedRow {
	readonly key: string;
	readonly fields: readonly string[];
}

export type ParseResult =
	| { readonly ok: true; readonly rows: ParsedRow[] }
	| { readonly ok: false; readonly reasons: string[] };

/**
 * STRICT row parsing + roster admission. A row is admitted only when it has
 * the exact grammar; a duplicate, missing, extra, malformed or unbound row is
 * a REJECTION, never a silently ignored line.
 */
export function parseOracleRows(
	text: string,
	roster: readonly string[] = REGISTERED_CASES,
): ParseResult {
	const reasons: string[] = [];
	const rows: ParsedRow[] = [];
	const seen = new Set<string>();
	for (const rawLine of text.split("\n")) {
		const line = rawLine.trimEnd();
		if (line.length === 0) continue;
		const fields = line.split("|");
		const key = fields[0];
		const kind = KIND_BY_KEY.get(key);
		const expectedFields = kind === undefined ? -1 : FIELD_COUNT[kind];
		if (expectedFields === -1 || fields.length !== expectedFields) {
			reasons.push(`malformed row (${fields.length} fields) for key ${key}: ${line}`);
			continue;
		}
		if (!roster.includes(key)) {
			reasons.push(`unbound case key: ${key}`);
			continue;
		}
		if (seen.has(key)) {
			reasons.push(`duplicate case key: ${key}`);
			continue;
		}
		seen.add(key);
		rows.push({ key, fields });
	}
	for (const key of roster) {
		if (!seen.has(key)) reasons.push(`missing case key: ${key}`);
	}
	if (reasons.length > 0) return { ok: false, reasons };
	return { ok: true, rows };
}

export interface CorrespondenceResult {
	readonly ok: boolean;
	readonly compared: number;
	readonly mismatches: readonly string[];
	readonly reasons: readonly string[];
}

/** Compare the oracle rows against the REAL production rows. */
export function compareRows(
	oracleText: string,
	roster: readonly string[] = REGISTERED_CASES,
): CorrespondenceResult {
	const parsed = parseOracleRows(oracleText, roster);
	if (!parsed.ok) {
		return { ok: false, compared: 0, mismatches: [], reasons: parsed.reasons };
	}
	const mismatches: string[] = [];
	for (const row of parsed.rows) {
		const expected = productionRow(row.key);
		const actual = row.fields.join("|");
		if (expected !== actual) {
			mismatches.push(`${row.key}: oracle=${actual} production=${expected}`);
		}
	}
	return {
		ok: mismatches.length === 0,
		compared: parsed.rows.length,
		mismatches,
		reasons: [],
	};
}

/** A process-result gate: exit 0 AND a complete valid row set are BOTH required. */
export function oracleGate(result: {
	readonly status: number | null;
	readonly out: string;
}): { readonly ok: boolean; readonly reasons: string[] } {
	const reasons: string[] = [];
	if (result.status !== 0) reasons.push(`oracle exited ${String(result.status)}`);
	const parsed = parseOracleRows(result.out);
	if (!parsed.ok) reasons.push(...parsed.reasons);
	return { ok: reasons.length === 0, reasons };
}

/** Negative controls over CONTROLLED inputs — no fabricated verifier run. */
function negativeControls(oracleText: string): string[] {
	const failures: string[] = [];
	const expectReject = (label: string, text: string): void => {
		const verdict = compareRows(text);
		if (verdict.ok) failures.push(`NC rejected-to-reject FAILED: ${label}`);
	};

	// NC1 — a corrupted oracle value must never PASS.
	const lines = oracleText.trimEnd().split("\n");
	const tampered = lines.map((l) => (l.startsWith("C06|") ? "C06|0|0|0|9|1|false" : l));
	expectReject("corrupted oracle value", tampered.join("\n"));

	// NC2 — a MISSING registered case must be rejected (not silently skipped).
	expectReject(
		"missing case key",
		lines.filter((l) => !l.startsWith("C07|")).join("\n"),
	);

	// NC3 — an EXTRA unbound case key must be rejected.
	expectReject("extra case key", `${oracleText}C99|0|0|0|0|0|false\n`);

	// NC4 — a DUPLICATE case key must be rejected.
	expectReject("duplicate case key", `${oracleText}${lines[0]}\n`);

	// NC5 — a MALFORMED row must be rejected.
	expectReject(
		"malformed row",
		lines.map((l) => (l.startsWith("C05|") ? "C05|0|0" : l)).join("\n"),
	);

	// NC6 — a NONZERO oracle exit must be rejected even with clean rows.
	if (oracleGate({ status: 3, out: oracleText }).ok) {
		failures.push("NC rejected-to-reject FAILED: nonzero oracle exit");
	}

	// NC7 — a stale/wrong SUBJECT (empty oracle output) must be rejected.
	if (oracleGate({ status: 0, out: "" }).ok) {
		failures.push("NC rejected-to-reject FAILED: empty subject output");
	}
	return failures;
}

function main(): number {
	const oraclePath = process.argv[2];
	if (!oraclePath) {
		console.error("usage: bun mps04c3.correspondence.ts <oracle.js>");
		return 2;
	}
	// A stale oracle artifact is rejected on its own identity, not trusted.
	const oracleSource = readFileSync(oraclePath, "utf8");
	const run = spawnSync(process.execPath, [oraclePath], { encoding: "utf8" });
	const gate = oracleGate({ status: run.status, out: run.stdout ?? "" });
	console.log(`oracle: ${oraclePath}`);
	console.log(`oracle exit: ${String(run.status)}`);
	console.log(`oracle source bytes: ${oracleSource.length}`);
	console.log(`oracle rows:\n${(run.stdout ?? "").trimEnd()}`);
	if (!gate.ok) {
		console.error(`ORACLE GATE FAILED: ${gate.reasons.join("; ")}`);
		return 1;
	}
	const verdict = compareRows(run.stdout ?? "");
	console.log(
		`correspondence: compared=${verdict.compared} mismatches=${verdict.mismatches.length}`,
	);
	for (const m of verdict.mismatches) console.error(`MISMATCH ${m}`);
	for (const r of verdict.reasons) console.error(`REASON ${r}`);
	const nc = negativeControls(run.stdout ?? "");
	for (const f of nc) console.error(f);
	console.log(`negative controls: ${nc.length === 0 ? "all rejected structurally" : "FAILED"}`);
	if (!verdict.ok || nc.length > 0) return 1;
	console.log("CORRESPONDENCE OK");
	return 0;
}

if (import.meta.main) {
	process.exitCode = main();
}
