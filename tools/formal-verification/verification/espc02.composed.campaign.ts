/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01
 *
 * Standalone, EXECUTABLE ESPC composed qualification campaign.
 *
 * One process executes the fixed, repo-owned phase roster on an EXACT COMMITTED
 * subject and writes a machine-readable receipt into an ACT-owned output
 * directory. It never mutates the subject, never trusts a stale output, never
 * accepts a caller-supplied verdict, and never emits a composed PASS unless
 * every required stage actually executed and passed.
 *
 * Invocation (inside the pinned `nix develop path:./tools/formal-verification`
 * shell, with an invocation-scoped writable XDG_CACHE_HOME):
 *
 *   env -u FORCE_COLOR -u NO_COLOR bun \
 *     tools/formal-verification/verification/espc02.composed.campaign.ts \
 *     --ref <QUALIFYING_HEAD> --out-dir <ACT-owned output directory>
 *
 * The exported schema identity, subject identity and phase roster are the
 * stable surface a later CQ adapter imports. Nothing here registers a route,
 * computes CURRENT, or touches acceptance authority.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { accessSync, constants, existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");

// ============================================================================
// STABLE SCHEMA / SUBJECT / PHASE ROSTER (importable by the future CQ adapter)
// ============================================================================

export const ESPC02_COMPOSED_RECEIPT_SCHEMA = "ESPC02_COMPOSED_PROOF_RECEIPT" as const;
export const ESPC02_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0" as const;
export const ESPC02_COMPOSED_SUBJECT_ID = "espc02.epistemic-progress-authority" as const;
export const ESPC02_COMPOSED_SCOPE =
	"ESPC-02 epistemic progress authority — composed formal-proof qualification campaign" as const;
export const ESPC02_COMPOSED_ACT_ID =
	"ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01" as const;
export const ESPC02_COMPOSED_RECEIPT_FILENAME = "campaign-receipt.json" as const;

/**
 * The NINE required stages. Order is fixed and part of the contract.
 * `FINAL_COMPOSED_QUALIFICATION` is DERIVED from these, never supplied.
 */
export const ESPC02_COMPOSED_PHASE_ROSTER = [
	"PARENT_MODEL",
	"F02_MODEL",
	"F08_MODEL",
	"PARENT_CORRESPONDENCE",
	"F02_CORRESPONDENCE",
	"SHARED_WITNESSES",
	"F08_CORRESPONDENCE",
	"PARENT_ADVERSE",
	"CHILD_ADVERSE",
] as const;
export type ComposedPhaseId = (typeof ESPC02_COMPOSED_PHASE_ROSTER)[number];

export const ESPC02_FINAL_PHASE_ID = "FINAL_COMPOSED_QUALIFICATION" as const;

export type ComposedPhaseRunStatus = "PASS" | "FAIL" | "NOT_EXECUTED";

export interface ComposedCommand {
	readonly argv: readonly string[];
	readonly cwd: string | null;
	readonly exit: number | null;
	readonly signal: string | null;
}

export interface ComposedArtifact {
	readonly path: string;
	readonly sha256: string;
}

export interface ComposedPhaseResult {
	readonly phaseId: string;
	readonly required: boolean;
	readonly status: ComposedPhaseRunStatus;
	readonly command: ComposedCommand | null;
	readonly executionCount: number;
	readonly expected: Record<string, unknown>;
	readonly actual: Record<string, unknown>;
	readonly artifacts: readonly ComposedArtifact[];
	readonly failureReasons: readonly string[];
}

export interface ComposedAggregation {
	readonly finalPhaseId: typeof ESPC02_FINAL_PHASE_ID;
	readonly status: "PASS" | "FAIL";
	readonly reasons: readonly string[];
	readonly includedPhases: readonly string[];
	readonly requiredPhases: readonly ComposedPhaseId[];
}

/**
 * STRICT, fail-closed derivation of the composed verdict.
 *
 * A stage is only PASS when it is a required roster member present EXACTLY
 * once, its own typed status is PASS, it actually executed (>=1 execution and
 * a recorded command identity), its command exited 0 and it reported no
 * failure reason. Anything missing, duplicated, unknown, skipped, malformed or
 * user-supplied about the final verdict refuses the composed PASS.
 */
export function aggregateComposedQualification(
	phases: readonly ComposedPhaseResult[],
): ComposedAggregation {
	const reasons: string[] = [];
	const byId = new Map<string, ComposedPhaseResult[]>();
	for (const phase of phases) {
		if (typeof phase?.phaseId !== "string" || phase.phaseId.length === 0) {
			reasons.push("MALFORMED_PHASE_RESULT:missing-phase-id");
			continue;
		}
		const list = byId.get(phase.phaseId) ?? [];
		list.push(phase);
		byId.set(phase.phaseId, list);
	}
	const known = new Set<string>(ESPC02_COMPOSED_PHASE_ROSTER);
	for (const id of byId.keys()) {
		if (id === ESPC02_FINAL_PHASE_ID) {
			reasons.push(`USER_SUPPLIED_FINAL_VERDICT_REFUSED:${id}`);
			continue;
		}
		if (!known.has(id)) reasons.push(`UNKNOWN_PHASE:${id}`);
	}
	for (const id of ESPC02_COMPOSED_PHASE_ROSTER) {
		const found = byId.get(id) ?? [];
		if (found.length === 0) {
			reasons.push(`MISSING_REQUIRED_PHASE:${id}`);
			continue;
		}
		if (found.length > 1) {
			reasons.push(`DUPLICATE_PHASE:${id}`);
			continue;
		}
		const phase = found[0]!;
		if (phase.required !== true) reasons.push(`MALFORMED_PHASE_RESULT:${id}:required-flag`);
		if (phase.status !== "PASS") reasons.push(`PHASE_NOT_PASS:${id}:${phase.status}`);
		if (!(phase.executionCount >= 1)) reasons.push(`PHASE_NOT_EXECUTED:${id}`);
		if (phase.command === null) reasons.push(`MISSING_COMMAND_IDENTITY:${id}`);
		else if (phase.command.exit !== 0) {
			reasons.push(`PHASE_NONZERO_EXIT:${id}:${String(phase.command.exit)}`);
		}
		if (phase.failureReasons.length > 0) {
			reasons.push(`PHASE_FAILURE_REASON:${id}:${phase.failureReasons[0]}`);
		}
	}
	return {
		finalPhaseId: ESPC02_FINAL_PHASE_ID,
		status: reasons.length === 0 ? "PASS" : "FAIL",
		reasons,
		includedPhases: [...byId.keys()],
		requiredPhases: ESPC02_COMPOSED_PHASE_ROSTER,
	};
}

// ============================================================================
// RUNTIME UTILITIES
// ============================================================================

const sha256 = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex");
const sha256File = (path: string): string => sha256(readFileSync(path));

/** Resolve an executable on PATH without a shell. */
function resolveExecutable(name: string): string | null {
	if (name.includes("/") || name.includes(sep)) {
		if (!existsSync(name)) return null;
		try {
			accessSync(name, constants.X_OK);
			return name;
		} catch {
			return null;
		}
	}
	for (const dir of (process.env.PATH ?? "").split(":")) {
		if (!dir) continue;
		const candidate = join(dir, name);
		try {
			if (!statSync(candidate).isFile()) continue;
			accessSync(candidate, constants.X_OK);
			return candidate;
		} catch {
			// not executable / absent — keep scanning
		}
	}
	return null;
}

export interface EffectiveTool {
	readonly name: string;
	readonly path: string | null;
	readonly version: string | null;
}

function probeTool(name: string, versionArg: string): EffectiveTool {
	const path = resolveExecutable(name);
	if (path === null) return { name, path: null, version: null };
	const run = spawnSync(path, [versionArg], {
		encoding: "utf8",
		timeout: 30_000,
		env: childEnv(),
	});
	const text = `${run.stdout ?? ""}${run.stderr ?? ""}`;
	const first =
		text
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line.length > 0)[0] ?? null;
	return { name, path, version: first };
}

