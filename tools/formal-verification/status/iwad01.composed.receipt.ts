/**
 * ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01
 *
 * Narrow, INDEPENDENT typed parser/validator for the IWAD-01 composed campaign
 * receipt (schema `IWAD01_COMPOSED_PROOF_RECEIPT`, v1.0.0).
 *
 * It derives validity from the receipt's own recorded structure, the immutable
 * Git execution subject and the ACTUAL artifact bytes: it re-parses the dafny
 * verify/audit logs instead of trusting any recorded verdict. A semantically
 * invalid artifact is refused even when an attacker re-binds a self-consistent
 * receipt and digest.
 *
 * Final acceptance requires a semantic PASS for EVERY declared phase and the
 * whole declared scope. The C17 first-phase-only receipt is therefore honest
 * PARTIAL evidence that can be READ but can NEVER be ACCEPTED: the deferred
 * phases are NOT_EXECUTED and the derived final verdict is INCOMPLETE.
 *
 * SOURCE QUALIFICATION ONLY: it never writes the accepted index, never enrolls a
 * route and never asserts CURRENT.
 */
import { createHash } from "node:crypto";
import {
	IWAD01_COMPOSED_ACT_ID,
	IWAD01_COMPOSED_BINDING_KIND,
	IWAD01_COMPOSED_EVIDENCE_ROOT,
	IWAD01_COMPOSED_PHASE_ROSTER,
	IWAD01_COMPOSED_RECEIPT_FILENAME,
	IWAD01_COMPOSED_RECEIPT_SCHEMA,
	IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IWAD01_COMPOSED_SCOPE,
	IWAD01_COMPOSED_SOURCE_INPUTS,
	IWAD01_COMPOSED_SUBJECT_ID,
	IWAD01_C18_COMMAND_ROSTER,
	IWAD01_C18_DEFERRED_PHASES,
	IWAD01_EXECUTION_OWNER_ACT_ID,
	IWAD01_EXPECTED_EXECUTION_COUNTS,
	IWAD01_FINAL_PHASE_ID,
	IWAD01_MODEL_EXPECTATIONS,
	IWAD01_PHASE_ARTIFACT_FILES,
	IWAD01_PHASE_EXPECTED_EXIT,
	IWAD01_C6_MUTANT_IDS,
	IWAD01_C7_MUTANT_IDS,
	IWAD01_C6_CONTROL_IDS,
	IWAD01_C15_NEGATIVE_CASE_COUNT,
	IWAD01_C15_RUNTIME_WITNESS_REL,
	IWAD01_C15_RUNTIME_ORACLE_IDS,
	IWAD01_C6_MEASURED_ORACLE_IDS,
	IWAD01_C6_MEASURED_WITNESS_REL,
	IWAD01_C6_SUPPLEMENTAL_ORACLE_IDS,
	IWAD01_C6_SUPPLEMENTAL_WITNESS_REL,
	IWAD01_C7_F4_EXPECTED_IDS,
	IWAD01_C7_F4_EXPECTED_VALUES,
	IWAD01_ORACLE_BUILD_EXPECTED_VERIFIED,
	IWAD01_ORACLE_ROW_FORMATS,
	IWAD01_Q_EXPECTATIONS,
	IWAD01_Q_REQUIRED_IDS,
	IWAD01_Q_RESULT_SOURCES,
	aggregateIwad01ComposedQualification,
	iwad01ExpectedCommandExit,
	parseIwad01DafnyAuditFindings,
	parseIwad01DafnyVerifySummary,
	parseIwad01VitestResult,
	type Iwad01ComposedPhaseId,
	type Iwad01PhaseResult,
} from "../verification/iwad01.composed.campaign.ts";

export const IWAD01_RECEIPT_BINDING_KIND = IWAD01_COMPOSED_BINDING_KIND;

export interface Iwad01ReceiptReason {
	readonly code: string;
	readonly detail?: string;
}

/** Confined evidence view: repository-relative path → actual bytes. */
export interface Iwad01ComposedEvidenceView {
	readText(relPath: string): string | null;
	sha256(relPath: string): string | null;
}

/** Independent Git-object provenance for the execution subject. */
export interface Iwad01ComposedProvenance {
	resolveTree(commit: string): string | null;
	readBlobSha256(commit: string, path: string): string | null;
	readBlobText(commit: string, path: string): string | null;
}

const SHA256_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;
/** Pinned toolchain lock digest (tools/formal-verification/flake.lock). */
export const IWAD01_PINNED_FLAKE_LOCK_SHA256 =
	"28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8";
/** Pinned nixpkgs revision recorded in the locked flake.lock. */
export const IWAD01_PINNED_NIXPKGS_REV = "8c91a71d13451abc40eb9dae8910f972f979852f";

type Json = Record<string, unknown>;
const asObj = (v: unknown): Json | null =>
	v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const isSha = (v: unknown): v is string => typeof v === "string" && SHA256_RE.test(v);

export const IWAD01_ROSTER_PATHS: readonly string[] = IWAD01_COMPOSED_SOURCE_INPUTS.map((spec) => spec.path);

export interface Iwad01ComposedParseResult {
	readonly parseError: string | null;
	readonly acceptanceValid: boolean;
	readonly acceptanceReasons: readonly Iwad01ReceiptReason[];
	readonly executionCommit: string | null;
	readonly executionTree: string | null;
	readonly invocationRoot: string | null;
	readonly artifactCount: number;
	readonly executionOwnerAct: string | null;
	readonly recordedInputs: Readonly<Record<string, string>>;
	readonly recordedTools: Readonly<Record<string, string>>;
	readonly recordedPinnedEnv: Readonly<Record<string, string>>;
	readonly recordedSchemaVersion: string | null;
	readonly recordedToolPath: string | null;
	readonly scopeExclusions: readonly string[];
}

export interface Iwad01ReceiptValidationOptions {
	readonly evidence: Iwad01ComposedEvidenceView;
	readonly provenance: Iwad01ComposedProvenance;
	readonly expectedExecutionOwnerAct?: string;
	readonly expectedExecutionSubject?: { readonly commit: string; readonly tree: string } | null;
	/** ACT-owned evidence root the recorded invocation root is confined to. */
	readonly confinedEvidenceRoot?: string;
}

function failedParse(code: string, detail?: string): Iwad01ComposedParseResult {
	return {
		parseError: code,
		acceptanceValid: false,
		acceptanceReasons: [{ code, detail }],
		executionCommit: null,
		executionTree: null,
		invocationRoot: null,
		artifactCount: 0,
		executionOwnerAct: null,
		recordedInputs: {},
		recordedTools: {},
		recordedPinnedEnv: {},
		recordedSchemaVersion: null,
		recordedToolPath: null,
		scopeExclusions: [],
	};
}

export function isConfinedRepoPath(root: string, child: string): boolean {
	const r = root.replace(/\/+$/, "");
	if (child === r) return false;
	return child.startsWith(`${r}/`) && !child.split("/").includes("..");
}

function closureFingerprintOf(entries: readonly Json[]): string | null {
	const lines: string[] = [];
	for (const entry of entries) {
		const path = str(entry.path);
		const sha = entry.sha256;
		if (path === null || !isSha(sha)) return null;
		lines.push(`${path}\0${sha}\n`);
	}
	return createHash("sha256").update(lines.sort().join("")).digest("hex");
}

function sameStringArray(a: readonly unknown[], b: readonly string[]): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) return false;
	return true;
}

const RUNNER_REL = "tools/formal-verification/verification/iwad01.composed.campaign.ts";

/**
 * INDEPENDENT semantic validation of the ORACLE_GENERATION phase. It re-reads
 * every declared artifact and re-derives the oracle population from the ACTUAL
 * stdout bytes, never trusting the recorded summary.
 */
export function oracleGenerationFailures(input: {
	readonly byPhase: ReadonlyMap<Iwad01ComposedPhaseId, ReadonlyMap<string, string>>;
	readonly evidence: Iwad01ComposedEvidenceView;
	readonly provenance: Iwad01ComposedProvenance | null;
	readonly executionCommit: string | null;
}): Iwad01ReceiptReason[] {
	const out: Iwad01ReceiptReason[] = [];
	const refuse = (code: string, detail?: string) => out.push({ code, detail });
	const phaseMap = input.byPhase.get("ORACLE_GENERATION");
	if (phaseMap === undefined) {
		refuse("ORACLE_PHASE_ABSENT");
		return out;
	}
	const read = (fileName: string): string | null => {
		const path = phaseMap.get(fileName);
		return path === undefined ? null : input.evidence.readText(path);
	};
	const summaryText = read("summary.json");
	let summary: Json | null = null;
	if (summaryText === null) refuse("ORACLE_SUMMARY_ABSENT");
	else {
		try {
			summary = asObj(JSON.parse(summaryText));
		} catch {
			summary = null;
		}
		if (summary === null) refuse("ORACLE_SUMMARY_MALFORMED");
	}
	if (summary !== null) {
		if (summary.status !== "PASS") refuse("ORACLE_SUMMARY_NOT_PASS", String(summary.status));
		if (Array.isArray(summary.failures) && (summary.failures as unknown[]).length !== 0) {
			refuse("ORACLE_SUMMARY_FAILURES_RECORDED");
		}
		const witnessRuns = Array.isArray(summary.witnessRuns) ? (summary.witnessRuns as Json[]) : [];
		const wantWitnesses: readonly { tag: string; raw: string; witness: string }[] = [
			{ tag: "c6-measured", raw: "c6-measured-rows.json", witness: IWAD01_C6_MEASURED_WITNESS_REL },
			{ tag: "c6-supplemental", raw: "c6-supplemental-rows.json", witness: IWAD01_C6_SUPPLEMENTAL_WITNESS_REL },
			{ tag: "c15-runtime", raw: "c15-runtime-corpus.json", witness: IWAD01_C15_RUNTIME_WITNESS_REL },
		];
		if (witnessRuns.length !== wantWitnesses.length) {
			refuse("ORACLE_WITNESS_POPULATION", String(witnessRuns.length));
		}
		for (const want of wantWitnesses) {
			const entry = witnessRuns.find((w) => w.tag === want.tag);
			if (entry === undefined) {
				refuse("ORACLE_WITNESS_ABSENT", want.tag);
				continue;
			}
			if (entry.witness !== want.witness) refuse("ORACLE_WITNESS_IDENTITY", want.tag);
			const rawPath = phaseMap.get(want.raw);
			const rawSha = rawPath === undefined ? null : input.evidence.sha256(rawPath);
			if (rawSha === null) refuse("ORACLE_RAW_ROWS_ABSENT", want.raw);
			else if (entry.rawSha256 !== rawSha) refuse("ORACLE_RAW_ROWS_DIGEST", want.tag);
		}
		const oracles = asObj(summary.oracles);
		if (oracles === null) refuse("ORACLE_FACTS_ABSENT");
		else {
			for (const [tag, expectedIds] of [
				["c6-measured", IWAD01_C6_MEASURED_ORACLE_IDS],
				["c6-supplemental", IWAD01_C6_SUPPLEMENTAL_ORACLE_IDS],
				["c7-f4", IWAD01_C7_F4_EXPECTED_IDS],
				["c15-runtime", IWAD01_C15_RUNTIME_ORACLE_IDS],
			] as const) {
				oracleFactFailures({
					refuse,
					fact: asObj(oracles[tag]),
					tag,
					expectedIds,
					read,
					phaseMap,
					evidence: input.evidence,
				});
			}
		}
	}
	if (input.provenance !== null && input.executionCommit !== null) {
		for (const spec of IWAD01_MODEL_EXPECTATIONS) {
			const blobSha = input.provenance.readBlobSha256(input.executionCommit, spec.modelRel);
			if (blobSha === null) refuse("ORACLE_MODEL_NOT_TRACKED_AT_SUBJECT", spec.tag);
		}
	} else {
		refuse("ORACLE_MODEL_BINDING_UNVERIFIABLE");
	}
	return out;
}

