/**
 * ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01
 *
 * IWAD-01 initial-work-allocation-determinism — EXECUTABLE composed
 * qualification campaign (C17 slice: registration + FIRST PHASE only).
 *
 * One process executes the declared, fixed, ordered IWAD phase roster on an
 * EXACT COMMITTED subject and writes a machine-readable receipt into an
 * ACT-owned invocation directory. It never mutates the subject, never trusts a
 * stale output, never accepts a caller-supplied verdict, and never emits a
 * composed PASS unless every required phase actually executed and passed.
 *
 * The FULL declared roster is the complete IWAD composed qualification scope.
 * This C17 slice executes ONLY the first phase (MODEL_VERIFY_AUDIT); every later
 * phase is explicitly NOT_EXECUTED/deferred by the C17 bound, so the derived
 * final verdict is INCOMPLETE and non-accepting. A receipt emitted here can
 * NEVER earn final acceptance: the typed validator requires a semantic PASS for
 * EVERY declared phase and the whole declared scope.
 *
 * Invocation (fixed argv shape):
 *
 *   bun tools/formal-verification/verification/iwad01.composed.campaign.ts \
 *     --ref <QUALIFYING_HEAD> --out-dir <fresh ACT-owned invocation directory>
 *
 * SOURCE QUALIFICATION SELECTION ONLY: nothing here registers a route itself,
 * writes the accepted index or computes CURRENT.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
	accessSync,
	constants,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { IWAD01_COMPOSED_SOURCE_INPUTS, type Iwad01SourceInputSpec } from "./iwad01.composed.roster.ts";

export {
	IWAD01_COMPOSED_SOURCE_INPUTS,
	IWAD01_ROSTER_PATHS,
	type Iwad01SourceInputSpec,
} from "./iwad01.composed.roster.ts";

// ============================================================================
// STABLE FAMILY IDENTITY / SCHEMA
// ============================================================================

export const IWAD01_COMPOSED_RECEIPT_SCHEMA = "IWAD01_COMPOSED_PROOF_RECEIPT" as const;
export const IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0" as const;
export const IWAD01_COMPOSED_SUBJECT_ID = "iwad01.initial-work-allocation-determinism" as const;
export const IWAD01_COMPOSED_SCOPE =
	"IWAD-01 initial work allocation determinism — composed formal-proof qualification campaign" as const;
/** The ACT that AUTHORED this runner (definition identity). */
export const IWAD01_COMPOSED_ACT_ID =
	"ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01" as const;
/** The effective WRITE identity of THIS invocation. */
export const IWAD01_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01" as const;
export const IWAD01_COMPOSED_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01" as const;
export const IWAD01_COMPOSED_RECEIPT_FILENAME = "campaign-receipt.json" as const;
/** Prospective binding kind. DEFINED here — never a global mandatory subject. */
export const IWAD01_COMPOSED_BINDING_KIND = "iwad01-composed-proof-receipt" as const;

/** Fresh transport execution identity (the ONE authorized pair for THIS act). */
export const IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID = IWAD01_EXECUTION_OWNER_ACT_ID;
export const IWAD01_TRANSPORT_EVIDENCE_ROOT = IWAD01_COMPOSED_EVIDENCE_ROOT;
export const IWAD01_TRANSPORT_EXECUTION_OWNER_ENV = "CLINEMM_IWAD01_EXECUTION_OWNER_ACT" as const;
export const IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV = "CLINEMM_IWAD01_EVIDENCE_ROOT" as const;

/**
 * SEALED historical IWAD custody roots: a fresh IWAD campaign write is refused
 * inside them (the C6/C7/C15/C16 predecessor evidence roots are immutable).
 */
export const IWAD01_SEALED_EXECUTION_ROOTS = [
	".factory/evidence/ACT-CLINEMM-IWAD-01-C6-MEASURED-CORPUS-FORMAL-CORRESPONDENCE-AND-RESIDUAL-QUALIFICATION-CLOSURE-01",
	".factory/evidence/ACT-CLINEMM-IWAD-01-C7-COMMIT-IDENTITY-AND-EXACT-CANONICAL-QUALIFICATION-CLOSURE-01",
	".factory/evidence/ACT-CLINEMM-IWAD-01-C15-REPLAY-OBSERVATION-AND-NATIVE-CQ-CLOSURE-01",
	".factory/evidence/ACT-CLINEMM-IWAD-01-C16-NATIVE-CANONICAL-CQ-EXECUTION-AND-SOURCE-CLOSURE-01",
] as const;

/** The FOUR executable required stages. Order is fixed; the final verdict is DERIVED. */
export const IWAD01_COMPOSED_PHASE_ROSTER = [
	"MODEL_VERIFY_AUDIT",
	"ORACLE_GENERATION",
	"CORRESPONDENCE_WITNESS",
	"ADVERSE",
] as const;
export type Iwad01ComposedPhaseId = (typeof IWAD01_COMPOSED_PHASE_ROSTER)[number];
export const IWAD01_FINAL_PHASE_ID = "FINAL_COMPOSED_QUALIFICATION" as const;
/** The full declared composed qualification scope (roster + derived final). */
export const IWAD01_REQUIRED_PHASE_SCOPES: readonly string[] = [
	...IWAD01_COMPOSED_PHASE_ROSTER,
	IWAD01_FINAL_PHASE_ID,
];
export type Iwad01PhaseRunStatus = "PASS" | "FAIL" | "NOT_EXECUTED";

/**
 * The C17 execution subset. ONLY the first phase is implemented and executed in
 * this ACT. Every other declared phase is deferred with ZERO claimed executions.
 */
