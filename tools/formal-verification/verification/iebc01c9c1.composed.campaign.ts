/**
 * ACT-CLINEMM-IEBC-01-C9-C1 — the SIXTH native composed-proof family: the IEBC
 * executable composed source-qualification campaign.
 *
 * One process executes the fixed, repo-owned FIVE-phase roster (Q / F / M / X /
 * ADVERSE) on an EXACT COMMITTED subject and writes a machine-readable receipt
 * into an ACT-owned invocation directory. It never mutates the subject, never
 * trusts a stale output, never accepts a caller-supplied verdict and never
 * emits a composed PASS unless every required phase actually executed.
 *
 * Invocation (inside the pinned `nix develop path:./tools/formal-verification`
 * shell, which the native selector supplies):
 *
 *   bun tools/formal-verification/verification/iebc01c9c1.composed.campaign.ts \
 *     --ref <QUALIFYING_HEAD> --out-dir <fresh ACT-owned invocation directory>
 *
 * SOURCE QUALIFICATION ONLY. Nothing here registers a route, writes an accepted
 * index or computes CURRENT.
 */

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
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
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
	IEBC01_C9_ADVERSE_VARIANTS,
	IEBC01_C9_COMPOSED_ACT_ID,
	IEBC01_C9_COMPOSED_ENTRYPOINT,
	IEBC01_C9_COMPOSED_EVIDENCE_ROOT,
	IEBC01_C9_COMPOSED_EXECUTION_OWNER_ACT_ID,
	IEBC01_C9_COMPOSED_PHASE_ROSTER,
	IEBC01_C9_COMPOSED_RECEIPT_FILENAME,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IEBC01_C9_COMPOSED_SCOPE,
	IEBC01_C9_COMPOSED_SUBJECT_ID,
	IEBC01_C9_FINAL_PHASE_ID,
	IEBC01_C9_FORMAL_TARGETS,
	IEBC01_C9_MUTANT_VARIANTS,
	IEBC01_C9_MUTANT_VARIANT_COUNT,
	IEBC01_C9_PHASE_EXPECTED_EXIT,
	IEBC01_C9_X_ROSTER_KEYS,
	IEBC01_C9_X_ROSTER_SIZE,
	IEBC01_C9_X_ROSTER_PATH,
	type Iebc01C9ComposedPhaseId,
} from "./iebc01c9c1.composed.roster.ts";

export {
	IEBC01_C9_COMPOSED_ACT_ID,
	IEBC01_C9_COMPOSED_EVIDENCE_ROOT,
	IEBC01_C9_COMPOSED_EXECUTION_OWNER_ACT_ID,
	IEBC01_C9_COMPOSED_PHASE_ROSTER,
	IEBC01_C9_COMPOSED_RECEIPT_FILENAME,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IEBC01_C9_COMPOSED_SCOPE,
	IEBC01_C9_COMPOSED_SUBJECT_ID,
	IEBC01_C9_FINAL_PHASE_ID,
	IEBC01_C9_MUTANT_VARIANTS,
	IEBC01_C9_X_ROSTER_KEYS,
};

/** The campaign's export surface for the status modules. */
export {
	IEBC01_C9_COMPOSED_ENTRYPOINT,
	IEBC01_C9_COMPOSED_EXECUTION_OWNER_ACT_ID as IEBC01_C9_EXECUTION_OWNER_ACT_ID,
	IEBC01_C9_MUTANT_VARIANT_COUNT,
	IEBC01_C9_X_ROSTER_SIZE,
} from "./iebc01c9c1.composed.roster.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");

/**
 * The FIXED scoped Q suite roster: the real IEBC policy / persistence /
 * retention / export / evidence / conservation suites. Each entry is executed
 * as its own child vitest invocation on the exact committed repo path.
 */
export const IEBC01_C9_Q_SUITE_ROSTER: readonly string[] = [
	"apps/vscode/src/sdk/__tests__/incident-evidence-bounded-conservation01.iebc01.test.ts",
	"apps/vscode/src/sdk/__tests__/manual-incident-evidence-budget-conservation01.iebc01.test.ts",
	"apps/vscode/src/sdk/__tests__/configurable-incident-budget-and-critical-evidence-conservation01.iebc01-c2.test.ts",
	"apps/vscode/src/sdk/__tests__/eight-mib-default-and-native-qualification-closure01.iebc01-c4.test.ts",
	"apps/vscode/src/sdk/__tests__/durable-quota-truth-and-native-qualification-closure01.iebc01-c5.test.ts",
	"apps/vscode/src/sdk/__tests__/exact-subject-oracle-correspondence01.iebc01c8-measured.test.ts",
	"apps/vscode/src/sdk/__tests__/exact-subject-oracle-correspondence01.iebc01c8-f04identity.test.ts",
	"apps/vscode/src/sdk/__tests__/exact-subject-oracle-correspondence01.iebc01c8-f04stale.test.ts",
	// R06 — the omitted C3 and C6 qualification closures.
	"apps/vscode/src/sdk/__tests__/exact-budget-authority-and-formal-qualification01.iebc01-c3.test.ts",
	"apps/vscode/src/sdk/__tests__/exact-subject-formal-and-native-current-closure01.iebc01-c6.test.ts",
	// R06 — real F05 / necessary C7/C8 witnesses.
	"apps/vscode/src/sdk/__tests__/exact-subject-f05-real-seam-red01.iebc01c7.test.ts",
	"apps/vscode/src/sdk/__tests__/exact-subject-oracle-correspondence01.iebc01c8-f04exact.test.ts",
	"apps/vscode/src/sdk/__tests__/exact-subject-oracle-correspondence01.iebc01c8-f06boundary.test.ts",
	// R06 — TDP-04 source-scoped suites.
	"apps/vscode/src/sdk/__tests__/tdp04.real-capture.test.ts",
	"apps/vscode/src/sdk/__tests__/tdp04.decomposition-profiler.test.ts",
	"apps/vscode/src/sdk/__tests__/tdp04.operator-analysis.test.ts",
	// R06 — automatic-incident capture / export / persistence suites.
	"apps/vscode/src/sdk/__tests__/automatic-incident-capture-export01.aice01.test.ts",
	"apps/vscode/src/sdk/__tests__/automatic-incident-export-gap01.aice01.test.ts",
	"apps/vscode/src/sdk/__tests__/automatic-incident-export01.aice01.test.ts",
	"apps/vscode/src/sdk/__tests__/automatic-incident-persistence01.aice01.test.ts",
];

/**
 * R06 — the FIXED explicit coverage→suite/phase map, frozen BEFORE execution.
 * Every scoped obligation names the suite(s) or the campaign phase that
 * discharges it; no coverage scope is output-driven or pruned at runtime.
 */
export const IEBC01_C9_Q_COVERAGE_MAP: Readonly<
	Record<string, Readonly<{ suites: readonly string[]; phases: readonly string[] }>>
> = {
	"budget-policy-authority": {
		suites: [
			"apps/vscode/src/sdk/__tests__/configurable-incident-budget-and-critical-evidence-conservation01.iebc01-c2.test.ts",
			"apps/vscode/src/sdk/__tests__/exact-budget-authority-and-formal-qualification01.iebc01-c3.test.ts",
		],
		phases: ["X"],
	},
	"default-8mib-and-conservation": {
		suites: [
			"apps/vscode/src/sdk/__tests__/incident-evidence-bounded-conservation01.iebc01.test.ts",
			"apps/vscode/src/sdk/__tests__/manual-incident-evidence-budget-conservation01.iebc01.test.ts",
			"apps/vscode/src/sdk/__tests__/eight-mib-default-and-native-qualification-closure01.iebc01-c4.test.ts",
		],
		phases: ["X"],
	},
	"durable-quota-truth": {
		suites: [
			"apps/vscode/src/sdk/__tests__/durable-quota-truth-and-native-qualification-closure01.iebc01-c5.test.ts",
			"apps/vscode/src/sdk/__tests__/exact-subject-formal-and-native-current-closure01.iebc01-c6.test.ts",
		],
		phases: ["F", "M", "X"],
	},
	"f05-real-seam": {
		suites: ["apps/vscode/src/sdk/__tests__/exact-subject-f05-real-seam-red01.iebc01c7.test.ts"],
		phases: ["X"],
	},
	"f04-exact-identity-stale-measured": {
		suites: [
			"apps/vscode/src/sdk/__tests__/exact-subject-oracle-correspondence01.iebc01c8-measured.test.ts",
			"apps/vscode/src/sdk/__tests__/exact-subject-oracle-correspondence01.iebc01c8-f04identity.test.ts",
			"apps/vscode/src/sdk/__tests__/exact-subject-oracle-correspondence01.iebc01c8-f04stale.test.ts",
			"apps/vscode/src/sdk/__tests__/exact-subject-oracle-correspondence01.iebc01c8-f04exact.test.ts",
		],
		phases: ["X"],
	},
	"f06-member-set-boundary": {
		suites: [
			"apps/vscode/src/sdk/__tests__/exact-subject-oracle-correspondence01.iebc01c8-f06boundary.test.ts",
		],
		phases: ["X"],
	},
	"tdp04-source-scoped": {
		suites: [
			"apps/vscode/src/sdk/__tests__/tdp04.real-capture.test.ts",
			"apps/vscode/src/sdk/__tests__/tdp04.decomposition-profiler.test.ts",
			"apps/vscode/src/sdk/__tests__/tdp04.operator-analysis.test.ts",
		],
		phases: [],
	},
	"automatic-incident-capture-export-persistence": {
		suites: [
			"apps/vscode/src/sdk/__tests__/automatic-incident-capture-export01.aice01.test.ts",
			"apps/vscode/src/sdk/__tests__/automatic-incident-export-gap01.aice01.test.ts",
			"apps/vscode/src/sdk/__tests__/automatic-incident-export01.aice01.test.ts",
			"apps/vscode/src/sdk/__tests__/automatic-incident-persistence01.aice01.test.ts",
		],
		phases: ["X"],
	},
	"regenerated-adverse-variants": {
		suites: [],
		phases: ["ADVERSE"],
	},
};

/** The complete committed whole-file source-input closure of the IEBC family. */
export interface Iebc01C9SourceInputSpec {
	readonly path: string;
	readonly role: string;
}

/**
 * The committed REAL-SEAM producer collector that binds all 27 frozen keys to
 * actual production measurements and emits the lossless raw row sequence.
 */
export const IEBC01_C9_X_PRODUCER_COLLECTOR_REL =
	"apps/vscode/src/sdk/__tests__/iebc01c9c2.producer-collector.test.ts" as const;

