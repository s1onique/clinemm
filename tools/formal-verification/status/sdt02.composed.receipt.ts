/**
 * ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01
 *
 * Narrow, INDEPENDENT typed parser/validator for the SDT-02 composed campaign
 * receipt (schema `SDT02_COMPOSED_PROOF_RECEIPT`, v1.0.0).
 *
 * It derives validity from the receipt's own recorded structure, the immutable
 * Git execution subject and the ACTUAL artifact bytes: it re-parses the
 * evidence (dafny verify/audit logs, emitted oracle rows, the structured vitest
 * report, the adverse control logs) instead of trusting any recorded verdict.
 * A semantically invalid artifact is refused even when an attacker re-binds a
 * self-consistent receipt and digest.
 *
 * SOURCE QUALIFICATION ONLY: it never writes the accepted index, never enrolls
 * a route and never asserts CURRENT.
 */
import { createHash } from "node:crypto";
import {
	FRESH_FINAL_ORACLE_FILE,
	SDT02_ADVERSE_EXPECTATIONS,
	SDT02_COMPOSED_ACT_ID,
	SDT02_COMPOSED_BINDING_KIND,
	SDT02_COMPOSED_EVIDENCE_ROOT,
	SDT02_COMPOSED_PHASE_ROSTER,
	SDT02_COMPOSED_RECEIPT_FILENAME,
	SDT02_COMPOSED_RECEIPT_SCHEMA,
	SDT02_COMPOSED_RECEIPT_SCHEMA_VERSION,
	SDT02_COMPOSED_SCOPE,
	SDT02_COMPOSED_SOURCE_INPUTS,
	SDT02_COMPOSED_SUBJECT_ID,
	SDT02_EXECUTION_OWNER_ACT_ID,
	SDT02_FINAL_PHASE_ID,
	SDT02_MODEL_EXPECTATIONS,
	SDT02_ORACLE_EXPECTATIONS,
	SDT02_PHASE_EXPECTED_EXIT,
	SDT02_WITNESS_FILES,
	SDT02_WITNESS_FILE_TITLES,
	SDT02_WITNESS_TOTAL,
	aggregateComposedQualification,
	extractOracleRows,
	normalizedRowsSha256,
	parseDafnyAuditFindings,
	parseDafnyVerifySummary,
	type Sdt02ComposedPhaseId,
	type Sdt02PhaseResult,
} from "../verification/sdt02.composed.campaign.ts";
import { resolveSdt02HistoricalRosterSpecsByExactPaths } from "../verification/sdt02.composed.roster.ts";

export const SDT02_RECEIPT_BINDING_KIND = SDT02_COMPOSED_BINDING_KIND;

export interface Sdt02ReceiptReason {
	readonly code: string;
	readonly detail?: string;
}

/** Confined evidence view: repository-relative path → actual bytes. */
export interface Sdt02ComposedEvidenceView {
	readText(relPath: string): string | null;
	sha256(relPath: string): string | null;
}

/** Independent Git-object provenance for the execution subject. */
export interface Sdt02ComposedProvenance {
	resolveTree(commit: string): string | null;
	readBlobSha256(commit: string, path: string): string | null;
	readBlobText(commit: string, path: string): string | null;
}

const SHA256_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;
/** Pinned toolchain lock digest (tools/formal-verification/flake.lock). */
export const SDT02_PINNED_FLAKE_LOCK_SHA256 =
	"28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8";
/** Pinned nixpkgs revision recorded in the locked flake.lock. */
export const SDT02_PINNED_NIXPKGS_REV = "8c91a71d13451abc40eb9dae8910f972f979852f";

type Json = Record<string, unknown>;
const asObj = (v: unknown): Json | null =>
	v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const isSha = (v: unknown): v is string => typeof v === "string" && SHA256_RE.test(v);

/**
 * SOURCE-OWNED declared evidence artifact population per phase. Declared BEFORE
 * execution by the phase contracts — never inferred from a receipt.
 */
export const SDT02_PHASE_ARTIFACT_FILES: Readonly<Record<Sdt02ComposedPhaseId, readonly string[]>> = {
	MODEL_VERIFY_AUDIT: [
		"summary.json",
		...SDT02_MODEL_EXPECTATIONS.flatMap((spec) => [`${spec.tag}.verify.log`, `${spec.tag}.audit.log`]),
	],
	ORACLE_GENERATION: [
		"summary.json",
		...SDT02_ORACLE_EXPECTATIONS.flatMap((spec) => [`${spec.tag}.log`, `${spec.tag}.rows.txt`]),
		FRESH_FINAL_ORACLE_FILE,
	],
	CORRESPONDENCE_WITNESS: ["witness-report.json", "witness.log", "summary.json"],
	ADVERSE: ["summary.json", ...SDT02_ADVERSE_EXPECTATIONS.map((spec) => `${spec.id}.log`)],
};

