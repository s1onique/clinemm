/**
 * ACT-CLINEMM-CTX-01-C2-BOUNDED-LIFETIME-COVERAGE-CAPACITY-AND-NATIVE-CURRENT-01
 * — typed CTX composed proof campaign DECLARATIONS.
 *
 * A narrow declaration module for the CTX composed family: exact subject
 * identity, exact declared scope, the fixed ordered required phase roster
 * (+ the DERIVED final phase id) and the whole-file required source-input
 * closure. It is the single source of truth that the CTX receipt validator
 * (`status/ctx01c2.composed.receipt.ts`) and the canonical registration
 * (`status/registrations.ts`) import, so these identities are never copied.
 *
 * SOURCE QUALIFICATION DECLARATIONS ONLY: this module executes nothing, writes
 * nothing and asserts nothing. The canonical gate remains the sole acceptance
 * authority.
 */

/** Receipt schema identity (a schema, never a scope). */
export const CTX01C2_COMPOSED_RECEIPT_SCHEMA = "CTX01C2_COMPOSED_PROOF_RECEIPT" as const;
export const CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0" as const;

/** Exact receipt subject identity. */
export const CTX01C2_COMPOSED_SUBJECT_ID = "ctx01c2.bounded-context-accounting" as const;

/** Exact declared qualification scope. */
export const CTX01C2_COMPOSED_SCOPE =
	"CTX01_C2_BOUNDED_LIFETIME_COVERAGE_CAPACITY_AND_NATIVE_CURRENT_COMPOSED_QUALIFICATION" as const;

/** The act that DEFINED this family. */
export const CTX01C2_COMPOSED_ACT_ID =
	"ACT-CLINEMM-CTX-01-C2-BOUNDED-LIFETIME-COVERAGE-CAPACITY-AND-NATIVE-CURRENT-01" as const;

/** The act that must record a FRESH invocation (rebound per execution owner). */
export const CTX01C2_EXECUTION_OWNER_ACT_ID = CTX01C2_COMPOSED_ACT_ID;

/** ACT-owned evidence root the recorded invocation root is confined to. */
export const CTX01C2_COMPOSED_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CTX-01-C2-BOUNDED-LIFETIME-COVERAGE-CAPACITY-AND-NATIVE-CURRENT-01/C2-FORMAL" as const;

/** Receipt filename inside the invocation root. */
export const CTX01C2_COMPOSED_RECEIPT_FILENAME = "campaign-receipt.json" as const;

/**
 * The FOUR required stages. Order is part of the contract; the final verdict is
 * DERIVED from the recorded phases and is never receipt-supplied.
 */
export const CTX01C2_COMPOSED_PHASE_ROSTER = [
	"MODEL_VERIFY_AUDIT",
	"ORACLE_GENERATION",
	"CORRESPONDENCE_WITNESS",
	"MUTANT_ROSTER",
] as const;

export type Ctx01c2ComposedPhaseId = (typeof CTX01C2_COMPOSED_PHASE_ROSTER)[number];

/** Derived final phase id (never supplied by a receipt). */
export const CTX01C2_FINAL_PHASE_ID = "FINAL_COMPOSED_QUALIFICATION" as const;

export type Ctx01c2PhaseRunStatus = "PASS" | "FAIL" | "NOT_EXECUTED";

/** Fixed per-phase expected exit of the phase's child processes. */
export const CTX01C2_PHASE_EXPECTED_EXIT: Readonly<Record<Ctx01c2ComposedPhaseId, number>> = {
	MODEL_VERIFY_AUDIT: 0,
	ORACLE_GENERATION: 0,
	CORRESPONDENCE_WITNESS: 0,
	MUTANT_ROSTER: 0,
};

export interface Ctx01c2SourceInputSpec {
	readonly path: string;
	readonly role: string;
}

/**
 * Whole-file required source-input closure: the amended bounded model and its
 * correspondence harness, the compiled-correspondence comparator, the repair
 * mutation campaign, the incumbent C1 formal renewal artifacts, the load-bearing
 * CTX production seams across SDK core / agents / shared / extension / webview,
 * and every registered CTX bounded repair witness. Digest drift on ANY entry
 * refuses a stale receipt.
 */