export const IWAD01_C17_EXECUTED_PHASES: readonly Iwad01ComposedPhaseId[] = ["MODEL_VERIFY_AUDIT"];
export const IWAD01_C17_DEFERRED_PHASES: readonly Iwad01ComposedPhaseId[] = [
	"ORACLE_GENERATION",
	"CORRESPONDENCE_WITNESS",
	"ADVERSE",
];
export const IWAD01_DEFERRED_PHASE_REASON = "PHASE_DEFERRED_BY_C17_SCOPE" as const;

/** Fixed per-phase expected exit of the phase's child processes. */
export const IWAD01_PHASE_EXPECTED_EXIT: Readonly<Record<Iwad01ComposedPhaseId, number>> = {
	MODEL_VERIFY_AUDIT: 0,
	ORACLE_GENERATION: 0,
	CORRESPONDENCE_WITNESS: 0,
	ADVERSE: 1,
};

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");
const RUNNER_REL_PATH = "tools/formal-verification/verification/iwad01.composed.campaign.ts";

// ============================================================================
// DECLARED PHASE POPULATIONS (source-owned, never receipt-supplied)
// ============================================================================

export interface Iwad01ModelExpectation {
	readonly tag: string;
	readonly modelRel: string;
	/** Historical verified-count anchor observed for this immutable model. */
	readonly verified: number;
}

/**
 * The phase-1 model population: the two canonical IWAD models. Each is verified
 * AND audited as separate commands in this order.
 */
export const IWAD01_MODEL_EXPECTATIONS: readonly Iwad01ModelExpectation[] = [
	{
		tag: "c6",
		modelRel: "tools/formal-verification/verification/iwad01c6.initial-allocation-correspondence.dfy",
		verified: 54,
	},
	{
		tag: "c7",
		modelRel: "tools/formal-verification/verification/iwad01c7.commit-identity-binding.dfy",
		verified: 22,
	},
];

/** Declared evidence artifact population per executed phase. */
export const IWAD01_PHASE_ARTIFACT_FILES: Readonly<Record<Iwad01ComposedPhaseId, readonly string[]>> = {
	MODEL_VERIFY_AUDIT: [
		"summary.json",
		...IWAD01_MODEL_EXPECTATIONS.flatMap((spec) => [`${spec.tag}.verify.log`, `${spec.tag}.audit.log`]),
	],
	ORACLE_GENERATION: [],
	CORRESPONDENCE_WITNESS: [],
	ADVERSE: [],
};

/** Exact required child-command population per executed phase (C17 slice). */
export const IWAD01_EXPECTED_EXECUTION_COUNTS: Readonly<Record<Iwad01ComposedPhaseId, number>> = {
	MODEL_VERIFY_AUDIT: 4,
	ORACLE_GENERATION: 0,
	CORRESPONDENCE_WITNESS: 0,
	ADVERSE: 0,
};

// ============================================================================
// TYPED RESULT SHAPES
// ============================================================================

export interface Iwad01Command {
	readonly argv: readonly string[];
	readonly cwd: string | null;
	readonly exit: number | null;
	readonly signal: string | null;
	readonly timedOut: boolean;
	readonly spawnFailed: boolean;
	readonly startedAt: string;
	readonly finishedAt: string;
	readonly durationMs: number;
	readonly stdoutSha256: string;
	readonly stderrSha256: string;
}

export interface Iwad01Artifact {
	readonly path: string;
	readonly sha256: string;
}

export interface Iwad01PhaseResult {
	readonly phaseId: string;
	readonly required: boolean;
	readonly status: Iwad01PhaseRunStatus;
	readonly commands: readonly Iwad01Command[];
	readonly executionCount: number;
	readonly expected: Record<string, unknown>;
	readonly actual: Record<string, unknown>;
	readonly artifacts: readonly Iwad01Artifact[];
	readonly failureReasons: readonly string[];
}

export interface Iwad01Aggregation {
	readonly finalPhaseId: typeof IWAD01_FINAL_PHASE_ID;
	readonly status: "PASS" | "INCOMPLETE";
	readonly reasons: readonly string[];
	readonly includedPhases: readonly string[];
	readonly requiredPhases: readonly Iwad01ComposedPhaseId[];
}

/**
 * STRICT, fail-closed derivation of the composed verdict over the FULL declared
 * roster. A phase qualifies only when it is a required roster member present
 * EXACTLY once, its own typed status is PASS, it executed at least once, every
 * recorded child command exited with the phase's fixed expected status, and it
 * reported no failure reason. Anything missing, duplicated, unknown, skipped,
 * deferred or malformed yields INCOMPLETE (never acceptance).
 */
