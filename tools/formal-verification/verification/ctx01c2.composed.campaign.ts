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

/**
 * The act that must record a FRESH invocation (rebound per execution owner).
 *
 * ACT-CLINEMM-CTX-01-C4 (QD02): the historical campaign DEFINITION stays C2 —
 * the subject, scope, phase roster and closure are unchanged — but the FRESH
 * execution owner is this act. The incumbent C2 owner identity is retained
 * below as a READ-ONLY historical context so the already-accepted C2 baseline
 * stays diagnosable instead of being reinterpreted under the new write identity.
 */
export const CTX01C2_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-CTX-01-C10-C1-WITNESS-CAUSALITY-AND-NATIVE-CURRENT-CLOSURE-01" as const;

/** ACT-owned evidence root the recorded invocation root is confined to. */
export const CTX01C2_COMPOSED_EVIDENCE_ROOT =
	`.factory/evidence/${CTX01C2_EXECUTION_OWNER_ACT_ID}` as const;

/**
 * HISTORICAL (C4/C5/C6) execution roots. They are SEALED read-only diagnostic
 * contexts: no fresh C7 execution may write into them and a segment plan or
 * invocation recorded against them is never admitted as fresh C7 evidence.
 * The single fresh write identity is the C7 owner above.
 */
export const CTX01C2_HISTORICAL_C5_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-CTX-01-C5-BOUNDED-SEGMENT-QUALIFICATION-AND-NATIVE-CURRENT-CLOSURE-01" as const;
export const CTX01C2_HISTORICAL_C5_COMPOSED_EVIDENCE_ROOT =
	`.factory/evidence/${CTX01C2_HISTORICAL_C5_EXECUTION_OWNER_ACT_ID}` as const;
export const CTX01C2_HISTORICAL_C6_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-CTX-01-C6-EXECUTABLE-SEGMENT-EVIDENCE-AND-NATIVE-CURRENT-CLOSURE-01" as const;
export const CTX01C2_HISTORICAL_C6_COMPOSED_EVIDENCE_ROOT =
	`.factory/evidence/${CTX01C2_HISTORICAL_C6_EXECUTION_OWNER_ACT_ID}` as const;
/**
 * ACT-CLINEMM-CTX-01-C8: the C7 execution root is SEALED historical diagnostics.
 * Its segment plan and its failed attempt back the OLD qualifying subject and
 * are never fresh C8 evidence: a C7 plan may not be rebound, promoted or
 * manually migrated, and no fresh C8 write may land in this root.
 */
export const CTX01C2_HISTORICAL_C7_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-CTX-01-C7-SOURCE-BOUND-SEGMENT-AND-NATIVE-CURRENT-CLOSURE-01" as const;
export const CTX01C2_HISTORICAL_C7_COMPOSED_EVIDENCE_ROOT =
	`.factory/evidence/${CTX01C2_HISTORICAL_C7_EXECUTION_OWNER_ACT_ID}` as const;
/**
 * ACT-CLINEMM-CTX-01-C9 (S01): the C8 execution root is SEALED historical
 * diagnostics. Its untracked raw evidence is unavailable on the admitted
 * checkout (`HISTORICAL_RAW_EVIDENCE_UNAVAILABLE`), so a C8 plan, manifest or
 * invocation recorded against it is never fresh C9 evidence and is never
 * rebound, promoted or manually migrated. No fresh C9 write may land in this
 * root: the single fresh write identity is the C9 owner above.
 */
export const CTX01C2_HISTORICAL_C8_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-CTX-01-C8-EMPTY-DIAGNOSTIC-ARTIFACT-AND-NATIVE-CURRENT-CLOSURE-01" as const;
export const CTX01C2_HISTORICAL_C8_COMPOSED_EVIDENCE_ROOT =
	`.factory/evidence/${CTX01C2_HISTORICAL_C8_EXECUTION_OWNER_ACT_ID}` as const;
/**
 * ACT-CLINEMM-CTX-01-C10: the C9 execution root is SEALED historical diagnostics.
 * Its raw evidence is absent on the admitted checkout
 * (`HISTORICAL_RAW_EVIDENCE_UNAVAILABLE`), so a C9 plan, manifest or invocation
 * recorded against it is never fresh C10 evidence and is never rebound, promoted
 * or manually migrated. No fresh C10 write may land in this root: the single
 * fresh write identity is the C10 owner above.
 */