/** One oracle stdout document: envelope, exact ordered ids, digest, build log. */
function oracleFactFailures(args: {
	refuse: (code: string, detail?: string) => void;
	fact: Json | null;
	tag: string;
	expectedIds: readonly string[];
	read: (fileName: string) => string | null;
	phaseMap: ReadonlyMap<string, string>;
	evidence: Iwad01ComposedEvidenceView;
}): void {
	const { refuse, fact, tag, expectedIds, read, phaseMap, evidence } = args;
	if (fact === null) {
		refuse("ORACLE_FACT_ABSENT", tag);
		return;
	}
	const format = IWAD01_ORACLE_ROW_FORMATS[tag];
	if (format === undefined) {
		refuse("ORACLE_ROW_FORMAT_UNDECLARED", tag);
		return;
	}
	if (fact.buildExit !== 0) refuse("ORACLE_BUILD_EXIT", `${tag}:${String(fact.buildExit)}`);
	if (fact.buildTimedOut === true) refuse("ORACLE_BUILD_TIMED_OUT", tag);
	if (fact.buildSpawnFailed === true) refuse("ORACLE_BUILD_SPAWN_FAILED", tag);
	if (fact.runExit !== 0) refuse("ORACLE_RUN_EXIT", `${tag}:${String(fact.runExit)}`);
	if (fact.buildVerified !== true) refuse("ORACLE_BUILD_NOT_VERIFIED", tag);
	const expectedVerified = IWAD01_ORACLE_BUILD_EXPECTED_VERIFIED[tag];
	if (fact.buildVerifiedCount !== expectedVerified) {
		refuse(
			"ORACLE_BUILD_VERIFIED_COUNT",
			`${tag}:${String(fact.buildVerifiedCount)}:expected=${expectedVerified}`,
		);
	}
	if (fact.buildErrorCount !== 0) refuse("ORACLE_BUILD_ERRORS", `${tag}:${String(fact.buildErrorCount)}`);
	if (fact.buildTimeoutCount !== 0) {
		refuse("ORACLE_BUILD_TIMEOUTS", `${tag}:${String(fact.buildTimeoutCount)}`);
	}
	const buildLog = read(`${tag}.build.log`);
	const buildSummary = buildLog === null ? null : parseIwad01DafnyVerifySummary(buildLog);
	if (buildSummary === null) refuse("ORACLE_BUILD_LOG_SUMMARY_ABSENT", tag);
	else {
		if (buildSummary.errors !== 0) refuse("ORACLE_BUILD_LOG_ERRORS", `${tag}:${buildSummary.errors}`);
		if (buildSummary.timeouts !== 0) refuse("ORACLE_BUILD_LOG_TIMEOUTS", `${tag}:${buildSummary.timeouts}`);
		if (buildSummary.verified !== expectedVerified) {
			refuse(
				"ORACLE_BUILD_LOG_VERIFIED_COUNT",
				`${tag}:${buildSummary.verified}:expected=${expectedVerified}`,
			);
		}
	}
	if (buildLog !== null && /(^|\n)Error:/.test(buildLog)) refuse("ORACLE_BUILD_LOG_ERROR_LINE", tag);
	const oraclePath = phaseMap.get(`${tag}.oracle.txt`);
	const oracleText = read(`${tag}.oracle.txt`);
	if (oraclePath === undefined || oracleText === null) {
		refuse("ORACLE_STDOUT_ABSENT", tag);
		return;
	}
	if (fact.oracleSha256 !== evidence.sha256(oraclePath)) refuse("ORACLE_STDOUT_DIGEST", tag);
	const lines = oracleText.split(/\r?\n/).filter((l) => l.trim().length > 0);
	if (fact.oracleRowLines !== lines.length) {
		refuse("ORACLE_STDOUT_LINE_COUNT", `${tag}:${String(fact.oracleRowLines)}:actual=${lines.length}`);
	}
	if (lines[0] !== format.begin || lines[lines.length - 1] !== format.end) {
		refuse("ORACLE_STDOUT_ENVELOPE", tag);
	}
	const ids = lines
		.filter((l) => l.startsWith(format.tag))
		.map((l) => l.slice(format.tag.length).split("|")[0] ?? "");
	if (new Set(ids).size !== ids.length) refuse("ORACLE_STDOUT_DUPLICATE_ID", tag);
	if (!sameStringArray(ids, [...expectedIds])) {
		refuse("ORACLE_STDOUT_ROSTER", `${tag}:${ids.length}:expected=${expectedIds.length}`);
	}
	if (lines.length !== ids.length + 2) refuse("ORACLE_STDOUT_ENVELOPE_EXTRA_LINES", tag);
}

/** Independent validation of the C7 F4 model-level row VALUES (not just ids). */
export function f4ModelRowFailures(oracleText: string): Iwad01ReceiptReason[] {
	const out: Iwad01ReceiptReason[] = [];
	const rows = oracleText.split(/\r?\n/).filter((l) => l.startsWith("F4ROW|"));
	const ids: string[] = [];
	for (const row of rows) {
		const fields = new Map<string, string>();
		for (const part of row.split("|").slice(1)) {
			const eq = part.indexOf("=");
			if (eq > 0) fields.set(part.slice(0, eq), part.slice(eq + 1));
		}
		const id = fields.get("id") ?? "";
		ids.push(id);
		const expected = IWAD01_C7_F4_EXPECTED_VALUES[id];
		if (expected === undefined) {
			out.push({ code: "F4_ROW_UNEXPECTED_ID", detail: id });
			continue;
		}
		if (fields.get("admits") !== expected.admits) {
			out.push({
				code: "F4_ROW_VALUE_MISMATCH",
				detail: `${id}:admits:${String(fields.get("admits"))}:expected=${expected.admits}`,
			});
		}
		if (fields.get("credited") !== expected.credited) {
			out.push({
				code: "F4_ROW_VALUE_MISMATCH",
				detail: `${id}:credited:${String(fields.get("credited"))}:expected=${expected.credited}`,
			});
		}
		if (fields.get("attempted") !== expected.attempted) {
			out.push({
				code: "F4_ROW_VALUE_MISMATCH",
				detail: `${id}:attempted:${String(fields.get("attempted"))}:expected=${expected.attempted}`,
			});
		}
	}
	if (new Set(ids).size !== ids.length) out.push({ code: "F4_ROW_DUPLICATE_ID" });
	if (!sameStringArray(ids, [...IWAD01_C7_F4_EXPECTED_IDS])) {
		out.push({ code: "F4_ROW_ROSTER", detail: `${ids.length}` });
	}
	return out;
}

/**
 * INDEPENDENT semantic validation of the CORRESPONDENCE_WITNESS phase: the
 * strict C7 admission over 15 measured + 10 supplemental, the C15 strict
 * comparison over 13 + 8, the F4 model-level row VALUES and the per-phase
 * summary agreement with the independently observed evidence.
 */
export function correspondenceWitnessFailures(input: {
	readonly byPhase: ReadonlyMap<Iwad01ComposedPhaseId, ReadonlyMap<string, string>>;
	readonly evidence: Iwad01ComposedEvidenceView;
}): Iwad01ReceiptReason[] {
	const out: Iwad01ReceiptReason[] = [];
	const refuse = (code: string, detail?: string) => out.push({ code, detail });
	const corr = input.byPhase.get("CORRESPONDENCE_WITNESS");
	const oracle = input.byPhase.get("ORACLE_GENERATION");
	if (corr === undefined || oracle === undefined) {
		refuse("CORRESPONDENCE_PHASE_ABSENT");
		return out;
	}
	const readText = (map: ReadonlyMap<string, string>, fileName: string): string | null => {
		const p = map.get(fileName);
		return p === undefined ? null : input.evidence.readText(p);
	};
	const shaOf = (map: ReadonlyMap<string, string>, fileName: string): string | null => {
		const p = map.get(fileName);
		return p === undefined ? null : input.evidence.sha256(p);
	};
	const parseJson = (text: string | null): Json | null => {
		if (text === null) return null;
		try {
			return asObj(JSON.parse(text));
		} catch {
			return null;
		}
	};
	const adm = parseJson(readText(corr, "c7-admission.receipt.json"));
	if (adm === null) refuse("CORRESPONDENCE_C7_ADMISSION_ABSENT");
	else {
		if (adm.verdict !== "GREEN") refuse("CORRESPONDENCE_C7_ADMISSION_NOT_GREEN", String(adm.verdict));
		if (Array.isArray(adm.failureClasses) && (adm.failureClasses as unknown[]).length !== 0) {
			refuse("CORRESPONDENCE_C7_ADMISSION_FAILURE_CLASSES");
		}
		if (Array.isArray(adm.errors) && (adm.errors as unknown[]).length !== 0) {
			refuse("CORRESPONDENCE_C7_ADMISSION_ERRORS");
		}
		const measured = Array.isArray(adm.measuredRoster) ? (adm.measuredRoster as unknown[]) : [];
		const supplemental = Array.isArray(adm.supplementalRosterFrozen)
			? (adm.supplementalRosterFrozen as unknown[])
			: [];
		if (!sameStringArray(measured, [...IWAD01_C6_MEASURED_ORACLE_IDS])) {
			refuse("CORRESPONDENCE_C7_MEASURED_ROSTER", String(measured.length));
		}
		if (!sameStringArray(supplemental, [...IWAD01_C6_SUPPLEMENTAL_ORACLE_IDS])) {
			refuse("CORRESPONDENCE_C7_SUPPLEMENTAL_ROSTER", String(supplemental.length));
		}
		if (adm.measuredRowCount !== 15) refuse("CORRESPONDENCE_C7_MEASURED_COUNT", String(adm.measuredRowCount));
		if (adm.supplementalRowCount !== 10) {
			refuse("CORRESPONDENCE_C7_SUPPLEMENTAL_COUNT", String(adm.supplementalRowCount));
		}
		if (adm.corpusSha256 !== shaOf(oracle, "c6-measured-rows.json")) {
			refuse("CORRESPONDENCE_C7_CORPUS_DIGEST");
		}
		if (adm.oracleSha256 !== shaOf(oracle, "c6-measured.oracle.txt")) {
			refuse("CORRESPONDENCE_C7_ORACLE_DIGEST");
		}
		if (adm.supplementalSha256 !== shaOf(oracle, "c6-supplemental-rows.json")) {
			refuse("CORRESPONDENCE_C7_SUPPLEMENTAL_DIGEST");
		}
		if (adm.supplementalOracleSha256 !== shaOf(oracle, "c6-supplemental.oracle.txt")) {
			refuse("CORRESPONDENCE_C7_SUPPLEMENTAL_ORACLE_DIGEST");
		}
	}
	return correspondenceComparisonFailures({
		out,
		refuse,
		cmp: parseJson(readText(corr, "c15-comparison.receipt.json")),
		readText,
		shaOf,
		corr,
		oracle,
		byPhase: input.byPhase,
		parseJson,
	});
}

