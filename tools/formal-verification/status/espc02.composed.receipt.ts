/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C2 — typed ESPC-02 composed proof receipt binding.
 *
 * A small, narrow typed parser/validator for the existing ESPC-02 composed
 * campaign receipt (schema `ESPC02_COMPOSED_PROOF_RECEIPT`, v1.0.0). It does NOT
 * compute CURRENT and does NOT keep a second acceptance index: it establishes the
 * full fresh-execution baseline from a genuinely executed receipt, and the
 * incumbent status authority decides CURRENT from the committed accepted index
 * entry. All identity constants are IMPORTED from the campaign runner — no
 * duplicated roster.
 *
 * DEVELOPMENT-ONLY, READ-ONLY. No mutation, no scheduler, no runtime dependency.
 */
import { createHash } from "node:crypto";
import {
	ESPC02_COMPOSED_ACT_ID,
	ESPC02_COMPOSED_PHASE_ROSTER,
	ESPC02_COMPOSED_RECEIPT_SCHEMA,
	ESPC02_COMPOSED_RECEIPT_SCHEMA_VERSION,
	ESPC02_COMPOSED_SCOPE,
	ESPC02_COMPOSED_SOURCE_INPUTS,
	ESPC02_COMPOSED_SUBJECT_ID,
	ESPC02_CHILD_MUTANT_IDS as CHILD_MUTANT_IDS,
	ESPC02_EXECUTION_OWNER_ACT_ID,
	ESPC02_EXPECTED_MODEL_VERIFIED as EXPECTED_MODEL_VERIFIED,
	ESPC02_FINAL_PHASE_ID,
	ESPC02_FROZEN_CUSTODY_ROOTS,
	ESPC02_HISTORICAL_CUSTODY_COMMITS,
	PARENT_MUTANT_IDS,
	PARENT_Q_ROWS,
	F02_EXPECTED_ROWS as F02_H_ROWS,
	MODEL_PHASES,
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1: independently declared measured R23
	// apps/vscode witness population (77 cases / 12 frozen R23-tagged).
	R23_TAGGED_FULL_NAMES,
	R23_TELEMETRY_FULL_NAMES,
	R23_TOOL_FULL_NAMES,
	R23_TOTAL_CASES,
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): independently declared generated
	// protobuf outputs and installed Zod dependency files.
	R23_GENERATED_PROTO_PATHS,
	R23_ZOD_DEPENDENCY_PATHS,
	countDafnyAuditSummaries,
	countDafnyVerifySummaries,
	parseDafnyAuditSummary,
	parseDafnyVerifySummary,
	aggregateComposedQualification,
	type ComposedPhaseId,
	type ComposedPhaseResult,
} from "../verification/espc02.composed.campaign.ts";

export const ESPC02_COMPOSED_BINDING_KIND = "espc-composed-proof-receipt" as const;

export interface EspcReceiptReason {
	readonly code: string;
	readonly detail?: string;
}

/**
 * Candidate/committed evidence view: reads receipt-declared artifact bytes from
 * the publication evidence snapshot, confined to the invocation root by the
 * caller. `sha256` is the whole-file digest of the artifact at `relPath`.
 */
export interface EspcComposedEvidenceView {
	readText(relPath: string): string | null;
	sha256(relPath: string): string | null;
}

/** Independent Git-object provenance for the execution subject. */
export interface EspcComposedProvenance {
	/** Resolve `<commit>^{tree}` (and confirm `<commit>^{commit}`) -> tree sha, else null. */
	resolveTree(commit: string): string | null;
	/** Blob sha256 of `path` at `commit`, else null when absent/unresolvable. */
	readBlobSha256(commit: string, path: string): string | null;
	/** Blob text of `path` at `commit`, else null when absent/unresolvable. */
	readBlobText(commit: string, path: string): string | null;
}

const SHA256_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;

type Json = Record<string, unknown>;
function asObj(v: unknown): Json | null {
	return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
}
function str(v: unknown): string | null {
	return typeof v === "string" && v.length > 0 ? v : null;
}
function num(v: unknown): number | null {
	return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function isSha(v: unknown): v is string {
	return typeof v === "string" && SHA256_RE.test(v);
}

/**
 * Expected artifact file names per required phase (relative to the invocation
 * root). This is the exact historical 19-artifact population; a change is only
 * permitted for a documented load-bearing reason (never silent omission).
 */
export const ESPC02_PHASE_ARTIFACT_FILES: Readonly<Record<ComposedPhaseId, readonly string[]>> = {
	// ACT-CLINEMM-ESPC-03-C1-C11 — F02: each model phase binds a fresh VERIFY log
	// AND a fresh AUDIT log (two ordered commands per model phase).
	PARENT_MODEL: ["PARENT_MODEL.log", "PARENT_MODEL.audit.log"],
	F02_MODEL: ["F02_MODEL.log", "F02_MODEL.audit.log"],
	F08_MODEL: ["F08_MODEL.log", "F08_MODEL.audit.log"],
	PARENT_CORRESPONDENCE: ["parent-correspondence.json", "parent-correspondence.log"],
	F02_CORRESPONDENCE: ["f02-correspondence.json", "f02-correspondence.log"],
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1: the stage now binds TWO ordered witness
	// invocations — the original 16 shared cases AND the measured R23
	// apps/vscode population (77 cases) — so a shared-only PASS is incomplete.
	SHARED_WITNESSES: [
		"shared-witnesses-report.json",
		"shared-witnesses.log",
		"r23-vscode-report.json",
		"r23-vscode.log",
		// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): the incumbent AFV artifact
		// freshness receipt + preparation log, produced BEFORE the R23 witness
		// consumes the compiled SDK dist outputs.
		"r23-artifact-freshness.json",
		"r23-artifact-freshness.log",
		// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): measured generated-protobuf and
		// installed Zod dependency provenance.
		"r23-generated-dependency-provenance.json",
	],
	F08_CORRESPONDENCE: [
		"esr01-report.json",
		"esr01-vitest.log",
		"host-report.json",
		"host-vitest.log",
		"t-correspondence.json",
		"t-correspondence.log",
	],
	PARENT_ADVERSE: ["parent-mutants.json", "parent-mutants.log"],
	CHILD_ADVERSE: ["child-mutants.json", "child-mutants.log"],
};

/** Canonical roster path set (single authority imported from the campaign). */
export const ESPC02_ROSTER_PATHS: readonly string[] = ESPC02_COMPOSED_SOURCE_INPUTS.map((s) => s.path);

export interface EspcComposedParseResult {
	readonly parseError: string | null;
	readonly acceptanceValid: boolean;
	readonly acceptanceReasons: readonly EspcReceiptReason[];
	// incumbent-compatible ParsedBaseline fields
	readonly recordedInputs: Readonly<Record<string, string>>;
	readonly recordedTools: Readonly<Record<string, string>>;
	readonly recordedPinnedEnv: Readonly<Record<string, string>>;
	readonly recordedSchemaVersion: string | null;
	readonly recordedToolPath: string | null;
	readonly scopeExclusions: readonly string[];
	// typed ESPC fields
	readonly executionCommit: string | null;
	readonly executionTree: string | null;
	readonly invocationRoot: string | null;
	readonly artifactCount: number;
	readonly executionOwnerAct: string | null;
}

function failedParse(code: string, detail?: string): EspcComposedParseResult {
	return {
		parseError: code,
		acceptanceValid: false,
		acceptanceReasons: [{ code, detail }],
		recordedInputs: {},
		recordedTools: {},
		recordedPinnedEnv: {},
		recordedSchemaVersion: null,
		recordedToolPath: null,
		scopeExclusions: [],
		executionCommit: null,
		executionTree: null,
		invocationRoot: null,
		artifactCount: 0,
		executionOwnerAct: null,
	};
}

/** True when `child` is a repository-relative path strictly inside `root`. */
export function isConfinedRepoPath(root: string, child: string): boolean {
	const r = root.replace(/\/+$/, "");
	if (child === r) return false;
	return child.startsWith(`${r}/`) && !child.split("/").includes("..");
}

export interface EspcReceiptValidationOptions {
	readonly evidence: EspcComposedEvidenceView;
	readonly provenance: EspcComposedProvenance;
	/** Expected execution-owner act for a NEW invocation; defaults to this ACT. */
	readonly expectedExecutionOwnerAct?: string;
	/** Independently resolved execution subject (commit/tree) when known. */
	readonly expectedExecutionSubject?: { readonly commit: string; readonly tree: string } | null;
}

// ============================================================================
// LOGICAL EXPECTED POPULATIONS (independent of the receipt's own claims)
// ============================================================================
//
// The ordered row/mutant identities and the expected verified-declaration counts
// are SINGLE-AUTHORITY imported from the campaign definition above
// (ESPC02_EXPECTED_MODEL_VERIFIED / ESPC02_PARENT_Q_ROWS / F02_EXPECTED_ROWS /
// ESPC02_PARENT_MUTANT_IDS / ESPC02_CHILD_MUTANT_IDS). They are still declared
// expectations — never read from the receipt — but a legitimate model amendment
// moves ONE definition instead of leaving a stale parallel literal behind.
const F08_T_ROWS = ["T1", "T2", "T3", "T4"] as const;
const DAFNY_VERIFICATION_ERROR_EXIT = 4;
const PINNED_FLAKE_LOCK_SHA256 = "28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8";

function parseFlakeLockNixpkgsRev(text: string): string | null {
	try {
		const json = JSON.parse(text) as Json;
		const nodes = asObj(json.nodes);
		const nixpkgs = nodes !== null ? asObj(nodes.nixpkgs) : null;
		const locked = nixpkgs !== null ? asObj(nixpkgs.locked) : null;
		return locked !== null ? str(locked.rev) : null;
	} catch {
		return null;
	}
}

function sameStringArray(a: readonly unknown[], b: readonly string[]): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < b.length; i++) if (a[i] !== b[i]) return false;
	return true;
}

