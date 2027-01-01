/**
 * ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01
 *
 * TWL TL01 — EXECUTABLE composed source-qualification campaign.
 *
 * One process executes the fixed, repo-owned four-phase roster on an EXACT
 * COMMITTED subject and writes a machine-readable receipt into an ACT-owned
 * invocation directory. It never mutates the subject, never trusts a stale
 * output, never accepts a caller-supplied verdict and never emits a composed
 * PASS unless every required phase actually executed and passed.
 *
 * Invocation (inside the pinned `nix develop path:./tools/formal-verification`
 * shell, with an invocation-scoped writable XDG_CACHE_HOME):
 *
 *   env -u FORCE_COLOR -u NO_COLOR bun \
 *     tools/formal-verification/verification/twl-tl01.composed.campaign.ts \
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
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	statSync,
	writeFileSync,
} from "node:fs";
import {
	basename,
	dirname,
	isAbsolute,
	join,
	relative,
	resolve,
	sep,
} from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");

// ============================================================================
// STABLE FAMILY IDENTITY / SCHEMA
// ============================================================================

export const TWL_TL01_COMPOSED_RECEIPT_SCHEMA =
	"TWL_TL01_COMPOSED_QUALIFICATION_RECEIPT" as const;
export const TWL_TL01_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0" as const;
export const TWL_TL01_COMPOSED_SUBJECT_ID =
	"twl-tl01.terminal-liveness-and-qualification-admission" as const;
export const TWL_TL01_COMPOSED_SCOPE =
	"TWL_TL01_COMPOSED_SOURCE_QUALIFICATION" as const;
export const TWL_TL01_COMPOSED_ACT_ID =
	"ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01" as const;
/** This act owns its own fresh execution (no transport handoff exists yet). */
export const TWL_TL01_EXECUTION_OWNER_ACT_ID = TWL_TL01_COMPOSED_ACT_ID;
/** Confined ACT-owned evidence root the invocation root must stay inside. */
export const TWL_TL01_COMPOSED_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01" as const;
export const TWL_TL01_COMPOSED_RECEIPT_FILENAME =
	"campaign-receipt.json" as const;

export const TWL_TL01_COMPOSED_PHASE_ROSTER = [
	"MODEL_VERIFY_AUDIT",
	"MUTATION_CAMPAIGN",
	"ORACLE_CORRESPONDENCE",
	"CONNECTED_TESTS",
] as const;
export type TwlTl01ComposedPhaseId =
	(typeof TWL_TL01_COMPOSED_PHASE_ROSTER)[number];
export const TWL_TL01_FINAL_PHASE_ID = "FINAL_COMPOSED_QUALIFICATION" as const;

/** Fixed per-phase expected exit of the phase's child processes. */
export const TWL_TL01_PHASE_EXPECTED_EXIT: Readonly<
	Record<TwlTl01ComposedPhaseId, number>
> = {
	MODEL_VERIFY_AUDIT: 0,
	MUTATION_CAMPAIGN: 0,
	ORACLE_CORRESPONDENCE: 0,
	CONNECTED_TESTS: 0,
};

/** Expected child-command count per phase (fixed roster, never output-derived). */
export const TWL_TL01_EXPECTED_EXECUTION_COUNTS: Readonly<
	Record<TwlTl01ComposedPhaseId, number>
> = {
	MODEL_VERIFY_AUDIT: 3,
	MUTATION_CAMPAIGN: 1,
	ORACLE_CORRESPONDENCE: 5,
	CONNECTED_TESTS: 4,
};

/** Expected artifact files (relative to `<invocationRoot>/phases/<PHASE>/`). */
export const TWL_TL01_PHASE_ARTIFACT_FILES: Readonly<
	Record<TwlTl01ComposedPhaseId, readonly string[]>
> = {
	MODEL_VERIFY_AUDIT: [
		"model.verify.log",
		"harness.verify.log",
		"audit.log",
		"summary.json",
	],
	MUTATION_CAMPAIGN: ["mutants.log", "summary.json"],
	ORACLE_CORRESPONDENCE: [
		"oracle-rows.txt",
		"producer-rows.txt",
		"admission-rows.txt",
		"correspondence.json",
		"comparator.log",
		"producer.log",
		"summary.json",
	],
	CONNECTED_TESTS: [
		"liveness.log",
		"recovery.log",
		"corpus.json",
		"corpus.log",
		"e-roster.json",
		"e-roster.log",
		"summary.json",
	],
};

/** Exact load-bearing source inputs (whole-file sha256 closure). */
export interface TwlTl01SourceInputSpec {
	readonly path: string;
	readonly role: string;
}