/** C15 comparison + F4 model rows + per-phase summary agreement. */
function correspondenceComparisonFailures(args: {
	out: Iwad01ReceiptReason[];
	refuse: (code: string, detail?: string) => void;
	cmp: Json | null;
	readText: (map: ReadonlyMap<string, string>, fileName: string) => string | null;
	shaOf: (map: ReadonlyMap<string, string>, fileName: string) => string | null;
	corr: ReadonlyMap<string, string>;
	oracle: ReadonlyMap<string, string>;
	byPhase: ReadonlyMap<Iwad01ComposedPhaseId, ReadonlyMap<string, string>>;
	parseJson: (text: string | null) => Json | null;
}): Iwad01ReceiptReason[] {
	const { refuse, cmp, readText, shaOf, corr, oracle, byPhase, parseJson } = args;
	if (cmp === null) refuse("CORRESPONDENCE_C15_RECEIPT_ABSENT");
	else {
		if (cmp.verdict !== "GREEN") refuse("CORRESPONDENCE_C15_NOT_GREEN", String(cmp.verdict));
		const declared = Array.isArray(cmp.declaredRoster) ? (cmp.declaredRoster as unknown[]) : [];
		const synthetic = Array.isArray(cmp.declaredSyntheticRoster)
			? (cmp.declaredSyntheticRoster as unknown[])
			: [];
		if (!sameStringArray(declared, IWAD01_C15_RUNTIME_ORACLE_IDS.slice(0, 13))) {
			refuse("CORRESPONDENCE_C15_DECLARED_ROSTER", String(declared.length));
		}
		if (!sameStringArray(synthetic, IWAD01_C15_RUNTIME_ORACLE_IDS.slice(13))) {
			refuse("CORRESPONDENCE_C15_SYNTHETIC_ROSTER", String(synthetic.length));
		}
		if (cmp.rowCount !== 13) refuse("CORRESPONDENCE_C15_ROW_COUNT", String(cmp.rowCount));
		if (cmp.corpusSha256 !== shaOf(oracle, "c15-runtime-corpus.json")) {
			refuse("CORRESPONDENCE_C15_CORPUS_DIGEST");
		}
		if (cmp.oracleSha256 !== shaOf(oracle, "c15-runtime.oracle.txt")) {
			refuse("CORRESPONDENCE_C15_ORACLE_DIGEST");
		}
		const perRow = Array.isArray(cmp.perRow) ? (cmp.perRow as Json[]) : [];
		if (perRow.length !== 13) refuse("CORRESPONDENCE_C15_PER_ROW_POPULATION", String(perRow.length));
		if (
			!sameStringArray(
				perRow.map((r) => str(r.rowId) ?? ""),
				IWAD01_C15_RUNTIME_ORACLE_IDS.slice(0, 13),
			)
		) {
			refuse("CORRESPONDENCE_C15_PER_ROW_ROSTER");
		}
		for (const row of perRow) {
			if (row.verdict !== "MATCH") refuse("CORRESPONDENCE_C15_ROW_NOT_MATCH", String(row.rowId));
			if (Array.isArray(row.failures) && (row.failures as unknown[]).length !== 0) {
				refuse("CORRESPONDENCE_C15_ROW_FAILURES", String(row.rowId));
			}
		}
	}
	const f4Text = readText(oracle, "c7-f4.oracle.txt");
	if (f4Text === null) refuse("CORRESPONDENCE_F4_STDOUT_ABSENT");
	else for (const f of f4ModelRowFailures(f4Text)) refuse(f.code, f.detail);
	const corrSummary = parseJson(readText(corr, "summary.json"));
	if (corrSummary === null) refuse("CORRESPONDENCE_SUMMARY_ABSENT");
	else {
		if (corrSummary.status !== "PASS") {
			refuse("CORRESPONDENCE_SUMMARY_NOT_PASS", String(corrSummary.status));
		}
		if (Array.isArray(corrSummary.failures) && (corrSummary.failures as unknown[]).length !== 0) {
			refuse("CORRESPONDENCE_SUMMARY_FAILURES_RECORDED");
		}
		if (corrSummary.admissionExit !== 0) refuse("CORRESPONDENCE_SUMMARY_ADMISSION_EXIT");
		if (corrSummary.comparisonExit !== 0) refuse("CORRESPONDENCE_SUMMARY_COMPARISON_EXIT");
		if (corrSummary.qRowsMet !== IWAD01_Q_REQUIRED_IDS.length) {
			refuse("CORRESPONDENCE_SUMMARY_Q_ROWS_MET", String(corrSummary.qRowsMet));
		}
		const unmet = Array.isArray(corrSummary.qRowsUnmet) ? (corrSummary.qRowsUnmet as unknown[]) : [];
		if (unmet.length !== 0) refuse("CORRESPONDENCE_SUMMARY_Q_ROWS_UNMET");
	}
	const mva = byPhase.get("MODEL_VERIFY_AUDIT") ?? new Map<string, string>();
	const mvaSummary = parseJson(readText(mva, "summary.json"));
	if (mvaSummary === null) refuse("MODEL_VERIFY_SUMMARY_ABSENT");
	else if (mvaSummary.status !== "PASS") refuse("MODEL_VERIFY_SUMMARY_NOT_PASS");
	return args.out;
}

/** Resolve the locked nixpkgs rev from the execution subject's flake.lock text. */
export function parseIwad01FlakeLockNixpkgsRev(text: string): string | null {
	try {
		const json = JSON.parse(text) as {
			nodes?: Record<string, { locked?: { repo?: string; rev?: string } }>;
		};
		const nodes = json.nodes ?? {};
		const direct = nodes["nixpkgs"];
		if (typeof direct?.locked?.rev === "string" && direct.locked.rev.length > 0) return direct.locked.rev;
		for (const [, node] of Object.entries(nodes)) {
			if (node?.locked?.repo === "nixpkgs" && typeof node.locked.rev === "string") return node.locked.rev;
		}
		return null;
	} catch {
		return null;
	}
}

/**
 * The context an EXACT command-descriptor comparison needs. Only explicitly
 * permitted paths are normalized: the repository root, the confined invocation
 * root and the digest-bound phase artifacts. Everything else is literal.
 */
export interface Iwad01CommandContext {
	readonly repoRoot: string;
	readonly invocationRootRel: string;
	readonly toolPaths: Readonly<Record<string, readonly string[]>>;
	readonly artifactSha256: (phaseId: Iwad01ComposedPhaseId, fileName: string) => string | null;
}

/** Resolve a descriptor template to the exact expected absolute path/argv. */
export function resolveIwad01CommandTemplate(
	template: string,
	ctx: Iwad01CommandContext,
): string | null {
	const repoRoot = ctx.repoRoot.replace(/\/+$/, "");
	const invAbs = `${repoRoot}/${ctx.invocationRootRel}`;
	if (template.includes("${SHA256:")) {
		const m = /^\$\{SHA256:([A-Z_]+)\/([^}]+)\}$/.exec(template);
		if (m === null) return null;
		return ctx.artifactSha256(m[1]! as Iwad01ComposedPhaseId, m[2]!) ?? "\u0000UNRESOLVED";
	}
	return template.split("${INVOCATION}").join(invAbs).split("${REPO}").join(repoRoot);
}

/** Independent EXACT command-descriptor validation of one phase. */
export function commandPopulationFailures(
	phaseId: Iwad01ComposedPhaseId,
	commands: readonly Json[],
	ctx: Iwad01CommandContext | null,
): Iwad01ReceiptReason[] {
	const out: Iwad01ReceiptReason[] = [];
	const expected = IWAD01_EXPECTED_EXECUTION_COUNTS[phaseId];
	if (commands.length !== expected) {
		out.push({
			code: "PHASE_COMMAND_POPULATION",
			detail: `${phaseId}:${commands.length}:expected=${expected}`,
		});
	}
	if (phaseId === "MODEL_VERIFY_AUDIT") {
		// Each declared model, verify THEN audit, in the fixed roster order.
		const want: string[] = [];
		for (const spec of IWAD01_MODEL_EXPECTATIONS) {
			want.push(`verify:${spec.modelRel}`);
			want.push(`audit:${spec.modelRel}`);
		}
		const got = commands.map((c) => {
			const argv = Array.isArray(c.argv) ? (c.argv as unknown[]).map((x) => String(x)) : [];
			return `${argv[1]}:${argv[2]}`;
		});
		if (!sameStringArray(got, want)) {
			out.push({ code: "PHASE_COMMAND_ROSTER", detail: "MODEL_VERIFY_AUDIT" });
		}
	}
	const declared = IWAD01_C18_COMMAND_ROSTER[phaseId];
	if (declared.length === 0) {
		if (expected > 0) out.push({ code: "PHASE_COMMAND_ROSTER_UNDECLARED", detail: phaseId });
		return out;
	}
	if (ctx === null) {
		out.push({ code: "PHASE_COMMAND_CONTEXT_ABSENT", detail: phaseId });
		return out;
	}
	for (const [index, descriptor] of declared.entries()) {
		const command = commands[index];
		if (command === undefined) continue;
		const argv = Array.isArray(command.argv) ? (command.argv as unknown[]).map((x) => String(x)) : [];
		const acceptedTools = ctx.toolPaths[descriptor.tool] ?? [];
		if (!acceptedTools.includes(argv[0] ?? "")) {
			out.push({
				code: "PHASE_COMMAND_TOOL",
				detail: `${phaseId}:${index}:${String(argv[0])}:expected=${descriptor.tool}`,
			});
		}
		const wantArgs = descriptor.args.map((a) => resolveIwad01CommandTemplate(a, ctx));
		const gotArgs = argv.slice(1);
		const argsOk =
			wantArgs.length === gotArgs.length && wantArgs.every((w, i) => w !== null && w === gotArgs[i]);
		if (!argsOk) {
			out.push({ code: "PHASE_COMMAND_ARGS", detail: `${phaseId}:${index}` });
		}
		const wantCwd = resolveIwad01CommandTemplate(descriptor.cwd, ctx);
		if (wantCwd === null || (typeof command.cwd === "string" ? command.cwd : null) !== wantCwd) {
			out.push({ code: "PHASE_COMMAND_CWD", detail: `${phaseId}:${index}` });
		}
		if (command.exit !== descriptor.exit) {
			out.push({ code: "PHASE_COMMAND_EXPECTED_EXIT", detail: `${phaseId}:${index}:${String(command.exit)}` });
		}
		if (command.signal !== null && command.signal !== undefined) {
			out.push({ code: "PHASE_COMMAND_SIGNAL", detail: `${phaseId}:${index}:${String(command.signal)}` });
		}
		if (command.timedOut === true) {
			out.push({ code: "PHASE_COMMAND_TIMED_OUT", detail: `${phaseId}:${index}` });
		}
		if (command.spawnFailed === true) {
			out.push({ code: "PHASE_COMMAND_SPAWN_FAILED", detail: `${phaseId}:${index}` });
		}
	}
	return out;
}

/** Confine + digest every declared artifact of one phase against actual bytes. */
export function artifactPopulationFailures(
	phaseId: Iwad01ComposedPhaseId,
	invocationRoot: string,
	artifacts: readonly Json[],
	evidence: Iwad01ComposedEvidenceView,
): { readonly failures: readonly Iwad01ReceiptReason[]; readonly byFile: ReadonlyMap<string, string> } {
	const failures: Iwad01ReceiptReason[] = [];
	const prefix = `${invocationRoot}/phases/${phaseId}/`;
	const expectedFiles = [...IWAD01_PHASE_ARTIFACT_FILES[phaseId]];
	const seenFiles = new Set<string>();
	const byFile = new Map<string, string>();
	const seenPaths = new Set<string>();
	for (const artifact of artifacts) {
		const path = str(artifact.path);
		const digest = artifact.sha256;
		if (path === null || !isSha(digest)) {
			failures.push({ code: "ARTIFACT_MALFORMED_ENTRY", detail: phaseId });
			continue;
		}
		if (seenPaths.has(path)) failures.push({ code: "ARTIFACT_DUPLICATE_PATH", detail: path });
		seenPaths.add(path);
		if (!isConfinedRepoPath(prefix.slice(0, -1), path)) {
			failures.push({ code: "ARTIFACT_PATH_NOT_CONFINED", detail: path });
			continue;
		}
		const fileName = path.slice(prefix.length);
		if (fileName.includes("/") || fileName.length === 0) {
			failures.push({ code: "ARTIFACT_PATH_NOT_FLAT", detail: path });
			continue;
		}
		if (seenFiles.has(fileName)) failures.push({ code: "ARTIFACT_DUPLICATE_FILE", detail: path });
		seenFiles.add(fileName);
		const actual = evidence.sha256(path);
		if (actual === null) failures.push({ code: "ARTIFACT_BYTES_ABSENT", detail: path });
		else if (actual !== digest) failures.push({ code: "ARTIFACT_DIGEST_MISMATCH", detail: path });
		byFile.set(fileName, path);
	}
	for (const file of expectedFiles) {
		if (!seenFiles.has(file)) failures.push({ code: "ARTIFACT_DECLARED_FILE_ABSENT", detail: `${phaseId}:${file}` });
	}
	for (const file of seenFiles) {
		if (!expectedFiles.includes(file)) failures.push({ code: "ARTIFACT_UNDECLARED_FILE", detail: `${phaseId}:${file}` });
	}
	return { failures, byFile };
}