// ============================================================================
// ACT-CLINEMM-ESPC-03-C1-C14 — W1 R23 apps/vscode witness receiving integrity
// ============================================================================
//
// The measured R23 witness population is 77 real Vitest cases in TWO apps/vscode
// files (55 tool + 22 telemetry), of which 12 are the frozen C8 R23-tagged
// discriminators. The receiver re-reads the ACTUAL report bytes and compares the
// observed identity population against the INDEPENDENTLY DECLARED roster
// imported from the campaign — never against the receipt's own summary.
const R23_EXPECTED_FILES: ReadonlyArray<{
	readonly suffix: string;
	readonly fullNames: readonly string[];
}> = [
	{
		suffix: "apps/vscode/src/sdk/vscode-run-commands-telemetry.test.ts",
		fullNames: R23_TELEMETRY_FULL_NAMES,
	},
	{
		suffix: "apps/vscode/src/sdk/vscode-run-commands-tool.test.ts",
		fullNames: R23_TOOL_FULL_NAMES,
	},
];

function validateR23VscodeReport(doc: Json, push: (code: string, detail?: string) => void): void {
	if (doc.success !== true) push("ESPC_SHARED_R23_NOT_SUCCESS");
	if (num(doc.numTotalTests) !== R23_TOTAL_CASES) push("ESPC_SHARED_R23_TOTAL", String(doc.numTotalTests));
	if (num(doc.numPassedTests) !== R23_TOTAL_CASES) push("ESPC_SHARED_R23_PASSED", String(doc.numPassedTests));
	if (num(doc.numFailedTests) !== 0) push("ESPC_SHARED_R23_FAILED", String(doc.numFailedTests));
	if (num(doc.numPendingTests) !== 0) push("ESPC_SHARED_R23_PENDING", String(doc.numPendingTests));
	if (num(doc.numTodoTests) !== 0) push("ESPC_SHARED_R23_TODO", String(doc.numTodoTests));
	const testResults = Array.isArray(doc.testResults) ? (doc.testResults as Json[]) : null;
	if (testResults === null) {
		push("ESPC_SHARED_R23_TEST_RESULTS_ABSENT");
		return;
	}
	const matched = new Set<string>();
	const observedTagged: string[] = [];
	for (const rawEntry of testResults) {
		const entry = asObj(rawEntry);
		const name = entry !== null ? (str(entry.name) ?? "") : "";
		const expected = R23_EXPECTED_FILES.find((file) => name.endsWith(`/${file.suffix}`));
		if (expected === undefined) {
			push("ESPC_SHARED_R23_FOREIGN_REPORT_FILE", name);
			continue;
		}
		if (matched.has(expected.suffix)) {
			push("ESPC_SHARED_R23_DUPLICATE_REPORT_FILE", expected.suffix);
			continue;
		}
		matched.add(expected.suffix);
		if (entry!.status !== "passed") push("ESPC_SHARED_R23_FILE_NOT_PASSED", expected.suffix);
		const assertions = Array.isArray(entry!.assertionResults)
			? (entry!.assertionResults as Json[])
			: [];
		if (assertions.length !== expected.fullNames.length) {
			push("ESPC_SHARED_R23_ASSERTION_COUNT", `${expected.suffix}:${assertions.length}`);
		}
		const seen = new Set<string>();
		for (const rawAssertion of assertions) {
			const assertion = asObj(rawAssertion) ?? {};
			const fullName = str(assertion.fullName) ?? "";
			if (seen.has(fullName)) push("ESPC_SHARED_R23_DUPLICATE_IDENTITY", `${expected.suffix}:${fullName}`);
			seen.add(fullName);
			if (assertion.status !== "passed") push("ESPC_SHARED_R23_NOT_PASSED", `${expected.suffix}:${fullName}`);
			if (!expected.fullNames.includes(fullName)) {
				push("ESPC_SHARED_R23_UNEXPECTED_IDENTITY", `${expected.suffix}:${fullName}`);
			}
		}
		for (const fullName of expected.fullNames) {
			if (!seen.has(fullName)) push("ESPC_SHARED_R23_MISSING_IDENTITY", `${expected.suffix}:${fullName}`);
		}
		for (const fullName of seen) {
			if (R23_TAGGED_FULL_NAMES.includes(fullName)) observedTagged.push(fullName);
		}
	}
	for (const file of R23_EXPECTED_FILES) {
		if (!matched.has(file.suffix)) push("ESPC_SHARED_R23_EXPECTED_FILE_ABSENT", file.suffix);
	}
	if (observedTagged.length !== R23_TAGGED_FULL_NAMES.length) {
		push("ESPC_SHARED_R23_TAGGED_COUNT", `${observedTagged.length}!=${R23_TAGGED_FULL_NAMES.length}`);
	}
	for (const fullName of R23_TAGGED_FULL_NAMES) {
		if (!observedTagged.includes(fullName)) push("ESPC_SHARED_R23_TAGGED_MISSING", fullName);
	}
}

/**
 * ACT-CLINEMM-ESPC-03-C1-C14 — W1: ordered TWO-INVOCATION witness command
 * binding for the SHARED_WITNESSES stage.
 *
 * Invocation 0 = the original 16 shared cases under sdk/packages/shared.
 * Invocation 1 = the measured 77 R23 apps/vscode cases under apps/vscode.
 * Both must be the real incumbent vitest runner under the PINNED Node, with the
 * declared config, report output path, working directory and file selection.
 * Refuses an omitted, reordered, duplicated or foreign invocation.
 */
function validateSharedWitnessCommands(
	phase: Json,
	invocationRoot: string,
	receiptCwd: string | null,
	nodePath: string | null,
	push: (code: string, detail?: string) => void,
): void {
	const commands = Array.isArray(phase.commands) ? (phase.commands as unknown[]) : null;
	if (commands === null) {
		push("ESPC_SHARED_COMMANDS_ABSENT");
		return;
	}
	if (commands.length !== 2) push("ESPC_SHARED_COMMANDS_COUNT", String(commands.length));
	if (receiptCwd === null) {
		push("ESPC_SHARED_RECEIPT_CWD_ABSENT");
		return;
	}
	if (nodePath === null) {
		push("ESPC_SHARED_PINNED_NODE_ABSENT");
		return;
	}
	const specs = [
		{
			label: "shared",
			packageRel: "sdk/packages/shared",
			reportFileName: "shared-witnesses-report.json",
			files: [
				"src/agents/execution-stagnation.sep01c01-novelty-bound.test.ts",
				"src/agents/execution-stagnation.sep01c01-history-bound.test.ts",
			],
		},
		{
			label: "r23",
			packageRel: "apps/vscode",
			reportFileName: "r23-vscode-report.json",
			files: [
				"src/sdk/vscode-run-commands-telemetry.test.ts",
				"src/sdk/vscode-run-commands-tool.test.ts",
			],
		},
	] as const;
	for (let i = 0; i < specs.length; i++) {
		const spec = specs[i]!;
		const cmd = i < commands.length ? asObj(commands[i]) : null;
		if (cmd === null) {
			push("ESPC_SHARED_COMMAND_MALFORMED", spec.label);
			continue;
		}
		const argv = Array.isArray(cmd.argv) ? (cmd.argv as unknown[]) : null;
		const expectedArgv = [
			nodePath,
			`${receiptCwd}/node_modules/vitest/vitest.mjs`,
			"run",
			"--config",
			"vitest.config.ts",
			"--reporter=json",
			`--outputFile=${receiptCwd}/${invocationRoot}/phases/SHARED_WITNESSES/${spec.reportFileName}`,
			...spec.files,
		];
		if (argv === null || !sameStringArray(argv, expectedArgv)) {
			push("ESPC_SHARED_COMMAND_ARGV", `${spec.label}:${JSON.stringify(argv)}`);
		}
		if (cmd.cwd !== `${receiptCwd}/${spec.packageRel}`) {
			push("ESPC_SHARED_COMMAND_CWD", `${spec.label}:${String(cmd.cwd)}`);
		}
		if (cmd.exit !== 0) push("ESPC_SHARED_COMMAND_EXIT", `${spec.label}:${String(cmd.exit)}`);
		if (cmd.signal !== null && cmd.signal !== undefined) {
			push("ESPC_SHARED_COMMAND_SIGNAL", `${spec.label}:${String(cmd.signal)}`);
		}
	}
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): the artifact PREPARATION operation
	// is bound SEPARATELY from the two ordered witness invocations (never
	// concealed, never counted as a witness run). It must be the incumbent AFV
	// CLI on the declared route, exiting zero in the invocation cwd.
	const actual = asObj(phase.actual) ?? {};
	const prep = asObj(actual.artifactPreparation);
	if (prep === null) {
		push("ESPC_SHARED_AFV_PREPARATION_ABSENT");
		return;
	}
	const prepArgv = Array.isArray(prep.argv) ? (prep.argv as unknown[]) : null;
	const expectedPrepTail = [
		"factory/scripts/sdk-artifact-freshness.ts",
		"--config",
		"apps/vscode/vitest.config.ts",
		"--base-dir",
		"apps/vscode",
		"--specifiers",
		"@cline/shared,@cline/llms,@cline/agents",
		"--route-profile",
		AFV_ROUTE_PROFILE_NAME,
	];
	if (
		prepArgv === null ||
		prepArgv.length !== expectedPrepTail.length + 1 ||
		!sameStringArray(prepArgv.slice(1), expectedPrepTail) ||
		typeof prepArgv[0] !== "string" ||
		(prepArgv[0] as string).length === 0
	) {
		push("ESPC_SHARED_AFV_PREPARATION_ARGV", JSON.stringify(prepArgv));
	}
	if (prep.cwd !== receiptCwd) push("ESPC_SHARED_AFV_PREPARATION_CWD", String(prep.cwd));
	if (prep.exit !== 0) push("ESPC_SHARED_AFV_PREPARATION_EXIT", String(prep.exit));
	if (prep.signal !== null && prep.signal !== undefined) {
		push("ESPC_SHARED_AFV_PREPARATION_SIGNAL", String(prep.signal));
	}
}