export function aggregateIwad01ComposedQualification(
	phases: readonly Iwad01PhaseResult[],
): Iwad01Aggregation {
	const reasons: string[] = [];
	const byId = new Map<string, Iwad01PhaseResult[]>();
	for (const phase of phases) {
		if (typeof phase?.phaseId !== "string" || phase.phaseId.length === 0) {
			reasons.push("MALFORMED_PHASE_RESULT:missing-phase-id");
			continue;
		}
		const list = byId.get(phase.phaseId) ?? [];
		list.push(phase);
		byId.set(phase.phaseId, list);
	}
	const known = new Set<string>(IWAD01_COMPOSED_PHASE_ROSTER);
	for (const id of byId.keys()) {
		if (id === IWAD01_FINAL_PHASE_ID) {
			reasons.push(`USER_SUPPLIED_FINAL_VERDICT_REFUSED:${id}`);
			continue;
		}
		if (!known.has(id)) reasons.push(`UNKNOWN_PHASE:${id}`);
	}
	for (const id of IWAD01_COMPOSED_PHASE_ROSTER) {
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
		if (phase.status !== "PASS") reasons.push(`PHASE_NOT_PASS:${id}:${String(phase.status)}`);
		if (!(phase.executionCount >= 1)) reasons.push(`PHASE_NOT_EXECUTED:${id}`);
		const commands = Array.isArray(phase.commands) ? phase.commands : [];
		if (commands.length === 0) reasons.push(`MISSING_COMMAND_IDENTITY:${id}`);
		const expectedExit = IWAD01_PHASE_EXPECTED_EXIT[id as Iwad01ComposedPhaseId];
		for (const [index, command] of commands.entries()) {
			if (command.timedOut === true) reasons.push(`PHASE_COMMAND_TIMED_OUT:${id}:${index}`);
			if (command.spawnFailed === true) reasons.push(`PHASE_COMMAND_SPAWN_FAILED:${id}:${index}`);
			if (command.exit !== expectedExit) {
				reasons.push(`PHASE_COMMAND_EXIT:${id}:${index}:${String(command.exit)}:expected=${expectedExit}`);
			}
		}
		if (phase.failureReasons.length > 0) {
			reasons.push(`PHASE_FAILURE_REASON:${id}:${phase.failureReasons[0]}`);
		}
	}
	return {
		finalPhaseId: IWAD01_FINAL_PHASE_ID,
		status: reasons.length === 0 ? "PASS" : "INCOMPLETE",
		reasons,
		includedPhases: [...byId.keys()],
		requiredPhases: IWAD01_COMPOSED_PHASE_ROSTER,
	};
}

// ============================================================================
// RUNTIME UTILITIES
// ============================================================================

export function sha256(content: string): string {
	return createHash("sha256").update(content, "utf8").digest("hex");
}

export function sha256File(abs: string): string {
	return createHash("sha256").update(readFileSync(abs)).digest("hex");
}

export function isoNow(): string {
	return new Date().toISOString();
}

function toPosixRelative(root: string, abs: string): string {
	return abs.slice(root.length + 1).split(sep).join("/");
}

function isInside(root: string, child: string): boolean {
	if (child === root) return false;
	return child.startsWith(`${root}${sep}`);
}

function canonicalPath(abs: string): string | null {
	try {
		return realpathSync(abs);
	} catch {
		return null;
	}
}

function resolveExecutable(name: string): string | null {
	const pathEnv = process.env.PATH ?? "";
	for (const dir of pathEnv.split(":")) {
		if (dir.length === 0) continue;
		const candidate = join(dir, name);
		try {
			accessSync(candidate, constants.X_OK);
			if (statSync(candidate).isFile()) return candidate;
		} catch {
			continue;
		}
	}
	return null;
}

export interface EffectiveTool {
	readonly name: string;
	readonly path: string | null;
	readonly realPath: string | null;
	readonly version: string | null;
}

/** Child environment: never inherit colour-forcing noise, never invent a shell. */
function childEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = { ...process.env, ...extra };
	delete env.FORCE_COLOR;
	delete env.NO_COLOR;
	return env;
}

function probeTool(name: string, versionArg: string): EffectiveTool {
	const path = resolveExecutable(name);
	if (path === null) return { name, path: null, realPath: null, version: null };
	const run = spawnSync(path, [versionArg], { encoding: "utf8", timeout: 30_000, env: childEnv() });
	const text = `${run.stdout ?? ""}${run.stderr ?? ""}`;
	const first =
		text
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line.length > 0)[0] ?? null;
	return { name, path, realPath: canonicalPath(path), version: first };
}

export interface ChildRunResult {
	readonly argv: readonly string[];
	readonly cwd: string;
	readonly exit: number | null;
	readonly signal: string | null;
	readonly timedOut: boolean;
	readonly spawnFailed: boolean;
	readonly startedAt: string;
	readonly finishedAt: string;
	readonly durationMs: number;
	readonly stdout: string;
	readonly stderr: string;
	readonly output: string;
}

/** Bounded child process. `argv` is an explicit argument vector — never a shell string. */
function runChild(argv: readonly string[], options: { readonly cwd: string; readonly timeoutMs: number }): ChildRunResult {
	const startedAt = isoNow();
	const startedAtMs = Date.now();
	const r = spawnSync(argv[0]!, argv.slice(1), {
		cwd: options.cwd,
		env: childEnv(),
		encoding: "utf8",
		timeout: options.timeoutMs,
		maxBuffer: 64 * 1024 * 1024,
	});
	const finishedAt = isoNow();
	const stdout = typeof r.stdout === "string" ? r.stdout : "";
	const stderr = typeof r.stderr === "string" ? r.stderr : "";
	return {
		argv,
		cwd: options.cwd,
		exit: typeof r.status === "number" ? r.status : null,
		signal: typeof r.signal === "string" ? r.signal : null,
		timedOut: r.error !== undefined && (r.error as NodeJS.ErrnoException).code === "ETIMEDOUT",
		spawnFailed: r.error !== undefined,
		startedAt,
		finishedAt,
		durationMs: Date.now() - startedAtMs,
		stdout,
		stderr,
		output: `${stdout}${stderr}`,
	};
}

function recordCommand(run: ChildRunResult): Iwad01Command {
	return {
		argv: [...run.argv],
		cwd: run.cwd,
		exit: run.exit,
		signal: run.signal,
		timedOut: run.timedOut,
		spawnFailed: run.spawnFailed,
		startedAt: run.startedAt,
		finishedAt: run.finishedAt,
		durationMs: run.durationMs,
		stdoutSha256: sha256(run.stdout),
		stderrSha256: sha256(run.stderr),
	};
}