/** Exact required child-command population per phase. */
export const SDT02_EXPECTED_EXECUTION_COUNTS: Readonly<Record<Sdt02ComposedPhaseId, number>> = {
	MODEL_VERIFY_AUDIT: 20,
	ORACLE_GENERATION: 5,
	CORRESPONDENCE_WITNESS: 1,
	ADVERSE: 12,
};

export const SDT02_ROSTER_PATHS: readonly string[] = SDT02_COMPOSED_SOURCE_INPUTS.map((spec) => spec.path);

export interface Sdt02ComposedParseResult {
	readonly parseError: string | null;
	readonly acceptanceValid: boolean;
	readonly acceptanceReasons: readonly Sdt02ReceiptReason[];
	readonly executionCommit: string | null;
	readonly executionTree: string | null;
	readonly invocationRoot: string | null;
	readonly artifactCount: number;
	readonly executionOwnerAct: string | null;
	readonly recordedInputs: Readonly<Record<string, string>>;
	readonly recordedTools: Readonly<Record<string, string>>;
	readonly recordedPinnedEnv: Readonly<Record<string, string>>;
}

function failedParse(code: string, detail?: string): Sdt02ComposedParseResult {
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
	};
}

export function isConfinedRepoPath(root: string, child: string): boolean {
	const r = root.replace(/\/+$/, "");
	if (child === r) return false;
	return child.startsWith(`${r}/`) && !child.split("/").includes("..");
}

