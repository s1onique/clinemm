/**
 * ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01
 *
 * SDT-02 revision-safe formatter — EXECUTABLE composed qualification campaign.
 *
 * One process executes the fixed, repo-owned four-phase roster on an EXACT
 * COMMITTED subject and writes a machine-readable receipt into an ACT-owned
 * invocation directory. It never mutates the subject, never trusts a stale
 * output, never accepts a caller-supplied verdict, and never emits a composed
 * PASS unless every required phase actually executed and passed.
 *
 * Invocation (inside the pinned `nix develop path:./tools/formal-verification`
 * shell, with an invocation-scoped writable XDG_CACHE_HOME):
 *
 *   env -u FORCE_COLOR -u NO_COLOR bun \
 *     tools/formal-verification/verification/sdt02.composed.campaign.ts \
 *     --ref <QUALIFYING_HEAD> --out-dir <fresh ACT-owned invocation directory>
 *
 * This is SOURCE QUALIFICATION ONLY. Nothing here registers a route, writes an
 * accepted index or computes CURRENT.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
	accessSync,
	constants,
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	realpathSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
	SDT02_CLOSURE_ENTRIES,
	SDT02_COMPOSED_SOURCE_INPUTS,
	SDT02_HISTORICAL_SOURCE_INPUTS_772,
	SDT02_WITNESS_FILE_TITLES,
	SDT02_WITNESS_TITLE_TOTAL,
	resolveSdt02HistoricalRequiredInputPaths,
	resolveSdt02HistoricalRequiredInputSpecs,
	type Sdt02HistoricalClosureRosterId,
	type Sdt02SourceInputSpec,
} from "./sdt02.composed.roster.ts";

// The family-owned roster/title bindings stay source-owned in the generated
// roster module; re-export them here so a consumer (the typed validator) has a
// single family entry point.
export {
	SDT02_CLOSURE_ENTRIES,
	SDT02_COMPOSED_SOURCE_INPUTS,
	SDT02_WITNESS_FILE_TITLES,
	SDT02_WITNESS_TITLE_TOTAL,
	type Sdt02SourceInputSpec,
} from "./sdt02.composed.roster.ts";

// ============================================================================
// STABLE FAMILY IDENTITY / SCHEMA
// ============================================================================

export const SDT02_COMPOSED_RECEIPT_SCHEMA = "SDT02_COMPOSED_PROOF_RECEIPT" as const;
export const SDT02_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0" as const;
export const SDT02_COMPOSED_SUBJECT_ID = "sdt02.revision-safe-formatter" as const;
export const SDT02_COMPOSED_SCOPE =
	"SDT-02 revision-safe formatter — composed formal-proof qualification campaign" as const;
/** The ACT that AUTHORED this runner (definition identity). */
export const SDT02_COMPOSED_ACT_ID =
	"ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01" as const;
/**
 * The effective WRITE identity of THIS invocation. Kept DISTINCT from the
 * definition so a future authorized successor can own a separate evidence root
 * without mutating this receipt's authoring identity.
 */
export const SDT02_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01" as const;
export const SDT02_COMPOSED_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01" as const;
export const SDT02_COMPOSED_RECEIPT_FILENAME = "campaign-receipt.json" as const;

/**
 * ACT-CLINEMM-CQ-06-C3-C3-C2 — FRESH TRANSPORT EXECUTION IDENTITY.
 *
 * The DEFINITION act (`SDT02_COMPOSED_ACT_ID`) and the historical execution
 * identity above stay conserved verbatim so the original standalone
 * campaign receipt keeps verifying under its historical qualifying source
 * semantics. A fresh selective invocation is executed and owned by THIS act:
 * it records THIS act as its execution owner and confines its output to THIS
 * act's own evidence root. The new owner/root is never retroactively substituted
 * into the historical receipt.
 */
export const SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01" as const;
export const SDT02_TRANSPORT_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01" as const;
/** Env channel the incumbent selective transport uses to hand the fresh identity. */
export const SDT02_TRANSPORT_EXECUTION_OWNER_ENV = "CLINEMM_SDT02_EXECUTION_OWNER_ACT" as const;
export const SDT02_TRANSPORT_EVIDENCE_ROOT_ENV = "CLINEMM_SDT02_EVIDENCE_ROOT" as const;

/**
 * ACT-CLINEMM-CQ-06-C4-C3-C1 — HISTORICAL READ CONTEXTS (read-only).
 *
 * A previously authorized acceptance was EXECUTED and ACCEPTED under one exact
 * (acceptanceId, executionOwnerAct, evidenceRoot, qualifying commit/tree) tuple.
 * That tuple authorizes READING (validating) that exact incumbent receipt as a
 * historical baseline — a stale baseline stays a valid STALE instead of
 * degrading into an owner/root refusal. A tuple NEVER authorizes a fresh write:
 * new candidates and the new accepted receipt use ONLY the fresh execution
 * identity above.
 *
 * The SDT-02 source-input closure is unchanged at 772 whole-file members on the
 * observed integrated subject, so no historical roster tag is required: the
 * incumbent acceptance was executed over exactly the CURRENT canonical roster.
 * If a future source advance introduces a genuine closure omission, the missing
 * source-owned members are added and a historical roster identity introduced
 * together, as the SDT-05 family did.
 */
export interface Sdt02AuthorizedHistoricalReadContext {
	readonly acceptanceId: string;
	readonly executionOwnerAct: string;
	readonly evidenceRoot: string;
	readonly qualifiedSubjectCommit: string;
	readonly qualifiedSubjectTree: string;
	/**
	 * ACT-CLINEMM-CQ-06-C4-C3-C3 — SOURCE-OWNED historical closure roster
	 * identity this acceptance was EXECUTED and ACCEPTED over. It is a typed
	 * tag declared here (never receipt-supplied, never caller argv/env) that the
	 * historical read path resolves to the conserved canonical path set at call
	 * time. Because it is a plain tag, the historical tuple declarations stay
	 * free of any initialization-order dependency on the roster literals.
	 */
	readonly historicalClosureRosterId: Sdt02HistoricalClosureRosterId;
}

export const SDT02_AUTHORIZED_HISTORICAL_READ_CONTEXTS: readonly Sdt02AuthorizedHistoricalReadContext[] = [
	{
		// ACT-CLINEMM-CQ-06-C4-C3-C1 — the incumbent C3-C3-C2 enrollment acceptance
		// is now a historical READ context under its OWN exact tuple. Rebinding the
		// fresh write identity to this act must not invalidate the genuine STALE
		// baseline: its receipt is still read under the owner/root that actually
		// executed it, and its source drift stays a valid STALE. It never
		// authorizes a fresh write. Its original qualification was executed over
		// the conserved 772-path historical roster.
		acceptanceId: "ACC-CQ03-SDT02-REVISION-SAFE-FORMATTER-07411289433e",
		executionOwnerAct:
			"ACT-CLINEMM-CQ-06-C3-C3-C2-SDT02-CQ-ENROLLMENT-AND-MANDATORY-ACTIVATION-01",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-CQ-06-C3-C3-C2-SDT02-CQ-ENROLLMENT-AND-MANDATORY-ACTIVATION-01",
		qualifiedSubjectCommit: "b8db5d3668ded65e1179a8f5d66d306dc5946cd5",
		qualifiedSubjectTree: "f085cf23e0efe5a1fdb1d0ddc8d9df7bc5318427",
		historicalClosureRosterId: "SDT02_HISTORICAL_SOURCE_INPUTS_772",
	},
	{
		// ACT-CLINEMM-CQ-06-C4-C3-C3 — the incumbent C4-C3-C1 accepted baseline is
		// now a historical READ context under its OWN exact tuple. Rebinding the
		// fresh write identity to THIS act must not invalidate that genuine STALE
		// baseline: its receipt is still read under the owner/root that actually
		// executed it, over the conserved 772-path historical roster (the current
		// derived roster is 773 after one genuine closure addition). It never
		// authorizes a fresh write.
		acceptanceId: "ACC-CQ03-SDT02-REVISION-SAFE-FORMATTER-1214bf96a83e",
		executionOwnerAct:
			"ACT-CLINEMM-CQ-06-C4-C3-C1-PROVENANCE-RECOVERY-SDT02-RENEWAL-VTK10-AND-ELEVEN-SUBJECT-ACTIVATION-01",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C1-PROVENANCE-RECOVERY-SDT02-RENEWAL-VTK10-AND-ELEVEN-SUBJECT-ACTIVATION-01",
		qualifiedSubjectCommit: "b9e0351f24b5369034c5e74751f4908a6d1b99d1",
		qualifiedSubjectTree: "6546070341622387cb7ffc8a931514178c59d240",
		historicalClosureRosterId: "SDT02_HISTORICAL_SOURCE_INPUTS_772",
	},
	{
		// ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C6 — the incumbent
		// C4-C3-C3 accepted baseline is registered as a historical READ context
		// under its OWN exact tuple. It was genuinely executed and accepted over
		// the audited 773-path closure (the immutable 772 population plus its one
		// genuine value-import closure member), so reading it against the grown
		// 774 current roster wrongly degraded a real baseline into an
		// incomplete-roster refusal (RECEIPT_ROSTER_MISMATCH /
		// RECEIPT_SOURCE_INPUT_POPULATION / RECEIPT_SOURCE_INPUT_MISSING
		// terminal-task-timing.ts). This tuple only permits a READ; it never
		// authorizes a fresh write and can never yield CURRENT on its own.
		acceptanceId: "ACC-CQ03-SDT02-REVISION-SAFE-FORMATTER-ad168a93d6b5",
		executionOwnerAct:
			"ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01",
		qualifiedSubjectCommit: "c029e01479306b709441093f7b3f1cf073788b00",
		qualifiedSubjectTree: "86af053833cc2bded17aeb2520437e034ab49f4e",
		historicalClosureRosterId: "SDT02_HISTORICAL_SOURCE_INPUTS_773",
	},
];