export const IEBC01_C9_COMPOSED_SOURCE_INPUTS: readonly Iebc01C9SourceInputSpec[] =
	[
		{ path: IEBC01_C9_FORMAL_TARGETS.model, role: "formal-model" },
		{ path: IEBC01_C9_FORMAL_TARGETS.modelImport, role: "formal-model-import" },
		{ path: IEBC01_C9_FORMAL_TARGETS.harnessC6, role: "formal-oracle-harness" },
		{ path: IEBC01_C9_FORMAL_TARGETS.harnessC7, role: "formal-oracle-harness" },
		{ path: IEBC01_C9_FORMAL_TARGETS.mutants, role: "mutation-runner" },
		{ path: IEBC01_C9_X_ROSTER_PATH, role: "external-x-roster" },
		{
			path: "tools/formal-verification/verification/iebc01c9c1.composed.roster.ts",
			role: "composed-roster",
		},
		{
			path: "tools/formal-verification/verification/iebc01c9c1.composed.campaign.ts",
			role: "campaign-runner",
		},
		{
			path: "tools/formal-verification/status/iebc01c9c1.composed.receipt.ts",
			role: "receipt-validator",
		},
		{
			path: "tools/formal-verification/status/composed-proof-family.ts",
			role: "status-family-dispatch",
		},
		{
			path: "tools/formal-verification/status/registrations.ts",
			role: "status-registration",
		},
		{
			path: "tools/formal-verification/status/selective-requalify.ts",
			role: "status-selector",
		},
		{
			path: "tools/formal-verification/status/freshness-status.ts",
			role: "status-authority",
		},
		{ path: "tools/formal-verification/flake.lock", role: "lockfile" },
		{ path: "tools/formal-verification/flake.nix", role: "pinned-environment" },
		{ path: "tools/formal-verification/package.json", role: "formal-manifest" },
		{
			path: "apps/vscode/src/sdk/incident-budget-policy.ts",
			role: "production-seam:incident-budget-policy",
		},
		{
			path: "apps/vscode/src/sdk/automatic-incident-persistence.ts",
			role: "production-seam:automatic-incident-persistence",
		},
		{
			path: "apps/vscode/src/sdk/automatic-incident-capture.ts",
			role: "production-seam:automatic-incident-capture",
		},
		{
			path: "apps/vscode/src/sdk/automatic-incident-export.ts",
			role: "production-seam:automatic-incident-export",
		},
		{
			path: "apps/vscode/src/sdk/automatic-incident-export-runtime.ts",
			role: "production-seam:automatic-incident-export-runtime",
		},
		{
			path: "apps/vscode/src/sdk/automatic-incident-export-sources.ts",
			role: "production-seam:automatic-incident-export-sources",
		},
		{
			path: "apps/vscode/src/sdk/automatic-incident-containment-provenance.ts",
			role: "production-seam:containment-provenance",
		},
		{
			path: "apps/vscode/src/sdk/automatic-incident-build-identity.ts",
			role: "production-seam:build-identity",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/fixtures/iebc01-c6-fixtures.ts",
			role: "qualification-fixture",
		},
		{
			path: ".factory/evidence/ACT-CLINEMM-IEBC-01-C8-SELECTIVE-CUSTODY-AND-NATIVE-CURRENT-CLOSURE-01/w3/scratch/make-mutants.ts",
			role: "adverse-scratch-generator",
		},
		// R03 — the committed REAL-SEAM producer collector that binds all 27 keys.
		{
			path: IEBC01_C9_X_PRODUCER_COLLECTOR_REL,
			role: "x-producer-collector",
		},
		// R06 — the regenerated production adverse witness.
		{
			path: "apps/vscode/src/sdk/__tests__/iebc01c9c2.adverse.test.ts",
			role: "adverse-regenerated-witness",
		},
		...IEBC01_C9_Q_SUITE_ROSTER.map((path) => ({
			path,
			role: "connected-test:q",
		})),
	];

export const IEBC01_C9_ROSTER_PATHS: readonly string[] =
	IEBC01_C9_COMPOSED_SOURCE_INPUTS.map((s) => s.path);

/** The fixed expected child-command count per phase. */
export const IEBC01_C9_EXPECTED_EXECUTION_COUNTS: Readonly<
	Record<Iebc01C9ComposedPhaseId, number>
> = {
	Q: IEBC01_C9_Q_SUITE_ROSTER.length,
	F: 6,
	M: 1,
	// Exactly the real X children: ONE compiled-oracle build, ONE real-seam
	// producer collector, and ONE oracle execution per MEASURED key row. The
	// comparator and the negative controls are in-process and spawn no child.
	X: 2 + IEBC01_C9_X_ROSTER_SIZE,
	ADVERSE: 1,
};

/** The fixed artifact file roster per phase (relative to `<root>/phases/<ID>/`). */
export const IEBC01_C9_PHASE_ARTIFACT_FILES: Readonly<
	Record<Iebc01C9ComposedPhaseId, readonly string[]>
> = {
	Q: ["summary.json", ...IEBC01_C9_Q_SUITE_ROSTER.map((_, i) => `suite-${i}.log`)],
	F: [
		"model.verify.log",
		"model-import.verify.log",
		"harness-c6.verify.log",
		"harness-c7.verify.log",
		"audit.log",
		"oracle.build.log",
		"summary.json",
	],
	M: ["mutants.log", "summary.json"],
	// C9-C3 — R01: the FRESH measured collector artifact is one of the declared,
	// hash-bound X artifacts. Its exact bytes are the measured raw row sequence
	// the 27 oracle invocations were actually launched from.
	X: [
		"oracle.json",
		"producer.json",
		"producer-collector.json",
		"comparator.json",
		"negatives.json",
		"summary.json",
	],
	ADVERSE: ["adverse.json", "variants.json", "negatives.json", "summary.json"],
};

/**
 * ACT-CLINEMM-IEBC-01-C9-C3 — the EXACT historical C9-C2 X artifact roster.
 *
 * The accepted C9-C2 baseline was qualified over these five X artifacts only
 * (the measured collector artifact was not hash-bound). It is used ONLY when an
 * accepted-index selection is read under the exact historical read tuple, and
 * it can never satisfy the collector-bound candidate schema: a fresh candidate
 * must declare and bind `producer-collector.json`.
 */
export const IEBC01_C9_X_ARTIFACT_FILES_HISTORICAL: readonly string[] = [
	"oracle.json",
	"producer.json",
	"comparator.json",
	"negatives.json",
	"summary.json",
];

// ============================================================================
// PHASE RESULT TYPES + STRICT DERIVED AGGREGATION
// ============================================================================

export type Iebc01C9PhaseRunStatus = "PASS" | "FAIL" | "NOT_EXECUTED";

export interface Iebc01C9Command {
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

export interface Iebc01C9Artifact {
	readonly path: string;
	readonly sha256: string;
}

export interface Iebc01C9PhaseResult {
	readonly phaseId: string;
	readonly required: boolean;
	readonly status: Iebc01C9PhaseRunStatus;
	readonly commands: readonly Iebc01C9Command[];
	readonly executionCount: number;
	readonly expected: Record<string, unknown>;
	readonly actual: Record<string, unknown>;
	readonly artifacts: readonly Iebc01C9Artifact[];
	readonly failureReasons: readonly string[];
}

export interface Iebc01C9Aggregation {
	readonly finalPhaseId: typeof IEBC01_C9_FINAL_PHASE_ID;
	readonly status: "PASS" | "FAIL";
	readonly reasons: readonly string[];
	readonly includedPhases: readonly string[];
	readonly requiredPhases: readonly Iebc01C9ComposedPhaseId[];
}

/**
 * STRICT, fail-closed derivation of the composed verdict. A phase qualifies only
 * when it is a required roster member present EXACTLY once, its own typed status
 * is PASS, it executed at least once with the fixed expected command count, every
 * recorded child command exited with the phase's fixed expected status, and it
 * reported no failure reason.
 */
export function aggregateIebc01C9Qualification(
	phases: readonly Iebc01C9PhaseResult[],
): Iebc01C9Aggregation {
	const reasons: string[] = [];
	const byId = new Map<string, Iebc01C9PhaseResult[]>();
	for (const phase of phases) {
		if (typeof phase?.phaseId !== "string" || phase.phaseId.length === 0) {
			reasons.push("MALFORMED_PHASE_RESULT:missing-phase-id");
			continue;
		}
		const list = byId.get(phase.phaseId) ?? [];
		list.push(phase);
		byId.set(phase.phaseId, list);
	}
	const known = new Set<string>(IEBC01_C9_COMPOSED_PHASE_ROSTER);
	for (const id of byId.keys()) {
		if (id === IEBC01_C9_FINAL_PHASE_ID) {
			reasons.push(`USER_SUPPLIED_FINAL_VERDICT_REFUSED:${id}`);
			continue;
		}
		if (!known.has(id)) reasons.push(`UNKNOWN_PHASE:${id}`);
	}
	for (const id of IEBC01_C9_COMPOSED_PHASE_ROSTER) {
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
		if (phase.required !== true) {
			reasons.push(`MALFORMED_PHASE_RESULT:${id}:required-flag`);
		}
		if (phase.status !== "PASS") {
			reasons.push(`PHASE_NOT_PASS:${id}:${String(phase.status)}`);
		}
		if (!(phase.executionCount >= 1)) reasons.push(`PHASE_NOT_EXECUTED:${id}`);
		const commands = Array.isArray(phase.commands) ? phase.commands : [];
		if (commands.length === 0) reasons.push(`MISSING_COMMAND_IDENTITY:${id}`);
		if (commands.length !== IEBC01_C9_EXPECTED_EXECUTION_COUNTS[id]) {
			reasons.push(
				`PHASE_COMMAND_COUNT:${id}:${commands.length}:expected=${IEBC01_C9_EXPECTED_EXECUTION_COUNTS[id]}`,
			);
		}
		const expectedExit = IEBC01_C9_PHASE_EXPECTED_EXIT[id];
		for (const [index, command] of commands.entries()) {
			if (command.timedOut === true) {
				reasons.push(`PHASE_COMMAND_TIMED_OUT:${id}:${index}`);
			}
			if (command.spawnFailed === true) {
				reasons.push(`PHASE_COMMAND_SPAWN_FAILED:${id}:${index}`);
			}
			if (command.exit !== expectedExit) {
				reasons.push(
					`PHASE_COMMAND_EXIT:${id}:${index}:${String(command.exit)}:expected=${expectedExit}`,
				);
			}
		}
		if (phase.failureReasons.length > 0) {
			reasons.push(`PHASE_FAILURE_REASON:${id}:${phase.failureReasons[0]}`);
		}
	}
	return {
		finalPhaseId: IEBC01_C9_FINAL_PHASE_ID,
		status: reasons.length === 0 ? "PASS" : "FAIL",
		reasons,
		includedPhases: [...byId.keys()],
		requiredPhases: IEBC01_C9_COMPOSED_PHASE_ROSTER,
	};
}

// ============================================================================
// RUNTIME UTILITIES
// ============================================================================

const sha256 = (value: string | Buffer): string =>
	createHash("sha256").update(value).digest("hex");
const sha256File = (path: string): string => sha256(readFileSync(path));

export function toPosixRelative(from: string, to: string): string {
	return relative(from, to).split(sep).join("/");
}

function isInside(parent: string, child: string): boolean {
	const rel = toPosixRelative(parent, child);
	return rel === "" || (!rel.startsWith("../") && rel !== ".." && !isAbsolute(rel));
}

function canonicalPath(path: string | null): string | null {
	if (path === null) return null;
	try {
		return realpathSync(path);
	} catch {
		return null;
	}
}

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
			/* keep scanning */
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

function childEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = { ...process.env, ...extra };
	delete env.FORCE_COLOR;
	delete env.NO_COLOR;
	return env;
}