export interface Sdt02ReceiptValidationOptions {
	readonly evidence: Sdt02ComposedEvidenceView;
	readonly provenance: Sdt02ComposedProvenance;
	readonly expectedExecutionOwnerAct?: string;
	readonly expectedExecutionSubject?: { readonly commit: string; readonly tree: string } | null;
	/** ACT-owned evidence root the recorded invocation root is confined to. */
	readonly confinedEvidenceRoot?: string;
	/**
	 * ACT-CLINEMM-CQ-06-C4-C3-C3 — the EXACT historical source-input roster an
	 * already-accepted baseline was originally qualified over. Present ONLY on an
	 * authorized historical committed READ of an already accepted baseline: the
	 * prior receipt then stays a valid historical qualification under its own
	 * exact prior closure instead of degrading into an incomplete-roster refusal
	 * when the current roster grows. It is NEVER receipt-supplied, NEVER derived
	 * from argv/env or a merely matching evidence root, and NEVER used for a
	 * fresh candidate preparation or a fresh post-acceptance validation — those
	 * always use the full CURRENT roster.
	 */
	readonly historicalRequiredInputPaths?: readonly string[];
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

/** Resolve the locked nixpkgs rev from the execution subject's flake.lock text. */
export function parseFlakeLockNixpkgsRev(text: string): string | null {
	try {
		const json = JSON.parse(text) as { nodes?: Record<string, { locked?: { repo?: string; rev?: string } }> };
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

const RUNNER_REL = "tools/formal-verification/verification/sdt02.composed.campaign.ts";

/** Expected fixed argv shape per phase (the observed argv must satisfy it). */
export function commandPopulationFailures(
	phaseId: Sdt02ComposedPhaseId,
	commands: readonly Json[],
): Sdt02ReceiptReason[] {
	const out: Sdt02ReceiptReason[] = [];
	const expected = SDT02_EXPECTED_EXECUTION_COUNTS[phaseId];
	if (commands.length !== expected) {
		out.push({ code: "PHASE_COMMAND_POPULATION", detail: `${phaseId}:${commands.length}:expected=${expected}` });
	}
	const argvs = commands.map((c) => (Array.isArray(c.argv) ? (c.argv as unknown[]).map((x) => String(x)) : []));
	if (phaseId === "MODEL_VERIFY_AUDIT") {
		// ten models, each verify THEN audit, in the fixed roster order.
		const want: string[] = [];
		for (const spec of SDT02_MODEL_EXPECTATIONS) {
			want.push(`verify:${spec.modelRel}`);
			want.push(`audit:${spec.modelRel}`);
		}
		const got = argvs.map((a) => `${a[1]}:${a[2]}`);
		if (!sameStringArray(got, want)) out.push({ code: "PHASE_COMMAND_ROSTER", detail: "MODEL_VERIFY_AUDIT" });
	} else if (phaseId === "ORACLE_GENERATION") {
		const got = argvs.map((a) => `${a[1]}:${a[2]}:${a[3]}`);
		const want = SDT02_ORACLE_EXPECTATIONS.map(
			(spec) => `run:--target:py:${spec.mainRel.slice(spec.mainRel.lastIndexOf("/") + 1)}`,
		);
		if (!sameStringArray(got, want)) out.push({ code: "PHASE_COMMAND_ROSTER", detail: "ORACLE_GENERATION" });
	} else if (phaseId === "CORRESPONDENCE_WITNESS") {
		const a = argvs[0] ?? [];
		const flat = a.join(" ");
		if (!flat.includes("vitest") || a[2] !== "run" || a[4] !== "vitest.config.ts") {
			out.push({ code: "PHASE_COMMAND_SHAPE", detail: "CORRESPONDENCE_WITNESS" });
		}
		for (const rel of SDT02_WITNESS_FILES) {
			if (!a.includes(rel)) out.push({ code: "PHASE_COMMAND_WITNESS_FILE_ABSENT", detail: rel });
		}
	} else {
		// Each adverse argv must resolve to the family's declared script, in the
		// fixed roster order (a suffix match keeps this repo-root agnostic).
		const ok =
			argvs.length === SDT02_ADVERSE_EXPECTATIONS.length &&
			SDT02_ADVERSE_EXPECTATIONS.every((spec, i) => (argvs[i]?.[1] ?? "").endsWith(spec.scriptRel));
		if (!ok) out.push({ code: "PHASE_COMMAND_ROSTER", detail: "ADVERSE" });
	}
	return out;
}

/** Confine + digest every declared artifact of one phase against actual bytes. */
export function artifactPopulationFailures(
	phaseId: Sdt02ComposedPhaseId,
	invocationRoot: string,
	artifacts: readonly Json[],
	evidence: Sdt02ComposedEvidenceView,
): { readonly failures: readonly Sdt02ReceiptReason[]; readonly byFile: ReadonlyMap<string, string> } {
	const failures: Sdt02ReceiptReason[] = [];
	const prefix = `${invocationRoot}/phases/${phaseId}/`;
	const expectedFiles = [...SDT02_PHASE_ARTIFACT_FILES[phaseId]];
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

/**
 * INDEPENDENT semantic re-parse of every declared artifact's ACTUAL bytes. A
 * consistent attacker-rebound digest cannot survive here: the content itself
 * must satisfy the family's verified expectations.
 */
export function semanticArtifactFailures(
	byPhase: ReadonlyMap<Sdt02ComposedPhaseId, ReadonlyMap<string, string>>,
	evidence: Sdt02ComposedEvidenceView,
): Sdt02ReceiptReason[] {
	const out: Sdt02ReceiptReason[] = [];
	const read = (phase: Sdt02ComposedPhaseId, file: string): string | null => {
		const path = byPhase.get(phase)?.get(file);
		if (path === undefined) return null;
		return evidence.readText(path);
	};

	// MODEL_VERIFY_AUDIT: ten verify summaries + ten audit findings counts.
	for (const spec of SDT02_MODEL_EXPECTATIONS) {
		const verifyText = read("MODEL_VERIFY_AUDIT", `${spec.tag}.verify.log`);
		const summary = verifyText === null ? null : parseDafnyVerifySummary(verifyText);
		if (summary === null) out.push({ code: "VERIFY_SUMMARY_ABSENT", detail: spec.tag });
		else {
			if (summary.errors !== 0) out.push({ code: "VERIFY_ERRORS", detail: `${spec.tag}:${summary.errors}` });
			if (summary.timeouts !== 0) out.push({ code: "VERIFY_TIMEOUTS", detail: `${spec.tag}:${summary.timeouts}` });
			if (summary.verified !== spec.verified) {
				out.push({ code: "VERIFY_COUNT_MISMATCH", detail: `${spec.tag}:${summary.verified}:expected=${spec.verified}` });
			}
		}
		const auditText = read("MODEL_VERIFY_AUDIT", `${spec.tag}.audit.log`);
		const findings = auditText === null ? null : parseDafnyAuditFindings(auditText);
		if (findings === null) out.push({ code: "AUDIT_SUMMARY_ABSENT", detail: spec.tag });
		else if (findings !== 0) out.push({ code: "AUDIT_FINDINGS", detail: `${spec.tag}:${findings}` });
		if (auditText !== null && /^Warning:/m.test(auditText)) out.push({ code: "AUDIT_WARNING", detail: spec.tag });
	}

	// ORACLE_GENERATION: five freshly regenerated exact row populations.
	const populations: string[] = [];
	for (const spec of SDT02_ORACLE_EXPECTATIONS) {
		const rowsText = read("ORACLE_GENERATION", `${spec.tag}.rows.txt`);
		if (rowsText === null) {
			out.push({ code: "ORACLE_ROWS_ARTIFACT_ABSENT", detail: spec.tag });
			continue;
		}
		const rows = extractOracleRows(rowsText, spec.rowPrefix);
		if (rows.length !== spec.rowCount) {
			out.push({ code: "ORACLE_ROW_COUNT", detail: `${spec.tag}:${rows.length}:expected=${spec.rowCount}` });
		}
		const norm = normalizedRowsSha256(rows);
		if (norm !== spec.anchorNormalizedSha256) {
			out.push({ code: "ORACLE_NORMALIZED_DIGEST", detail: `${spec.tag}:${norm}` });
		}
		populations.push(norm);
	}
	if (new Set(populations).size !== populations.length) {
		out.push({ code: "ORACLE_POPULATION_NOT_DISTINCT" });
	}
	const freshFinal = read("ORACLE_GENERATION", FRESH_FINAL_ORACLE_FILE);
	if (freshFinal === null) out.push({ code: "ORACLE_FRESH_FINAL_ABSENT" });
	else {
		const rows = extractOracleRows(freshFinal, "SDT02");
		const finalSpec = SDT02_ORACLE_EXPECTATIONS[SDT02_ORACLE_EXPECTATIONS.length - 1]!;
		if (rows.length !== finalSpec.rowCount) {
			out.push({ code: "ORACLE_FRESH_FINAL_COUNT", detail: `${rows.length}:expected=${finalSpec.rowCount}` });
		}
		if (normalizedRowsSha256(rows) !== finalSpec.anchorNormalizedSha256) {
			out.push({ code: "ORACLE_FRESH_FINAL_DIGEST" });
		}
	}

	// CORRESPONDENCE_WITNESS: the structured vitest report — six files, 93 titles.
	const witnessText = read("CORRESPONDENCE_WITNESS", "witness-report.json");
	if (witnessText === null) out.push({ code: "WITNESS_REPORT_ABSENT" });
	else {
		let report: Json | null = null;
		try {
			report = asObj(JSON.parse(witnessText));
		} catch {
			report = null;
		}
		if (report === null) out.push({ code: "WITNESS_REPORT_MALFORMED" });
		else {
			if (report.success !== true) out.push({ code: "WITNESS_SUCCESS_NOT_TRUE" });
			if (report.numFailedTests !== 0) out.push({ code: "WITNESS_FAILED_TESTS", detail: String(report.numFailedTests) });
			if (report.numPendingTests !== 0) out.push({ code: "WITNESS_PENDING_TESTS", detail: String(report.numPendingTests) });
			if (report.numTodoTests !== 0) out.push({ code: "WITNESS_TODO_TESTS", detail: String(report.numTodoTests) });
			if (report.numTotalTests !== SDT02_WITNESS_TOTAL) {
				out.push({ code: "WITNESS_TOTAL_TESTS", detail: String(report.numTotalTests) });
			}
			if (report.numPassedTests !== SDT02_WITNESS_TOTAL) {
				out.push({ code: "WITNESS_PASSED_TESTS", detail: String(report.numPassedTests) });
			}
			const results = Array.isArray(report.testResults) ? (report.testResults as Json[]) : null;
			if (results === null) out.push({ code: "WITNESS_TEST_RESULTS_ABSENT" });
			else {
				const matched = new Set<string>();
				for (const entry of results) {
					const name = typeof entry.name === "string" ? entry.name : "";
					const rel = SDT02_WITNESS_FILES.find((candidate) => name.endsWith(`/${candidate}`));
					if (rel === undefined) {
						out.push({ code: "WITNESS_FOREIGN_REPORT_FILE", detail: name });
						continue;
					}
					if (matched.has(rel)) {
						out.push({ code: "WITNESS_DUPLICATE_REPORT_FILE", detail: rel });
						continue;
					}
					matched.add(rel);
					const expectedTitles = SDT02_WITNESS_FILE_TITLES[rel] ?? [];
					const assertions = Array.isArray(entry.assertionResults) ? (entry.assertionResults as Json[]) : [];
					const observedTitles = assertions.map((a) => (typeof a.title === "string" ? a.title : ""));
					for (const assertion of assertions) {
						if (assertion.status !== "passed") {
							out.push({ code: "WITNESS_TEST_NOT_PASSED", detail: `${rel}:${String(assertion.title)}` });
						}
					}
					for (const title of expectedTitles) {
						if (!observedTitles.includes(title)) {
							out.push({ code: "WITNESS_NAMED_TEST_MISSING", detail: `${rel}:${title}` });
						}
					}
					for (const title of observedTitles) {
						if (!expectedTitles.includes(title)) {
							out.push({ code: "WITNESS_NAMED_TEST_UNEXPECTED", detail: `${rel}:${title}` });
						}
					}
					if (assertions.length !== expectedTitles.length) {
						out.push({
							code: "WITNESS_ASSERTION_COUNT",
							detail: `${rel}:${assertions.length}:expected=${expectedTitles.length}`,
						});
					}
				}
				for (const rel of SDT02_WITNESS_FILES) {
					if (!matched.has(rel)) out.push({ code: "WITNESS_EXPECTED_FILE_ABSENT", detail: rel });
				}
			}
		}
	}

	// ADVERSE: twelve precise semantic markers on their declared stream.
	for (const spec of SDT02_ADVERSE_EXPECTATIONS) {
		const log = read("ADVERSE", `${spec.id}.log`);
		if (log === null) {
			out.push({ code: "ADVERSE_LOG_ABSENT", detail: spec.id });
			continue;
		}
		const marker = "\nSTDERR:\n";
		const idx = log.indexOf(marker);
		const stdoutPart = idx >= 0 ? log.slice("STDOUT:\n".length, idx) : log;
		const stderrPart = idx >= 0 ? log.slice(idx + marker.length) : "";
		const hay = spec.markerStream === "stdout" ? stdoutPart : stderrPart;
		if (!hay.includes(spec.marker)) out.push({ code: "ADVERSE_MARKER_ABSENT", detail: spec.id });
		if (`${stdoutPart}${stderrPart}`.includes("NEGATIVE_CONTROL_NOT_DISCRIMINATING")) {
			out.push({ code: "ADVERSE_NOT_DISCRIMINATING", detail: spec.id });
		}
	}
	return out;
}

export function parseSdt02ComposedReceipt(
	text: string,
	options: Sdt02ReceiptValidationOptions,
): Sdt02ComposedParseResult {
	let root: Json | null = null;
	try {
		root = asObj(JSON.parse(text));
	} catch {
		return failedParse("RECEIPT_MALFORMED_JSON");
	}
	if (root === null) return failedParse("RECEIPT_NOT_OBJECT");
	const reasons: Sdt02ReceiptReason[] = [];
	const refuse = (code: string, detail?: string) => reasons.push({ code, detail });

	// ---- 1. family identity ---------------------------------------------------
	if (root.schema !== SDT02_COMPOSED_RECEIPT_SCHEMA) refuse("RECEIPT_SCHEMA_MISMATCH");
	if (root.schemaVersion !== SDT02_COMPOSED_RECEIPT_SCHEMA_VERSION) refuse("RECEIPT_SCHEMA_VERSION_MISMATCH");
	if (root.act !== SDT02_COMPOSED_ACT_ID) refuse("RECEIPT_DEFINITION_ACT_MISMATCH");
	if (root.campaignDefinitionAct !== SDT02_COMPOSED_ACT_ID) refuse("RECEIPT_CAMPAIGN_DEFINITION_ACT_MISMATCH");
	const owner = str(root.executionOwnerAct);
	const expectedOwner = options.expectedExecutionOwnerAct ?? SDT02_EXECUTION_OWNER_ACT_ID;
	if (owner === null) refuse("RECEIPT_EXECUTION_OWNER_ACT_ABSENT");
	else if (owner !== expectedOwner) refuse("RECEIPT_EXECUTION_OWNER_ACT_MISMATCH", owner);
	if (root.bindingKind !== SDT02_RECEIPT_BINDING_KIND) refuse("RECEIPT_BINDING_KIND_MISMATCH");
	const subject = asObj(root.subject);
	if (subject === null) refuse("RECEIPT_SUBJECT_ABSENT");
	else {
		if (subject.id !== SDT02_COMPOSED_SUBJECT_ID) refuse("RECEIPT_SUBJECT_ID_MISMATCH");
		if (subject.scope !== SDT02_COMPOSED_SCOPE) refuse("RECEIPT_SUBJECT_SCOPE_MISMATCH");
	}
	if (root.acceptedCurrentClaimed !== false) refuse("RECEIPT_MUST_NOT_CLAIM_ACCEPTED_CURRENT");
	if (root.productionRuntimeDelta !== "NONE") refuse("RECEIPT_PRODUCTION_RUNTIME_DELTA_NOT_NONE");
	if (root.evidenceLabel !== "SYNTHETIC_REAL") refuse("RECEIPT_EVIDENCE_LABEL_MISMATCH");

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
			const confinedRoot = options.confinedEvidenceRoot ?? SDT02_COMPOSED_EVIDENCE_ROOT;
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
				const argv = (invocation.argv as unknown[]).map((x) => String(x));
				if (argv[0] === "--ref" && argv[1] !== head) refuse("RECEIPT_CLI_REF_SUBJECT_MISMATCH");
			}
		}
	}
	return finishSdt02Receipt(root, reasons, head, tree, invocationRoot, owner, options);
}

function finishSdt02Receipt(
	root: Json,
	reasons: Sdt02ReceiptReason[],
	head: string | null,
	tree: string | null,
	invocationRoot: string | null,
	owner: string | null,
	options: Sdt02ReceiptValidationOptions,
): Sdt02ComposedParseResult {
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
		const python3 = asObj(tc.python3);
		if (dafny?.version !== "4.11.0") refuse("RECEIPT_TOOL_VERSION_MISMATCH", `dafny:${String(dafny?.version)}`);
		if (z3 === null || !String(z3.version).includes("4.16.0")) {
			refuse("RECEIPT_TOOL_VERSION_MISMATCH", `z3:${String(z3?.version)}`);
		}
		if (node?.version !== "v22.22.3") refuse("RECEIPT_TOOL_VERSION_MISMATCH", `node:${String(node?.version)}`);
		if (bun?.version !== "1.4.4") refuse("RECEIPT_TOOL_VERSION_MISMATCH", `bun:${String(bun?.version)}`);
		if (!/Python 3\./.test(String(python3?.version))) {
			refuse("RECEIPT_TOOL_VERSION_MISMATCH", `python3:${String(python3?.version)}`);
		}
		if (tc.bunRuntimeVersion !== "1.4.4") refuse("RECEIPT_BUN_RUNTIME_MISMATCH", String(tc.bunRuntimeVersion));
		for (const [name, tool] of [["dafny", dafny], ["z3", z3]] as const) {
			const realPath = tool === null ? null : str(tool.realPath);
			if (realPath === null || !realPath.startsWith("/nix/store/")) {
				refuse("RECEIPT_SOLVER_NOT_PINNED_ENVIRONMENT", `${name}:${String(realPath)}`);
			}
		}
		if (tc.flakeLockSha256 !== SDT02_PINNED_FLAKE_LOCK_SHA256) refuse("RECEIPT_FLAKE_LOCK_DIGEST_MISMATCH");
		if (head !== null && COMMIT_RE.test(head)) {
			const lockSha = options.provenance.readBlobSha256(head, "tools/formal-verification/flake.lock");
			const lockText = options.provenance.readBlobText(head, "tools/formal-verification/flake.lock");
			const rev = lockText === null ? null : parseFlakeLockNixpkgsRev(lockText);
			if (lockSha !== SDT02_PINNED_FLAKE_LOCK_SHA256) refuse("RECEIPT_FLAKE_LOCK_SUBJECT_MISMATCH", String(lockSha));
			if (rev !== SDT02_PINNED_NIXPKGS_REV) refuse("RECEIPT_NIXPKGS_REV_MISMATCH", String(rev));
			if (tc.flakeLockSha256 !== lockSha) refuse("RECEIPT_FLAKE_LOCK_RECORDED_VS_SUBJECT");
			recordedPinnedEnv.nixpkgsRev = rev ?? "";
			recordedPinnedEnv.flakeLockSha256 = lockSha ?? "";
			// ACT-CLINEMM-CQ-06-C3-C3-C2 — record the pinned-environment identity
			// in the shape the incumbent status authority reads, derived from THIS
			// validated toolchain + immutable subject lock bytes (never a fake
			// value). The camelCase fields above are conserved verbatim.
			recordedPinnedEnv.nixpkgs_rev = rev ?? "";
			// Only a real whole-file SHA-256 (already validated above) is exposed.
			if (typeof lockSha === "string" && /^[0-9a-f]{64}$/.test(lockSha)) {
				recordedPinnedEnv.flake_lock_sha256 = lockSha;
			}
		} else {
			refuse("RECEIPT_FLAKE_LOCK_UNVERIFIABLE");
		}
		for (const [name, tool] of [
			["dafny", dafny],
			["z3", z3],
			["node", node],
			["bun", bun],
			["python3", python3],
		] as const) {
			const v = tool === null ? null : str(tool.version);
			if (v !== null) recordedTools[name] = v;
		}
		// ACT-CLINEMM-CQ-06-C3-C3-C2 — the effective SOLVER IDENTITY in the shape
		// the incumbent status authority reads (normalized version + kind, the
		// validated pinned-environment real path is informational only). The raw
		// recorded value is conserved under `z3`. No check is weakened: the
		// receipt's z3 identity was already validated above; this only stops the
		// identity hiding from the toolchain completeness observation.
		const z3Version = z3 === null ? null : str(z3.version);
		if (z3Version !== null) {
			const v = /(\d+\.\d+\.\d+)/.exec(z3Version);
			if (v !== null) recordedTools.solver_version = v[1]!;
			recordedTools.solver_kind = "z3";
			const z3Real = str(z3.realPath);
			if (z3Real !== null) recordedTools.z3_path = z3Real;
		}
	}
	return finishSdt02ReceiptSource(root, reasons, head, tree, invocationRoot, owner, recordedInputs, recordedTools, recordedPinnedEnv, options);
}