/** Child environment: never inherit colour-forcing noise, never invent a shell. */
function childEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = { ...process.env, ...extra };
	delete env.FORCE_COLOR;
	delete env.NO_COLOR;
	return env;
}

export interface ChildRunResult {
	readonly argv: readonly string[];
	readonly cwd: string;
	readonly exit: number | null;
	readonly signal: string | null;
	readonly timedOut: boolean;
	readonly spawnFailed: boolean;
	readonly durationMs: number;
	readonly stdout: string;
	readonly stderr: string;
	readonly output: string;
}

/**
 * Bounded child process. `argv` is an explicit argument vector — never a shell
 * string, and never supplied by a receipt or an arbitrary caller.
 */
function runChild(
	argv: readonly string[],
	options: { cwd: string; timeoutMs: number; env?: Record<string, string> },
): ChildRunResult {
	const started = Date.now();
	const run = spawnSync(argv[0]!, argv.slice(1), {
		cwd: options.cwd,
		encoding: "utf8",
		timeout: options.timeoutMs,
		maxBuffer: 256 * 1024 * 1024,
		env: childEnv(options.env ?? {}),
	});
	const error = run.error as NodeJS.ErrnoException | undefined;
	const spawnFailed = error !== undefined && error.code !== "ETIMEDOUT";
	const timedOut = error !== undefined && error.code === "ETIMEDOUT";
	const stdout = run.stdout ?? "";
	const stderr = run.stderr ?? "";
	return {
		argv: [...argv],
		cwd: options.cwd,
		exit: run.status,
		signal: run.signal,
		timedOut,
		spawnFailed,
		durationMs: Date.now() - started,
		stdout,
		stderr,
		output: `${stdout}${stderr}`,
	};
}

interface GitResult {
	readonly exit: number | null;
	readonly out: string;
	readonly err: string;
}

function git(repoRoot: string, args: readonly string[]): GitResult {
	const run = spawnSync("git", [...args], {
		cwd: repoRoot,
		encoding: "utf8",
		maxBuffer: 256 * 1024 * 1024,
		timeout: 120_000,
	});
	return { exit: run.status, out: run.stdout ?? "", err: run.stderr ?? "" };
}

export function toPosixRelative(from: string, to: string): string {
	return relative(from, to).split(sep).join("/");
}

function isInside(parent: string, child: string): boolean {
	const rel = toPosixRelative(parent, child);
	return rel === "" || (!rel.startsWith("../") && rel !== ".." && !isAbsolute(rel));
}

// ============================================================================
// PROTECTED FROZEN CUSTODY (predecessor evidence roots — never written here)
// ============================================================================

/**
 * Frozen predecessor evidence roots whose `SHA256SUMS` manifests are checked
 * on their recorded path bases: an evidence-root-relative entry resolves under
 * the root, a repository-relative entry resolves against the repository root.
 */
export const ESPC02_FROZEN_CUSTODY_ROOTS = [
	".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01",
	".factory/evidence/ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01",
	".factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-C1-ESPC-ENROLLMENT-AND-GUARD-CLOSURE-01",
] as const;