/** Structure of the independent Q01..Q12 coverage validation input. */
export interface Iwad01QCoverageInput {
	readonly byPhase: ReadonlyMap<Iwad01ComposedPhaseId, ReadonlyMap<string, string>>;
	readonly evidence: Iwad01ComposedEvidenceView;
	readonly provenance: Iwad01ComposedProvenance | null;
	readonly executionCommit: string | null;
	readonly phasesRaw: readonly Json[];
}

/**
 * INDEPENDENT Q01..Q12 coverage validation of the ACTUAL q-coverage.json bytes.
 * It never trusts a self-reported row count, digest or PASS: it re-derives each
 * required row from the SOURCE-OWNED expectation map, re-reads the bound
 * machine-readable result artifacts, and re-parses the assertions itself.
 */
export function qCoverageFailures(input: Iwad01QCoverageInput): Iwad01ReceiptReason[] {
	const out: Iwad01ReceiptReason[] = [];
	const refuse = (code: string, detail?: string) => out.push({ code, detail });
	const qPath = input.byPhase.get("CORRESPONDENCE_WITNESS")?.get("q-coverage.json");
	if (qPath === undefined) {
		refuse("Q_COVERAGE_ABSENT", "CORRESPONDENCE_WITNESS:q-coverage.json");
		return out;
	}
	const qText = input.evidence.readText(qPath);
	if (qText === null) {
		refuse("Q_COVERAGE_BYTES_ABSENT", qPath);
		return out;
	}
	let qDoc: Json | null = null;
	try {
		qDoc = asObj(JSON.parse(qText));
	} catch {
		qDoc = null;
	}
	if (qDoc === null) {
		refuse("Q_COVERAGE_MALFORMED", qPath);
		return out;
	}
	if (qDoc.schema !== "iwad01c19.q-coverage.v1") {
		refuse("Q_COVERAGE_SCHEMA_MISMATCH", String(qDoc.schema));
	}
	if (
		!Array.isArray(qDoc.requiredIds) ||
		!sameStringArray(qDoc.requiredIds as unknown[], [...IWAD01_Q_REQUIRED_IDS])
	) {
		refuse("Q_COVERAGE_REQUIRED_IDS_MISMATCH");
	}
	const rowsRaw = Array.isArray(qDoc.rows) ? (qDoc.rows as Json[]) : null;
	if (rowsRaw === null) {
		refuse("Q_COVERAGE_ROWS_ABSENT");
		return out;
	}
	if (rowsRaw.length !== IWAD01_Q_REQUIRED_IDS.length) {
		refuse("Q_COVERAGE_ROW_COUNT", String(rowsRaw.length));
	}
	const byId = new Map<string, Json>();
	for (const row of rowsRaw) {
		const id = str(row.id);
		if (id === null) {
			refuse("Q_ROW_ID_MALFORMED");
			continue;
		}
		if (byId.has(id)) refuse("Q_ROW_DUPLICATE", id);
		byId.set(id, row);
	}
	const orderedIds = rowsRaw.map((r) => str(r.id) ?? "");
	if (!sameStringArray(orderedIds, [...IWAD01_Q_REQUIRED_IDS])) {
		refuse("Q_ROW_ORDER_OR_IDENTITY_MISMATCH", orderedIds.join(","));
	}
	for (const key of byId.keys()) {
		if (!(IWAD01_Q_REQUIRED_IDS as readonly string[]).includes(key)) {
			refuse("Q_ROW_FOREIGN_IDENTITY", key);
		}
	}
	const assertionCache = new Map<string, ReturnType<typeof parseIwad01VitestResult>>();
	const assertionsOf = (fileName: string) => {
		if (!assertionCache.has(fileName)) {
			const p = input.byPhase.get("CORRESPONDENCE_WITNESS")?.get(fileName);
			const t = p === undefined ? null : input.evidence.readText(p);
			assertionCache.set(fileName, t === null ? null : parseIwad01VitestResult(t));
		}
		return assertionCache.get(fileName) ?? null;
	};
	const commandOf = (phaseId: Iwad01ComposedPhaseId): readonly Json[] => {
		const found = input.phasesRaw.find((p) => str(p.phaseId) === phaseId);
		if (found === undefined) return [];
		return Array.isArray(found.commands) ? (found.commands as Json[]) : [];
	};
	return qCoverageRowFailures({
		out,
		refuse,
		qDoc,
		byId,
		assertionsOf,
		commandOf,
		input,
	});
}

/** Row-level half of the independent Q validation. */
function qCoverageRowFailures(args: {
	out: Iwad01ReceiptReason[];
	refuse: (code: string, detail?: string) => void;
	qDoc: Json;
	byId: Map<string, Json>;
	assertionsOf: (fileName: string) => ReturnType<typeof parseIwad01VitestResult>;
	commandOf: (phase: Iwad01ComposedPhaseId) => readonly Json[];
	input: Iwad01QCoverageInput;
}): Iwad01ReceiptReason[] {
	const { out, refuse, byId, assertionsOf, commandOf, input } = args;
	for (const expectation of IWAD01_Q_EXPECTATIONS) {
		const row = byId.get(expectation.id);
		if (row === undefined) {
			refuse("Q_ROW_MISSING", expectation.id);
			continue;
		}
		if (row.status !== "MET") {
			refuse("Q_ROW_UNMET", `${expectation.id}:${String(row.reason)}`);
		} else if (row.reason !== null && row.reason !== undefined) {
			refuse("Q_ROW_UNMET_WITH_REASON", expectation.id);
		}
		const casesRaw = Array.isArray(row.cases) ? (row.cases as Json[]) : [];
		if (casesRaw.length !== expectation.cases.length) {
			refuse("Q_ROW_CASE_POPULATION", `${expectation.id}:${casesRaw.length}`);
		}
		const seenKeys = new Set<string>();
		for (const expected of expectation.cases) {
			seenKeys.add(`${expected.file}|${expected.fullName}`);
			const reported = casesRaw.find(
				(c) => str(c.file) === expected.file && str(c.fullName) === expected.fullName,
			);
			if (reported === undefined) {
				refuse("Q_CASE_MISSING", `${expectation.id}:${expected.title.slice(0, 60)}`);
				continue;
			}
			qCoverageCaseFailures({ refuse, reported, expected, expectation, assertionsOf, commandOf, input });
		}
		for (const reported of casesRaw) {
			const key = `${str(reported.file) ?? ""}|${str(reported.fullName) ?? ""}`;
			if (!seenKeys.has(key)) {
				refuse("Q_ROW_FOREIGN_CASE", `${expectation.id}:${String(reported.file)}`);
			}
		}
		qCoverageHistoricalFailures({ refuse, row, expectation, input });
	}
	const f4 = asObj(args.qDoc.f4);
	if (f4 === null) refuse("Q_F4_ABSENT");
	else if (f4.modelLevel !== true || f4.productionCaptureClaim !== false) {
		refuse("Q_F4_EVIDENCE_CLASS_MISMATCH");
	}
	return out;
}

/** Case-level independent Q validation: class, producer, digest and re-parse. */
function qCoverageCaseFailures(args: {
	refuse: (code: string, detail?: string) => void;
	reported: Json;
	expected: (typeof IWAD01_Q_EXPECTATIONS)[number]["cases"][number];
	expectation: (typeof IWAD01_Q_EXPECTATIONS)[number];
	assertionsOf: (fileName: string) => ReturnType<typeof parseIwad01VitestResult>;
	commandOf: (phase: Iwad01ComposedPhaseId) => readonly Json[];
	input: Iwad01QCoverageInput;
}): void {
	const { refuse, reported, expected, expectation, assertionsOf, commandOf, input } = args;
	if (str(reported.title) !== expected.title) {
		refuse("Q_CASE_TITLE_MISMATCH", `${expectation.id}:${expected.title.slice(0, 60)}`);
	}
	if (reported.evidenceClass !== expected.evidenceClass) {
		refuse(
			"Q_CASE_EVIDENCE_CLASS_MISMATCH",
			`${expectation.id}:${String(reported.evidenceClass)}:expected=${expected.evidenceClass}`,
		);
	}
	if (reported.testStatus !== "passed") {
		refuse("Q_CASE_NOT_PASSED", `${expectation.id}:${String(reported.testStatus)}`);
	}
	const source = IWAD01_Q_RESULT_SOURCES[expected.file];
	if (source === undefined) {
		refuse("Q_CASE_RESULT_SOURCE_UNDECLARED", `${expectation.id}:${expected.file}`);
		return;
	}
	if (reported.producedByPhase !== source.producedByPhase) {
		refuse("Q_CASE_PRODUCER_MISMATCH", `${expectation.id}:${expected.file}`);
	}
	if (reported.producedByCommandIndex !== source.producedByCommandIndex) {
		refuse("Q_CASE_PRODUCER_COMMAND_MISMATCH", `${expectation.id}:${expected.file}`);
	}
	const producing = commandOf(source.producedByPhase)[source.producedByCommandIndex];
	if (producing === undefined) {
		refuse("Q_CASE_PRODUCING_COMMAND_ABSENT", `${expectation.id}:${source.producedByPhase}`);
	} else {
		if (producing.exit !== 0) {
			refuse("Q_CASE_PRODUCING_COMMAND_EXIT", `${expectation.id}:${String(producing.exit)}`);
		}
		if (producing.timedOut === true) refuse("Q_CASE_PRODUCING_COMMAND_TIMED_OUT", expectation.id);
		if (producing.spawnFailed === true) {
			refuse("Q_CASE_PRODUCING_COMMAND_SPAWN_FAILED", expectation.id);
		}
	}
	const resultPath = input.byPhase.get("CORRESPONDENCE_WITNESS")?.get(source.artifactFile);
	if (resultPath === undefined) {
		refuse("Q_CASE_RESULT_ARTIFACT_UNDECLARED", `${expectation.id}:${source.artifactFile}`);
	} else {
		if (str(reported.resultArtifact) !== resultPath) {
			refuse("Q_CASE_RESULT_ARTIFACT_PATH_MISMATCH", `${expectation.id}:${source.artifactFile}`);
		}
		if (reported.resultArtifactSha256 !== input.evidence.sha256(resultPath)) {
			refuse("Q_CASE_RESULT_ARTIFACT_DIGEST_MISMATCH", `${expectation.id}:${source.artifactFile}`);
		}
	}
	const assertions = assertionsOf(source.artifactFile);
	const match = assertions?.find((a) => a.fullName === expected.fullName && a.title === expected.title);
	if (assertions === null) {
		refuse("Q_CASE_RESULT_UNPARSEABLE", `${expectation.id}:${source.artifactFile}`);
	} else if (match === undefined) {
		refuse("Q_CASE_ASSERTION_NOT_OBSERVED", `${expectation.id}:${expected.title.slice(0, 60)}`);
	} else if (match.status !== "passed") {
		refuse("Q_CASE_ASSERTION_STATUS", `${expectation.id}:${match.status}`);
	}
	if (input.provenance !== null && input.executionCommit !== null) {
		const blobSha = input.provenance.readBlobSha256(input.executionCommit, expected.file);
		if (blobSha === null) {
			refuse("Q_CASE_SOURCE_NOT_TRACKED_AT_SUBJECT", `${expectation.id}:${expected.file}`);
		} else if (reported.sourceSha256 !== blobSha) {
			refuse("Q_CASE_SOURCE_DIGEST_MISMATCH", `${expectation.id}:${expected.file}`);
		}
	} else {
		refuse("Q_CASE_SOURCE_BINDING_UNVERIFIABLE", expectation.id);
	}
}