/**
 * ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): GENERATED/COMPILED ARTIFACT PROVENANCE
 * receiving integrity.
 *
 * The R23 witness consumes compiled SDK dist outputs that are NOT Git blobs, so
 * they cannot be bound by the committed source roster. The incumbent AFV
 * authority (`factory/scripts/sdk-artifact-freshness.ts`) prepares and binds
 * them; this validator independently re-reads the produced receipt and refuses:
 * a non-fresh outcome, a receipt for a DIFFERENT subject/config, a missing
 * runner identity, an incomplete specifier/closure population, an artifact or
 * package dist identity without real content hashes, a missing consumed dist
 * file, a config digest that disagrees with the recorded source input, or a
 * missing/foreign preparation command. Never trusts the receipt's own summary.
 */
const R23_CONSUMED_DIST_SUFFIXES = [
	"sdk/packages/agents/dist/index.js",
	"sdk/packages/llms/dist/index.js",
	"sdk/packages/shared/dist/index.js",
	"sdk/packages/shared/dist/db/index.js",
	"sdk/packages/shared/dist/storage/index.js",
] as const;
const AFV_RECEIPT_SCHEMA = "afv-freshness-receipt-v2";
const AFV_REQUIRED_SPECIFIERS = ["@cline/shared", "@cline/llms", "@cline/agents"] as const;
const AFV_ROUTE_CONFIG_REL = "apps/vscode/vitest.config.ts";
const AFV_ROUTE_BASE_REL = "apps/vscode";
/**
 * ACT-CLINEMM-ESPC-03-C1-C14 — W3 (§2.3): the GATE-OWNED route profile name that
 * a production qualification preparation must bind. A receipt recording
 * `routeProfile: null` only proves that artifacts were PREPARED; it never bound
 * the route profile (config/base identity, compiled specifier closure, actual
 * runner resolution, SOURCE-DIRECT `@cline/core` stub), so it is refused.
 */
const AFV_ROUTE_PROFILE_NAME = "vscode-vitest-base-sdk-route";

interface AfvProvenanceContext {
	readonly executionCommit: string | null;
	readonly executionTree: string | null;
	readonly recordedInputs: Readonly<Record<string, string>>;
}

function validateAfvProvenance(
	doc: Json,
	context: AfvProvenanceContext | undefined,
	push: (code: string, detail?: string) => void,
): void {
	if (doc.ok !== true) push("ESPC_SHARED_AFV_NOT_OK");
	const outcome = str(doc.outcome);
	if (outcome === null || !/^FRESH_/.test(outcome)) {
		push("ESPC_SHARED_AFV_OUTCOME", String(doc.outcome));
	}
	const receipt = asObj(doc.receipt);
	if (receipt === null) {
		push("ESPC_SHARED_AFV_RECEIPT_ABSENT");
		return;
	}
	if (receipt.schema !== AFV_RECEIPT_SCHEMA) push("ESPC_SHARED_AFV_SCHEMA", String(receipt.schema));
	// ACT-CLINEMM-ESPC-03-C1-C14 — W3 (§2.3): the receipt must bind the GATE-OWNED
	// route profile. A `null` profile proves only that artifacts were prepared; it
	// never bound the route config/base identity, the compiled specifier closure,
	// actual runner resolution or the SOURCE-DIRECT @cline/core stub.
	if (receipt.routeProfile !== AFV_ROUTE_PROFILE_NAME) {
		push("ESPC_SHARED_AFV_ROUTE_PROFILE", String(receipt.routeProfile));
	}
	if (receipt.config !== AFV_ROUTE_CONFIG_REL) push("ESPC_SHARED_AFV_CONFIG", String(receipt.config));
	if (receipt.baseDir !== AFV_ROUTE_BASE_REL) push("ESPC_SHARED_AFV_BASE_DIR", String(receipt.baseDir));
	// Subject binding: the freshness receipt must describe the QUALIFYING subject.
	if (context !== undefined) {
		if (context.executionCommit !== null && receipt.subjectHead !== context.executionCommit) {
			push("ESPC_SHARED_AFV_SUBJECT_HEAD", `${String(receipt.subjectHead)}!=${context.executionCommit}`);
		}
		if (context.executionTree !== null && receipt.subjectTree !== context.executionTree) {
			push("ESPC_SHARED_AFV_SUBJECT_TREE", `${String(receipt.subjectTree)}!=${context.executionTree}`);
		}
		// The AFV config digest must agree with the COMMITTED source input digest.
		const recordedConfig = context.recordedInputs[AFV_ROUTE_CONFIG_REL] ?? null;
		if (!isSha(receipt.configDigest)) push("ESPC_SHARED_AFV_CONFIG_DIGEST_MISSING");
		else if (recordedConfig !== null && recordedConfig !== receipt.configDigest) {
			push("ESPC_SHARED_AFV_CONFIG_DIGEST_MISMATCH");
		}
	}
	const runner = asObj(receipt.runnerIdentity);
	if (runner === null || str(runner.vitest) === null || str(runner.vite) === null) {
		push("ESPC_SHARED_AFV_RUNNER_IDENTITY_MISSING");
	}
	const requested = Array.isArray(receipt.requestedSpecifiers)
		? (receipt.requestedSpecifiers as unknown[]).map(String)
		: [];
	for (const spec of AFV_REQUIRED_SPECIFIERS) {
		if (!requested.includes(spec)) push("ESPC_SHARED_AFV_SPECIFIER_MISSING", spec);
	}
	const closureOrder = Array.isArray(receipt.closureOrder)
		? (receipt.closureOrder as unknown[]).map(String)
		: [];
	for (const pkg of AFV_REQUIRED_SPECIFIERS) {
		if (!closureOrder.includes(pkg)) push("ESPC_SHARED_AFV_CLOSURE_MISSING", pkg);
	}
	const artifacts = Array.isArray(receipt.artifacts) ? (receipt.artifacts as Json[]) : [];
	if (artifacts.length === 0) push("ESPC_SHARED_AFV_ARTIFACTS_ABSENT");
	for (const raw of artifacts) {
		const a = asObj(raw) ?? {};
		if (str(a.specifier) === null) push("ESPC_SHARED_AFV_ARTIFACT_SPECIFIER");
		if (!isSha(a.fileSha256)) push("ESPC_SHARED_AFV_ARTIFACT_DIGEST", String(a.specifier));
	}
	const packages = Array.isArray(receipt.packages) ? (receipt.packages as Json[]) : [];
	if (packages.length === 0) push("ESPC_SHARED_AFV_PACKAGES_ABSENT");
	const observedDistPaths: string[] = [];
	for (const raw of packages) {
		const p = asObj(raw) ?? {};
		if (!isSha(p.inputDigest)) push("ESPC_SHARED_AFV_PACKAGE_INPUT_DIGEST", String(p.name));
		if (!isSha(p.distDigest)) push("ESPC_SHARED_AFV_PACKAGE_DIST_DIGEST", String(p.name));
		const distFiles = Array.isArray(p.distFiles) ? (p.distFiles as Json[]) : [];
		if (distFiles.length === 0) push("ESPC_SHARED_AFV_PACKAGE_DIST_FILES_ABSENT", String(p.name));
		for (const rawFile of distFiles) {
			const f = asObj(rawFile) ?? {};
			if (!isSha(f.sha256)) push("ESPC_SHARED_AFV_DIST_FILE_DIGEST", String(f.path));
			if (typeof f.path === "string") observedDistPaths.push(f.path);
		}
	}
	for (const suffix of R23_CONSUMED_DIST_SUFFIXES) {
		if (!observedDistPaths.some((p) => p === suffix || p.endsWith(`/${suffix}`))) {
			push("ESPC_SHARED_AFV_CONSUMED_DIST_MISSING", suffix);
		}
	}
	const sourceDirect = Array.isArray(receipt.sourceDirectFiles)
		? (receipt.sourceDirectFiles as Json[])
		: [];
	const coreStub = sourceDirect.find((raw) => {
		const f = asObj(raw) ?? {};
		return typeof f.path === "string" && f.path.endsWith("apps/vscode/src/test/cline-core-vitest-stub.ts");
	});
	if (coreStub === undefined) push("ESPC_SHARED_AFV_SOURCE_DIRECT_CORE_STUB_ABSENT");
	else if (!isSha((coreStub as Json).sha256)) push("ESPC_SHARED_AFV_SOURCE_DIRECT_DIGEST");
}

/**
 * ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): GENERATED PROTO + INSTALLED ZOD
 * DEPENDENCY provenance receiving integrity.
 *
 * The R23 witness also consumes 8 generated protobuf outputs and 80 installed
 * Zod dependency files. Neither is a Git blob, so neither may be "bound" by a
 * source-roster claim; the campaign measures their live bytes and this validator
 * compares the recorded population against the INDEPENDENTLY DECLARED roster
 * (from the measured inventory), refusing any missing, extra, duplicated,
 * digestless or versionless entry.
 */