export interface FrozenCustodyReport {
	readonly root: string;
	readonly entries: number;
	readonly failures: readonly string[];
}

/**
 * Verify a frozen manifest without mutating anything. A missing file, an
 * unreadable manifest and a digest mismatch are all failures.
 */
export function verifyFrozenCustodyRoot(repoRoot: string, root: string): FrozenCustodyReport {
	const manifestPath = join(repoRoot, root, "SHA256SUMS");
	const failures: string[] = [];
	let text = "";
	try {
		text = readFileSync(manifestPath, "utf8");
	} catch {
		return { root, entries: 0, failures: [`FROZEN_MANIFEST_UNREADABLE:${root}/SHA256SUMS`] };
	}
	let entries = 0;
	for (const rawLine of text.split("\n")) {
		const line = rawLine.trim();
		if (line.length === 0) continue;
		const sepIndex = line.indexOf("  ");
		if (sepIndex <= 0) {
			failures.push(`FROZEN_MANIFEST_MALFORMED_LINE:${root}`);
			continue;
		}
		const expected = line.slice(0, sepIndex);
		const recorded = line.slice(sepIndex + 2).trim();
		entries++;
		const underRoot = join(repoRoot, root, recorded);
		const underRepo = join(repoRoot, recorded);
		const actualPath = existsSync(underRoot) ? underRoot : existsSync(underRepo) ? underRepo : null;
		if (actualPath === null) {
			failures.push(`FROZEN_ENTRY_MISSING:${root}:${recorded}`);
			continue;
		}
		let actual: string;
		try {
			actual = sha256File(actualPath);
		} catch {
			failures.push(`FROZEN_ENTRY_UNREADABLE:${root}:${recorded}`);
			continue;
		}
		if (actual !== expected) failures.push(`FROZEN_ENTRY_DIGEST_MISMATCH:${root}:${recorded}`);
	}
	return { root, entries, failures };
}

// ============================================================================
// REQUIRED SOURCE-INPUT ROSTER
// ============================================================================

export interface SourceInputSpec {
	readonly path: string;
	readonly role: string;
}

/**
 * Whole-file required source-input roster: every model, harness, oracle, test,
 * runner configuration, lock and load-bearing production source this campaign
 * executes. Digests are MEASURED before and after the run; drift refuses.
 */
export const ESPC02_COMPOSED_SOURCE_INPUTS: readonly SourceInputSpec[] = [
	{ path: "tools/formal-verification/verification/espc02.epistemic-progress-authority.dfy", role: "dafny-model:parent" },
	{ path: "tools/formal-verification/verification/espc02c1.bounded-observation-history.dfy", role: "dafny-model:f02" },
	{ path: "tools/formal-verification/verification/espc02c1.terminal-absorption.dfy", role: "dafny-model:f08" },
	{ path: "tools/formal-verification/verification/espc02c1.f02-correspondence.ts", role: "correspondence-harness:f02" },
	{ path: "tools/formal-verification/verification/espc02c1.mutants.ts", role: "adverse-runner:child" },
	{ path: "tools/formal-verification/verification/espc02.composed.campaign.ts", role: "campaign-runner" },
	{ path: "sdk/packages/shared/src/agents/execution-stagnation.ts", role: "production-seam:execution-stagnation" },
	{
		path: "sdk/packages/shared/src/agents/execution-stagnation.sep01c01-novelty-bound.test.ts",
		role: "witness-test:shared-novelty-bound",
	},
	{
		path: "sdk/packages/shared/src/agents/execution-stagnation.sep01c01-history-bound.test.ts",
		role: "witness-test:shared-history-bound",
	},
	{
		path: "sdk/packages/agents/src/agent-runtime.execution-stagnation-progress-authority.esr01.test.ts",
		role: "witness-test:esr01-agent-runtime",
	},
	{
		path: "sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.stop-resume-state-lifetime.esr01.test.ts",
		role: "witness-test:host-stop-resume",
	},
	{ path: "sdk/packages/shared/vitest.config.ts", role: "runner-config:shared" },
	{ path: "sdk/packages/agents/vitest.config.ts", role: "runner-config:agents" },
	{ path: "sdk/packages/core/vitest.config.ts", role: "runner-config:core" },
	{ path: "tools/formal-verification/flake.lock", role: "toolchain-lock" },
	{ path: "tools/formal-verification/flake.nix", role: "toolchain-pin" },
	{ path: "tools/formal-verification/package.json", role: "toolchain-manifest" },
	{ path: "tools/formal-verification/package-lock.json", role: "toolchain-dependency-lock" },
	{ path: "bun.lock", role: "workspace-dependency-lock" },
	{ path: "package.json", role: "workspace-manifest" },
	{ path: "sdk/packages/shared/package.json", role: "package-manifest:shared" },
	{ path: "sdk/packages/agents/package.json", role: "package-manifest:agents" },
	{ path: "sdk/packages/core/package.json", role: "package-manifest:core" },
];

/**
 * Digests conserved from the qualified predecessors (parent SHA256SUMS and the
 * child SHA256SUMS). These are CONSERVATION ANCHORS, not proof-status tokens:
 * the proof status is always the verifier's own fresh result.
 */