/** Historical causal evidence (Q02) must resolve at the EXACT subject blob. */
function qCoverageHistoricalFailures(args: {
	refuse: (code: string, detail?: string) => void;
	row: Json;
	expectation: (typeof IWAD01_Q_EXPECTATIONS)[number];
	input: Iwad01QCoverageInput;
}): void {
	const { refuse, row, expectation, input } = args;
	if (expectation.historical === undefined) return;
	const h = asObj(row.historical);
	if (h === null) {
		refuse("Q_HISTORICAL_EVIDENCE_ABSENT", expectation.id);
		return;
	}
	if (h.evidenceClass !== "HISTORICAL_CAUSAL") refuse("Q_HISTORICAL_EVIDENCE_CLASS", expectation.id);
	if (str(h.path) !== expectation.historical.path) {
		refuse("Q_HISTORICAL_EVIDENCE_PATH_MISMATCH", expectation.id);
	}
	if (h.sha256 !== expectation.historical.sha256) {
		refuse("Q_HISTORICAL_EVIDENCE_DIGEST_MISMATCH", expectation.id);
	}
	if (h.predecessorSubject !== expectation.historical.predecessorSubject) {
		refuse("Q_HISTORICAL_PREDECESSOR_MISMATCH", expectation.id);
	}
	if (input.provenance !== null && input.executionCommit !== null) {
		const blobSha = input.provenance.readBlobSha256(input.executionCommit, expectation.historical.path);
		if (blobSha !== expectation.historical.sha256) {
			refuse("Q_HISTORICAL_EVIDENCE_SUBJECT_MISMATCH", String(blobSha));
		}
	} else {
		refuse("Q_HISTORICAL_EVIDENCE_UNVERIFIABLE", expectation.id);
	}
}

/**
 * INDEPENDENT semantic re-parse of every declared artifact's ACTUAL bytes. A
 * consistent attacker-rebound digest cannot survive here: the content itself
 * must satisfy the family's verified expectations.
 */
export function semanticArtifactFailures(
	byPhase: ReadonlyMap<Iwad01ComposedPhaseId, ReadonlyMap<string, string>>,
	evidence: Iwad01ComposedEvidenceView,
): Iwad01ReceiptReason[] {
	const out: Iwad01ReceiptReason[] = [];
	const read = (phase: Iwad01ComposedPhaseId, file: string): string | null => {
		const path = byPhase.get(phase)?.get(file);
		if (path === undefined) return null;
		return evidence.readText(path);
	};
	for (const spec of IWAD01_MODEL_EXPECTATIONS) {
		const verifyText = read("MODEL_VERIFY_AUDIT", `${spec.tag}.verify.log`);
		const summary = verifyText === null ? null : parseIwad01DafnyVerifySummary(verifyText);
		if (summary === null) out.push({ code: "VERIFY_SUMMARY_ABSENT", detail: spec.tag });
		else {
			if (summary.errors !== 0) out.push({ code: "VERIFY_ERRORS", detail: `${spec.tag}:${summary.errors}` });
			if (summary.timeouts !== 0) out.push({ code: "VERIFY_TIMEOUTS", detail: `${spec.tag}:${summary.timeouts}` });
			if (summary.verified !== spec.verified) {
				out.push({
					code: "VERIFY_COUNT_MISMATCH",
					detail: `${spec.tag}:${summary.verified}:expected=${spec.verified}`,
				});
			}
		}
		const auditText = read("MODEL_VERIFY_AUDIT", `${spec.tag}.audit.log`);
		const findings = auditText === null ? null : parseIwad01DafnyAuditFindings(auditText);
		if (findings === null) out.push({ code: "AUDIT_SUMMARY_ABSENT", detail: spec.tag });
		else if (findings !== 0) out.push({ code: "AUDIT_FINDINGS", detail: `${spec.tag}:${findings}` });
		if (auditText !== null && /^Warning:/m.test(auditText)) out.push({ code: "AUDIT_WARNING", detail: spec.tag });
	}
	const summaryText = read("MODEL_VERIFY_AUDIT", "summary.json");
	if (summaryText === null) out.push({ code: "PHASE_SUMMARY_ABSENT", detail: "MODEL_VERIFY_AUDIT" });
	else {
		let parsed: Json | null = null;
		try {
			parsed = asObj(JSON.parse(summaryText));
		} catch {
			parsed = null;
		}
		if (parsed === null) out.push({ code: "PHASE_SUMMARY_MALFORMED", detail: "MODEL_VERIFY_AUDIT" });
		else {
			if (parsed.status !== "PASS") out.push({ code: "PHASE_SUMMARY_NOT_PASS", detail: String(parsed.status) });
			if (Array.isArray(parsed.failures) && (parsed.failures as unknown[]).length !== 0) {
				out.push({ code: "PHASE_SUMMARY_FAILURES_RECORDED", detail: "MODEL_VERIFY_AUDIT" });
			}
		}
	}
	return out;
}

/**
 * INDEPENDENT ADVERSE-phase validation (ACT-CLINEMM-IWAD-01-C20).
 *
 * Every recorded mutant/control verdict is RE-DERIVED from the actual raw
 * bytes; a self-consistent receipt that merely CLAIMS ALL_KILLED / GREEN /
 * PASS without the discriminating evidence is refused.
 */
export function adverseFailures(
	byPhase: ReadonlyMap<Iwad01ComposedPhaseId, ReadonlyMap<string, string>>,
	evidence: Iwad01ComposedEvidenceView,
): Iwad01ReceiptReason[] {
	const out: Iwad01ReceiptReason[] = [];
	const refuse = (code: string, detail?: string) => out.push({ code, detail });
	const adverse = byPhase.get("ADVERSE");
	if (adverse === undefined) return out; // deferred → aggregation already refuses
	const read = (file: string): string | null => {
		const p = adverse.get(file);
		return p === undefined ? null : evidence.readText(p);
	};
	const parse = (text: string | null): Json | null => {
		if (text === null) return null;
		try {
			return asObj(JSON.parse(text));
		} catch {
			return null;
		}
	};

	// ---- C6 M1..M7 -------------------------------------------------------
	const c6RowsText = read("c6-mutants.rows.txt");
	if (c6RowsText === null) refuse("ADVERSE_C6_ROWS_ABSENT");
	else {
		const lines = c6RowsText.split(/\r?\n/);
		const b = lines.indexOf("IWAD01C6_MUT_ROWS_BEGIN");
		const e = lines.indexOf("IWAD01C6_MUT_ROWS_END");
		if (b < 0 || e < 0 || e < b) refuse("ADVERSE_C6_ROWS_UNMARKED");
		else {
			const mutRows: Array<Record<string, string>> = [];
			const f4Rows: Array<Record<string, string>> = [];
			for (const line of lines.slice(b + 1, e)) {
				if (line.trim() === "") continue;
				const parts = line.split("|");
				const kind = parts[0];
				const fields: Record<string, string> = {};
				for (const p of parts.slice(1)) {
					const eq = p.indexOf("=");
					if (eq > 0) fields[p.slice(0, eq)] = p.slice(eq + 1);
				}
				if (kind === "MUT") mutRows.push(fields);
				else if (kind === "F4") f4Rows.push(fields);
				else refuse("ADVERSE_C6_ROWS_UNKNOWN_KIND", String(kind));
			}
			if (mutRows.length === 0) refuse("ADVERSE_C6_MUT_ROWS_EMPTY");
			if (f4Rows.length !== 5) refuse("ADVERSE_C6_F4_ROWS_POPULATION", String(f4Rows.length));
			const derive: Record<string, string> = {
				M1: "m1",
				M2: "m2",
				M3: "m3",
				M4: "m4",
				M5: "m5",
				M7: "m7Owner",
			};
			for (const [cls, field] of Object.entries(derive)) {
				const pool = cls === "M7" ? f4Rows : mutRows;
				const baseField = cls === "M7" ? "baseOwner" : "base";
				const disc = pool.filter((r) => r[baseField] !== r[field]).map((r) => r.id ?? "");
				if (disc.length === 0) refuse("ADVERSE_C6_MUTANT_SURVIVOR", cls);
			}
			const m6Disc = mutRows.filter((r) => r.baseSel !== r.m6).map((r) => r.id ?? "");
			if (m6Disc.length === 0) refuse("ADVERSE_C6_MUTANT_SURVIVOR", "M6");
		}
	}
	const c6Receipt = parse(read("c6-mutants.receipt.json"));
	if (c6Receipt === null) refuse("ADVERSE_C6_RECEIPT_ABSENT");
	else {
		if (c6Receipt.schema !== "iwad01c6.mutants.v1") {
			refuse("ADVERSE_C6_RECEIPT_SCHEMA", String(c6Receipt.schema));
		}
		if (c6Receipt.verdict !== "ALL_KILLED") refuse("ADVERSE_C6_VERDICT", String(c6Receipt.verdict));
		if (c6Receipt.nonEquivalentAttempted !== IWAD01_C6_MUTANT_IDS.length) {
			refuse("ADVERSE_C6_DENOMINATOR", String(c6Receipt.nonEquivalentAttempted));
		}
		if (c6Receipt.killed !== IWAD01_C6_MUTANT_IDS.length) {
			refuse("ADVERSE_C6_KILLED", String(c6Receipt.killed));
		}
		if (Array.isArray(c6Receipt.survivors) && (c6Receipt.survivors as unknown[]).length !== 0) {
			refuse("ADVERSE_C6_SURVIVORS_RECORDED", JSON.stringify(c6Receipt.survivors));
		}
		if (
			Array.isArray(c6Receipt.equivalentExcluded) &&
			(c6Receipt.equivalentExcluded as unknown[]).length !== 0
		) {
			refuse("ADVERSE_C6_EQUIVALENT_EXCLUDED", JSON.stringify(c6Receipt.equivalentExcluded));
		}
		if (Array.isArray(c6Receipt.invalid) && (c6Receipt.invalid as unknown[]).length !== 0) {
			refuse("ADVERSE_C6_INVALID_RECORDED", JSON.stringify(c6Receipt.invalid));
		}
		const classes = Array.isArray(c6Receipt.classes) ? (c6Receipt.classes as Json[]) : [];
		if (!sameStringArray(classes.map((c) => String(c.class)), [...IWAD01_C6_MUTANT_IDS])) {
			refuse("ADVERSE_C6_CLASS_ROSTER", classes.map((c) => String(c.class)).join(","));
		}
		for (const c of classes) {
			if (c.killed !== true) refuse("ADVERSE_C6_CLASS_NOT_KILLED", String(c.class));
			const disc = Array.isArray(c.discriminatingRows) ? (c.discriminatingRows as unknown[]) : [];
			if (disc.length === 0) refuse("ADVERSE_C6_CLASS_NO_DISCRIMINATOR", String(c.class));
		}
	}
	return adverseFailuresRest(out, refuse, read, parse);
}