function finishSdt02ReceiptSource(
	root: Json,
	reasons: Sdt02ReceiptReason[],
	head: string | null,
	tree: string | null,
	invocationRoot: string | null,
	owner: string | null,
	recordedInputs: Record<string, string>,
	recordedTools: Record<string, string>,
	recordedPinnedEnv: Record<string, string>,
	options: Sdt02ReceiptValidationOptions,
): Sdt02ComposedParseResult {
	const refuse = (code: string, detail?: string) => reasons.push({ code, detail });

	// ---- 5. source-input closure ---------------------------------------------
	// ACT-CLINEMM-CQ-06-C4-C3-C3 — the historical READ roster channel. Present
	// ONLY on an authorized historical committed READ of an already accepted
	// baseline: the prior receipt is then validated against exactly the conserved
	// SOURCE-OWNED historical roster (ordered paths + roles + count), and a
	// supplied list that does not equal that conserved roster exactly refuses
	// closed. Every fresh candidate preparation and fresh post-acceptance
	// validation has NO historical list and uses the full CURRENT roster (773).
	const historicalRoster = options.historicalRequiredInputPaths;
	const historicalMode = historicalRoster !== undefined;
	// ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C6 — the historical roster
	// is resolved from the supplied ordered list by EXACT equality against the
	// closed set of conserved SOURCE-OWNED historical rosters (772, and the
	// audited 773). A list that matches neither exactly still refuses closed.
	const historicalSpecs = historicalMode
		? resolveSdt02HistoricalRosterSpecsByExactPaths(historicalRoster ?? [])
		: null;
	const activeSpecs: readonly { readonly path: string; readonly role: string }[] = historicalMode
		? (historicalSpecs ?? [])
		: SDT02_COMPOSED_SOURCE_INPUTS;
	const activePaths: readonly string[] = historicalMode
		? (historicalSpecs ?? []).map((s) => s.path)
		: SDT02_ROSTER_PATHS;
	if (historicalMode && historicalSpecs === null) {
		refuse("RECEIPT_HISTORICAL_ROSTER_UNTRUSTED");
	}
	const si = asObj(root.sourceInputs);
	if (si === null) refuse("RECEIPT_SOURCE_INPUTS_ABSENT");
	else {
		const roster = Array.isArray(si.closureRoster) ? (si.closureRoster as unknown[]) : [];
		if (!sameStringArray(roster, activePaths)) refuse("RECEIPT_ROSTER_MISMATCH");
		const before = Array.isArray(si.before) ? (si.before as Json[]) : null;
		const after = Array.isArray(si.after) ? (si.after as Json[]) : null;
		if (before === null || after === null) refuse("RECEIPT_SOURCE_INPUT_MEASUREMENT_ABSENT");
		else {
			if (before.length !== activeSpecs.length) refuse("RECEIPT_SOURCE_INPUT_POPULATION");
			const roleByPath = new Map(activeSpecs.map((s) => [s.path, s.role] as const));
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
			for (const p of activePaths) {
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
	return finishSdt02ReceiptPhases(root, reasons, head, tree, invocationRoot, owner, recordedInputs, recordedTools, recordedPinnedEnv, options);
}

function finishSdt02ReceiptPhases(
	root: Json,
	reasons: Sdt02ReceiptReason[],
	head: string | null,
	tree: string | null,
	invocationRoot: string | null,
	owner: string | null,
	recordedInputs: Record<string, string>,
	recordedTools: Record<string, string>,
	recordedPinnedEnv: Record<string, string>,
	options: Sdt02ReceiptValidationOptions,
): Sdt02ComposedParseResult {
	const refuse = (code: string, detail?: string) => reasons.push({ code, detail });
	const rosterKnown = SDT02_COMPOSED_PHASE_ROSTER as readonly string[];
	const phasesRaw = Array.isArray(root.phases) ? (root.phases as Json[]) : null;
	let artifactCount = 0;
	if (phasesRaw === null) refuse("RECEIPT_PHASES_ABSENT");
	else if (invocationRoot === null) refuse("RECEIPT_INVOCATION_ROOT_UNRESOLVED");
	else {
		const byPhase = new Map<Sdt02ComposedPhaseId, Map<string, string>>();
		const phaseResults: Sdt02PhaseResult[] = [];
		const seenIds = new Set<string>();
		for (const phase of phasesRaw) {
			const idRaw = str(phase.phaseId);
			if (idRaw === SDT02_FINAL_PHASE_ID) {
				refuse("USER_SUPPLIED_FINAL_VERDICT_REFUSED", idRaw);
				continue;
			}
			if (idRaw === null || !rosterKnown.includes(idRaw)) {
				refuse("PHASE_UNKNOWN_OR_MISSING", String(phase.phaseId));
				continue;
			}
			const id = idRaw as Sdt02ComposedPhaseId;
			if (seenIds.has(id)) {
				refuse("PHASE_DUPLICATE", id);
				continue;
			}
			seenIds.add(id);
			if (phase.required !== true) refuse("PHASE_NOT_REQUIRED", id);
			const commands = Array.isArray(phase.commands) ? (phase.commands as Json[]) : [];
			for (const f of commandPopulationFailures(id, commands)) refuse(f.code, f.detail);
			for (const c of commands) {
				if (c.timedOut === true) refuse("PHASE_COMMAND_TIMED_OUT", id);
				if (c.spawnFailed === true) refuse("PHASE_COMMAND_SPAWN_FAILED", id);
				if (c.exit !== SDT02_PHASE_EXPECTED_EXIT[id]) refuse("PHASE_COMMAND_EXIT", `${id}:${String(c.exit)}`);
			}
			const artifacts = Array.isArray(phase.artifacts) ? (phase.artifacts as Json[]) : [];
			const pop = artifactPopulationFailures(id, invocationRoot, artifacts, options.evidence);
			for (const f of pop.failures) refuse(f.code, f.detail);
			artifactCount += artifacts.length;
			byPhase.set(id, new Map(pop.byFile));
			if (phase.executionCount !== SDT02_EXPECTED_EXECUTION_COUNTS[id]) {
				refuse("PHASE_EXECUTION_COUNT", `${id}:${String(phase.executionCount)}`);
			}
			phaseResults.push({
				phaseId: id,
				required: phase.required === true,
				status: phase.status === "PASS" ? "PASS" : phase.status === "FAIL" ? "FAIL" : "NOT_EXECUTED",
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
				failureReasons: Array.isArray(phase.failureReasons) ? (phase.failureReasons as unknown[]).map((x) => String(x)) : [],
			});
		}
		for (const id of SDT02_COMPOSED_PHASE_ROSTER) {
			if (!seenIds.has(id)) refuse("PHASE_MISSING", id);
		}
		const agg = aggregateComposedQualification(phaseResults);
		if (agg.status !== "PASS") refuse("COMPOSED_AGGREGATION_NOT_PASS", agg.reasons[0]);
		for (const f of semanticArtifactFailures(byPhase, options.evidence)) refuse(f.code, f.detail);
	}

	// ---- 7. derived FINAL verdict + top-level verdict -------------------------
	const final = asObj(root.finalComposedQualification);
	if (final === null) refuse("RECEIPT_FINAL_VERDICT_ABSENT");
	else {
		if (final.phaseId !== SDT02_FINAL_PHASE_ID) refuse("RECEIPT_FINAL_PHASE_ID_MISMATCH");
		if (final.suppliedByUser !== false) refuse("FINAL_VERDICT_CALLER_SUPPLIED");
		if (final.status !== "PASS") refuse("FINAL_VERDICT_NOT_PASS", String(final.status));
		if (Array.isArray(final.reasons) && final.reasons.length !== 0) refuse("FINAL_VERDICT_REASONS_PRESENT");
		const derivedFrom = Array.isArray(final.derivedFrom) ? final.derivedFrom : [];
		if (!sameStringArray(derivedFrom, [...SDT02_COMPOSED_PHASE_ROSTER])) refuse("FINAL_DERIVATION_ROSTER_MISMATCH");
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
	};
}