export const TWL_TL01_COMPOSED_SOURCE_INPUTS: readonly TwlTl01SourceInputSpec[] =
	[
		// Formal model, oracle harness, compiled oracle artifact and frozen rows.
		{
			path: "tools/formal-verification/verification/twl-tl01.terminal-liveness-and-qualification-admission.dfy",
			role: "formal-model",
		},
		{
			path: "tools/formal-verification/verification/twl-tl01.oracle-harness.dfy",
			role: "formal-oracle-harness",
		},
		{
			path: "tools/formal-verification/verification/twl-tl01.oracle-harness.js",
			role: "compiled-oracle-artifact",
		},
		{
			path: "tools/formal-verification/verification/twl-tl01.oracle-rows.txt",
			role: "oracle-rows",
		},
		{
			path: "tools/formal-verification/verification/twl-tl01.producer-rows.txt",
			role: "producer-rows",
		},
		{
			path: "tools/formal-verification/verification/twl-tl01.correspondence-receipt.json",
			role: "correspondence-receipt",
		},
		{
			path: "tools/formal-verification/verification/twl-tl01.corpus-roster.json",
			role: "frozen-corpus-roster",
		},
		{
			path: "tools/formal-verification/verification/twl-tl01.audit.mjs",
			role: "formal-audit",
		},
		{
			path: "tools/formal-verification/verification/twl-tl01.mutants.mjs",
			role: "mutation-runner",
		},
		{
			path: "tools/formal-verification/verification/twl-tl01.correspondence-check.ts",
			role: "correspondence-comparator",
		},
		// Campaign + typed receipt validator + registration/selector/status authority.
		{
			path: "tools/formal-verification/verification/twl-tl01.composed.campaign.ts",
			role: "campaign-runner",
		},
		{
			path: "tools/formal-verification/status/twl-tl01.composed.receipt.ts",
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
		// Load-bearing production seams of the TL01 repair.
		{
			path: "apps/vscode/src/sdk/task-work-ledger/session-host.ts",
			role: "production-seam:session-host",
		},
		{
			path: "apps/vscode/src/sdk/task-work-ledger/completion-hold-dead-end.ts",
			role: "production-seam:completion-hold-dead-end",
		},
		{
			path: "apps/vscode/src/sdk/task-work-ledger/coordinator.ts",
			role: "production-seam:coordinator",
		},
		{
			path: "apps/vscode/elm/task-work-ledger/src/Transition.elm",
			role: "production-model:elm-transition",
		},
		// Connected tests / real producer collector.
		{
			path: "apps/vscode/src/sdk/__tests__/task-work-ledger.tl01-qualification-admission-liveness01.test.ts",
			role: "connected-test:liveness",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/task-work-ledger.tl01-correspondence.producer.test.ts",
			role: "producer-collector",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/task-work-ledger.local-qualification-connected-recovery01.lqra01.w2.test.ts",
			role: "connected-test:recovery",
		},
		// ACT-CLINEMM-TWL-TL01-C5-R4 — the two MANDATORY RECEIVING WITNESS
		// sources. C5-R3 delivered them, but they were absent from this closure
		// and from CORPUS_TEST_RELS, so a COMPOSED_PASS bound neither (the
		// reported P0 qualification-coverage defect). Binding them here makes the
		// native input closure, its recorded closure fingerprint and the corpus
		// roster all depend on their exact bytes.
		{
			path: "apps/vscode/src/sdk/__tests__/task-work-ledger.tl01c5r2.restore-dispatch-consumption.test.ts",
			role: "connected-test:receiving-witness:dispatch-consumption",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/task-work-ledger.tl01c5r2.restore-receiving-authority.test.ts",
			role: "connected-test:receiving-witness:receiving-authority",
		},
	];

export const TWL_TL01_ROSTER_PATHS: readonly string[] =
	TWL_TL01_COMPOSED_SOURCE_INPUTS.map((s) => s.path);

// ============================================================================
// PHASE RESULT TYPES + STRICT DERIVED AGGREGATION
// ============================================================================

export type TwlTl01PhaseRunStatus = "PASS" | "FAIL" | "NOT_EXECUTED";

export interface TwlTl01Command {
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

export interface TwlTl01Artifact {
	readonly path: string;
	readonly sha256: string;
}

export interface TwlTl01PhaseResult {
	readonly phaseId: string;
	readonly required: boolean;
	readonly status: TwlTl01PhaseRunStatus;
	readonly commands: readonly TwlTl01Command[];
	readonly executionCount: number;
	readonly expected: Record<string, unknown>;
	readonly actual: Record<string, unknown>;
	readonly artifacts: readonly TwlTl01Artifact[];
	readonly failureReasons: readonly string[];
}

export interface TwlTl01Aggregation {
	readonly finalPhaseId: typeof TWL_TL01_FINAL_PHASE_ID;
	readonly status: "PASS" | "FAIL";
	readonly reasons: readonly string[];
	readonly includedPhases: readonly string[];
	readonly requiredPhases: readonly TwlTl01ComposedPhaseId[];
}

/**
 * STRICT, fail-closed derivation of the composed verdict. A phase qualifies only
 * when it is a required roster member present EXACTLY once, its own typed status
 * is PASS, it executed at least once, every recorded child command exited with
 * the phase's fixed expected status, and it reported no failure reason.
 */
export function aggregateTwlTl01Qualification(
	phases: readonly TwlTl01PhaseResult[],
): TwlTl01Aggregation {
	const reasons: string[] = [];
	const byId = new Map<string, TwlTl01PhaseResult[]>();
	for (const phase of phases) {
		if (typeof phase?.phaseId !== "string" || phase.phaseId.length === 0) {
			reasons.push("MALFORMED_PHASE_RESULT:missing-phase-id");
			continue;
		}
		const list = byId.get(phase.phaseId) ?? [];
		list.push(phase);
		byId.set(phase.phaseId, list);
	}
	const known = new Set<string>(TWL_TL01_COMPOSED_PHASE_ROSTER);
	for (const id of byId.keys()) {
		if (id === TWL_TL01_FINAL_PHASE_ID) {
			reasons.push(`USER_SUPPLIED_FINAL_VERDICT_REFUSED:${id}`);
			continue;
		}
		if (!known.has(id)) reasons.push(`UNKNOWN_PHASE:${id}`);
	}
	for (const id of TWL_TL01_COMPOSED_PHASE_ROSTER) {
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
		if (phase.required !== true)
			reasons.push(`MALFORMED_PHASE_RESULT:${id}:required-flag`);
		if (phase.status !== "PASS")
			reasons.push(`PHASE_NOT_PASS:${id}:${String(phase.status)}`);
		if (!(phase.executionCount >= 1)) reasons.push(`PHASE_NOT_EXECUTED:${id}`);
		const commands = Array.isArray(phase.commands) ? phase.commands : [];
		if (commands.length === 0) reasons.push(`MISSING_COMMAND_IDENTITY:${id}`);
		const expectedExit =
			TWL_TL01_PHASE_EXPECTED_EXIT[id as TwlTl01ComposedPhaseId];
		for (const [index, command] of commands.entries()) {
			if (command.timedOut === true)
				reasons.push(`PHASE_COMMAND_TIMED_OUT:${id}:${index}`);
			if (command.spawnFailed === true)
				reasons.push(`PHASE_COMMAND_SPAWN_FAILED:${id}:${index}`);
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
		finalPhaseId: TWL_TL01_FINAL_PHASE_ID,
		status: reasons.length === 0 ? "PASS" : "FAIL",
		reasons,
		includedPhases: [...byId.keys()],
		requiredPhases: TWL_TL01_COMPOSED_PHASE_ROSTER,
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
	return (
		rel === "" || (!rel.startsWith("../") && rel !== ".." && !isAbsolute(rel))
	);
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
	for (const spec of TWL_TL01_COMPOSED_SOURCE_INPUTS) {
		const abs = join(repoRoot, spec.path);
		if (!existsSync(abs)) {
			failures.push(`SOURCE_INPUT_MISSING:${spec.path}`);
			entries.push({ path: spec.path, role: spec.role, sha256: null });
			continue;
		}
		try {
			entries.push({
				path: spec.path,
				role: spec.role,
				sha256: sha256File(abs),
			});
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
	else if (!/^[0-9a-f]{40}$/.test(ref))
		errors.push("CLI_REF_NOT_FULL_COMMIT_SHA");
	if (outDir === null) errors.push("CLI_MISSING_REQUIRED:--out-dir");
	return { ok: errors.length === 0, ref, outDir, errors };
}

/**
 * Confine the output directory to the execution-owned evidence root. Refuses a
 * path outside the root, the root itself, traversal, symlink/realpath escape,
 * and any non-fresh (existing) content.
 */
export function resolveConfinedOutputDir(
	repoRoot: string,
	outDirRaw: string,
	evidenceRoot: string = TWL_TL01_COMPOSED_EVIDENCE_ROOT,
):
	| { readonly ok: true; readonly abs: string; readonly rel: string }
	| { readonly ok: false; readonly reasons: readonly string[] } {
	const reasons: string[] = [];
	const normalizedRaw = outDirRaw.split(sep).join("/");
	if (normalizedRaw.split("/").includes(".."))
		reasons.push("OUT_DIR_CONTAINS_TRAVERSAL");
	const abs = isAbsolute(outDirRaw)
		? resolve(outDirRaw)
		: resolve(repoRoot, outDirRaw);
	const rootAbs = join(repoRoot, evidenceRoot);
	if (!isInside(rootAbs, abs) || abs === rootAbs)
		reasons.push("OUT_DIR_OUTSIDE_ACT_OWNED_ROOT");
	if (!isInside(repoRoot, abs) || abs === repoRoot)
		reasons.push("OUT_DIR_OUTSIDE_REPOSITORY");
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
			if (!isInside(realRoot, realProbe))
				reasons.push("OUT_DIR_SYMLINK_ESCAPE");
		} catch {
			reasons.push("OUT_DIR_REALPATH_UNRESOLVABLE");
		}
	}
	if (existsSync(join(abs, TWL_TL01_COMPOSED_RECEIPT_FILENAME)))
		reasons.push("STALE_RECEIPT_PRESENT_IN_OUT_DIR");
	if (existsSync(join(abs, "phases")))
		reasons.push("STALE_PHASE_ARTIFACTS_PRESENT_IN_OUT_DIR");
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

export interface TwlTl01CampaignToolchain {
	readonly dafny: EffectiveTool;
	readonly z3: EffectiveTool;
	readonly node: EffectiveTool;
	readonly bun: EffectiveTool;
	readonly bunRuntimeVersion: string | null;
}

function probeToolchain(): {
	toolchain: TwlTl01CampaignToolchain;
	failures: string[];
} {
	const failures: string[] = [];
	const dafny = probeTool("dafny", "--version");
	const z3 = probeTool("z3", "--version");
	const node = probeTool("node", "--version");
	const bun = probeTool("bun", "--version");
	const bunRuntimeVersion =
		(process.versions as Record<string, string | undefined>).bun ?? null;
	const toolchain: TwlTl01CampaignToolchain = {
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

export interface TwlTl01CampaignContext {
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
	readonly toolchain: TwlTl01CampaignToolchain;
	readonly sourceBefore: SourceMeasurement;
}

// ============================================================================
// EXACT-SUBJECT GIT CONTEXT
// ============================================================================

export interface TwlTl01GitSubjectReport {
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
): TwlTl01GitSubjectReport {
	const failures: string[] = [];
	const headRun = git(repoRoot, ["rev-parse", "HEAD"]);
	const head = headRun.exit === 0 ? headRun.out.trim() : null;
	if (head === null || !/^[0-9a-f]{40}$/.test(head))
		failures.push("GIT_HEAD_UNRESOLVED");
	const treeRun = git(repoRoot, ["rev-parse", "HEAD^{tree}"]);
	const tree = treeRun.exit === 0 ? treeRun.out.trim() : null;
	if (tree === null || !/^[0-9a-f]{40}$/.test(tree))
		failures.push("GIT_TREE_UNRESOLVED");
	if (head !== null && head !== qualifyingRef)
		failures.push(`QUALIFYING_REF_MISMATCH:${qualifyingRef}:head=${head}`);
	const refRun = git(repoRoot, [
		"rev-parse",
		"--verify",
		`${qualifyingRef}^{commit}`,
	]);
	if (refRun.exit !== 0)
		failures.push(`QUALIFYING_REF_UNRESOLVED:${qualifyingRef}`);
	const branchRun = git(repoRoot, ["rev-parse", "--abbrev-ref", "HEAD"]);
	const branch = branchRun.exit === 0 ? branchRun.out.trim() : null;
	const statusRun = git(repoRoot, [
		"status",
		"--porcelain=v1",
		"--untracked-files=all",
	]);
	if (statusRun.exit !== 0) failures.push("GIT_STATUS_UNREADABLE");
	const unexpectedEntries: string[] = [];
	const allowedPrefix = `${outDirRel}/`;
	for (const rawLine of statusRun.out.split("\n")) {
		if (rawLine.length === 0) continue;
		const code = rawLine.slice(0, 2);
		const rest = rawLine.slice(3).trim();
		const path = rest.includes(" -> ") ? rest.split(" -> ").pop()! : rest;
		const confinedOutput =
			code === "??" && (path === outDirRel || path.startsWith(allowedPrefix));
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
export function verifyRosterTrackedAtRef(
	repoRoot: string,
	ref: string,
): string[] {
	const failures: string[] = [];
	for (const spec of TWL_TL01_COMPOSED_SOURCE_INPUTS) {
		const typeRun = git(repoRoot, ["cat-file", "-t", `${ref}:${spec.path}`]);
		if (typeRun.exit !== 0 || typeRun.out.trim() !== "blob") {
			failures.push(`ROSTER_NOT_TRACKED_BLOB_AT_REF:${spec.path}`);
			continue;
		}
		const showRun = git(repoRoot, ["show", `${ref}:${spec.path}`]);
		if (showRun.exit !== 0) {
			failures.push(`ROSTER_BLOB_UNREADABLE_AT_REF:${spec.path}`);
		}
	}
	return failures;
}

// ============================================================================
// PHASE RESULT HELPERS
// ============================================================================

function notExecutedResult(
	phaseId: TwlTl01ComposedPhaseId,
	reason: string,
): TwlTl01PhaseResult {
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

function phaseDir(
	ctx: TwlTl01CampaignContext,
	phaseId: TwlTl01ComposedPhaseId,
): string {
	const dir = join(ctx.phasesDir, phaseId);
	mkdirSync(dir, { recursive: true });
	return dir;
}

function writeArtifact(
	ctx: TwlTl01CampaignContext,
	phaseId: TwlTl01ComposedPhaseId,
	fileName: string,
	content: string,
): TwlTl01Artifact {
	const dir = phaseDir(ctx, phaseId);
	const abs = join(dir, fileName);
	writeFileSync(abs, content);
	return { path: toPosixRelative(ctx.repoRoot, abs), sha256: sha256(content) };
}

function writeJsonArtifact(
	ctx: TwlTl01CampaignContext,
	phaseId: TwlTl01ComposedPhaseId,
	fileName: string,
	value: unknown,
): TwlTl01Artifact {
	return writeArtifact(
		ctx,
		phaseId,
		fileName,
		`${JSON.stringify(value, null, 2)}\n`,
	);
}

function recordCommand(run: ChildRunResult): TwlTl01Command {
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

// ============================================================================
// PHYSICAL ARTIFACT PARSERS (re-parsed by the independent receipt validator)
// ============================================================================

export interface TwlTl01VerifySummary {
	readonly verified: number;
	readonly errors: number;
}

export function parseTwlTl01VerifySummary(
	output: string,
): TwlTl01VerifySummary | null {
	const match =
		/Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(
			output,
		);
	if (!match) return null;
	return { verified: Number(match[1]), errors: Number(match[2]) };
}

export interface TwlTl01AuditSummary {
	readonly findings: number | null;
	readonly modelVerified: number | null;
	readonly modelErrors: number | null;
	readonly harnessVerified: number | null;
	readonly harnessErrors: number | null;
	readonly modelOk: boolean;
	readonly harnessOk: boolean;
	/** Both subjects carried a REAL `dafny audit` report with zero findings. */
	readonly dafnyAuditOk?: boolean;
}

type PhaseAdapter = (ctx: TwlTl01CampaignContext) => TwlTl01PhaseResult;

const MODEL_REL =
	"tools/formal-verification/verification/twl-tl01.terminal-liveness-and-qualification-admission.dfy";
const HARNESS_REL =
	"tools/formal-verification/verification/twl-tl01.oracle-harness.dfy";
const AUDIT_REL = "tools/formal-verification/verification/twl-tl01.audit.mjs";
const MUTANTS_REL =
	"tools/formal-verification/verification/twl-tl01.mutants.mjs";
const CHECK_REL =
	"tools/formal-verification/verification/twl-tl01.correspondence-check.ts";
const PRODUCER_TEST_REL =
	"apps/vscode/src/sdk/__tests__/task-work-ledger.tl01-correspondence.producer.test.ts";
const LIVENESS_TEST_REL =
	"apps/vscode/src/sdk/__tests__/task-work-ledger.tl01-qualification-admission-liveness01.test.ts";
const RECOVERY_TEST_REL =
	"apps/vscode/src/sdk/__tests__/task-work-ledger.local-qualification-connected-recovery01.lqra01.w2.test.ts";
const E_ROSTER_CHECK_REL =
	"tools/formal-verification/verification/twl-tl01.e-roster-check.ts";
const E_SUBKEYS_REL =
	"tools/formal-verification/verification/twl-tl01.e-subkeys.json";
/**
 * FROZEN mandatory semantic corpus (E01-E18 witnesses + C1/C2 regressions).
 * The E01-E18 subkey binding is proven against the real executed test ids of
 * THIS run, never against file paths.
 */
const CORPUS_TEST_RELS: readonly string[] = [
	"apps/vscode/src/sdk/__tests__/execution-stagnation-settlement-composition01.essc01.production-seam.test.ts",
	"apps/vscode/src/sdk/__tests__/execution-stagnation-terminal-settlement01.ests01.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.completion-hold-dead-end01.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.completion-hold-dead-end03.consumption.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.completion-hold-dead-end04.blockers.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.executable-qualification-recovery-liveness01.eqi03c1.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.executable-qualification-runtime-composition01.eqi03.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.executable-qualification-same-invocation01.eqi03c1.w2.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.local-qualification-connected-recovery01.lqra01.w2.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.local-qualification-selection01.lqra01.w4.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.normal-session-provisioning.dev04.w1w3.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.qualification-authority-separation01.qas01.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.stale-terminal-qualification-dead-end01.stq01.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.tl01-correspondence.producer.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.tl01-qualification-admission-liveness01.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.tl01c1.fresh-admission-route.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.truthful-qualification-termination01.eqi02c1.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.truthful-qualification-termination02.runtime-consumer.eqi02c1.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.twl-tac01-c4.durable-restore.c4.test.ts",
	// ACT-CLINEMM-TWL-TL01-C5-R4 — the two MANDATORY RECEIVING WITNESSES.
	// Executed inside THIS corpus invocation (never as a separate side run), so
	// the native validator binds their real case identities and results.
	"apps/vscode/src/sdk/__tests__/task-work-ledger.tl01c5r2.restore-dispatch-consumption.test.ts",
	"apps/vscode/src/sdk/__tests__/task-work-ledger.tl01c5r2.restore-receiving-authority.test.ts",
];

/** vitest resolves a file relative to the `apps/vscode` package root. */
const vscodeRel = (repoRelPath: string): string =>
	repoRelPath.replace(/^apps\/vscode\//, "");

const ANSI_ESCAPE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

function stripAnsi(text: string): string {
	return text.replace(ANSI_ESCAPE, "");
}

const MODEL_VERIFY_AUDIT_ADAPTER: PhaseAdapter = (ctx) => {
	const files: TwlTl01Artifact[] = [];
	const commands: TwlTl01Command[] = [];
	const failures: string[] = [];
	const dafny = ctx.toolchain.dafny.path ?? "dafny";
	const bun = ctx.toolchain.bun.path ?? "bun";

	const modelRun = runChild(
		[dafny, "verify", "--verification-time-limit", "60", MODEL_REL],
		{
			cwd: ctx.repoRoot,
			timeoutMs: 600_000,
		},
	);
	commands.push(recordCommand(modelRun));
	files.push(
		writeArtifact(
			ctx,
			"MODEL_VERIFY_AUDIT",
			"model.verify.log",
			`${modelRun.stdout}${modelRun.stderr}`,
		),
	);
	const modelSummary = parseTwlTl01VerifySummary(modelRun.output);

	const harnessRun = runChild(
		[dafny, "verify", "--verification-time-limit", "60", HARNESS_REL],
		{
			cwd: ctx.repoRoot,
			timeoutMs: 600_000,
		},
	);
	commands.push(recordCommand(harnessRun));
	files.push(
		writeArtifact(
			ctx,
			"MODEL_VERIFY_AUDIT",
			"harness.verify.log",
			`${harnessRun.stdout}${harnessRun.stderr}`,
		),
	);
	const harnessSummary = parseTwlTl01VerifySummary(harnessRun.output);

	const auditRun = runChild([bun, AUDIT_REL], {
		cwd: ctx.repoRoot,
		timeoutMs: 600_000,
	});
	commands.push(recordCommand(auditRun));
	files.push(
		writeArtifact(
			ctx,
			"MODEL_VERIFY_AUDIT",
			"audit.log",
			`${auditRun.stdout}${auditRun.stderr}`,
		),
	);
	const auditSummary = parseTwlTl01AuditLog(stripAnsi(auditRun.stdout));

	if (modelRun.exit !== 0)
		failures.push(`MODEL_VERIFY_EXIT:${String(modelRun.exit)}`);
	if (harnessRun.exit !== 0)
		failures.push(`HARNESS_VERIFY_EXIT:${String(harnessRun.exit)}`);
	if (auditRun.exit !== 0) failures.push(`AUDIT_EXIT:${String(auditRun.exit)}`);
	if (
		modelSummary === null ||
		modelSummary.errors !== 0 ||
		modelSummary.verified <= 0
	) {
		failures.push("MODEL_VERIFY_NOT_CLEAN");
	}
	if (
		harnessSummary === null ||
		harnessSummary.errors !== 0 ||
		harnessSummary.verified <= 0
	) {
		failures.push("HARNESS_VERIFY_NOT_CLEAN");
	}
	if (auditSummary.findings !== 0)
		failures.push(`AUDIT_FINDINGS:${String(auditSummary.findings)}`);
	if (!auditSummary.modelOk) failures.push("AUDIT_MODEL_VERIFY_NOT_OK");
	if (!auditSummary.harnessOk) failures.push("AUDIT_HARNESS_VERIFY_NOT_OK");
	if (auditSummary.dafnyAuditOk !== true) failures.push("AUDIT_NOT_REAL_DAFNY_AUDIT");

	const actual = {
		modelVerified: modelSummary?.verified ?? null,
		modelErrors: modelSummary?.errors ?? null,
		harnessVerified: harnessSummary?.verified ?? null,
		harnessErrors: harnessSummary?.errors ?? null,
		auditFindings: auditSummary.findings,
		dafnyAuditOk: auditSummary.dafnyAuditOk === true,
	};
	files.push(
		writeJsonArtifact(ctx, "MODEL_VERIFY_AUDIT", "summary.json", actual),
	);
	return {
		phaseId: "MODEL_VERIFY_AUDIT",
		required: true,
		status:
			failures.length === 0 && commands.every((c) => c.exit === 0)
				? "PASS"
				: "FAIL",
		commands,
		executionCount: commands.length,
		expected: { verifyErrors: 0, auditFindings: 0, commands: 3 },
		actual,
		artifacts: files,
		failureReasons: failures,
	};
};

const MUTATION_CAMPAIGN_ADAPTER: PhaseAdapter = (ctx) => {
	const files: TwlTl01Artifact[] = [];
	const commands: TwlTl01Command[] = [];
	const failures: string[] = [];
	const bun = ctx.toolchain.bun.path ?? "bun";
	const run = runChild([bun, MUTANTS_REL], {
		cwd: ctx.repoRoot,
		timeoutMs: 1_500_000,
	});
	commands.push(recordCommand(run));
	files.push(
		writeArtifact(
			ctx,
			"MUTATION_CAMPAIGN",
			"mutants.log",
			`${run.stdout}${run.stderr}`,
		),
	);
	const log = stripAnsi(run.stdout);
	const summary =
		/^SUMMARY\|baseline=([a-z]+)\|mutants=(\d+)\|all_killed=(true|false)\s*$/m.exec(
			log,
		);
	const killedRows = (log.match(/^TL01-M\d+\|killed\|/gm) ?? []).length;
	const baseline = summary === null ? null : summary[1];
	const declaredMutants = summary === null ? null : Number(summary[2]);
	const allKilled = summary === null ? false : summary[3] === "true";
	if (run.exit !== 0) failures.push(`MUTANTS_EXIT:${String(run.exit)}`);
	if (summary === null) failures.push("MUTANTS_SUMMARY_ABSENT");
	if (baseline !== "clean")
		failures.push(`MUTANTS_BASELINE:${String(baseline)}`);
	if (declaredMutants !== 16)
		failures.push(`MUTANTS_DECLARED:${String(declaredMutants)}`);
	if (!allKilled) failures.push("MUTANTS_NOT_ALL_KILLED");
	if (killedRows !== 16) failures.push(`MUTANTS_KILLED_ROWS:${killedRows}`);
	const actual = { baseline, declaredMutants, allKilled, killedRows };
	files.push(
		writeJsonArtifact(ctx, "MUTATION_CAMPAIGN", "summary.json", actual),
	);
	return {
		phaseId: "MUTATION_CAMPAIGN",
		required: true,
		status: failures.length === 0 && run.exit === 0 ? "PASS" : "FAIL",
		commands,
		executionCount: commands.length,
		expected: { baseline: "clean", mutants: 16, allKilled: true, commands: 1 },
		actual,
		artifacts: files,
		failureReasons: failures,
	};
};

export interface TwlTl01VitestSummary {
	readonly testsPassed: number | null;
	readonly testsFailed: number | null;
	readonly filesPassed: number | null;
	readonly filesFailed: number | null;
}

export function parseTwlTl01VitestSummary(log: string): TwlTl01VitestSummary {
	const clean = stripAnsi(log);
	const testsPassed = /Tests\s+(?:(\d+) failed \| )?(\d+) passed/.exec(clean);
	const filesPassed = /Test Files\s+(?:(\d+) failed \| )?(\d+) passed/.exec(
		clean,
	);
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

function recordExistingArtifact(
	ctx: TwlTl01CampaignContext,
	phaseId: TwlTl01ComposedPhaseId,
	fileName: string,
): TwlTl01Artifact {
	const abs = join(phaseDir(ctx, phaseId), fileName);
	return { path: toPosixRelative(ctx.repoRoot, abs), sha256: sha256File(abs) };
}

const ORACLE_CORRESPONDENCE_ADAPTER: PhaseAdapter = (ctx) => {
	const files: TwlTl01Artifact[] = [];
	const commands: TwlTl01Command[] = [];
	const failures: string[] = [];
	const dafny = ctx.toolchain.dafny.path ?? "dafny";
	const node = ctx.toolchain.node.path ?? "node";
	const bun = ctx.toolchain.bun.path ?? "bun";
	const dir = phaseDir(ctx, "ORACLE_CORRESPONDENCE");
	const buildDir = join(dir, "build");
	mkdirSync(buildDir, { recursive: true });
	const compiledJs = join(buildDir, "oracle-harness.js");
	const compiledCjs = join(buildDir, "oracle-harness.cjs");
	const oracleRowsAbs = join(dir, "oracle-rows.txt");
	const producerRowsAbs = join(dir, "producer-rows.txt");
	const admissionRowsAbs = join(dir, "admission-rows.txt");
	const correspondenceAbs = join(dir, "correspondence.json");

	// 1 — compile the declared oracle harness from committed source.
	const buildRun = runChild(
		[dafny, "build", "--target:js", "--output", compiledJs, HARNESS_REL],
		{
			cwd: ctx.repoRoot,
			timeoutMs: 600_000,
			// The JS backend emits a module that requires `bignumber.js` at
			// compile time; the pinned nix shell does not carry it, so the
			// dependency root must be supplied explicitly (the oracle RUN below
			// already needs the same NODE_PATH).
			env: {
				NODE_PATH: join(ctx.repoRoot, "tools/formal-verification/node_modules"),
			},
		},
	);
	commands.push(recordCommand(buildRun));
	if (buildRun.exit !== 0)
		failures.push(`ORACLE_BUILD_EXIT:${String(buildRun.exit)}`);
	const compiledSha = existsSync(compiledJs) ? sha256File(compiledJs) : null;
	const committedOracleSha = sha256File(
		join(ctx.repoRoot, HARNESS_REL.replace(/\.dfy$/, ".js")),
	);
	if (compiledSha === null) failures.push("ORACLE_BUILD_ARTIFACT_ABSENT");
	else if (compiledSha !== committedOracleSha) {
		failures.push("ORACLE_BUILD_NOT_REPRODUCIBLE_FROM_COMMITTED_SOURCE");
	}

	let oracleRun: ChildRunResult | null = null;
	let oracleRerun: ChildRunResult | null = null;
	let producerRun: ChildRunResult | null = null;
	let comparatorRun: ChildRunResult | null = null;
	if (existsSync(compiledJs)) {
		copyFileSync(compiledJs, compiledCjs);
		const nodeEnv = {
			NODE_PATH: join(ctx.repoRoot, "tools/formal-verification/node_modules"),
		};
		// 2 — execute the COMPILED oracle.
		oracleRun = runChild([node, compiledCjs], {
			cwd: ctx.repoRoot,
			timeoutMs: 120_000,
			env: nodeEnv,
		});
		commands.push(recordCommand(oracleRun));
		if (oracleRun.exit !== 0)
			failures.push(`ORACLE_RUN_EXIT:${String(oracleRun.exit)}`);
		writeFileSync(oracleRowsAbs, oracleRun.stdout);
		files.push(
			recordExistingArtifact(ctx, "ORACLE_CORRESPONDENCE", "oracle-rows.txt"),
		);
	}
	// 3 — execute the REAL production collector through its incumbent vitest
	// harness. The collector writes its own row stream to TL01P_OUT.
	producerRun = runChild(
		[bun, "x", "vitest", "run", vscodeRel(PRODUCER_TEST_REL)],
		{
			cwd: join(ctx.repoRoot, "apps/vscode"),
			timeoutMs: 1_200_000,
			env: { TL01P_OUT: producerRowsAbs, TL01C2P_OUT: admissionRowsAbs },
		},
	);
	commands.push(recordCommand(producerRun));
	files.push(
		writeArtifact(
			ctx,
			"ORACLE_CORRESPONDENCE",
			"producer.log",
			`${producerRun.stdout}${producerRun.stderr}`,
		),
	);
	if (producerRun.exit !== 0)
		failures.push(`PRODUCER_EXIT:${String(producerRun.exit)}`);
	if (!existsSync(producerRowsAbs)) {
		failures.push("PRODUCER_ROWS_ABSENT");
	} else {
		files.push(
			recordExistingArtifact(ctx, "ORACLE_CORRESPONDENCE", "producer-rows.txt"),
		);
		if (existsSync(admissionRowsAbs)) {
			files.push(
				recordExistingArtifact(
					ctx,
					"ORACLE_CORRESPONDENCE",
					"admission-rows.txt",
				),
			);
		} else {
			failures.push("ADMISSION_PRODUCER_ROWS_ABSENT");
		}
		// 4 — compare the two INDEPENDENT streams.
		comparatorRun = runChild(
			[
				bun,
				CHECK_REL,
				"--oracle",
				oracleRowsAbs,
				"--producer",
				producerRowsAbs,
				"--admission-producer",
				admissionRowsAbs,
				"--receipt",
				correspondenceAbs,
			],
			{ cwd: ctx.repoRoot, timeoutMs: 300_000 },
		);
		commands.push(recordCommand(comparatorRun));
		files.push(
			writeArtifact(
				ctx,
				"ORACLE_CORRESPONDENCE",
				"comparator.log",
				`${comparatorRun.stdout}${comparatorRun.stderr}`,
			),
		);
		if (comparatorRun.exit !== 0)
			failures.push(`COMPARATOR_EXIT:${String(comparatorRun.exit)}`);
		if (!existsSync(correspondenceAbs))
			failures.push("CORRESPONDENCE_RECEIPT_ABSENT");
		else
			files.push(
				recordExistingArtifact(
					ctx,
					"ORACLE_CORRESPONDENCE",
					"correspondence.json",
				),
			);
	}

	// 5 — re-run the compiled oracle: the compiled stream must be deterministic.
	const nodeEnv = {
		NODE_PATH: join(ctx.repoRoot, "tools/formal-verification/node_modules"),
	};
	if (existsSync(compiledCjs)) {
		oracleRerun = runChild([node, compiledCjs], {
			cwd: ctx.repoRoot,
			timeoutMs: 120_000,
			env: nodeEnv,
		});
		commands.push(recordCommand(oracleRerun));
		if (oracleRerun.exit !== 0)
			failures.push(`ORACLE_RERUN_EXIT:${String(oracleRerun.exit)}`);
		if (oracleRun !== null && oracleRerun.stdout !== oracleRun.stdout) {
			failures.push("ORACLE_STREAM_NONDETERMINISTIC");
		}
	}

	let summaryValue: Record<string, unknown> | null = null;
	if (existsSync(correspondenceAbs)) {
		try {
			const parsed = JSON.parse(readFileSync(correspondenceAbs, "utf8")) as {
				summary?: Record<string, unknown>;
			};
			summaryValue = parsed.summary ?? null;
		} catch {
			failures.push("CORRESPONDENCE_RECEIPT_UNPARSEABLE");
		}
	}
	const summary = summaryValue ?? {};
	const actual = {
		oracleCompiledSha256: compiledSha,
		oracleCompiledMatchesCommitted:
			compiledSha !== null && compiledSha === committedOracleSha,
		comparedRows: summary.comparedRows ?? null,
		mismatchCount: summary.mismatchCount ?? null,
		controlsRejected: summary.controlsRejected ?? null,
		controlsRequired: summary.controlsRequired ?? null,
		oracleDenominator: summary.oracleDenominator ?? null,
		producerDenominator: summary.producerDenominator ?? null,
		reachableDenominator: summary.reachableDenominator ?? null,
		ok: summary.ok === true,
		deterministic:
			oracleRun !== null &&
			oracleRerun !== null &&
			oracleRun.stdout === oracleRerun.stdout,
	};
	if (summaryValue === null) failures.push("CORRESPONDENCE_SUMMARY_ABSENT");
	else if (summary.ok !== true) failures.push("CORRESPONDENCE_NOT_OK");
	if (summary.comparedRows !== 150)
		failures.push(`CORRESPONDENCE_COMPARED:${String(summary.comparedRows)}`);
	if (summary.mismatchCount !== 0)
		failures.push(`CORRESPONDENCE_MISMATCHES:${String(summary.mismatchCount)}`);
	if (summary.controlsRequired !== 17 || summary.controlsRejected !== 17) {
		failures.push(
			`CORRESPONDENCE_CONTROLS:${String(summary.controlsRejected)}/${String(summary.controlsRequired)}`,
		);
	}
	files.push(
		writeJsonArtifact(ctx, "ORACLE_CORRESPONDENCE", "summary.json", actual),
	);
	const ordered = [
		"oracle-rows.txt",
		"producer-rows.txt",
		// ACT-CLINEMM-TWL-TL01-C5-R4 — the ADMISSION-ROW stream artifact.
		// TWL_TL01_PHASE_ARTIFACT_FILES (and therefore the native validator)
		// requires `admission-rows.txt` in this phase's artifact set, and the
		// adapter already WRITES it (recordExistingArtifact below), but this
		// ordered roster omitted the name, so the emitted receipt carried only 6
		// of the 7 expected artifacts and native acceptance refused with
		// TWL_TL01_ARTIFACT_MISSING on the genuinely present file. The name is
		// now recorded exactly as written; no artifact content, no semantics and
		// no expected roster constant changed.
		"admission-rows.txt",
		"correspondence.json",
		"comparator.log",
		"producer.log",
		"summary.json",
	].map((name) => files.find((f) => basename(f.path) === name) ?? null);
	if (ordered.some((f) => f === null))
		failures.push("CORRESPONDENCE_ARTIFACT_ROSTER_INCOMPLETE");
	return {
		phaseId: "ORACLE_CORRESPONDENCE",
		required: true,
		status:
			failures.length === 0 && commands.every((c) => c.exit === 0)
				? "PASS"
				: "FAIL",
		commands,
		executionCount: commands.length,
		expected: {
			comparedRows: 150,
			mismatchCount: 0,
			controlsRejected: 17,
			oracleDenominator: 288,
			producerDenominator: 150,
			deterministic: true,
			commands: 5,
		},
		actual,
		artifacts: ordered.filter((f): f is TwlTl01Artifact => f !== null),
		failureReasons: failures,
	};
};

export function parseTwlTl01AuditLog(log: string): TwlTl01AuditSummary {
	const findingsMatch = /^AUDIT\|findings=(\d+)(?:\|ok=(?:true|false))?\s*$/m.exec(log);
	// REAL `dafny audit`: the hardened audit runner executes `dafny audit`
	// against BOTH subjects and emits one DAFNY_AUDIT line per subject. A log
	// without both lines is NOT an audit (a reverify plus a regex scan is not an
	// audit), so the summary reports dafnyAuditOk=false and the phase fails.
	const dafnyAudit = (label: string): boolean => {
		const m = new RegExp(
			`^DAFNY_AUDIT\\|${label}\\|findings=(\\d+)\\|subject_sha256=[0-9a-f]{64}\\|dafny=[^|]+\\|ok=(true|false)\\s*$`,
			"m",
		).exec(log);
		return m !== null && Number(m[1]) === 0 && m[2] === "true";
	};
	const dafnyAuditOk = dafnyAudit("model") && dafnyAudit("harness");
	const verify = (
		label: string,
	): { verified: number | null; errors: number | null; ok: boolean } => {
		const m = new RegExp(
			`^VERIFY\\|${label}\\|verified=(\\d+)\\|errors=(\\d+)\\|ok=(true|false)\\s*$`,
			"m",
		).exec(log);
		if (!m) return { verified: null, errors: null, ok: false };
		return {
			verified: Number(m[1]),
			errors: Number(m[2]),
			ok: m[3] === "true",
		};
	};
	const model = verify("model");
	const harness = verify("harness");
	return {
		findings: findingsMatch === null ? null : Number(findingsMatch[1]),
		dafnyAuditOk,
		modelVerified: model.verified,
		modelErrors: model.errors,
		harnessVerified: harness.verified,
		harnessErrors: harness.errors,
		modelOk: model.ok,
		harnessOk: harness.ok,
	};
}

const CONNECTED_TESTS_ADAPTER: PhaseAdapter = (ctx) => {
	const files: TwlTl01Artifact[] = [];
	const commands: TwlTl01Command[] = [];
	const failures: string[] = [];
	const bun = ctx.toolchain.bun.path ?? "bun";
	const cwd = join(ctx.repoRoot, "apps/vscode");

	const livenessRun = runChild(
		[bun, "x", "vitest", "run", vscodeRel(LIVENESS_TEST_REL)],
		{ cwd, timeoutMs: 1_200_000 },
	);
	commands.push(recordCommand(livenessRun));
	files.push(
		writeArtifact(
			ctx,
			"CONNECTED_TESTS",
			"liveness.log",
			`${livenessRun.stdout}${livenessRun.stderr}`,
		),
	);
	const liveness = parseTwlTl01VitestSummary(
		`${livenessRun.stdout}${livenessRun.stderr}`,
	);

	const recoveryRun = runChild(
		[bun, "x", "vitest", "run", vscodeRel(RECOVERY_TEST_REL)],
		{ cwd, timeoutMs: 1_200_000 },
	);
	commands.push(recordCommand(recoveryRun));
	files.push(
		writeArtifact(
			ctx,
			"CONNECTED_TESTS",
			"recovery.log",
			`${recoveryRun.stdout}${recoveryRun.stderr}`,
		),
	);
	const recovery = parseTwlTl01VitestSummary(
		`${recoveryRun.stdout}${recoveryRun.stderr}`,
	);

	// CORPUS — the frozen mandatory semantic corpus, run ONCE with the JSON
	// reporter so the E01-E18 subkey binding is proven against the REAL
	// executed test ids of THIS invocation (never against file paths).
	const connectedDir = phaseDir(ctx, "CONNECTED_TESTS");
	const corpusAbs = join(connectedDir, "corpus.json");
	const corpusRun = runChild(
		[
			bun,
			"x",
			"vitest",
			"run",
			...CORPUS_TEST_RELS.map(vscodeRel),
			"--reporter=json",
			`--outputFile=${corpusAbs}`,
		],
		{ cwd, timeoutMs: 1_800_000 },
	);
	commands.push(recordCommand(corpusRun));
	files.push(
		writeArtifact(
			ctx,
			"CONNECTED_TESTS",
			"corpus.log",
			`${corpusRun.stdout}${corpusRun.stderr}`,
		),
	);
	if (corpusRun.exit !== 0) failures.push(`CORPUS_EXIT:${String(corpusRun.exit)}`);
	if (existsSync(corpusAbs)) {
		files.push(recordExistingArtifact(ctx, "CONNECTED_TESTS", "corpus.json"));
	} else {
		failures.push("CORPUS_RECEIPT_ABSENT");
	}

	// E01-E18 — the BOUND roster check against the FRESH streams.
	const eRosterAbs = join(connectedDir, "e-roster.json");
	const oracleDir = phaseDir(ctx, "ORACLE_CORRESPONDENCE");
	const eRosterRun = runChild(
		[
			bun,
			E_ROSTER_CHECK_REL,
			"--oracle",
			join(oracleDir, "oracle-rows.txt"),
			"--producer",
			join(oracleDir, "producer-rows.txt"),
			"--admission-producer",
			join(oracleDir, "admission-rows.txt"),
			"--receipt",
			join(oracleDir, "correspondence.json"),
			"--subkeys",
			E_SUBKEYS_REL,
			"--runner-receipt",
			corpusAbs,
			"--out",
			eRosterAbs,
		],
		{ cwd: ctx.repoRoot, timeoutMs: 600_000 },
	);
	commands.push(recordCommand(eRosterRun));
	files.push(
		writeArtifact(
			ctx,
			"CONNECTED_TESTS",
			"e-roster.log",
			`${eRosterRun.stdout}${eRosterRun.stderr}`,
		),
	);
	if (eRosterRun.exit !== 0)
		failures.push(`E_ROSTER_EXIT:${String(eRosterRun.exit)}`);
	let eRoster: Record<string, unknown> = {};
	if (existsSync(eRosterAbs)) {
		files.push(recordExistingArtifact(ctx, "CONNECTED_TESTS", "e-roster.json"));
		try {
			eRoster = JSON.parse(readFileSync(eRosterAbs, "utf8")) as Record<
				string,
				unknown
			>;
		} catch {
			failures.push("E_ROSTER_UNPARSEABLE");
		}
		if (eRoster.ok !== true) failures.push("E_ROSTER_NOT_OK");
		if (eRoster.subkeysBound !== eRoster.subkeys)
			failures.push("E_ROSTER_SUBKEYS_UNBOUND");
	} else {
		failures.push("E_ROSTER_RECEIPT_ABSENT");
	}

	if (livenessRun.exit !== 0)
		failures.push(`LIVENESS_EXIT:${String(livenessRun.exit)}`);
	if (recoveryRun.exit !== 0)
		failures.push(`RECOVERY_EXIT:${String(recoveryRun.exit)}`);
	for (const [label, summary] of [
		["LIVENESS", liveness],
		["RECOVERY", recovery],
	] as const) {
		if (summary.testsPassed === null || summary.testsPassed <= 0)
			failures.push(`${label}_NO_PASSING_TESTS`);
		if ((summary.testsFailed ?? 0) !== 0)
			failures.push(`${label}_FAILED_TESTS:${String(summary.testsFailed)}`);
		if (summary.filesPassed !== 1)
			failures.push(`${label}_TEST_FILES:${String(summary.filesPassed)}`);
		if ((summary.filesFailed ?? 0) !== 0)
			failures.push(`${label}_FAILED_FILES:${String(summary.filesFailed)}`);
	}
	const actual = {
		liveness: { ...liveness, exit: livenessRun.exit },
		recovery: { ...recovery, exit: recoveryRun.exit },
		corpus: { exit: corpusRun.exit, receipt: existsSync(corpusAbs) },
		eRoster: {
			exit: eRosterRun.exit,
			ok: eRoster.ok === true,
			families: eRoster.families ?? null,
			subkeys: eRoster.subkeys ?? null,
			subkeysBound: eRoster.subkeysBound ?? null,
		},
	};
	files.push(writeJsonArtifact(ctx, "CONNECTED_TESTS", "summary.json", actual));
	return {
		phaseId: "CONNECTED_TESTS",
		required: true,
		status:
			failures.length === 0 && commands.every((c) => c.exit === 0)
				? "PASS"
				: "FAIL",
		commands,
		executionCount: commands.length,
		expected: { testFilesPerSuite: 1, failedTests: 0, commands: 4 },
		actual,
		artifacts: files,
		failureReasons: failures,
	};
};

const PHASE_ADAPTERS: Readonly<Record<TwlTl01ComposedPhaseId, PhaseAdapter>> = {
	MODEL_VERIFY_AUDIT: MODEL_VERIFY_AUDIT_ADAPTER,
	MUTATION_CAMPAIGN: MUTATION_CAMPAIGN_ADAPTER,
	ORACLE_CORRESPONDENCE: ORACLE_CORRESPONDENCE_ADAPTER,
	CONNECTED_TESTS: CONNECTED_TESTS_ADAPTER,
};

// ============================================================================
// CAMPAIGN RUN
// ============================================================================

export interface TwlTl01CampaignRunResult {
	readonly exitCode: number;
	readonly verdict: string;
	readonly receiptPath: string | null;
	readonly reasons: readonly string[];
}

function emit(result: TwlTl01CampaignRunResult): TwlTl01CampaignRunResult {
	console.log(
		JSON.stringify({
			campaign: "twl-tl01.composed.campaign.ts",
			verdict: result.verdict,
			receiptPath: result.receiptPath,
			reasonCount: result.reasons.length,
			reasons: result.reasons.slice(0, 24),
		}),
	);
	return result;
}

export function runCampaign(argv: readonly string[]): TwlTl01CampaignRunResult {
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

	// Preflight: exact subject, tracked roster, pinned effective toolchain.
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

	const ctx: TwlTl01CampaignContext = {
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

	const phases: TwlTl01PhaseResult[] = [];
	for (const phaseId of TWL_TL01_COMPOSED_PHASE_ROSTER) {
		try {
			phases.push(PHASE_ADAPTERS[phaseId](ctx));
		} catch (error) {
			phases.push(
				notExecutedResult(
					phaseId,
					`PHASE_THREW:${String(error).slice(0, 200)}`,
				),
			);
		}
	}

	const sourceAfter = measureSourceInputs(repoRoot);
	const drift = diffSourceMeasurements(
		sourceBefore.entries,
		sourceAfter.entries,
	);
	const gitAfter = checkGitSubject(repoRoot, ref, outDirRel);
	const aggregation = aggregateTwlTl01Qualification(phases);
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
	const flakeLockSha = existsSync(flakeLockPath)
		? sha256File(flakeLockPath)
		: null;
	const tool = (entry: EffectiveTool) => ({
		name: entry.name,
		version: entry.version,
		path: entry.path,
		realPath: entry.realPath,
	});
	const receipt = {
		schema: TWL_TL01_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: TWL_TL01_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: TWL_TL01_COMPOSED_ACT_ID,
		campaignDefinitionAct: TWL_TL01_COMPOSED_ACT_ID,
		executionOwnerAct: TWL_TL01_EXECUTION_OWNER_ACT_ID,
		subject: {
			id: TWL_TL01_COMPOSED_SUBJECT_ID,
			scope: TWL_TL01_COMPOSED_SCOPE,
		},
		acceptedCurrentClaimed: false,
		evidenceLabel: "SYNTHETIC_REAL",
		productionRuntimeDelta: "NONE",
		invocation: {
			id: invocationId,
			runner:
				"tools/formal-verification/verification/twl-tl01.composed.campaign.ts",
			argv: [...argv],
			cwd: ".",
			startedAt: invocationStartedAt,
			finishedAt: new Date(finishedAtMs).toISOString(),
			durationMs: finishedAtMs - invocationStartedAtMs,
			executionCount,
		},
		qualifyingSubject: {
			requestedRef: ref,
			head: gitBefore.head,
			tree: gitBefore.tree,
			branch: gitBefore.branch,
			headAfter: gitAfter.head,
			treeAfter: gitAfter.tree,
			worktreeCleanBefore: gitBefore.worktreeClean === true,
			worktreeCleanAfter: gitAfter.worktreeClean === true,
			unexpectedEntries: [
				...gitBefore.unexpectedEntries,
				...gitAfter.unexpectedEntries,
			],
		},
		toolchain: {
			dafny: tool(ctx.toolchain.dafny),
			z3: tool(ctx.toolchain.z3),
			node: tool(ctx.toolchain.node),
			bun: tool(ctx.toolchain.bun),
			bunRuntimeVersion: ctx.toolchain.bunRuntimeVersion,
			flakeLockSha256: flakeLockSha,
		},
		sourceInputs: {
			before: [...sourceBefore.entries],
			after: [...sourceAfter.entries],
			drift: [...drift],
			failures: [...sourceBefore.failures, ...sourceAfter.failures],
			closureFingerprintBefore: sourceBefore.closureFingerprint,
			closureFingerprintAfter: sourceAfter.closureFingerprint,
		},
		phases,
		finalComposedQualification: {
			phaseId: TWL_TL01_FINAL_PHASE_ID,
			status: aggregation.status,
			suppliedByUser: false,
			derivedFrom: [...TWL_TL01_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...TWL_TL01_COMPOSED_PHASE_ROSTER],
			includedPhases: [...aggregation.includedPhases],
			reasons: [...aggregation.reasons],
		},
		preflightFailures: [...preflightFailures],
		verdict: derivedPass ? "COMPOSED_PASS" : "COMPOSED_INCOMPLETE",
		reasons: [...allReasons],
	};
	const receiptPathAbs = join(outDirAbs, TWL_TL01_COMPOSED_RECEIPT_FILENAME);
	writeFileSync(receiptPathAbs, `${JSON.stringify(receipt, null, 2)}\n`);
	return emit({
		exitCode: derivedPass ? 0 : 1,
		verdict: receipt.verdict,
		receiptPath: toPosixRelative(repoRoot, receiptPathAbs),
		reasons: allReasons,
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