function probeTool(name: string, versionArg: string): EffectiveTool {
	const path = resolveExecutable(name);
	if (path === null) return { name, path: null, realPath: null, version: null };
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

/** Bounded child process. `argv` is explicit; never a shell string. */
function runChild(
	argv: readonly string[],
	options: { cwd: string; timeoutMs: number; env?: Record<string, string> },
): ChildRunResult {
	const started = Date.now();
	const startedAt = new Date(started).toISOString();
	const run = spawnSync(argv[0]!, argv.slice(1), {
		cwd: options.cwd,
		encoding: "utf8",
		timeout: options.timeoutMs,
		maxBuffer: 256 * 1024 * 1024,
		env: childEnv(options.env ?? {}),
	});
	const finished = Date.now();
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
		startedAt,
		finishedAt: new Date(finished).toISOString(),
		durationMs: finished - started,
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

// ============================================================================
// SOURCE-INPUT MEASUREMENT (whole-file sha256 closure)
// ============================================================================

export interface MeasuredSourceInput {
	readonly path: string;
	readonly role: string;
	readonly sha256: string | null;
}

export interface SourceMeasurement {
	readonly entries: readonly MeasuredSourceInput[];
	readonly failures: readonly string[];
	readonly closureFingerprint: string;
}

export function measureSourceInputs(repoRoot: string): SourceMeasurement {
	const entries: MeasuredSourceInput[] = [];
	const failures: string[] = [];
	for (const spec of IEBC01_C9_COMPOSED_SOURCE_INPUTS) {
		const abs = join(repoRoot, spec.path);
		if (!existsSync(abs)) {
			failures.push(`SOURCE_INPUT_MISSING:${spec.path}`);
			entries.push({ path: spec.path, role: spec.role, sha256: null });
			continue;
		}
		try {
			entries.push({ path: spec.path, role: spec.role, sha256: sha256File(abs) });
		} catch {
			failures.push(`SOURCE_INPUT_UNREADABLE:${spec.path}`);
			entries.push({ path: spec.path, role: spec.role, sha256: null });
		}
	}
	const canonical = entries
		.map((entry) => `${entry.path}\0${entry.sha256 ?? "<absent>"}\n`)
		.sort()
		.join("");
	return { entries, failures, closureFingerprint: sha256(canonical) };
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
// CLI + CONFINED OUTPUT DIRECTORY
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

export function resolveConfinedOutputDir(
	repoRoot: string,
	outDirRaw: string,
	evidenceRoot: string = IEBC01_C9_COMPOSED_EVIDENCE_ROOT,
):
	| { readonly ok: true; readonly abs: string; readonly rel: string }
	| { readonly ok: false; readonly reasons: readonly string[] } {
	const reasons: string[] = [];
	const normalizedRaw = outDirRaw.split(sep).join("/");
	if (normalizedRaw.split("/").includes("..")) {
		reasons.push("OUT_DIR_CONTAINS_TRAVERSAL");
	}
	const abs = isAbsolute(outDirRaw) ? resolve(outDirRaw) : resolve(repoRoot, outDirRaw);
	const rootAbs = join(repoRoot, evidenceRoot);
	if (!isInside(rootAbs, abs) || abs === rootAbs) {
		reasons.push("OUT_DIR_OUTSIDE_ACT_OWNED_ROOT");
	}
	if (!isInside(repoRoot, abs) || abs === repoRoot) {
		reasons.push("OUT_DIR_OUTSIDE_REPOSITORY");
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
	if (existsSync(join(abs, IEBC01_C9_COMPOSED_RECEIPT_FILENAME))) {
		reasons.push("STALE_RECEIPT_PRESENT_IN_OUT_DIR");
	}
	if (existsSync(join(abs, "phases"))) {
		reasons.push("STALE_PHASE_ARTIFACTS_PRESENT_IN_OUT_DIR");
	}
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

// ============================================================================
// EFFECTIVE TOOLCHAIN PROBE
// ============================================================================

export interface Iebc01C9CampaignToolchain {
	readonly dafny: EffectiveTool;
	readonly z3: EffectiveTool;
	readonly node: EffectiveTool;
	readonly bun: EffectiveTool;
	readonly bunRuntimeVersion: string | null;
}

function probeToolchain(): {
	toolchain: Iebc01C9CampaignToolchain;
	failures: string[];
} {
	const failures: string[] = [];
	const dafny = probeTool("dafny", "--version");
	const z3 = probeTool("z3", "--version");
	const node = probeTool("node", "--version");
	const bun = probeTool("bun", "--version");
	const bunRuntimeVersion =
		(process.versions as Record<string, string | undefined>).bun ?? null;
	const toolchain: Iebc01C9CampaignToolchain = {
		dafny,
		z3,
		node,
		bun,
		bunRuntimeVersion,
	};
	const pinned: Array<
		[string, EffectiveTool, (version: string | null) => boolean, string]
	> = [
		["dafny", dafny, (v) => v === "4.11.0", "4.11.0"],
		["z3", z3, (v) => typeof v === "string" && v.includes("4.16.0"), "4.16.0"],
		["node", node, (v) => v === "v22.22.3", "v22.22.3"],
	];
	for (const [name, tool, accepts, expected] of pinned) {
		if (tool.path === null) {
			failures.push(`EFFECTIVE_TOOL_MISSING:${name}`);
			continue;
		}
		if (!accepts(tool.version)) {
			failures.push(
				`EFFECTIVE_TOOL_NOT_PINNED:${name}:${String(tool.version)}:expected=${expected}`,
			);
		}
		if (name === "dafny" || name === "z3") {
			if (tool.realPath === null || !tool.realPath.startsWith("/nix/store/")) {
				failures.push(
					`EFFECTIVE_SOLVER_NOT_FROM_PINNED_ENVIRONMENT:${name}:${String(tool.realPath)}`,
				);
			}
		}
	}
	if (bun.path === null) failures.push("EFFECTIVE_TOOL_MISSING:bun");
	return { toolchain, failures };
}

export interface Iebc01C9CampaignContext {
	readonly repoRoot: string;
	readonly outDirAbs: string;
	readonly outDirRel: string;
	readonly phasesDir: string;
	readonly invocationId: string;
	readonly invocationStartedAtMs: number;
	readonly argv: readonly string[];
	readonly qualifyingRef: string;
	readonly head: string;
	readonly tree: string;
	readonly branch: string | null;
	readonly toolchain: Iebc01C9CampaignToolchain;
	readonly sourceBefore: SourceMeasurement;
}

// ============================================================================
// EXACT-SUBJECT GIT CONTEXT
// ============================================================================

export interface Iebc01C9GitSubjectReport {
	readonly failures: readonly string[];
	readonly head: string | null;
	readonly tree: string | null;
	readonly branch: string | null;
	readonly worktreeClean: boolean | null;
	readonly unexpectedEntries: readonly string[];
}

export function checkGitSubject(
	repoRoot: string,
	qualifyingRef: string,
	outDirRel: string,
): Iebc01C9GitSubjectReport {
	const failures: string[] = [];
	const headRun = git(repoRoot, ["rev-parse", "HEAD"]);
	const head = headRun.exit === 0 ? headRun.out.trim() : null;
	if (head === null || !/^[0-9a-f]{40}$/.test(head)) {
		failures.push("GIT_HEAD_UNRESOLVED");
	}
	const treeRun = git(repoRoot, ["rev-parse", "HEAD^{tree}"]);
	const tree = treeRun.exit === 0 ? treeRun.out.trim() : null;
	if (tree === null || !/^[0-9a-f]{40}$/.test(tree)) {
		failures.push("GIT_TREE_UNRESOLVED");
	}
	if (head !== null && head !== qualifyingRef) {
		failures.push(`QUALIFYING_REF_MISMATCH:${qualifyingRef}:head=${head}`);
	}
	const refRun = git(repoRoot, ["rev-parse", "--verify", `${qualifyingRef}^{commit}`]);
	if (refRun.exit !== 0) failures.push(`QUALIFYING_REF_UNRESOLVED:${qualifyingRef}`);
	const branchRun = git(repoRoot, ["rev-parse", "--abbrev-ref", "HEAD"]);
	const branch = branchRun.exit === 0 ? branchRun.out.trim() : null;
	const statusRun = git(repoRoot, ["status", "--porcelain=v1", "--untracked-files=all"]);
	if (statusRun.exit !== 0) failures.push("GIT_STATUS_UNREADABLE");
	const unexpectedEntries: string[] = [];
	// C9-C2: the confined OUTPUT surface is the ACT-owned evidence root that this
	// campaign writes every invocation into — not only the single out-dir of the
	// current run. A re-run on a newly committed subject (the authorized repair
	// path) leaves the earlier invocations of THIS ACT untracked inside exactly
	// that root; refusing them made the authorized re-run impossible. Nothing
	// outside the ACT-owned root is tolerated, and no confined path can become a
	// source input because every roster input is separately required to be a
	// TRACKED blob at the qualifying ref.
	const confinedRoots = [outDirRel, IEBC01_C9_COMPOSED_EVIDENCE_ROOT];
	const isConfinedOutput = (path: string): boolean =>
		confinedRoots.some((p) => path === p || path.startsWith(`${p}/`));
	for (const rawLine of statusRun.out.split("\n")) {
		if (rawLine.length === 0) continue;
		const code = rawLine.slice(0, 2);
		const rest = rawLine.slice(3).trim();
		const path = rest.includes(" -> ") ? rest.split(" -> ").pop()! : rest;
		const confinedOutput = code === "??" && isConfinedOutput(path);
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

/** Confirm each roster path is a regular TRACKED BLOB at the qualifying commit. */
export function verifyRosterTrackedAtRef(repoRoot: string, ref: string): string[] {
	const failures: string[] = [];
	for (const spec of IEBC01_C9_COMPOSED_SOURCE_INPUTS) {
		const typeRun = git(repoRoot, ["cat-file", "-t", `${ref}:${spec.path}`]);
		if (typeRun.exit !== 0 || typeRun.out.trim() !== "blob") {
			failures.push(`ROSTER_NOT_TRACKED_BLOB_AT_REF:${spec.path}`);
			continue;
		}
		const showRun = git(repoRoot, ["show", `${ref}:${spec.path}`]);
		if (showRun.exit !== 0) failures.push(`ROSTER_BLOB_UNREADABLE_AT_REF:${spec.path}`);
	}
	return failures;
}

// ============================================================================
// PHASE RESULT HELPERS + PHYSICAL ARTIFACT PARSERS
// ============================================================================

function notExecutedResult(
	phaseId: Iebc01C9ComposedPhaseId,
	reason: string,
): Iebc01C9PhaseResult {
	return {
		phaseId,
		required: true,
		status: "NOT_EXECUTED",
		commands: [],
		executionCount: 0,
		expected: {},
		actual: {},
		artifacts: [],
		failureReasons: [reason],
	};
}

function phaseDir(ctx: Iebc01C9CampaignContext, phaseId: Iebc01C9ComposedPhaseId): string {
	const dir = join(ctx.phasesDir, phaseId);
	mkdirSync(dir, { recursive: true });
	return dir;
}

function writeArtifact(
	ctx: Iebc01C9CampaignContext,
	phaseId: Iebc01C9ComposedPhaseId,
	fileName: string,
	content: string,
): Iebc01C9Artifact {
	const dir = phaseDir(ctx, phaseId);
	const abs = join(dir, fileName);
	writeFileSync(abs, content);
	return { path: toPosixRelative(ctx.repoRoot, abs), sha256: sha256(content) };
}

function writeJsonArtifact(
	ctx: Iebc01C9CampaignContext,
	phaseId: Iebc01C9ComposedPhaseId,
	fileName: string,
	value: unknown,
): Iebc01C9Artifact {
	return writeArtifact(ctx, phaseId, fileName, `${JSON.stringify(value, null, 2)}\n`);
}

function recordCommand(run: ChildRunResult): Iebc01C9Command {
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

const ANSI_ESCAPE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");
function stripAnsi(text: string): string {
	return text.replace(ANSI_ESCAPE, "");
}

export interface Iebc01C9VerifySummary {
	readonly verified: number;
	readonly errors: number;
}

/** Parse the pinned Dafny verifier's terminal summary line. */
export function parseIebc01C9VerifySummary(
	output: string,
): Iebc01C9VerifySummary | null {
	const match =
		/Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(output);
	if (!match) return null;
	return { verified: Number(match[1]), errors: Number(match[2]) };
}

export interface Iebc01C9AuditSummary {
	readonly findings: number | null;
	readonly targets: Record<string, { verified: number | null; errors: number | null }>;
}

/**
 * THE SINGLE STRICT AUDIT PARSER for the real pinned Dafny auditor output.
 *
 * An actual `dafny audit <target>` run of Dafny 4.11.0 emits exactly one line
 * of the form `Dafny auditor completed with N findings`. Zero findings therefore
 * requires that explicit reported count — a missing, ambiguous or contradictory
 * summary yields `findings: null`, and a positive count is surfaced verbatim so
 * the caller refuses it.
 */
export function parseIebc01C9AuditSummary(log: string): Iebc01C9AuditSummary {
	const clean = stripAnsi(log);
	const matches = [
		...clean.matchAll(/Dafny auditor completed with (\d+) findings?\.?/g),
	];
	const distinct = new Set(matches.map((m) => Number(m[1])));
	if (distinct.size !== 1) return { findings: null, targets: {} };
	return { findings: [...distinct][0]!, targets: {} };
}

/** One parsed per-variant record from the REAL committed mutant campaign runner. */
export interface Iebc01C9MutantRecord {
	readonly variant: string;
	readonly target: string | null;
	readonly mutantSha256: string | null;
	readonly expectedProperty: string | null;
	readonly exit: number | null;
	readonly errorCount: number | null;
	readonly nonSemantic: string | null;
	readonly namesProperty: string | null;
	readonly result: string | null;
	readonly diagnostics: readonly string[];
}

export interface Iebc01C9MutantCampaignParse {
	readonly records: readonly Iebc01C9MutantRecord[];
	readonly baselineExit: number | null;
	readonly baselineSummary: string | null;
	readonly baselineVerdict: string | null;
	readonly restoredExit: number | null;
	readonly restoredSummary: string | null;
	readonly restoredVerdict: string | null;
	readonly restoredC3Exit: number | null;
	readonly restoredC3Summary: string | null;
	readonly baselineC3Exit: number | null;
	readonly baselineC3Summary: string | null;
	readonly canonicalUnchanged: string | null;
	readonly killedCount: string | null;
	readonly survivors: string | null;
	readonly campaignVerdict: string | null;
	readonly declaredMutantCount: number | null;
	readonly errors: readonly string[];
}

/** Read ONE `IEBC01C6_<TOKEN>=<value>` field, refusing absent/ambiguous fields. */
function mutantField(
	lines: readonly string[],
	token: string,
	errors: string[],
): string | null {
	const prefix = `IEBC01C6_${token}=`;
	const hits = lines.filter((l) => l.startsWith(prefix));
	if (hits.length === 0) {
		errors.push(`MUTANT_FIELD_ABSENT:${token}`);
		return null;
	}
	if (hits.length > 1) {
		errors.push(`MUTANT_FIELD_AMBIGUOUS:${token}:${hits.length}`);
		return null;
	}
	return (hits[0] as string).slice(prefix.length);
}

function mutantCount(raw: string | null): number | null {
	return raw !== null && /^-?\d+$/.test(raw) ? Number(raw) : null;
}

/**
 * THE SINGLE STRICT MUTATION-CAMPAIGN PARSER over the REAL runner framing.
 *
 * It never searches for a `killed` substring: the per-variant `RESULT` must be
 * exactly `KILLED`, `NON_SEMANTIC` exactly `NO`, `NAMES_PROPERTY` exactly `YES`,
 * `EXIT` a nonzero integer and `ERROR_COUNT` a positive integer, and each frozen
 * variant must appear EXACTLY once with no surplus or missing variant.
 * Baseline/restored/canonical conservation and the campaign-level killed,
 * survivors and verdict lines are read with the same strict field discipline.
 */
export function parseIebc01C9MutantCampaign(
	log: string,
): Iebc01C9MutantCampaignParse {
	const clean = stripAnsi(log);
	const lines = clean
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.startsWith("IEBC01C6_"));
	const errors: string[] = [];

	const declaredRaw = mutantField(lines, "MUTANT_COUNT", errors);
	const declaredMutantCount =
		declaredRaw !== null && /^\d+$/.test(declaredRaw) ? Number(declaredRaw) : null;

	const records: Iebc01C9MutantRecord[] = [];
	for (const variant of IEBC01_C9_MUTANT_VARIANTS) {
		const resultHits = lines.filter((l) =>
			l.startsWith(`IEBC01C6_${variant}_RESULT=`),
		);
		if (resultHits.length === 0) {
			errors.push(`MUTANT_RECORD_ABSENT:${variant}`);
			continue;
		}
		if (resultHits.length > 1) {
			errors.push(`MUTANT_RECORD_DUPLICATE:${variant}`);
			continue;
		}
		const get = (token: string) => mutantField(lines, `${variant}_${token}`, errors);
		records.push({
			variant,
			target: get("TARGET"),
			mutantSha256: get("MUTANT_SHA256"),
			expectedProperty: get("EXPECTED_PROPERTY"),
			exit: mutantCount(get("EXIT")),
			errorCount: mutantCount(get("ERROR_COUNT")),
			nonSemantic: get("NON_SEMANTIC"),
			namesProperty: get("NAMES_PROPERTY"),
			result: (resultHits[0] as string).slice(
				`IEBC01C6_${variant}_RESULT=`.length,
			),
			diagnostics: lines
				.filter((l) => l.startsWith(`IEBC01C6_${variant}_DIAGNOSTIC=`))
				.map((l) => l.slice(`IEBC01C6_${variant}_DIAGNOSTIC=`.length)),
		});
	}

	// A per-variant RESULT record OUTSIDE the frozen 19 is a surplus and is
	// refused: the frozen variant set is exact, never open-ended.
	const frozenVariants = new Set<string>(IEBC01_C9_MUTANT_VARIANTS);
	for (const line of lines) {
		const m = /^IEBC01C6_(.+)_RESULT=/.exec(line);
		if (m === null) continue;
		const variant = m[1] as string;
		if (!frozenVariants.has(variant)) {
			errors.push(`MUTANT_SURPLUS_RECORD:${variant}`);
		}
	}

	// A declared id OUTSIDE the frozen 19 is a surplus and is refused.
	const declaredIdsLines = lines.filter((l) =>
		l.startsWith("IEBC01C6_MUTANT_IDS="),
	);
	if (declaredIdsLines.length !== 1) {
		errors.push("MUTANT_IDS_LINE_ABSENT_OR_AMBIGUOUS");
	} else {
		const declaredIds = (declaredIdsLines[0] as string)
			.slice("IEBC01C6_MUTANT_IDS=".length)
			.split(",")
			.filter((s) => s.length > 0);
		const declaredSet = new Set(declaredIds);
		for (const id of declaredSet) {
			if (!(IEBC01_C9_MUTANT_VARIANTS as readonly string[]).includes(id)) {
				errors.push(`MUTANT_SURPLUS_VARIANT:${id}`);
			}
		}
		for (const variant of IEBC01_C9_MUTANT_VARIANTS) {
			if (!declaredSet.has(variant)) {
				errors.push(`MUTANT_UNDECLARED_VARIANT:${variant}`);
			}
		}
		if (declaredSet.size !== IEBC01_C9_MUTANT_VARIANTS.length) {
			errors.push(`MUTANT_DECLARED_SET_SIZE:${declaredSet.size}`);
		}
	}
	if (declaredMutantCount !== IEBC01_C9_MUTANT_VARIANT_COUNT) {
		errors.push(`MUTANT_DECLARED_COUNT:${String(declaredRaw)}`);
	}

	return {
		records,
		baselineExit: mutantCount(mutantField(lines, "BASELINE_EXIT", errors)),
		baselineSummary: mutantField(lines, "BASELINE_SUMMARY", errors),
		baselineVerdict: mutantField(lines, "BASELINE_VERDICT", errors),
		restoredExit: mutantCount(mutantField(lines, "RESTORED_EXIT", errors)),
		restoredSummary: mutantField(lines, "RESTORED_SUMMARY", errors),
		restoredVerdict: mutantField(lines, "RESTORED_VERDICT", errors),
		restoredC3Exit: mutantCount(mutantField(lines, "RESTORED_C3_EXIT", errors)),
		restoredC3Summary: mutantField(lines, "RESTORED_C3_SUMMARY", errors),
		baselineC3Exit: mutantCount(mutantField(lines, "BASELINE_C3_EXIT", errors)),
		baselineC3Summary: mutantField(lines, "BASELINE_C3_SUMMARY", errors),
		canonicalUnchanged: mutantField(lines, "CANONICAL_UNCHANGED", errors),
		killedCount: mutantField(lines, "KILLED_COUNT", errors),
		survivors: mutantField(lines, "SURVIVORS", errors),
		campaignVerdict: mutantField(lines, "CAMPAIGN_VERDICT", errors),
		declaredMutantCount,
		errors,
	};
}

/**
 * Derive the strict semantic kill verdict of ONE parsed variant record: only a
 * nonzero verifier exit with a positive property-specific error count, a
 * semantic failure (NON_SEMANTIC=NO), the intended property actually named
 * (NAMES_PROPERTY=YES) and RESULT exactly KILLED counts.
 */
export function iebc01C9MutantIsKilled(record: Iebc01C9MutantRecord): boolean {
	return (
		record.result === "KILLED" &&
		record.exit !== null &&
		record.exit !== 0 &&
		record.errorCount !== null &&
		record.errorCount > 0 &&
		record.nonSemantic === "NO" &&
		record.namesProperty === "YES"
	);
}

export interface Iebc01C9VitestSummary {
	readonly testsPassed: number | null;
	readonly testsFailed: number | null;
	readonly filesPassed: number | null;
	readonly filesFailed: number | null;
}

export function parseIebc01C9VitestSummary(log: string): Iebc01C9VitestSummary {
	const clean = stripAnsi(log);
	const testsPassed = /Tests\s+(?:(\d+) failed \| )?(\d+) passed/.exec(clean);
	const filesPassed = /Test Files\s+(?:(\d+) failed \| )?(\d+) passed/.exec(clean);
	return {
		testsPassed: testsPassed === null ? null : Number(testsPassed[2]),
		testsFailed:
			testsPassed === null || testsPassed[1] === undefined
				? 0
				: Number(testsPassed[1]),
		filesPassed: filesPassed === null ? null : Number(filesPassed[2]),
		filesFailed:
			filesPassed === null || filesPassed[1] === undefined
				? 0
				: Number(filesPassed[1]),
	};
}

// ============================================================================
// PHASE ADAPTERS
// ============================================================================

type PhaseAdapter = (ctx: Iebc01C9CampaignContext) => Iebc01C9PhaseResult;

/** vitest resolves a file relative to the `apps/vscode` package root. */
const vscodeRel = (repoRelPath: string): string =>
	repoRelPath.replace(/^apps\/vscode\//, "");

const Q_ADAPTER: PhaseAdapter = (ctx) => {
	const files: Iebc01C9Artifact[] = [];
	const commands: Iebc01C9Command[] = [];
	const failures: string[] = [];
	const bun = ctx.toolchain.bun.path ?? "bun";
	const cwd = join(ctx.repoRoot, "apps/vscode");
	const suites: Record<string, unknown>[] = [];

	// R06: the C8/C7 witnesses write their observations into the FRESH
	// invocation root (never the historical evidence paths) via this env var.
	const observationsRoot = join(phaseDir(ctx, "Q"), "observations");
	mkdirSync(observationsRoot, { recursive: true });
	for (const [index, suite] of IEBC01_C9_Q_SUITE_ROSTER.entries()) {
		const run = runChild([bun, "x", "vitest", "run", vscodeRel(suite)], {
			cwd,
			timeoutMs: 900_000,
			env: { IEBC01C9C2_OBSERVATIONS_ROOT: observationsRoot },
		});
		commands.push(recordCommand(run));
		files.push(
			writeArtifact(ctx, "Q", `suite-${index}.log`, `${run.stdout}${run.stderr}`),
		);
		const summary = parseIebc01C9VitestSummary(`${run.stdout}${run.stderr}`);
		suites.push({ suite, exit: run.exit, ...summary });
		if (run.exit !== 0) failures.push(`Q_SUITE_EXIT:${index}:${String(run.exit)}`);
		if (summary.testsPassed === null || summary.testsPassed <= 0) {
			failures.push(`Q_SUITE_NO_PASSING_TESTS:${index}`);
		}
		if ((summary.testsFailed ?? 0) !== 0) {
			failures.push(`Q_SUITE_FAILED_TESTS:${index}:${String(summary.testsFailed)}`);
		}
		if (summary.filesFailed !== 0) {
			failures.push(`Q_SUITE_FAILED_FILES:${index}:${String(summary.filesFailed)}`);
		}
	}

	const actual = {
		suiteCount: suites.length,
		suites,
		coverageMap: IEBC01_C9_Q_COVERAGE_MAP,
	};
	files.push(writeJsonArtifact(ctx, "Q", "summary.json", actual));
	return {
		phaseId: "Q",
		required: true,
		status:
			failures.length === 0 && commands.every((c) => c.exit === 0) ? "PASS" : "FAIL",
		commands,
		executionCount: commands.length,
		expected: { suites: IEBC01_C9_Q_SUITE_ROSTER.length, failedTests: 0 },
		actual,
		artifacts: files,
		failureReasons: failures,
	};
};

const F_ADAPTER: PhaseAdapter = (ctx) => {
	const files: Iebc01C9Artifact[] = [];
	const commands: Iebc01C9Command[] = [];
	const failures: string[] = [];
	const dafny = ctx.toolchain.dafny.path ?? "dafny";

	const runVerify = (
		label: string,
		target: string,
		artifact: string,
	): Iebc01C9VerifySummary | null => {
		const run = runChild(
			[dafny, "verify", "--verification-time-limit", "60", target],
			{ cwd: ctx.repoRoot, timeoutMs: 1_200_000 },
		);
		commands.push(recordCommand(run));
		files.push(writeArtifact(ctx, "F", artifact, `${run.stdout}${run.stderr}`));
		const summary = parseIebc01C9VerifySummary(run.output);
		if (run.exit !== 0) failures.push(`${label}_VERIFY_EXIT:${String(run.exit)}`);
		if (summary === null) failures.push(`${label}_VERIFY_SUMMARY_ABSENT`);
		else {
			if (summary.errors !== 0) {
				failures.push(`${label}_VERIFY_ERRORS:${String(summary.errors)}`);
			}
			if (summary.verified <= 0) failures.push(`${label}_VERIFY_NO_WITNESSES`);
		}
		return summary;
	};

	const modelSummary = runVerify(
		"MODEL",
		IEBC01_C9_FORMAL_TARGETS.model,
		"model.verify.log",
	);
	const importSummary = runVerify(
		"MODEL_IMPORT",
		IEBC01_C9_FORMAL_TARGETS.modelImport,
		"model-import.verify.log",
	);
	const harnessC6 = runVerify(
		"HARNESS_C6",
		IEBC01_C9_FORMAL_TARGETS.harnessC6,
		"harness-c6.verify.log",
	);
	const harnessC7 = runVerify(
		"HARNESS_C7",
		IEBC01_C9_FORMAL_TARGETS.harnessC7,
		"harness-c7.verify.log",
	);

	const auditRun = runChild([dafny, "audit", IEBC01_C9_FORMAL_TARGETS.model], {
		cwd: ctx.repoRoot,
		timeoutMs: 600_000,
	});
	commands.push(recordCommand(auditRun));
	files.push(
		writeArtifact(ctx, "F", "audit.log", `${auditRun.stdout}${auditRun.stderr}`),
	);
	const auditLog = stripAnsi(`${auditRun.stdout}${auditRun.stderr}`);
	const auditParse = parseIebc01C9AuditSummary(auditLog);
	const auditFindings = auditParse.findings;
	if (auditRun.exit !== 0) failures.push(`AUDIT_EXIT:${String(auditRun.exit)}`);
	if (auditFindings === null) failures.push("AUDIT_FINDINGS_NOT_REPORTED");
	else if (auditFindings !== 0) failures.push(`AUDIT_FINDINGS:${auditFindings}`);

	const oracleBuildDir = join(phaseDir(ctx, "F"), "oracle-build");
	mkdirSync(oracleBuildDir, { recursive: true });
	const buildRun = runChild(
		[
			dafny,
			"build",
			"--target:py",
			`--output:${join(oracleBuildDir, "oracle")}`,
			IEBC01_C9_FORMAL_TARGETS.harnessC7,
		],
		{ cwd: ctx.repoRoot, timeoutMs: 900_000 },
	);
	commands.push(recordCommand(buildRun));
	files.push(
		writeArtifact(ctx, "F", "oracle.build.log", `${buildRun.stdout}${buildRun.stderr}`),
	);
	const oracleBuilt = existsSync(join(oracleBuildDir, "oracle-py"));
	if (buildRun.exit !== 0) {
		failures.push(`ORACLE_BUILD_EXIT:${String(buildRun.exit)}`);
	}
	if (!oracleBuilt) failures.push("ORACLE_BUILD_ARTIFACT_ABSENT");

	const actual = {
		modelVerified: modelSummary?.verified ?? null,
		modelErrors: modelSummary?.errors ?? null,
		modelImportVerified: importSummary?.verified ?? null,
		modelImportErrors: importSummary?.errors ?? null,
		harnessC6Verified: harnessC6?.verified ?? null,
		harnessC6Errors: harnessC6?.errors ?? null,
		harnessC7Verified: harnessC7?.verified ?? null,
		harnessC7Errors: harnessC7?.errors ?? null,
		auditFindings,
		oracleBuilt,
	};
	files.push(writeJsonArtifact(ctx, "F", "summary.json", actual));
	return {
		phaseId: "F",
		required: true,
		status:
			failures.length === 0 && commands.every((c) => c.exit === 0) ? "PASS" : "FAIL",
		commands,
		executionCount: commands.length,
		expected: { verifyErrors: 0, auditFindings: 0, commands: 6 },
		actual,
		artifacts: files,
		failureReasons: failures,
	};
};

const M_ADAPTER: PhaseAdapter = (ctx) => {
	const files: Iebc01C9Artifact[] = [];
	const commands: Iebc01C9Command[] = [];
	const failures: string[] = [];
	const bun = ctx.toolchain.bun.path ?? "bun";

	const run = runChild([bun, IEBC01_C9_FORMAL_TARGETS.mutants], {
		cwd: ctx.repoRoot,
		timeoutMs: 2_400_000,
	});
	commands.push(recordCommand(run));
	files.push(
		writeArtifact(ctx, "M", "mutants.log", `${run.stdout}${run.stderr}`),
	);
	const log = stripAnsi(`${run.stdout}${run.stderr}`);

	const parsed = parseIebc01C9MutantCampaign(log);
	for (const error of parsed.errors) failures.push(`MUTANT_PARSE:${error}`);
	const killedVariants = new Set<string>();
	for (const record of parsed.records) {
		if (iebc01C9MutantIsKilled(record)) killedVariants.add(record.variant);
		else failures.push(`MUTANT_NOT_KILLED:${record.variant}:${String(record.result)}`);
	}
	if (parsed.baselineExit !== 0 || parsed.baselineVerdict !== "PASS") {
		failures.push(
			`MUTANT_BASELINE_NOT_PASS:${String(parsed.baselineExit)}:${String(parsed.baselineVerdict)}`,
		);
	}
	if (parsed.baselineC3Exit !== 0) {
		failures.push(`MUTANT_BASELINE_C3_NOT_PASS:${String(parsed.baselineC3Exit)}`);
	}
	if (parsed.restoredExit !== 0 || parsed.restoredVerdict !== "PASS") {
		failures.push(
			`MUTANT_RESTORED_NOT_PASS:${String(parsed.restoredExit)}:${String(parsed.restoredVerdict)}`,
		);
	}
	if (parsed.restoredC3Exit !== 0) {
		failures.push(`MUTANT_RESTORED_C3_NOT_PASS:${String(parsed.restoredC3Exit)}`);
	}
	if (parsed.canonicalUnchanged !== "YES") {
		failures.push(`MUTANT_CANONICAL_CHANGED:${String(parsed.canonicalUnchanged)}`);
	}
	if (parsed.killedCount !== `${IEBC01_C9_MUTANT_VARIANT_COUNT}/${IEBC01_C9_MUTANT_VARIANT_COUNT}`) {
		failures.push(`MUTANT_KILLED_COUNT_LINE:${String(parsed.killedCount)}`);
	}
	if (parsed.survivors !== "NONE") {
		failures.push(`MUTANT_SURVIVORS:${String(parsed.survivors)}`);
	}
	if (parsed.campaignVerdict !== "PASS") {
		failures.push(`MUTANT_CAMPAIGN_VERDICT:${String(parsed.campaignVerdict)}`);
	}
	const actual = {
		declaredVariants: IEBC01_C9_MUTANT_VARIANTS.length,
		killed: killedVariants.size,
		survivors: IEBC01_C9_MUTANT_VARIANTS.length - killedVariants.size,
		baseline: parsed.baselineVerdict,
		restored: parsed.restoredVerdict,
		canonicalUnchanged: parsed.canonicalUnchanged,
		killedCount: parsed.killedCount,
		campaignVerdict: parsed.campaignVerdict,
	};
	if (run.exit !== 0) failures.push(`MUTANTS_EXIT:${String(run.exit)}`);
	if (killedVariants.size !== IEBC01_C9_MUTANT_VARIANT_COUNT) {
		failures.push(`MUTANTS_KILLED:${killedVariants.size}/${IEBC01_C9_MUTANT_VARIANT_COUNT}`);
	}
	files.push(writeJsonArtifact(ctx, "M", "summary.json", actual));
	return {
		phaseId: "M",
		required: true,
		status:
			failures.length === 0 && commands.every((c) => c.exit === 0) ? "PASS" : "FAIL",
		commands,
		executionCount: commands.length,
		expected: { variants: IEBC01_C9_MUTANT_VARIANT_COUNT, survivors: 0, commands: 1 },
		actual,
		artifacts: files,
		failureReasons: failures,
	};
};

/**
 * One raw, lossless correspondence observation. The raw SEQUENCE — not a Map —
 * is the authority: a Map silently collapses a duplicate key before the
 * comparator could see it, which is exactly the R01 integrity defect.
 */
export interface Iebc01C9RawObservation {
	readonly key: string;
	readonly decision: string;
}

export interface Iebc01C9RosterComparison {
	readonly ok: boolean;
	readonly errors: readonly string[];
	readonly compared: number;
	readonly oracleRawRows: number;
	readonly producerRawRows: number;
}

/**
 * Index one raw stream with EXPLICIT key uniqueness: duplicate, malformed and
 * empty rows are rejected BEFORE the sequence is converted to an index. A
 * duplicate is never silently collapsed and never silently dropped.
 */
function indexRawObservationStream(
	stream: readonly Iebc01C9RawObservation[],
	tag: "ORACLE" | "PRODUCER",
	errors: string[],
): Map<string, string> {
	const index = new Map<string, string>();
	const expected = new Set<string>(IEBC01_C9_X_ROSTER_KEYS);
	if (!Array.isArray(stream)) {
		errors.push(`${tag}_STREAM_NOT_A_SEQUENCE`);
		return index;
	}
	for (const row of stream) {
		const key = row?.key;
		const decision = row?.decision;
		if (typeof key !== "string" || key.length === 0) {
			errors.push(`${tag}_RAW_ROW_MALFORMED_KEY`);
			continue;
		}
		if (typeof decision !== "string" || decision.trim().length === 0) {
			errors.push(`${tag}_RAW_ROW_MALFORMED_DECISION:${key}`);
			continue;
		}
		if (index.has(key)) {
			errors.push(`DUPLICATE_${tag}_ROW:${key}`);
			continue;
		}
		if (!expected.has(key)) errors.push(`EXTRA_${tag}_ROW:${key}`);
		index.set(key, decision);
	}
	if (stream.length !== IEBC01_C9_X_ROSTER_SIZE) {
		errors.push(`${tag}_RAW_ROW_COUNT:${stream.length}`);
	}
	return index;
}

/**
 * THE STRICT COMPARATOR (one authority for the roster and every negative): BOTH
 * raw streams must carry EXACTLY the frozen 27-key roster, each key exactly
 * once, with no duplicate, extra, missing, oracle-only or malformed row, and
 * byte-identical decisions. Key uniqueness and cardinality are checked on the
 * raw sequence BEFORE either stream is indexed.
 */
export function compareIebc01C9Roster(
	oracleRaw: readonly Iebc01C9RawObservation[],
	producerRaw: readonly Iebc01C9RawObservation[],
): Iebc01C9RosterComparison {
	const errors: string[] = [];
	const oracle = indexRawObservationStream(oracleRaw, "ORACLE", errors);
	const producer = indexRawObservationStream(producerRaw, "PRODUCER", errors);
	const expected = new Set<string>(IEBC01_C9_X_ROSTER_KEYS);
	let compared = 0;
	for (const key of expected) {
		const o = oracle.get(key);
		const p = producer.get(key);
		if (o === undefined) {
			errors.push(`MISSING_ORACLE_ROW:${key}`);
			continue;
		}
		if (p === undefined) {
			errors.push(`MISSING_PRODUCER_ROW:${key}`);
			continue;
		}
		compared += 1;
		if (o !== p) errors.push(`DISAGREEMENT:${key}:oracle=${o}:producer=${p}`);
	}
	if (compared !== IEBC01_C9_X_ROSTER_SIZE) {
		errors.push(`COMPARED:${compared}/${IEBC01_C9_X_ROSTER_SIZE}`);
	}
	return {
		ok: errors.length === 0,
		errors,
		compared,
		oracleRawRows: Array.isArray(oracleRaw) ? oracleRaw.length : 0,
		producerRawRows: Array.isArray(producerRaw) ? producerRaw.length : 0,
	};
}

/**
 * Oracle argv per frozen key, read from the committed external roster with
 * STRICT validation: a missing, extra, duplicate, malformed or unexpected key
 * is an error and is never skipped, continued past or silently dropped.
 */
export interface Iebc01C9FrozenArgvLoad {
	readonly argvByKey: ReadonlyMap<string, readonly string[]>;
	readonly errors: readonly string[];
}

export function loadFrozenXArgv(
	text: string = readFileSync(join(REPO_ROOT, IEBC01_C9_X_ROSTER_PATH), "utf8"),
): Iebc01C9FrozenArgvLoad {
	const errors: string[] = [];
	const argvByKey = new Map<string, readonly string[]>();
	let parsed: { cases?: unknown } | null = null;
	try {
		parsed = JSON.parse(text) as { cases?: unknown };
	} catch {
		errors.push("X_ROSTER_JSON_PARSE_ERROR");
	}
	const cases = parsed !== null && Array.isArray(parsed.cases) ? (parsed.cases as unknown[]) : null;
	if (cases === null) {
		errors.push("X_ROSTER_CASES_ABSENT");
		return { argvByKey, errors };
	}
	const expected = new Set<string>(IEBC01_C9_X_ROSTER_KEYS);
	for (const rawCase of cases) {
		const entry = rawCase as { key?: unknown; argv?: unknown } | null;
		const key = entry !== null ? entry.key : undefined;
		if (typeof key !== "string" || key.length === 0) {
			errors.push("X_ROSTER_KEY_MALFORMED");
			continue;
		}
		if (!expected.has(key)) {
			errors.push(`X_ROSTER_KEY_UNEXPECTED:${key}`);
			continue;
		}
		if (!Array.isArray(entry!.argv) || (entry!.argv as unknown[]).length === 0) {
			errors.push(`X_ROSTER_ARGV_MALFORMED:${key}`);
			continue;
		}
		if (argvByKey.has(key)) {
			errors.push(`X_ROSTER_DUPLICATE_KEY:${key}`);
			continue;
		}
		argvByKey.set(key, (entry!.argv as unknown[]).map(String));
	}
	if (cases.length !== IEBC01_C9_X_ROSTER_SIZE) {
		errors.push(`X_ROSTER_CASE_COUNT:${cases.length}`);
	}
	for (const key of expected) {
		if (!argvByKey.has(key)) errors.push(`X_ROSTER_KEY_MISSING:${key}`);
	}
	return { argvByKey, errors };
}

/** Oracle argv per frozen key, read from the committed external roster. */
export function frozenXArgvByKey(): Map<string, readonly string[]> {
	return new Map(loadFrozenXArgv().argvByKey);
}

const X_ADAPTER: PhaseAdapter = (ctx) => {
	const files: Iebc01C9Artifact[] = [];
	const commands: Iebc01C9Command[] = [];
	const failures: string[] = [];
	const dafny = ctx.toolchain.dafny.path ?? "dafny";

	// 1 — build the compiled input-driven oracle from committed Dafny source.
	const buildDir = join(phaseDir(ctx, "X"), "oracle-build");
	mkdirSync(buildDir, { recursive: true });
	const buildRun = runChild(
		[
			dafny,
			"build",
			"--target:py",
			`--output:${join(buildDir, "oracle")}`,
			IEBC01_C9_FORMAL_TARGETS.harnessC7,
		],
		{ cwd: ctx.repoRoot, timeoutMs: 900_000 },
	);
	commands.push(recordCommand(buildRun));
	const oraclePy = join(buildDir, "oracle-py");
	if (buildRun.exit !== 0) failures.push(`X_ORACLE_BUILD_EXIT:${String(buildRun.exit)}`);
	if (!existsSync(oraclePy)) failures.push("X_ORACLE_BUILD_ABSENT");

	// 2 — collect the REAL 27-case producer rows as a LOSSLESS RAW SEQUENCE.
	const producerOut = join(phaseDir(ctx, "X"), "producer-collector.json");
	const bun = ctx.toolchain.bun.path ?? "bun";
	const collectorRun = runChild(
		[bun, "x", "vitest", "run", vscodeRel(IEBC01_C9_X_PRODUCER_COLLECTOR_REL)],
		{
			cwd: join(ctx.repoRoot, "apps/vscode"),
			timeoutMs: 1_800_000,
			env: { IEBC01C9C2_PRODUCER_OUT: producerOut },
		},
	);
	commands.push(recordCommand(collectorRun));
	if (collectorRun.exit !== 0) {
		failures.push(`X_PRODUCER_COLLECTOR_EXIT:${String(collectorRun.exit)}`);
	}
	// C9-C3 — R01: seal the FRESH collector bytes immediately after its
	// successful child completes and BEFORE the first oracle invocation. This is
	// the exact measured raw row sequence the 27 oracle runs are launched from;
	// it is never reconstructed from the projected producer/oracle decisions.
	const collectorCommandOrdinal = commands.length - 1;
	const collectorSealedSha = existsSync(producerOut)
		? sha256File(producerOut)
		: null;
	if (collectorSealedSha === null) {
		failures.push("X_COLLECTOR_SEAL_ABSENT");
	}
	interface Iebc01C9CollectedRow {
		readonly key: string;
		readonly argv: readonly string[];
		readonly argvSha256: string;
		readonly decision: string;
	}
	let collected: Iebc01C9CollectedRow[] = [];
	if (!existsSync(producerOut)) {
		failures.push("X_PRODUCER_COLLECTOR_ARTIFACT_ABSENT");
	} else {
		try {
			const parsed = JSON.parse(readFileSync(producerOut, "utf8")) as {
				rows?: unknown;
			};
			if (!Array.isArray(parsed.rows)) {
				failures.push("X_PRODUCER_COLLECTOR_ROWS_NOT_A_SEQUENCE");
			} else {
				collected = parsed.rows as Iebc01C9CollectedRow[];
			}
		} catch {
			failures.push("X_PRODUCER_COLLECTOR_MALFORMED");
		}
	}

	// 3 — execute the compiled oracle on EACH MEASURED argv from those rows.
	const oracleRaw: Iebc01C9RawObservation[] = [];
	const oracleRows: Array<{
		key: string;
		argv: readonly string[];
		argvSha256: string;
		decision: string;
	}> = [];
	for (const row of collected) {
		const argv = row?.argv;
		if (!Array.isArray(argv) || argv.length === 0) {
			failures.push(`X_MEASURED_ARGV_ABSENT:${String(row?.key)}`);
			continue;
		}
		const measuredSha = sha256(JSON.stringify(argv));
		if (measuredSha !== row.argvSha256) {
			failures.push(`X_MEASURED_ARGV_DIGEST_MISMATCH:${row.key}`);
		}
		if (!existsSync(oraclePy)) {
			failures.push(`X_ORACLE_ABSENT:${row.key}`);
			continue;
		}
		const run = runChild(["python3", oraclePy, ...argv], {
			cwd: ctx.repoRoot,
			timeoutMs: 120_000,
		});
		commands.push(recordCommand(run));
		if (run.exit !== 0) {
			failures.push(`X_ORACLE_EXIT:${row.key}:${String(run.exit)}`);
			continue;
		}
		const lines = run.stdout.split("\n").filter((l) => l.length > 0);
		if (lines[0] !== "IEBC01C7_ORACLE_V1" || lines.length !== 2) {
			failures.push(`X_ORACLE_FRAMING:${row.key}`);
			continue;
		}
		oracleRows.push({
			key: row.key,
			argv,
			argvSha256: row.argvSha256,
			decision: lines[1]!,
		});
		oracleRaw.push({ key: row.key, decision: lines[1]! });
	}
	files.push(writeJsonArtifact(ctx, "X", "oracle.json", { rows: oracleRows }));

	const producerRaw: Iebc01C9RawObservation[] = collected.map((row) => ({
		key: row.key,
		decision: row.decision,
	}));
	files.push(writeJsonArtifact(ctx, "X", "producer.json", { rows: producerRaw }));

	const comparison = compareIebc01C9Roster(oracleRaw, producerRaw);
	for (const error of comparison.errors) failures.push(`X_COMPARATOR:${error}`);
	files.push(
		writeJsonArtifact(ctx, "X", "comparator.json", {
			ok: comparison.ok,
			compared: IEBC01_C9_X_ROSTER_SIZE,
			errors: comparison.errors,
		}),
	);
	// C9-C2: the raw producer sequence written above IS the producer artifact. A
	// second write of an empty placeholder object here destroyed it (duplicate
	// artifact path, digest mismatch, PRODUCER_RAW_ROW_COUNT:0) and was refused by
	// the independent receipt validator.

	// 4 — negative controls on the SAME strict raw-sequence comparator.
	const negatives: Array<{ name: string; rejected: boolean }> = [];
	const fullRows: readonly Iebc01C9RawObservation[] = IEBC01_C9_X_ROSTER_KEYS.map(
		(k) => ({ key: k, decision: `row:${k}` }) as const,
	);
	const swapDecision = (
		rows: readonly Iebc01C9RawObservation[],
		key: string,
		decision: string,
	): Iebc01C9RawObservation[] =>
		rows.map((r) => (r.key === key ? { key: r.key, decision } : r));
	negatives.push({
		name: "missing-row",
		rejected: !compareIebc01C9Roster(fullRows.slice(1), fullRows).ok,
	});
	negatives.push({
		name: "extra-row",
		rejected: !compareIebc01C9Roster(
			[...fullRows, { key: "F99-extra", decision: "x" }],
			fullRows,
		).ok,
	});
	negatives.push({
		name: "wrong-outcome",
		rejected: !compareIebc01C9Roster(
			swapDecision(fullRows, "F01-absent", "different"),
			fullRows,
		).ok,
	});
	negatives.push({
		name: "malformed-empty-row",
		rejected: !compareIebc01C9Roster(
			swapDecision(fullRows, "F01-absent", "   "),
			fullRows,
		).ok,
	});
	// R01 discriminator: a DUPLICATE raw key on either stream must reject, even
	// though a Map would silently collapse it to 27 entries.
	negatives.push({
		name: "duplicate-oracle-row",
		rejected: !compareIebc01C9Roster(
			[...fullRows, { key: "F01-absent", decision: "row:F01-absent" }],
			fullRows,
		).ok,
	});
	negatives.push({
		name: "duplicate-producer-row",
		rejected: !compareIebc01C9Roster(
			fullRows,
			[...fullRows, { key: "F01-absent", decision: "row:F01-absent" }],
		).ok,
	});
	for (const n of negatives) {
		if (!n.rejected) failures.push(`X_NEGATIVE_NOT_REJECTED:${n.name}`);
	}
	files.push(writeJsonArtifact(ctx, "X", "negatives.json", { negatives }));

	// C9-C3 — R01: the sealed collector bytes must be byte-identical at seal time;
	// the collector artifact is bound into the declared X artifact roster and the
	// typed occurrence association is recorded in the X evidence.
	const collectorShaAtSeal = existsSync(producerOut)
		? sha256File(producerOut)
		: null;
	if (
		collectorSealedSha === null ||
		collectorShaAtSeal === null ||
		collectorShaAtSeal !== collectorSealedSha
	) {
		failures.push("X_COLLECTOR_BYTES_CHANGED_BEFORE_SEAL");
	}
	files.push({
		path: toPosixRelative(ctx.repoRoot, producerOut),
		sha256: collectorShaAtSeal ?? sha256(""),
	});

	const actual = {
		oracleRows: oracleRaw.length,
		producerRows: producerRaw.length,
		compared: comparison.compared,
		oracleRawRows: comparison.oracleRawRows,
		producerRawRows: comparison.producerRawRows,
		oracleOnly: comparison.oracleRawRows - comparison.compared,
		negativesRejected: negatives.filter((n) => n.rejected).length,
		// C9-C3 — R01: minimal typed collector occurrence -> artifact digest
		// association. The receiver re-derives every edge independently.
		executionBinding: {
			collectorArtifact: "producer-collector.json",
			collectorArtifactSha256: collectorSealedSha,
			collectorArtifactSha256AtSeal: collectorShaAtSeal,
			collectorCommandOrdinal,
			oracleBuildCommandOrdinal: 0,
			oracleExecutable: oraclePy,
			oracleDecisionFraming: "IEBC01C7_ORACLE_V1",
		},
	};
	files.push(writeJsonArtifact(ctx, "X", "summary.json", actual));
	return {
		phaseId: "X",
		required: true,
		status:
			failures.length === 0 && commands.every((c) => c.exit === 0) ? "PASS" : "FAIL",
		commands,
		executionCount: commands.length,
		expected: {
			keys: IEBC01_C9_X_ROSTER_SIZE,
			oracleOnly: 0,
			compared: IEBC01_C9_X_ROSTER_SIZE,
			commands: IEBC01_C9_EXPECTED_EXECUTION_COUNTS.X,
		},
		actual,
		artifacts: files,
		failureReasons: failures,
	};
};

/**
 * The committed real-production adverse witness: isolated scratch copies of the
 * production persistence seam (P-M06a/b/c), each of which produces a FALSE exact
 * receipt that the compiled oracle must reject. The witness never mutates the
 * canonical implementation.
 */
export const IEBC01_C9_ADVERSE_TEST_REL =
	"apps/vscode/src/sdk/__tests__/iebc01c9c2.adverse.test.ts";

const ADVERSE_ADAPTER: PhaseAdapter = (ctx) => {
	const files: Iebc01C9Artifact[] = [];
	const commands: Iebc01C9Command[] = [];
	const failures: string[] = [];
	const bun = ctx.toolchain.bun.path ?? "bun";

	// R06: the witness REGENERATES the three variants from the exact canonical
	// production bytes into a FRESH CONFINED scratch dir under this phase dir
	// and emits its per-variant receipts to variants.json.
	const adverseOut = join(phaseDir(ctx, "ADVERSE"), "variants.json");
	const adverseScratch = join(phaseDir(ctx, "ADVERSE"), "scratch");
	const run = runChild(
		[bun, "x", "vitest", "run", vscodeRel(IEBC01_C9_ADVERSE_TEST_REL)],
		{
			cwd: join(ctx.repoRoot, "apps/vscode"),
			timeoutMs: 1_200_000,
			env: {
				IEBC01C9C2_ADVERSE_OUT: adverseOut,
				IEBC01C9C2_ADVERSE_SCRATCH: adverseScratch,
			},
		},
	);
	commands.push(recordCommand(run));
	files.push(
		writeArtifact(ctx, "ADVERSE", "adverse.json", `${run.stdout}${run.stderr}`),
	);
	const summary = parseIebc01C9VitestSummary(`${run.stdout}${run.stderr}`);
	if (run.exit !== 0) failures.push(`ADVERSE_EXIT:${String(run.exit)}`);
	if (summary.testsPassed === null || summary.testsPassed <= 0) {
		failures.push("ADVERSE_NO_PASSING_TESTS");
	}
	if ((summary.testsFailed ?? 0) !== 0) {
		failures.push(`ADVERSE_FAILED_TESTS:${String(summary.testsFailed)}`);
	}

	// Read the REGENERATED per-variant receipts (lossless raw sequence).
	interface Iebc01C9AdverseRow {
		readonly variant: string;
		readonly rejected: boolean;
		readonly canonicalUnchanged: boolean;
		readonly canonicalShaBefore: string;
		readonly canonicalShaAfter: string;
		readonly mutantSha256: string;
		readonly oracleDecision: string;
		readonly oracleArgvSha256: string;
	}
	let adverseRows: Iebc01C9AdverseRow[] = [];
	let canonicalSha: string | null = null;
	if (!existsSync(adverseOut)) {
		failures.push("ADVERSE_VARIANTS_ARTIFACT_ABSENT");
	} else {
		try {
			const raw = readFileSync(adverseOut, "utf8");
			const parsed = JSON.parse(raw) as { rows?: unknown; canonicalSha256?: unknown };
			if (!Array.isArray(parsed.rows)) {
				failures.push("ADVERSE_VARIANTS_ROWS_NOT_A_SEQUENCE");
			} else {
				adverseRows = parsed.rows as Iebc01C9AdverseRow[];
			}
			if (typeof parsed.canonicalSha256 === "string") canonicalSha = parsed.canonicalSha256;
			else failures.push("ADVERSE_CANONICAL_SHA_ABSENT");
			files.push(writeArtifact(ctx, "ADVERSE", "variants.json", raw));
		} catch {
			failures.push("ADVERSE_VARIANTS_MALFORMED");
		}
	}
	const expectedVariants = IEBC01_C9_ADVERSE_VARIANTS.map((v) => v.variant);
	const seenVariants = new Set<string>();
	for (const row of adverseRows) {
		if (typeof row?.variant !== "string" || row.variant.length === 0) {
			failures.push("ADVERSE_VARIANT_ROW_MALFORMED");
			continue;
		}
		if (seenVariants.has(row.variant)) failures.push(`ADVERSE_VARIANT_DUPLICATE:${row.variant}`);
		seenVariants.add(row.variant);
		if (!expectedVariants.includes(row.variant)) {
			failures.push(`ADVERSE_VARIANT_UNEXPECTED:${row.variant}`);
		}
		if (row.rejected !== true) failures.push(`ADVERSE_VARIANT_NOT_REJECTED:${row.variant}`);
		if (row.canonicalUnchanged !== true) {
			failures.push(`ADVERSE_CANONICAL_CHANGED:${row.variant}`);
		}
		if (row.canonicalShaBefore !== row.canonicalShaAfter) {
			failures.push(`ADVERSE_CANONICAL_SHA_DRIFT:${row.variant}`);
		}
		if (canonicalSha !== null && row.canonicalShaAfter !== canonicalSha) {
			failures.push(`ADVERSE_CANONICAL_SHA_MISMATCH:${row.variant}`);
		}
		if (typeof row.mutantSha256 !== "string" || row.mutantSha256.length !== 64) {
			failures.push(`ADVERSE_MUTANT_SHA_ABSENT:${row.variant}`);
		}
		if (
			typeof row.oracleDecision !== "string" ||
			!row.oracleDecision.endsWith("exact=false")
		) {
			failures.push(`ADVERSE_ORACLE_NOT_REJECTING:${row.variant}`);
		}
		if (typeof row.oracleArgvSha256 !== "string" || row.oracleArgvSha256.length !== 64) {
			failures.push(`ADVERSE_ORACLE_ARGV_SHA_ABSENT:${row.variant}`);
		}
	}
	for (const variant of expectedVariants) {
		if (!seenVariants.has(variant)) failures.push(`ADVERSE_VARIANT_MISSING:${variant}`);
	}
	if (adverseRows.length !== expectedVariants.length) {
		failures.push(
			`ADVERSE_VARIANT_COUNT:${adverseRows.length}/${expectedVariants.length}`,
		);
	}

	// Native admission negatives on THIS campaign's own derived aggregation: a
	// missing, duplicated, failing, user-supplied-final or wrong-exit phase set
	// must never derive PASS.
	const negatives: Array<{ name: string; rejected: boolean }> = [];
	const good = IEBC01_C9_COMPOSED_PHASE_ROSTER.map((id) => ({
		phaseId: id,
		required: true,
		status: "PASS" as const,
		commands: Array.from(
			{ length: IEBC01_C9_EXPECTED_EXECUTION_COUNTS[id] },
			() => ({
				argv: ["fixed"] as readonly string[],
				cwd: ".",
				exit: 0,
				signal: null,
				timedOut: false,
				spawnFailed: false,
				startedAt: "1970-01-01T00:00:00.000Z",
				finishedAt: "1970-01-01T00:00:00.000Z",
				durationMs: 0,
				stdoutSha256: "0".repeat(64),
				stderrSha256: "0".repeat(64),
			}),
		),
		executionCount: IEBC01_C9_EXPECTED_EXECUTION_COUNTS[id],
		expected: {},
		actual: {},
		artifacts: [],
		failureReasons: [],
	}));
	negatives.push({
		name: "missing-phase",
		rejected: aggregateIebc01C9Qualification(good.slice(1)).status !== "PASS",
	});
	negatives.push({
		name: "duplicate-phase",
		rejected: aggregateIebc01C9Qualification([...good, good[0]!]).status !== "PASS",
	});
	negatives.push({
		name: "user-supplied-final",
		rejected:
			aggregateIebc01C9Qualification([
				...good,
				{ ...good[0]!, phaseId: IEBC01_C9_FINAL_PHASE_ID },
			]).status !== "PASS",
	});
	negatives.push({
		name: "failing-phase",
		rejected:
			aggregateIebc01C9Qualification([
				{ ...good[0]!, status: "FAIL" as const },
				...good.slice(1),
			]).status !== "PASS",
	});
	negatives.push({
		name: "massaged-phase-pass",
		rejected:
			aggregateIebc01C9Qualification(
				good.map((p, i) =>
					i === 0 ? { ...p, status: "PASS" as const, commands: [] } : p,
				),
			).status !== "PASS",
	});
	for (const n of negatives) {
		if (!n.rejected) failures.push(`ADVERSE_NEGATIVE_NOT_REJECTED:${n.name}`);
	}
	files.push(writeJsonArtifact(ctx, "ADVERSE", "negatives.json", { negatives }));

	const actual = {
		variants: IEBC01_C9_ADVERSE_VARIANTS.map((v) => v.variant),
		variantRows: adverseRows.map((r) => ({
			variant: r.variant,
			rejected: r.rejected,
			canonicalUnchanged: r.canonicalUnchanged,
			mutantSha256: r.mutantSha256,
			oracleDecision: r.oracleDecision,
		})),
		regenerated: true,
		canonicalSha256: canonicalSha,
		testsPassed: summary.testsPassed,
		testsFailed: summary.testsFailed,
		negativesRejected: negatives.filter((n) => n.rejected).length,
	};
	files.push(writeJsonArtifact(ctx, "ADVERSE", "summary.json", actual));
	return {
		phaseId: "ADVERSE",
		required: true,
		status:
			failures.length === 0 && commands.every((c) => c.exit === 0) ? "PASS" : "FAIL",
		commands,
		executionCount: commands.length,
		expected: {
			variants: IEBC01_C9_ADVERSE_VARIANTS.length,
			failedTests: 0,
			commands: 1,
		},
		actual,
		artifacts: files,
		failureReasons: failures,
	};
};

const PHASE_ADAPTERS: Readonly<Record<Iebc01C9ComposedPhaseId, PhaseAdapter>> = {
	Q: Q_ADAPTER,
	F: F_ADAPTER,
	M: M_ADAPTER,
	X: X_ADAPTER,
	ADVERSE: ADVERSE_ADAPTER,
};

// ============================================================================
// CAMPAIGN RUN
// ============================================================================

export interface Iebc01C9CampaignRunResult {
	readonly exitCode: number;
	readonly verdict: string;
	readonly receiptPath: string | null;
	readonly reasons: readonly string[];
}

function emit(result: Iebc01C9CampaignRunResult): Iebc01C9CampaignRunResult {
	console.log(
		JSON.stringify({
			campaign: "iebc01c9c1.composed.campaign.ts",
			verdict: result.verdict,
			receiptPath: result.receiptPath,
			reasonCount: result.reasons.length,
			reasons: result.reasons.slice(0, 24),
		}),
	);
	return result;
}

export function runCampaign(argv: readonly string[]): Iebc01C9CampaignRunResult {
	const repoRoot = REPO_ROOT;
	const cli = parseCampaignArgs(argv);
	if (!cli.ok || cli.ref === null || cli.outDir === null) {
		return emit({
			exitCode: 2,
			verdict: "CAMPAIGN_REFUSED",
			receiptPath: null,
			reasons: cli.errors,
		});
	}
	const ref = cli.ref;
	const confined = resolveConfinedOutputDir(repoRoot, cli.outDir);
	if (!confined.ok) {
		return emit({
			exitCode: 2,
			verdict: "CAMPAIGN_REFUSED",
			receiptPath: null,
			reasons: confined.reasons,
		});
	}
	const outDirAbs = confined.abs;
	const outDirRel = confined.rel;
	const phasesDir = join(outDirAbs, "phases");
	mkdirSync(phasesDir, { recursive: true });
	const invocationStartedAtMs = Date.now();
	const invocationStartedAt = new Date(invocationStartedAtMs).toISOString();
	const invocationId = basename(outDirAbs);

	const gitBefore = checkGitSubject(repoRoot, ref, outDirRel);
	const rosterFailures = verifyRosterTrackedAtRef(repoRoot, ref);
	const toolchainProbe = probeToolchain();
	const sourceBefore = measureSourceInputs(repoRoot);
	const preflightFailures = [
		...gitBefore.failures,
		...rosterFailures,
		...toolchainProbe.failures,
		...sourceBefore.failures,
	];

	const ctx: Iebc01C9CampaignContext = {
		repoRoot,
		outDirAbs,
		outDirRel,
		phasesDir,
		invocationId,
		invocationStartedAtMs,
		argv: [...argv],
		qualifyingRef: ref,
		head: gitBefore.head ?? "",
		tree: gitBefore.tree ?? "",
		branch: gitBefore.branch,
		toolchain: toolchainProbe.toolchain,
		sourceBefore,
	};

	const phases: Iebc01C9PhaseResult[] = [];
	for (const phaseId of IEBC01_C9_COMPOSED_PHASE_ROSTER) {
		try {
			phases.push(PHASE_ADAPTERS[phaseId](ctx));
		} catch (error) {
			phases.push(
				notExecutedResult(phaseId, `PHASE_THREW:${String(error).slice(0, 200)}`),
			);
		}
	}

	const sourceAfter = measureSourceInputs(repoRoot);
	const drift = diffSourceMeasurements(sourceBefore.entries, sourceAfter.entries);
	const gitAfter = checkGitSubject(repoRoot, ref, outDirRel);
	const aggregation = aggregateIebc01C9Qualification(phases);
	const allReasons = [
		...preflightFailures,
		...aggregation.reasons,
		...drift,
		...gitAfter.failures,
		...sourceAfter.failures,
		...(gitAfter.tree !== null && gitAfter.tree !== ctx.tree
			? [`TREE_DRIFT:${ctx.tree}:${gitAfter.tree}`]
			: []),
	];
	const derivedPass = allReasons.length === 0 && aggregation.status === "PASS";
	const finishedAtMs = Date.now();
	const executionCount = phases.reduce(
		(total, phase) => total + phase.commands.length,
		0,
	);
	const flakeLockPath = join(repoRoot, "tools/formal-verification/flake.lock");
	const flakeLockSha = existsSync(flakeLockPath) ? sha256File(flakeLockPath) : null;
	const tool = (entry: EffectiveTool) => ({
		name: entry.name,
		version: entry.version,
		path: entry.path,
		realPath: entry.realPath,
	});
	return finishCampaign({
		argv,
		ref,
		outDirAbs,
		gitBefore,
		gitAfter,
		ctx,
		sourceBefore,
		sourceAfter,
		drift,
		phases,
		aggregation,
		allReasons,
		derivedPass,
		finishedAtMs,
		invocationStartedAt,
		invocationStartedAtMs,
		executionCount,
		flakeLockSha,
		tool,
		preflightFailures,
	});
}

interface Iebc01C9FinishInput {
	readonly argv: readonly string[];
	readonly ref: string;
	readonly outDirAbs: string;
	readonly gitBefore: Iebc01C9GitSubjectReport;
	readonly gitAfter: Iebc01C9GitSubjectReport;
	readonly ctx: Iebc01C9CampaignContext;
	readonly sourceBefore: SourceMeasurement;
	readonly sourceAfter: SourceMeasurement;
	readonly drift: readonly string[];
	readonly phases: readonly Iebc01C9PhaseResult[];
	readonly aggregation: Iebc01C9Aggregation;
	readonly allReasons: readonly string[];
	readonly derivedPass: boolean;
	readonly finishedAtMs: number;
	readonly invocationStartedAt: string;
	readonly invocationStartedAtMs: number;
	readonly executionCount: number;
	readonly flakeLockSha: string | null;
	readonly tool: (entry: EffectiveTool) => Record<string, unknown>;
	readonly preflightFailures: readonly string[];
}

function finishCampaign(input: Iebc01C9FinishInput): Iebc01C9CampaignRunResult {
	const { ctx } = input;
	const receipt = {
		schema: IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: IEBC01_C9_COMPOSED_ACT_ID,
		campaignDefinitionAct: IEBC01_C9_COMPOSED_ACT_ID,
		executionOwnerAct: IEBC01_C9_COMPOSED_EXECUTION_OWNER_ACT_ID,
		subject: {
			id: IEBC01_C9_COMPOSED_SUBJECT_ID,
			scope: IEBC01_C9_COMPOSED_SCOPE,
		},
		acceptedCurrentClaimed: false,
		evidenceLabel: "SYNTHETIC_REAL",
		productionRuntimeDelta: "NONE",
		invocation: {
			id: ctx.invocationId,
			runner: IEBC01_C9_COMPOSED_ENTRYPOINT,
			argv: [...input.argv],
			cwd: ".",
			startedAt: input.invocationStartedAt,
			finishedAt: new Date(input.finishedAtMs).toISOString(),
			durationMs: input.finishedAtMs - input.invocationStartedAtMs,
			executionCount: input.executionCount,
		},
		qualifyingSubject: {
			requestedRef: input.ref,
			head: input.gitBefore.head,
			tree: input.gitBefore.tree,
			branch: input.gitBefore.branch,
			headAfter: input.gitAfter.head,
			treeAfter: input.gitAfter.tree,
			worktreeCleanBefore: input.gitBefore.worktreeClean === true,
			worktreeCleanAfter: input.gitAfter.worktreeClean === true,
			unexpectedEntries: [
				...input.gitBefore.unexpectedEntries,
				...input.gitAfter.unexpectedEntries,
			],
		},
		toolchain: {
			dafny: input.tool(ctx.toolchain.dafny),
			z3: input.tool(ctx.toolchain.z3),
			node: input.tool(ctx.toolchain.node),
			bun: input.tool(ctx.toolchain.bun),
			bunRuntimeVersion: ctx.toolchain.bunRuntimeVersion,
			flakeLockSha256: input.flakeLockSha,
		},
		sourceInputs: {
			before: [...input.sourceBefore.entries],
			after: [...input.sourceAfter.entries],
			drift: [...input.drift],
			failures: [...input.sourceBefore.failures, ...input.sourceAfter.failures],
			closureFingerprintBefore: input.sourceBefore.closureFingerprint,
			closureFingerprintAfter: input.sourceAfter.closureFingerprint,
		},
		phases: [...input.phases],
		finalComposedQualification: {
			phaseId: IEBC01_C9_FINAL_PHASE_ID,
			status: input.aggregation.status,
			suppliedByUser: false,
			derivedFrom: [...IEBC01_C9_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...IEBC01_C9_COMPOSED_PHASE_ROSTER],
			includedPhases: [...input.aggregation.includedPhases],
			reasons: [...input.aggregation.reasons],
		},
		preflightFailures: [...input.preflightFailures],
		verdict: input.derivedPass ? "COMPOSED_PASS" : "COMPOSED_INCOMPLETE",
		reasons: [...input.allReasons],
	};
	const receiptPathAbs = join(input.outDirAbs, IEBC01_C9_COMPOSED_RECEIPT_FILENAME);
	writeFileSync(receiptPathAbs, `${JSON.stringify(receipt, null, 2)}\n`);
	return emit({
		exitCode: input.derivedPass ? 0 : 1,
		verdict: receipt.verdict,
		receiptPath: toPosixRelative(ctx.repoRoot, receiptPathAbs),
		reasons: input.allReasons,
	});
}

// ============================================================================
// CLI ENTRYPOINT
// ============================================================================

const isDirectInvocation =
	process.argv[1] !== undefined &&
	resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectInvocation) {
	const result = runCampaign(process.argv.slice(2));
	process.exit(result.exitCode);
}