function git(repoRoot: string, args: readonly string[]): { exit: number; out: string } {
	const r = spawnSync("git", ["--no-pager", ...args], {
		cwd: repoRoot,
		encoding: "utf8",
		timeout: 120_000,
		maxBuffer: 64 * 1024 * 1024,
	});
	return { exit: typeof r.status === "number" ? r.status : 1, out: typeof r.stdout === "string" ? r.stdout : "" };
}

export interface DafnyVerifySummary {
	readonly verified: number;
	readonly errors: number;
	readonly timeouts: number;
}

export function parseIwad01DafnyVerifySummary(output: string): DafnyVerifySummary | null {
	const match = /Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(output);
	if (!match) return null;
	const lineEnd = output.indexOf("\n", match.index + match[0].length);
	const tail = output.slice(match.index + match[0].length, lineEnd < 0 ? output.length : lineEnd);
	const timeouts = /,\s*(\d+)\s+time ?outs?/i.exec(tail);
	return { verified: Number(match[1]), errors: Number(match[2]), timeouts: timeouts ? Number(timeouts[1]) : 0 };
}

/** Parse the AUDIT summary line (the auditor exits 0 even with findings). */
export function parseIwad01DafnyAuditFindings(output: string): number | null {
	const match = /Dafny auditor completed with (\d+) findings?/.exec(output);
	return match ? Number(match[1]) : null;
}

// ============================================================================
// EXECUTION IDENTITY + CONFINED OUTPUT DIRECTORY
// ============================================================================

export type Iwad01CampaignIdentityResolution =
	| { readonly ok: true; readonly executionOwnerAct: string; readonly evidenceRoot: string }
	| { readonly ok: false; readonly reasons: readonly string[] };

/**
 * Resolve the effective execution identity of ONE campaign invocation.
 *
 * Fresh execution is authorized ONLY by the COMPLETE, EXACT authorized pair
 * (this act's execution owner + this act's confined evidence root) supplied on
 * the native env channel. A missing, foreign, mixed or sealed-root pair cannot
 * authorize a new write.
 */
export function resolveIwad01CampaignIdentity(
	env: Readonly<Record<string, string | undefined>> = process.env,
): Iwad01CampaignIdentityResolution {
	const owner = env[IWAD01_TRANSPORT_EXECUTION_OWNER_ENV];
	const root = env[IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV];
	const reasons: string[] = [];
	if (typeof owner !== "string" || owner.length === 0) reasons.push("IWAD01_WRITE_IDENTITY_OWNER_ABSENT");
	if (typeof root !== "string" || root.length === 0) reasons.push("IWAD01_WRITE_IDENTITY_ROOT_ABSENT");
	if (reasons.length > 0) return { ok: false, reasons };
	if (owner !== IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID) {
		reasons.push(`IWAD01_WRITE_IDENTITY_OWNER_NOT_AUTHORIZED:${owner}`);
	}
	if (root !== IWAD01_TRANSPORT_EVIDENCE_ROOT) {
		reasons.push(`IWAD01_WRITE_IDENTITY_ROOT_NOT_AUTHORIZED:${root}`);
	}
	if ((IWAD01_SEALED_EXECUTION_ROOTS as readonly string[]).includes(root as string)) {
		reasons.push(`IWAD01_WRITE_IDENTITY_ROOT_SEALED:${root}`);
	}
	if (reasons.length > 0) return { ok: false, reasons };
	return { ok: true, executionOwnerAct: owner as string, evidenceRoot: root as string };
}

export interface ParsedIwad01CampaignCli {
	readonly ok: boolean;
	readonly ref: string | null;
	readonly outDir: string | null;
	readonly errors: readonly string[];
}