/**
 * SEALED SDT-02 execution roots: immutable historical custody. A fresh SDT-02
 * campaign write is refused inside them (the original standalone definition
 * root AND the predecessor C3-C3-C2 enrollment acceptance root), on top of the
 * frozen predecessor custody roots below.
 */
export const SDT02_SEALED_EXECUTION_ROOTS = [
	".factory/evidence/ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01",
	".factory/evidence/ACT-CLINEMM-CQ-06-C3-C3-C2-SDT02-CQ-ENROLLMENT-AND-MANDATORY-ACTIVATION-01",
	".factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C1-PROVENANCE-RECOVERY-SDT02-RENEWAL-VTK10-AND-ELEVEN-SUBJECT-ACTIVATION-01",
] as const;

/**
 * ACT-CLINEMM-CQ-06-C4-C3-C3 — Source-owned HISTORICAL required-input path
 * resolution for an authorized historical read context.
 *
 * Resolved at call time from the conserved canonical historical roster — never
 * from a receipt field, caller argv/env or a merely-matching evidence root. An
 * unknown roster identity returns null so the caller refuses closed.
 */
export function resolveSdt02HistoricalRosterPaths(
	context: Sdt02AuthorizedHistoricalReadContext,
): readonly string[] | null {
	return resolveSdt02HistoricalRequiredInputPaths(context.historicalClosureRosterId);
}

/**
 * ACT-CLINEMM-CQ-06-C4-C3-C3 — Source-owned HISTORICAL required-input
 * path+role resolution for an authorized historical read context. Unknown
 * identity returns null so the caller refuses closed.
 */
export function resolveSdt02HistoricalRosterSpecs(
	context: Sdt02AuthorizedHistoricalReadContext,
): readonly Sdt02SourceInputSpec[] | null {
	return resolveSdt02HistoricalRequiredInputSpecs(context.historicalClosureRosterId);
}

export type Sdt02CampaignIdentityResolution =
	| { readonly ok: true; readonly executionOwnerAct: string; readonly evidenceRoot: string }
	| { readonly ok: false; readonly reasons: readonly string[] };

/**
 * Resolve the effective execution identity of ONE campaign invocation.
 *
 * Fresh execution is authorized ONLY by the COMPLETE, EXACT authorized pair
 * (this act's execution owner + this act's confined evidence root) supplied on
 * the incumbent env channel. A missing, foreign, mixed, sealed-root or
 * historical (source-definition) pair cannot authorize a new write; the
 * historical read keeps using its immutable committed bytes.
 */
export function resolveSdt02CampaignIdentity(
	env: Readonly<Record<string, string | undefined>> = process.env,
): Sdt02CampaignIdentityResolution {
	const owner = env[SDT02_TRANSPORT_EXECUTION_OWNER_ENV];
	const root = env[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV];
	const reasons: string[] = [];
	if (typeof owner !== "string" || owner.length === 0) reasons.push("SDT02_WRITE_IDENTITY_OWNER_ABSENT");
	if (typeof root !== "string" || root.length === 0) reasons.push("SDT02_WRITE_IDENTITY_ROOT_ABSENT");
	if (reasons.length > 0) return { ok: false, reasons };
	if (owner !== SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID) {
		reasons.push(`SDT02_WRITE_IDENTITY_OWNER_NOT_AUTHORIZED:${owner}`);
	}
	if (root !== SDT02_TRANSPORT_EVIDENCE_ROOT) {
		reasons.push(`SDT02_WRITE_IDENTITY_ROOT_NOT_AUTHORIZED:${root}`);
	}
	if ((SDT02_SEALED_EXECUTION_ROOTS as readonly string[]).includes(root)) {
		reasons.push(`SDT02_WRITE_IDENTITY_ROOT_SEALED:${root}`);
	}
	if (reasons.length > 0) return { ok: false, reasons };
	return { ok: true, executionOwnerAct: owner, evidenceRoot: root };
}
/** Prospective binding kind. DEFINED ONLY in this ACT — never enrolled here. */
export const SDT02_COMPOSED_BINDING_KIND = "sdt02-composed-proof-receipt" as const;

/** The FOUR required stages. Order is fixed; the final verdict is DERIVED. */
export const SDT02_COMPOSED_PHASE_ROSTER = [
	"MODEL_VERIFY_AUDIT",
	"ORACLE_GENERATION",
	"CORRESPONDENCE_WITNESS",
	"ADVERSE",
] as const;
export type Sdt02ComposedPhaseId = (typeof SDT02_COMPOSED_PHASE_ROSTER)[number];
export const SDT02_FINAL_PHASE_ID = "FINAL_COMPOSED_QUALIFICATION" as const;
export type Sdt02PhaseRunStatus = "PASS" | "FAIL" | "NOT_EXECUTED";

/** Fixed per-phase expected exit of the phase's child processes. */
export const SDT02_PHASE_EXPECTED_EXIT: Readonly<Record<Sdt02ComposedPhaseId, number>> = {
	MODEL_VERIFY_AUDIT: 0,
	ORACLE_GENERATION: 0,
	CORRESPONDENCE_WITNESS: 0,
	ADVERSE: 1,
};

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");