/** C7 mutants, comparator controls, C7 admission arms and C15 sensitivity. */
function adverseFailuresRest(
	out: Iwad01ReceiptReason[],
	refuse: (code: string, detail?: string) => void,
	read: (file: string) => string | null,
	parse: (text: string | null) => Json | null,
): Iwad01ReceiptReason[] {
	// ---- C7 M7a/M7b/M7c ---------------------------------------------------
	const c7RowsText = read("c7-mutants.rows.txt");
	if (c7RowsText === null) refuse("ADVERSE_C7_ROWS_ABSENT");
	else {
		const lines = c7RowsText.split(/\r?\n/);
		const b = lines.indexOf("IWAD01C7_MUT_ROWS_BEGIN");
		const e = lines.indexOf("IWAD01C7_MUT_ROWS_END");
		if (b < 0 || e < 0 || e < b) refuse("ADVERSE_C7_ROWS_UNMARKED");
		else {
			const rows: Array<Record<string, string>> = [];
			for (const line of lines.slice(b + 1, e)) {
				if (line.trim() === "") continue;
				if (!line.startsWith("MUTROW|")) continue;
				const fields: Record<string, string> = {};
				for (const p of line.split("|").slice(1)) {
					const eq = p.indexOf("=");
					if (eq > 0) fields[p.slice(0, eq)] = p.slice(eq + 1);
				}
				rows.push(fields);
			}
			if (rows.length === 0) refuse("ADVERSE_C7_MUT_ROWS_EMPTY");
			for (const field of ["m7a", "m7b", "m7c"] as const) {
				const disc = rows.filter((r) => r.base !== r[field]).map((r) => r.id ?? "");
				if (disc.length === 0) refuse("ADVERSE_C7_MUTANT_SURVIVOR", field);
			}
			const pos = rows.filter((r) => r.id === "F4A-MATCH");
			if (pos.length === 0) refuse("ADVERSE_C7_POSITIVE_ABSENT");
			else if (!pos.every((r) => r.base === r.m7a && r.base === r.m7b && r.base === r.m7c)) {
				refuse("ADVERSE_C7_POSITIVE_NOT_INTACT");
			}
		}
	}
	const c7Receipt = parse(read("c7-mutants.receipt.json"));
	if (c7Receipt === null) refuse("ADVERSE_C7_RECEIPT_ABSENT");
	else {
		if (c7Receipt.verdict !== "ALL_KILLED") refuse("ADVERSE_C7_VERDICT", String(c7Receipt.verdict));
		if (c7Receipt.nonEquivalentAttempted !== IWAD01_C7_MUTANT_IDS.length) {
			refuse("ADVERSE_C7_DENOMINATOR", String(c7Receipt.nonEquivalentAttempted));
		}
		if (c7Receipt.killed !== IWAD01_C7_MUTANT_IDS.length) {
			refuse("ADVERSE_C7_KILLED", String(c7Receipt.killed));
		}
		if (c7Receipt.positiveIntact !== true) refuse("ADVERSE_C7_RECEIPT_POSITIVE");
		const classes = Array.isArray(c7Receipt.classes) ? (c7Receipt.classes as Json[]) : [];
		if (!sameStringArray(classes.map((c) => String(c.class)), [...IWAD01_C7_MUTANT_IDS])) {
			refuse("ADVERSE_C7_CLASS_ROSTER", classes.map((c) => String(c.class)).join(","));
		}
		for (const c of classes) {
			if (c.killed !== true) refuse("ADVERSE_C7_CLASS_NOT_KILLED", String(c.class));
		}
	}
	return adverseFailuresControls(out, refuse, read, parse);
}

/** C6 comparator controls, C7 admission arms and C15 sensitivity. */
function adverseFailuresControls(
	out: Iwad01ReceiptReason[],
	refuse: (code: string, detail?: string) => void,
	read: (file: string) => string | null,
	parse: (text: string | null) => Json | null,
): Iwad01ReceiptReason[] {
	const c6Ctrl = parse(read("c6-comparator-controls.receipt.json"));
	if (c6Ctrl === null) refuse("ADVERSE_C6_CONTROLS_RECEIPT_ABSENT");
	else {
		if (c6Ctrl.schema !== "iwad01c6.comparator-controls.v1") {
			refuse("ADVERSE_C6_CONTROLS_SCHEMA", String(c6Ctrl.schema));
		}
		if (c6Ctrl.verdict !== "PASS") refuse("ADVERSE_C6_CONTROLS_VERDICT", String(c6Ctrl.verdict));
		if (c6Ctrl.baselineGreen !== true) refuse("ADVERSE_C6_CONTROLS_BASELINE_NOT_GREEN");
		const controls = Array.isArray(c6Ctrl.controls) ? (c6Ctrl.controls as Json[]) : [];
		if (
			!sameStringArray(
				controls.map((c) => String(c.id)),
				[...IWAD01_C6_CONTROL_IDS],
			)
		) {
			refuse("ADVERSE_C6_CONTROLS_ROSTER", controls.map((c) => String(c.id)).join(","));
		}
		for (const c of controls) {
			if (c.detected !== true) refuse("ADVERSE_C6_CONTROL_NOT_DETECTED", String(c.id));
			if (c.exit !== 1) refuse("ADVERSE_C6_CONTROL_EXIT", `${String(c.id)}:${String(c.exit)}`);
		}
	}

	const arms: ReadonlyArray<{
		readonly file: string;
		readonly verdict: string;
		readonly independent?: boolean;
		readonly mandatory?: boolean;
	}> = [
		{ file: "c7-control-intact.receipt.json", verdict: "GREEN" },
		{ file: "c7-control-omission-intact.receipt.json", verdict: "RED" },
		{ file: "c7-control-omission-ablated.receipt.json", verdict: "GREEN", independent: true },
		{ file: "c7-control-reorder-intact.receipt.json", verdict: "RED" },
		{ file: "c7-control-extra-intact.receipt.json", verdict: "RED" },
		{ file: "c7-control-missing-input-intact.receipt.json", verdict: "RED" },
		{ file: "c7-control-missing-input-ablated.receipt.json", verdict: "GREEN", mandatory: true },
	];
	for (const arm of arms) {
		const r = parse(read(arm.file));
		if (r === null) {
			refuse("ADVERSE_C7_ARM_RECEIPT_ABSENT", arm.file);
			continue;
		}
		if (r.schema !== "iwad01c7.correspondence.admission.receipt.v1") {
			refuse("ADVERSE_C7_ARM_SCHEMA", arm.file);
		}
		if (r.verdict !== arm.verdict) refuse("ADVERSE_C7_ARM_VERDICT", `${arm.file}:${String(r.verdict)}`);
		const ab = asObj(r.ablation) ?? {};
		const independent = ab.independentRoster === true;
		const mandatory = ab.mandatorySupplemental === true;
		if (independent !== (arm.independent === true)) {
			refuse("ADVERSE_C7_ARM_ABLATION_FLAG", `${arm.file}:independentRoster=${String(independent)}`);
		}
		if (mandatory !== (arm.mandatory === true)) {
			refuse("ADVERSE_C7_ARM_ABLATION_FLAG", `${arm.file}:mandatorySupplemental=${String(mandatory)}`);
		}
		if (arm.verdict === "RED") {
			const errors = Array.isArray(r.errors) ? (r.errors as unknown[]) : [];
			if (errors.length === 0) refuse("ADVERSE_C7_ARM_NO_REFUSAL_REASON", arm.file);
		}
	}

	const c15 = parse(read("c15-negatives.report.json"));
	if (c15 === null) refuse("ADVERSE_C15_REPORT_ABSENT");
	else {
		if (c15.caseCount !== IWAD01_C15_NEGATIVE_CASE_COUNT) {
			refuse("ADVERSE_C15_CASE_COUNT", String(c15.caseCount));
		}
		if (c15.allAsExpected !== true) refuse("ADVERSE_C15_NOT_ALL_AS_EXPECTED");
		const results = Array.isArray(c15.results) ? (c15.results as Json[]) : [];
		if (results.length !== IWAD01_C15_NEGATIVE_CASE_COUNT) {
			refuse("ADVERSE_C15_RESULT_POPULATION", String(results.length));
		}
		let greenCount = 0;
		for (const r of results) {
			const expected = String(r.expected);
			if (expected === "GREEN") greenCount += 1;
			if (r.ok !== true) refuse("ADVERSE_C15_CASE_NOT_OK", String(r.label));
			if (expected !== "GREEN" && expected !== "RED") {
				refuse("ADVERSE_C15_EXPECTATION_LABEL", `${String(r.label)}:${expected}`);
			}
			// The frozen probe records the ACTUAL outcome, not just a claim:
			// GREEN ⇒ exit 0 + verdict GREEN; RED ⇒ exit 1 + verdict RED AND a
			// non-zero failure population (an actual discriminator).
			const wantExit = expected === "GREEN" ? 0 : 1;
			if (typeof r.actualExit !== "number" || r.actualExit !== wantExit) {
				refuse("ADVERSE_C15_CASE_EXIT", `${String(r.label)}:${String(r.actualExit)}`);
			}
			if (String(r.actualVerdict) !== expected) {
				refuse("ADVERSE_C15_CASE_VERDICT", `${String(r.label)}:${String(r.actualVerdict)}`);
			}
			if (expected === "RED") {
				const failureCount = typeof r.failureCount === "number" ? r.failureCount : 0;
				const samples = Array.isArray(r.sampleFailures) ? (r.sampleFailures as unknown[]) : [];
				if (failureCount < 1 || samples.length === 0) {
					refuse("ADVERSE_C15_CASE_NO_DISCRIMINATOR", String(r.label));
				}
			}
		}
		if (greenCount !== 1) refuse("ADVERSE_C15_GREEN_POPULATION", String(greenCount));
	}

	const summary = parse(read("summary.json"));
	if (summary === null) refuse("ADVERSE_SUMMARY_ABSENT");
	else {
		if (summary.status !== "PASS") refuse("ADVERSE_SUMMARY_NOT_PASS", String(summary.status));
		if (Array.isArray(summary.failures) && (summary.failures as unknown[]).length !== 0) {
			refuse("ADVERSE_SUMMARY_FAILURES_RECORDED");
		}
	}
	return out;
}

// ============================================================================
// TYPED RECEIPT PARSER (fail-closed)
// ============================================================================