export const ESPC02_CONSERVED_DIGEST_ANCHORS: Readonly<Record<string, string>> = {
	"tools/formal-verification/verification/espc02.epistemic-progress-authority.dfy":
		"7404175515bab3726bcff10018266f11c7e3dbbdb48f0d85e15167894529cb5f",
	"tools/formal-verification/verification/espc02c1.bounded-observation-history.dfy":
		"85bf34e126a4ad9a81ff9eff270b6fc712c25e592482e3517a43c03032cba497",
	"tools/formal-verification/verification/espc02c1.terminal-absorption.dfy":
		"fe0d87f07ce4bae59395d652686dd25a4010b15b73a12ef3007c414aab8286dd",
	"tools/formal-verification/verification/espc02c1.f02-correspondence.ts":
		"0ed1ed375504bcd98475ba967253fa406175581334106e341653c50e30019b26",
	"tools/formal-verification/verification/espc02c1.mutants.ts":
		"d76b790fb8371e158721297c6606802e794ecd354082129093c6386826473392",
	"sdk/packages/shared/src/agents/execution-stagnation.ts":
		"b5e8914fb9a742ccc2695f2b9f700249edf867c4e486668dfd801b350022572b",
	"tools/formal-verification/flake.lock":
		"28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8",
};

export interface MeasuredSourceInput {
	readonly path: string;
	readonly role: string;
	readonly sha256: string | null;
}

export interface SourceMeasurement {
	readonly entries: readonly MeasuredSourceInput[];
	readonly failures: readonly string[];
}

export function measureSourceInputs(repoRoot: string): SourceMeasurement {
	const entries: MeasuredSourceInput[] = [];
	const failures: string[] = [];
	for (const spec of ESPC02_COMPOSED_SOURCE_INPUTS) {
		const abs = join(repoRoot, spec.path);
		if (!existsSync(abs)) {
			failures.push(`SOURCE_INPUT_MISSING:${spec.path}`);
			entries.push({ path: spec.path, role: spec.role, sha256: null });
			continue;
		}
		try {
			const digest = sha256File(abs);
			entries.push({ path: spec.path, role: spec.role, sha256: digest });
			const anchor = ESPC02_CONSERVED_DIGEST_ANCHORS[spec.path];
			if (anchor !== undefined && anchor !== digest) {
				failures.push(`CONSERVED_DIGEST_DRIFT:${spec.path}`);
			}
		} catch {
			failures.push(`SOURCE_INPUT_UNREADABLE:${spec.path}`);
			entries.push({ path: spec.path, role: spec.role, sha256: null });
		}
	}
	return { entries, failures };
}

export function diffSourceMeasurements(
	before: readonly MeasuredSourceInput[],
	after: readonly MeasuredSourceInput[],
): string[] {
	const drifts: string[] = [];
	const afterByPath = new Map(after.map((entry) => [entry.path, entry.sha256]));
	for (const entry of before) {
		const now = afterByPath.get(entry.path);
		if (now === undefined) {
			drifts.push(`SOURCE_INPUT_VANISHED:${entry.path}`);
			continue;
		}
		if (now !== entry.sha256) drifts.push(`SOURCE_INPUT_DRIFT:${entry.path}`);
	}
	return drifts;
}

// ============================================================================
// CLI + EXACT-SUBJECT CONTEXT
// ============================================================================

export interface ParsedCampaignCli {
	readonly ok: boolean;
	readonly ref: string | null;
	readonly outDir: string | null;
	readonly errors: readonly string[];
}

export function parseCampaignArgs(argv: readonly string[]): ParsedCampaignCli {
	let ref: string | null = null;
	let outDir: string | null = null;
	const errors: string[] = [];
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i]!;
		if (arg === "--ref") {
			const value = argv[++i];
			if (value === undefined) errors.push("CLI_MISSING_VALUE:--ref");
			else if (ref !== null) errors.push("CLI_DUPLICATE_FLAG:--ref");
			else ref = value;
			continue;
		}
		if (arg === "--out-dir") {
			const value = argv[++i];
			if (value === undefined) errors.push("CLI_MISSING_VALUE:--out-dir");
			else if (outDir !== null) errors.push("CLI_DUPLICATE_FLAG:--out-dir");
			else outDir = value;
			continue;
		}
		errors.push(`CLI_UNKNOWN_ARGUMENT:${arg}`);
	}
	if (ref === null) errors.push("CLI_MISSING_REQUIRED:--ref");
	else if (!/^[0-9a-f]{40}$/.test(ref)) errors.push("CLI_REF_NOT_FULL_COMMIT_SHA");
	if (outDir === null) errors.push("CLI_MISSING_REQUIRED:--out-dir");
	return { ok: errors.length === 0, ref, outDir, errors };
}

/**
 * Confine the output directory: it must be inside the repository, must never
 * fall inside a protected frozen evidence root, and must not already hold a
 * campaign receipt (a stale cached output can never be trusted).
 */
export function resolveConfinedOutputDir(
	repoRoot: string,
	outDirRaw: string,
): { readonly ok: true; readonly abs: string; readonly rel: string } | { readonly ok: false; readonly reasons: readonly string[] } {
	const abs = isAbsolute(outDirRaw) ? resolve(outDirRaw) : resolve(repoRoot, outDirRaw);
	const reasons: string[] = [];
	if (!isInside(repoRoot, abs) || abs === repoRoot) reasons.push("OUT_DIR_OUTSIDE_REPOSITORY");
	for (const root of ESPC02_FROZEN_CUSTODY_ROOTS) {
		if (isInside(join(repoRoot, root), abs)) reasons.push(`OUT_DIR_INSIDE_PROTECTED_ROOT:${root}`);
	}
	if (existsSync(join(abs, ESPC02_COMPOSED_RECEIPT_FILENAME))) {
		reasons.push("STALE_RECEIPT_PRESENT_IN_OUT_DIR");
	}
	if (reasons.length > 0) return { ok: false, reasons };
	return { ok: true, abs, rel: toPosixRelative(repoRoot, abs) };
}