export interface Sdt02Command {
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

export interface Sdt02Artifact {
	readonly path: string;
	readonly sha256: string;
}

export interface Sdt02PhaseResult {
	readonly phaseId: string;
	readonly required: boolean;
	readonly status: Sdt02PhaseRunStatus;
	/** Every child command actually executed for this phase. */
	readonly commands: readonly Sdt02Command[];
	readonly executionCount: number;
	readonly expected: Record<string, unknown>;
	readonly actual: Record<string, unknown>;
	readonly artifacts: readonly Sdt02Artifact[];
	readonly failureReasons: readonly string[];
}

export interface Sdt02Aggregation {
	readonly finalPhaseId: typeof SDT02_FINAL_PHASE_ID;
	readonly status: "PASS" | "FAIL";
	readonly reasons: readonly string[];
	readonly includedPhases: readonly string[];
	readonly requiredPhases: readonly Sdt02ComposedPhaseId[];
}

/**
 * STRICT, fail-closed derivation of the composed verdict. A phase qualifies
 * only when it is a required roster member present EXACTLY once, its own typed
 * status is PASS, it executed at least once, every recorded child command
 * exited with the phase's fixed expected status, and it reported no failure
 * reason. Anything missing, duplicated, unknown, skipped or malformed refuses.
 */
export function aggregateComposedQualification(phases: readonly Sdt02PhaseResult[]): Sdt02Aggregation {
	const reasons: string[] = [];
	const byId = new Map<string, Sdt02PhaseResult[]>();
	for (const phase of phases) {
		if (typeof phase?.phaseId !== "string" || phase.phaseId.length === 0) {
			reasons.push("MALFORMED_PHASE_RESULT:missing-phase-id");
			continue;
		}
		const list = byId.get(phase.phaseId) ?? [];
		list.push(phase);
		byId.set(phase.phaseId, list);
	}
	const known = new Set<string>(SDT02_COMPOSED_PHASE_ROSTER);
	for (const id of byId.keys()) {
		if (id === SDT02_FINAL_PHASE_ID) {
			reasons.push(`USER_SUPPLIED_FINAL_VERDICT_REFUSED:${id}`);
			continue;
		}
		if (!known.has(id)) reasons.push(`UNKNOWN_PHASE:${id}`);
	}
	for (const id of SDT02_COMPOSED_PHASE_ROSTER) {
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
		const expectedExit = SDT02_PHASE_EXPECTED_EXIT[id as Sdt02ComposedPhaseId];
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
		finalPhaseId: SDT02_FINAL_PHASE_ID,
		status: reasons.length === 0 ? "PASS" : "FAIL",
		reasons,
		includedPhases: [...byId.keys()],
		requiredPhases: SDT02_COMPOSED_PHASE_ROSTER,
	};
}

// ============================================================================
// RUNTIME UTILITIES
// ============================================================================

const sha256 = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex");
const sha256File = (path: string): string => sha256(readFileSync(path));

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

function canonicalPath(path: string | null): string | null {
	if (path === null) return null;
	try {
		return realpathSync(path);
	} catch {
		return null;
	}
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
	readonly startedAt: string;
	readonly finishedAt: string;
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

export function toPosixRelative(from: string, to: string): string {
	return relative(from, to).split(sep).join("/");
}

function isInside(parent: string, child: string): boolean {
	const rel = toPosixRelative(parent, child);
	return rel === "" || (!rel.startsWith("../") && rel !== ".." && !isAbsolute(rel));
}

export interface CommandRecord {
	readonly command: Sdt02Command;
	readonly argv: readonly string[];
	readonly cwd: string;
	readonly exit: number | null;
	readonly timedOut: boolean;
	readonly spawnFailed: boolean;
	readonly startedAt: string;
	readonly finishedAt: string;
	readonly durationMs: number;
	readonly stdoutSha256: string;
	readonly stderrSha256: string;
	readonly outputSha256: string;
	readonly stdout: string;
	readonly stderr: string;
	readonly output: string;
}

function recordCommand(run: ChildRunResult): CommandRecord {
	const command: Sdt02Command = {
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
	return {
		command,
		argv: run.argv,
		cwd: run.cwd,
		exit: run.exit,
		timedOut: run.timedOut,
		spawnFailed: run.spawnFailed,
		startedAt: run.startedAt,
		finishedAt: run.finishedAt,
		durationMs: run.durationMs,
		stdoutSha256: command.stdoutSha256,
		stderrSha256: command.stderrSha256,
		outputSha256: sha256(run.output),
		stdout: run.stdout,
		stderr: run.stderr,
		output: run.output,
	};
}

// ============================================================================
// PROTECTED FROZEN CUSTODY (predecessor evidence roots — never written here)
// ============================================================================

/** The seven sealed SDT-02 predecessor evidence roots. */
export const SDT02_FROZEN_CUSTODY_ROOTS = [
	".factory/evidence/ACT-CLINEMM-SDT-02-C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01",
	".factory/evidence/ACT-CLINEMM-SDT-02-C1-C1-CONCRETE-NATIVE-ADAPTER-AND-TEMPORAL-CORRESPONDENCE-CLOSURE-01",
	".factory/evidence/ACT-CLINEMM-SDT-02-C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01",
	".factory/evidence/ACT-CLINEMM-SDT-02-C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01",
	".factory/evidence/ACT-CLINEMM-SDT-02-C2-C1-REGISTERED-AUTHORITY-AND-FORMATTER-LIFECYCLE-CLOSURE-01",
	".factory/evidence/ACT-CLINEMM-SDT-02-C2-C1-C1-REGISTERED-COMPOSITION-AND-MANDATORY-FORMAL-CLOSURE-01",
	".factory/evidence/ACT-CLINEMM-SDT-02-FINAL-BOUNDED-QUALIFICATION-CLOSURE-01",
] as const;

/**
 * CODEX SEPARATION: the seven sealed roots carry consolidated historical
 * manifests. An EVIDENCE-OWNED entry (recorded path resolved under the root,
 * e.g. `w2/oracle-rows.txt`) is sealed custody: its digest MUST match or the
 * run refuses. A REPO-RELATIVE entry (recorded path resolved against the repo
 * root, e.g. `apps/vscode/src/sdk/...`) records historical production bytes
 * that later ACTs legitimately superseded: a mismatch is typed historical
 * supersession, NEVER a custody failure and NEVER a silent pass.
 */
export const SDT02_HISTORICAL_PRODUCTION_MANIFEST_ENTRIES: readonly string[] = [
	"apps/vscode/src/sdk/revision-conditional-editor-mutation.ts",
	"apps/vscode/src/sdk/revision-conditional-editor-mutation.test.ts",
];

export interface FrozenCustodyReport {
	readonly root: string;
	readonly entries: number;
	readonly evidenceEntries: number;
	readonly manifestSha256: string | null;
	readonly failures: readonly string[];
	readonly historicalProductionSuperseded: readonly string[];
}

export function verifyFrozenCustodyRoot(repoRoot: string, root: string): FrozenCustodyReport {
	const manifestPath = join(repoRoot, root, "SHA256SUMS");
	const failures: string[] = [];
	const superseded: string[] = [];
	let text = "";
	try {
		text = readFileSync(manifestPath, "utf8");
	} catch {
		return {
			root,
			entries: 0,
			evidenceEntries: 0,
			manifestSha256: null,
			failures: [`FROZEN_MANIFEST_UNREADABLE:${root}/SHA256SUMS`],
			historicalProductionSuperseded: [],
		};
	}
	const manifestSha256 = sha256(text);
	let entries = 0;
	let evidenceEntries = 0;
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
		const evidenceOwned = existsSync(underRoot);
		const actualPath = evidenceOwned ? underRoot : existsSync(underRepo) ? underRepo : null;
		if (evidenceOwned) evidenceEntries++;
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
		if (actual === expected) continue;
		if (!evidenceOwned && SDT02_HISTORICAL_PRODUCTION_MANIFEST_ENTRIES.includes(recorded)) {
			superseded.push(recorded);
			continue;
		}
		failures.push(`FROZEN_ENTRY_DIGEST_MISMATCH:${root}:${recorded}`);
	}
	return { root, entries, evidenceEntries, manifestSha256, failures, historicalProductionSuperseded: superseded };
}

// ============================================================================
// REQUIRED SOURCE-INPUT ROSTER + CLOSURE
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

/**
 * Completeness discriminator: every roster path must resolve to an existing
 * regular file and be unique. No wildcard/folder-only binding exists: each
 * entry is one individual tracked file.
 */
export function sdt02DescriptorSourceFailures(
	repoRoot: string,
	roster: readonly Sdt02SourceInputSpec[] = SDT02_COMPOSED_SOURCE_INPUTS,
): string[] {
	const failures: string[] = [];
	const seen = new Set<string>();
	for (const input of roster) {
		if (seen.has(input.path)) failures.push(`SDT02_SOURCE_INPUT_DUPLICATE:${input.path}`);
		seen.add(input.path);
		const abs = join(repoRoot, input.path);
		if (!existsSync(abs)) {
			failures.push(`SDT02_SOURCE_INPUT_MISSING:${input.path}`);
			continue;
		}
		if (!statSync(abs).isFile()) failures.push(`SDT02_SOURCE_INPUT_NOT_FILE:${input.path}`);
	}
	return failures;
}

export function measureSourceInputs(
	repoRoot: string,
	roster: readonly Sdt02SourceInputSpec[] = SDT02_COMPOSED_SOURCE_INPUTS,
): SourceMeasurement {
	const entries: MeasuredSourceInput[] = [];
	const failures: string[] = [];
	for (const spec of roster) {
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

/** Vitest workspace alias map (@cline/shared|agents|llms|core) → source base. */
const SDT02_ALIAS_BASE: Readonly<Record<string, string>> = {
	"@cline/shared": "sdk/packages/shared/src",
	"@cline/agents": "sdk/packages/agents/src",
	"@cline/llms": "sdk/packages/llms/src",
	"@cline/core": "sdk/packages/core/src",
};

function resolveClosureModule(repoRoot: string, fromRel: string, spec: string): string | null {
	const tryCandidates = (absNoExt: string): string | null => {
		for (const candidate of [
			absNoExt,
			`${absNoExt}.ts`,
			`${absNoExt}.tsx`,
			join(absNoExt, "index.ts"),
			join(absNoExt, "index.tsx"),
		]) {
			if (existsSync(candidate) && statSync(candidate).isFile() && /\.tsx?$/.test(candidate)) return candidate;
		}
		return null;
	};
	if (spec.startsWith(".")) return tryCandidates(resolve(repoRoot, dirname(fromRel), spec));
	for (const [pkg, base] of Object.entries(SDT02_ALIAS_BASE)) {
		if (spec === pkg) return tryCandidates(join(repoRoot, base, "index"));
		if (spec.startsWith(`${pkg}/`)) return tryCandidates(join(repoRoot, base, spec.slice(pkg.length + 1)));
	}
	return null;
}

function closureValueSpecifiers(text: string): string[] {
	const specs: string[] = [];
	const fromRe = /\b(import|export)\s+(type\s+)?[^;]*?from\s*["']([^"']+)["']/gs;
	let match: RegExpExecArray | null;
	fromRe.lastIndex = 0;
	while ((match = fromRe.exec(text))) {
		if (match[2] === undefined) specs.push(match[3]!);
	}
	for (const re of [
		/require\(\s*["']([^"']+)["']\s*\)/g,
		/import\(\s*["']([^"']+)["']\s*\)/g,
		/(?:^|\n)\s*import\s+["']([^"']+)["']/g,
	]) {
		re.lastIndex = 0;
		while ((match = re.exec(text))) specs.push(match[1]!);
	}
	return specs;
}

/** Deterministic local .ts value-import closure of the SDT-02 entry points. */
export function computeSdt02ValueImportClosure(repoRoot: string): readonly string[] {
	const seen = new Set<string>();
	const queue: string[] = [...SDT02_CLOSURE_ENTRIES];
	while (queue.length > 0) {
		const rel = queue.shift()!;
		if (seen.has(rel)) continue;
		if (!existsSync(join(repoRoot, rel))) continue;
		seen.add(rel);
		let text = "";
		try {
			text = readFileSync(join(repoRoot, rel), "utf8");
		} catch {
			continue;
		}
		for (const spec of closureValueSpecifiers(text)) {
			const target = resolveClosureModule(repoRoot, rel, spec);
			if (target === null) continue;
			queue.push(toPosixRelative(repoRoot, target));
		}
	}
	return [...seen].sort();
}

/** Refuse qualification when the canonical roster omits a closure member. */
export function sdt02ClosureCompletenessFailures(
	repoRoot: string,
	roster: readonly Sdt02SourceInputSpec[] = SDT02_COMPOSED_SOURCE_INPUTS,
): string[] {
	const failures: string[] = [];
	const rosterPaths = new Set(roster.map((spec) => spec.path));
	for (const rel of computeSdt02ValueImportClosure(repoRoot)) {
		if (!rosterPaths.has(rel)) failures.push(`SDT02_CLOSURE_ROSTER_INCOMPLETE:${rel}`);
	}
	return failures;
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

/**
 * Confine the output directory to the execution-owned evidence root. Refuses a
 * path outside the root, the root itself, traversal, symlink/realpath escape,
 * a protected frozen predecessor root, and any non-fresh (existing) content.
 */
export function resolveConfinedOutputDir(
	repoRoot: string,
	outDirRaw: string,
	evidenceRoot: string = SDT02_COMPOSED_EVIDENCE_ROOT,
): { readonly ok: true; readonly abs: string; readonly rel: string } | { readonly ok: false; readonly reasons: readonly string[] } {
	const reasons: string[] = [];
	const normalizedRaw = outDirRaw.split(sep).join("/");
	if (normalizedRaw.split("/").includes("..")) reasons.push("OUT_DIR_CONTAINS_TRAVERSAL");
	const abs = isAbsolute(outDirRaw) ? resolve(outDirRaw) : resolve(repoRoot, outDirRaw);
	const rootAbs = join(repoRoot, evidenceRoot);
	if (!isInside(rootAbs, abs) || abs === rootAbs) reasons.push("OUT_DIR_OUTSIDE_ACT_OWNED_ROOT");
	if (!isInside(repoRoot, abs) || abs === repoRoot) reasons.push("OUT_DIR_OUTSIDE_REPOSITORY");
	for (const root of SDT02_FROZEN_CUSTODY_ROOTS) {
		if (isInside(join(repoRoot, root), abs)) reasons.push(`OUT_DIR_INSIDE_PROTECTED_ROOT:${root}`);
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
	if (existsSync(join(abs, SDT02_COMPOSED_RECEIPT_FILENAME))) reasons.push("STALE_RECEIPT_PRESENT_IN_OUT_DIR");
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

// ============================================================================
// EFFECTIVE TOOLCHAIN PROBE
// ============================================================================

export interface CampaignToolchain {
	readonly dafny: EffectiveTool;
	readonly z3: EffectiveTool;
	readonly node: EffectiveTool;
	readonly bun: EffectiveTool;
	readonly python3: EffectiveTool;
	readonly bunRuntimeVersion: string | null;
}

function probeToolchain(): { toolchain: CampaignToolchain; failures: string[] } {
	const failures: string[] = [];
	const dafny = probeTool("dafny", "--version");
	const z3 = probeTool("z3", "--version");
	const node = probeTool("node", "--version");
	const bun = probeTool("bun", "--version");
	const python3 = probeTool("python3", "--version");
	const bunRuntimeVersion = (process.versions as Record<string, string | undefined>).bun ?? null;
	const toolchain: CampaignToolchain = { dafny, z3, node, bun, python3, bunRuntimeVersion };
	const pinned: Array<[string, EffectiveTool, (version: string | null) => boolean, string]> = [
		["dafny", dafny, (v) => v === "4.11.0", "4.11.0"],
		["z3", z3, (v) => typeof v === "string" && v.includes("4.16.0"), "4.16.0"],
		["node", node, (v) => v === "v22.22.3", "v22.22.3"],
		["bun", bun, (v) => v === "1.4.4", "1.4.4"],
		["python3", python3, (v) => typeof v === "string" && /Python 3\./.test(v), "Python 3"],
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
			if (tool.realPath === null || !tool.realPath.startsWith("/nix/store/")) {
				failures.push(`EFFECTIVE_SOLVER_NOT_FROM_PINNED_ENVIRONMENT:${name}:${String(tool.realPath)}`);
			}
		}
	}
	if (bunRuntimeVersion !== "1.4.4") failures.push(`BUN_RUNTIME_NOT_PINNED:${String(bunRuntimeVersion)}`);
	return { toolchain, failures };
}

export interface CampaignContext {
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
	readonly toolchain: CampaignToolchain;
	readonly frozenCustody: readonly FrozenCustodyReport[];
	readonly sourceBefore: SourceMeasurement;
	/** Fresh final normative 32-row oracle emitted by this invocation. */
	readonly freshFinalOracleAbs: string | null;
	readonly freshFinalOracleRows: number;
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
	return { failures, head, tree, branch, worktreeClean: unexpectedEntries.length === 0, unexpectedEntries };
}

/** Confirm each roster path is a regular TRACKED BLOB at the qualifying commit. */
export function verifyRosterTrackedAtRef(
	repoRoot: string,
	ref: string,
	roster: readonly Sdt02SourceInputSpec[] = SDT02_COMPOSED_SOURCE_INPUTS,
): string[] {
	const failures: string[] = [];
	for (const spec of roster) {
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

function notExecutedResult(phaseId: Sdt02ComposedPhaseId, reason: string): Sdt02PhaseResult {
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

function phaseDir(ctx: CampaignContext, phaseId: Sdt02ComposedPhaseId): string {
	const dir = join(ctx.phasesDir, phaseId);
	mkdirSync(dir, { recursive: true });
	return dir;
}

function writeArtifact(
	ctx: CampaignContext,
	phaseId: Sdt02ComposedPhaseId,
	fileName: string,
	content: string,
): Sdt02Artifact {
	const dir = phaseDir(ctx, phaseId);
	const abs = join(dir, fileName);
	writeFileSync(abs, content);
	return { path: toPosixRelative(ctx.repoRoot, abs), sha256: sha256(content) };
}

function writeJsonArtifact(
	ctx: CampaignContext,
	phaseId: Sdt02ComposedPhaseId,
	fileName: string,
	value: unknown,
): Sdt02Artifact {
	return writeArtifact(ctx, phaseId, fileName, `${JSON.stringify(value, null, 2)}\n`);
}

// ============================================================================
// DAFNY SUMMARY PARSERS
// ============================================================================

export interface DafnyVerifySummary {
	readonly verified: number;
	readonly errors: number;
	readonly timeouts: number;
}

export function parseDafnyVerifySummary(output: string): DafnyVerifySummary | null {
	const match = /Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(output);
	if (!match) return null;
	const lineEnd = output.indexOf("\n", match.index + match[0].length);
	const tail = output.slice(match.index + match[0].length, lineEnd < 0 ? output.length : lineEnd);
	const timeouts = /,\s*(\d+)\s+time ?outs?/i.exec(tail);
	return { verified: Number(match[1]), errors: Number(match[2]), timeouts: timeouts ? Number(timeouts[1]) : 0 };
}

/** Parse the AUDIT summary line (the auditor exits 0 even with findings). */
export function parseDafnyAuditFindings(output: string): number | null {
	const match = /Dafny auditor completed with (\d+) findings?/.exec(output);
	return match ? Number(match[1]) : null;
}

// ============================================================================
// PHASE 1 — MODEL_VERIFY_AUDIT (ten proof/harness files, verify AND audit)
// ============================================================================

interface ModelExpectation {
	readonly tag: string;
	readonly modelRel: string;
	readonly verified: number;
}

export const SDT02_MODEL_EXPECTATIONS: readonly ModelExpectation[] = [
	{
		tag: "c1",
		modelRel: "tools/formal-verification/verification/sdt02c1.revision-conditional-editor-mutation.dfy",
		verified: 43,
	},
	{
		tag: "c1-harness",
		modelRel: "tools/formal-verification/verification/sdt02c1.correspondence-harness.dfy",
		verified: 3,
	},
	{
		tag: "c1c1",
		modelRel: "tools/formal-verification/verification/sdt02c1c1.revision-conditional-lifecycle.dfy",
		verified: 75,
	},
	{
		tag: "c1c1-harness",
		modelRel: "tools/formal-verification/verification/sdt02c1c1.correspondence-harness.dfy",
		verified: 3,
	},
	{
		tag: "c1c2",
		modelRel: "tools/formal-verification/verification/sdt02c1c2.revision-conditional-source-closure.dfy",
		verified: 40,
	},
	{
		tag: "c1c2-harness",
		modelRel: "tools/formal-verification/verification/sdt02c1c2.correspondence-harness.dfy",
		verified: 1,
	},
	{
		tag: "c2",
		modelRel: "tools/formal-verification/verification/sdt02c2.native-formatter-composition.dfy",
		verified: 34,
	},
	{
		tag: "c2-harness",
		modelRel: "tools/formal-verification/verification/sdt02c2.correspondence-harness.dfy",
		verified: 1,
	},
	{
		tag: "c2c1",
		modelRel: "tools/formal-verification/verification/sdt02c2c1.registered-formatter-lifecycle.dfy",
		verified: 44,
	},
	{
		tag: "c2c1-harness",
		modelRel: "tools/formal-verification/verification/sdt02c2c1.correspondence-harness.dfy",
		verified: 1,
	},
];

function runModelVerifyAuditPhase(ctx: CampaignContext): Sdt02PhaseResult {
	const phaseId: Sdt02ComposedPhaseId = "MODEL_VERIFY_AUDIT";
	const failures: string[] = [];
	const commands: Sdt02Command[] = [];
	const artifacts: Sdt02Artifact[] = [];
	const actualModels: Record<string, unknown> = {};
	const expectedModels: Record<string, unknown> = {};
	const dafnyBin = ctx.toolchain.dafny.path ?? "dafny";
	for (const spec of SDT02_MODEL_EXPECTATIONS) {
		const abs = join(ctx.repoRoot, spec.modelRel);
		const modelSha = sha256File(abs);
		expectedModels[spec.tag] = { model: spec.modelRel, sha256: modelSha, verified: spec.verified, errors: 0 };
		const verifyRun = runChild([dafnyBin, "verify", spec.modelRel], { cwd: ctx.repoRoot, timeoutMs: 2_400_000 });
		commands.push(recordCommand(verifyRun).command);
		artifacts.push(writeArtifact(ctx, phaseId, `${spec.tag}.verify.log`, verifyRun.output));
		const auditRun = runChild([dafnyBin, "audit", spec.modelRel], { cwd: ctx.repoRoot, timeoutMs: 1_200_000 });
		commands.push(recordCommand(auditRun).command);
		artifacts.push(writeArtifact(ctx, phaseId, `${spec.tag}.audit.log`, auditRun.output));

		if (verifyRun.spawnFailed) failures.push(`VERIFY_SPAWN_FAILED:${spec.tag}`);
		if (verifyRun.timedOut) failures.push(`VERIFY_TIMED_OUT:${spec.tag}`);
		if (verifyRun.exit !== 0) failures.push(`VERIFY_NONZERO_EXIT:${spec.tag}:${String(verifyRun.exit)}`);
		const summary = parseDafnyVerifySummary(verifyRun.output);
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
		const findings = parseDafnyAuditFindings(auditRun.output);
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
		writeJsonArtifact(ctx, phaseId, "summary.json", {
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
// PHASE 2 — ORACLE_GENERATION (five fresh dafny run --target:py populations)
// ============================================================================

export interface OracleExpectation {
	readonly tag: string;
	readonly mainRel: string;
	/** Complete tracked transitive include closure drawn into the scratch dir. */
	readonly includeRels: readonly string[];
	/** Uniform filter: rows are the lines beginning with this prefix. */
	readonly rowPrefix: string;
	readonly rowCount: number;
	/** Frozen predecessor anchor whose exact ordered rows are conserved. */
	readonly anchorRel: string;
	/** Normalized (ordered rows + final LF) SHA-256 of the frozen anchor. */
	readonly anchorNormalizedSha256: string;
	/** Lineage disposition of this anchor. */
	readonly lineageDisposition: string;
}

const EVP = ".factory/evidence/ACT-CLINEMM-SDT-02-";
const VER = "tools/formal-verification/verification/";

export const SDT02_ORACLE_EXPECTATIONS: readonly OracleExpectation[] = [
	{
		tag: "c1",
		mainRel: `${VER}sdt02c1.correspondence-harness.dfy`,
		includeRels: [`${VER}sdt02c1.revision-conditional-editor-mutation.dfy`],
		rowPrefix: "SDT02",
		rowCount: 98,
		anchorRel: `${EVP}C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01/w2/oracle-rows.txt`,
		anchorNormalizedSha256: "ef3f3ad1b52df8f4e7d94dd9d9b97795410b1b16bb5fbfc3c350750dedb48025",
		lineageDisposition: "HISTORICAL_LAYER_CONSERVED_REQUALIFIED",
	},
	{
		tag: "c1c1",
		mainRel: `${VER}sdt02c1c1.correspondence-harness.dfy`,
		includeRels: [`${VER}sdt02c1c1.revision-conditional-lifecycle.dfy`],
		rowPrefix: "SDT02",
		rowCount: 117,
		anchorRel: `${EVP}C1-C1-CONCRETE-NATIVE-ADAPTER-AND-TEMPORAL-CORRESPONDENCE-CLOSURE-01/w3/oracle-rows.txt`,
		anchorNormalizedSha256: "24409464963df91cebe3591ac9c68ebb683b89a168ef9b7adc6690a65747c41a",
		lineageDisposition: "HISTORICAL_LAYER_CONSERVED_REQUALIFIED",
	},
	{
		tag: "c1c2",
		mainRel: `${VER}sdt02c1c2.correspondence-harness.dfy`,
		includeRels: [
			`${VER}sdt02c1c2.revision-conditional-source-closure.dfy`,
			`${VER}sdt02c1c1.revision-conditional-lifecycle.dfy`,
		],
		rowPrefix: "SDT02",
		rowCount: 24,
		anchorRel: `${EVP}C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01/w3/oracle-rows-c2.txt`,
		anchorNormalizedSha256: "403525f3a2a7ce032b46f455716f76f52b1221659265957b082ecce8265f63a4",
		lineageDisposition: "HISTORICAL_LAYER_CONSERVED_REQUALIFIED",
	},
	{
		tag: "c2",
		mainRel: `${VER}sdt02c2.correspondence-harness.dfy`,
		includeRels: [
			`${VER}sdt02c2.native-formatter-composition.dfy`,
			`${VER}sdt02c1c2.revision-conditional-source-closure.dfy`,
			`${VER}sdt02c1c1.revision-conditional-lifecycle.dfy`,
		],
		rowPrefix: "SDT02",
		rowCount: 22,
		anchorRel: `${EVP}C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01/w4/oracle-only.txt`,
		anchorNormalizedSha256: "14ec4258f5523f130d4e6cf3915dcbf16152bb83b994abb2e9d541f4dcc4ed14",
		lineageDisposition: "CURRENT_C2_LAYER_NORMATIVE",
	},
	{
		tag: "final",
		mainRel: `${VER}sdt02c2c1.correspondence-harness.dfy`,
		includeRels: [
			`${VER}sdt02c2c1.registered-formatter-lifecycle.dfy`,
			`${VER}sdt02c2.native-formatter-composition.dfy`,
			`${VER}sdt02c1c2.revision-conditional-source-closure.dfy`,
			`${VER}sdt02c1c1.revision-conditional-lifecycle.dfy`,
		],
		rowPrefix: "SDT02",
		rowCount: 32,
		anchorRel: `${EVP}FINAL-BOUNDED-QUALIFICATION-CLOSURE-01/raw/q3-dafny-harness-oracle.log`,
		anchorNormalizedSha256: "638cb78c90d314387c4c1e736f872048985a4d32689c6fb6ea2fc17a02e47fff",
		lineageDisposition: "CURRENT_FINAL_NORMATIVE_CORRESPONDENCE",
	},
];

/** Filter lines beginning with the row family prefix, preserving exact order/content. */
export function extractOracleRows(text: string, prefix: string): string[] {
	const rows: string[] = [];
	for (const rawLine of text.split("\n")) {
		const line = rawLine.trim();
		if (line.startsWith(prefix)) rows.push(line);
	}
	return rows;
}

/** Normalized row-population SHA-256: UTF-8, LF joined rows plus final LF. */
export function normalizedRowsSha256(rows: readonly string[]): string {
	return sha256(rows.length === 0 ? "" : `${rows.join("\n")}\n`);
}

export interface OraclePopulationReport {
	readonly tag: string;
	readonly emitted: number;
	readonly expected: number;
	readonly normalizedSha256: string;
	readonly anchorNormalizedSha256: string;
	readonly anchorRel: string;
	readonly lineageDisposition: string;
	readonly missing: number;
	readonly extra: number;
	readonly duplicate: number;
	readonly mismatches: number;
	readonly exit: number | null;
}

/**
 * Compare freshly emitted ordered rows against the frozen anchor rows. Row
 * identity is the COMPLETE row (including the row family prefix). Any missing /
 * extra / duplicate row or any ordered mismatch refuses.
 */
export function compareOraclePopulation(
	emitted: readonly string[],
	anchor: readonly string[],
): { missing: number; extra: number; duplicate: number; mismatches: number } {
	let missing = 0;
	let extra = 0;
	let mismatches = 0;
	const duplicate = emitted.length - new Set(emitted).size;
	const emittedSet = new Set(emitted);
	const anchorSet = new Set(anchor);
	for (const row of anchorSet) if (!emittedSet.has(row)) missing++;
	for (const row of emittedSet) if (!anchorSet.has(row)) extra++;
	const maxLen = Math.max(emitted.length, anchor.length);
	for (let i = 0; i < maxLen; i++) {
		if (emitted[i] !== anchor[i]) mismatches++;
	}
	return { missing, extra, duplicate, mismatches };
}

export const FRESH_FINAL_ORACLE_FILE = "fresh-final-oracle.rows.txt";

function runOracleGenerationPhase(ctx: CampaignContext): Sdt02PhaseResult {
	const phaseId: Sdt02ComposedPhaseId = "ORACLE_GENERATION";
	const failures: string[] = [];
	const commands: Sdt02Command[] = [];
	const artifacts: Sdt02Artifact[] = [];
	const actualGroups: Record<string, unknown> = {};
	const expectedGroups: Record<string, unknown> = {};
	const dafnyBin = ctx.toolchain.dafny.path ?? "dafny";
	for (const spec of SDT02_ORACLE_EXPECTATIONS) {
		const anchorAbs = join(ctx.repoRoot, spec.anchorRel);
		const anchorSha = sha256File(anchorAbs);
		const anchorRows = extractOracleRows(readFileSync(anchorAbs, "utf8"), spec.rowPrefix);
		const anchorNorm = normalizedRowsSha256(anchorRows);
		expectedGroups[spec.tag] = {
			main: spec.mainRel,
			rowPrefix: spec.rowPrefix,
			rowCount: spec.rowCount,
			anchor: spec.anchorRel,
			anchorSha256: anchorSha,
			anchorRows: anchorRows.length,
			anchorNormalizedSha256: spec.anchorNormalizedSha256,
			lineageDisposition: spec.lineageDisposition,
		};
		if (anchorRows.length !== spec.rowCount) {
			failures.push(`ORACLE_ANCHOR_ROW_COUNT:${spec.tag}:expected=${spec.rowCount}:observed=${anchorRows.length}`);
		}
		if (anchorNorm !== spec.anchorNormalizedSha256) {
			failures.push(`ORACLE_ANCHOR_NORMALIZED_DIGEST:${spec.tag}:${anchorNorm}`);
		}
		const tmp = mkdtempSync(join(tmpdir(), `sdt02-oracle-${spec.tag}-`));
		try {
			for (const rel of [spec.mainRel, ...spec.includeRels]) {
				copyFileSync(join(ctx.repoRoot, rel), join(tmp, rel.slice(rel.lastIndexOf("/") + 1)));
			}
			const mainBase = spec.mainRel.slice(spec.mainRel.lastIndexOf("/") + 1);
			const run = runChild([dafnyBin, "run", "--target:py", mainBase], { cwd: tmp, timeoutMs: 1_800_000 });
			commands.push(recordCommand(run).command);
			artifacts.push(writeArtifact(ctx, phaseId, `${spec.tag}.log`, run.output));
			if (run.spawnFailed) failures.push(`ORACLE_SPAWN_FAILED:${spec.tag}`);
			if (run.timedOut) failures.push(`ORACLE_TIMED_OUT:${spec.tag}`);
			if (run.exit !== 0) failures.push(`ORACLE_NONZERO_EXIT:${spec.tag}:${String(run.exit)}`);
			const emitted = extractOracleRows(run.stdout, spec.rowPrefix);
			artifacts.push(
				writeArtifact(ctx, phaseId, `${spec.tag}.rows.txt`, emitted.length === 0 ? "" : `${emitted.join("\n")}\n`),
			);
			const emittedNorm = normalizedRowsSha256(emitted);
			if (emitted.length !== spec.rowCount) {
				failures.push(`ORACLE_ROW_COUNT:${spec.tag}:expected=${spec.rowCount}:observed=${emitted.length}`);
			}
			const compared = compareOraclePopulation(emitted, anchorRows);
			if (compared.duplicate !== 0) failures.push(`ORACLE_DUPLICATE_ROWS:${spec.tag}:${compared.duplicate}`);
			if (compared.missing !== 0) failures.push(`ORACLE_ROWS_MISSING:${spec.tag}:${compared.missing}`);
			if (compared.mismatches !== 0) failures.push(`ORACLE_ROWS_MISMATCH:${spec.tag}:${compared.mismatches}`);
			if (compared.extra !== 0) failures.push(`ORACLE_ROWS_EXTRA:${spec.tag}:${compared.extra}`);
			if (emittedNorm !== spec.anchorNormalizedSha256) {
				failures.push(`ORACLE_FRESH_NORMALIZED_DIGEST:${spec.tag}:${emittedNorm}`);
			}
			if (spec.tag === "final") {
				artifacts.push(
					writeArtifact(ctx, phaseId, FRESH_FINAL_ORACLE_FILE, `${emitted.join("\n")}\n`),
				);
			}
			actualGroups[spec.tag] = {
				rowPrefix: spec.rowPrefix,
				rows: emitted.length,
				rowsSha256: emittedNorm,
				anchor: spec.anchorRel,
				anchorSha256: anchorSha,
				anchorRows: anchorRows.length,
				lineageDisposition: spec.lineageDisposition,
				missing: compared.missing,
				extra: compared.extra,
				duplicate: compared.duplicate,
				mismatches: compared.mismatches,
				exit: run.exit,
			};
		} finally {
			try {
				rmSync(tmp, { recursive: true, force: true });
			} catch {
				/* best-effort disposal */
			}
		}
	}
	artifacts.push(
		writeJsonArtifact(ctx, phaseId, "summary.json", {
			phaseId,
			groups: actualGroups,
			expected: expectedGroups,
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
		expected: { groups: expectedGroups },
		actual: { groups: actualGroups, freshFinalOracle: FRESH_FINAL_ORACLE_FILE },
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// PHASE 3 — CORRESPONDENCE_WITNESS (six real test files, 93 named tests)
// ============================================================================

const VITEST_BIN_REL = "node_modules/vitest/vitest.mjs";
const EXTENSION_PACKAGE_REL = "apps/vscode";

/** The six witness test files, relative to apps/vscode. */
export const SDT02_WITNESS_FILES: readonly string[] = Object.keys(SDT02_WITNESS_FILE_TITLES);
export const SDT02_WITNESS_TOTAL = SDT02_WITNESS_TITLE_TOTAL;

function runCorrespondenceWitnessPhase(ctx: CampaignContext): Sdt02PhaseResult {
	const phaseId: Sdt02ComposedPhaseId = "CORRESPONDENCE_WITNESS";
	const dir = phaseDir(ctx, phaseId);
	const reportAbs = join(dir, "witness-report.json");
	const packageAbs = join(ctx.repoRoot, EXTENSION_PACKAGE_REL);
	const vitestAbs = join(ctx.repoRoot, VITEST_BIN_REL);
	const argv = [
		ctx.toolchain.node.path ?? "node",
		vitestAbs,
		"run",
		"--config",
		"vitest.config.ts",
		"--reporter=json",
		`--outputFile=${reportAbs}`,
		...SDT02_WITNESS_FILES,
	];
	const failures: string[] = [];
	if (ctx.freshFinalOracleAbs === null || !existsSync(ctx.freshFinalOracleAbs)) {
		failures.push("WITNESS_FRESH_FINAL_ORACLE_ABSENT");
	}
	// Deliberately REFUSE an absent fresh final oracle instead of letting the
	// witness silently consume its frozen default fixture.
	let run: ChildRunResult | null = null;
	const commands: Sdt02Command[] = [];
	const artifacts: Sdt02Artifact[] = [];
	if (failures.length === 0) {
		run = runChild(argv, {
			cwd: packageAbs,
			timeoutMs: 1_200_000,
			env: { SDT02C2C1_ORACLE_FILE: ctx.freshFinalOracleAbs! },
		});
		commands.push(recordCommand(run).command);
		artifacts.push(writeArtifact(ctx, phaseId, "witness.log", run.output));
		if (run.spawnFailed) failures.push("WITNESS_SPAWN_FAILED");
		if (run.timedOut) failures.push("WITNESS_TIMED_OUT");
		if (run.exit !== 0) failures.push(`WITNESS_NONZERO_EXIT:${String(run.exit)}`);
	}
	let report: Record<string, unknown> | null = null;
	if (run !== null) {
		if (!existsSync(reportAbs)) failures.push("WITNESS_REPORT_MISSING");
		else {
			artifacts.unshift({ path: toPosixRelative(ctx.repoRoot, reportAbs), sha256: sha256File(reportAbs) });
			try {
				report = JSON.parse(readFileSync(reportAbs, "utf8")) as Record<string, unknown>;
			} catch {
				failures.push("WITNESS_REPORT_MALFORMED");
			}
		}
	}
	const actualFiles: Array<Record<string, unknown>> = [];
	if (report !== null) {
		if (report.success !== true) failures.push("WITNESS_SUCCESS_NOT_TRUE");
		if (report.numFailedTests !== 0) failures.push(`WITNESS_FAILED_TESTS:${String(report.numFailedTests)}`);
		if (report.numPendingTests !== 0) failures.push(`WITNESS_PENDING_TESTS:${String(report.numPendingTests)}`);
		if (report.numTodoTests !== 0) failures.push(`WITNESS_TODO_TESTS:${String(report.numTodoTests)}`);
		if (report.numTotalTests !== SDT02_WITNESS_TOTAL) failures.push(`WITNESS_TOTAL_TESTS:${String(report.numTotalTests)}`);
		if (report.numPassedTests !== SDT02_WITNESS_TOTAL) failures.push(`WITNESS_PASSED_TESTS:${String(report.numPassedTests)}`);
		const startTime = report.startTime;
		if (typeof startTime !== "number" || startTime < ctx.invocationStartedAtMs - 5_000) {
			failures.push(`WITNESS_REPORT_NOT_FRESH:${String(startTime)}`);
		}
		const testResults = Array.isArray(report.testResults) ? (report.testResults as Array<Record<string, unknown>>) : null;
		if (testResults === null) failures.push("WITNESS_TEST_RESULTS_ABSENT");
		else {
			const expectedByRel = new Map(SDT02_WITNESS_FILES.map((rel) => [rel, SDT02_WITNESS_FILE_TITLES[rel] ?? []] as const));
			const matched = new Set<string>();
			for (const entry of testResults) {
				const name = typeof entry.name === "string" ? entry.name : "";
				const rel = [...expectedByRel.keys()].find((candidate) => name.endsWith(`/${candidate}`));
				if (rel === undefined) {
					failures.push(`WITNESS_FOREIGN_REPORT_FILE:${name}`);
					continue;
				}
				if (matched.has(rel)) {
					failures.push(`WITNESS_DUPLICATE_REPORT_FILE:${rel}`);
					continue;
				}
				matched.add(rel);
				const expectedTitles = expectedByRel.get(rel) ?? [];
				const assertions = Array.isArray(entry.assertionResults)
					? (entry.assertionResults as Array<Record<string, unknown>>)
					: [];
				const missingTitles: string[] = [];
				const unexpectedTitles: string[] = [];
				let passedCount = 0;
				for (const assertion of assertions) {
					const status = typeof assertion.status === "string" ? assertion.status : "unknown";
					if (status === "passed") passedCount++;
					else failures.push(`WITNESS_TEST_NOT_PASSED:${rel}:${String(assertion.title)}:${status}`);
				}
				for (const title of expectedTitles) {
					const found = assertions.find((assertion) => assertion.title === title);
					if (found === undefined) missingTitles.push(title);
					else if (found.status !== "passed") missingTitles.push(title);
				}
				for (const assertion of assertions) {
					const title = typeof assertion.title === "string" ? assertion.title : "";
					if (!expectedTitles.includes(title)) unexpectedTitles.push(title);
				}
				if (entry.status !== "passed") failures.push(`WITNESS_FILE_NOT_PASSED:${rel}`);
				if (assertions.length !== expectedTitles.length) {
					failures.push(`WITNESS_ASSERTION_COUNT:${rel}:${assertions.length}:expected=${expectedTitles.length}`);
				}
				for (const title of missingTitles) failures.push(`WITNESS_NAMED_TEST_MISSING:${rel}:${title}`);
				for (const title of unexpectedTitles) failures.push(`WITNESS_NAMED_TEST_UNEXPECTED:${rel}:${title}`);
				actualFiles.push({
					file: rel,
					status: entry.status ?? null,
					assertions: assertions.length,
					passed: passedCount,
					missingTitles,
					unexpectedTitles,
				});
			}
			for (const rel of expectedByRel.keys()) {
				if (!matched.has(rel)) failures.push(`WITNESS_EXPECTED_FILE_ABSENT:${rel}`);
			}
		}
	}

	artifacts.push(
		writeJsonArtifact(ctx, phaseId, "summary.json", {
			phaseId,
			files: actualFiles,
			totalTests: report?.numTotalTests ?? null,
			passedTests: report?.numPassedTests ?? null,
			failedTests: report?.numFailedTests ?? null,
			pendingTests: report?.numPendingTests ?? null,
			startTime: report?.startTime ?? null,
			freshFinalOracle: ctx.freshFinalOracleAbs === null ? null : toPosixRelative(ctx.repoRoot, ctx.freshFinalOracleAbs),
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
		expected: {
			totalTests: SDT02_WITNESS_TOTAL,
			allPassed: true,
			freshReport: true,
			files: SDT02_WITNESS_FILES.map((rel) => ({
				file: rel,
				namedTests: (SDT02_WITNESS_FILE_TITLES[rel] ?? []).length,
			})),
		},
		actual: {
			files: actualFiles,
			totalTests: report?.numTotalTests ?? null,
			passedTests: report?.numPassedTests ?? null,
			failedTests: report?.numFailedTests ?? null,
			pendingTests: report?.numPendingTests ?? null,
			startTime: report?.startTime ?? null,
			exit: run?.exit ?? null,
		},
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// PHASE 4 — ADVERSE (twelve isolated semantic negative controls)
// ============================================================================

export interface AdverseExpectation {
	readonly id: string;
	/** Path relative to the repository root. */
	readonly scriptRel: string;
	/** Working directory of the child. */
	readonly cwdRel: string;
	/** Required semantic discriminator marker. */
	readonly marker: string;
	/** Stream the marker is written to. */
	readonly markerStream: "stdout" | "stderr";
	/** Original executable lineage of this control. */
	readonly lineage: string;
}

const SDK = "apps/vscode/src/sdk";
const EVP2 = ".factory/evidence/ACT-CLINEMM-SDT-02-";

export const SDT02_ADVERSE_EXPECTATIONS: readonly AdverseExpectation[] = [
	{
		id: "c1-correspondence-mismatch",
		scriptRel: `${SDK}/sdt02c1.correspondence-mismatch.mutation.ts`,
		cwdRel: SDK,
		marker: "CORRESPONDENCE_MISMATCH_DETECTED",
		markerStream: "stderr",
		lineage: "TRACKED_SDT02_C1_ADVERSE",
	},
	{
		id: "c1c1-temporal-readback",
		scriptRel: `${SDK}/sdt02c1c1.temporal-readback-mutation.mutation.ts`,
		cwdRel: SDK,
		marker: "TEMPORAL_BOUNDARY_MISMATCH_DETECTED",
		markerStream: "stderr",
		lineage: "TRACKED_SDT02_C1C1_ADVERSE",
	},
	{
		id: "c1c1-lifecycle-cardinality",
		scriptRel: `${SDK}/sdt02c1c1.lifecycle-cardinality-mutation.mutation.ts`,
		cwdRel: SDK,
		marker: "LIFECYCLE_CARDINALITY_MISMATCH_DETECTED",
		markerStream: "stderr",
		lineage: "TRACKED_SDT02_C1C1_ADVERSE",
	},
	{
		id: "r1-authority",
		scriptRel: `${SDK}/sdt02c2c1c1.r1-authority-mutation.mutation.ts`,
		cwdRel: SDK,
		marker: "AUTHORITY_BINDING_MISMATCH_DETECTED",
		markerStream: "stderr",
		lineage: "TRACKED_SDT02_C2C1C1_ADVERSE",
	},
	{
		id: "r2-default-registry-disconnect",
		scriptRel: `${SDK}/sdt02c2c1c1.r2-default-registry-disconnect.mutation.ts`,
		cwdRel: SDK,
		marker: "DEFAULT_REGISTRY_DISCONNECT_MISMATCH_DETECTED",
		markerStream: "stderr",
		lineage: "TRACKED_SDT02_C2C1C1_ADVERSE",
	},
	{
		id: "r3-replay",
		scriptRel: `${SDK}/sdt02c2c1c1.r3-replay-mutation.mutation.ts`,
		cwdRel: SDK,
		marker: "REPLAY_RECAPTURE_MISMATCH_DETECTED",
		markerStream: "stderr",
		lineage: "TRACKED_SDT02_C2C1C1_ADVERSE",
	},
	{
		id: "c1c2-nc1-plan-identity-omitted",
		scriptRel: `${EVP2}C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01/w3/nc1-plan-identity-omitted.mutation.ts`,
		cwdRel: ".",
		marker: "NEGATIVE_CONTROL_DISCRIMINATED: mutant fails the C2-F1 property",
		markerStream: "stdout",
		lineage: "FROZEN_HISTORICAL_COPY_C1C2",
	},
	{
		id: "c1c2-nc2-local-refusal-as-guard",
		scriptRel: `${EVP2}C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01/w3/nc2-local-refusal-as-guard.mutation.ts`,
		cwdRel: ".",
		marker: "NEGATIVE_CONTROL_DISCRIMINATED: the mutant claims a receiving-side guard observation it never made",
		markerStream: "stdout",
		lineage: "FROZEN_HISTORICAL_COPY_C1C2",
	},
	{
		id: "c1c2-nc3-unknown-as-known-change",
		scriptRel: `${EVP2}C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01/w3/nc3-unknown-as-known-change.mutation.ts`,
		cwdRel: ".",
		marker: "NEGATIVE_CONTROL_DISCRIMINATED: the mutant reports a proved changing effect for an unestablished fact",
		markerStream: "stdout",
		lineage: "FROZEN_HISTORICAL_COPY_C1C2",
	},
	{
		id: "c2-nc1-encoding-utf8",
		scriptRel: `${EVP2}C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01/w4/nc1-encoding-utf8.mutant.ts`,
		cwdRel: ".",
		marker: "NEGATIVE_CONTROL_1_FAILED_AS_EXPECTED (mutation detected)",
		markerStream: "stderr",
		lineage: "FROZEN_HISTORICAL_COPY_C2",
	},
	{
		id: "c2-nc2-baseline-recapture",
		scriptRel: `${EVP2}C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01/w4/nc2-baseline-recapture.mutant.ts`,
		cwdRel: ".",
		marker: "NEGATIVE_CONTROL_2_FAILED_AS_EXPECTED (mutation detected)",
		markerStream: "stderr",
		lineage: "FROZEN_HISTORICAL_COPY_C2",
	},
	{
		id: "c2-nc3-false-success-promotion",
		scriptRel: `${EVP2}C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01/w4/nc3-false-success-promotion.mutant.ts`,
		cwdRel: ".",
		marker: "NEGATIVE_CONTROL_3_FAILED_AS_EXPECTED (mutation detected)",
		markerStream: "stderr",
		lineage: "FROZEN_HISTORICAL_COPY_C2",
	},
];

function runAdversePhase(ctx: CampaignContext): Sdt02PhaseResult {
	const phaseId: Sdt02ComposedPhaseId = "ADVERSE";
	const failures: string[] = [];
	const commands: Sdt02Command[] = [];
	const artifacts: Sdt02Artifact[] = [];
	const observed: Array<Record<string, unknown>> = [];
	const bunBin = ctx.toolchain.bun.path ?? "bun";
	for (const spec of SDT02_ADVERSE_EXPECTATIONS) {
		const scriptAbs = join(ctx.repoRoot, spec.scriptRel);
		if (!existsSync(scriptAbs)) {
			failures.push(`ADVERSE_SCRIPT_MISSING:${spec.id}`);
			continue;
		}
		const scriptSha = sha256File(scriptAbs);
		const run = runChild([bunBin, scriptAbs], {
			cwd: join(ctx.repoRoot, spec.cwdRel),
			timeoutMs: 600_000,
		});
		commands.push(recordCommand(run).command);
		artifacts.push(
			writeArtifact(ctx, phaseId, `${spec.id}.log`, `STDOUT:\n${run.stdout}\nSTDERR:\n${run.stderr}\n`),
		);
		if (run.spawnFailed) failures.push(`ADVERSE_SPAWN_FAILED:${spec.id}`);
		if (run.timedOut) failures.push(`ADVERSE_TIMED_OUT:${spec.id}`);
		if (run.exit !== 1) failures.push(`ADVERSE_UNEXPECTED_EXIT:${spec.id}:${String(run.exit)}`);
		const markerPresent =
			spec.markerStream === "stdout" ? run.stdout.includes(spec.marker) : run.stderr.includes(spec.marker);
		if (!markerPresent) failures.push(`ADVERSE_MARKER_ABSENT:${spec.id}`);
		if (run.output.includes("NEGATIVE_CONTROL_NOT_DISCRIMINATING")) {
			failures.push(`ADVERSE_NOT_DISCRIMINATING:${spec.id}`);
		}
		// Refuse import/type/parse exceptions and timing/launch failures: a bare
		// nonzero exit from a broken program is NOT a semantic discrimination.
		if (/^(error: |SyntaxError|TypeError|ReferenceError|ResolveMessage)/m.test(run.stderr)) {
			failures.push(`ADVERSE_UNEXPECTED_EXCEPTION:${spec.id}`);
		}
		if (/\bBun v\d/.test(run.stderr)) failures.push(`ADVERSE_UNEXPECTED_EXCEPTION:${spec.id}`);
		observed.push({
			id: spec.id,
			script: spec.scriptRel,
			scriptSha256: scriptSha,
			lineage: spec.lineage,
			exit: run.exit,
			marker: spec.marker,
			markerStream: spec.markerStream,
			markerPresent,
			timedOut: run.timedOut,
			spawnFailed: run.spawnFailed,
		});
	}
	artifacts.push(
		writeJsonArtifact(ctx, phaseId, "summary.json", {
			phaseId,
			controls: observed,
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
		expected: {
			controls: SDT02_ADVERSE_EXPECTATIONS.map((spec) => ({
				id: spec.id,
				expectedExit: 1,
				lineage: spec.lineage,
			})),
		},
		actual: { controls: observed },
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// PHASE REGISTRY + RUNNER
// ============================================================================

type PhaseAdapter = (ctx: CampaignContext) => Sdt02PhaseResult;

const PHASE_ADAPTERS: Readonly<Record<Sdt02ComposedPhaseId, PhaseAdapter>> = {
	MODEL_VERIFY_AUDIT: runModelVerifyAuditPhase,
	ORACLE_GENERATION: runOracleGenerationPhase,
	CORRESPONDENCE_WITNESS: runCorrespondenceWitnessPhase,
	ADVERSE: runAdversePhase,
};

const RUNNER_REL_PATH = "tools/formal-verification/verification/sdt02.composed.campaign.ts";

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
 * Execute the whole campaign for one invocation. Never throws for a refusal: a
 * refusal is a written receipt with a FAIL verdict and a nonzero exit code.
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
			stderr: `SDT02 composed campaign: invalid invocation\n${parsed.errors.map((e) => `  ${e}`).join("\n")}\n`,
		};
	}
	const identity = resolveSdt02CampaignIdentity();
	if (!identity.ok) {
		return {
			exitCode: 2,
			receiptPath: null,
			receipt: null,
			stdout: "",
			stderr: `SDT02 composed campaign: execution identity refused\n${identity.reasons.map((r) => `  ${r}`).join("\n")}\n`,
		};
	}
	const confined = resolveConfinedOutputDir(repoRoot, parsed.outDir, identity.evidenceRoot);
	if (!confined.ok) {
		return {
			exitCode: 2,
			receiptPath: null,
			receipt: null,
			stdout: "",
			stderr: `SDT02 composed campaign: output directory refused\n${confined.reasons.map((r) => `  ${r}`).join("\n")}\n`,
		};
	}
	const startedAt = isoNow();
	const startedAtMs = Date.now();
	const invocationId = `sdt02-composed-${startedAtMs}-${sha256(`${startedAt}:${parsed.ref}:${confined.rel}`).slice(0, 12)}`;
	const outDirAbs = confined.abs;
	const phasesDir = join(outDirAbs, "phases");
	mkdirSync(phasesDir, { recursive: true });

	const toolProbe = probeToolchain();
	const sourceBefore = measureSourceInputs(repoRoot);
	const gitBefore = checkGitSubject(repoRoot, parsed.ref, confined.rel);
	const custodyBefore = SDT02_FROZEN_CUSTODY_ROOTS.map((root) => verifyFrozenCustodyRoot(repoRoot, root));
	const descriptorFailures = sdt02DescriptorSourceFailures(repoRoot);
	const closureFailures = sdt02ClosureCompletenessFailures(repoRoot);
	const trackedFailures = verifyRosterTrackedAtRef(repoRoot, parsed.ref);
	const preflightFailures = [
		...gitBefore.failures,
		...custodyBefore.flatMap((report) => report.failures),
		...toolProbe.failures,
		...sourceBefore.failures,
		...descriptorFailures,
		...closureFailures,
		...trackedFailures,
	];
	const ctx: CampaignContext = {
		repoRoot,
		outDirAbs,
		outDirRel: confined.rel,
		phasesDir,
		invocationId,
		invocationStartedAtMs: startedAtMs,
		argv: [...argv],
		qualifyingRef: parsed.ref,
		head: gitBefore.head ?? "",
		tree: gitBefore.tree ?? "",
		branch: gitBefore.branch,
		toolchain: toolProbe.toolchain,
		frozenCustody: custodyBefore,
		sourceBefore,
		freshFinalOracleAbs: null,
		freshFinalOracleRows: 0,
	};
	const phases: Sdt02PhaseResult[] = [];
	if (preflightFailures.length > 0) {
		for (const phaseId of SDT02_COMPOSED_PHASE_ROSTER) {
			phases.push(notExecutedResult(phaseId, "PRECONDITION_REFUSED"));
		}
	} else {
		for (const phaseId of SDT02_COMPOSED_PHASE_ROSTER) {
			// The witness phase consumes the FRESH final oracle emitted by the
			// immediately preceding oracle phase of THIS invocation.
			if (phaseId === "CORRESPONDENCE_WITNESS") {
				const freshAbs = join(phasesDir, "ORACLE_GENERATION", FRESH_FINAL_ORACLE_FILE);
				if (existsSync(freshAbs)) {
					(ctx as { freshFinalOracleAbs: string | null; freshFinalOracleRows: number }).freshFinalOracleAbs = freshAbs;
				}
			}
			phases.push(PHASE_ADAPTERS[phaseId](ctx));
		}
	}

	const sourceAfter = measureSourceInputs(repoRoot);
	const sourceDrift = diffSourceMeasurements(sourceBefore.entries, sourceAfter.entries);
	const gitAfter = checkGitSubject(repoRoot, parsed.ref, confined.rel);
	const custodyAfter = SDT02_FROZEN_CUSTODY_ROOTS.map((root) => verifyFrozenCustodyRoot(repoRoot, root));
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
	if (sourceBefore.closureFingerprint !== sourceAfter.closureFingerprint) {
		postFailures.push("SOURCE_CLOSURE_FINGERPRINT_DRIFT");
	}

	const aggregation = aggregateComposedQualification(phases);
	const verdictReasons = [...preflightFailures, ...aggregation.reasons, ...postFailures];
	const composedPass = verdictReasons.length === 0 && aggregation.status === "PASS";
	const finishedAt = isoNow();

	const receipt: Record<string, unknown> = {
		schema: SDT02_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: SDT02_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: SDT02_COMPOSED_ACT_ID,
		campaignDefinitionAct: SDT02_COMPOSED_ACT_ID,
		executionOwnerAct: identity.executionOwnerAct,
		bindingKind: SDT02_COMPOSED_BINDING_KIND,
		subject: { id: SDT02_COMPOSED_SUBJECT_ID, scope: SDT02_COMPOSED_SCOPE },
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
			python3: toolProbe.toolchain.python3,
			bunRuntimeVersion: toolProbe.toolchain.bunRuntimeVersion,
			pinnedExpectations: {
				dafny: "4.11.0",
				z3: "4.16.0",
				node: "v22.22.3",
				bun: "1.4.4",
				python3: "Python 3",
			},
			flakeLockSha256:
				sourceBefore.entries.find((entry) => entry.path === "tools/formal-verification/flake.lock")?.sha256 ?? null,
		},
		frozenCustody: custodyAfter.map((report) => ({
			root: report.root,
			entries: report.entries,
			evidenceEntries: report.evidenceEntries,
			manifestSha256: report.manifestSha256,
			historicalProductionSuperseded: report.historicalProductionSuperseded,
			failures: report.failures,
		})),
		sourceInputs: {
			before: sourceBefore.entries,
			after: sourceAfter.entries,
			drift: sourceDrift,
			failures: sourceBefore.failures,
			closureFingerprintBefore: sourceBefore.closureFingerprint,
			closureFingerprintAfter: sourceAfter.closureFingerprint,
			closureRoster: SDT02_COMPOSED_SOURCE_INPUTS.map((spec) => spec.path),
		},
		phases,
		finalComposedQualification: {
			phaseId: SDT02_FINAL_PHASE_ID,
			status: composedPass ? "PASS" : "FAIL",
			suppliedByUser: false,
			derivedFrom: [...SDT02_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...SDT02_COMPOSED_PHASE_ROSTER],
			includedPhases: aggregation.includedPhases,
			reasons: verdictReasons,
		},
		preflightFailures,
		verdict: composedPass ? "COMPOSED_PASS" : "CAMPAIGN_REFUSED",
		evidenceLabel: "SYNTHETIC_REAL",
		productionRuntimeDelta: "NONE",
		acceptedCurrentClaimed: false,
	};

	const receiptPath = join(outDirAbs, SDT02_COMPOSED_RECEIPT_FILENAME);
	writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);

	const finalRecord = receipt.finalComposedQualification as Record<string, unknown>;
	const summaryLines = [
		`SDT02 composed campaign invocation=${invocationId}`,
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