export const CTX01C2_HISTORICAL_C9_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-CTX-01-C9-BOUNDED-HISTORICAL-SUPERSESSION-AND-NATIVE-CURRENT-CLOSURE-01" as const;
export const CTX01C2_HISTORICAL_C9_COMPOSED_EVIDENCE_ROOT =
	`.factory/evidence/${CTX01C2_HISTORICAL_C9_EXECUTION_OWNER_ACT_ID}` as const;

/**
 * HISTORICAL (C2) execution identity. The C2 evidence root is SEALED: no fresh
 * execution may write into it, and it is admitted ONLY as the exact read
 * context of an already-accepted C2 selection.
 */
export const CTX01C2_HISTORICAL_EXECUTION_OWNER_ACT_ID = CTX01C2_COMPOSED_ACT_ID;
export const CTX01C2_HISTORICAL_COMPOSED_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CTX-01-C2-BOUNDED-LIFETIME-COVERAGE-CAPACITY-AND-NATIVE-CURRENT-01/C2-FORMAL" as const;

/**
 * Exact-tuple historical READ contexts for CTX accepted selections that predate
 * the C4 execution-owner rebinding. A read context is READ authority only: it
 * authorizes nothing to be written and can never escalate an acceptance.
 */
export const CTX01C2_AUTHORIZED_HISTORICAL_READ_CONTEXTS = [
	{
		acceptanceId: "ACC-CTX01C2-BOUNDED-CONTEXT-ACCOUNTING-28d4bfaf1958",
		executionOwnerAct: CTX01C2_COMPOSED_ACT_ID,
		evidenceRoot: CTX01C2_HISTORICAL_COMPOSED_EVIDENCE_ROOT,
		qualifiedSubjectCommit: "5da8c6a0c379d4f4ae860e6fd6ab463d039c4120",
		qualifiedSubjectTree: "ef763a242dce22ae4d80fea33bef68559d715b3c",
	},
] as const;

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
	// ACT-CLINEMM-CTX-01-C7 (Q01): the two SEGMENT AUTHORITIES are load-bearing
	// CTX qualification seams: the segment plan / manifest / semantic-validation
	// and aggregation authority, and the actual contained child / raw-byte /
	// writer / consumer authority. They were previously referenced by import
	// only, so their bytes were NOT bound by the closure fingerprint.
	{
		path: "tools/formal-verification/verification/ctx01c5.model-segments.ts",
		role: "executable:model-segment-plan-manifest-and-aggregation-authority",
	},
	{
		path: "tools/formal-verification/verification/ctx01c6.segment-writer.ts",
		role: "executable:contained-segment-writer-and-raw-byte-consumer",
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
	// ACT-CLINEMM-CTX-01-C10 (R01): the AUTHORITATIVE C1 successor comparator
	// (lifecycle-authorized fixture, same 95 registered rows) that BOTH the
	// native CORRESPONDENCE_WITNESS phase and the C1 model mutation campaign
	// execute. It was previously referenced by import only, so its bytes were
	// not bound by the closure fingerprint. The frozen historical runner above is
	// CONSERVED in place (never removed, never re-pointed).
	{
		path: "tools/formal-verification/verification/ctx01c5.correspondence.ts",
		role: "executable:authoritative-c1-successor-correspondence",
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

// ============================================================================
// PINNED TOOLCHAIN + ENVIRONMENT IDENTITY (ACT-CLINEMM-CTX-01-C4, QD01)
//
// The status authority (`status/freshness-status.ts::evaluateToolchain`) reads
// `recordedTools` / `recordedPinnedEnv` out of the acceptance receipt and
// compares them to the DECLARED pins and the COMMITTED flake.lock. This runner
// therefore MEASURES the identity that actually executed the phases and records
// it. It never writes a desired value: an unestablished component fails closed
// and no successful receipt is produced.
// ============================================================================

/** Probe artifact binding the measured identity into the invocation root. */
export const CTX01C2_TOOLCHAIN_PROBE_ARTIFACT = "toolchain-identity.json" as const;

/** Committed environment lock whose whole-file digest is the environment id. */
export const CTX01C2_FLAKE_LOCK_PATH = "tools/formal-verification/flake.lock" as const;

export interface Ctx01c2MeasuredToolchain {
	/** Canonical measured tool identity (never a desired pin). */
	readonly recordedTools: Readonly<Record<string, string>>;
	/** Canonical measured pinned-environment identity. */
	readonly recordedPinnedEnv: Readonly<Record<string, string>>;
	/** Separate raw invocation evidence (resolved paths, argv, exit, output). */
	readonly invocationEvidence: Readonly<Record<string, string>>;
	/** Non-empty when the identity could not be established (fail closed). */
	readonly failures: readonly string[];
}

function captureProbe(
	cmd: string,
	args: readonly string[],
	cwd: string,
): { readonly exit: number; readonly output: string } {
	const r = spawnSync(cmd, [...args], {
		cwd,
		encoding: "utf8",
		timeout: 120_000,
		maxBuffer: 8 * 1024 * 1024,
	});
	return {
		exit: r.status === null ? 1 : r.status,
		output: `${r.stdout ?? ""}${r.stderr ?? ""}`,
	};
}

/** First exact semantic version in an observed banner (never a desired value). */
function measuredSemver(text: string): string | null {
	const m = /(\d+\.\d+\.\d+)/.exec(text);
	return m === null ? null : (m[1] as string);
}

/** Resolved absolute executable path inside the selected environment. */
function resolvedExecutablePath(name: string, cwd: string): string | null {
	const r = spawnSync("bash", ["-c", `command -v ${name}`], {
		cwd,
		encoding: "utf8",
		timeout: 60_000,
	});
	if (r.status !== 0) return null;
	const line = (r.stdout ?? "").split(/\r?\n/).find((l) => l.trim().length > 0);
	return line === undefined ? null : line.trim();
}

/** The lock-selected nixpkgs revision actually committed in flake.lock. */
export function ctx01c2ParseFlakeLockNixpkgsRev(text: string): string | null {
	try {
		const j = JSON.parse(text) as {
			nodes?: Record<string, { locked?: { repo?: string; rev?: string } }>;
		};
		const nodes = j.nodes ?? {};
		const direct = nodes["nixpkgs"];
		if (typeof direct?.locked?.rev === "string" && direct.locked.rev.length > 0) {
			return direct.locked.rev;
		}
		for (const node of Object.values(nodes)) {
			if (node?.locked?.repo === "nixpkgs" && typeof node.locked.rev === "string") {
				return node.locked.rev;
			}
		}
		return null;
	} catch {
		return null;
	}
}

/**
 * MEASURE the pinned toolchain + environment identity that will actually run
 * the phases. Every canonical component is derived from a real probe of the
 * effective executable and from the COMMITTED flake.lock bytes.
 */
export function ctx01c2MeasureToolchainIdentity(repoRoot: string): Ctx01c2MeasuredToolchain {
	const failures: string[] = [];
	const evidence: Record<string, string> = {};

	const dafny = captureProbe("dafny", ["--version"], repoRoot);
	const solver = captureProbe("z3", ["--version"], repoRoot);
	const node = captureProbe("node", ["--version"], repoRoot);
	const bun = captureProbe(process.execPath, ["--version"], repoRoot);

	evidence["bun.executable"] = process.execPath;
	evidence["bun.exit"] = String(bun.exit);
	evidence["bun.version"] = bun.output.trim();
	evidence["dafny.argv"] = "dafny --version";
	evidence["dafny.exit"] = String(dafny.exit);
	evidence["dafny.output"] = dafny.output.trim();
	evidence["solver.argv"] = "z3 --version";
	evidence["solver.exit"] = String(solver.exit);
	evidence["solver.output"] = solver.output.trim();
	evidence["node.argv"] = "node --version";
	evidence["node.exit"] = String(node.exit);
	evidence["node.output"] = node.output.trim();

	// Effective executable resolution is recorded honestly as invocation
	// evidence (a path distinction, never the identity).
	for (const tool of ["dafny", "z3", "node"] as const) {
		const p = resolvedExecutablePath(tool, repoRoot);
		evidence[`${tool}.resolvedPath`] = p === null ? "UNRESOLVED" : p;
		if (p === null) failures.push(`${tool}:resolved-path-unestablished`);
	}

	const dafnyVersion = dafny.exit === 0 ? measuredSemver(dafny.output) : null;
	if (dafny.exit !== 0 || dafnyVersion === null) {
		failures.push(`dafny:version-unestablished(exit=${dafny.exit})`);
	}
	const solverVersion = solver.exit === 0 ? measuredSemver(solver.output) : null;
	if (solver.exit !== 0 || solverVersion === null) {
		failures.push(`solver:version-unestablished(exit=${solver.exit})`);
	}
	// The solver KIND is established from the effective solver's own banner, not
	// from a desired constant: only an actual Z3 banner establishes `z3`.
	const solverKind =
		solver.exit === 0 && /^\s*Z3\s+version\b/i.test(solver.output.trim()) ? "z3" : null;
	if (solverKind === null) {
		failures.push(`solver:kind-unestablished(${JSON.stringify(solver.output.trim())})`);
	}
	const nodeVersion = node.exit === 0 ? measuredSemver(node.output) : null;
	if (node.exit !== 0 || nodeVersion === null) {
		failures.push(`node:version-unestablished(exit=${node.exit})`);
	}

	// Committed environment lock identity: SHA-256 of the exact committed bytes
	// plus the lock-SELECTED nixpkgs revision. Both are read, never assumed.
	const lockAbs = join(repoRoot, CTX01C2_FLAKE_LOCK_PATH);
	let lockSha: string | null = null;
	let nixpkgsRev: string | null = null;
	if (!existsSync(lockAbs)) {
		failures.push("pinned_environment:flake-lock-absent");
	} else {
		const lockBytes = readFileSync(lockAbs);
		lockSha = createHash("sha256").update(lockBytes).digest("hex");
		nixpkgsRev = ctx01c2ParseFlakeLockNixpkgsRev(lockBytes.toString("utf8"));
		if (nixpkgsRev === null) failures.push("pinned_environment:nixpkgs-rev-unestablished");
	}
	evidence["pinned_environment.lockPath"] = CTX01C2_FLAKE_LOCK_PATH;
	evidence["pinned_environment.flakeLockSha256"] = lockSha ?? "UNESTABLISHED";
	evidence["pinned_environment.nixpkgsRev"] = nixpkgsRev ?? "UNESTABLISHED";
	evidence["pinned_environment.selection"] =
		"nix develop --offline --no-write-lock-file path:./tools/formal-verification";

	const recordedTools: Record<string, string> = {};
	if (dafnyVersion !== null) recordedTools["dafny"] = dafnyVersion;
	if (solverVersion !== null) recordedTools["solver_version"] = solverVersion;
	if (solverKind !== null) recordedTools["solver_kind"] = solverKind;
	if (nodeVersion !== null) recordedTools["node"] = nodeVersion;

	const recordedPinnedEnv: Record<string, string> = {};
	if (nixpkgsRev !== null) recordedPinnedEnv["nixpkgs_rev"] = nixpkgsRev;
	if (lockSha !== null) recordedPinnedEnv["flake_lock_sha256"] = lockSha;

	return { recordedTools, recordedPinnedEnv, invocationEvidence: evidence, failures };
}

/** Serialised body of the probe artifact (also the parser's binding source). */
export function ctx01c2ToolchainProbeBody(measured: Ctx01c2MeasuredToolchain): string {
	return `${JSON.stringify(
		{
			recordedTools: measured.recordedTools,
			recordedPinnedEnv: measured.recordedPinnedEnv,
			invocationEvidence: measured.invocationEvidence,
			failures: measured.failures,
		},
		null,
		2,
	)}\n`;
}

function sameStringMap(
	a: Readonly<Record<string, string>>,
	b: Readonly<Record<string, string>>,
): boolean {
	const ak = Object.keys(a).sort();
	const bk = Object.keys(b).sort();
	if (ak.length !== bk.length) return false;
	for (let i = 0; i < ak.length; i += 1) {
		if (ak[i] !== bk[i]) return false;
		if (a[ak[i] as string] !== b[bk[i] as string]) return false;
	}
	return true;
}

/**
 * Whole-identity conservation: the toolchain that ran the phases must be the
 * toolchain that was measured before them. Any drift fails closed.
 */
export function ctx01c2ToolchainConserved(
	before: Ctx01c2MeasuredToolchain,
	after: Ctx01c2MeasuredToolchain,
): boolean {
	return (
		sameStringMap(before.recordedTools, after.recordedTools) &&
		sameStringMap(before.recordedPinnedEnv, after.recordedPinnedEnv) &&
		after.failures.length === 0
	);
}

function phaseSummary(phaseId: Ctx01c2ComposedPhaseId, status: Ctx01c2PhaseRunStatus, exitCode: number | null): string {
	return `${JSON.stringify({ phaseId, status, exitCode }, null, 2)}\n`;
}

const CTX01C2_MODEL = "tools/formal-verification/verification/ctx01c2.bounded-lifecycle.dfy";
const CTX01C2_HARNESS = "tools/formal-verification/verification/ctx01c2.correspondence-harness.dfy";
// ACT-CLINEMM-CTX-01-C4 (W3): the incumbent C1 renewal is part of the SAME
// mandatory qualification. It was previously executed out-of-band; the fresh
// receipt must bind it with its own distinct phase artifact digests.
const CTX01C1_MODEL =
	"tools/formal-verification/verification/ctx01c1.context-accounting.dfy";
const CTX01C1_HARNESS =
	"tools/formal-verification/verification/ctx01c1.correspondence-harness.dfy";

/** PHASE 1 — whole amended model verify + audit, plus the C1 renewal set. */
export function ctx01c2ModelVerifyAuditPhase(repoRoot: string, outRoot: string): Ctx01c2PhaseRecord {
	const vm = spawnSync("dafny", ["verify", CTX01C2_MODEL], { cwd: repoRoot, encoding: "utf8" });
	const vh = spawnSync("dafny", ["verify", CTX01C2_HARNESS], { cwd: repoRoot, encoding: "utf8" });
	const au = spawnSync("dafny", ["audit", CTX01C2_MODEL, CTX01C2_HARNESS], {
		cwd: repoRoot,
		encoding: "utf8",
	});
	// C1 renewal: the model/harness verify + audit on the identical subject.
	const v1m = spawnSync("dafny", ["verify", CTX01C1_MODEL], { cwd: repoRoot, encoding: "utf8" });
	const v1h = spawnSync("dafny", ["verify", CTX01C1_HARNESS], {
		cwd: repoRoot,
		encoding: "utf8",
	});
	const au1 = spawnSync("dafny", ["audit", CTX01C1_MODEL, CTX01C1_HARNESS], {
		cwd: repoRoot,
		encoding: "utf8",
	});
	const artifacts: Ctx01c2PhaseArtifact[] = [
		writeArtifact(outRoot, "dafny-verify-model.log", `${vm.stdout ?? ""}${vm.stderr ?? ""}`),
		writeArtifact(outRoot, "dafny-verify-harness.log", `${vh.stdout ?? ""}${vh.stderr ?? ""}`),
		writeArtifact(outRoot, "dafny-audit.log", `${au.stdout ?? ""}${au.stderr ?? ""}`),
		writeArtifact(
			outRoot,
			"dafny-verify-c1-model.log",
			`${v1m.stdout ?? ""}${v1m.stderr ?? ""}`,
		),
		writeArtifact(
			outRoot,
			"dafny-verify-c1-harness.log",
			`${v1h.stdout ?? ""}${v1h.stderr ?? ""}`,
		),
		writeArtifact(outRoot, "dafny-audit-c1.log", `${au1.stdout ?? ""}${au1.stderr ?? ""}`),
	];
	const codes = [
		vm.status ?? null,
		vh.status ?? null,
		au.status ?? null,
		v1m.status ?? null,
		v1h.status ?? null,
		au1.status ?? null,
	];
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

	// C1 renewal (ACT-CLINEMM-CTX-01-C4): compile the verified C1 harness with
	// verification ENABLED through the same incumbent translation path and run
	// the FRESH compiled oracle in the identical pinned module-resolution way.
	const c1Base = join(outRoot, "ctx01oracle");
	const gen1 = spawnSync(
		"dafny",
		["translate", "js", "--include-runtime", CTX01C1_HARNESS, "-o", c1Base],
		{ cwd: repoRoot, encoding: "utf8" },
	);
	const c1Js = `${c1Base}.js`;
	const run1 = existsSync(c1Js)
		? spawnSync(process.execPath, [c1Js], {
				cwd: repoRoot,
				encoding: "utf8",
				env: {
					...process.env,
					NODE_PATH: join(repoRoot, "tools/formal-verification/node_modules"),
				},
			})
		: null;

	// Bind the raw oracle run to the EXACT generated artifact digests: a cached
	// or substituted oracle can never be silently compared against.
	const artifactDigests = {
		ctx02oracle: {
			path: "ctx02oracle.js",
			sha256: existsSync(oracleJs) ? sha256File(oracleJs) : null,
		},
		ctx01oracle: {
			path: "ctx01oracle.js",
			sha256: existsSync(c1Js) ? sha256File(c1Js) : null,
		},
	};

	const artifacts: Ctx01c2PhaseArtifact[] = [
		writeArtifact(outRoot, "oracle-build.log", `${gen.stdout ?? ""}${gen.stderr ?? ""}`),
		writeArtifact(
			outRoot,
			"oracle-run.log",
			run === null ? "" : `${run.stdout ?? ""}${run.stderr ?? ""}`,
		),
		writeArtifact(outRoot, "c1-oracle-build.log", `${gen1.stdout ?? ""}${gen1.stderr ?? ""}`),
		writeArtifact(
			outRoot,
			"c1-oracle-run.log",
			run1 === null ? "" : `${run1.stdout ?? ""}${run1.stderr ?? ""}`,
		),
		writeArtifact(
			outRoot,
			"oracle-artifacts.json",
			`${JSON.stringify(artifactDigests, null, 2)}\n`,
		),
	];
	const codes = [
		gen.status ?? null,
		run === null ? null : (run.status ?? null),
		gen1.status ?? null,
		run1 === null ? null : (run1.status ?? null),
	];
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
	// C1 renewal (ACT-CLINEMM-CTX-01-C4): the real production collector compared
	// against the FRESH compiled C1 oracle — immutable 95-row roster.
	//
	// MEASURED (observed): the C1 correspondence runner spawns the compiled
	// oracle WITHOUT supplying the gate's module-resolution root, whereas the C2
	// runner supplies it itself. Without NODE_PATH the compiled Dafny runtime
	// cannot resolve `bignumber.js`, so the oracle exits 1 with ZERO rows and the
	// phase failed with `ORACLE GATE FAILED: oracle exit status 1; empty oracle
	// output`. The gate-owned resolution root is therefore supplied here
	// EXPLICITLY, exactly as the oracle GENERATION phase already does, so the C1
	// renewal does not depend on the caller's ambient NODE_PATH either.
	const c1OracleJs = join(outRoot, "ctx01oracle.js");
	// ACT-CLINEMM-CTX-01-C10 (R01): the C1 witness route is the SAME canonical
	// successor comparator the C1 model mutant campaign uses
	// (`ctx01c5.correspondence.ts`). MEASURED on the admitted subject, the
	// FROZEN historical runner exits 1 with compared=95 mismatches=57 because its
	// trace drivers record observations with no owner-side admission (the actual
	// C2 authority requires `authorizeContextAccountingScope`), while the
	// successor — which conserves the identical 95 registered rows and the same
	// production functions — reports compared=95 mismatches=0 through exactly
	// the four predeclared, premise-proved mapped cells. The frozen runner is
	// retained BYTE-IDENTICAL and stays in the closure as the historical artifact.
	const run1 = existsSync(c1OracleJs)
		? spawnSync(
				process.execPath,
				[
					"tools/formal-verification/verification/ctx01c5.correspondence.ts",
					c1OracleJs,
				],
				{
					cwd: repoRoot,
					encoding: "utf8",
					env: {
						...process.env,
						NODE_PATH: join(repoRoot, "tools/formal-verification/node_modules"),
					},
				},
			)
		: null;
	const artifacts: Ctx01c2PhaseArtifact[] = [
		writeArtifact(outRoot, "correspondence-run.log", `${run.stdout ?? ""}${run.stderr ?? ""}`),
		writeArtifact(
			outRoot,
			"c1-correspondence-run.log",
			run1 === null ? "" : `${run1.stdout ?? ""}${run1.stderr ?? ""}`,
		),
	];
	const codes = [
		run.status ?? null,
		run1 === null ? null : (run1.status ?? null),
	];
	const exitCode = codes.every((c) => c === 0) ? 0 : (codes.find((c) => c !== 0) ?? 1);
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

// ACT-CLINEMM-CTX-01-C6 (B03): the native MUTANT_ROSTER phase consumes the 14
// C1 MODEL arms from validated contained segment evidence. Imported here (not
// at the top) so the ACT-C6 dependency on the segment contract is local and
// explicit; a static ESM import is still a module-level binding.
import { ctx01c6ConsumeModelSegments } from "./ctx01c6.segment-writer.ts";

/**
 * Write `c1-model-mutants.json` from VALIDATED contained segments and report
 * the phase status: 0 only when every one of the 14 C1 MODEL arms is present
 * exactly once with complete re-readable evidence. There is NO fallback to a
 * synchronous full-roster run.
 */
function ctx01c6ModelSegmentsStatus(repoRoot: string, c1ModelOut: string): number {
	const consumed = ctx01c6ConsumeModelSegments(repoRoot);
	if (!consumed.ok || consumed.json === null) {
		console.error(
			`MODEL SEGMENT CONSUMPTION REFUSED — no C1 model credit: ${JSON.stringify(consumed.reasons)}`,
		);
		return 1;
	}
	writeFileSync(c1ModelOut, `${consumed.json}\n`);
	return 0;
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
	// C1 MODEL renewal (ACT-CLINEMM-CTX-01-C4): the 14 C1 model variants
	// (M01..M14) were NEVER part of the incumbent native MUTANT_ROSTER — only
	// C2 models and C1 production variants were. The full frozen 46-variant
	// roster therefore requires this campaign to run afresh as bound evidence.
	//
	// ACT-CLINEMM-CTX-01-C6 (B03): those 14 arms are now CONSUMED EXCLUSIVELY
	// from validated, complete, separately contained segment evidence bound to
	// the SAME qualifying subject, owner, plan, closure and measured toolchain.
	// The full unfiltered synchronous spawn is GONE: it is never re-run here and
	// there is NO fallback when a segment is missing, failed or ambiguous.
	const c1ModelOut = join(outRoot, "c1-model-mutants.json");
	const c1Model = { status: ctx01c6ModelSegmentsStatus(repoRoot, c1ModelOut) };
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
		writeArtifact(
			outRoot,
			"c1-model-mutants.json",
			existsSync(c1ModelOut) ? readFileSync(c1ModelOut, "utf8") : "",
		),
	];
	const codes = [c2.status ?? null, c1.status ?? null, c1Model.status ?? null];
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

	// ---- MEASURE the pinned toolchain identity that will run the phases ----
	// Fail closed: an unestablished identity produces NO successful receipt.
	const toolchainBefore = ctx01c2MeasureToolchainIdentity(repoRoot);
	if (toolchainBefore.failures.length > 0) {
		writeFileSync(
			join(outRoot, CTX01C2_TOOLCHAIN_PROBE_ARTIFACT),
			ctx01c2ToolchainProbeBody(toolchainBefore),
		);
		return 4;
	}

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

	// ---- RE-MEASURE: the toolchain that ran the phases must be identical ----
	const toolchainAfter = ctx01c2MeasureToolchainIdentity(repoRoot);
	const conserved = ctx01c2ToolchainConserved(toolchainBefore, toolchainAfter);
	// The probe artifact is written from the PRE-execution measurement (the one
	// that actually ran the phases) and binds the receipt's canonical maps.
	const probeBody = ctx01c2ToolchainProbeBody(toolchainBefore);
	writeFileSync(join(outRoot, CTX01C2_TOOLCHAIN_PROBE_ARTIFACT), probeBody);
	const probeArtifact: Ctx01c2PhaseArtifact = {
		path: CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
		sha256: sha256Text(probeBody),
	};
	// The probe is bound into the FIRST required phase's artifact roster so the
	// typed parser re-reads its ACTUAL bytes just like any other phase artifact.
	const firstPhase = phases[0];
	if (firstPhase !== undefined) {
		firstPhase.artifacts.push(probeArtifact);
	}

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
		// MEASURED identity (never a desired pin): the status authority compares
		// these to the declared pins and the committed flake.lock.
		recordedTools: toolchainBefore.recordedTools,
		recordedPinnedEnv: toolchainBefore.recordedPinnedEnv,
		toolchain: {
			probeArtifact: CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
			probeArtifactSha256: probeArtifact.sha256,
			conservedBeforeAfter: conserved,
			invocationEvidence: toolchainBefore.invocationEvidence,
		},
		phases,
	};
	writeFileSync(
		join(outRoot, CTX01C2_COMPOSED_RECEIPT_FILENAME),
		`${JSON.stringify(receipt, null, 2)}\n`,
	);
	if (!conserved) return 5;
	return phases.every((p) => p.status === "PASS") ? 0 : 1;
}

if (import.meta.main) {
	process.exitCode = runCtx01c2ComposedCampaign(process.argv.slice(2), process.cwd());
}