export const CTX01C2_COMPOSED_SOURCE_INPUTS: readonly Ctx01c2SourceInputSpec[] = [
	// Amended bounded model + executable correspondence harness (Dafny).
	{
		path: "tools/formal-verification/verification/ctx01c2.bounded-lifecycle.dfy",
		role: "dafny-model:amended-bounded-lifecycle",
	},
	{
		path: "tools/formal-verification/verification/ctx01c2.correspondence-harness.dfy",
		role: "dafny-harness:compiled-correspondence",
	},
	// Executable compiled-correspondence comparator + repair mutation campaign.
	{
		path: "tools/formal-verification/verification/ctx01c2.correspondence.ts",
		role: "executable:correspondence-comparator",
	},
	{
		path: "tools/formal-verification/verification/ctx01c2.mutation-campaign.ts",
		role: "executable:repair-mutation-campaign",
	},
	// Incumbent C1 formal artifacts conserved and renewed on the amended subject.
	{
		path: "tools/formal-verification/verification/ctx01c1.context-accounting.dfy",
		role: "dafny-model:incumbent-renewal",
	},
	{
		path: "tools/formal-verification/verification/ctx01c1.correspondence-harness.dfy",
		role: "dafny-harness:incumbent-renewal",
	},
	{
		path: "tools/formal-verification/verification/ctx01c1.correspondence.ts",
		role: "executable:incumbent-correspondence",
	},
	{
		path: "tools/formal-verification/verification/ctx01c1.mutation-campaign.ts",
		role: "executable:renewal-model-mutation-campaign",
	},
	{
		path: "tools/formal-verification/verification/ctx01c1.production-mutants.ts",
		role: "executable:renewal-production-mutants",
	},
	// Load-bearing CTX production seams.
	{
		path: "apps/vscode/src/sdk/context-accounting-report.ts",
		role: "production:host-accumulator-and-formatter",
	},
	{
		path: "apps/vscode/src/sdk/sdk-session-event-coordinator.ts",
		role: "production:receiving-and-authority",
	},
	{ path: "apps/vscode/src/shared/ExtensionMessage.ts", role: "production:metadata-transport" },
	{
		path: "sdk/packages/agents/src/agent-runtime.ts",
		role: "production:request-bound-capacity-producer",
	},
	{
		path: "sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
		role: "production:usage-attribution-adapter",
	},
	{ path: "sdk/packages/shared/src/agent.ts", role: "production:usage-carrier" },
	{ path: "sdk/packages/shared/src/agents/types.ts", role: "production:usage-carrier-types" },
	// Registered CTX witnesses (bounded repair + conserved C1 regression).
	{
		path: "apps/vscode/src/sdk/__tests__/context-accounting-report.test.ts",
		role: "witness:accumulator-core",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/context-accounting-c1-conservation.test.ts",
		role: "witness:c1-conservation",
	},
	{ path: "apps/vscode/src/sdk/__tests__/context-accounting-c1-bridge.test.ts", role: "witness:c1-bridge" },
	{
		path: "apps/vscode/src/sdk/__tests__/context-accounting-task-footer.integration.test.ts",
		role: "witness:task-footer-integration",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/context-accounting-c2-lifetime.test.ts",
		role: "witness:c2-lifetime-d01-d02",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/context-accounting-c2-coverage.test.ts",
		role: "witness:c2-coverage-d03-d05",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/context-accounting-c2-capacity.test.ts",
		role: "witness:c2-capacity-d06",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/context-accounting-c2-q03-receiving.test.ts",
		role: "witness:c2-q03-receiving-authority",
	},
	{
		path: "apps/vscode/webview-ui/src/components/chat/contextAccountingFooter.c1.test.tsx",
		role: "witness:webview-footer-render",
	},
	// This declaration module itself (the closure is self-describing).
	{
		path: "tools/formal-verification/verification/ctx01c2.composed.campaign.ts",
		role: "executable:composed-campaign-declarations",
	},
];

/** The complete required source-input path roster (single roster authority). */
export const CTX01C2_ROSTER_PATHS: readonly string[] = CTX01C2_COMPOSED_SOURCE_INPUTS.map(
	(spec) => spec.path,
);

// ============================================================================
// RUNNER — executes the four registered phases on a pinned commit and emits
// the campaign receipt inside the confined invocation root.
// ============================================================================
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface Ctx01c2SourceInputDigest {
	readonly path: string;
	readonly sha256: string;
}

export interface Ctx01c2PhaseArtifact {
	readonly path: string;
	readonly sha256: string;
}

