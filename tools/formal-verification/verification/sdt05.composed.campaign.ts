/**
 * ACT-CLINEMM-CQ-06-C3-BOUNDED-FORMAL-PROOF-FAMILY-ENROLLMENT-01 (definition act)
 * ACT-CLINEMM-CQ-06-C3-C1-C1-SDT05-SOURCE-CLOSURE-AND-EXECUTABLE-QUALIFICATION-01
 *   (execution owner)
 *
 * SDT-05 exact-content-search — EXECUTABLE composed qualification campaign.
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
 *     tools/formal-verification/verification/sdt05.composed.campaign.ts \
 *     --ref <QUALIFYING_HEAD> --out-dir <fresh ACT-owned invocation directory>
 *
 * This is SOURCE QUALIFICATION ONLY. Nothing here registers a route, writes
 * an accepted index or computes CURRENT.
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

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");

// ============================================================================
// STABLE FAMILY IDENTITY / SCHEMA (importable by the future CQ adapter)
// ============================================================================

export const SDT05_COMPOSED_RECEIPT_SCHEMA = "SDT05_COMPOSED_PROOF_RECEIPT" as const;
export const SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0" as const;
export const SDT05_COMPOSED_SUBJECT_ID = "sdt05.exact-content-search" as const;
export const SDT05_COMPOSED_SCOPE =
	"SDT-05 exact content search — composed formal-proof qualification campaign" as const;
/** Historical DEFINITION act (receipt-authoring authority) — conserved verbatim. */
export const SDT05_COMPOSED_ACT_ID =
	"ACT-CLINEMM-CQ-06-C3-BOUNDED-FORMAL-PROOF-FAMILY-ENROLLMENT-01" as const;
/** Fresh EXECUTION owner act that runs this invocation and owns its evidence. */
export const SDT05_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-CQ-06-C3-C1-C1-SDT05-SOURCE-CLOSURE-AND-EXECUTABLE-QUALIFICATION-01" as const;
/** Confined evidence root owned by the execution act. */
export const SDT05_COMPOSED_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C3-C1-C1-SDT05-SOURCE-CLOSURE-AND-EXECUTABLE-QUALIFICATION-01" as const;
export const SDT05_COMPOSED_RECEIPT_FILENAME = "campaign-receipt.json" as const;

/**
 * ACT-CLINEMM-CQ-06-C3-C2 — FRESH TRANSPORT EXECUTION IDENTITY.
 *
 * The DEFINITION act (`SDT05_COMPOSED_ACT_ID`) and the historical execution
 * identity above stay conserved verbatim so the original predecessor receipt
 * keeps verifying under its historical qualifying source semantics. A fresh
 * selective invocation is executed and owned by THIS act: it records THIS act
 * as its execution owner and confines its output to THIS act's own evidence
 * root. The new owner/root is never retroactively substituted into the
 * historical receipt.
 */
export const SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01" as const;
export const SDT05_TRANSPORT_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01" as const;
/** Env channel the incumbent selective transport uses to hand the fresh identity. */
export const SDT05_TRANSPORT_EXECUTION_OWNER_ENV = "CLINEMM_SDT05_EXECUTION_OWNER_ACT" as const;
export const SDT05_TRANSPORT_EVIDENCE_ROOT_ENV = "CLINEMM_SDT05_EVIDENCE_ROOT" as const;

/**
 * ACT-CLINEMM-CQ-06-C3-C2-C1 — HISTORICAL READ CONTEXTS (read-only).
 *
 * A previously authorized acceptance was EXECUTED and ACCEPTED under one exact
 * (acceptanceId, executionOwnerAct, evidenceRoot, qualifying commit/tree) tuple.
 * That tuple authorizes READING (validating) that exact incumbent receipt as a
 * historical baseline — a stale baseline stays STALE instead of degrading into
 * an owner/root refusal. A tuple NEVER authorizes a fresh write: new candidates
 * and the new accepted receipt use ONLY the fresh execution identity above.
 */
export interface Sdt05AuthorizedHistoricalReadContext {
	readonly acceptanceId: string;
	readonly executionOwnerAct: string;
	readonly evidenceRoot: string;
	readonly qualifiedSubjectCommit: string;
	readonly qualifiedSubjectTree: string;
	/**
	 * ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — SOURCE-OWNED historical closure roster
	 * identity this acceptance was EXECUTED and ACCEPTED over. It is a typed
	 * tag declared here (never receipt-supplied, never caller argv/env) that the
	 * historical read path resolves to the conserved canonical path set at call
	 * time. Because it is a plain tag, the historical tuple declarations stay
	 * free of any initialization-order dependency on the roster literals below.
	 */
	readonly historicalClosureRosterId: Sdt05HistoricalClosureRosterId;
}

/** The closed set of conserved historical source-closure roster identities. */
export type Sdt05HistoricalClosureRosterId =
	| "SDT05_HISTORICAL_SOURCE_INPUTS_154"
	| "SDT05_HISTORICAL_SOURCE_INPUTS_156";

export const SDT05_AUTHORIZED_HISTORICAL_READ_CONTEXTS: readonly Sdt05AuthorizedHistoricalReadContext[] = [
	{
		acceptanceId: "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-436e17d5ebc5",
		executionOwnerAct:
			"ACT-CLINEMM-CQ-06-C3-C2-REUSABLE-COMPOSED-CQ-TRANSPORT-AND-SDT05-ACCEPTED-CURRENT-01",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-REUSABLE-COMPOSED-CQ-TRANSPORT-AND-SDT05-ACCEPTED-CURRENT-01",
		qualifiedSubjectCommit: "4dbbded18877b9bec7736694914fa7491f24d2ae",
		qualifiedSubjectTree: "7bfcfd181b509d7a868d6d36076a430d640ccdbc",
		historicalClosureRosterId: "SDT05_HISTORICAL_SOURCE_INPUTS_154",
	},
	{
		// ACT-CLINEMM-CQ-06-C3-C2-C2 — the incumbent C3-C2-C1 accepted baseline is
		// now a historical READ context: its exact accepted tuple authorizes READING
		// (validating) that incumbent receipt as a stale-on-drift baseline under its
		// own committed bytes. It never authorizes a fresh write.
		acceptanceId: "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-ef133c87c4c1",
		executionOwnerAct:
			"ACT-CLINEMM-CQ-06-C3-C2-C1-SDT05-POST-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-C1-SDT05-POST-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
		qualifiedSubjectCommit: "9fd173b2510f746b57b3b80ca026e02c24dc6556",
		qualifiedSubjectTree: "b3d12f3cfed8f82e88e6ace22a2b9bd3f0d9b581",
		historicalClosureRosterId: "SDT05_HISTORICAL_SOURCE_INPUTS_154",
	},
	{
		// ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — the incumbent C3-C2-C2 accepted baseline
		// is now a historical READ context under its OWN exact tuple. Its original
		// qualification was executed over the conserved 154-path historical
		// roster, so its accepted fingerprint stays calculable and its result
		// stays a valid STALE baseline instead of degrading into an incomplete
		// roster refusal. It never authorizes a fresh write.
		acceptanceId: "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-7ef732059c02",
		executionOwnerAct:
			"ACT-CLINEMM-CQ-06-C3-C2-C2-SDT05-POST-SDT06-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-C2-SDT05-POST-SDT06-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
		qualifiedSubjectCommit: "5adf4dfc2244b909fc00798a0f32396bbbfe8e95",
		qualifiedSubjectTree: "c18912e05d05b60ff57c4b6980870065584ea83c",
		historicalClosureRosterId: "SDT05_HISTORICAL_SOURCE_INPUTS_154",
	},
	{
		// ACT-CLINEMM-CQ-06-C4-C3-C3 — the incumbent C3-C2-C3 accepted baseline is
		// now a historical READ context under its OWN exact tuple. It was executed
		// and accepted over the derived 156-path roster (154 conserved historical
		// members + 2 genuine value-import closure members), so its accepted
		// fingerprint stays calculable over exactly that 156 set and its result
		// stays a valid STALE baseline instead of degrading after this act rebinds
		// the fresh write identity. It never authorizes a fresh write.
		acceptanceId: "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-b8e6920eda8e",
		executionOwnerAct:
			"ACT-CLINEMM-CQ-06-C3-C2-C3-SDT05-POST-SDT03-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-C3-SDT05-POST-SDT03-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
		qualifiedSubjectCommit: "29e92e0981f6fc8454f87f2ab1226da217f2da50",
		qualifiedSubjectTree: "13cb233de8665836b9686dc8302ebb1be248bc0e",
		historicalClosureRosterId: "SDT05_HISTORICAL_SOURCE_INPUTS_156",
	},
];

/**
 * SEALED SDT-05 execution roots: immutable historical custody. A fresh SDT-05
 * campaign write is refused inside any of them (the predecessor source-closure
 * root and the incumbent transport acceptance root), on top of the three frozen
 * predecessor custody roots above.
 */
export const SDT05_SEALED_EXECUTION_ROOTS = [
	".factory/evidence/ACT-CLINEMM-CQ-06-C3-C1-C1-SDT05-SOURCE-CLOSURE-AND-EXECUTABLE-QUALIFICATION-01",
	".factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-REUSABLE-COMPOSED-CQ-TRANSPORT-AND-SDT05-ACCEPTED-CURRENT-01",
	".factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-C1-SDT05-POST-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
	".factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-C2-SDT05-POST-SDT06-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
	".factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-C3-SDT05-POST-SDT03-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
] as const;

