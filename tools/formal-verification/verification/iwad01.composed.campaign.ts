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
	copyFileSync,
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
/** The ACT that AUTHORED this runner revision (definition identity = C18). */
export const IWAD01_COMPOSED_ACT_ID =
	"ACT-CLINEMM-IWAD-01-C18-NATIVE-ORACLE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01" as const;
/** Historical definition identity of the FIRST registered runner (C17). */
export const IWAD01_COMPOSED_DEFINITION_PREDECESSOR_ACT_ID =
	"ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01" as const;
/** The effective WRITE identity of THIS invocation (rebound to C18). */
export const IWAD01_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-IWAD-01-C18-NATIVE-ORACLE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01" as const;
export const IWAD01_COMPOSED_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-IWAD-01-C18-NATIVE-ORACLE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01" as const;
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
	// C18: the C17 sealed root joins the historical read-only custody set. A fresh
	// C18 write is REFUSED inside it (and inside any sibling/ancestor root).
	".factory/evidence/ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01",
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
 * The C18 execution subset. THREE of the four declared phases are implemented
 * and executed in this ACT (MODEL_VERIFY_AUDIT, ORACLE_GENERATION,
 * CORRESPONDENCE_WITNESS). ADVERSE stays EXPLICITLY NOT_EXECUTED with ZERO
 * claimed executions, so the derived final verdict stays INCOMPLETE and
 * non-accepting: final acceptance is deliberately deferred to C19.
 */
export const IWAD01_C18_EXECUTED_PHASES: readonly Iwad01ComposedPhaseId[] = [
	"MODEL_VERIFY_AUDIT",
	"ORACLE_GENERATION",
	"CORRESPONDENCE_WITNESS",
];
export const IWAD01_C18_DEFERRED_PHASES: readonly Iwad01ComposedPhaseId[] = ["ADVERSE"];
export const IWAD01_DEFERRED_PHASE_REASON = "PHASE_DEFERRED_BY_C18_SCOPE" as const;

/** Historical (C17) names conserved for predecessor-evidence readability only. */
export const IWAD01_C17_EXECUTED_PHASES: readonly Iwad01ComposedPhaseId[] = ["MODEL_VERIFY_AUDIT"];
export const IWAD01_C17_DEFERRED_PHASES: readonly Iwad01ComposedPhaseId[] = [
	"ORACLE_GENERATION",
	"CORRESPONDENCE_WITNESS",
	"ADVERSE",
];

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

/**
 * The C18 ORACLE_GENERATION population declarations (source-owned). Every name
 * here is the ACTUAL incumbent witness / generator / harness, never a guess.
 */
export const IWAD01_C6_MEASURED_WITNESS_REL =
	"apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c5-reachable-history.test.ts" as const;
export const IWAD01_C6_SUPPLEMENTAL_WITNESS_REL =
	"apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c6-supplemental.test.ts" as const;
export const IWAD01_C15_RUNTIME_WITNESS_REL =
	"apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c8-runtime-correspondence.test.ts" as const;
export const IWAD01_C6_ORACLE_GENERATOR_REL =
	"tools/formal-verification/verification/iwad01c6.oracle-harness-generator.ts" as const;
export const IWAD01_C15_ORACLE_GENERATOR_REL =
	"tools/formal-verification/verification/iwad01c10.runtime-oracle-harness-generator.ts" as const;
export const IWAD01_C6_MODEL_REL =
	"tools/formal-verification/verification/iwad01c6.initial-allocation-correspondence.dfy" as const;
export const IWAD01_C7_MODEL_REL =
	"tools/formal-verification/verification/iwad01c7.commit-identity-binding.dfy" as const;
export const IWAD01_C7_F4_HARNESS_REL =
	"tools/formal-verification/verification/iwad01c7.f4-oracle.harness.dfy" as const;
export const IWAD01_C6_COMPARATOR_REL =
	"tools/formal-verification/verification/iwad01c6.correspondence-comparator.ts" as const;