/** Fixed argv shape: `--ref <40hex> --out-dir <relative-confined-subdir>` only. */
export function parseIwad01CampaignArgs(argv: readonly string[]): ParsedIwad01CampaignCli {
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
 * Confine the output directory strictly to the execution-owned evidence root.
 * Refuses a path outside/equal to the root, traversal, absolute path, symlink
 * escape, a sealed predecessor root, and any non-fresh (existing) content.
 */
export function resolveIwad01ConfinedOutputDir(
	repoRoot: string,
	outDirRaw: string,
	evidenceRoot: string = IWAD01_COMPOSED_EVIDENCE_ROOT,
): { readonly ok: true; readonly abs: string; readonly rel: string } | { readonly ok: false; readonly reasons: readonly string[] } {
	const reasons: string[] = [];
	const normalizedRaw = outDirRaw.split(sep).join("/");
	if (normalizedRaw.split("/").includes("..")) reasons.push("OUT_DIR_CONTAINS_TRAVERSAL");
	if (isAbsolute(outDirRaw)) reasons.push("OUT_DIR_NOT_RELATIVE");
	const abs = isAbsolute(outDirRaw) ? resolve(outDirRaw) : resolve(repoRoot, outDirRaw);
	const rootAbs = join(repoRoot, evidenceRoot);
	if (!isInside(rootAbs, abs)) reasons.push("OUT_DIR_OUTSIDE_ACT_OWNED_ROOT");
	if (!isInside(repoRoot, abs)) reasons.push("OUT_DIR_OUTSIDE_REPOSITORY");
	for (const root of IWAD01_SEALED_EXECUTION_ROOTS) {
		const rootAbs2 = join(repoRoot, root);
		if (isInside(rootAbs2, abs) || abs === rootAbs2) reasons.push(`OUT_DIR_INSIDE_SEALED_ROOT:${root}`);
	}
	const realRoot = canonicalPath(repoRoot);
	if (realRoot === null) reasons.push("REPO_ROOT_UNRESOLVABLE");
	else {
		let probe = abs;
		while (!existsSync(probe)) {
			const parent = dirname(probe);
			if (parent === probe) break;
			probe = parent;
		}
		try {
			const realProbe = realpathSync(probe);
			if (!isInside(realRoot, realProbe)) reasons.push("OUT_DIR_SYMLINK_ESCAPE");
		} catch {
			reasons.push("OUT_DIR_REALPATH_UNRESOLVABLE");
		}
	}
	if (existsSync(join(abs, IWAD01_COMPOSED_RECEIPT_FILENAME))) reasons.push("STALE_RECEIPT_PRESENT_IN_OUT_DIR");
	if (existsSync(join(abs, "phases"))) reasons.push("STALE_PHASE_ARTIFACTS_PRESENT_IN_OUT_DIR");
	if (existsSync(abs)) {
		let existing: string[] = [];
		try {
			existing = readdirSync(abs);
		} catch {
			reasons.push("OUT_DIR_UNREADABLE");
		}
		if (existing.length > 0) reasons.push("OUT_DIR_NOT_FRESH");
	}
	if (reasons.length > 0) return { ok: false, reasons };
	return { ok: true, abs, rel: toPosixRelative(repoRoot, abs) };
}

export interface Iwad01SourceEntry {
	readonly path: string;
	readonly sha256: string;
	readonly role: string;
}

export interface Iwad01SourceMeasurement {
	readonly entries: readonly Iwad01SourceEntry[];
	readonly failures: readonly string[];
	readonly closureFingerprint: string;
}

/** Measure the complete whole-file closure (path + sha256) from actual bytes. */
export function measureIwad01Source(
	repoRoot: string,
	roster: readonly Iwad01SourceInputSpec[] = IWAD01_COMPOSED_SOURCE_INPUTS,
): Iwad01SourceMeasurement {
	const entries: Iwad01SourceEntry[] = [];
	const failures: string[] = [];
	for (const spec of roster) {
		const abs = join(repoRoot, spec.path);
		if (!existsSync(abs)) {
			failures.push(`SOURCE_INPUT_ABSENT:${spec.path}`);
			continue;
		}
		entries.push({ path: spec.path, sha256: sha256File(abs), role: spec.role });
	}
	const lines = entries.map((e) => `${e.path}\0${e.sha256}\n`);
	return { entries, failures, closureFingerprint: sha256(lines.sort().join("")) };
}

// ============================================================================
// EXACT-SUBJECT GIT CONTEXT
// ============================================================================

export interface Iwad01GitSubjectReport {
	readonly failures: readonly string[];
	readonly head: string | null;
	readonly tree: string | null;
	readonly branch: string | null;
	readonly worktreeClean: boolean | null;
	readonly unexpectedEntries: readonly string[];
}

export function checkIwad01GitSubject(
	repoRoot: string,
	qualifyingRef: string,
	outDirRel: string,
): Iwad01GitSubjectReport {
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
	return { failures, head, tree, branch, worktreeClean: unexpectedEntries.length === 0, unexpectedEntries };
}

/** Confirm each roster path is a regular TRACKED BLOB at the qualifying commit. */
export function verifyIwad01RosterTrackedAtRef(
	repoRoot: string,
	ref: string,
	roster: readonly Iwad01SourceInputSpec[] = IWAD01_COMPOSED_SOURCE_INPUTS,
): string[] {
	const failures: string[] = [];
	for (const spec of roster) {
		const typeRun = git(repoRoot, ["cat-file", "-t", `${ref}:${spec.path}`]);
		if (typeRun.exit !== 0 || typeRun.out.trim() !== "blob") {
			failures.push(`ROSTER_NOT_TRACKED_BLOB_AT_REF:${spec.path}`);
		}
	}
	return failures;
}

// ============================================================================
// TOOLCHAIN PROBE
// ============================================================================

export interface Iwad01CampaignToolchain {
	readonly dafny: EffectiveTool;
	readonly z3: EffectiveTool;
	readonly node: EffectiveTool;
	readonly bun: EffectiveTool;
	readonly bunRuntimeVersion: string | null;
}

function probeIwad01Toolchain(): { toolchain: Iwad01CampaignToolchain; failures: string[] } {
	const failures: string[] = [];
	const dafny = probeTool("dafny", "--version");
	const z3 = probeTool("z3", "--version");
	const node = probeTool("node", "--version");
	const bun = probeTool("bun", "--version");
	const bunRuntimeVersion = (process.versions as Record<string, string | undefined>).bun ?? null;
	const toolchain: Iwad01CampaignToolchain = { dafny, z3, node, bun, bunRuntimeVersion };
	if (dafny.path === null) failures.push("EFFECTIVE_TOOL_MISSING:dafny");
	else {
		if (dafny.version !== "4.11.0") {
			failures.push(`EFFECTIVE_TOOL_NOT_PINNED:dafny:${String(dafny.version)}:expected=4.11.0`);
		}
		if (dafny.realPath === null || !dafny.realPath.startsWith("/nix/store/")) {
			failures.push(`EFFECTIVE_SOLVER_NOT_FROM_PINNED_ENVIRONMENT:dafny:${String(dafny.realPath)}`);
		}
	}
	// z3/node are recorded as observed; when present they must be the pinned ones.
	for (const [name, tool] of [["z3", z3], ["node", node]] as const) {
		if (tool.path === null) continue;
		if (tool.realPath === null || !tool.realPath.startsWith("/nix/store/")) {
			failures.push(`EFFECTIVE_TOOL_NOT_FROM_PINNED_ENVIRONMENT:${name}:${String(tool.realPath)}`);
		}
	}
	if (bunRuntimeVersion !== "1.4.4") failures.push(`BUN_RUNTIME_NOT_PINNED:${String(bunRuntimeVersion)}`);
	return { toolchain, failures };
}

// ============================================================================
// CAMPAIGN CONTEXT + ARTIFACT HELPERS
// ============================================================================

export interface Iwad01CampaignContext {
	readonly repoRoot: string;
	readonly outDirAbs: string;
	readonly outDirRel: string;
	readonly phasesDir: string;
	readonly invocationId: string;
	readonly argv: readonly string[];
	readonly qualifyingRef: string;
	readonly toolchain: Iwad01CampaignToolchain;
}

function iwad01PhaseDir(ctx: Iwad01CampaignContext, phaseId: Iwad01ComposedPhaseId): string {
	const dir = join(ctx.phasesDir, phaseId);
	mkdirSync(dir, { recursive: true });
	return dir;
}

function writeIwad01Artifact(
	ctx: Iwad01CampaignContext,
	phaseId: Iwad01ComposedPhaseId,
	fileName: string,
	content: string,
): Iwad01Artifact {
	const dir = iwad01PhaseDir(ctx, phaseId);
	const abs = join(dir, fileName);
	writeFileSync(abs, content);
	return { path: toPosixRelative(ctx.repoRoot, abs), sha256: sha256(content) };
}

function writeIwad01JsonArtifact(
	ctx: Iwad01CampaignContext,
	phaseId: Iwad01ComposedPhaseId,
	fileName: string,
	value: unknown,
): Iwad01Artifact {
	return writeIwad01Artifact(ctx, phaseId, fileName, `${JSON.stringify(value, null, 2)}\n`);
}

function deferredPhaseResult(phaseId: Iwad01ComposedPhaseId): Iwad01PhaseResult {
	return {
		phaseId,
		required: true,
		status: "NOT_EXECUTED",
		commands: [],
		executionCount: 0,
		expected: {},
		actual: { deferredByScope: "ACT-CLINEMM-IWAD-01-C17" },
		artifacts: [],
		failureReasons: [IWAD01_DEFERRED_PHASE_REASON],
	};
}

// ============================================================================
// PHASE 1 — MODEL_VERIFY_AUDIT (iwad01c6 + iwad01c7, verify AND audit each)
// ============================================================================

function runIwad01ModelVerifyAuditPhase(ctx: Iwad01CampaignContext): Iwad01PhaseResult {
	const phaseId: Iwad01ComposedPhaseId = "MODEL_VERIFY_AUDIT";
	const failures: string[] = [];
	const commands: Iwad01Command[] = [];
	const artifacts: Iwad01Artifact[] = [];
	const actualModels: Record<string, unknown> = {};
	const expectedModels: Record<string, unknown> = {};
	const dafnyBin = ctx.toolchain.dafny.path ?? "dafny";
	for (const spec of IWAD01_MODEL_EXPECTATIONS) {
		const abs = join(ctx.repoRoot, spec.modelRel);
		const modelSha = existsSync(abs) ? sha256File(abs) : null;
		if (modelSha === null) failures.push(`MODEL_ABSENT:${spec.tag}:${spec.modelRel}`);
		expectedModels[spec.tag] = { model: spec.modelRel, verified: spec.verified, errors: 0, auditFindings: 0 };

		const verifyRun = runChild([dafnyBin, "verify", spec.modelRel], { cwd: ctx.repoRoot, timeoutMs: 2_400_000 });
		commands.push(recordCommand(verifyRun));
		artifacts.push(writeIwad01Artifact(ctx, phaseId, `${spec.tag}.verify.log`, verifyRun.output));
		const auditRun = runChild([dafnyBin, "audit", spec.modelRel], { cwd: ctx.repoRoot, timeoutMs: 1_200_000 });
		commands.push(recordCommand(auditRun));
		artifacts.push(writeIwad01Artifact(ctx, phaseId, `${spec.tag}.audit.log`, auditRun.output));

		if (verifyRun.spawnFailed) failures.push(`VERIFY_SPAWN_FAILED:${spec.tag}`);
		if (verifyRun.timedOut) failures.push(`VERIFY_TIMED_OUT:${spec.tag}`);
		if (verifyRun.exit !== 0) failures.push(`VERIFY_NONZERO_EXIT:${spec.tag}:${String(verifyRun.exit)}`);
		const summary = parseIwad01DafnyVerifySummary(verifyRun.output);
		if (summary === null) failures.push(`VERIFY_SUMMARY_ABSENT:${spec.tag}`);
		else {
			if (summary.errors !== 0) failures.push(`VERIFY_ERRORS:${spec.tag}:${summary.errors}`);
			if (summary.timeouts !== 0) failures.push(`VERIFY_TIMEOUTS:${spec.tag}:${summary.timeouts}`);
			if (summary.verified !== spec.verified) {
				failures.push(`VERIFY_COUNT_DRIFT:${spec.tag}:expected=${spec.verified}:observed=${summary.verified}`);
			}
		}
		if (auditRun.spawnFailed) failures.push(`AUDIT_SPAWN_FAILED:${spec.tag}`);
		if (auditRun.timedOut) failures.push(`AUDIT_TIMED_OUT:${spec.tag}`);
		if (auditRun.exit !== 0) failures.push(`AUDIT_NONZERO_EXIT:${spec.tag}:${String(auditRun.exit)}`);
		const findings = parseIwad01DafnyAuditFindings(auditRun.output);
		if (findings === null) failures.push(`AUDIT_SUMMARY_ABSENT:${spec.tag}`);
		else if (findings !== 0) failures.push(`AUDIT_FINDINGS:${spec.tag}:${findings}`);
		if (/^Warning:/m.test(auditRun.output)) failures.push(`AUDIT_WARNING_PRESENT:${spec.tag}`);

		actualModels[spec.tag] = {
			model: spec.modelRel,
			sha256: modelSha,
			verified: summary?.verified ?? null,
			errors: summary?.errors ?? null,
			timeouts: summary?.timeouts ?? null,
			verifyExit: verifyRun.exit,
			auditExit: auditRun.exit,
			auditFindings: findings,
		};
	}
	artifacts.push(
		writeIwad01JsonArtifact(ctx, phaseId, "summary.json", {
			phaseId,
			models: actualModels,
			expected: expectedModels,
			failures,
			status: failures.length === 0 ? "PASS" : "FAIL",
		}),
	);
	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		commands,
		executionCount: commands.length,
		expected: { models: expectedModels },
		actual: { models: actualModels },
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// CAMPAIGN ENTRY POINT
// ============================================================================

export interface Iwad01CampaignResult {
	readonly exitCode: number;
	readonly receiptPath: string | null;
	readonly receipt: Record<string, unknown> | null;
	readonly stdout: string;
	readonly stderr: string;
}

/** Refuse the invocation before any phase execution (typed diagnostics only). */
function refuseInvocation(reasons: readonly string[]): Iwad01CampaignResult {
	const lines = ["IWAD01 composed campaign REFUSED before phase execution"];
	for (const reason of reasons) lines.push(`  reason: ${reason}`);
	return { exitCode: 2, receiptPath: null, receipt: null, stdout: `${lines.join("\n")}\n`, stderr: "" };
}

interface Iwad01ReceiptInput {
	readonly argv: readonly string[];
	readonly parsed: ParsedIwad01CampaignCli;
	readonly identity: { readonly executionOwnerAct: string; readonly evidenceRoot: string };
	readonly gitBefore: Iwad01GitSubjectReport;
	readonly gitAfter: Iwad01GitSubjectReport;
	readonly toolProbe: { readonly toolchain: Iwad01CampaignToolchain; readonly failures: readonly string[] };
	readonly sourceBefore: Iwad01SourceMeasurement;
	readonly sourceAfter: Iwad01SourceMeasurement;
	readonly drift: readonly string[];
	readonly phases: readonly Iwad01PhaseResult[];
	readonly preflightFailures: readonly string[];
	readonly verdictReasons: readonly string[];
	readonly composedPass: boolean;
	readonly aggregation: Iwad01Aggregation;
	readonly invocationId: string;
	readonly startedAt: string;
	readonly startedAtMs: number;
	readonly finishedAt: string;
	readonly outDirAbs: string;
}

/** Emit the honest (PARTIAL when incomplete) receipt into the confined out-dir. */
function writeIwad01Receipt(input: Iwad01ReceiptInput): Iwad01CampaignResult {
	const {
		argv,
		parsed,
		identity,
		gitBefore,
		gitAfter,
		toolProbe,
		sourceBefore,
		sourceAfter,
		drift,
		phases,
		preflightFailures,
		verdictReasons,
		composedPass,
		aggregation,
		invocationId,
		startedAt,
		startedAtMs,
		finishedAt,
		outDirAbs,
	} = input;
	const receipt: Record<string, unknown> = {
		schema: IWAD01_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: IWAD01_COMPOSED_ACT_ID,
		campaignDefinitionAct: IWAD01_COMPOSED_ACT_ID,
		executionOwnerAct: identity.executionOwnerAct,
		bindingKind: IWAD01_COMPOSED_BINDING_KIND,
		subject: { id: IWAD01_COMPOSED_SUBJECT_ID, scope: IWAD01_COMPOSED_SCOPE },
		declaredPhaseRoster: [...IWAD01_COMPOSED_PHASE_ROSTER],
		c17ExecutedPhases: [...IWAD01_C17_EXECUTED_PHASES],
		c17DeferredPhases: [...IWAD01_C17_DEFERRED_PHASES],
		invocation: {
			id: invocationId,
			runner: RUNNER_REL_PATH,
			argv: [...argv],
			cwd: REPO_ROOT,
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
			pinnedExpectations: { dafny: "4.11.0", bun: "1.4.4" },
			flakeLockSha256:
				sourceBefore.entries.find((entry) => entry.path === "tools/formal-verification/flake.lock")?.sha256 ?? null,
		},
		sourceInputs: {
			before: sourceBefore.entries,
			after: sourceAfter.entries,
			drift: [...drift],
			failures: [...sourceBefore.failures],
			closureFingerprintBefore: sourceBefore.closureFingerprint,
			closureFingerprintAfter: sourceAfter.closureFingerprint,
			closureRoster: IWAD01_COMPOSED_SOURCE_INPUTS.map((spec) => spec.path),
		},
		phases,
		finalComposedQualification: {
			phaseId: IWAD01_FINAL_PHASE_ID,
			status: composedPass ? "PASS" : "INCOMPLETE",
			suppliedByUser: false,
			derivedFrom: [...IWAD01_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...IWAD01_COMPOSED_PHASE_ROSTER],
			includedPhases: aggregation.includedPhases,
			reasons: [...verdictReasons],
		},
		preflightFailures: [...preflightFailures],
		verdict: composedPass ? "COMPOSED_PASS" : "COMPOSED_INCOMPLETE",
		evidenceLabel: "SYNTHETIC_REAL",
		productionRuntimeDelta: "NONE",
		acceptedCurrentClaimed: false,
	};

	const receiptPath = join(outDirAbs, IWAD01_COMPOSED_RECEIPT_FILENAME);
	writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);

	const finalRecord = receipt.finalComposedQualification as Record<string, unknown>;
	const summaryLines = [
		`IWAD01 composed campaign invocation=${invocationId}`,
		`qualifyingRef=${parsed.ref} head=${String(gitBefore.head)} tree=${String(gitBefore.tree)}`,
		`phases=${phases.map((phase) => `${phase.phaseId}:${phase.status}`).join(" ")}`,
		`final=${String(finalRecord.status)}`,
		`verdict=${String(receipt.verdict)} reasons=${verdictReasons.length}`,
		`receipt=${toPosixRelative(REPO_ROOT, receiptPath)}`,
	];
	for (const reason of verdictReasons.slice(0, 40)) summaryLines.push(`  reason: ${reason}`);

	// An honest PARTIAL (incomplete) receipt is emitted and this runner exits 0:
	// the receipt itself is the fail-closed artifact — final acceptance is
	// refused by the typed validator, never claimed here.
	return {
		exitCode: 0,
		receiptPath,
		receipt,
		stdout: `${summaryLines.join("\n")}\n`,
		stderr: "",
	};
}

export function runIwad01Campaign(
	argv: readonly string[],
	env: Readonly<Record<string, string | undefined>> = process.env,
): Iwad01CampaignResult {
	const startedAt = isoNow();
	const startedAtMs = Date.now();
	const invocationId = `iwad01-${process.pid}-${startedAtMs}`;
	const preflightFailures: string[] = [];

	const parsed = parseIwad01CampaignArgs(argv);
	if (!parsed.ok || parsed.ref === null || parsed.outDir === null) {
		return refuseInvocation(parsed.errors);
	}
	const identity = resolveIwad01CampaignIdentity(env);
	if (!identity.ok) return refuseInvocation(identity.reasons);
	const outDir = resolveIwad01ConfinedOutputDir(REPO_ROOT, parsed.outDir, identity.evidenceRoot);
	if (!outDir.ok) return refuseInvocation(outDir.reasons);

	const gitBefore = checkIwad01GitSubject(REPO_ROOT, parsed.ref, outDir.rel);
	if (gitBefore.failures.length > 0) return refuseInvocation(gitBefore.failures);
	const trackedFailures = verifyIwad01RosterTrackedAtRef(REPO_ROOT, parsed.ref);
	if (trackedFailures.length > 0) return refuseInvocation(trackedFailures);

	const toolProbe = probeIwad01Toolchain();
	preflightFailures.push(...toolProbe.failures);

	const sourceBefore = measureIwad01Source(REPO_ROOT);
	preflightFailures.push(...sourceBefore.failures);

	mkdirSync(join(outDir.abs, "phases"), { recursive: true });
	const ctx: Iwad01CampaignContext = {
		repoRoot: REPO_ROOT,
		outDirAbs: outDir.abs,
		outDirRel: outDir.rel,
		phasesDir: join(outDir.abs, "phases"),
		invocationId,
		argv: [...argv],
		qualifyingRef: parsed.ref,
		toolchain: toolProbe.toolchain,
	};

	// C17 execution subset: ONLY the first declared phase executes. Every other
	// declared phase is explicitly NOT_EXECUTED (zero claimed executions).
	const phases: Iwad01PhaseResult[] = [runIwad01ModelVerifyAuditPhase(ctx)];
	for (const deferred of IWAD01_C17_DEFERRED_PHASES) phases.push(deferredPhaseResult(deferred));

	const gitAfter = checkIwad01GitSubject(REPO_ROOT, parsed.ref, outDir.rel);
	const sourceAfter = measureIwad01Source(REPO_ROOT);
	const postFailures: string[] = [...gitAfter.failures, ...sourceAfter.failures];
	const drift: string[] = [];
	const afterByPath = new Map(sourceAfter.entries.map((e) => [e.path, e.sha256] as const));
	for (const entry of sourceBefore.entries) {
		const after = afterByPath.get(entry.path);
		if (after === undefined) drift.push(`SOURCE_INPUT_VANISHED:${entry.path}`);
		else if (after !== entry.sha256) drift.push(`SOURCE_INPUT_DRIFT:${entry.path}`);
	}
	if (drift.length > 0) postFailures.push(...drift);
	if (sourceBefore.closureFingerprint !== sourceAfter.closureFingerprint) {
		postFailures.push("SOURCE_CLOSURE_FINGERPRINT_DRIFT");
	}

	const aggregation = aggregateIwad01ComposedQualification(phases);
	const verdictReasons = [...preflightFailures, ...aggregation.reasons, ...postFailures];
	const composedPass = verdictReasons.length === 0 && aggregation.status === "PASS";
	const finishedAt = isoNow();
	return writeIwad01Receipt({
		argv,
		parsed,
		identity,
		gitBefore,
		gitAfter,
		toolProbe,
		sourceBefore,
		sourceAfter,
		drift,
		phases,
		preflightFailures,
		verdictReasons,
		composedPass,
		aggregation,
		invocationId,
		startedAt,
		startedAtMs,
		finishedAt,
		outDirAbs: outDir.abs,
	});
}

// The native composed campaign CLI entrypoint. Invoked by the selective
// transport with the fixed argv shape `--ref <40hex> --out-dir <relative>`.
if (import.meta.main) {
	const result = runIwad01Campaign(process.argv.slice(2));
	if (result.stdout) process.stdout.write(result.stdout);
	if (result.stderr) process.stderr.write(result.stderr);
	process.exit(result.exitCode);
}