function validateGeneratedDependencyProvenance(
	doc: Json,
	push: (code: string, detail?: string) => void,
): void {
	const generated = Array.isArray(doc.generated) ? (doc.generated as Json[]) : null;
	const dependency = Array.isArray(doc.dependency) ? (doc.dependency as Json[]) : null;
	if (generated === null) {
		push("ESPC_SHARED_GEN_PROTO_ABSENT");
	} else {
		const seen = new Set<string>();
		for (const raw of generated) {
			const g = asObj(raw) ?? {};
			const path = typeof g.path === "string" ? g.path : "";
			if (path === "") {
				push("ESPC_SHARED_GEN_PROTO_PATH_MISSING");
				continue;
			}
			if (seen.has(path)) push("ESPC_SHARED_GEN_PROTO_DUPLICATE", path);
			seen.add(path);
			if (!isSha(g.sha256)) push("ESPC_SHARED_GEN_PROTO_DIGEST", path);
			if (!R23_GENERATED_PROTO_PATHS.includes(path)) push("ESPC_SHARED_GEN_PROTO_UNEXPECTED", path);
		}
		if (seen.size !== R23_GENERATED_PROTO_PATHS.length) {
			push("ESPC_SHARED_GEN_PROTO_COUNT", `${seen.size}!=${R23_GENERATED_PROTO_PATHS.length}`);
		}
		for (const want of R23_GENERATED_PROTO_PATHS) {
			if (!seen.has(want)) push("ESPC_SHARED_GEN_PROTO_MISSING", want);
		}
	}
	if (dependency === null) {
		push("ESPC_SHARED_ZOD_ABSENT");
	} else {
		const seen = new Set<string>();
		for (const raw of dependency) {
			const d = asObj(raw) ?? {};
			const path = typeof d.path === "string" ? d.path : "";
			if (path === "") {
				push("ESPC_SHARED_ZOD_PATH_MISSING");
				continue;
			}
			if (seen.has(path)) push("ESPC_SHARED_ZOD_DUPLICATE", path);
			seen.add(path);
			if (!isSha(d.sha256)) push("ESPC_SHARED_ZOD_DIGEST", path);
			if (typeof d.version !== "string" || d.version.length === 0) push("ESPC_SHARED_ZOD_VERSION", path);
			if (!R23_ZOD_DEPENDENCY_PATHS.includes(path)) push("ESPC_SHARED_ZOD_UNEXPECTED", path);
		}
		if (seen.size !== R23_ZOD_DEPENDENCY_PATHS.length) {
			push("ESPC_SHARED_ZOD_COUNT", `${seen.size}!=${R23_ZOD_DEPENDENCY_PATHS.length}`);
		}
		for (const want of R23_ZOD_DEPENDENCY_PATHS) {
			if (!seen.has(want)) push("ESPC_SHARED_ZOD_MISSING", want);
		}
	}
}

/**
 * Validate the JSON artifact populations against logical expectations. Never
 * trusts the receipt's own summary: reads the ACTUAL emitted artifact JSON
 * populations (rows / mutants / witness totals).
 */
function validateArtifactSemantics(
	phaseId: ComposedPhaseId,
	artifactJson: Readonly<Record<string, Json>>,
	reasons: EspcReceiptReason[],
	context?: AfvProvenanceContext,
): void {
	const push = (code: string, detail?: string) => reasons.push({ code, detail });
	const j = (name: string) => artifactJson[name];
	switch (phaseId) {
		case "F02_CORRESPONDENCE": {
			const doc = j("f02-correspondence.json");
			if (doc === undefined) { push("ESPC_ARTIFACT_MISSING", "f02-correspondence.json"); return; }
			if (doc.allMatch !== true) push("ESPC_F02_ALLMATCH_NOT_TRUE");
			if (doc.evidenceLabel !== "SYNTHETIC_REAL") push("ESPC_F02_LABEL");
			const rows = Array.isArray(doc.rows) ? (doc.rows as Json[]) : [];
			if (!sameStringArray(rows.map((r) => r.row), F02_H_ROWS)) push("ESPC_F02_ROW_POPULATION");
			for (const r of rows) {
				if (r.match !== true) push("ESPC_F02_ROW_NOT_MATCH", String(r.row));
				const steps = Array.isArray(r.steps) ? (r.steps as Json[]) : [];
				if (steps.length === 0) push("ESPC_F02_ROW_NO_STEPS", String(r.row));
				for (const s of steps) {
					if (s.match !== true) push("ESPC_F02_STEP_NOT_MATCH", String(r.row));
					const assertions = Array.isArray(s.assertions) ? (s.assertions as Json[]) : [];
					if (assertions.length === 0) push("ESPC_F02_STEP_NO_ASSERTIONS", String(r.row));
					for (const a of assertions) if (a.pass !== true) push("ESPC_F02_ASSERTION_FAILED", String(r.row));
				}
			}
			return;
		}
		case "PARENT_CORRESPONDENCE": {
			const doc = j("parent-correspondence.json");
			if (doc === undefined) { push("ESPC_ARTIFACT_MISSING", "parent-correspondence.json"); return; }
			if (doc.ok !== true) push("ESPC_PARENT_OK_NOT_TRUE");
			const rows = Array.isArray(doc.rows) ? (doc.rows as Json[]) : [];
			if (!sameStringArray(rows.map((r) => r.row), PARENT_Q_ROWS)) push("ESPC_PARENT_ROW_POPULATION");
			for (const r of rows) if (r.result !== "MATCH") push("ESPC_PARENT_ROW_NOT_MATCH", String(r.row));
			return;
		}
		case "F08_CORRESPONDENCE": {
			const t = j("t-correspondence.json");
			if (t === undefined) { push("ESPC_ARTIFACT_MISSING", "t-correspondence.json"); return; }
			if (t.allMatch !== true) push("ESPC_F08_T_ALLMATCH_NOT_TRUE");
			if (t.evidenceLabel !== "SYNTHETIC_REAL") push("ESPC_F08_T_LABEL");
			const rows = Array.isArray(t.rows) ? (t.rows as Json[]) : [];
			if (!sameStringArray(rows.map((r) => r.row), F08_T_ROWS)) push("ESPC_F08_T_ROW_POPULATION");
			for (const r of rows) if (r.status !== "MATCH") push("ESPC_F08_T_ROW_NOT_MATCH", String(r.row));
			const esr = j("esr01-report.json");
			const host = j("host-report.json");
			for (const r of [esr, host]) {
				if (r === undefined) continue;
				if (r.success !== true) push("ESPC_WITNESS_REPORT_NOT_SUCCESS");
				if (num(r.numFailedTests) !== 0) push("ESPC_WITNESS_REPORT_FAILED");
				if (num(r.numPendingTests) !== 0) push("ESPC_WITNESS_REPORT_PENDING");
				if (num(r.numTodoTests) !== 0) push("ESPC_WITNESS_REPORT_TODO");
			}
			if (esr !== undefined && num(esr.numPassedTests) !== 12) push("ESPC_ESR_PASSED_COUNT");
			if (host !== undefined && num(host.numPassedTests) !== 11) push("ESPC_HOST_PASSED_COUNT");
			return;
		}
		case "SHARED_WITNESSES": {
			const doc = j("shared-witnesses-report.json");
			if (doc === undefined) { push("ESPC_ARTIFACT_UNREADABLE_MISSING", "shared-witnesses-report.json"); return; }
			if (doc.success !== true) push("ESPC_SHARED_NOT_SUCCESS");
			if (num(doc.numPassedTests) !== 16) push("ESPC_SHARED_PASSED_COUNT");
			if (num(doc.numFailedTests) !== 0) push("ESPC_SHARED_FAILED");
			if (num(doc.numPendingTests) !== 0) push("ESPC_SHARED_PENDING");
			// ACT-CLINEMM-ESPC-03-C1-C14 — W1: the SECOND ordered witness (the real
			// measured R23 apps/vscode population) is MANDATORY. A shared-only
			// population is incomplete evidence and is refused.
			const r23 = j("r23-vscode-report.json");
			if (r23 === undefined) {
				push("ESPC_SHARED_R23_ARTIFACT_MISSING", "r23-vscode-report.json");
				return;
			}
			validateR23VscodeReport(r23, push);
			// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): the incumbent AFV artifact
			// freshness receipt is MANDATORY; a Git-only or absent provenance
			// claim is refused.
			const afv = j("r23-artifact-freshness.json");
			if (afv === undefined) {
				push("ESPC_SHARED_AFV_ARTIFACT_MISSING", "r23-artifact-freshness.json");
				return;
			}
			validateAfvProvenance(afv, context, push);
			// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): the generated protobuf and
			// installed Zod dependency populations are independently re-declared and
			// checked; an omitted or substituted population is a refusal.
			const generatedDependency = j("r23-generated-dependency-provenance.json");
			if (generatedDependency === undefined) {
				push(
					"ESPC_SHARED_GENERATED_DEPENDENCY_MISSING",
					"r23-generated-dependency-provenance.json",
				);
				return;
			}
			validateGeneratedDependencyProvenance(generatedDependency, push);
			return;
		}
		case "PARENT_ADVERSE": {
			const doc = j("parent-mutants.json");
			if (doc === undefined) { push("ESPC_ARTIFACT_MISSING", "parent-mutants.json"); return; }
			if (doc.allFailedAsIntended !== true) push("ESPC_PARENT_MUTANTS_ALLFAILED");
			const mutants = Array.isArray(doc.mutants) ? (doc.mutants as Json[]) : [];
			if (!sameStringArray(mutants.map((m) => m.id), PARENT_MUTANT_IDS)) push("ESPC_PARENT_MUTANT_POPULATION");
			for (const m of mutants) {
				if (m.failedAsIntended !== true) push("ESPC_PARENT_MUTANT_NOT_REJECTED", String(m.id));
				if (m.dafnyExit !== DAFNY_VERIFICATION_ERROR_EXIT) push("ESPC_PARENT_MUTANT_NONSEMANTIC_EXIT", String(m.id));
				const sf = Array.isArray(m.semanticFailures) ? (m.semanticFailures as unknown[]) : [];
				if (sf.length === 0) push("ESPC_PARENT_MUTANT_NO_SEMANTIC_FAILURE", String(m.id));
			}
			return;
		}
		case "CHILD_ADVERSE": {
			const doc = j("child-mutants.json");
			if (doc === undefined) { push("ESPC_ARTIFACT_MISSING", "child-mutants.json"); return; }
			if (doc.allFailedAsIntended !== true) push("ESPC_CHILD_MUTANTS_ALLFAILED");
			if (doc.version !== "4.11.0") push("ESPC_CHILD_DAFNY_VERSION");
			const mutants = Array.isArray(doc.mutants) ? (doc.mutants as Json[]) : [];
			if (!sameStringArray(mutants.map((m) => m.id), CHILD_MUTANT_IDS)) push("ESPC_CHILD_MUTANT_POPULATION");
			for (const m of mutants) {
				if (m.failedAsIntended !== true) push("ESPC_CHILD_MUTANT_NOT_REJECTED", String(m.id));
				if (m.dafnyExit !== DAFNY_VERIFICATION_ERROR_EXIT) push("ESPC_CHILD_MUTANT_NONSEMANTIC_EXIT", String(m.id));
				const tail = typeof m.outputTail === "string" ? m.outputTail : "";
				if (/parse errors/i.test(tail) || /resolution\/type errors/i.test(tail)) {
					push("ESPC_CHILD_MUTANT_NONSEMANTIC_DIAGNOSTIC", String(m.id));
				}
				if (!/Dafny program verifier finished with \d+ verified, [1-9]\d* errors?/.test(tail)) {
					push("ESPC_CHILD_MUTANT_NO_VERIFICATION_SUMMARY", String(m.id));
				}
			}
			return;
		}
		default:
			return;
	}
}