export interface CampaignToolchain {
	readonly dafny: EffectiveTool;
	readonly z3: EffectiveTool;
	readonly node: EffectiveTool;
	readonly bun: EffectiveTool;
	readonly bunRuntimeVersion: string | null;
}

function canonicalPath(path: string | null): string | null {
	if (path === null) return null;
	try {
		return realpathSync(path);
	} catch {
		return null;
	}
}

function probeToolchain(): { toolchain: CampaignToolchain; failures: string[] } {
	const failures: string[] = [];
	const dafny = probeTool("dafny", "--version");
	const z3 = probeTool("z3", "--version");
	const node = probeTool("node", "--version");
	const bun = probeTool("bun", "--version");
	const bunRuntimeVersion = (process.versions as Record<string, string | undefined>).bun ?? null;
	const toolchain: CampaignToolchain = { dafny, z3, node, bun, bunRuntimeVersion };
	const pinned: Array<[string, EffectiveTool, (version: string | null) => boolean, string]> = [
		["dafny", dafny, (v) => v === "4.11.0", "4.11.0"],
		["z3", z3, (v) => typeof v === "string" && v.includes("4.16.0"), "4.16.0"],
		["node", node, (v) => v === "v22.22.3", "v22.22.3"],
		["bun", bun, (v) => v === "1.4.4", "1.4.4"],
	];
	for (const [name, tool, accepts, expected] of pinned) {
		if (tool.path === null) {
			failures.push(`EFFECTIVE_TOOL_MISSING:${name}`);
			continue;
		}
		if (!accepts(tool.version)) {
			failures.push(`EFFECTIVE_TOOL_NOT_PINNED:${name}:${String(tool.version)}:expected=${expected}`);
		}
		if (name === "dafny" || name === "z3") {
			const real = canonicalPath(tool.path);
			if (real === null || !real.startsWith("/nix/store/")) {
				failures.push(`EFFECTIVE_SOLVER_NOT_FROM_PINNED_ENVIRONMENT:${name}:${String(tool.path)}`);
			}
		}
	}
	if (bunRuntimeVersion !== "1.4.4") {
		failures.push(`BUN_RUNTIME_NOT_PINNED:${String(bunRuntimeVersion)}`);
	}
	return { toolchain, failures };
}

export interface CampaignContext {
	readonly repoRoot: string;
	readonly outDirAbs: string;
	readonly outDirRel: string;
	readonly phasesDir: string;
	readonly invocationId: string;
	readonly argv: readonly string[];
	readonly qualifyingRef: string;
	readonly head: string;
	readonly tree: string;
	readonly branch: string | null;
	readonly toolchain: CampaignToolchain;
	readonly frozenCustody: readonly FrozenCustodyReport[];
	readonly sourceBefore: SourceMeasurement;
}

// ============================================================================
// PHASE RESULT HELPERS
// ============================================================================

function notExecutedResult(phaseId: ComposedPhaseId, reason: string): ComposedPhaseResult {
	return {
		phaseId,
		required: true,
		status: "NOT_EXECUTED",
		command: null,
		executionCount: 0,
		expected: {},
		actual: {},
		artifacts: [],
		failureReasons: [reason],
	};
}

function phaseDir(ctx: CampaignContext, phaseId: ComposedPhaseId): string {
	const dir = join(ctx.phasesDir, phaseId);
	mkdirSync(dir, { recursive: true });
	return dir;
}

function writeArtifact(
	ctx: CampaignContext,
	phaseId: ComposedPhaseId,
	fileName: string,
	content: string,
): ComposedArtifact {
	const dir = phaseDir(ctx, phaseId);
	const abs = join(dir, fileName);
	writeFileSync(abs, content);
	return { path: toPosixRelative(ctx.repoRoot, abs), sha256: sha256(content) };
}

function phaseCommand(run: ChildRunResult): ComposedCommand {
	return {
		argv: [...run.argv],
		cwd: run.cwd,
		exit: run.exit,
		signal: run.signal,
	};
}

// ============================================================================
// W1 ADAPTER — F02 CORRESPONDENCE (independent H1–H5 oracle vs real production)
// ============================================================================

const F02_HARNESS_PATH = "tools/formal-verification/verification/espc02c1.f02-correspondence.ts";
const F02_MODEL_PATH = "tools/formal-verification/verification/espc02c1.bounded-observation-history.dfy";
const PRODUCTION_SEAM_PATH = "sdk/packages/shared/src/agents/execution-stagnation.ts";
const F02_EXPECTED_ROWS = ["H1", "H2", "H3", "H4", "H5"] as const;

interface F02ReceiptRow {
	readonly row?: unknown;
	readonly match?: unknown;
	readonly steps?: unknown;
}

function f02RowFullyMatched(row: F02ReceiptRow): boolean {
	if (row.match !== true) return false;
	if (!Array.isArray(row.steps) || row.steps.length === 0) return false;
	for (const step of row.steps as Array<Record<string, unknown>>) {
		if (step.match !== true) return false;
		const assertions = step.assertions;
		if (!Array.isArray(assertions) || assertions.length === 0) return false;
		for (const assertion of assertions as Array<Record<string, unknown>>) {
			if (assertion.pass !== true) return false;
		}
	}
	return true;
}