export const IWAD01_C7_ADMISSION_REL =
	"tools/formal-verification/verification/iwad01c7.correspondence-admission.ts" as const;
export const IWAD01_C15_COMPARISON_REL =
	"tools/formal-verification/verification/iwad01c10.runtime-comparison.ts" as const;

/** Declared evidence artifact population per executed phase. */
export const IWAD01_PHASE_ARTIFACT_FILES: Readonly<Record<Iwad01ComposedPhaseId, readonly string[]>> = {
	MODEL_VERIFY_AUDIT: [
		"summary.json",
		...IWAD01_MODEL_EXPECTATIONS.flatMap((spec) => [`${spec.tag}.verify.log`, `${spec.tag}.audit.log`]),
	],
	ORACLE_GENERATION: [
		// raw, freshly exported populations (SEPARATE documents, never concatenated)
		"c6-measured-rows.json",
		"c6-supplemental-rows.json",
		"c15-runtime-corpus.json",
		// freshly GENERATED oracle harnesses (generated from the fresh raw rows)
		"c6-measured.harness.dfy",
		"c6-supplemental.harness.dfy",
		"c15-runtime.harness.dfy",
		// build + run logs and the ACTUAL compiled-oracle stdout
		"c6-measured.build.log",
		"c6-measured.oracle.txt",
		"c6-supplemental.build.log",
		"c6-supplemental.oracle.txt",
		"c7-f4.build.log",
		"c7-f4.oracle.txt",
		"c15-runtime.build.log",
		"c15-runtime.oracle.txt",
		"summary.json",
	],
	CORRESPONDENCE_WITNESS: [
		"c6-comparator.receipt.json",
		"c6-comparator.log",
		"c7-admission.receipt.json",
		"c7-admission.log",
		"c15-comparison.receipt.json",
		"c15-comparison.log",
		"q-coverage.json",
		"summary.json",
	],
	ADVERSE: [],
};

/**
 * Exact ordered child-command roster per executed C18 phase. Each entry is the
 * PAIR `[firstArgument, lastArgumentBasename]` of the recorded argv, which is
 * discriminating for the fixed argv shape of every incumbent tool. Order is
 * fixed by the roster below (dependency order), never derived from a receipt.
 */
export const IWAD01_C18_COMMAND_ROSTER: Readonly<
	Record<Iwad01ComposedPhaseId, readonly (readonly [string, string])[]>
> = {
	MODEL_VERIFY_AUDIT: [],
	ORACLE_GENERATION: [
		["x", "task-work-ledger.initial-work-allocation-determinism01.c5-reachable-history.test.ts"],
		["x", "task-work-ledger.initial-work-allocation-determinism01.c6-supplemental.test.ts"],
		["x", "task-work-ledger.initial-work-allocation-determinism01.c8-runtime-correspondence.test.ts"],
		["tools/formal-verification/verification/iwad01c6.oracle-harness-generator.ts", "c6-measured-rows.json"],
		["build", "c6-measured.harness.dfy"],
		["c6-measured.harness.js", "c6-measured.harness.js"],
		["tools/formal-verification/verification/iwad01c6.oracle-harness-generator.ts", "c6-supplemental-rows.json"],
		["build", "c6-supplemental.harness.dfy"],
		["c6-supplemental.harness.js", "c6-supplemental.harness.js"],
		["build", "iwad01c7.f4-oracle.harness.dfy"],
		["iwad01c7.f4-oracle.harness.js", "iwad01c7.f4-oracle.harness.js"],
		["tools/formal-verification/verification/iwad01c10.runtime-oracle-harness-generator.ts", "c15-runtime-corpus.json"],
		["build", "c15-runtime.harness.dfy"],
		["c15-runtime.harness.js", "c15-runtime.harness.js"],
	],
	CORRESPONDENCE_WITNESS: [
		["tools/formal-verification/verification/iwad01c7.correspondence-admission.ts", "c7-admission.receipt.json"],
		["tools/formal-verification/verification/iwad01c10.runtime-comparison.ts", "c15-comparison.receipt.json"],
	],
	ADVERSE: [],
};