export interface Sdt05CampaignExecutionIdentity {
	readonly executionOwnerAct: string;
	readonly evidenceRoot: string;
}

export type Sdt05CampaignIdentityResolution =
	| { readonly ok: true; readonly executionOwnerAct: string; readonly evidenceRoot: string }
	| { readonly ok: false; readonly reasons: readonly string[] };

/**
 * Resolve the effective execution identity of ONE campaign invocation.
 *
 * Fresh execution is authorized ONLY by the COMPLETE, EXACT authorized pair
 * (this act's execution owner + this act's confined evidence root) supplied on
 * the incumbent env channel. A missing, foreign, mixed or sealed-root pair
 * cannot authorize a new write; a historical read keeps using its immutable
 * committed bytes (never a fresh write destination).
 */
export function resolveSdt05CampaignIdentity(
	env: Readonly<Record<string, string | undefined>> = process.env,
): Sdt05CampaignIdentityResolution {
	const owner = env[SDT05_TRANSPORT_EXECUTION_OWNER_ENV];
	const root = env[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV];
	const reasons: string[] = [];
	if (typeof owner !== "string" || owner.length === 0) reasons.push("SDT05_WRITE_IDENTITY_OWNER_ABSENT");
	if (typeof root !== "string" || root.length === 0) reasons.push("SDT05_WRITE_IDENTITY_ROOT_ABSENT");
	if (reasons.length > 0) return { ok: false, reasons };
	if (owner !== SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID) {
		reasons.push(`SDT05_WRITE_IDENTITY_OWNER_NOT_AUTHORIZED:${owner}`);
	}
	if (root !== SDT05_TRANSPORT_EVIDENCE_ROOT) {
		reasons.push(`SDT05_WRITE_IDENTITY_ROOT_NOT_AUTHORIZED:${root}`);
	}
	if (reasons.length > 0) return { ok: false, reasons };
	return { ok: true, executionOwnerAct: owner, evidenceRoot: root };
}

/** The FOUR required stages. Order is fixed; the final verdict is DERIVED. */
export const SDT05_COMPOSED_PHASE_ROSTER = [
	"MODEL_VERIFY_AUDIT",
	"ORACLE_GENERATION",
	"CORRESPONDENCE_WITNESS",
	"ADVERSE",
] as const;
export type Sdt05ComposedPhaseId = (typeof SDT05_COMPOSED_PHASE_ROSTER)[number];

export const SDT05_FINAL_PHASE_ID = "FINAL_COMPOSED_QUALIFICATION" as const;

export type Sdt05PhaseRunStatus = "PASS" | "FAIL" | "NOT_EXECUTED";

/** Fixed per-phase expected exit of the phase's child processes. */
export const SDT05_PHASE_EXPECTED_EXIT: Readonly<Record<Sdt05ComposedPhaseId, number>> = {
	MODEL_VERIFY_AUDIT: 0,
	ORACLE_GENERATION: 0,
	CORRESPONDENCE_WITNESS: 0,
	ADVERSE: 1,
};