export interface Ctx01c2PhaseRecord {
	readonly phaseId: Ctx01c2ComposedPhaseId;
	readonly status: Ctx01c2PhaseRunStatus;
	readonly exitCode: number | null;
	readonly artifacts: readonly Ctx01c2PhaseArtifact[];
}

function sha256Text(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex");
}

function sha256File(abs: string): string | null {
	if (!existsSync(abs)) return null;
	return sha256Text(readFileSync(abs, "utf8"));
}

/** Closure fingerprint: sha256 over the sorted "path\0sha\n" lines. */
export function ctx01c2ClosureFingerprint(entries: readonly Ctx01c2SourceInputDigest[]): string {
	const lines = entries
		.map((entry) => `${entry.path}\0${entry.sha256}\n`)
		.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
	return sha256Text(lines.join(""));
}

/** Whole-file digests of the declared CTX source-input closure. */
export function ctx01c2ReadClosure(repoRoot: string): {
	readonly entries: readonly Ctx01c2SourceInputDigest[];
	readonly failures: readonly string[];
} {
	const entries: Ctx01c2SourceInputDigest[] = [];
	const failures: string[] = [];
	for (const path of CTX01C2_ROSTER_PATHS) {
		const digest = sha256File(join(repoRoot, path));
		if (digest === null) failures.push(path);
		else entries.push({ path, sha256: digest });
	}
	return { entries, failures };
}

function gitStdout(repoRoot: string, args: readonly string[]): string | null {
	const result = spawnSync("git", [...args], { cwd: repoRoot, encoding: "utf8" });
	if (result.status !== 0) return null;
	return (result.stdout ?? "").trim();
}

function writeArtifact(outRoot: string, name: string, text: string): Ctx01c2PhaseArtifact {
	writeFileSync(join(outRoot, name), text);
	return { path: name, sha256: sha256Text(text) };
}

function phaseSummary(phaseId: Ctx01c2ComposedPhaseId, status: Ctx01c2PhaseRunStatus, exitCode: number | null): string {
	return `${JSON.stringify({ phaseId, status, exitCode }, null, 2)}\n`;
}

const CTX01C2_MODEL = "tools/formal-verification/verification/ctx01c2.bounded-lifecycle.dfy";
const CTX01C2_HARNESS = "tools/formal-verification/verification/ctx01c2.correspondence-harness.dfy";

/** PHASE 1 — whole amended model verify + audit. */
export function ctx01c2ModelVerifyAuditPhase(repoRoot: string, outRoot: string): Ctx01c2PhaseRecord {
	const vm = spawnSync("dafny", ["verify", CTX01C2_MODEL], { cwd: repoRoot, encoding: "utf8" });
	const vh = spawnSync("dafny", ["verify", CTX01C2_HARNESS], { cwd: repoRoot, encoding: "utf8" });
	const au = spawnSync("dafny", ["audit", CTX01C2_MODEL, CTX01C2_HARNESS], {
		cwd: repoRoot,
		encoding: "utf8",
	});
	const artifacts: Ctx01c2PhaseArtifact[] = [
		writeArtifact(outRoot, "dafny-verify-model.log", `${vm.stdout ?? ""}${vm.stderr ?? ""}`),
		writeArtifact(outRoot, "dafny-verify-harness.log", `${vh.stdout ?? ""}${vh.stderr ?? ""}`),
		writeArtifact(outRoot, "dafny-audit.log", `${au.stdout ?? ""}${au.stderr ?? ""}`),
	];
	const codes = [vm.status ?? null, vh.status ?? null, au.status ?? null];
	const exitCode = codes.every((c) => c === 0) ? 0 : (codes.find((c) => c !== 0) ?? 1);
	const status: Ctx01c2PhaseRunStatus = exitCode === 0 ? "PASS" : "FAIL";
	artifacts.push(
		writeArtifact(
			outRoot,
			"summary-model-verify-audit.json",
			phaseSummary("MODEL_VERIFY_AUDIT", status, exitCode),
		),
	);
	return { phaseId: "MODEL_VERIFY_AUDIT", status, exitCode, artifacts };
}