export function parseIwad01ComposedReceipt(
	text: string,
	options: Iwad01ReceiptValidationOptions,
): Iwad01ComposedParseResult {
	let root: Json | null = null;
	try {
		root = asObj(JSON.parse(text));
	} catch {
		return failedParse("RECEIPT_MALFORMED_JSON");
	}
	if (root === null) return failedParse("RECEIPT_NOT_OBJECT");
	const reasons: Iwad01ReceiptReason[] = [];
	const refuse = (code: string, detail?: string) => reasons.push({ code, detail });

	// ---- 1. family identity ---------------------------------------------------
	if (root.schema !== IWAD01_COMPOSED_RECEIPT_SCHEMA) refuse("RECEIPT_SCHEMA_MISMATCH");
	if (root.schemaVersion !== IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION) refuse("RECEIPT_SCHEMA_VERSION_MISMATCH");
	if (root.act !== IWAD01_COMPOSED_ACT_ID) refuse("RECEIPT_DEFINITION_ACT_MISMATCH");
	if (root.campaignDefinitionAct !== IWAD01_COMPOSED_ACT_ID) refuse("RECEIPT_CAMPAIGN_DEFINITION_ACT_MISMATCH");
	const owner = str(root.executionOwnerAct);
	const expectedOwner = options.expectedExecutionOwnerAct ?? IWAD01_EXECUTION_OWNER_ACT_ID;
	if (owner === null) refuse("RECEIPT_EXECUTION_OWNER_ACT_ABSENT");
	else if (owner !== expectedOwner) refuse("RECEIPT_EXECUTION_OWNER_ACT_MISMATCH", owner);
	if (root.bindingKind !== IWAD01_RECEIPT_BINDING_KIND) refuse("RECEIPT_BINDING_KIND_MISMATCH");
	const subject = asObj(root.subject);
	if (subject === null) refuse("RECEIPT_SUBJECT_ABSENT");
	else {
		if (subject.id !== IWAD01_COMPOSED_SUBJECT_ID) refuse("RECEIPT_SUBJECT_ID_MISMATCH");
		if (subject.scope !== IWAD01_COMPOSED_SCOPE) refuse("RECEIPT_SUBJECT_SCOPE_MISMATCH");
	}
	if (root.acceptedCurrentClaimed !== false) refuse("RECEIPT_MUST_NOT_CLAIM_ACCEPTED_CURRENT");
	if (root.productionRuntimeDelta !== "NONE") refuse("RECEIPT_PRODUCTION_RUNTIME_DELTA_NOT_NONE");
	if (root.evidenceLabel !== "SYNTHETIC_REAL") refuse("RECEIPT_EVIDENCE_LABEL_MISMATCH");
	// The declared roster and the deferred-phase declaration must be conserved
	// EXACTLY: a receipt can never narrow the registered qualification scope.
	if (
		!Array.isArray(root.declaredPhaseRoster) ||
		!sameStringArray(root.declaredPhaseRoster as unknown[], [...IWAD01_COMPOSED_PHASE_ROSTER])
	) {
		refuse("RECEIPT_DECLARED_PHASE_ROSTER_MISMATCH");
	}
	if (
		!Array.isArray(root.c18DeferredPhases) ||
		!sameStringArray(root.c18DeferredPhases as unknown[], [...IWAD01_C18_DEFERRED_PHASES])
	) {
		refuse("RECEIPT_DEFERRED_PHASE_DECLARATION_MISMATCH");
	}

	// ---- 2. invocation + confined invocation root ------------------------------
	const invocation = asObj(root.invocation);
	let invocationRoot: string | null = null;
	if (invocation === null) refuse("RECEIPT_INVOCATION_ABSENT");
	else {
		if (invocation.runner !== RUNNER_REL) refuse("RECEIPT_RUNNER_PATH_MISMATCH", String(invocation.runner));
		const argv = Array.isArray(invocation.argv) ? (invocation.argv as unknown[]).map((x) => String(x)) : [];
		const argvRef = argv[0] === "--ref" ? argv[1] : null;
		const argvOut = argv[2] === "--out-dir" ? argv[3] : null;
		if (argv.length !== 4 || argvRef === null || argvOut === null) refuse("RECEIPT_INVOCATION_ARGV_MALFORMED");
		if (argvOut !== null) {
			const confinedRoot = options.confinedEvidenceRoot ?? IWAD01_COMPOSED_EVIDENCE_ROOT;
			if (isConfinedRepoPath(confinedRoot, argvOut)) invocationRoot = argvOut;
			else refuse("RECEIPT_INVOCATION_ROOT_NOT_CONFINED", argvOut);
		}
		if (typeof invocation.executionCount !== "number") refuse("RECEIPT_INVOCATION_EXECUTION_COUNT_ABSENT");
	}

	// ---- 3. execution subject + independent Git provenance ---------------------
	const qs = asObj(root.qualifyingSubject);
	const head = qs === null ? null : str(qs.head);
	const tree = qs === null ? null : str(qs.tree);
	if (qs === null || head === null || tree === null) refuse("RECEIPT_EXECUTION_SUBJECT_ABSENT");
	else {
		if (!COMMIT_RE.test(head)) refuse("RECEIPT_EXECUTION_COMMIT_MALFORMED", head);
		if (!COMMIT_RE.test(tree)) refuse("RECEIPT_EXECUTION_TREE_MALFORMED", tree);
		if (qs.requestedRef !== head) refuse("RECEIPT_REQUESTED_REF_HEAD_MISMATCH");
		if (qs.headAfter !== head) refuse("RECEIPT_SUBJECT_HEAD_DRIFT");
		if (qs.treeAfter !== tree) refuse("RECEIPT_SUBJECT_TREE_DRIFT");
		if (qs.worktreeCleanBefore !== true) refuse("RECEIPT_WORKTREE_NOT_CLEAN_BEFORE");
		if (qs.worktreeCleanAfter !== true) refuse("RECEIPT_WORKTREE_NOT_CLEAN_AFTER");
		if (COMMIT_RE.test(head)) {
			const resolvedTree = options.provenance.resolveTree(head);
			if (resolvedTree === null) refuse("RECEIPT_EXECUTION_COMMIT_UNRESOLVED", head);
			else if (resolvedTree !== tree) refuse("RECEIPT_EXECUTION_TREE_MISMATCH", `${resolvedTree}:recorded=${tree}`);
			if (options.expectedExecutionSubject != null) {
				if (head !== options.expectedExecutionSubject.commit || tree !== options.expectedExecutionSubject.tree) {
					refuse("RECEIPT_EXECUTION_SUBJECT_MISMATCH");
				}
			}
			if (Array.isArray(invocation?.argv)) {
				const argv = (invocation?.argv as unknown[]).map((x) => String(x));
				if (argv[0] === "--ref" && argv[1] !== head) refuse("RECEIPT_CLI_REF_SUBJECT_MISMATCH");
			}
		}
	}
	return finishIwad01Receipt(root, reasons, head, tree, invocationRoot, owner, options);
}

function finishIwad01Receipt(
	root: Json,
	reasons: Iwad01ReceiptReason[],
	head: string | null,
	tree: string | null,
	invocationRoot: string | null,
	owner: string | null,
	options: Iwad01ReceiptValidationOptions,
): Iwad01ComposedParseResult {
	const refuse = (code: string, detail?: string) => reasons.push({ code, detail });
	const recordedTools: Record<string, string> = {};
	const recordedInputs: Record<string, string> = {};
	const recordedPinnedEnv: Record<string, string> = {};

	// ---- 4. effective toolchain identity --------------------------------------
	const tc = asObj(root.toolchain);
	if (tc === null) refuse("RECEIPT_TOOLCHAIN_ABSENT");
	else {
		const dafny = asObj(tc.dafny);
		const z3 = asObj(tc.z3);
		const node = asObj(tc.node);
		const bun = asObj(tc.bun);
		if (dafny?.version !== "4.11.0") refuse("RECEIPT_TOOL_VERSION_MISMATCH", `dafny:${String(dafny?.version)}`);
		if (bun?.version !== "1.4.4") refuse("RECEIPT_TOOL_VERSION_MISMATCH", `bun:${String(bun?.version)}`);
		if (tc.bunRuntimeVersion !== "1.4.4") refuse("RECEIPT_BUN_RUNTIME_MISMATCH", String(tc.bunRuntimeVersion));
		const dafnyReal = dafny === null ? null : str(dafny.realPath);
		if (dafnyReal === null || !dafnyReal.startsWith("/nix/store/")) {
			refuse("RECEIPT_SOLVER_NOT_PINNED_ENVIRONMENT", `dafny:${String(dafnyReal)}`);
		}
		for (const [name, tool] of [["z3", z3], ["node", node]] as const) {
			if (tool === null) continue;
			const realPath = str(tool.realPath);
			if (realPath !== null && !realPath.startsWith("/nix/store/")) {
				refuse("RECEIPT_TOOL_NOT_PINNED_ENVIRONMENT", `${name}:${realPath}`);
			}
		}
		if (tc.flakeLockSha256 !== IWAD01_PINNED_FLAKE_LOCK_SHA256) refuse("RECEIPT_FLAKE_LOCK_DIGEST_MISMATCH");
		if (head !== null && COMMIT_RE.test(head)) {
			const lockSha = options.provenance.readBlobSha256(head, "tools/formal-verification/flake.lock");
			const lockText = options.provenance.readBlobText(head, "tools/formal-verification/flake.lock");
			const rev = lockText === null ? null : parseIwad01FlakeLockNixpkgsRev(lockText);
			if (lockSha !== IWAD01_PINNED_FLAKE_LOCK_SHA256) refuse("RECEIPT_FLAKE_LOCK_SUBJECT_MISMATCH", String(lockSha));
			if (rev !== IWAD01_PINNED_NIXPKGS_REV) refuse("RECEIPT_NIXPKGS_REV_MISMATCH", String(rev));
			if (tc.flakeLockSha256 !== lockSha) refuse("RECEIPT_FLAKE_LOCK_RECORDED_VS_SUBJECT");
			recordedPinnedEnv.nixpkgsRev = rev ?? "";
			recordedPinnedEnv.flakeLockSha256 = lockSha ?? "";
			recordedPinnedEnv.nixpkgs_rev = rev ?? "";
			if (typeof lockSha === "string" && SHA256_RE.test(lockSha)) recordedPinnedEnv.flake_lock_sha256 = lockSha;
		} else {
			refuse("RECEIPT_FLAKE_LOCK_UNVERIFIABLE");
		}
		for (const [name, tool] of [
			["dafny", dafny],
			["z3", z3],
			["node", node],
			["bun", bun],
		] as const) {
			const v = tool === null ? null : str(tool.version);
			if (v !== null) recordedTools[name] = v;
		}
		const z3Version = z3 === null ? null : str(z3.version);
		if (z3Version !== null) {
			const v = /(\d+\.\d+\.\d+)/.exec(z3Version);
			if (v !== null) recordedTools.solver_version = v[1]!;
			recordedTools.solver_kind = "z3";
			const z3Real = str(z3.realPath);
			if (z3Real !== null) recordedTools.z3_path = z3Real;
		}
	}
	return finishIwad01ReceiptSource(root, reasons, head, tree, invocationRoot, owner, recordedInputs, recordedTools, recordedPinnedEnv, options);
}