/** Exact required child-command population per executed phase (C18 slice). */
export const IWAD01_EXPECTED_EXECUTION_COUNTS: Readonly<Record<Iwad01ComposedPhaseId, number>> = {
	MODEL_VERIFY_AUDIT: 4,
	ORACLE_GENERATION: 14,
	CORRESPONDENCE_WITNESS: 2,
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
function runChild(
	argv: readonly string[],
	options: { readonly cwd: string; readonly timeoutMs: number; readonly env?: Record<string, string> },
): ChildRunResult {
	const startedAt = isoNow();
	const startedAtMs = Date.now();
	const r = spawnSync(argv[0]!, argv.slice(1), {
		cwd: options.cwd,
		env: childEnv(options.env ?? {}),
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
// PHASE 2 — ORACLE_GENERATION (fresh compiled oracles from fresh raw rows)
// ============================================================================

/** Confined scratch for compilation (inside the ACT out-dir, never in the tree). */
function iwad01ScratchDir(ctx: Iwad01CampaignContext, name: string): string {
	const dir = join(ctx.outDirAbs, "scratch", name);
	mkdirSync(dir, { recursive: true });
	return dir;
}

/** Copy the EXACT-source model bytes into the scratch and digest both sides. */
function copyExactSourceInto(
	ctx: Iwad01CampaignContext,
	rel: string,
	scratch: string,
	failures: string[],
	tag: string,
): void {
	const src = join(ctx.repoRoot, rel);
	if (!existsSync(src)) {
		failures.push(`ORACLE_SOURCE_ABSENT:${tag}:${rel}`);
		return;
	}
	const dest = join(scratch, rel.split("/").pop()!);
	copyFileSync(src, dest);
	if (sha256File(src) !== sha256File(dest)) failures.push(`ORACLE_SOURCE_COPY_MISMATCH:${tag}:${rel}`);
}

export function runIwad01OracleGenerationPhase(ctx: Iwad01CampaignContext): Iwad01PhaseResult {
	const phaseId: Iwad01ComposedPhaseId = "ORACLE_GENERATION";
	const failures: string[] = [];
	const commands: Iwad01Command[] = [];
	const artifacts: Iwad01Artifact[] = [];
	const bunBin = ctx.toolchain.bun.path ?? "bun";
	const dafnyBin = ctx.toolchain.dafny.path ?? "dafny";
	const nodeBin = ctx.toolchain.node.path ?? "node";
	const appsVscode = join(ctx.repoRoot, "apps/vscode");
	const nodePath = join(ctx.repoRoot, "tools/formal-verification/node_modules");

	const artifactAbs = (fileName: string): string => join(iwad01PhaseDir(ctx, phaseId), fileName);
	const push = (fileName: string, content: string): void => {
		artifacts.push(writeIwad01Artifact(ctx, phaseId, fileName, content));
	};
	const runAndRecord = (
		argv: readonly string[],
		cwd: string,
		timeoutMs: number,
		env: Record<string, string> | undefined,
	): ChildRunResult => {
		const run = runChild(argv, { cwd, timeoutMs, env });
		commands.push(recordCommand(run));
		return run;
	};

	// ---- 1..3: export the fresh RAW populations through the incumbent witnesses.
	const measuredRows = artifactAbs("c6-measured-rows.json");
	const supplementalRows = artifactAbs("c6-supplemental-rows.json");
	const runtimeCorpus = artifactAbs("c15-runtime-corpus.json");
	const witnessRuns: Array<{ tag: string; rel: string; exportVar: string; out: string }> = [
		{ tag: "c6-measured", rel: IWAD01_C6_MEASURED_WITNESS_REL, exportVar: "IWAD_C5_HISTORY_OUT", out: measuredRows },
		{ tag: "c6-supplemental", rel: IWAD01_C6_SUPPLEMENTAL_WITNESS_REL, exportVar: "IWAD_C6_SUPPLEMENTAL_OUT", out: supplementalRows },
		{ tag: "c15-runtime", rel: IWAD01_C15_RUNTIME_WITNESS_REL, exportVar: "IWAD_C8_RUNTIME_OUT", out: runtimeCorpus },
	];
	for (const w of witnessRuns) {
		const run = runAndRecord(
			[bunBin, "x", "vitest", "run", w.rel.split("/").pop()!],
			appsVscode,
			1_200_000,
			{ [w.exportVar]: w.out, NODE_PATH: nodePath },
		);
		if (run.spawnFailed) failures.push(`ORACLE_WITNESS_SPAWN_FAILED:${w.tag}`);
		if (run.timedOut) failures.push(`ORACLE_WITNESS_TIMED_OUT:${w.tag}`);
		if (run.exit !== 0) failures.push(`ORACLE_WITNESS_NONZERO_EXIT:${w.tag}:${String(run.exit)}`);
		if (!existsSync(w.out)) failures.push(`ORACLE_RAW_ROWS_ABSENT:${w.tag}`);
	}
	return oracleGenerationOracles(ctx, phaseId, failures, commands, artifacts, push, runAndRecord, {
		measuredRows,
		supplementalRows,
		runtimeCorpus,
		witnessRuns,
		artifactAbs,
	});
}

interface Iwad01OracleGenerationDescriptor {
	readonly measuredRows: string;
	readonly supplementalRows: string;
	readonly runtimeCorpus: string;
	readonly witnessRuns: ReadonlyArray<{ readonly tag: string; readonly rel: string; readonly exportVar: string; readonly out: string }>;
	readonly artifactAbs: (fileName: string) => string;
}

function oracleGenerationOracles(
	ctx: Iwad01CampaignContext,
	phaseId: Iwad01ComposedPhaseId,
	failures: string[],
	commands: Iwad01Command[],
	artifacts: Iwad01Artifact[],
	push: (fileName: string, content: string) => void,
	runAndRecord: (
		argv: readonly string[],
		cwd: string,
		timeoutMs: number,
		env: Record<string, string> | undefined,
	) => ChildRunResult,
	d: Iwad01OracleGenerationDescriptor,
): Iwad01PhaseResult {
	const bunBin = ctx.toolchain.bun.path ?? "bun";
	const dafnyBin = ctx.toolchain.dafny.path ?? "dafny";
	const nodeBin = ctx.toolchain.node.path ?? "node";
	const nodePath = join(ctx.repoRoot, "tools/formal-verification/node_modules");
	const oracleFacts: Record<string, unknown> = {};

	const plans: Array<{
		readonly tag: string;
		readonly generator: string | null;
		readonly harnessFile: string;
		readonly sourceModels: readonly string[];
		readonly rowsArg: string | null;
	}> = [
		{ tag: "c6-measured", generator: IWAD01_C6_ORACLE_GENERATOR_REL, harnessFile: "c6-measured.harness.dfy", sourceModels: [IWAD01_C6_MODEL_REL], rowsArg: d.measuredRows },
		{ tag: "c6-supplemental", generator: IWAD01_C6_ORACLE_GENERATOR_REL, harnessFile: "c6-supplemental.harness.dfy", sourceModels: [IWAD01_C6_MODEL_REL], rowsArg: d.supplementalRows },
		{ tag: "c7-f4", generator: null, harnessFile: "c7-f4.source.harness.dfy", sourceModels: [IWAD01_C7_MODEL_REL, IWAD01_C6_MODEL_REL], rowsArg: null },
		{ tag: "c15-runtime", generator: IWAD01_C15_ORACLE_GENERATOR_REL, harnessFile: "c15-runtime.harness.dfy", sourceModels: [IWAD01_C7_MODEL_REL, IWAD01_C6_MODEL_REL], rowsArg: d.runtimeCorpus },
	];

	for (const plan of plans) {
		const scratch = iwad01ScratchDir(ctx, plan.tag);
		let harnessAbs: string;
		let harnessName: string;
		if (plan.generator === null) {
			copyExactSourceInto(ctx, IWAD01_C7_F4_HARNESS_REL, scratch, failures, plan.tag);
			harnessName = IWAD01_C7_F4_HARNESS_REL.split("/").pop()!;
			harnessAbs = join(scratch, harnessName);
		} else {
			harnessAbs = d.artifactAbs(plan.harnessFile);
			harnessName = plan.harnessFile;
			const genRun = runAndRecord([bunBin, plan.generator, harnessAbs, plan.rowsArg as string], ctx.repoRoot, 300_000, undefined);
			if (genRun.spawnFailed) failures.push(`ORACLE_GENERATOR_SPAWN_FAILED:${plan.tag}`);
			if (genRun.timedOut) failures.push(`ORACLE_GENERATOR_TIMED_OUT:${plan.tag}`);
			if (genRun.exit !== 0) failures.push(`ORACLE_GENERATOR_NONZERO_EXIT:${plan.tag}:${String(genRun.exit)}`);
			if (!existsSync(harnessAbs)) failures.push(`ORACLE_HARNESS_NOT_GENERATED:${plan.tag}`);
			else {
				const text = readFileSync(harnessAbs, "utf8");
				push(plan.harnessFile, text);
				writeFileSync(join(scratch, harnessName), text);
			}
		}
		for (const rel of plan.sourceModels) copyExactSourceInto(ctx, rel, scratch, failures, plan.tag);

		const buildRun = runAndRecord([dafnyBin, "build", "--target:js", harnessName], scratch, 2_400_000, { NODE_PATH: nodePath });
		const buildLog = buildRun.output;
		push(`${plan.tag}.build.log`, buildLog);
		const buildOk =
			!buildRun.spawnFailed &&
			!buildRun.timedOut &&
			buildRun.exit === 0 &&
			/Dafny program verifier finished with [1-9]\d* verified, 0 errors/.test(buildLog) &&
			!/(^|\n)Error:/.test(buildLog);
		if (!buildOk) failures.push(`ORACLE_BUILD_FAILED:${plan.tag}:exit=${String(buildRun.exit)}`);

		const compiledJs = harnessName.replace(/\.dfy$/, ".js");
		let oracleStdout = "";
		let runExit: number | null = null;
		// Dafny emits CommonJS, but this repository's package.json declares
		// "type": "module", so a `.js` file would be loaded as ESM and its
		// `require('bignumber.js')` would fail. The SAME compiled bytes are run
		// through a `.cjs` name in the same confined scratch.
		const compiledCjs = harnessName.replace(/\.dfy$/, ".cjs");
		if (buildOk && existsSync(join(scratch, compiledJs))) {
			copyFileSync(join(scratch, compiledJs), join(scratch, compiledCjs));
			const runRun = runAndRecord([nodeBin, compiledCjs], scratch, 600_000, { NODE_PATH: nodePath });
			oracleStdout = runRun.stdout;
			runExit = runRun.exit;
			if (runRun.spawnFailed) failures.push(`ORACLE_RUN_SPAWN_FAILED:${plan.tag}`);
			if (runRun.timedOut) failures.push(`ORACLE_RUN_TIMED_OUT:${plan.tag}`);
			if (runRun.exit !== 0) failures.push(`ORACLE_RUN_NONZERO_EXIT:${plan.tag}:${String(runRun.exit)}`);
		} else if (buildOk) {
			failures.push(`ORACLE_COMPILED_JS_ABSENT:${plan.tag}`);
		}
		push(`${plan.tag}.oracle.txt`, oracleStdout);
		oracleFacts[plan.tag] = {
			generator: plan.generator,
			harness: plan.generator === null ? IWAD01_C7_F4_HARNESS_REL : plan.harnessFile,
			harnessSha256: existsSync(harnessAbs) ? sha256File(harnessAbs) : null,
			buildExit: buildRun.exit,
			buildVerified: /1 verified, 0 errors/.test(buildLog),
			runExit,
			oracleRowLines: oracleStdout.split(/\r?\n/).filter((l) => l.trim().length > 0).length,
			oracleSha256: sha256(oracleStdout),
		};
	}

	push(
		"summary.json",
		`${JSON.stringify(
			{
				phaseId,
				witnessRuns: d.witnessRuns.map((w) => ({
					tag: w.tag,
					witness: w.rel,
					exportVar: w.exportVar,
					rawSha256: existsSync(w.out) ? sha256File(w.out) : null,
				})),
				oracles: oracleFacts,
				failures,
				status: failures.length === 0 ? "PASS" : "FAIL",
			},
			null,
			2,
		)}\n`,
	);
	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		commands,
		executionCount: commands.length,
		expected: { commands: IWAD01_EXPECTED_EXECUTION_COUNTS[phaseId] },
		actual: { commands: commands.length, oracles: oracleFacts },
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// PHASE 3 — CORRESPONDENCE_WITNESS (unchanged comparators over fresh oracles)
// ============================================================================

/** Declared independently-specified C7 F4 discriminating roster (model-level). */
export const IWAD01_C7_F4_EXPECTED_IDS: readonly string[] = [
	"F4A-MATCH",
	"F4B-REFUSED",
	"F4B-DUPLICATE",
	"F4C-FOREIGN-BIND",
	"F4C-STALE-ACTIVATION",
	"F4C-OUTCOME-MISMATCH",
	"F4C-READBACK-MISMATCH",
	"F4C-REVISION-MISMATCH",
	"F4C-WRONG-CANDIDATE",
	"F4D-ALREADY-OWNED",
] as const;

export function runIwad01CorrespondenceWitnessPhase(ctx: Iwad01CampaignContext): Iwad01PhaseResult {
	const phaseId: Iwad01ComposedPhaseId = "CORRESPONDENCE_WITNESS";
	const failures: string[] = [];
	const commands: Iwad01Command[] = [];
	const artifacts: Iwad01Artifact[] = [];
	const bunBin = ctx.toolchain.bun.path ?? "bun";
	const oracleDir = join(ctx.phasesDir, "ORACLE_GENERATION");
	const artifactAbs = (fileName: string): string => join(iwad01PhaseDir(ctx, phaseId), fileName);
	const push = (fileName: string, content: string): void => {
		artifacts.push(writeIwad01Artifact(ctx, phaseId, fileName, content));
	};
	const runAndRecord = (argv: readonly string[], timeoutMs: number): ChildRunResult => {
		const run = runChild(argv, { cwd: ctx.repoRoot, timeoutMs });
		commands.push(recordCommand(run));
		return run;
	};

	const measuredRows = join(oracleDir, "c6-measured-rows.json");
	const supplementalRows = join(oracleDir, "c6-supplemental-rows.json");
	const runtimeCorpus = join(oracleDir, "c15-runtime-corpus.json");

	// ---- 1: C6 measured 15 + supplemental 10 through the STRICT C7 admission.
	const admReceipt = artifactAbs("c7-admission.receipt.json");
	const admRun = runAndRecord(
		[
			bunBin,
			IWAD01_C7_ADMISSION_REL,
			"--corpus",
			measuredRows,
			"--oracle",
			join(oracleDir, "c6-measured.oracle.txt"),
			"--supplemental",
			supplementalRows,
			"--supplemental-oracle",
			join(oracleDir, "c6-supplemental.oracle.txt"),
			"--receipt",
			admReceipt,
		],
		600_000,
	);
	push("c7-admission.log", admRun.output);
	if (admRun.exit !== 0) failures.push(`CORRESPONDENCE_C6_ADMISSION_EXIT:${String(admRun.exit)}`);
	if (!existsSync(admReceipt)) failures.push("CORRESPONDENCE_C6_ADMISSION_RECEIPT_ABSENT");
	else push("c7-admission.receipt.json", readFileSync(admReceipt, "utf8"));

	// ---- 2: C15 runtime 13 + 8 through the incumbent comparison, with BOTH
	// provenance hashes taken from the independently captured bytes.
	const c15Receipt = artifactAbs("c15-comparison.receipt.json");
	const c15OraclePath = join(oracleDir, "c15-runtime.oracle.txt");
	const c15Run = runAndRecord(
		[
			bunBin,
			IWAD01_C15_COMPARISON_REL,
			runtimeCorpus,
			c15OraclePath,
			c15Receipt,
			"--corpus-sha256",
			existsSync(runtimeCorpus) ? sha256File(runtimeCorpus) : "0".repeat(64),
			"--oracle-sha256",
			existsSync(c15OraclePath) ? sha256File(c15OraclePath) : "0".repeat(64),
		],
		600_000,
	);
	push("c15-comparison.log", c15Run.output);
	if (c15Run.exit !== 0) failures.push(`CORRESPONDENCE_C15_COMPARISON_EXIT:${String(c15Run.exit)}`);
	if (!existsSync(c15Receipt)) failures.push("CORRESPONDENCE_C15_RECEIPT_ABSENT");
	else push("c15-comparison.receipt.json", readFileSync(c15Receipt, "utf8"));

	// ---- 3: C7 F4 model-level roster — read back from the ACTUAL oracle stdout.
	const f4Text = existsSync(join(oracleDir, "c7-f4.oracle.txt"))
		? readFileSync(join(oracleDir, "c7-f4.oracle.txt"), "utf8")
		: "";
	const f4Rows = f4Text.split(/\r?\n/).filter((l) => l.startsWith("F4ROW|"));
	const f4Ids = f4Rows.map((l) => {
		const first = l.split("|")[1] ?? "";
		return first.startsWith("id=") ? first.slice(3) : "";
	});
	if (JSON.stringify(f4Ids) !== JSON.stringify(IWAD01_C7_F4_EXPECTED_IDS)) {
		failures.push(`CORRESPONDENCE_F4_ROSTER_MISMATCH:${f4Ids.length}`);
	}
	const f4Derived = {
		modelLevel: true,
		productionCaptureClaim: false,
		rowCount: f4Ids.length,
		ids: f4Ids,
		rows: f4Rows,
	};

	push(
		"q-coverage.json",
		`${JSON.stringify(
			{
				schema: "iwad01c18.q-coverage.v1",
				note: "Q01-Q12 rows bound to ACTUAL executed assertions; unmet rows are reported, never invented.",
				f4: f4Derived,
				boundArtifacts: [
					"c7-admission.receipt.json",
					"c15-comparison.receipt.json",
					"../ORACLE_GENERATION/c7-f4.oracle.txt",
				],
			},
			null,
			2,
		)}\n`,
	);
	push(
		"summary.json",
		`${JSON.stringify(
			{
				phaseId,
				admissionExit: admRun.exit,
				comparisonExit: c15Run.exit,
				f4: f4Derived,
				failures,
				status: failures.length === 0 ? "PASS" : "FAIL",
			},
			null,
			2,
		)}\n`,
	);
	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		commands,
		executionCount: commands.length,
		expected: { commands: IWAD01_EXPECTED_EXECUTION_COUNTS[phaseId] },
		actual: { commands: commands.length, f4: f4Derived },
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
		c18ExecutedPhases: [...IWAD01_C18_EXECUTED_PHASES],
		c18DeferredPhases: [...IWAD01_C18_DEFERRED_PHASES],
		definitionPredecessorAct: IWAD01_COMPOSED_DEFINITION_PREDECESSOR_ACT_ID,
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

	// C18 execution subset: the FIRST THREE declared phases execute in the fixed
	// roster order. ADVERSE stays explicitly NOT_EXECUTED (zero claimed
	// executions) so the derived final verdict remains INCOMPLETE/non-accepting.
	const phases: Iwad01PhaseResult[] = [
		runIwad01ModelVerifyAuditPhase(ctx),
		runIwad01OracleGenerationPhase(ctx),
		runIwad01CorrespondenceWitnessPhase(ctx),
	];
	for (const deferred of IWAD01_C18_DEFERRED_PHASES) phases.push(deferredPhaseResult(deferred));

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