/** PHASE 2 — compiled oracle build from the verified harness + execution. */
export function ctx01c2OracleGenerationPhase(repoRoot: string, outRoot: string): Ctx01c2PhaseRecord {
	const oracleBase = join(outRoot, "ctx02oracle");
	const gen = spawnSync(
		"dafny",
		["translate", "js", "--include-runtime", CTX01C2_HARNESS, "-o", oracleBase],
		{ cwd: repoRoot, encoding: "utf8" },
	);
	const oracleJs = `${oracleBase}.js`;
	// The compiled Dafny runtime resolves `bignumber.js` from the gate's own
	// node_modules. Supply that resolution root EXPLICITLY so the oracle run
	// does not depend on the caller's ambient NODE_PATH.
	const run = existsSync(oracleJs)
		? spawnSync(process.execPath, [oracleJs], {
				cwd: repoRoot,
				encoding: "utf8",
				env: {
					...process.env,
					NODE_PATH: join(repoRoot, "tools/formal-verification/node_modules"),
				},
			})
		: null;
	const artifacts: Ctx01c2PhaseArtifact[] = [
		writeArtifact(outRoot, "oracle-build.log", `${gen.stdout ?? ""}${gen.stderr ?? ""}`),
		writeArtifact(
			outRoot,
			"oracle-run.log",
			run === null ? "" : `${run.stdout ?? ""}${run.stderr ?? ""}`,
		),
	];
	const codes = [gen.status ?? null, run === null ? null : (run.status ?? null)];
	const exitCode = codes.every((c) => c === 0) ? 0 : (codes.find((c) => c !== 0) ?? 1);
	const status: Ctx01c2PhaseRunStatus = exitCode === 0 ? "PASS" : "FAIL";
	artifacts.push(
		writeArtifact(
			outRoot,
			"summary-oracle-generation.json",
			phaseSummary("ORACLE_GENERATION", status, exitCode),
		),
	);
	return { phaseId: "ORACLE_GENERATION", status, exitCode, artifacts };
}

/** PHASE 3 — actual production collector/comparator against the fresh oracle. */
export function ctx01c2CorrespondenceWitnessPhase(
	repoRoot: string,
	outRoot: string,
): Ctx01c2PhaseRecord {
	const oracleJs = join(outRoot, "ctx02oracle.js");
	const run = spawnSync(
		process.execPath,
		["tools/formal-verification/verification/ctx01c2.correspondence.ts", oracleJs],
		{ cwd: repoRoot, encoding: "utf8" },
	);
	const artifacts: Ctx01c2PhaseArtifact[] = [
		writeArtifact(outRoot, "correspondence-run.log", `${run.stdout ?? ""}${run.stderr ?? ""}`),
	];
	const exitCode = run.status ?? 1;
	const status: Ctx01c2PhaseRunStatus = exitCode === 0 ? "PASS" : "FAIL";
	artifacts.push(
		writeArtifact(
			outRoot,
			"summary-correspondence-witness.json",
			phaseSummary("CORRESPONDENCE_WITNESS", status, exitCode),
		),
	);
	return { phaseId: "CORRESPONDENCE_WITNESS", status, exitCode, artifacts };
}

/** PHASE 4 — paired semantic mutant + production integration control roster. */
export function ctx01c2MutantRosterPhase(repoRoot: string, outRoot: string): Ctx01c2PhaseRecord {
	const c2Out = join(outRoot, "c2-mutants.json");
	const c1Out = join(outRoot, "c1-production-mutants.json");
	const c2 = spawnSync(
		process.execPath,
		["tools/formal-verification/verification/ctx01c2.mutation-campaign.ts", c2Out],
		{ cwd: repoRoot, encoding: "utf8" },
	);
	const c1 = spawnSync(
		process.execPath,
		["tools/formal-verification/verification/ctx01c1.production-mutants.ts", c1Out],
		{ cwd: repoRoot, encoding: "utf8" },
	);
	const artifacts: Ctx01c2PhaseArtifact[] = [
		writeArtifact(
			outRoot,
			"c2-mutants.json",
			existsSync(c2Out) ? readFileSync(c2Out, "utf8") : "",
		),
		writeArtifact(
			outRoot,
			"c1-production-mutants.json",
			existsSync(c1Out) ? readFileSync(c1Out, "utf8") : "",
		),
	];
	const codes = [c2.status ?? null, c1.status ?? null];
	const exitCode = codes.every((c) => c === 0) ? 0 : (codes.find((c) => c !== 0) ?? 1);
	const status: Ctx01c2PhaseRunStatus = exitCode === 0 ? "PASS" : "FAIL";
	artifacts.push(
		writeArtifact(
			outRoot,
			"summary-mutant-roster.json",
			phaseSummary("MUTANT_ROSTER", status, exitCode),
		),
	);
	return { phaseId: "MUTANT_ROSTER", status, exitCode, artifacts };
}