/**
 * ACT-CLINEMM-ESPC-03-C1-C12 — W1 RECEIVING INTEGRITY for the three model
 * phases.
 *
 * The predecessor receiver verified artifact SHA-256 and parsed only JSON
 * artifacts; the model-phase `actual` audit fields were TRUSTED and the numeric
 * `executionCount` stood in for the actual commands. Independently reproduced
 * (SYNTHETIC_REAL) adverse controls A1/A2/A3 were all accepted with
 * `acceptanceReasons=[]`:
 *
 *   A1  audit log reports 3 findings (digest recomputed) while `actual`
 *       claims auditFindings=0 / auditExit=0;
 *   A2  the ordered `commands` array is deleted (executionCount=2 retained);
 *   A3  `commands` is two unrelated non-audit synthetic commands.
 *
 * This validator independently re-reads each phase's verify + audit log bytes,
 * parses the incumbent Dafny summaries (exactly one each), binds the ordered
 * [verify, audit] command pair to the pinned toolchain executable, the expected
 * model path, the expected working directory and the model hash/source closure,
 * and cross-checks the parsed truth against the declared `actual`. Fail-closed.
 */
export function validateModelPhaseReceiving(
	phaseId: ComposedPhaseId,
	phase: Json,
	options: EspcReceiptValidationOptions,
	invocationRoot: string,
	invocationCwd: string | null,
	dafnyPath: string | null,
	recordedInputs: Readonly<Record<string, string>>,
	push: (code: string, detail?: string) => void,
): void {
	const spec = MODEL_PHASES[phaseId];
	if (spec === undefined) {
		push("ESPC_MODEL_SPEC_ABSENT", phaseId);
		return;
	}
	const expectedModelRel = spec.modelRel;
	const expectedVerified = spec.historicVerified;
	const actual = asObj(phase.actual) ?? {};

	// ---- (a) ordered [verify, audit] command pair ---------------------------
	const commands = Array.isArray(phase.commands) ? (phase.commands as unknown[]) : null;
	if (commands === null) {
		push("ESPC_MODEL_COMMANDS_ABSENT", phaseId);
	} else {
		if (commands.length !== 2) push("ESPC_MODEL_COMMANDS_COUNT", `${phaseId}:${commands.length}`);
		const subcommands = ["verify", "audit"] as const;
		for (let i = 0; i < 2; i++) {
			const sub = subcommands[i]!;
			const cmd = i < commands.length ? asObj(commands[i]) : null;
			if (cmd === null) {
				push("ESPC_MODEL_COMMAND_MALFORMED", `${phaseId}:${sub}`);
				continue;
			}
			const argv = Array.isArray(cmd.argv) ? (cmd.argv as unknown[]) : null;
			const wantArgv: string[] | null = dafnyPath === null ? null : [dafnyPath, sub, expectedModelRel];
			if (wantArgv === null || argv === null || !sameStringArray(argv, wantArgv)) {
				push(
					sub === "verify" ? "ESPC_MODEL_VERIFY_COMMAND_ARGV" : "ESPC_MODEL_AUDIT_COMMAND_ARGV",
					`${phaseId}:${JSON.stringify(argv)}`,
				);
			}
			if (invocationCwd === null || cmd.cwd !== invocationCwd) {
				push("ESPC_MODEL_COMMAND_CWD", `${phaseId}:${sub}`);
			}
			if (cmd.exit !== 0) push("ESPC_MODEL_COMMAND_EXIT", `${phaseId}:${sub}:${String(cmd.exit)}`);
			if (cmd.signal !== null && cmd.signal !== undefined) {
				push("ESPC_MODEL_COMMAND_SIGNAL", `${phaseId}:${sub}:${String(cmd.signal)}`);
			}
		}
	}
	// Legacy single `command` field, if retained, must agree with verify command.
	if (phase.command !== undefined && phase.command !== null) {
		const legacy = asObj(phase.command);
		const first = commands !== null && commands.length > 0 ? asObj(commands[0]) : null;
		const legacyArgv = legacy !== null && Array.isArray(legacy.argv) ? (legacy.argv as unknown[]) : null;
		const firstArgv = first !== null && Array.isArray(first.argv) ? (first.argv as unknown[]) : null;
		if (
			legacy === null ||
			first === null ||
			legacyArgv === null ||
			firstArgv === null ||
			!sameStringArray(legacyArgv, firstArgv.map(String)) ||
			legacy.cwd !== first.cwd ||
			legacy.exit !== first.exit ||
			legacy.signal !== first.signal
		) {
			push("ESPC_MODEL_LEGACY_COMMAND_MISMATCH", phaseId);
		}
	}

	// ---- (b) verify log: independently read + parse -------------------------
	const verifyLogPath = `${invocationRoot}/phases/${phaseId}/${phaseId}.log`;
	const verifyText = options.evidence.readText(verifyLogPath);
	let summary: ReturnType<typeof parseDafnyVerifySummary> | null = null;
	if (verifyText === null) {
		push("ESPC_MODEL_VERIFY_LOG_UNREADABLE", verifyLogPath);
	} else {
		const counts = countDafnyVerifySummaries(verifyText);
		if (counts > 1) push("ESPC_MODEL_VERIFY_LOG_SUMMARY_AMBIGUOUS", `${phaseId}:${counts}`);
		summary = parseDafnyVerifySummary(verifyText);
		if (summary === null) {
			push(counts === 0 ? "ESPC_MODEL_VERIFY_LOG_SUMMARY_ABSENT" : "ESPC_MODEL_VERIFY_LOG_UNPARSEABLE", phaseId);
		} else {
			if (summary.errors !== 0) push("ESPC_MODEL_VERIFY_LOG_ERRORS", `${phaseId}:${summary.errors}`);
			if (summary.timeouts !== 0) push("ESPC_MODEL_VERIFY_LOG_TIMEOUTS", `${phaseId}:${summary.timeouts}`);
			if (summary.verified !== expectedVerified) {
				push("ESPC_MODEL_VERIFY_LOG_COUNT", `${phaseId}:${summary.verified}!=${expectedVerified}`);
			}
		}
	}

	// ---- (c) audit log: independently read + parse --------------------------
	const auditLogPath = `${invocationRoot}/phases/${phaseId}/${phaseId}.audit.log`;
	const auditText = options.evidence.readText(auditLogPath);
	let auditSummary: ReturnType<typeof parseDafnyAuditSummary> | null = null;
	if (auditText === null) {
		push("ESPC_MODEL_AUDIT_LOG_UNREADABLE", auditLogPath);
	} else {
		const counts = countDafnyAuditSummaries(auditText);
		if (counts > 1) push("ESPC_MODEL_AUDIT_LOG_SUMMARY_AMBIGUOUS", `${phaseId}:${counts}`);
		auditSummary = parseDafnyAuditSummary(auditText);
		if (auditSummary === null) {
			push(counts === 0 ? "ESPC_MODEL_AUDIT_LOG_SUMMARY_ABSENT" : "ESPC_MODEL_AUDIT_LOG_UNPARSEABLE", phaseId);
		} else if (auditSummary.findings !== 0) {
			push("ESPC_MODEL_AUDIT_LOG_FINDINGS", `${phaseId}:${auditSummary.findings}`);
		}
	}

	// ---- (d) cross-check parsed logs against the declared `actual` ----------
	if (summary !== null) {
		if (actual.verified !== summary.verified) {
			push("ESPC_MODEL_ACTUAL_VERIFIED_MISMATCH", `${phaseId}:${String(actual.verified)}!=${summary.verified}`);
		}
		if (actual.errors !== summary.errors) {
			push("ESPC_MODEL_ACTUAL_ERRORS_MISMATCH", `${phaseId}:${String(actual.errors)}!=${summary.errors}`);
		}
		if (actual.timeouts !== summary.timeouts) {
			push("ESPC_MODEL_ACTUAL_TIMEOUTS_MISMATCH", `${phaseId}:${String(actual.timeouts)}!=${summary.timeouts}`);
		}
	}
	if (auditSummary !== null && actual.auditFindings !== auditSummary.findings) {
		push("ESPC_MODEL_ACTUAL_AUDIT_MISMATCH", `${phaseId}:${String(actual.auditFindings)}!=${auditSummary.findings}`);
	}
	if (actual.exit !== 0) push("ESPC_MODEL_ACTUAL_EXIT", `${phaseId}:${String(actual.exit)}`);
	if (actual.timedOut !== false) push("ESPC_MODEL_ACTUAL_TIMEOUT", `${phaseId}:${String(actual.timedOut)}`);
	if (actual.auditExit !== 0) push("ESPC_MODEL_ACTUAL_AUDIT_EXIT", `${phaseId}:${String(actual.auditExit)}`);
	if (actual.auditTimedOut !== false) push("ESPC_MODEL_ACTUAL_AUDIT_TIMEOUT", `${phaseId}:${String(actual.auditTimedOut)}`);

	// ---- (e) model hash / source closure ------------------------------------
	const recordedModelSha = recordedInputs[expectedModelRel];
	const claimedModelSha = actual.modelSha256;
	if (!isSha(claimedModelSha)) {
		push("ESPC_MODEL_HASH_ABSENT", phaseId);
	} else if (recordedModelSha === undefined || recordedModelSha !== claimedModelSha) {
		push("ESPC_MODEL_HASH_SOURCE_MISMATCH", `${phaseId}:${String(claimedModelSha)}`);
	}
}