export interface Sdt05Command {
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

export interface Sdt05Artifact {
	readonly path: string;
	readonly sha256: string;
}

export interface Sdt05PhaseResult {
	readonly phaseId: string;
	readonly required: boolean;
	readonly status: Sdt05PhaseRunStatus;
	/** Every child command actually executed for this phase. */
	readonly commands: readonly Sdt05Command[];
	readonly executionCount: number;
	readonly expected: Record<string, unknown>;
	readonly actual: Record<string, unknown>;
	readonly artifacts: readonly Sdt05Artifact[];
	readonly failureReasons: readonly string[];
}

export interface Sdt05Aggregation {
	readonly finalPhaseId: typeof SDT05_FINAL_PHASE_ID;
	readonly status: "PASS" | "FAIL";
	readonly reasons: readonly string[];
	readonly includedPhases: readonly string[];
	readonly requiredPhases: readonly Sdt05ComposedPhaseId[];
}

/**
 * STRICT, fail-closed derivation of the composed verdict. A phase qualifies
 * only when it is a required roster member present EXACTLY once, its own typed
 * status is PASS, it executed at least once, every recorded child command
 * exited with the phase's fixed expected status, and it reported no failure
 * reason. Anything missing, duplicated, unknown, skipped or malformed refuses.
 */
export function aggregateComposedQualification(phases: readonly Sdt05PhaseResult[]): Sdt05Aggregation {
	const reasons: string[] = [];
	const byId = new Map<string, Sdt05PhaseResult[]>();
	for (const phase of phases) {
		if (typeof phase?.phaseId !== "string" || phase.phaseId.length === 0) {
			reasons.push("MALFORMED_PHASE_RESULT:missing-phase-id");
			continue;
		}
		const list = byId.get(phase.phaseId) ?? [];
		list.push(phase);
		byId.set(phase.phaseId, list);
	}
	const known = new Set<string>(SDT05_COMPOSED_PHASE_ROSTER);
	for (const id of byId.keys()) {
		if (id === SDT05_FINAL_PHASE_ID) {
			reasons.push(`USER_SUPPLIED_FINAL_VERDICT_REFUSED:${id}`);
			continue;
		}
		if (!known.has(id)) reasons.push(`UNKNOWN_PHASE:${id}`);
	}
	for (const id of SDT05_COMPOSED_PHASE_ROSTER) {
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
		const expectedExit = SDT05_PHASE_EXPECTED_EXIT[id as Sdt05ComposedPhaseId];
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
		finalPhaseId: SDT05_FINAL_PHASE_ID,
		status: reasons.length === 0 ? "PASS" : "FAIL",
		reasons,
		includedPhases: [...byId.keys()],
		requiredPhases: SDT05_COMPOSED_PHASE_ROSTER,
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
	readonly command: Sdt05Command;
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
	const command: Sdt05Command = {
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

/**
 * Frozen predecessor evidence roots whose `SHA256SUMS` manifests are checked
 * on their recorded path bases: an evidence-root-relative entry resolves under
 * the root, a repository-relative entry resolves against the repository root.
 */
export const SDT05_FROZEN_CUSTODY_ROOTS = [
	".factory/evidence/ACT-CLINEMM-SDT-05-DETERMINISTIC-EXACT-CONTENT-SEARCH-01",
	".factory/evidence/ACT-CLINEMM-SDT-05-C1-AUTHORITY-PHYSICAL-READ-BUDGET-AND-EXACT-CONTENT-CLOSURE-01",
	".factory/evidence/ACT-CLINEMM-SDT-05-C2-NATIVE-READ-ADMISSION-AND-FINAL-PUBLICATION-BOUNDARY-CLOSURE-01",
] as const;

export interface FrozenCustodyReport {
	readonly root: string;
	readonly entries: number;
	readonly manifestSha256: string | null;
	readonly failures: readonly string[];
}

export function verifyFrozenCustodyRoot(repoRoot: string, root: string): FrozenCustodyReport {
	const manifestPath = join(repoRoot, root, "SHA256SUMS");
	const failures: string[] = [];
	let text = "";
	try {
		text = readFileSync(manifestPath, "utf8");
	} catch {
		return {
			root,
			entries: 0,
			manifestSha256: null,
			failures: [`FROZEN_MANIFEST_UNREADABLE:${root}/SHA256SUMS`],
		};
	}
	const manifestSha256 = sha256(text);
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
	return { root, entries, manifestSha256, failures };
}

// ============================================================================
// REQUIRED SOURCE-INPUT ROSTER
// ============================================================================

export interface Sdt05SourceInputSpec {
	readonly path: string;
	readonly role: string;
}

/**
 * Whole-file required source-input roster: the five positive proof models and
 * executable correspondence harnesses, every named correspondence/witness test,
 * every isolated adverse (negative-control) runner, every oracle fixture, the
 * load-bearing production seams/config, the campaign + validator executable
 * source, the value-import closure, test resolution/alias configuration, and
 * the pinned toolchain/lock files. Digest drift on any entry refuses a stale
 * receipt.
 */
export const SDT05_HISTORICAL_SOURCE_INPUTS_154: readonly Sdt05SourceInputSpec[] = [
	// Positive proof models + executable correspondence harnesses (Dafny).
	{ path: "tools/formal-verification/verification/sdt05.exact-content-search.dfy", role: "dafny-model:parent" },
	{
		path: "tools/formal-verification/verification/sdt05c1.authority-read-budget-exact-content.dfy",
		role: "dafny-model:c1",
	},
	{
		path: "tools/formal-verification/verification/sdt05c1.correspondence-harness.dfy",
		role: "correspondence-harness:c1",
	},
	{
		path: "tools/formal-verification/verification/sdt05c2.native-read-and-publication-boundary.dfy",
		role: "dafny-model:c2",
	},
	{
		path: "tools/formal-verification/verification/sdt05c2.correspondence-harness.dfy",
		role: "correspondence-harness:c2",
	},
	// Campaign + typed validator executable source.
	{ path: "tools/formal-verification/verification/sdt05.composed.campaign.ts", role: "campaign-runner" },
	{ path: "tools/formal-verification/verification/sdt05.composed.campaign.test.ts", role: "campaign-test" },
	{ path: "tools/formal-verification/status/sdt05.composed.receipt.ts", role: "receipt-validator" },
	{ path: "tools/formal-verification/status/sdt05.composed.receipt.test.ts", role: "receipt-validator-test" },
	// Named correspondence + witness tests (production <-> model equality).
	{ path: "apps/vscode/src/sdk/sdt05.exact-content-search.correspondence.test.ts", role: "correspondence-test:parent" },
	{ path: "apps/vscode/src/sdk/sdt05.exact-content-search.witness.test.ts", role: "witness-test:parent" },
	{
		path: "apps/vscode/src/sdk/sdt05c1.authority-read-budget-exact-content.correspondence.test.ts",
		role: "correspondence-test:c1",
	},
	{
		path: "apps/vscode/src/sdk/sdt05c1.authority-read-budget-exact-content.witness.test.ts",
		role: "witness-test:c1",
	},
	{
		path: "apps/vscode/src/sdk/sdt05c2.native-read-and-publication-boundary.correspondence.test.ts",
		role: "correspondence-test:c2",
	},
	{
		path: "apps/vscode/src/sdk/sdt05c2.native-read-and-publication-boundary.witness.test.ts",
		role: "witness-test:c2",
	},
	// Executable oracle-harness drivers + value-import closure members.
	{ path: "apps/vscode/src/sdk/sdt05c1.correspondence-harness.ts", role: "oracle-harness:c1" },
	{ path: "apps/vscode/src/sdk/sdt05c2.correspondence-harness.ts", role: "oracle-harness:c2" },
	// Isolated adverse (negative-control) runners — nine semantic discriminators.
	{ path: "apps/vscode/src/sdk/sdt05.nc1.exhausted-fabrication.mutation.ts", role: "adverse-runner:parent" },
	{ path: "apps/vscode/src/sdk/sdt05.nc2.authority-loss.mutation.ts", role: "adverse-runner:parent" },
	{ path: "apps/vscode/src/sdk/sdt05.nc3.utf8-bytes-finalizer.mutation.ts", role: "adverse-runner:parent" },
	{ path: "apps/vscode/src/sdk/sdt05.nc4.literal-vs-regex.mutation.ts", role: "adverse-runner:parent" },
	{ path: "apps/vscode/src/sdk/sdt05c1.nc1.publication-authority.mutation.ts", role: "adverse-runner:c1" },
	{ path: "apps/vscode/src/sdk/sdt05c1.nc2.read-budget-admission.mutation.ts", role: "adverse-runner:c1" },
	{ path: "apps/vscode/src/sdk/sdt05c1.nc3.single-bom.mutation.ts", role: "adverse-runner:c1" },
	{ path: "apps/vscode/src/sdk/sdt05c2.ncA.read-admission.mutation.ts", role: "adverse-runner:c2" },
	{ path: "apps/vscode/src/sdk/sdt05c2.ncB.publication-gate.mutation.ts", role: "adverse-runner:c2" },
	// Frozen oracle-row fixtures (row bytes bound to the correspondence tests).
	{ path: "apps/vscode/src/sdk/__tests__/fixtures/sdt05.oracle-rows.txt", role: "oracle-fixture:parent" },
	{ path: "apps/vscode/src/sdk/__tests__/fixtures/sdt05c1.oracle-rows.txt", role: "oracle-fixture:c1" },
	{ path: "apps/vscode/src/sdk/__tests__/fixtures/sdt05c2.oracle-rows.txt", role: "oracle-fixture:c2" },
	// Load-bearing production seams executed by the tests (value-import closure).
	{ path: "apps/vscode/src/sdk/exact-content-search.ts", role: "production-seam:exact-content-search" },
	{
		path: "apps/vscode/src/sdk/exact-content-search-decision.ts",
		role: "production-seam:exact-content-search-decision",
	},
	{ path: "apps/vscode/src/sdk/glob-discovery-decision.ts", role: "production-seam:glob-discovery-decision" },
	{ path: "apps/vscode/src/sdk/repository-inspection.ts", role: "production-seam:repository-inspection" },
	{
		path: "apps/vscode/src/sdk/repository-inspection-tool.ts",
		role: "production-seam:repository-inspection-tool",
	},
	{
		path: "apps/vscode/src/sdk/git-history-inspection-decision.ts",
		role: "production-seam:git-history-inspection-decision",
	},
	{ path: "apps/vscode/src/sdk/git-history-inspection.ts", role: "production-seam:git-history-inspection" },
	// Conservatively discovered value-import closure of the shared SDK barrels
	// (@cline/shared|agents|llms|core). Closure membership only — these are
	// NOT independent formal theorems and are not claimed to be directly
	// exercised; they are the transitive value imports of the witness and
	// adverse entry points and of the load-bearing production seams.
	{ path: "sdk/packages/shared/src/agent.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/agents/bounded-objective.fixture.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/agents/bounded-objective.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/agents/completion-reminder.ts", role: "value-import:shared-sdk" },
	{
		path: "sdk/packages/shared/src/agents/execution-stagnation-decision-history.ts",
		role: "value-import:shared-sdk",
	},
	{
		path: "sdk/packages/shared/src/agents/execution-stagnation-decision-snapshot.ts",
		role: "value-import:shared-sdk",
	},
	{ path: "sdk/packages/shared/src/agents/execution-stagnation.fixture.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/agents/execution-stagnation.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/agents/index.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/agents/recovery/types.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/agents/types.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/connectors/events.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/connectors/platforms.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/dispose.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/extensions/contribution-registry.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/extensions/extension-hook-admission.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/extensions/plugin.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/feature-flags.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/hooks/events.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/hub.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/index.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/ai-sdk-format.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/cache-economics-accounting.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/gateway.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/media.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/model-info.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/model-options.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/model-tools.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/reasoning-effort.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/reasoning-options.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/reasoning-replay-eligibility.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/request-budget.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/requests.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/tokens.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/llms/tools.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/logging/logger.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/mcp.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/parse/error.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/parse/headers/utils.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/parse/json.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/parse/jwt.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/parse/object.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/parse/path.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/parse/shell.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/parse/string.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/parse/time.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/parse/zod.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/prompt/cline.ts", role: "value-import:shared-sdk" },
	{
		path: "sdk/packages/shared/src/prompt/experimental/scaffold-ablation.ts",
		role: "value-import:shared-sdk",
	},
	{ path: "sdk/packages/shared/src/prompt/format.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/prompt/system/act.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/prompt/system/index.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/prompt/system/plan.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/prompt/system/yolo.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/provider-auth.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/providers/defaults.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/providers/utils.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/remote-config/artifact-store.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/remote-config/blob-storage.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/remote-config/bundle.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/remote-config/constants.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/remote-config/index.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/remote-config/materializer.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/remote-config/paths.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/remote-config/runtime.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/remote-config/schema.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/remote-config/telemetry.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/rpc/index.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/rpc/runtime.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/rpc/team-progress.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/build-env.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/bun-embedded-path.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/cline-client-identity.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/cline-environment.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/compaction-shadow.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/compaction-token-evidence.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/host-helper-socket.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/hub-daemon-env.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/instruction-provenance.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/loopback-proxy-bypass.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/model-behavior-trace.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/model-wire-reasoning.ts", role: "value-import:shared-sdk" },
	{
		path: "sdk/packages/shared/src/runtime/myc-recall-provenance-metadata.ts",
		role: "value-import:shared-sdk",
	},
	{ path: "sdk/packages/shared/src/runtime/predictive-context-pressure.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/prefix-forensics-analyzer.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/prefix-forensics.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/runtime/windows-exe-path.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/services/telemetry-config.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/services/telemetry-selfcheck.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/services/telemetry.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/session/hook-context.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/session/index.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/session/records.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/session/runtime-config.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/session/workspace.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/storage/chat-workspace-paths.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/tasks.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/team/index.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/team/schema.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/team/types.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/tools/create.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/types/auth.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/types/index.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/types/vcr.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/ux-verifier.ts", role: "value-import:shared-sdk" },
	{ path: "sdk/packages/shared/src/vcr.ts", role: "value-import:shared-sdk" },
	// Production registration/policy config under incumbent aliases.
	{ path: "apps/vscode/src/sdk/vscode-runtime-builder.ts", role: "production-config:runtime-builder" },
	{ path: "apps/vscode/src/sdk/sdk-tool-policies.ts", role: "production-config:tool-policies" },
	// Test resolution / alias configuration (vitest + typescript setup).
	{ path: "apps/vscode/vitest.config.ts", role: "test-config:vitest" },
	{ path: "apps/vscode/src/test/vitest-setup.ts", role: "test-config:vitest-setup" },
	{ path: "apps/vscode/tsconfig.json", role: "test-config:extension-typescript" },
	{ path: "apps/vscode/package.json", role: "test-config:extension-manifest" },
	// Pinned toolchain + locks (the admitted formal-verification environment).
	{ path: "tools/formal-verification/flake.lock", role: "toolchain-lock" },
	{ path: "tools/formal-verification/flake.nix", role: "toolchain-pin" },
	{ path: "tools/formal-verification/package.json", role: "toolchain-manifest" },
	{ path: "tools/formal-verification/package-lock.json", role: "toolchain-dependency-lock" },
	{ path: "bun.lock", role: "workspace-dependency-lock" },
	{ path: "package.json", role: "workspace-manifest" },
];

/**
 * ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — the FRESH CURRENT source-input roster.
 *
 * It is DERIVED from the conserved historical canonical roster above plus the
 * ACTUAL closure paths the current source now requires, so there is exactly ONE
 * source-owned roster authority and no copied parallel list. It is the ONLY
 * roster a fresh candidate preparation, a fresh post-acceptance validation or
 * the current applicability axis may use.
 *
 * Denominator: 154 conserved historical paths + 2 genuinely new closure paths =
 * 156 unique required inputs. The two additions are real value-import closure
 * members discovered by the incumbent closure probe (132 discovered paths), not
 * a frozen-obsolete-required-closure reversal of sibling work.
 */
export const SDT05_COMPOSED_SOURCE_INPUTS: readonly Sdt05SourceInputSpec[] = [
	...SDT05_HISTORICAL_SOURCE_INPUTS_154,
	{
		path: "apps/vscode/src/sdk/workspace-read-composition-decision.ts",
		role: "value-import:extension-sdk",
	},
	{ path: "apps/vscode/src/sdk/workspace-read-composition.ts", role: "value-import:extension-sdk" },
];

/**
 * ACT-CLINEMM-CQ-06-C4-C3-C3 — STABLE HISTORICAL ROSTER IDENTITY for the derived
 * 156-path roster.
 *
 * The C3-C2-C3 accepted baseline was executed and accepted over the derived
 * 156-path set (154 conserved historical members + the 2 genuine value-import
 * closure members). That set is designated here as a stable historical roster
 * identity so its accepted fingerprint stays calculable after this act rebinds
 * the fresh write identity. It is a PURE ALIAS of the same source-owned derived
 * roster (`SDT05_COMPOSED_SOURCE_INPUTS`) — no copied list, so there remains
 * exactly ONE roster authority. The current roster derives from the same
 * conserved metadata. No 156→157 growth is justified at the observed HEAD.
 */
export const SDT05_HISTORICAL_SOURCE_INPUTS_156: readonly Sdt05SourceInputSpec[] =
	SDT05_COMPOSED_SOURCE_INPUTS;

/**
 * Source-owned HISTORICAL required-input path resolution.
 *
 * Resolved at call time from the conserved canonical historical roster — never
 * from a receipt field, caller argv/env or a merely-matching evidence root. An
 * unknown roster identity returns null so the caller refuses closed.
 */
export function resolveSdt05HistoricalRequiredInputPaths(
	rosterId: string,
): readonly string[] | null {
	if (rosterId === "SDT05_HISTORICAL_SOURCE_INPUTS_154") {
		return SDT05_HISTORICAL_SOURCE_INPUTS_154.map((spec) => spec.path);
	}
	if (rosterId === "SDT05_HISTORICAL_SOURCE_INPUTS_156") {
		return SDT05_HISTORICAL_SOURCE_INPUTS_156.map((spec) => spec.path);
	}
	return null;
}

/** Resolve the conserved historical roster for an authorized read context. */
export function resolveSdt05HistoricalRosterPaths(
	context: Sdt05AuthorizedHistoricalReadContext,
): readonly string[] | null {
	return resolveSdt05HistoricalRequiredInputPaths(context.historicalClosureRosterId);
}

/**
 * Completeness discriminator: every roster path must resolve to an existing
 * regular file and be unique. This is the cheap structural guard; freshness is
 * established by the digest measurement + before/after drift check.
 */
export function sdt05DescriptorSourceFailures(
	repoRoot: string,
	roster: readonly Sdt05SourceInputSpec[] = SDT05_COMPOSED_SOURCE_INPUTS,
): string[] {
	const failures: string[] = [];
	const seen = new Set<string>();
	for (const input of roster) {
		if (seen.has(input.path)) failures.push(`SDT05_SOURCE_INPUT_DUPLICATE:${input.path}`);
		seen.add(input.path);
		const abs = join(repoRoot, input.path);
		if (!existsSync(abs)) {
			failures.push(`SDT05_SOURCE_INPUT_MISSING:${input.path}`);
			continue;
		}
		if (!statSync(abs).isFile()) failures.push(`SDT05_SOURCE_INPUT_NOT_FILE:${input.path}`);
	}
	return failures;
}

/** Digests conserved from the source-qualified predecessor evidence. */
export const SDT05_CONSERVED_DIGEST_ANCHORS: Readonly<Record<string, string>> = {
	"tools/formal-verification/verification/sdt05.exact-content-search.dfy":
		"5f1233e1013b7e8d293b11f1b6768ea178be21a780e67517a22655a7cc6aba3a",
	"tools/formal-verification/verification/sdt05c1.authority-read-budget-exact-content.dfy":
		"e9acc91562b458639659dc95ba9ce2d3c66b57809f3bd328ae4597b03df8b679",
	"tools/formal-verification/verification/sdt05c1.correspondence-harness.dfy":
		"3d3ad91d27a69ca296d884e1043c5ce762c281cef3c10224b337108810080e77",
	"tools/formal-verification/verification/sdt05c2.native-read-and-publication-boundary.dfy":
		"3f8f837b634e7e15c99afe98fee00c126f1ffeadaa4f3a240095ae1bbaa2b362",
	"tools/formal-verification/verification/sdt05c2.correspondence-harness.dfy":
		"cdea82865410035a4326485e458168c2ca7d5579ecaecb416fa87620e606408d",
	"apps/vscode/src/sdk/__tests__/fixtures/sdt05.oracle-rows.txt":
		"2f89b94cd0c47cae9b14d297ba8bf97a3fa13f507b546034d43ef983d268e17c",
	"apps/vscode/src/sdk/__tests__/fixtures/sdt05c1.oracle-rows.txt":
		"31f5d567587c10ca8a22306d8474b75b1b5a8778de2ebe311b581637ddeff393",
	"apps/vscode/src/sdk/__tests__/fixtures/sdt05c2.oracle-rows.txt":
		"b61770fc563282c8182a5c2b1687dffffc33bda1f8cc8a4aa87676ec4d147f6e",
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
	readonly closureFingerprint: string;
}

export function measureSourceInputs(repoRoot: string): SourceMeasurement {
	const entries: MeasuredSourceInput[] = [];
	const failures: string[] = [];
	for (const spec of SDT05_COMPOSED_SOURCE_INPUTS) {
		const abs = join(repoRoot, spec.path);
		if (!existsSync(abs)) {
			failures.push(`SOURCE_INPUT_MISSING:${spec.path}`);
			entries.push({ path: spec.path, role: spec.role, sha256: null });
			continue;
		}
		try {
			const digest = sha256File(abs);
			entries.push({ path: spec.path, role: spec.role, sha256: digest });
			const anchor = SDT05_CONSERVED_DIGEST_ANCHORS[spec.path];
			if (anchor !== undefined && anchor !== digest) failures.push(`CONSERVED_DIGEST_DRIFT:${spec.path}`);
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

// ---- bounded value-import closure (SDT-05 witness + adverse entry points) --

const SDT05_CLOSURE_ENTRIES: readonly string[] = [
	"apps/vscode/src/sdk/sdt05.exact-content-search.correspondence.test.ts",
	"apps/vscode/src/sdk/sdt05.exact-content-search.witness.test.ts",
	"apps/vscode/src/sdk/sdt05c1.authority-read-budget-exact-content.correspondence.test.ts",
	"apps/vscode/src/sdk/sdt05c1.authority-read-budget-exact-content.witness.test.ts",
	"apps/vscode/src/sdk/sdt05c2.native-read-and-publication-boundary.correspondence.test.ts",
	"apps/vscode/src/sdk/sdt05c2.native-read-and-publication-boundary.witness.test.ts",
	"apps/vscode/src/sdk/sdt05c1.correspondence-harness.ts",
	"apps/vscode/src/sdk/sdt05c2.correspondence-harness.ts",
	"apps/vscode/src/sdk/sdt05.nc1.exhausted-fabrication.mutation.ts",
	"apps/vscode/src/sdk/sdt05.nc2.authority-loss.mutation.ts",
	"apps/vscode/src/sdk/sdt05.nc3.utf8-bytes-finalizer.mutation.ts",
	"apps/vscode/src/sdk/sdt05.nc4.literal-vs-regex.mutation.ts",
	"apps/vscode/src/sdk/sdt05c1.nc1.publication-authority.mutation.ts",
	"apps/vscode/src/sdk/sdt05c1.nc2.read-budget-admission.mutation.ts",
	"apps/vscode/src/sdk/sdt05c1.nc3.single-bom.mutation.ts",
	"apps/vscode/src/sdk/sdt05c2.ncA.read-admission.mutation.ts",
	"apps/vscode/src/sdk/sdt05c2.ncB.publication-gate.mutation.ts",
];

/** Vitest workspace alias map (@cline/shared|agents|llms|core) → source base. */
const SDT05_ALIAS_BASE: Readonly<Record<string, string>> = {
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
	for (const [pkg, base] of Object.entries(SDT05_ALIAS_BASE)) {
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

/** Deterministic local .ts value-import closure of the SDT-05 entry points. */
export function computeSdt05ValueImportClosure(repoRoot: string): readonly string[] {
	const seen = new Set<string>();
	const queue: string[] = [...SDT05_CLOSURE_ENTRIES];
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
export function sdt05ClosureCompletenessFailures(
	repoRoot: string,
	roster: readonly Sdt05SourceInputSpec[] = SDT05_COMPOSED_SOURCE_INPUTS,
): string[] {
	const failures: string[] = [];
	const rosterPaths = new Set(roster.map((spec) => spec.path));
	for (const rel of computeSdt05ValueImportClosure(repoRoot)) {
		if (!rosterPaths.has(rel)) failures.push(`SDT05_CLOSURE_ROSTER_INCOMPLETE:${rel}`);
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
	evidenceRoot: string = SDT05_COMPOSED_EVIDENCE_ROOT,
): { readonly ok: true; readonly abs: string; readonly rel: string } | { readonly ok: false; readonly reasons: readonly string[] } {
	const reasons: string[] = [];
	const normalizedRaw = outDirRaw.split(sep).join("/");
	if (normalizedRaw.split("/").includes("..")) reasons.push("OUT_DIR_CONTAINS_TRAVERSAL");
	const abs = isAbsolute(outDirRaw) ? resolve(outDirRaw) : resolve(repoRoot, outDirRaw);
	const rootAbs = join(repoRoot, evidenceRoot);
	if (!isInside(rootAbs, abs) || abs === rootAbs) reasons.push("OUT_DIR_OUTSIDE_ACT_OWNED_ROOT");
	if (!isInside(repoRoot, abs) || abs === repoRoot) reasons.push("OUT_DIR_OUTSIDE_REPOSITORY");
	for (const root of SDT05_FROZEN_CUSTODY_ROOTS) {
		if (isInside(join(repoRoot, root), abs)) reasons.push(`OUT_DIR_INSIDE_PROTECTED_ROOT:${root}`);
	}
	for (const root of SDT05_SEALED_EXECUTION_ROOTS) {
		if (isInside(join(repoRoot, root), abs)) reasons.push(`OUT_DIR_INSIDE_SEALED_ROOT:${root}`);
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
	if (existsSync(join(abs, SDT05_COMPOSED_RECEIPT_FILENAME))) reasons.push("STALE_RECEIPT_PRESENT_IN_OUT_DIR");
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

export interface TrackedBlobReport {
	readonly path: string;
	readonly blobSha256: string | null;
	readonly tracked: boolean;
}

/** Confirm each roster path is a regular TRACKED BLOB at the qualifying commit. */
export function verifyRosterTrackedAtRef(repoRoot: string, ref: string): string[] {
	const failures: string[] = [];
	for (const spec of SDT05_COMPOSED_SOURCE_INPUTS) {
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

function notExecutedResult(phaseId: Sdt05ComposedPhaseId, reason: string): Sdt05PhaseResult {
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

function phaseDir(ctx: CampaignContext, phaseId: Sdt05ComposedPhaseId): string {
	const dir = join(ctx.phasesDir, phaseId);
	mkdirSync(dir, { recursive: true });
	return dir;
}

function writeArtifact(
	ctx: CampaignContext,
	phaseId: Sdt05ComposedPhaseId,
	fileName: string,
	content: string,
): Sdt05Artifact {
	const dir = phaseDir(ctx, phaseId);
	const abs = join(dir, fileName);
	writeFileSync(abs, content);
	return { path: toPosixRelative(ctx.repoRoot, abs), sha256: sha256(content) };
}

function writeJsonArtifact(
	ctx: CampaignContext,
	phaseId: Sdt05ComposedPhaseId,
	fileName: string,
	value: unknown,
): Sdt05Artifact {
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
// PHASE 1 — MODEL_VERIFY_AUDIT (five proof/harness files)
// ============================================================================

interface ModelExpectation {
	readonly tag: string;
	readonly modelRel: string;
	readonly verified: number;
}

export const SDT05_MODEL_EXPECTATIONS: readonly ModelExpectation[] = [
	{
		tag: "parent",
		modelRel: "tools/formal-verification/verification/sdt05.exact-content-search.dfy",
		verified: 41,
	},
	{
		tag: "c1",
		modelRel: "tools/formal-verification/verification/sdt05c1.authority-read-budget-exact-content.dfy",
		verified: 51,
	},
	{
		tag: "c1-harness",
		modelRel: "tools/formal-verification/verification/sdt05c1.correspondence-harness.dfy",
		verified: 2,
	},
	{
		tag: "c2",
		modelRel: "tools/formal-verification/verification/sdt05c2.native-read-and-publication-boundary.dfy",
		verified: 25,
	},
	{
		tag: "c2-harness",
		modelRel: "tools/formal-verification/verification/sdt05c2.correspondence-harness.dfy",
		verified: 8,
	},
];

function runModelVerifyAuditPhase(ctx: CampaignContext): Sdt05PhaseResult {
	const phaseId: Sdt05ComposedPhaseId = "MODEL_VERIFY_AUDIT";
	const failures: string[] = [];
	const commands: Sdt05Command[] = [];
	const artifacts: Sdt05Artifact[] = [];
	const actualModels: Record<string, unknown> = {};
	const expectedModels: Record<string, unknown> = {};
	const dafnyBin = ctx.toolchain.dafny.path ?? "dafny";
	for (const spec of SDT05_MODEL_EXPECTATIONS) {
		const abs = join(ctx.repoRoot, spec.modelRel);
		const modelSha = sha256File(abs);
		expectedModels[spec.tag] = { model: spec.modelRel, sha256: modelSha, verified: spec.verified, errors: 0 };
		const verifyRun = runChild([dafnyBin, "verify", spec.modelRel], { cwd: ctx.repoRoot, timeoutMs: 2_400_000 });
		const verifyRec = recordCommand(verifyRun);
		commands.push(verifyRec.command);
		artifacts.push(writeArtifact(ctx, phaseId, `${spec.tag}.verify.log`, verifyRun.output));
		const auditRun = runChild([dafnyBin, "audit", spec.modelRel], { cwd: ctx.repoRoot, timeoutMs: 1_200_000 });
		const auditRec = recordCommand(auditRun);
		commands.push(auditRec.command);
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
// PHASE 2 — ORACLE_GENERATION (fresh dafny run --target:py rows vs fixtures)
// ============================================================================

interface OracleExpectation {
	readonly tag: string;
	readonly mainRel: string;
	readonly includeRels: readonly string[];
	readonly rowPrefix: string;
	readonly rowCount: number;
	readonly fixtureRel: string;
}

export const SDT05_ORACLE_EXPECTATIONS: readonly OracleExpectation[] = [
	{
		tag: "parent",
		mainRel: "tools/formal-verification/verification/sdt05.exact-content-search.dfy",
		includeRels: [],
		rowPrefix: "SDT05_ROW|",
		rowCount: 22,
		fixtureRel: "apps/vscode/src/sdk/__tests__/fixtures/sdt05.oracle-rows.txt",
	},
	{
		tag: "c1",
		mainRel: "tools/formal-verification/verification/sdt05c1.correspondence-harness.dfy",
		includeRels: [
			"tools/formal-verification/verification/sdt05c1.authority-read-budget-exact-content.dfy",
		],
		rowPrefix: "SDT05C1_ROW|",
		rowCount: 16,
		fixtureRel: "apps/vscode/src/sdk/__tests__/fixtures/sdt05c1.oracle-rows.txt",
	},
	{
		tag: "c2",
		mainRel: "tools/formal-verification/verification/sdt05c2.correspondence-harness.dfy",
		includeRels: [
			"tools/formal-verification/verification/sdt05c2.native-read-and-publication-boundary.dfy",
		],
		rowPrefix: "SDT05C2_",
		rowCount: 10,
		fixtureRel: "apps/vscode/src/sdk/__tests__/fixtures/sdt05c2.oracle-rows.txt",
	},
];

function extractRows(text: string, prefix: string): string[] {
	const rows: string[] = [];
	for (const rawLine of text.split("\n")) {
		const line = rawLine.trim();
		if (line.startsWith(prefix)) rows.push(line);
	}
	return rows;
}

function runOracleGenerationPhase(ctx: CampaignContext): Sdt05PhaseResult {
	const phaseId: Sdt05ComposedPhaseId = "ORACLE_GENERATION";
	const failures: string[] = [];
	const commands: Sdt05Command[] = [];
	const artifacts: Sdt05Artifact[] = [];
	const actualGroups: Record<string, unknown> = {};
	const expectedGroups: Record<string, unknown> = {};
	const dafnyBin = ctx.toolchain.dafny.path ?? "dafny";
	for (const spec of SDT05_ORACLE_EXPECTATIONS) {
		const fixtureAbs = join(ctx.repoRoot, spec.fixtureRel);
		const fixtureRows = extractRows(readFileSync(fixtureAbs, "utf8"), spec.rowPrefix);
		const fixtureSha = sha256File(fixtureAbs);
		expectedGroups[spec.tag] = {
			main: spec.mainRel,
			rowPrefix: spec.rowPrefix,
			rowCount: spec.rowCount,
			fixture: spec.fixtureRel,
			fixtureSha256: fixtureSha,
			fixtureRows: fixtureRows.length,
		};
		const tmp = mkdtempSync(join(tmpdir(), `sdt05-oracle-${spec.tag}-`));
		try {
			for (const rel of [spec.mainRel, ...spec.includeRels]) {
				const target = join(tmp, rel.slice(rel.lastIndexOf("/") + 1));
				copyFileSync(join(ctx.repoRoot, rel), target);
			}
			const mainBase = spec.mainRel.slice(spec.mainRel.lastIndexOf("/") + 1);
			const run = runChild([dafnyBin, "run", "--target:py", mainBase], {
				cwd: tmp,
				timeoutMs: 1_800_000,
			});
			const rec = recordCommand(run);
			commands.push(rec.command);
			artifacts.push(writeArtifact(ctx, phaseId, `${spec.tag}.log`, run.output));
			if (run.spawnFailed) failures.push(`ORACLE_SPAWN_FAILED:${spec.tag}`);
			if (run.timedOut) failures.push(`ORACLE_TIMED_OUT:${spec.tag}`);
			if (run.exit !== 0) failures.push(`ORACLE_NONZERO_EXIT:${spec.tag}:${String(run.exit)}`);
			const emitted = extractRows(run.stdout, spec.rowPrefix);
			artifacts.push(
				writeArtifact(ctx, phaseId, `${spec.tag}.rows.txt`, emitted.length === 0 ? "" : `${emitted.join("\n")}\n`),
			);
			if (emitted.length !== spec.rowCount) {
				failures.push(`ORACLE_ROW_COUNT:${spec.tag}:expected=${spec.rowCount}:observed=${emitted.length}`);
			}
			if (fixtureRows.length !== spec.rowCount) {
				failures.push(`ORACLE_FIXTURE_COUNT:${spec.tag}:${fixtureRows.length}`);
			}
			const duplicates = emitted.length - new Set(emitted.map((r) => r.split("|")[1] ?? r)).size;
			if (duplicates !== 0) failures.push(`ORACLE_DUPLICATE_ROWS:${spec.tag}:${duplicates}`);
			let mismatches = 0;
			let missing = 0;
			let extra = 0;
			const emittedMap = new Map<string, string>();
			for (const row of emitted) emittedMap.set(row.split("|")[1] ?? row, row);
			const fixtureMap = new Map<string, string>();
			for (const row of fixtureRows) fixtureMap.set(row.split("|")[1] ?? row, row);
			for (const [key, row] of fixtureMap) {
				const got = emittedMap.get(key);
				if (got === undefined) missing++;
				else if (got !== row) mismatches++;
			}
			for (const key of emittedMap.keys()) if (!fixtureMap.has(key)) extra++;
			if (missing !== 0) failures.push(`ORACLE_ROWS_MISSING:${spec.tag}:${missing}`);
			if (mismatches !== 0) failures.push(`ORACLE_ROWS_MISMATCH:${spec.tag}:${mismatches}`);
			if (extra !== 0) failures.push(`ORACLE_ROWS_EXTRA:${spec.tag}:${extra}`);
			actualGroups[spec.tag] = {
				rowPrefix: spec.rowPrefix,
				rows: emitted.length,
				rowsSha256: sha256(emitted.join("\n")),
				fixture: spec.fixtureRel,
				fixtureSha256: fixtureSha,
				fixtureRows: fixtureRows.length,
				missing,
				mismatches,
				extra,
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
		actual: { groups: actualGroups },
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// PHASE 3 — CORRESPONDENCE_WITNESS (six real test files, structured reports)
// ============================================================================

const VITEST_BIN_REL = "node_modules/vitest/vitest.mjs";
const EXTENSION_PACKAGE_REL = "apps/vscode";

export const SDT05_WITNESS_FILES: readonly string[] = [
	"src/sdk/sdt05.exact-content-search.correspondence.test.ts",
	"src/sdk/sdt05.exact-content-search.witness.test.ts",
	"src/sdk/sdt05c1.authority-read-budget-exact-content.correspondence.test.ts",
	"src/sdk/sdt05c1.authority-read-budget-exact-content.witness.test.ts",
	"src/sdk/sdt05c2.native-read-and-publication-boundary.correspondence.test.ts",
	"src/sdk/sdt05c2.native-read-and-publication-boundary.witness.test.ts",
];

export const SDT05_WITNESS_TOTAL = 123;

function runCorrespondenceWitnessPhase(ctx: CampaignContext): Sdt05PhaseResult {
	const phaseId: Sdt05ComposedPhaseId = "CORRESPONDENCE_WITNESS";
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
		...SDT05_WITNESS_FILES,
	];
	const run = runChild(argv, { cwd: packageAbs, timeoutMs: 1_200_000 });
	const rec = recordCommand(run);
	const artifacts: Sdt05Artifact[] = [writeArtifact(ctx, phaseId, "witness.log", run.output)];
	const failures: string[] = [];
	if (run.spawnFailed) failures.push("WITNESS_SPAWN_FAILED");
	if (run.timedOut) failures.push("WITNESS_TIMED_OUT");
	if (run.exit !== 0) failures.push(`WITNESS_NONZERO_EXIT:${String(run.exit)}`);
	let report: Record<string, unknown> | null = null;
	if (!existsSync(reportAbs)) failures.push("WITNESS_REPORT_MISSING");
	else {
		artifacts.unshift({ path: toPosixRelative(ctx.repoRoot, reportAbs), sha256: sha256File(reportAbs) });
		try {
			report = JSON.parse(readFileSync(reportAbs, "utf8")) as Record<string, unknown>;
		} catch {
			failures.push("WITNESS_REPORT_MALFORMED");
		}
	}
	const actualFiles: Array<Record<string, unknown>> = [];
	if (report !== null) {
		if (report.success !== true) failures.push("WITNESS_SUCCESS_NOT_TRUE");
		if (report.numFailedTests !== 0) failures.push(`WITNESS_FAILED_TESTS:${String(report.numFailedTests)}`);
		if (report.numPendingTests !== 0) failures.push(`WITNESS_PENDING_TESTS:${String(report.numPendingTests)}`);
		if (report.numTodoTests !== 0) failures.push(`WITNESS_TODO_TESTS:${String(report.numTodoTests)}`);
		if (report.numTotalTests !== SDT05_WITNESS_TOTAL) {
			failures.push(`WITNESS_TOTAL_TESTS:${String(report.numTotalTests)}`);
		}
		if (report.numPassedTests !== SDT05_WITNESS_TOTAL) {
			failures.push(`WITNESS_PASSED_TESTS:${String(report.numPassedTests)}`);
		}
		const startTime = report.startTime;
		if (typeof startTime !== "number" || startTime < ctx.invocationStartedAtMs - 5_000) {
			failures.push(`WITNESS_REPORT_NOT_FRESH:${String(startTime)}`);
		}
		const testResults = Array.isArray(report.testResults) ? (report.testResults as Array<Record<string, unknown>>) : null;
		if (testResults === null) failures.push("WITNESS_TEST_RESULTS_ABSENT");
		else {
			const expectedByRel = new Map(SDT05_WITNESS_FILES.map((rel) => [rel, SDT05_WITNESS_FILE_TITLES[rel] ?? []] as const));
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
			failures,
			status: failures.length === 0 ? "PASS" : "FAIL",
		}),
	);
	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		commands: [rec.command],
		executionCount: 1,
		expected: {
			totalTests: SDT05_WITNESS_TOTAL,
			allPassed: true,
			freshReport: true,
			files: SDT05_WITNESS_FILES.map((rel) => ({
				file: rel,
				namedTests: (SDT05_WITNESS_FILE_TITLES[rel] ?? []).length,
			})),
		},
		actual: {
			files: actualFiles,
			totalTests: report?.numTotalTests ?? null,
			passedTests: report?.numPassedTests ?? null,
			failedTests: report?.numFailedTests ?? null,
			pendingTests: report?.numPendingTests ?? null,
			startTime: report?.startTime ?? null,
			exit: run.exit,
		},
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// PHASE 4 — ADVERSE (nine isolated semantic negative controls)
// ============================================================================

interface AdverseExpectation {
	readonly id: string;
	readonly scriptName: string;
	readonly tag: string;
	readonly oracleMarker: string;
	readonly mutantMarker: string;
}

export const SDT05_ADVERSE_EXPECTATIONS: readonly AdverseExpectation[] = [
	{
		id: "parent-nc1-exhausted-fabrication",
		scriptName: "sdt05.nc1.exhausted-fabrication.mutation.ts",
		tag: "NC1",
		oracleMarker: "oracle=status=truncated|truncatedBy=read_error|emittedRows=0|exhausted=false",
		mutantMarker: "mutant=status=no_matches|truncatedBy=none|emittedRows=0|exhausted=false",
	},
	{
		id: "parent-nc2-authority-loss",
		scriptName: "sdt05.nc2.authority-loss.mutation.ts",
		tag: "NC2",
		oracleMarker: "oracle=status=refused|truncatedBy=none|emittedRows=0",
		mutantMarker: "mutant=status=complete|truncatedBy=none|emittedRows=1",
	},
	{
		id: "parent-nc3-utf8-bytes-finalizer",
		scriptName: "sdt05.nc3.utf8-bytes-finalizer.mutation.ts",
		tag: "NC3",
		oracleMarker: "oracle=bytesLeCap=true|rows=2",
		mutantMarker: "mutant=bytesLeCap=false|rows=3",
	},
	{
		id: "parent-nc4-literal-vs-regex",
		scriptName: "sdt05.nc4.literal-vs-regex.mutation.ts",
		tag: "NC4",
		oracleMarker: "oracle=lines=1",
		mutantMarker: "mutant=lines=1,2",
	},
	{
		id: "c1-nc1-publication-authority",
		scriptName: "sdt05c1.nc1.publication-authority.mutation.ts",
		tag: "NC-A",
		oracleMarker: "oracle=SDT05C1_ROW|f1-revoked-during-read|status=refused",
		mutantMarker: "mutant=SDT05C1_ROW|f1-revoked-during-read|status=complete",
	},
	{
		id: "c1-nc2-read-budget-admission",
		scriptName: "sdt05c1.nc2.read-budget-admission.mutation.ts",
		tag: "NC-B",
		oracleMarker:
			"oracle=SDT05C1_ROW|f2-aggregate-binds|status=truncated|truncatedBy=read_byte_budget|disclosed=0|readBytes=0|requested=1|",
		mutantMarker:
			"mutant=SDT05C1_ROW|f2-aggregate-binds|status=truncated|truncatedBy=read_byte_budget|disclosed=0|readBytes=0|requested=1048576|",
	},
	{
		id: "c1-nc3-single-bom",
		scriptName: "sdt05c1.nc3.single-bom.mutation.ts",
		tag: "NC-C",
		oracleMarker:
			"oracle=SDT05C1_ROW|f3-double-bom|status=complete|truncatedBy=none|disclosed=1|readBytes=13|requested=1048576|column=2|previewUnits=7",
		mutantMarker:
			"mutant=SDT05C1_ROW|f3-double-bom|status=complete|truncatedBy=none|disclosed=1|readBytes=13|requested=1048576|column=1|previewUnits=6",
	},
	{
		id: "c2-ncA-read-admission",
		scriptName: "sdt05c2.ncA.read-admission.mutation.ts",
		tag: "NC-A",
		oracleMarker:
			"oracle=SDT05C2_FA|fa-a4-short-chunk-then-loss|stop=authority|opens=1|reads=1|returned=3|charged=3|closed=1",
		mutantMarker:
			"mutant=SDT05C2_FA|fa-a4-short-chunk-then-loss|stop=authority|opens=1|reads=2|returned=7|charged=7|closed=1",
	},
	{
		id: "c2-ncB-publication-gate",
		scriptName: "sdt05c2.ncB.publication-gate.mutation.ts",
		tag: "NC-B",
		oracleMarker:
			"oracle=SDT05C2_FB|fb-revoked-post-kernel|status=refused|cause=none|disclosed=0|readBytes=0|column=0|previewUnits=0",
		mutantMarker:
			"mutant=SDT05C2_FB|fb-revoked-post-kernel|status=complete|cause=none|disclosed=1|readBytes=7|column=1|previewUnits=6",
	},
];

const ADVERSE_SDK_DIR = "apps/vscode/src/sdk";

function runAdversePhase(ctx: CampaignContext): Sdt05PhaseResult {
	const phaseId: Sdt05ComposedPhaseId = "ADVERSE";
	const failures: string[] = [];
	const commands: Sdt05Command[] = [];
	const artifacts: Sdt05Artifact[] = [];
	const observed: Array<Record<string, unknown>> = [];
	const sdkAbs = join(ctx.repoRoot, ADVERSE_SDK_DIR);
	const bunBin = ctx.toolchain.bun.path ?? "bun";
	for (const spec of SDT05_ADVERSE_EXPECTATIONS) {
		const scriptAbs = join(sdkAbs, spec.scriptName);
		const scriptSha = sha256File(scriptAbs);
		const run = runChild([bunBin, spec.scriptName], { cwd: sdkAbs, timeoutMs: 600_000 });
		const rec = recordCommand(run);
		commands.push(rec.command);
		artifacts.push(writeArtifact(ctx, phaseId, `${spec.id}.log`, `STDOUT:\n${run.stdout}\nSTDERR:\n${run.stderr}\n`));
		if (run.spawnFailed) failures.push(`ADVERSE_SPAWN_FAILED:${spec.id}`);
		if (run.timedOut) failures.push(`ADVERSE_TIMED_OUT:${spec.id}`);
		if (run.exit !== 1) failures.push(`ADVERSE_UNEXPECTED_EXIT:${spec.id}:${String(run.exit)}`);
		const mismatchLine = `CORRESPONDENCE_MISMATCH_DETECTED ${spec.tag} `;
		if (!run.stderr.includes(mismatchLine)) failures.push(`ADVERSE_NO_MISMATCH_MARKER:${spec.id}`);
		if (!run.stderr.includes(spec.oracleMarker)) failures.push(`ADVERSE_ORACLE_MARKER_ABSENT:${spec.id}`);
		if (!run.stderr.includes(spec.mutantMarker)) failures.push(`ADVERSE_MUTANT_MARKER_ABSENT:${spec.id}`);
		if (run.stdout.includes("NEGATIVE_CONTROL_NOT_DISCRIMINATING")) {
			failures.push(`ADVERSE_NOT_DISCRIMINATING:${spec.id}`);
		}
		if (/mutation anchor matched/.test(run.output)) failures.push(`ADVERSE_ANCHOR_ERROR:${spec.id}`);
		if (/Bun v\d/.test(run.stderr)) failures.push(`ADVERSE_UNEXPECTED_EXCEPTION:${spec.id}`);
		observed.push({
			id: spec.id,
			script: `${ADVERSE_SDK_DIR}/${spec.scriptName}`,
			scriptSha256: scriptSha,
			tag: spec.tag,
			exit: run.exit,
			mismatchMarker: run.stderr.includes(mismatchLine),
			oracleMarker: run.stderr.includes(spec.oracleMarker),
			mutantMarker: run.stderr.includes(spec.mutantMarker),
			timedOut: run.timedOut,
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
			controls: SDT05_ADVERSE_EXPECTATIONS.map((spec) => ({
				id: spec.id,
				tag: spec.tag,
				expectedExit: 1,
			})),
		},
		actual: { controls: observed },
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// EXACT WITNESS TITLE ROSTERS (123 tests; derived from the six committed files)
// ============================================================================

export const SDT05_WITNESS_FILE_TITLES: Readonly<Record<string, readonly string[]>> = {
	"src/sdk/sdt05.exact-content-search.correspondence.test.ts": [
		"oracle file has 22 rows and every vector name is present exactly once",
		"production relation matches the verified model row: complete-match",
		"production relation matches the verified model row: no-matches-exhausted",
		"production relation matches the verified model row: excluded-then-match",
		"production relation matches the verified model row: read-error",
		"production relation matches the verified model row: read-error-then-match",
		"production relation matches the verified model row: file-size-cut",
		"production relation matches the verified model row: file-size-then-match",
		"production relation matches the verified model row: read-byte-budget",
		"production relation matches the verified model row: file-budget",
		"production relation matches the verified model row: limit-cut",
		"production relation matches the verified model row: output-budget",
		"production relation matches the verified model row: output-budget-then-more",
		"production relation matches the verified model row: time-budget",
		"production relation matches the verified model row: cancelled",
		"production relation matches the verified model row: authority-loss",
		"production relation matches the verified model row: late-event-after-terminal",
		"production relation matches the verified model row: scan-budget",
		"production relation matches the verified model row: queue-budget",
		"production relation matches the verified model row: entry-budget",
		"production relation matches the verified model row: multi-match-complete",
		"production relation matches the verified model row: post-exhaustion-ignored",
		"production relation matches the verified model row: enum-error",
		"denominator: missing / duplicate / extra / mismatch are all zero",
		"covers every frozen terminal status and truncation cause",
		"comparator self-test: detects a MISMATCH row",
		"comparator self-test: detects a MISSING row",
		"comparator self-test: detects an EXTRA oracle row",
		"comparator self-test: detects a DUPLICATE vector name",
	],
	"src/sdk/sdt05.exact-content-search.witness.test.ts": [
		"finds an ordinary keyword, one row per matching line, deterministic order",
		"treats regex metacharacters and backslashes as EXACT literals",
		"is case-sensitive and does not fold",
		"supports LF, CRLF and a final line without trailing newline; reports UTF-16 columns",
		"counts one row per matching line even with repeated occurrences",
		"rejects an empty/NUL/newline literal and unknown fields BEFORE any I/O",
		"restricts to a selected directory and a reused glob relative to that directory",
		"never reads or discloses a protected path; it is a declared exclusion, not a failure",
		"fails closed when authority is unavailable (no partial disclosure)",
		"refuses an out-of-root directory and never traverses",
		"never follows or discloses a symbolic link",
		"reports no_matches ONLY after an observed exhausted traversal",
		"an oversize eligible file is an explicit truncated cause, never silent no_matches",
		"a read error is an explicit truncated cause, never no_matches",
		"a directory enumeration error is an explicit truncated cause",
		"a match limit yields a bounded partial (truncatedBy=limit), preserving the prefix",
		"a non-text (NUL) file is a declared exclusion counted in skippedNonTextCount",
		"closes every opened directory handle on completion",
		"a pre-aborted signal cancels before any traversal (no I/O, no disclosure)",
		"a cancellation observed AFTER an awaited EOF returns no matches and no success",
		"a monotonic deadline cut yields truncatedBy=time_budget, not no_matches",
		"enforces the aggregate read-byte budget as truncatedBy=read_byte_budget",
		"enforces the opened-file budget as truncatedBy=file_budget",
		"refuses an inadmissible output cap BEFORE any work",
		"finalizer bounds EVERY outcome to the UTF-8 byte cap (exact-fit keeps rows; one-over drops whole rows)",
		"trimming the last row NEVER relabels an emptied result no_matches",
		"an infeasible (below-floor) cap returns the smallest legal envelope",
	],
	"src/sdk/sdt05c1.authority-read-budget-exact-content.correspondence.test.ts": [
		"executed oracle file has 16 rows, one per frozen vector id",
		"production row equals the verified model row: f1-valid-control",
		"production row equals the verified model row: f1-revoked-during-read",
		"production row equals the verified model row: f1-queued-dir-denied",
		"production row equals the verified model row: f1-earlier-row-withheld",
		"production row equals the verified model row: f2-aggregate-binds",
		"production row equals the verified model row: f2-exact-fit",
		"production row equals the verified model row: f2-zero-remaining",
		"production row equals the verified model row: f2-partial-error-charge",
		"production row equals the verified model row: f2-per-file-binds",
		"production row equals the verified model row: f3-double-bom",
		"production row equals the verified model row: f3-single-bom",
		"production row equals the verified model row: f3-lone-cr-eof",
		"production row equals the verified model row: f3-crlf-interior-cr",
		"production row equals the verified model row: f3-utf16-supplementary",
		"production row equals the verified model row: f4-no-matches-exhausted",
		"production row equals the verified model row: f4-cancel-mid-read",
		"denominator: missing / duplicate / extra / mismatch are all zero",
		"covers every frozen status and every C1 truncation cause",
		"comparator self-test: detects a MISMATCH row",
		"comparator self-test: detects a MISSING row",
		"comparator self-test: detects an EXTRA oracle row",
		"comparator self-test: detects a DUPLICATE vector name",
	],
	"src/sdk/sdt05c1.authority-read-budget-exact-content.witness.test.ts": [
		"positive control: a live bound authority discloses the single matching row",
		"RED: authority revoked during the awaited file read discloses NO row",
		"RED: path authority going unavailable during the awaited read discloses NO row",
		"RED: a NEWLY denied path at use is a fail-closed refusal, not a silent exclusion",
		"RED: an earlier accepted match is WITHHELD when authority is lost while a later file is read",
		"RED: authority loss while the scan is internally truncated still suppresses every row",
		"RED: authority loss dominates a simultaneous cancellation",
		"RED: a QUEUED directory is rechecked before it is opened",
		"control: an initially protected path stays an intentional exclusion",
		"RED: aggregate remaining < per-file cap binds the ACTUAL native read request",
		"RED: a partial physical read from a failed chunk is charged, not zeroed",
		"RED: a cap exactly sufficient for the whole file narrows the request and completes",
		"RED: zero remaining allowance never reads a nonempty file and never claims exhaustion",
		"control: a non-text file charges exactly the bytes it consumed",
		"control: the per-file cap still reports file_size_budget when it is the binding ceiling",
		"RED: exactly ONE leading byte-order mark is removed; a second stays content",
		"control: a single leading BOM is an encoding marker (column 1)",
		"control: a non-leading U+FEFF is conserved verbatim",
		"RED: a lone CR at EOF is TEXT and is retained in the preview",
		"RED: a CRLF terminator is stripped while an interior lone CR is retained",
	],
	"src/sdk/sdt05c2.native-read-and-publication-boundary.correspondence.test.ts": [
		"executed oracle file has 10 rows, one per frozen vector id",
		"production row equals the verified model row: fa-valid-control",
		"production row equals the verified model row: fa-a1-loss-after-lstat",
		"production row equals the verified model row: fa-a2-loss-after-descriptor-stat",
		"production row equals the verified model row: fa-a3-cancel-after-descriptor-stat",
		"production row equals the verified model row: fa-a4-short-chunk-then-loss",
		"production row equals the verified model row: fb-valid-control",
		"production row equals the verified model row: fb-revoked-post-kernel",
		"production row equals the verified model row: fb-changed-binding",
		"production row equals the verified model row: fb-path-denied-same-epoch",
		"production row equals the verified model row: fb-partial-candidate-revoked",
		"denominator: missing / duplicate / extra / mismatch are all zero",
		"covers both C2 theorem families and every stop/status discriminator",
		"comparator self-test: detects a MISMATCH row",
		"comparator self-test: detects a MISSING row",
		"comparator self-test: detects an EXTRA oracle row",
		"comparator self-test: detects a DUPLICATE vector name",
	],
	"src/sdk/sdt05c2.native-read-and-publication-boundary.witness.test.ts": [
		"positive control: valid bound authority reads exactly the test bytes once and closes the handle",
		"RED A1: authority revoked during the awaited lstat admits NO open and NO content read",
		"RED A2: authority revoked at the descriptor stat admits NO content read",
		"RED A3: cancellation during the descriptor stat admits NO content read",
		"RED A4: a short first chunk followed by authority loss charges the transferred bytes and dispatches NO next chunk",
		"positive control: valid bound authority conserves candidate, preview and performs no extra file read",
		"RED B1: authority revoked between the kernel decision and the outer await continuation suppresses ALL rows",
	],
};

export const SDT05_WITNESS_TITLE_TOTAL = 123;

// ============================================================================
// PHASE REGISTRY + RUNNER
// ============================================================================

type PhaseAdapter = (ctx: CampaignContext) => Sdt05PhaseResult;

const PHASE_ADAPTERS: Readonly<Record<Sdt05ComposedPhaseId, PhaseAdapter>> = {
	MODEL_VERIFY_AUDIT: runModelVerifyAuditPhase,
	ORACLE_GENERATION: runOracleGenerationPhase,
	CORRESPONDENCE_WITNESS: runCorrespondenceWitnessPhase,
	ADVERSE: runAdversePhase,
};

const RUNNER_REL_PATH = "tools/formal-verification/verification/sdt05.composed.campaign.ts";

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
			stderr: `SDT05 composed campaign: invalid invocation\n${parsed.errors.map((e) => `  ${e}`).join("\n")}\n`,
		};
	}
	const identity = resolveSdt05CampaignIdentity();
	if (!identity.ok) {
		return {
			exitCode: 2,
			receiptPath: null,
			receipt: null,
			stdout: "",
			stderr: `SDT05 composed campaign: execution identity refused\n${identity.reasons.map((r) => `  ${r}`).join("\n")}\n`,
		};
	}
	const confined = resolveConfinedOutputDir(repoRoot, parsed.outDir, identity.evidenceRoot);
	if (!confined.ok) {
		return {
			exitCode: 2,
			receiptPath: null,
			receipt: null,
			stdout: "",
			stderr: `SDT05 composed campaign: output directory refused\n${confined.reasons.map((r) => `  ${r}`).join("\n")}\n`,
		};
	}
	const startedAt = isoNow();
	const startedAtMs = Date.now();
	const invocationId = `sdt05-composed-${startedAtMs}-${sha256(`${startedAt}:${parsed.ref}:${confined.rel}`).slice(0, 12)}`;
	const outDirAbs = confined.abs;
	const phasesDir = join(outDirAbs, "phases");
	mkdirSync(phasesDir, { recursive: true });

	const toolProbe = probeToolchain();
	const sourceBefore = measureSourceInputs(repoRoot);
	const gitBefore = checkGitSubject(repoRoot, parsed.ref, confined.rel);
	const custodyBefore = SDT05_FROZEN_CUSTODY_ROOTS.map((root) => verifyFrozenCustodyRoot(repoRoot, root));
	const closureFailures = sdt05ClosureCompletenessFailures(repoRoot);
	const trackedFailures = parsed.ref !== null ? verifyRosterTrackedAtRef(repoRoot, parsed.ref) : [];
	const preflightFailures = [
		...gitBefore.failures,
		...custodyBefore.flatMap((report) => report.failures),
		...toolProbe.failures,
		...sourceBefore.failures,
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
	};
	const phases: Sdt05PhaseResult[] = [];
	if (preflightFailures.length > 0) {
		for (const phaseId of SDT05_COMPOSED_PHASE_ROSTER) {
			phases.push(notExecutedResult(phaseId, "PRECONDITION_REFUSED"));
		}
	} else {
		for (const phaseId of SDT05_COMPOSED_PHASE_ROSTER) {
			phases.push(PHASE_ADAPTERS[phaseId](ctx));
		}
	}

	const sourceAfter = measureSourceInputs(repoRoot);
	const sourceDrift = diffSourceMeasurements(sourceBefore.entries, sourceAfter.entries);
	const gitAfter = checkGitSubject(repoRoot, parsed.ref, confined.rel);
	const custodyAfter = SDT05_FROZEN_CUSTODY_ROOTS.map((root) => verifyFrozenCustodyRoot(repoRoot, root));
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
		schema: SDT05_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: SDT05_COMPOSED_ACT_ID,
		campaignDefinitionAct: SDT05_COMPOSED_ACT_ID,
		executionOwnerAct: identity.executionOwnerAct,
		subject: { id: SDT05_COMPOSED_SUBJECT_ID, scope: SDT05_COMPOSED_SCOPE },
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
			manifestSha256: report.manifestSha256,
			failures: report.failures,
		})),
		sourceInputs: {
			before: sourceBefore.entries,
			after: sourceAfter.entries,
			drift: sourceDrift,
			failures: sourceBefore.failures,
			closureFingerprintBefore: sourceBefore.closureFingerprint,
			closureFingerprintAfter: sourceAfter.closureFingerprint,
			closureRoster: SDT05_COMPOSED_SOURCE_INPUTS.map((spec) => spec.path),
		},
		phases,
		finalComposedQualification: {
			phaseId: SDT05_FINAL_PHASE_ID,
			status: composedPass ? "PASS" : "FAIL",
			suppliedByUser: false,
			derivedFrom: [...SDT05_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...SDT05_COMPOSED_PHASE_ROSTER],
			includedPhases: aggregation.includedPhases,
			reasons: verdictReasons,
		},
		preflightFailures,
		verdict: composedPass ? "COMPOSED_PASS" : "CAMPAIGN_REFUSED",
		evidenceLabel: "SYNTHETIC_REAL",
		productionRuntimeDelta: "NONE",
		acceptedCurrentClaimed: false,
	};

	const receiptPath = join(outDirAbs, SDT05_COMPOSED_RECEIPT_FILENAME);
	writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);

	const finalRecord = receipt.finalComposedQualification as Record<string, unknown>;
	const summaryLines = [
		`SDT05 composed campaign invocation=${invocationId}`,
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