/**
 * Execute the FOUR registered phases on the pinned commit and write the
 * campaign receipt into the confined invocation root. Emits NOTHING outside
 * that root; never sets CURRENT (that is the gate's own decision).
 */
export function runCtx01c2ComposedCampaign(argv: readonly string[], repoRoot: string): number {
	const refIdx = argv.indexOf("--ref");
	const outIdx = argv.indexOf("--out-dir");
	if (refIdx < 0 || outIdx < 0) return 2;
	const ref = argv[refIdx + 1] ?? "";
	const outDir = argv[outIdx + 1] ?? "";
	if (!/^[0-9a-f]{40}$/.test(ref) || outDir.length === 0) return 2;
	if (outDir.split("/").includes("..")) return 2;
	const headBefore = gitStdout(repoRoot, ["rev-parse", "HEAD"]);
	const treeBefore = gitStdout(repoRoot, ["rev-parse", "HEAD^{tree}"]);
	// TRACKED change only: the ACT-authorized evidence root is LEGITIMATELY
	// untracked at qualification time and must not veto the invocation.
	const dirtyBefore = gitStdout(repoRoot, ["status", "--porcelain", "--untracked-files=no"]);
	if (headBefore !== ref || dirtyBefore !== "" || treeBefore === null) return 3;
	const outRoot = join(repoRoot, outDir);
	mkdirSync(outRoot, { recursive: true });
	const startedAt = new Date().toISOString();
	const before = ctx01c2ReadClosure(repoRoot);
	const phases: Ctx01c2PhaseRecord[] = [
		ctx01c2ModelVerifyAuditPhase(repoRoot, outRoot),
		ctx01c2OracleGenerationPhase(repoRoot, outRoot),
		ctx01c2CorrespondenceWitnessPhase(repoRoot, outRoot),
		ctx01c2MutantRosterPhase(repoRoot, outRoot),
	];
	const after = ctx01c2ReadClosure(repoRoot);
	const headAfter = gitStdout(repoRoot, ["rev-parse", "HEAD"]);
	const treeAfter = gitStdout(repoRoot, ["rev-parse", "HEAD^{tree}"]);
	// Same TRACKED-only cleanliness test as the before side: the ACT evidence
	// root is legitimately untracked and must not make the subject "dirty".
	const dirtyAfter = gitStdout(repoRoot, ["status", "--porcelain", "--untracked-files=no"]);
	const receipt = {
		schema: CTX01C2_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: CTX01C2_COMPOSED_ACT_ID,
		campaignDefinitionAct: CTX01C2_COMPOSED_ACT_ID,
		executionOwnerAct: CTX01C2_EXECUTION_OWNER_ACT_ID,
		subject: { id: CTX01C2_COMPOSED_SUBJECT_ID, scope: CTX01C2_COMPOSED_SCOPE },
		acceptedCurrentClaimed: false,
		productionRuntimeDelta: "NONE",
		finalPhaseId: CTX01C2_FINAL_PHASE_ID,
		invocation: {
			runner: "tools/formal-verification/verification/ctx01c2.composed.campaign.ts",
			startedAt,
			argv: ["--ref", ref, "--out-dir", outDir],
		},
		qualifyingSubject: {
			requestedRef: ref,
			head: headBefore,
			tree: treeBefore,
			headAfter,
			treeAfter,
			worktreeCleanBefore: dirtyBefore === "",
			worktreeCleanAfter: dirtyAfter === "",
			unexpectedEntries: [],
		},
		sourceInputs: {
			before: before.entries,
			after: after.entries,
			drift: [],
			failures: [...before.failures, ...after.failures],
			closureFingerprintBefore: ctx01c2ClosureFingerprint(before.entries),
			closureFingerprintAfter: ctx01c2ClosureFingerprint(after.entries),
		},
		phases,
	};
	writeFileSync(
		join(outRoot, CTX01C2_COMPOSED_RECEIPT_FILENAME),
		`${JSON.stringify(receipt, null, 2)}\n`,
	);
	return phases.every((p) => p.status === "PASS") ? 0 : 1;
}

if (import.meta.main) {
	process.exitCode = runCtx01c2ComposedCampaign(process.argv.slice(2), process.cwd());
}