/**
 * ACT-CLINEMM-ESPC-03-C1-C5 (C02) — FAIL-CLOSED protected-custody receiving
 * binding.
 *
 * The campaign runner emits one `frozenCustody` report per protected
 * predecessor manifest root. The predecessor parser did NOT read the field at
 * all, so a synthetic receipt carrying `frozenCustody: []` was accepted
 * (independently reproduced C01). This check makes the report LOAD-BEARING
 * mandatory evidence:
 *
 *   - exactly the four protected roots, with no missing, duplicated or extra
 *     root;
 *   - the anchor commit is the PINNED historical commit for that root (taken
 *     from the authoritative imported map, never from a receipt-supplied
 *     string) and must resolve to a tree;
 *   - the ORIGINAL manifest bytes are read from the anchored commit through the
 *     incumbent Git provenance API, and the receipt's reported `entries` must
 *     equal the row count DERIVED from those bytes;
 *   - the reported failure list must be absent/empty;
 *   - the CURRENT execution commit must retain the immutable manifest bytes.
 */
function manifestDigestRowCount(text: string): number {
	let n = 0;
	for (const rawLine of text.split("\n")) {
		if (rawLine.trim().length > 0) n += 1;
	}
	return n;
}

function validateFrozenCustodyBinding(
	root: Json,
	options: EspcReceiptValidationOptions,
	executionCommit: string | null,
	push: (code: string, detail?: string) => void,
): void {
	const raw = Array.isArray(root.frozenCustody) ? (root.frozenCustody as unknown[]) : null;
	if (raw === null) {
		push("ESPC_FROZEN_CUSTODY_REPORT_ABSENT");
		return;
	}
	const protectedRoots: readonly string[] = ESPC02_FROZEN_CUSTODY_ROOTS;
	if (raw.length !== protectedRoots.length) {
		push("ESPC_FROZEN_CUSTODY_ROOT_COUNT", String(raw.length));
	}
	const seen = new Set<string>();
	for (const entry of raw) {
		const rec = asObj(entry);
		const rootPath = rec !== null ? str(rec.root) : null;
		if (rec === null || rootPath === null) {
			push("ESPC_FROZEN_CUSTODY_RECORD_MALFORMED");
			continue;
		}
		if (!protectedRoots.includes(rootPath)) {
			push("ESPC_FROZEN_CUSTODY_ROOT_UNEXPECTED", rootPath);
			continue;
		}
		if (seen.has(rootPath)) {
			push("ESPC_FROZEN_CUSTODY_ROOT_DUPLICATE", rootPath);
			continue;
		}
		seen.add(rootPath);
		if (!Array.isArray(rec.failures) || (rec.failures as unknown[]).length > 0) {
			push("ESPC_FROZEN_CUSTODY_FAILURES", rootPath);
		}
		const anchorCommit = ESPC02_HISTORICAL_CUSTODY_COMMITS[rootPath];
		if (anchorCommit === undefined) {
			push("ESPC_FROZEN_CUSTODY_ANCHOR_UNPINNED", rootPath);
			continue;
		}
		if (options.provenance.resolveTree(anchorCommit) === null) {
			push("ESPC_FROZEN_CUSTODY_ANCHOR_UNRESOLVABLE", `${rootPath}@${anchorCommit}`);
			continue;
		}
		const manifestPath = `${rootPath}/SHA256SUMS`;
		const anchoredText = options.provenance.readBlobText(anchorCommit, manifestPath);
		if (anchoredText === null) {
			push("ESPC_FROZEN_CUSTODY_MANIFEST_UNRESOLVABLE", `${manifestPath}@${anchorCommit}`);
			continue;
		}
		const derivedRows = manifestDigestRowCount(anchoredText);
		const reportedEntries = num(rec.entries);
		if (reportedEntries === null || reportedEntries !== derivedRows) {
			push("ESPC_FROZEN_CUSTODY_ROW_COUNT", `${rootPath}:${String(rec.entries)}!=${derivedRows}`);
		}
		const anchoredDigest = createHash("sha256").update(anchoredText).digest("hex");
		if (executionCommit !== null) {
			const currentDigest = options.provenance.readBlobSha256(executionCommit, manifestPath);
			if (currentDigest === null) {
				push("ESPC_FROZEN_CUSTODY_CURRENT_MANIFEST_ABSENT", `${manifestPath}@${executionCommit}`);
			} else if (currentDigest !== anchoredDigest) {
				push("ESPC_FROZEN_CUSTODY_MANIFEST_DRIFT", manifestPath);
			}
		}
	}
	for (const required of protectedRoots) {
		if (!seen.has(required)) push("ESPC_FROZEN_CUSTODY_ROOT_MISSING", required);
	}
}