function finishIwad01ReceiptSource(
	root: Json,
	reasons: Iwad01ReceiptReason[],
	head: string | null,
	tree: string | null,
	invocationRoot: string | null,
	owner: string | null,
	recordedInputs: Record<string, string>,
	recordedTools: Record<string, string>,
	recordedPinnedEnv: Record<string, string>,
	options: Iwad01ReceiptValidationOptions,
): Iwad01ComposedParseResult {
	const refuse = (code: string, detail?: string) => reasons.push({ code, detail });

	// ---- 5. source-input closure ---------------------------------------------
	const si = asObj(root.sourceInputs);
	if (si === null) refuse("RECEIPT_SOURCE_INPUTS_ABSENT");
	else {
		const roster = Array.isArray(si.closureRoster) ? (si.closureRoster as unknown[]) : [];
		if (!sameStringArray(roster, IWAD01_ROSTER_PATHS)) refuse("RECEIPT_ROSTER_MISMATCH");
		const before = Array.isArray(si.before) ? (si.before as Json[]) : null;
		const after = Array.isArray(si.after) ? (si.after as Json[]) : null;
		if (before === null || after === null) refuse("RECEIPT_SOURCE_INPUT_MEASUREMENT_ABSENT");
		else {
			if (before.length !== IWAD01_COMPOSED_SOURCE_INPUTS.length) refuse("RECEIPT_SOURCE_INPUT_POPULATION");
			const roleByPath = new Map(IWAD01_COMPOSED_SOURCE_INPUTS.map((s) => [s.path, s.role] as const));
			const seen = new Set<string>();
			for (const entry of before) {
				const p = str(entry.path);
				const sha = entry.sha256;
				if (p === null || !isSha(sha) || !roleByPath.has(p)) {
					refuse("RECEIPT_SOURCE_INPUT_MALFORMED", String(p));
					continue;
				}
				if (seen.has(p)) refuse("RECEIPT_SOURCE_INPUT_DUPLICATE", p);
				seen.add(p);
				if (entry.role !== roleByPath.get(p)) refuse("RECEIPT_SOURCE_INPUT_ROLE_MISMATCH", p);
				recordedInputs[p] = sha;
			}
			for (const p of IWAD01_ROSTER_PATHS) {
				if (!seen.has(p)) refuse("RECEIPT_SOURCE_INPUT_MISSING", p);
			}
			const afterMap = new Map<string, unknown>();
			for (const entry of after) {
				const p = str(entry.path);
				if (p !== null) afterMap.set(p, entry.sha256);
			}
			for (const entry of before) {
				const p = str(entry.path);
				if (p === null) continue;
				if (!afterMap.has(p)) refuse("RECEIPT_SOURCE_INPUT_VANISHED", p);
				else if (afterMap.get(p) !== entry.sha256) refuse("RECEIPT_SOURCE_INPUT_DRIFT", p);
			}
			const drift = Array.isArray(si.drift) ? (si.drift as unknown[]) : [];
			if (drift.length !== 0) refuse("RECEIPT_SOURCE_INPUT_DRIFT_RECORDED");
			const failures = Array.isArray(si.failures) ? (si.failures as unknown[]) : [];
			if (failures.length !== 0) refuse("RECEIPT_SOURCE_INPUT_FAILURES_RECORDED");
			const recomputed = closureFingerprintOf(before);
			if (recomputed === null) refuse("RECEIPT_SOURCE_INPUT_FINGERPRINT_MALFORMED");
			else {
				if (si.closureFingerprintBefore !== recomputed) refuse("RECEIPT_SOURCE_FINGERPRINT_BEFORE_MISMATCH");
				if (si.closureFingerprintAfter !== recomputed) refuse("RECEIPT_SOURCE_FINGERPRINT_AFTER_MISMATCH");
			}
			if (head !== null && COMMIT_RE.test(head)) {
				for (const entry of before) {
					const p = str(entry.path);
					const sha = entry.sha256;
					if (p === null || !isSha(sha)) continue;
					const blobSha = options.provenance.readBlobSha256(head, p);
					if (blobSha === null) refuse("RECEIPT_ROSTER_PATH_NOT_TRACKED_AT_SUBJECT", p);
					else if (blobSha !== sha) refuse("RECEIPT_ROSTER_DIGEST_VS_SUBJECT_MISMATCH", p);
				}
			} else {
				refuse("RECEIPT_ROSTER_SUBJECT_BINDING_UNVERIFIABLE");
			}
		}
	}
	return finishIwad01ReceiptPhases(
		root,
		reasons,
		head,
		tree,
		invocationRoot,
		owner,
		recordedInputs,
		recordedTools,
		recordedPinnedEnv,
		options,
	);
}

function finishIwad01ReceiptPhases(
	root: Json,
	reasons: Iwad01ReceiptReason[],
	head: string | null,
	tree: string | null,
	invocationRoot: string | null,
	owner: string | null,
	recordedInputs: Record<string, string>,
	recordedTools: Record<string, string>,
	recordedPinnedEnv: Record<string, string>,
	options: Iwad01ReceiptValidationOptions,
): Iwad01ComposedParseResult {
	const refuse = (code: string, detail?: string) => reasons.push({ code, detail });
	const rosterKnown = IWAD01_COMPOSED_PHASE_ROSTER as readonly string[];
	const phasesRaw = Array.isArray(root.phases) ? (root.phases as Json[]) : null;
	let artifactCount = 0;
	if (phasesRaw === null) refuse("RECEIPT_PHASES_ABSENT");
	else if (invocationRoot === null) refuse("RECEIPT_INVOCATION_ROOT_UNRESOLVED");
	else {
		const byPhase = new Map<Iwad01ComposedPhaseId, Map<string, string>>();
		const phaseResults: Iwad01PhaseResult[] = [];
		const seenIds = new Set<string>();
		for (const phase of phasesRaw) {
			const idRaw = str(phase.phaseId);
			if (idRaw === IWAD01_FINAL_PHASE_ID) {
				refuse("USER_SUPPLIED_FINAL_VERDICT_REFUSED", idRaw);
				continue;
			}
			if (idRaw === null || !rosterKnown.includes(idRaw)) {
				refuse("PHASE_UNKNOWN_OR_MISSING", String(phase.phaseId));
				continue;
			}
			const id = idRaw as Iwad01ComposedPhaseId;
			if (seenIds.has(id)) {
				refuse("PHASE_DUPLICATE", id);
				continue;
			}
			seenIds.add(id);
			if (phase.required !== true) refuse("PHASE_NOT_REQUIRED", id);
			const commands = Array.isArray(phase.commands) ? (phase.commands as Json[]) : [];
			const artifacts = Array.isArray(phase.artifacts) ? (phase.artifacts as Json[]) : [];
			const deferredPhase = phase.status === "NOT_EXECUTED";
			if (deferredPhase) {
				// A phase that claims NOT_EXECUTED must carry ZERO commands/artifacts and
				// ZERO execution count: it can never smuggle partial evidence.
				if (commands.length !== 0 || artifacts.length !== 0 || phase.executionCount !== 0) {
					refuse("PHASE_NOT_EXECUTED_WITH_EVIDENCE", id);
				}
			} else {
				const invocationCwd = (asObj(root.invocation) ?? {})["cwd"];
				const repoRoot = typeof invocationCwd === "string" ? invocationCwd : null;
				const toolchainObj = asObj(root.toolchain);
				const toolPaths: Record<string, string[]> = {};
				for (const name of ["dafny", "bun", "node"] as const) {
					const tool = toolchainObj === null ? null : asObj(toolchainObj[name]);
					const paths: string[] = [];
					if (tool !== null) {
						const p = str(tool.path);
						const rp = str(tool.realPath);
						if (p !== null) paths.push(p);
						if (rp !== null) paths.push(rp);
					}
					toolPaths[name] = paths;
				}
				const commandContext: Iwad01CommandContext | null =
					repoRoot === null
						? null
						: {
								repoRoot,
								invocationRootRel: invocationRoot,
								toolPaths,
								artifactSha256: (phaseId, fileName) => {
									const artifactPath = `${invocationRoot}/phases/${phaseId}/${fileName}`;
									return options.evidence.sha256(artifactPath);
								},
							};
				for (const f of commandPopulationFailures(id, commands, commandContext)) {
					refuse(f.code, f.detail);
				}
				for (const [index, c] of commands.entries()) {
					if (c.timedOut === true) refuse("PHASE_COMMAND_TIMED_OUT", id);
					if (c.spawnFailed === true) refuse("PHASE_COMMAND_SPAWN_FAILED", id);
					// PER-COMMAND expected exit: ADVERSE intentionally contains RED
					// control arms whose expected child exit IS 1.
					const expectedExit = iwad01ExpectedCommandExit(id, index);
					if (c.exit !== expectedExit) {
						refuse("PHASE_COMMAND_EXIT", `${id}:${String(c.exit)}:expected=${expectedExit}`);
					}
				}
				const pop = artifactPopulationFailures(id, invocationRoot, artifacts, options.evidence);
				for (const f of pop.failures) refuse(f.code, f.detail);
				byPhase.set(id, new Map(pop.byFile));
				if (phase.executionCount !== IWAD01_EXPECTED_EXECUTION_COUNTS[id]) {
					refuse("PHASE_EXECUTION_COUNT", `${id}:${String(phase.executionCount)}`);
				}
			}
			artifactCount += artifacts.length;
			const phaseStatus =
				phase.status === "PASS" ? "PASS" : phase.status === "FAIL" ? "FAIL" : "NOT_EXECUTED";
			if (id === "MODEL_VERIFY_AUDIT" && phaseStatus !== "PASS") {
				refuse("PHASE_FIRST_PHASE_NOT_PASS", String(phase.status));
			}
			phaseResults.push({
				phaseId: id,
				required: phase.required === true,
				status: phaseStatus,
				commands: commands.map((c) => ({
					argv: Array.isArray(c.argv) ? (c.argv as unknown[]).map((x) => String(x)) : [],
					cwd: typeof c.cwd === "string" ? c.cwd : null,
					exit: typeof c.exit === "number" ? c.exit : null,
					signal: typeof c.signal === "string" ? c.signal : null,
					timedOut: c.timedOut === true,
					spawnFailed: c.spawnFailed === true,
					startedAt: typeof c.startedAt === "string" ? c.startedAt : "",
					finishedAt: typeof c.finishedAt === "string" ? c.finishedAt : "",
					durationMs: typeof c.durationMs === "number" ? c.durationMs : 0,
					stdoutSha256: typeof c.stdoutSha256 === "string" ? c.stdoutSha256 : "",
					stderrSha256: typeof c.stderrSha256 === "string" ? c.stderrSha256 : "",
				})),
				executionCount: typeof phase.executionCount === "number" ? phase.executionCount : 0,
				expected: {},
				actual: {},
				artifacts: [],
				failureReasons: Array.isArray(phase.failureReasons)
					? (phase.failureReasons as unknown[]).map((x) => String(x))
					: [],
			});
		}
		for (const id of IWAD01_COMPOSED_PHASE_ROSTER) {
			if (!seenIds.has(id)) refuse("PHASE_MISSING", id);
		}
		const agg = aggregateIwad01ComposedQualification(phaseResults);
		if (agg.status !== "PASS") refuse("COMPOSED_AGGREGATION_NOT_PASS", agg.reasons[0]);
		for (const f of semanticArtifactFailures(byPhase, options.evidence)) refuse(f.code, f.detail);
		for (const f of oracleGenerationFailures({
			byPhase,
			evidence: options.evidence,
			provenance: options.provenance,
			executionCommit: head,
		})) {
			refuse(f.code, f.detail);
		}
		for (const f of correspondenceWitnessFailures({
			byPhase,
			evidence: options.evidence,
		})) {
			refuse(f.code, f.detail);
		}
		for (const f of adverseFailures(byPhase, options.evidence)) refuse(f.code, f.detail);
		for (const f of qCoverageFailures({
			byPhase,
			evidence: options.evidence,
			provenance: options.provenance,
			executionCommit: head,
			phasesRaw,
		})) {
			refuse(f.code, f.detail);
		}
	}

	// ---- 7. derived FINAL verdict + top-level verdict -------------------------
	const final = asObj(root.finalComposedQualification);
	if (final === null) refuse("RECEIPT_FINAL_VERDICT_ABSENT");
	else {
		if (final.phaseId !== IWAD01_FINAL_PHASE_ID) refuse("RECEIPT_FINAL_PHASE_ID_MISMATCH");
		if (final.suppliedByUser !== false) refuse("FINAL_VERDICT_CALLER_SUPPLIED");
		if (final.status !== "PASS") refuse("FINAL_VERDICT_NOT_PASS", String(final.status));
		if (Array.isArray(final.reasons) && final.reasons.length !== 0) refuse("FINAL_VERDICT_REASONS_PRESENT");
		const derivedFrom = Array.isArray(final.derivedFrom) ? final.derivedFrom : [];
		if (!sameStringArray(derivedFrom, [...IWAD01_COMPOSED_PHASE_ROSTER])) refuse("FINAL_DERIVATION_ROSTER_MISMATCH");
	}
	if (root.verdict !== "COMPOSED_PASS") refuse("RECEIPT_VERDICT_NOT_COMPOSED_PASS", String(root.verdict));
	if (Array.isArray(root.preflightFailures) && root.preflightFailures.length !== 0) {
		refuse("RECEIPT_PREFLIGHT_FAILURES_RECORDED");
	}

	return {
		parseError: null,
		acceptanceValid: reasons.length === 0,
		acceptanceReasons: reasons,
		executionCommit: head,
		executionTree: tree,
		invocationRoot,
		artifactCount,
		executionOwnerAct: owner,
		recordedInputs,
		recordedTools,
		recordedPinnedEnv,
		recordedSchemaVersion: IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION,
		recordedToolPath: recordedTools.z3_path ?? recordedTools.dafny ?? null,
		scopeExclusions: [],
	};
}