function runF02Correspondence(ctx: CampaignContext): ComposedPhaseResult {
	const phaseId: ComposedPhaseId = "F02_CORRESPONDENCE";
	const dir = phaseDir(ctx, phaseId);
	const outPath = join(dir, "f02-correspondence.json");
	const expectedDigests = {
		model: sha256File(join(ctx.repoRoot, F02_MODEL_PATH)),
		production: sha256File(join(ctx.repoRoot, PRODUCTION_SEAM_PATH)),
		harness: sha256File(join(ctx.repoRoot, F02_HARNESS_PATH)),
	};
	const argv = [ctx.toolchain.bun.path ?? "bun", F02_HARNESS_PATH, outPath];
	const run = runChild(argv, { cwd: ctx.repoRoot, timeoutMs: 300_000 });
	const artifacts: ComposedArtifact[] = [writeArtifact(ctx, phaseId, "f02-correspondence.log", run.output)];
	const failures: string[] = [];
	if (run.spawnFailed) failures.push("F02_SPAWN_FAILED");
	if (run.timedOut) failures.push("F02_TIMED_OUT");
	if (run.exit !== 0) failures.push(`F02_NONZERO_EXIT:${String(run.exit)}`);

	let receipt: Record<string, unknown> | null = null;
	if (!existsSync(outPath)) {
		failures.push("F02_RECEIPT_MISSING");
	} else {
		artifacts.unshift({ path: toPosixRelative(ctx.repoRoot, outPath), sha256: sha256File(outPath) });
		try {
			receipt = JSON.parse(readFileSync(outPath, "utf8")) as Record<string, unknown>;
		} catch {
			failures.push("F02_RECEIPT_MALFORMED");
		}
	}

	const actualRows: Record<string, string> = {};
	let allMatchValue: unknown = null;
	let modelDigest: unknown = null;
	let productionDigest: unknown = null;
	let harnessDigest: unknown = null;
	let evidenceLabel: unknown = null;

	if (receipt !== null) {
		allMatchValue = receipt.allMatch;
		const model = receipt.model as Record<string, unknown> | undefined;
		const production = receipt.production as Record<string, unknown> | undefined;
		const harness = receipt.harness as Record<string, unknown> | undefined;
		modelDigest = model?.sha256 ?? null;
		productionDigest = production?.sha256 ?? null;
		harnessDigest = harness?.sha256 ?? null;
		evidenceLabel = receipt.evidenceLabel ?? null;
		const rows = receipt.rows;
		if (!Array.isArray(rows)) {
			failures.push("F02_ROWS_NOT_ARRAY");
		} else {
			const seen: string[] = [];
			for (const raw of rows as F02ReceiptRow[]) {
				const id = typeof raw.row === "string" ? raw.row : "(unlabelled)";
				seen.push(id);
				actualRows[id] = f02RowFullyMatched(raw) ? "MATCH" : "MISMATCH";
				if (actualRows[id] !== "MATCH") failures.push(`F02_ROW_MISMATCH:${id}`);
			}
			if (JSON.stringify(seen) !== JSON.stringify([...F02_EXPECTED_ROWS])) {
				failures.push(`F02_ROW_POPULATION:observed=${seen.join(",")}`);
			}
		}
		if (allMatchValue !== true) failures.push("F02_ALL_MATCH_NOT_TRUE");
		const mismatches = receipt.mismatches;
		if (!Array.isArray(mismatches) || mismatches.length > 0) failures.push("F02_MISMATCHES_REPORTED");
		if (productionDigest !== expectedDigests.production) failures.push("F02_PRODUCTION_DIGEST_MISMATCH");
		if (modelDigest !== expectedDigests.model) failures.push("F02_MODEL_DIGEST_MISMATCH");
		if (harnessDigest !== expectedDigests.harness) failures.push("F02_HARNESS_DIGEST_MISMATCH");
		if (evidenceLabel !== "SYNTHETIC_REAL") failures.push("F02_EVIDENCE_LABEL_UNEXPECTED");
	}

	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		command: phaseCommand(run),
		executionCount: 1,
		expected: {
			rows: [...F02_EXPECTED_ROWS],
			allMatch: true,
			evidenceLabel: "SYNTHETIC_REAL",
			productionSha256: expectedDigests.production,
			modelSha256: expectedDigests.model,
			harnessSha256: expectedDigests.harness,
		},
		actual: {
			rows: actualRows,
			allMatch: allMatchValue,
			evidenceLabel,
			productionSha256: productionDigest,
			modelSha256: modelDigest,
			harnessSha256: harnessDigest,
			exit: run.exit,
			timedOut: run.timedOut,
		},
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// EXACT-SUBJECT GIT CONTEXT
// ============================================================================

export interface GitSubjectReport {
	readonly failures: readonly string[];
	readonly head: string | null;
	readonly tree: string | null;
	readonly branch: string | null;
	readonly worktreeClean: boolean | null;
	readonly unexpectedEntries: readonly string[];
}

/**
 * The campaign only runs on one EXACT COMMITTED subject. `--ref` must resolve
 * to the checked-out HEAD, and the only tolerated untracked paths are the
 * invocations' own confined output directory (which does not exist yet at
 * preflight — the runner creates it afterwards).
 */
export function checkGitSubject(
	repoRoot: string,
	qualifyingRef: string,
	outDirRel: string,
): GitSubjectReport {
	const failures: string[] = [];
	const headRun = git(repoRoot, ["rev-parse", "HEAD"]);
	const head = headRun.exit === 0 ? headRun.out.trim() : null;
	if (head === null || !/^[0-9a-f]{40}$/.test(head)) failures.push("GIT_HEAD_UNRESOLVED");
	const treeRun = git(repoRoot, ["rev-parse", "HEAD^{tree}"]);
	const tree = treeRun.exit === 0 ? treeRun.out.trim() : null;
	if (tree === null || !/^[0-9a-f]{40}$/.test(tree)) failures.push("GIT_TREE_UNRESOLVED");
	if (head !== null && head !== qualifyingRef) failures.push(`QUALIFYING_REF_MISMATCH:${qualifyingRef}:head=${head}`);
	const refRun = git(repoRoot, ["rev-parse", "--verify", `${qualifyingRef}^{commit}`]);
	if (refRun.exit !== 0) failures.push(`QUALIFYING_REF_UNRESOLVED:${qualifyingRef}`);
	const branchRun = git(repoRoot, ["rev-parse", "--abbrev-ref", "HEAD"]);
	const branch = branchRun.exit === 0 ? branchRun.out.trim() : null;
	const statusRun = git(repoRoot, ["status", "--porcelain=v1", "--untracked-files=all"]);
	if (statusRun.exit !== 0) failures.push("GIT_STATUS_UNREADABLE");
	const unexpectedEntries: string[] = [];
	const allowedPrefix = `${outDirRel}/`;
	for (const rawLine of statusRun.out.split("\n")) {
		if (rawLine.length === 0) continue;
		const code = rawLine.slice(0, 2);
		const rest = rawLine.slice(3).trim();
		const path = rest.includes(" -> ") ? rest.split(" -> ").pop()! : rest;
		const confinedOutput = code === "??" && (path === outDirRel || path.startsWith(allowedPrefix));
		if (confinedOutput) continue;
		unexpectedEntries.push(rawLine.trim());
		failures.push(`WORKTREE_NOT_CLEAN:${rawLine.trim().slice(0, 120)}`);
	}
	return {
		failures,
		head,
		tree,
		branch,
		worktreeClean: unexpectedEntries.length === 0,
		unexpectedEntries,
	};
}

// ============================================================================
// PHASE REGISTRY (fixed roster → fixed adapters; no caller-supplied commands)
// ============================================================================

type PhaseAdapter = (ctx: CampaignContext) => ComposedPhaseResult;

const PHASE_ADAPTERS: Partial<Record<ComposedPhaseId, PhaseAdapter>> = {
	F02_CORRESPONDENCE: runF02Correspondence,
};

// ============================================================================
// RUNNER
// ============================================================================

const RUNNER_REL_PATH = "tools/formal-verification/verification/espc02.composed.campaign.ts";

export interface CampaignRunResult {
	readonly exitCode: number;
	readonly receiptPath: string | null;
	readonly receipt: Record<string, unknown> | null;
	readonly stdout: string;
	readonly stderr: string;
}

function isoNow(): string {
	return new Date().toISOString();
}

/**
 * Execute the whole campaign for one invocation. Never throws for a refusal:
 * a refusal is a written receipt with a FAIL verdict and a nonzero exit code.
 */
export function runCampaign(argv: readonly string[], options: { repoRoot?: string } = {}): CampaignRunResult {
	const repoRoot = options.repoRoot ?? REPO_ROOT;
	const parsed = parseCampaignArgs(argv);
	if (!parsed.ok || parsed.ref === null || parsed.outDir === null) {
		return {
			exitCode: 2,
			receiptPath: null,
			receipt: null,
			stdout: "",
			stderr: `ESPC composed campaign: invalid invocation\n${parsed.errors.map((e) => `  ${e}`).join("\n")}\n`,
		};
	}
	const confined = resolveConfinedOutputDir(repoRoot, parsed.outDir);
	if (!confined.ok) {
		return {
			exitCode: 2,
			receiptPath: null,
			receipt: null,
			stdout: "",
			stderr: `ESPC composed campaign: output directory refused\n${confined.reasons.map((r) => `  ${r}`).join("\n")}\n`,
		};
	}

	const startedAt = isoNow();
	const startedAtMs = Date.now();
	const invocationId = `espc02-composed-${startedAtMs}-${sha256(`${startedAt}:${parsed.ref}:${confined.rel}`).slice(0, 12)}`;
	const outDirAbs = confined.abs;
	const phasesDir = join(outDirAbs, "phases");
	mkdirSync(phasesDir, { recursive: true });

	const toolProbe = probeToolchain();
	const sourceBefore = measureSourceInputs(repoRoot);
	const gitBefore = checkGitSubject(repoRoot, parsed.ref, confined.rel);
	const custodyBefore = ESPC02_FROZEN_CUSTODY_ROOTS.map((root) => verifyFrozenCustodyRoot(repoRoot, root));
	const preflightFailures = [
		...gitBefore.failures,
		...custodyBefore.flatMap((report) => report.failures),
		...toolProbe.failures,
		...sourceBefore.failures,
	];
	const ctx: CampaignContext = {
		repoRoot,
		outDirAbs,
		outDirRel: confined.rel,
		phasesDir,
		invocationId,
		argv: [...argv],
		qualifyingRef: parsed.ref,
		head: gitBefore.head ?? "",
		tree: gitBefore.tree ?? "",
		branch: gitBefore.branch,
		toolchain: toolProbe.toolchain,
		frozenCustody: custodyBefore,
		sourceBefore,
	};
	const phases: ComposedPhaseResult[] = [];
	if (preflightFailures.length > 0) {
		for (const phaseId of ESPC02_COMPOSED_PHASE_ROSTER) {
			phases.push(notExecutedResult(phaseId, "PRECONDITION_REFUSED"));
		}
	} else {
		for (const phaseId of ESPC02_COMPOSED_PHASE_ROSTER) {
			const adapter = PHASE_ADAPTERS[phaseId];
			if (adapter === undefined) {
				phases.push(notExecutedResult(phaseId, "ADAPTER_NOT_IMPLEMENTED_IN_THIS_INCREMENT"));
				continue;
			}
			phases.push(adapter(ctx));
		}
	}

	// Post-run custody / drift / subject re-check.
	const sourceAfter = measureSourceInputs(repoRoot);
	const sourceDrift = diffSourceMeasurements(sourceBefore.entries, sourceAfter.entries);
	const gitAfter = checkGitSubject(repoRoot, parsed.ref, confined.rel);
	const custodyAfter = ESPC02_FROZEN_CUSTODY_ROOTS.map((root) => verifyFrozenCustodyRoot(repoRoot, root));
	const postFailures = [
		...sourceDrift,
		...gitAfter.failures.filter(
			(line) =>
				line.startsWith("GIT_HEAD") ||
				line.startsWith("GIT_TREE") ||
				line.startsWith("QUALIFYING_REF") ||
				line.startsWith("WORKTREE_NOT_CLEAN"),
		),
		...custodyAfter.flatMap((report) => report.failures),
	];

	const aggregation = aggregateComposedQualification(phases);
	const verdictReasons = [...preflightFailures, ...aggregation.reasons, ...postFailures];
	const composedPass = verdictReasons.length === 0 && aggregation.status === "PASS";
	const finishedAt = isoNow();

	const receipt: Record<string, unknown> = {
		schema: ESPC02_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: ESPC02_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: ESPC02_COMPOSED_ACT_ID,
		subject: { id: ESPC02_COMPOSED_SUBJECT_ID, scope: ESPC02_COMPOSED_SCOPE },
		invocation: {
			id: invocationId,
			runner: RUNNER_REL_PATH,
			argv: [...argv],
			cwd: repoRoot,
			startedAt,
			finishedAt,
			durationMs: Date.now() - startedAtMs,
			executionCount: phases.reduce((total, phase) => total + phase.executionCount, 0),
		},
		qualifyingSubject: {
			requestedRef: parsed.ref,
			head: gitBefore.head,
			tree: gitBefore.tree,
			branch: gitBefore.branch,
			worktreeCleanBefore: gitBefore.worktreeClean,
			worktreeCleanAfter: gitAfter.worktreeClean,
			headAfter: gitAfter.head,
			treeAfter: gitAfter.tree,
			unexpectedEntries: gitBefore.unexpectedEntries,
		},
		toolchain: {
			dafny: toolProbe.toolchain.dafny,
			z3: toolProbe.toolchain.z3,
			node: toolProbe.toolchain.node,
			bun: toolProbe.toolchain.bun,
			bunRuntimeVersion: toolProbe.toolchain.bunRuntimeVersion,
			pinnedExpectations: { dafny: "4.11.0", z3: "4.16.0", node: "v22.22.3", bun: "1.4.4" },
			flakeLockSha256:
				sourceBefore.entries.find((entry) => entry.path === "tools/formal-verification/flake.lock")?.sha256 ?? null,
		},
		frozenCustody: custodyAfter.map((report) => ({
			root: report.root,
			entries: report.entries,
			failures: report.failures,
		})),
		sourceInputs: {
			before: sourceBefore.entries,
			after: sourceAfter.entries,
			drift: sourceDrift,
			failures: sourceBefore.failures,
		},
		phases,
		finalComposedQualification: {
			phaseId: ESPC02_FINAL_PHASE_ID,
			status: composedPass ? "PASS" : "FAIL",
			suppliedByUser: false,
			derivedFrom: [...ESPC02_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...ESPC02_COMPOSED_PHASE_ROSTER],
			includedPhases: aggregation.includedPhases,
			reasons: verdictReasons,
		},
		preflightFailures,
		verdict: composedPass ? "COMPOSED_PASS" : "CAMPAIGN_REFUSED",
		evidenceLabel: "SYNTHETIC_REAL",
		productionRuntimeDelta: "NONE",
		acceptedCurrentClaimed: false,
	};

	const receiptPath = join(outDirAbs, ESPC02_COMPOSED_RECEIPT_FILENAME);
	writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);

	const finalRecord = receipt.finalComposedQualification as Record<string, unknown>;
	const summaryLines = [
		`ESPC composed campaign invocation=${invocationId}`,
		`qualifyingRef=${parsed.ref} head=${String(gitBefore.head)} tree=${String(gitBefore.tree)}`,
		`phases=${phases.map((phase) => `${phase.phaseId}:${phase.status}`).join(" ")}`,
		`final=${String(finalRecord.status)}`,
		`verdict=${String(receipt.verdict)} reasons=${verdictReasons.length}`,
		`receipt=${toPosixRelative(repoRoot, receiptPath)}`,
	];
	for (const reason of verdictReasons.slice(0, 20)) summaryLines.push(`  reason: ${reason}`);

	return {
		exitCode: composedPass ? 0 : 1,
		receiptPath,
		receipt,
		stdout: `${summaryLines.join("\n")}\n`,
		stderr: "",
	};
}

if (import.meta.main) {
	const result = runCampaign(process.argv.slice(2));
	if (result.stdout) process.stdout.write(result.stdout);
	if (result.stderr) process.stderr.write(result.stderr);
	process.exit(result.exitCode);
}