/** Whole parser: returns an incumbent-compatible ParsedBaseline + typed fields. */
export function parseEspcComposedReceipt(
	text: string,
	options: EspcReceiptValidationOptions,
): EspcComposedParseResult {
	let root: Json | null = null;
	try {
		root = asObj(JSON.parse(text));
	} catch {
		return failedParse("ESPC_RECEIPT_PARSE_ERROR");
	}
	if (root === null) return failedParse("ESPC_RECEIPT_NOT_OBJECT");

	const reasons: EspcReceiptReason[] = [];
	const push = (code: string, detail?: string) => reasons.push({ code, detail });
	const recordedInputs: Record<string, string> = {};
	const recordedTools: Record<string, string> = {};
	const recordedPinnedEnv: Record<string, string> = {};
	let artifactCount = 0;

	// ---- 1. Identity / schema / subject / scope -----------------------------
	if (root.schema !== ESPC02_COMPOSED_RECEIPT_SCHEMA) push("ESPC_SCHEMA_UNSUPPORTED", String(root.schema));
	if (root.schemaVersion !== ESPC02_COMPOSED_RECEIPT_SCHEMA_VERSION) {
		push("ESPC_SCHEMA_VERSION_UNSUPPORTED", String(root.schemaVersion));
	}
	if (root.act !== ESPC02_COMPOSED_ACT_ID) push("ESPC_DEFINITION_ACT_MISMATCH", String(root.act));
	if (root.campaignDefinitionAct !== undefined && root.campaignDefinitionAct !== ESPC02_COMPOSED_ACT_ID) {
		push("ESPC_CAMPAIGN_DEFINITION_ACT_MISMATCH", String(root.campaignDefinitionAct));
	}
	const expectedOwner = options.expectedExecutionOwnerAct ?? ESPC02_EXECUTION_OWNER_ACT_ID;
	const executionOwnerAct = str(root.executionOwnerAct);
	if (executionOwnerAct === null) push("ESPC_EXECUTION_OWNER_ACT_MISSING");
	else if (executionOwnerAct !== expectedOwner) {
		push("ESPC_EXECUTION_OWNER_ACT_MISMATCH", executionOwnerAct);
	}
	const subject = asObj(root.subject);
	if (subject === null || subject.id !== ESPC02_COMPOSED_SUBJECT_ID) {
		push("ESPC_SUBJECT_ID_MISMATCH", String(subject?.id));
	}
	if (subject === null || subject.scope !== ESPC02_COMPOSED_SCOPE) {
		push("ESPC_SUBJECT_SCOPE_MISMATCH", String(subject?.scope));
	}
	if (root.acceptedCurrentClaimed !== false) push("ESPC_ACCEPTED_CURRENT_CLAIMED_NOT_FALSE");
	if (root.evidenceLabel !== "SYNTHETIC_REAL") push("ESPC_EVIDENCE_LABEL_UNEXPECTED", String(root.evidenceLabel));
	if (root.productionRuntimeDelta !== "NONE") push("ESPC_PRODUCTION_RUNTIME_DELTA", String(root.productionRuntimeDelta));

	// ---- 2. Invocation / bounded argv / confined invocation root ------------
	const invocation = asObj(root.invocation);
	const argv = invocation !== null && Array.isArray(invocation.argv) ? (invocation.argv as unknown[]) : null;
	const invocationCwd = invocation !== null ? str(invocation.cwd) : null;
	let invocationRoot: string | null = null;
	if (invocation === null) push("ESPC_INVOCATION_MISSING");
	else {
		if (invocation.runner !== "tools/formal-verification/verification/espc02.composed.campaign.ts") {
			push("ESPC_RUNNER_IDENTITY_UNEXPECTED", String(invocation.runner));
		}
		if (
			argv === null ||
			argv.length !== 4 ||
			argv[0] !== "--ref" ||
			typeof argv[1] !== "string" ||
			!COMMIT_RE.test(argv[1]) ||
			argv[2] !== "--out-dir" ||
			typeof argv[3] !== "string"
		) {
			push("ESPC_INVOCATION_ARGV_UNBOUNDED");
		} else {
			const rawOut = argv[3] as string;
			if (rawOut.split("/").includes("..") || !isConfinedRepoPath(".factory/evidence", rawOut)) {
				push("ESPC_INVOCATION_ROOT_UNCONFINED", rawOut);
			} else {
				invocationRoot = rawOut;
			}
		}
	}

	// ---- 3. Execution subject + independent Git provenance -------------------
	const qs = asObj(root.qualifyingSubject);
	const requestedRef = qs !== null ? str(qs.requestedRef) : null;
	const head = qs !== null ? str(qs.head) : null;
	const tree = qs !== null ? str(qs.tree) : null;
	const headAfter = qs !== null ? str(qs.headAfter) : null;
	const treeAfter = qs !== null ? str(qs.treeAfter) : null;
	if (
		requestedRef === null ||
		head === null ||
		tree === null ||
		!COMMIT_RE.test(requestedRef) ||
		!COMMIT_RE.test(head) ||
		!COMMIT_RE.test(tree) ||
		requestedRef !== head ||
		headAfter !== head ||
		treeAfter !== tree
	) {
		push("ESPC_EXECUTION_SUBJECT_INVALID");
	}
	if (qs === null || qs.worktreeCleanBefore !== true || qs.worktreeCleanAfter !== true) {
		push("ESPC_WORKTREE_NOT_CLEAN");
	}
	if (qs !== null && Array.isArray(qs.unexpectedEntries) && qs.unexpectedEntries.length > 0) {
		push("ESPC_UNEXPECTED_WORKTREE_ENTRIES");
	}
	let executionCommit: string | null = head;
	let executionTree: string | null = tree;
	let resolvedTree: string | null = null;
	if (head !== null && COMMIT_RE.test(head)) {
		resolvedTree = options.provenance.resolveTree(head);
		if (resolvedTree === null) {
			push("ESPC_EXECUTION_SUBJECT_UNRESOLVABLE", head);
			executionCommit = null;
			executionTree = null;
		} else if (tree !== null && resolvedTree !== tree) {
			push("ESPC_EXECUTION_TREE_MISMATCH", `${tree}!=${resolvedTree}`);
		}
	}
	if (options.expectedExecutionSubject != null) {
		if (
			head !== options.expectedExecutionSubject.commit ||
			tree !== options.expectedExecutionSubject.tree
		) {
			push("ESPC_EXECUTION_SUBJECT_MISMATCH", `${String(head)}/${String(tree)}`);
		}
	}

	// ---- 4. Toolchain / pinned environment identity --------------------------
	const tc = asObj(root.toolchain);
	const dafny = tc !== null ? asObj(tc.dafny) : null;
	const z3 = tc !== null ? asObj(tc.z3) : null;
	const node = tc !== null ? asObj(tc.node) : null;
	const bun = tc !== null ? asObj(tc.bun) : null;
	const dafnyVersion = dafny !== null ? str(dafny.version) : null;
	const dafnyPath = dafny !== null ? str(dafny.path) : null;
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1: the pinned Node executable that must run
	// both ordered witness invocations.
	const nodePath = node !== null ? str(node.path) : null;
	const z3Version = z3 !== null ? str(z3.version) : null;
	const nodeVersion = node !== null ? str(node.version) : null;
	const bunVersion = bun !== null ? str(bun.version) : null;
	const bunRuntimeVersion = tc !== null ? str(tc.bunRuntimeVersion) : null;
	const flakeLockSha = tc !== null ? tc.flakeLockSha256 : null;
	if (dafnyVersion !== "4.11.0") push("ESPC_TOOLCHAIN_DAFNY", String(dafnyVersion));
	if (z3Version === null || !/4\.16\.0/.test(z3Version)) push("ESPC_TOOLCHAIN_SOLVER", String(z3Version));
	if (nodeVersion !== "v22.22.3") push("ESPC_TOOLCHAIN_NODE", String(nodeVersion));
	if (bunVersion !== "1.4.4") push("ESPC_TOOLCHAIN_BUN", String(bunVersion));
	if (bunRuntimeVersion !== "1.4.4") push("ESPC_TOOLCHAIN_BUN_RUNTIME", String(bunRuntimeVersion));
	if (!isSha(flakeLockSha)) push("ESPC_TOOLCHAIN_FLAKE_LOCK_MISSING");
	else if (flakeLockSha !== PINNED_FLAKE_LOCK_SHA256) push("ESPC_TOOLCHAIN_FLAKE_LOCK_MISMATCH", flakeLockSha);
	if (dafnyVersion !== null) recordedTools.dafny = dafnyVersion;
	if (z3Version !== null) {
		const v = /(\d+\.\d+\.\d+)/.exec(z3Version);
		if (v !== null) recordedTools.solver_version = v[1]!;
		recordedTools.solver_kind = "z3";
		if (typeof z3?.path === "string") recordedTools.z3_path = z3.path;
	}
	if (nodeVersion !== null) recordedTools.node = nodeVersion;
	recordedPinnedEnv.flake_lock_sha256 = typeof flakeLockSha === "string" ? flakeLockSha : "";
	// Derive nixpkgs rev from the EXECUTION subject's flake.lock (independent git
	// object) and require its digest to equal the receipt-recorded lock digest.
	if (executionCommit !== null) {
		const lockText = options.provenance.readBlobText(executionCommit, "tools/formal-verification/flake.lock");
		if (lockText === null) {
			push("ESPC_EXECUTION_FLAKE_LOCK_UNRESOLVABLE");
		} else {
			const lockSha = createHash("sha256").update(lockText).digest("hex");
			if (lockSha !== flakeLockSha) push("ESPC_EXECUTION_FLAKE_LOCK_DIGEST_MISMATCH", lockSha);
			const rev = parseFlakeLockNixpkgsRev(lockText);
			if (rev === null) push("ESPC_EXECUTION_NIXPKGS_REV_ABSENT");
			else recordedPinnedEnv.nixpkgs_rev = rev;
		}
	}

	// ---- 5. Source-input closure before/after -------------------------------
	const src = asObj(root.sourceInputs);
	const srcBefore = src !== null && Array.isArray(src.before) ? (src.before as Json[]) : null;
	const srcAfter = src !== null && Array.isArray(src.after) ? (src.after as Json[]) : null;
	const srcDrift = src !== null && Array.isArray(src.drift) ? (src.drift as unknown[]) : null;
	const srcFailures = src !== null && Array.isArray(src.failures) ? (src.failures as unknown[]) : null;
	if (srcBefore === null || srcAfter === null) push("ESPC_SOURCE_INPUTS_ABSENT");
	if (srcDrift === null || srcDrift.length > 0) push("ESPC_SOURCE_DRIFT_NONEMPTY");
	if (srcFailures === null || srcFailures.length > 0) push("ESPC_SOURCE_FAILURES_NONEMPTY");
	if (srcBefore !== null && srcAfter !== null) {
		const beforeMap = new Map<string, string>();
		for (const raw of srcBefore) {
			const e = asObj(raw);
			const p = e !== null ? str(e.path) : null;
			if (e === null || p === null || !isSha(e.sha256)) {
				push("ESPC_SOURCE_INPUT_MALFORMED");
				continue;
			}
			if (beforeMap.has(p)) push("ESPC_SOURCE_INPUT_DUPLICATE", p);
			beforeMap.set(p, e.sha256 as string);
			recordedInputs[p] = e.sha256 as string;
		}
		const afterMap = new Map<string, string>();
		for (const raw of srcAfter) {
			const e = asObj(raw);
			const p = e !== null ? str(e.path) : null;
			if (e === null || p === null || !isSha(e.sha256)) {
				push("ESPC_SOURCE_INPUT_MALFORMED_AFTER");
				continue;
			}
			if (afterMap.has(p)) push("ESPC_SOURCE_INPUT_DUPLICATE_AFTER", p);
			afterMap.set(p, e.sha256 as string);
		}
		for (const [p, sha] of beforeMap) {
			if (afterMap.get(p) !== sha) push("ESPC_SOURCE_BEFORE_AFTER_DIVERGENCE", p);
		}
		for (const p of afterMap.keys()) if (!beforeMap.has(p)) push("ESPC_SOURCE_AFTER_EXTRA", p);
		const rosterSet = new Set(ESPC02_ROSTER_PATHS);
		for (const p of rosterSet) if (!beforeMap.has(p)) push("ESPC_SOURCE_ROSTER_ENTRY_MISSING", p);
		for (const p of beforeMap.keys()) if (!rosterSet.has(p)) push("ESPC_SOURCE_UNRECORDED_EXTRA", p);
	}

	// ---- 6. Required phases + independently DERIVED final verdict -----------
	const phasesRaw = Array.isArray(root.phases) ? (root.phases as Json[]) : null;
	if (phasesRaw === null) push("ESPC_PHASES_ABSENT");
	else {
		let aggregationStatus: "PASS" | "FAIL" = "FAIL";
		try {
			const aggregation = aggregateComposedQualification(phasesRaw as unknown as ComposedPhaseResult[]);
			aggregationStatus = aggregation.status;
			for (const r of aggregation.reasons) push("ESPC_AGGREGATION", r);
		} catch {
			push("ESPC_PHASES_MALFORMED");
		}
		if (aggregationStatus !== "PASS") push("ESPC_DERIVED_AGGREGATION_NOT_PASS");
		const expectedCounts: Readonly<Record<string, number>> = {
			F08_CORRESPONDENCE: 3,
			// ACT-CLINEMM-ESPC-03-C1-C11 — F02: two ordered commands (verify, audit).
			PARENT_MODEL: 2,
			F02_MODEL: 2,
			F08_MODEL: 2,
			// ACT-CLINEMM-ESPC-03-C1-C14 — W1: two ordered witness invocations
			// (16 shared cases + 77 measured R23 apps/vscode cases).
			SHARED_WITNESSES: 2,
		};
		for (const phaseId of ESPC02_COMPOSED_PHASE_ROSTER) {
			const matches = phasesRaw.filter((p) => asObj(p)?.phaseId === phaseId);
			if (matches.length !== 1) continue;
			const phase = asObj(matches[0]!)!;
			const expectedCount = expectedCounts[phaseId] ?? 1;
			if (phase.executionCount !== expectedCount) push("ESPC_PHASE_EXECUTION_COUNT", `${phaseId}:${String(phase.executionCount)}`);
			const actual = asObj(phase.actual) ?? {};
			if (phaseId === "PARENT_MODEL" || phaseId === "F02_MODEL" || phaseId === "F08_MODEL") {
				const want = EXPECTED_MODEL_VERIFIED[phaseId];
				if (actual.verified !== want) push("ESPC_MODEL_VERIFIED_COUNT", `${phaseId}:${String(actual.verified)}`);
				if (actual.errors !== 0) push("ESPC_MODEL_ERRORS", `${phaseId}:${String(actual.errors)}`);
				if (actual.timeouts !== 0) push("ESPC_MODEL_TIMEOUTS", `${phaseId}:${String(actual.timeouts)}`);
				// ACT-CLINEMM-ESPC-03-C1-C11 — F02: fresh zero-finding audit is
				// load-bearing mandatory evidence (exit 0 alone is insufficient).
				if (actual.auditFindings !== 0) push("ESPC_MODEL_AUDIT_FINDINGS", `${phaseId}:${String(actual.auditFindings)}`);
				if (actual.auditExit !== 0) push("ESPC_MODEL_AUDIT_EXIT", `${phaseId}:${String(actual.auditExit)}`);
				// ACT-CLINEMM-ESPC-03-C1-C12 — W1 receiving integrity: independently
				// parse the actual verify/audit log bytes and bind the ordered command
				// pair + model hash/source closure. Refuses A1/A2/A3.
				if (invocationRoot !== null) {
					validateModelPhaseReceiving(
						phaseId,
						phase,
						options,
						invocationRoot,
						invocationCwd,
						dafnyPath,
						recordedInputs,
						push,
					);
				}
			} else if (phaseId === "F02_CORRESPONDENCE") {
				if (actual.allMatch !== true) push("ESPC_F02_ACTUAL_ALLMATCH");
				const rows = asObj(actual.rows) ?? {};
				for (const q of F02_H_ROWS) if (rows[q] !== "MATCH") push("ESPC_F02_ACTUAL_ROW", q);
			} else if (phaseId === "PARENT_CORRESPONDENCE") {
				if (actual.ok !== true) push("ESPC_PARENT_ACTUAL_OK");
				const rows = asObj(actual.rows) ?? {};
				for (const q of PARENT_Q_ROWS) if (rows[q] !== "MATCH") push("ESPC_PARENT_ACTUAL_ROW", q);
			} else if (phaseId === "SHARED_WITNESSES") {
				if (actual.passedTests !== 16) push("ESPC_SHARED_ACTUAL_PASSED", String(actual.passedTests));
				// ACT-CLINEMM-ESPC-03-C1-C14 — W1: the second ordered witness is
				// load-bearing; a shared-only `actual` is incomplete evidence.
				const r23Actual = asObj(actual.r23) ?? {};
				if (r23Actual.passedTests !== R23_TOTAL_CASES) {
					push("ESPC_SHARED_R23_ACTUAL_PASSED", String(r23Actual.passedTests));
				}
				// Ordered two-invocation command binding.
				if (invocationRoot !== null) {
					validateSharedWitnessCommands(
						phase,
						invocationRoot,
						invocationCwd,
						nodePath,
						push,
					);
				}
			} else if (phaseId === "F08_CORRESPONDENCE") {
				const esr = asObj(actual.esr) ?? {};
				const host = asObj(actual.host) ?? {};
				const corr = asObj(actual.correspondence) ?? {};
				if (esr.passedTests !== 12) push("ESPC_ESR_ACTUAL_PASSED", String(esr.passedTests));
				if (host.passedTests !== 11) push("ESPC_HOST_ACTUAL_PASSED", String(host.passedTests));
				if (corr.allMatch !== true) push("ESPC_F08_T_ACTUAL_ALLMATCH");
				const rows = asObj(corr.rows) ?? {};
				for (const t of F08_T_ROWS) if (rows[t] !== "MATCH") push("ESPC_F08_T_ACTUAL_ROW", t);
			} else if (phaseId === "PARENT_ADVERSE" || phaseId === "CHILD_ADVERSE") {
				if (actual.allFailedAsIntended !== true) push("ESPC_ADVERSE_ACTUAL_ALLFAILED", phaseId);
				const mutants = Array.isArray(actual.mutants) ? (actual.mutants as Json[]) : [];
				const want = phaseId === "PARENT_ADVERSE" ? PARENT_MUTANT_IDS.length : CHILD_MUTANT_IDS.length;
				if (mutants.length !== want) push("ESPC_ADVERSE_ACTUAL_POPULATION", phaseId);
				for (const m of mutants) {
					if (m.failedAsIntended !== true) push("ESPC_ADVERSE_ACTUAL_NOT_REJECTED", `${phaseId}:${String(m.id)}`);
					if (m.dafnyExit !== DAFNY_VERIFICATION_ERROR_EXIT) push("ESPC_ADVERSE_ACTUAL_NONSEMANTIC_EXIT", `${phaseId}:${String(m.id)}`);
				}
			}
		}
	}
	const finalQ = asObj(root.finalComposedQualification);
	if (finalQ === null) push("ESPC_FINAL_VERDICT_ABSENT");
	else {
		if (finalQ.phaseId !== ESPC02_FINAL_PHASE_ID) push("ESPC_FINAL_PHASE_ID");
		if (finalQ.status !== "PASS") push("ESPC_FINAL_STATUS_NOT_PASS");
		if (finalQ.suppliedByUser !== false) push("ESPC_FINAL_SUPPLIED_BY_USER");
		const derived = Array.isArray(finalQ.derivedFrom) ? (finalQ.derivedFrom as unknown[]) : [];
		if (!sameStringArray(derived, ESPC02_COMPOSED_PHASE_ROSTER)) push("ESPC_FINAL_DERIVED_FROM");
		const req = Array.isArray(finalQ.requiredPhases) ? (finalQ.requiredPhases as unknown[]) : [];
		if (!sameStringArray(req, ESPC02_COMPOSED_PHASE_ROSTER)) push("ESPC_FINAL_REQUIRED_PHASES");
		const included = Array.isArray(finalQ.includedPhases) ? (finalQ.includedPhases as unknown[]) : [];
		const incSet = new Set(included.map(String));
		for (const id of ESPC02_COMPOSED_PHASE_ROSTER) if (!incSet.has(id)) push("ESPC_FINAL_INCLUDED_PHASE_MISSING", id);
		const fr = Array.isArray(finalQ.reasons) ? (finalQ.reasons as unknown[]) : [];
		if (fr.length > 0) push("ESPC_FINAL_REASONS_NONEMPTY");
	}
	if (root.verdict !== "COMPOSED_PASS") push("ESPC_VERDICT_NOT_COMPOSED_PASS", String(root.verdict));
	const pf = Array.isArray(root.preflightFailures) ? (root.preflightFailures as unknown[]) : null;
	if (pf === null || pf.length > 0) push("ESPC_PREFLIGHT_FAILURES_NONEMPTY");

	// ---- 6b. FAIL-CLOSED protected-custody receiving binding (C02) ----------
	validateFrozenCustodyBinding(root, options, executionCommit, push);

	// ---- 7. Required artifact population, bytes, confinement & semantics -----
	if (phasesRaw !== null && invocationRoot !== null) {
		const globalPaths = new Set<string>();
		for (const phaseId of ESPC02_COMPOSED_PHASE_ROSTER) {
			const matches = phasesRaw.filter((p) => asObj(p)?.phaseId === phaseId);
			if (matches.length !== 1) continue;
			const phase = asObj(matches[0]!)!;
			const artifacts = Array.isArray(phase.artifacts) ? (phase.artifacts as Json[]) : [];
			const expectedFiles = ESPC02_PHASE_ARTIFACT_FILES[phaseId];
			const expectedPaths = new Set(
				expectedFiles.map((f) => `${invocationRoot}/phases/${phaseId}/${f}`),
			);
			const seenPaths = new Set<string>();
			const artifactJson: Record<string, Json> = {};
			for (const raw of artifacts) {
				const a = asObj(raw);
				const p = a !== null ? str(a.path) : null;
				const sha = a !== null ? a.sha256 : null;
				if (a === null || p === null || !isSha(sha)) {
					push("ESPC_ARTIFACT_MALFORMED", `${phaseId}`);
					continue;
				}
				if (!isConfinedRepoPath(invocationRoot, p) || p.split("/").includes("..")) {
					push("ESPC_ARTIFACT_UNCONFINED", p);
					continue;
				}
				if (!expectedPaths.has(p)) push("ESPC_ARTIFACT_UNEXPECTED", p);
				if (seenPaths.has(p) || globalPaths.has(p)) push("ESPC_ARTIFACT_DUPLICATE_PATH", p);
				seenPaths.add(p);
				globalPaths.add(p);
				const observedSha = options.evidence.sha256(p);
				if (observedSha === null) {
					push("ESPC_ARTIFACT_UNREADABLE", p);
				} else if (observedSha !== sha) {
					push("ESPC_ARTIFACT_DIGEST_MISMATCH", p);
				}
				artifactCount += 1;
				const fileName = p.slice(`${invocationRoot}/phases/${phaseId}/`.length);
				if (p.endsWith(".json")) {
					const textVal = options.evidence.readText(p);
					if (textVal === null) {
						push("ESPC_ARTIFACT_JSON_UNREADABLE", p);
					} else {
						try {
							const parsed = asObj(JSON.parse(textVal));
							if (parsed === null) push("ESPC_ARTIFACT_JSON_NOT_OBJECT", p);
							else artifactJson[fileName] = parsed;
						} catch {
							push("ESPC_ARTIFACT_JSON_MALFORMED", p);
						}
					}
				}
			}
			for (const want of expectedPaths) {
				if (!seenPaths.has(want)) push("ESPC_ARTIFACT_MISSING", want);
			}
			validateArtifactSemantics(phaseId, artifactJson, reasons, {
				executionCommit,
				executionTree,
				recordedInputs,
			});
		}
	} else if (phasesRaw !== null && invocationRoot === null) {
		push("ESPC_ARTIFACT_ROOT_UNCONFINED");
	}

	return {
		parseError: null,
		acceptanceValid: reasons.length === 0,
		acceptanceReasons: reasons,
		recordedInputs,
		recordedTools,
		recordedPinnedEnv,
		recordedSchemaVersion: str(root.schemaVersion),
		recordedToolPath: recordedTools.z3_path ?? null,
		scopeExclusions: [],
		executionCommit,
		executionTree,
		invocationRoot,
		artifactCount,
		executionOwnerAct,
	};
}

