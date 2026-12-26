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
import { accessSync, constants, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
// ACT-CLINEMM-ESPC-03-C1-C14 — W1: measured R23 apps/vscode witness input
// closure (318 tracked paths), extracted from the authoritative C13 inventory.
import { R23_MEASURED_TRACKED_CLOSURE } from "./espc02c1.r23-measured-closure.ts";
import {
	R23_GENERATED_PROTO_PATHS,
	R23_ZOD_DEPENDENCY_PATHS,
} from "./espc02c1.r23-measured-closure.ts";
// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): the receiver and the focused controls
// consume the declared generated-protobuf and installed-Zod rosters through this
// module, so they are re-exported here (never re-declared).
export { R23_GENERATED_PROTO_PATHS, R23_ZOD_DEPENDENCY_PATHS };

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
/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C2 — the campaign DEFINITION act (the historical
 * receipt-authoring authority) is distinct from the act that EXECUTES a fresh
 * invocation and publishes/accepts its result. The definition identity is
 * conserved verbatim; a new execution never forges it.
 */
/**
 * ACT-CLINEMM-ESPC-03-C1-C14 — the execution owner is rebound from the
 * CQ-06-C2-C2-C2-C2-C1-C1 selective-route act to THIS act. The campaign
 * DEFINITION identity (`ESPC02_COMPOSED_ACT_ID`) and the predecessor evidence
 * root (`ESPC02_PREDECESSOR_EVIDENCE_ROOT`) are conserved verbatim: the
 * historical receipt stays refused under its original identity and is never
 * promoted, and this constant names only the act authorized to EXECUTE and
 * publish a fresh qualification.
 */
export const ESPC02_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-ESPC-03-C1-C14-C2-EXACT-OCCURRENCE-AND-POST-INTEGRATION-CQ-RENEWAL-01" as const;

/**
 * ACT-CLINEMM-ESPC-03-C1-C14-C2 — the C14 ESPC execution owner is now a
 * CONSERVED HISTORICAL identity. It named the act that executed and accepted
 * the incumbent accepted baseline; it is never the executing act again, and its
 * accepted bytes are read under their own exact tuple (below).
 */
export const ESPC02_C14_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01" as const;

/** The C14 ACT-owned evidence root — READ-ONLY historical custody. */
export const ESPC02_C14_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01" as const;

/**
 * The FRESH ACT-owned ESPC evidence root for this act — the ONLY admitted ESPC
 * write destination. Every older ESPC root (the C14 root above and the C1-C1
 * predecessor root) is READ-ONLY historical custody: this act writes only
 * inside its own root and never inside an older one.
 */
export const ESPC02_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-C2-EXACT-OCCURRENCE-AND-POST-INTEGRATION-CQ-RENEWAL-01" as const;

/** Historical ESPC execution owner — conserved, never the executing act. */
export const ESPC02_PREDECESSOR_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1-C1-ESPC-SELECTIVE-ROUTE-AND-ACCEPTED-CURRENT-CLOSURE-01" as const;

/**
 * ACT-CLINEMM-ESPC-03-C1-C14-C2 — the AUTHORIZED HISTORICAL READ CONTEXTS for the
 * ESPC-02 composed-proof family.
 *
 * A rebinding of the fresh execution owner must not reinterpret an incumbent
 * ACCEPTED baseline under the NEW write identity: the C14 accepted bytes were
 * executed and accepted by the C14 act, and they are read (validated) ONLY under
 * their own exact tuple — the acceptance id, the accepting act, that act's own
 * confined evidence root, and the exact bound execution commit/tree. A receipt
 * that claims a different tuple, a different root, or a different execution
 * subject does NOT match and is refused; it never falls back to the fresh
 * identity. A read context is READ authority only: it never authorizes a write,
 * and it never admits an arbitrary or unknown receipt.
 *
 * This is the same exact-tuple mechanism the SDT-02 / SDT-05 composed families
 * already use (SDT05_AUTHORIZED_HISTORICAL_READ_CONTEXTS).
 */
export interface Espc02AuthorizedHistoricalReadContext {
	readonly acceptanceId: string;
	readonly executionOwnerAct: string;
	readonly evidenceRoot: string;
	readonly qualifiedSubjectCommit: string;
	readonly qualifiedSubjectTree: string;
}

export const ESPC02_AUTHORIZED_HISTORICAL_READ_CONTEXTS: readonly Espc02AuthorizedHistoricalReadContext[] =
	[
		{
			// The measured incumbent accepted ESPC-02 baseline (C14). Its receipt
			// root is the C14 ACT-owned evidence root; its execution subject is the
			// C14 qualified commit/tree. It stays a valid STALE baseline after this
			// act rebinds the fresh owner, and it is never usable as a fresh C2
			// receipt.
			acceptanceId: "ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-32773f95ab24",
			executionOwnerAct: ESPC02_C14_EXECUTION_OWNER_ACT_ID,
			evidenceRoot: ESPC02_C14_EVIDENCE_ROOT,
			qualifiedSubjectCommit: "2f8630b0ae9c13f5810eaee50cbb971b7cf591a6",
			qualifiedSubjectTree: "4a483559c7cea61b40c5fdda7439e236b21324a4",
		},
	];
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
	/** Every child command actually executed for a multi-command stage. */
	readonly commands?: readonly ComposedCommand[];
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
		for (const [index, command] of (phase.commands ?? []).entries()) {
			if (command.exit !== 0) {
				reasons.push(`PHASE_COMMAND_NONZERO_EXIT:${id}:${index}:${String(command.exit)}`);
			}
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
export const ESPC02_PREDECESSOR_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01" as const;

export const ESPC02_FROZEN_CUSTODY_ROOTS = [
	".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01",
	".factory/evidence/ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01",
	".factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-C1-ESPC-ENROLLMENT-AND-GUARD-CLOSURE-01",
	// ACT-CLINEMM-CQ-06-C2-C2-C2-C2: the predecessor executable-campaign evidence
	// root is PRESERVED historical execution evidence. Its bytes are conserved and
	// it is never a publication/overwrite destination.
	ESPC02_PREDECESSOR_EVIDENCE_ROOT,
] as const;

/**
 * ACT-CLINEMM-ESPC-03-C1-C4 — H1: exact original Git commit anchor for each
 * protected predecessor manifest root. These are historical byte anchors, not
 * ancestry floors: a predecessor's manifest rows describe the HISTORICAL subject
 * it qualified. A legitimate successor may change current source at an
 * explicitly superseded path; it may NOT rewrite the historical object or
 * pretend the successor bytes are the historical bytes.
 */
export const ESPC02_HISTORICAL_CUSTODY_COMMITS: Readonly<Record<string, string>> = {
	".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01":
		"61fcbd07b356af5c4c35aec3c4d62d723c100bf9",
	".factory/evidence/ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01":
		"f13a3aa8c66dcc63a98a368ec58f0a34d1d2da5d",
	".factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-C1-ESPC-ENROLLMENT-AND-GUARD-CLOSURE-01":
		"975e2bc3f6002bc6a56a40b29b3e4911d29759a5",
	".factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01":
		"7c9c0ecc25acd467dfbe27a5f618e22b0b74ee1e",
};

/** Read-only Git blob lookup at an exact commit. Never mutates the worktree. */
function readGitBlob(repoRoot: string, commit: string, path: string): { type: string | null; content: string | null } {
	const typeRun = git(repoRoot, ["cat-file", "-t", `${commit}:${path}`]);
	if (typeRun.exit !== 0) return { type: null, content: null };
	const type = typeRun.out.trim();
	const contentRun = git(repoRoot, ["cat-file", "-p", `${commit}:${path}`]);
	if (contentRun.exit !== 0) return { type, content: null };
	return { type, content: contentRun.out };
}

/** Reject absolute, traversal, backslash-escaped or non-canonical manifest rows. */
export function isCanonicalManifestRowPath(recorded: string): boolean {
	if (recorded.length === 0) return false;
	if (recorded.includes("\\")) return false;
	if (recorded.startsWith("/")) return false;
	if (/^[A-Za-z]:/.test(recorded)) return false;
	const segments = recorded.split("/");
	return !segments.some((segment) => segment === "" || segment === "." || segment === "..");
}

export interface FrozenCustodyReport {
	readonly root: string;
	readonly entries: number;
	readonly failures: readonly string[];
}

/**
 * ACT-CLINEMM-ESPC-03-C1-C4 — verify one protected predecessor manifest root
 * under the SEPARATED custody contract:
 *
 *  H2 (frozen historical evidence): CURRENT manifest bytes must equal the
 *     ORIGINAL manifest bytes committed at the root's anchor commit; every
 *     evidence-local member (and any repo-relative `.factory/evidence/...` row)
 *     must retain its recorded digest in the current worktree.
 *
 *  H1 (historical referenced source/models/tests): each row resolves on an
 *     EXPLICIT path base from the HISTORICAL committed tree (evidence-root
 *     relative when that tree has `<root>/<recorded>`, otherwise repository
 *     relative) and its HISTORICAL digest is checked against the original
 *     regular Git blob at the anchor commit. A changed current successor source
 *     therefore cannot rewrite historical identity and a missing original blob
 *     is a failure, never a silent fallback to current bytes.
 */
export function verifyFrozenCustodyManifest(
	repoRoot: string,
	root: string,
	anchorCommit: string,
	text: string,
): FrozenCustodyReport {
	const failures: string[] = [];
	const histManifest = readGitBlob(repoRoot, anchorCommit, `${root}/SHA256SUMS`);
	if (histManifest.type !== "blob" || histManifest.content === null) {
		failures.push(`FROZEN_HISTORICAL_MANIFEST_ABSENT:${root}@${anchorCommit}`);
	} else if (histManifest.content !== text) {
		failures.push(`FROZEN_MANIFEST_HISTORICAL_DRIFT:${root}`);
	}
	let entries = 0;
	const seen = new Set<string>();
	for (const rawLine of text.split("\n")) {
		const line = rawLine.trim();
		if (line.length === 0) continue;
		const sepIndex = line.indexOf("  ");
		if (sepIndex <= 0) {
			failures.push(`FROZEN_MANIFEST_MALFORMED_LINE:${root}`);
			continue;
		}
		const expected = line.slice(0, sepIndex);
		if (!/^[0-9a-f]{64}$/.test(expected)) {
			failures.push(`FROZEN_MANIFEST_MALFORMED_DIGEST:${root}`);
			continue;
		}
		const recorded = line.slice(sepIndex + 2).trim();
		entries++;
		if (!isCanonicalManifestRowPath(recorded)) {
			failures.push(`FROZEN_MANIFEST_ROW_PATH_REFUSED:${root}:${recorded}`);
			continue;
		}
		if (seen.has(recorded)) {
			failures.push(`FROZEN_MANIFEST_ROW_DUPLICATE:${root}:${recorded}`);
			continue;
		}
		seen.add(recorded);

		const underRootBlob = readGitBlob(repoRoot, anchorCommit, `${root}/${recorded}`);
		const underRepoBlob = readGitBlob(repoRoot, anchorCommit, recorded);
		const rootIsBlob = underRootBlob.type === "blob" && underRootBlob.content !== null;
		const repoIsBlob = underRepoBlob.type === "blob" && underRepoBlob.content !== null;
		if (rootIsBlob && repoIsBlob) {
			failures.push(`FROZEN_MANIFEST_ROW_PATH_AMBIGUOUS:${root}:${recorded}`);
			continue;
		}
		let historicalBlob: string;
		let evidenceLocal: boolean;
		if (rootIsBlob) {
			historicalBlob = underRootBlob.content as string;
			evidenceLocal = true;
		} else if (repoIsBlob) {
			historicalBlob = underRepoBlob.content as string;
			evidenceLocal = false;
		} else {
			failures.push(`FROZEN_HISTORICAL_BLOB_ABSENT:${root}:${recorded}@${anchorCommit}`);
			continue;
		}
		// H1: historical digest at the original object.
		if (sha256(historicalBlob) !== expected) {
			failures.push(`FROZEN_ENTRY_DIGEST_MISMATCH:${root}:${recorded}`);
			continue;
		}
		// H2: frozen evidence current-byte conservation.
		const currentAbs = evidenceLocal ? join(repoRoot, root, recorded) : join(repoRoot, recorded);
		const frozenEvidencePath = evidenceLocal || recorded.startsWith(".factory/evidence/");
		if (frozenEvidencePath) {
			if (!existsSync(currentAbs)) {
				failures.push(`FROZEN_ENTRY_MISSING:${root}:${recorded}`);
				continue;
			}
			let actual: string;
			try {
				actual = sha256File(currentAbs);
			} catch {
				failures.push(`FROZEN_ENTRY_UNREADABLE:${root}:${recorded}`);
				continue;
			}
			if (actual !== expected) failures.push(`FROZEN_ENTRY_DIGEST_MISMATCH:${root}:${recorded}`);
		}
		// A repository-relative source/model/test row is a HISTORICAL binding:
		// current successor bytes are bound independently by the C1 current input
		// closure (measured digests == qualifying-commit Git blobs).
	}
	return { root, entries, failures };
}

export function verifyFrozenCustodyRoot(repoRoot: string, root: string): FrozenCustodyReport {
	const manifestPath = join(repoRoot, root, "SHA256SUMS");
	let text = "";
	try {
		text = readFileSync(manifestPath, "utf8");
	} catch {
		return { root, entries: 0, failures: [`FROZEN_MANIFEST_UNREADABLE:${root}/SHA256SUMS`] };
	}
	const anchorCommit = ESPC02_HISTORICAL_CUSTODY_COMMITS[root];
	if (anchorCommit === undefined) {
		return { root, entries: 0, failures: [`FROZEN_HISTORICAL_COMMIT_UNPINNED:${root}`] };
	}
	return verifyFrozenCustodyManifest(repoRoot, root, anchorCommit, text);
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
const ESPC02_COMPOSED_SOURCE_INPUTS_BASE: readonly SourceInputSpec[] = [
	{ path: "tools/formal-verification/verification/espc02.epistemic-progress-authority.dfy", role: "dafny-model:parent" },
	{ path: "tools/formal-verification/verification/espc02c1.bounded-observation-history.dfy", role: "dafny-model:f02" },
	{ path: "tools/formal-verification/verification/espc02c1.terminal-absorption.dfy", role: "dafny-model:f08" },
	{ path: "tools/formal-verification/verification/espc02c1.f02-correspondence.ts", role: "correspondence-harness:f02" },
	{ path: "tools/formal-verification/verification/espc02.parent-correspondence.ts", role: "correspondence-harness:parent-extracted" },
	{ path: "tools/formal-verification/verification/espc02c1.t-correspondence.current.ts", role: "correspondence-harness:f08-fresh" },
	{ path: "tools/formal-verification/verification/espc02.parent-mutants.ts", role: "adverse-runner:parent-extracted" },
	{ path: "tools/formal-verification/verification/espc02c1.mutants.ts", role: "adverse-runner:child" },
	{ path: "tools/formal-verification/verification/vtk_rid.mutation-classifier.ts", role: "verifier-diagnostic-classifier" },
	{ path: "tools/formal-verification/verification/espc02.composed.campaign.ts", role: "campaign-runner" },
	{
		path: ".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01/w4-correspondence.ts",
		role: "frozen-parent-correspondence-harness",
	},
	{
		path: ".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01/w3-dafny-mutants.ts",
		role: "frozen-parent-mutant-runner",
	},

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
	// ACT-CLINEMM-CQ-06-C2-C2-C2-C2: load-bearing value-import closure of the four
	// named runtime witness tests (including the three directly exercised
	// production seams omitted by the historical 29-file roster). Determined by the
	// incumbent vitest alias resolution (@cline/shared, @cline/agents, @cline/llms)
	// and recorded here as the single canonical roster.
	{ path: "sdk/packages/agents/src/agent-runtime.ts", role: "production-seam:agent-runtime" },
	{ path: "sdk/packages/agents/src/index.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/resource-admission.ts", role: "production-seam:resource-admission" },
	{ path: "sdk/packages/agents/src/runtime/recovery/failure-classifier.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/recovery/failure-code.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/recovery/fingerprint.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/recovery/index.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/recovery/policy.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/recovery/runtime-outcome-adapter.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/recovery/runtime-recovery-projection.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/recovery/tracker.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/state/execution-state.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/state/index.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/state/task-state/index.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/state/task-state/invariants.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/state/task-state/model.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/state/task-state/msg.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/state/task-state/selectors.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/state/task-state/shadow-adapter.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/agents/src/runtime/state/task-state/update.ts", role: "witness-runtime-closure:agents" },
	{ path: "sdk/packages/core/src/extensions/context/adjudication-continuity.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/extensions/context/evidence-continuity.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/extensions/context/section-delimiters.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/extensions/context/trusted-tool-labels.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/observability/context-economics-preparation-capture.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/observability/pck-cache-latency/context-economics-attribution.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/observability/pck-cache-latency/context-economics-bridge.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/runtime/config/agent-message-codec.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/runtime/config/agent-runtime-config-builder.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/runtime/config/connection-update.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts", role: "production-seam:session-runtime-orchestrator" },
	{ path: "sdk/packages/core/src/runtime/orchestration/user-input-builder.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/runtime/safety/loop-detection.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/runtime/safety/mistake-tracker.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/runtime/turn-queue/host-runtime-control-brand.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/services/global-settings.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/services/llms/apihandler-agent-model-adapter.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/services/llms/handler-factory.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/services/telemetry/core-events.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/services/telemetry/run-health.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/services/telemetry/stall-signals.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/session/models/session-compaction.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/session/persisted-tool-result-content.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/session/services/message-builder.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/session/services/tool-result-cache.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/core/src/session/stores/conversation-store.ts", role: "witness-runtime-closure:core" },
	{ path: "sdk/packages/llms/src/catalog/catalog-cline-recommended.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/catalog/catalog-live.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/catalog/catalog.generated-access.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/catalog/catalog.generated.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/catalog/cline-recommended.generated.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/catalog/model-filters.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/catalog/model-id-aliases.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/catalog/model-operation.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/catalog/vercel-transcription-models.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/index.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/models.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/ai-sdk.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/aimlapi/attribution.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/async.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/billing.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/builtins-runtime.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/builtins.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/cline-client-headers.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/compat.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/config.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/error-classification.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/errors.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/factory-registry.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/format.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/gateway.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/http.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/ids.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/middleware/retry-empty-response.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/middleware/split-tool-images.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/middleware/stream-part-classification.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/model-capabilities.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/model-facts.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/model-operations.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/model-registry.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/model-tools.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/openai-codex-models.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/prefix-forensics-capture.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/provider-ids.generated.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/provider-keys.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/provider-request-capture.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/providers.generated.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/published-routes.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/reasoning-origin-authority.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/recall-provenance-observation.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/registry.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/request-headers.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/resolved-transport.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/response-request-id.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/routing/anthropic-compatible.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/routing/bedrock-cache-point.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/routing/generic-compatible.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/routing/glm-thinking.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/routing/minimax-thinking.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/routing/portable-reasoning.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/routing/provider-option-rules.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/routing/provider-options-types.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/routing/provider-options.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/routing/reasoning-codecs.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/routing/reasoning-options.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/routing/utils.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/types.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/url.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/usage-observability-capture.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/utils.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/vendors/anthropic.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/vendors/bedrock.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/vendors/cline.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/vendors/community.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/vendors/google.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/vendors/minimax-thinking.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/vendors/mistral.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/vendors/ollama.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/vendors/openai-compatible.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/vendors/openai.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/providers/vendors/vertex.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/services/LangfuseAttributesSpanProcessor.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/services/langfuse-stream-telemetry.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/services/langfuse-telemetry.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/services/stream-error-telemetry.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/llms/src/transcription.ts", role: "witness-runtime-closure:llms" },
	{ path: "sdk/packages/shared/src/agent.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/agents/bounded-objective.fixture.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/agents/bounded-objective.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/agents/completion-reminder.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/agents/execution-stagnation-decision-history.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/agents/execution-stagnation-decision-snapshot.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/agents/execution-stagnation.fixture.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/agents/index.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/agents/recovery/types.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/agents/types.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/connectors/events.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/connectors/platforms.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/dispose.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/extensions/contribution-registry.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/extensions/extension-hook-admission.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/extensions/plugin.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/feature-flags.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/hooks/events.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/hub.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/index.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/ai-sdk-format.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/cache-economics-accounting.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/gateway.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/media.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/model-info.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/model-options.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/model-tools.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/reasoning-effort.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/reasoning-options.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/reasoning-replay-eligibility.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/request-budget.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/requests.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/tokens.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/llms/tools.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/logging/logger.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/mcp.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/parse/error.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/parse/headers/utils.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/parse/json.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/parse/jwt.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/parse/object.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/parse/path.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/parse/shell.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/parse/string.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/parse/time.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/parse/zod.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/prompt/cline.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/prompt/experimental/scaffold-ablation.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/prompt/format.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/prompt/system/act.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/prompt/system/index.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/prompt/system/plan.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/prompt/system/yolo.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/provider-auth.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/providers/defaults.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/providers/utils.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/remote-config/artifact-store.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/remote-config/blob-storage.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/remote-config/bundle.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/remote-config/constants.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/remote-config/index.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/remote-config/materializer.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/remote-config/paths.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/remote-config/runtime.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/remote-config/schema.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/remote-config/telemetry.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/rpc/index.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/rpc/runtime.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/rpc/team-progress.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/build-env.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/bun-embedded-path.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/cline-client-identity.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/cline-environment.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/compaction-shadow.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/compaction-token-evidence.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/host-helper-socket.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/hub-daemon-env.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/instruction-provenance.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/loopback-proxy-bypass.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/model-behavior-trace.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/model-wire-reasoning.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/myc-recall-provenance-metadata.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/predictive-context-pressure.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/prefix-forensics-analyzer.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/prefix-forensics.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/runtime/windows-exe-path.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/services/telemetry-config.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/services/telemetry-selfcheck.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/services/telemetry.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/session/hook-context.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/session/index.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/session/records.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/session/runtime-config.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/session/workspace.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/storage/chat-workspace-paths.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/storage/index.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/storage/path-resolution.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/storage/paths.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/tasks.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/team/index.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/team/schema.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/team/types.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/tools/create.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/types/auth.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/types/index.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/types/vcr.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/ux-verifier.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/packages/shared/src/vcr.ts", role: "witness-runtime-closure:shared" },
	{ path: "sdk/tsconfig.json", role: "config-closure:workspace-typescript" },
	{ path: "sdk/packages/shared/tsconfig.json", role: "config-closure:shared-typescript" },
	{ path: "sdk/packages/agents/tsconfig.json", role: "config-closure:agents-typescript" },
	{ path: "sdk/packages/core/tsconfig.json", role: "config-closure:core-typescript" },
	{ path: "sdk/packages/llms/tsconfig.json", role: "config-closure:llms-typescript" },
	// ACT-CLINEMM-ESPC-03-C1-C10 — the four C8 completeness-probe inputs that the
	// independent review found OMITTED from the canonical roster: the actual VS
	// Code run-commands producer, its two R23 witness suites and the core-stub
	// re-export seam the suites load. Without them the canonical acceptance could
	// not bind the R23 repair to the qualified subject.
	{ path: "apps/vscode/src/sdk/vscode-run-commands-tool.ts", role: "production-seam:vscode-run-commands-tool" },
	{ path: "apps/vscode/src/sdk/vscode-run-commands-tool.test.ts", role: "witness-test:vscode-r23-completeness" },
	{ path: "apps/vscode/src/sdk/vscode-run-commands-telemetry.test.ts", role: "witness-test:vscode-r23-telemetry" },
	{ path: "apps/vscode/src/test/cline-core-vitest-stub.ts", role: "witness-runtime-closure:vscode-core-stub" },
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1: the R23 witness runner configuration and
	// package manifest are load-bearing inputs of the second ordered invocation.
	{ path: "apps/vscode/vitest.config.ts", role: "runner-config:vscode" },
	{ path: "apps/vscode/package.json", role: "package-manifest:vscode" },
	{ path: "tools/formal-verification/verification/espc02c1.r23-measured-closure.ts", role: "measured-closure-data:r23" },
];

/**
 * ACT-CLINEMM-ESPC-03-C1-C14 — W1: SINGLE canonical source-input authority.
 *
 * The measured 318-path R23 apps/vscode witness closure is folded in ONCE,
 * filtered against the base roster so no path can be recorded twice. Roles of
 * already-registered load-bearing seams are preserved (the base roster wins);
 * the remaining measured inputs are recorded under a distinct closure role.
 */
const ESPC02_BASE_ROSTER_PATHS = new Set(ESPC02_COMPOSED_SOURCE_INPUTS_BASE.map((s) => s.path));

export const ESPC02_COMPOSED_SOURCE_INPUTS: readonly SourceInputSpec[] = [
	...ESPC02_COMPOSED_SOURCE_INPUTS_BASE,
	...R23_MEASURED_TRACKED_CLOSURE.filter((path) => !ESPC02_BASE_ROSTER_PATHS.has(path)).map(
		(path) => ({ path, role: "r23-witness-measured-closure" }),
	),
];

/**
 * ACT-CLINEMM-ESPC-03-C1-C4 — split the anchored digests into two classes with
 * DISTINCT binding semantics:
 *
 *  ESPC02_FROZEN_CURRENT_DIGEST_ANCHORS — permanently frozen artifacts: the
 *   pinned toolchain lock and the frozen historical harnesses. Their CURRENT
 *   bytes must still match, because they are immutable evidence/toolchain.
 *
 *  ESPC02_HISTORICAL_DIGEST_ANCHORS — archived model/source/test/harness anchors
 *   that describe the HISTORICAL subject a predecessor qualified. They are NOT a
 *   perpetual constraint on current source: a legitimate successor may amend
 *   these paths, and their original digests are checked at the correct ORIGINAL
 *   historical subject (the anchored historical Git commit), never by rehashing
 *   them into the old constant. Current successor bytes are independently pinned
 *   by the C1 qualifying-commit Git-blob binding.
 */
export const ESPC02_FROZEN_CURRENT_DIGEST_ANCHORS: Readonly<Record<string, string>> = {
	"tools/formal-verification/flake.lock":
		"28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8",
	".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01/w4-correspondence.ts":
		"9b5f1eb4fc44199b1c7a71405a3223fc5b5afd80ede0e2f9fe413a424ffbbaa5",
	".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01/w3-dafny-mutants.ts":
		"b818f4ceb15f422471ecd66ede0ddcacd39f25c15311b5345beb5ffefee67aab",
};

export const ESPC02_HISTORICAL_DIGEST_ANCHORS: Readonly<Record<string, string>> = {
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
};

/**
 * Digests conserved from the qualified predecessors (parent SHA256SUMS and the
 * child SHA256SUMS). Retained as the single combined historical record for
 * provenance; binding semantics are the two classes above.
 */
export const ESPC02_CONSERVED_DIGEST_ANCHORS: Readonly<Record<string, string>> = {
	...ESPC02_HISTORICAL_DIGEST_ANCHORS,
	...ESPC02_FROZEN_CURRENT_DIGEST_ANCHORS,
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

export function measureSourceInputs(repoRoot: string, commit?: string): SourceMeasurement {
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
			// CURRENT-IMMUTABLE anchors (toolchain lock + frozen evidence harnesses):
			// the digest must still match today. HISTORICAL bindings are NOT a
			// perpetual current-source constraint; they are verified at their exact
			// original historical subject (see verifyFrozenCustodyRoot) and the
			// current successor bytes are pinned by the C1 commit binding below.
			const frozenAnchor = ESPC02_FROZEN_CURRENT_DIGEST_ANCHORS[spec.path];
			if (frozenAnchor !== undefined && frozenAnchor !== digest) {
				failures.push(`CONSERVED_DIGEST_DRIFT:${spec.path}`);
			}
		} catch {
			failures.push(`SOURCE_INPUT_UNREADABLE:${spec.path}`);
			entries.push({ path: spec.path, role: spec.role, sha256: null });
		}
	}
	if (commit !== undefined) {
		// C1: the measured current digest of every roster entry must equal the
		// exact Git blob committed at the qualifying subject.
		for (const spec of ESPC02_COMPOSED_SOURCE_INPUTS) {
			const blob = readGitBlob(repoRoot, commit, spec.path);
			if (blob.type !== "blob" || blob.content === null) {
				failures.push(`CURRENT_INPUT_NOT_COMMITTED:${spec.path}`);
				continue;
			}
			const committed = sha256(blob.content);
			const measured = entries.find((entry) => entry.path === spec.path)?.sha256 ?? null;
			if (measured !== committed) failures.push(`CURRENT_INPUT_COMMIT_MISMATCH:${spec.path}`);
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

/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C2 — deterministic value-import closure of the four
 * named runtime witness tests under the incumbent vitest alias resolution.
 *
 * This is NOT a general dependency analyzer and NOT a second registry: it is a
 * bounded completeness guard over the EXACT four witness entries already in the
 * canonical roster, using the SAME workspace alias map the vitest configs use.
 * Its only job is to refuse qualification when a future load-bearing local
 * import is added that the canonical roster does not yet record (silent omission
 * guard). The canonical roster itself stays the single authority
 * (`ESPC02_COMPOSED_SOURCE_INPUTS`).
 */
const WITNESS_CLOSURE_ENTRIES = [
	"sdk/packages/shared/src/agents/execution-stagnation.sep01c01-novelty-bound.test.ts",
	"sdk/packages/shared/src/agents/execution-stagnation.sep01c01-history-bound.test.ts",
	"sdk/packages/agents/src/agent-runtime.execution-stagnation-progress-authority.esr01.test.ts",
	"sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.stop-resume-state-lifetime.esr01.test.ts",
] as const;

/** Vitest workspace alias map (@cline/shared|agents|llms|core) → source base. */
const WITNESS_ALIAS_BASE: Readonly<Record<string, string>> = {
	"@cline/shared": "sdk/packages/shared/src",
	"@cline/agents": "sdk/packages/agents/src",
	"@cline/llms": "sdk/packages/llms/src",
	"@cline/core": "sdk/packages/core/src",
};

function resolveWitnessModule(repoRoot: string, fromRel: string, spec: string): string | null {
	const tryCandidates = (absNoExt: string): string | null => {
		for (const candidate of [absNoExt, `${absNoExt}.ts`, `${absNoExt}.tsx`, join(absNoExt, "index.ts"), join(absNoExt, "index.tsx")]) {
			if (existsSync(candidate) && statSync(candidate).isFile() && /\.tsx?$/.test(candidate)) return candidate;
		}
		return null;
	};
	for (const [pkg, base] of Object.entries(WITNESS_ALIAS_BASE)) {
		if (spec === pkg) return tryCandidates(join(repoRoot, base, "index"));
		if (spec.startsWith(`${pkg}/`)) return tryCandidates(join(repoRoot, base, spec.slice(pkg.length + 1)));
	}
	if (spec.startsWith(".")) {
		return tryCandidates(resolve(repoRoot, dirname(fromRel), spec));
	}
	return null;
}

function witnessValueSpecifiers(text: string): string[] {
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

/** Deterministic local .ts value-import closure of the four witness entries. */
export function computeWitnessValueImportClosure(repoRoot: string): readonly string[] {
	const seen = new Set<string>();
	const queue: string[] = [...WITNESS_CLOSURE_ENTRIES];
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
		for (const spec of witnessValueSpecifiers(text)) {
			const target = resolveWitnessModule(repoRoot, rel, spec);
			if (target === null) continue;
			queue.push(toPosixRelative(repoRoot, target));
		}
	}
	return [...seen].sort();
}

/**
 * Refuse qualification when the canonical roster omits any member of the witness
 * value-import closure (silent omission guard).
 */
export function witnessClosureCompletenessFailures(repoRoot: string): string[] {
	const failures: string[] = [];
	const rosterPaths = new Set(ESPC02_COMPOSED_SOURCE_INPUTS.map((spec) => spec.path));
	for (const rel of computeWitnessValueImportClosure(repoRoot)) {
		if (!rosterPaths.has(rel)) failures.push(`WITNESS_CLOSURE_ROSTER_INCOMPLETE:${rel}`);
	}
	return failures;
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
 * Confine the output directory. Beyond lexical repo-relative validity it
 * REFUSES:
 *  - a path outside the repository or the repository root itself,
 *  - an explicit `..` traversal segment in the raw argument,
 *  - a SYMLINK / realpath escape (any already-existing ancestor whose realpath
 *    leaves the realpath of the repository root),
 *  - any protected frozen evidence root, including the predecessor campaign
 *    evidence root,
 *  - an EXISTING or STALE receipt / artifact directory (the invocation directory
 *    must be fresh: no receipt, no phases directory, no pre-existing content).
 */
export function resolveConfinedOutputDir(
	repoRoot: string,
	outDirRaw: string,
): { readonly ok: true; readonly abs: string; readonly rel: string } | { readonly ok: false; readonly reasons: readonly string[] } {
	const reasons: string[] = [];
	const normalizedRaw = outDirRaw.split(sep).join("/");
	if (normalizedRaw.split("/").includes("..")) reasons.push("OUT_DIR_CONTAINS_TRAVERSAL");
	const abs = isAbsolute(outDirRaw) ? resolve(outDirRaw) : resolve(repoRoot, outDirRaw);
	if (!isInside(repoRoot, abs) || abs === repoRoot) reasons.push("OUT_DIR_OUTSIDE_REPOSITORY");
	for (const root of ESPC02_FROZEN_CUSTODY_ROOTS) {
		if (isInside(join(repoRoot, root), abs)) reasons.push(`OUT_DIR_INSIDE_PROTECTED_ROOT:${root}`);
	}
	// Realpath escape: walk up to the nearest existing ancestor and confirm its
	// canonical path is inside the canonical repository root.
	let realRoot: string | null = null;
	try {
		realRoot = realpathSync(repoRoot);
	} catch {
		realRoot = null;
	}
	if (realRoot === null) {
		reasons.push("REPO_ROOT_UNRESOLVABLE");
	} else {
		let probe = abs;
		while (!existsSync(probe)) {
			const parent = dirname(probe);
			if (parent === probe) break;
			probe = parent;
		}
		try {
			const realProbe = realpathSync(probe);
			if (!isInside(realRoot, realProbe)) reasons.push("OUT_DIR_SYMLINK_ESCAPE");
			for (const root of ESPC02_FROZEN_CUSTODY_ROOTS) {
				if (isInside(join(realRoot, root), realProbe) || isInside(join(realRoot, root), abs)) {
					if (!reasons.includes(`OUT_DIR_INSIDE_PROTECTED_ROOT:${root}`)) {
						reasons.push(`OUT_DIR_INSIDE_PROTECTED_ROOT:${root}`);
					}
				}
			}
		} catch {
			reasons.push("OUT_DIR_REALPATH_UNRESOLVABLE");
		}
	}
	if (existsSync(join(abs, ESPC02_COMPOSED_RECEIPT_FILENAME))) {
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
export const F02_EXPECTED_ROWS = ["H1", "H2", "H3", "H4", "H5"] as const;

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
	PARENT_MODEL: (ctx) => runModelPhase(ctx, "PARENT_MODEL"),
	F02_MODEL: (ctx) => runModelPhase(ctx, "F02_MODEL"),
	F08_MODEL: (ctx) => runModelPhase(ctx, "F08_MODEL"),
	PARENT_CORRESPONDENCE: runParentCorrespondence,
	F02_CORRESPONDENCE: runF02Correspondence,
	SHARED_WITNESSES: runSharedWitnesses,
	F08_CORRESPONDENCE: runF08Correspondence,
	PARENT_ADVERSE: runParentAdverse,
	CHILD_ADVERSE: runChildAdverse,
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
	const sourceBefore = measureSourceInputs(repoRoot, parsed.ref);
	const gitBefore = checkGitSubject(repoRoot, parsed.ref, confined.rel);
	const custodyBefore = ESPC02_FROZEN_CUSTODY_ROOTS.map((root) => verifyFrozenCustodyRoot(repoRoot, root));
	const witnessClosureFailures = witnessClosureCompletenessFailures(repoRoot);
	const preflightFailures = [
		...gitBefore.failures,
		...custodyBefore.flatMap((report) => report.failures),
		...toolProbe.failures,
		...sourceBefore.failures,
		...witnessClosureFailures,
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
	const sourceAfter = measureSourceInputs(repoRoot, parsed.ref);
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
		// ACT-CLINEMM-CQ-06-C2-C2-C2-C2: additive, bounded typed identity separating
		// the campaign DEFINITION act from the act that EXECUTES this fresh
		// invocation and publishes/accepts its result. The historical schema
		// token/version and `act` meaning are conserved verbatim.
		campaignDefinitionAct: ESPC02_COMPOSED_ACT_ID,
		executionOwnerAct: ESPC02_EXECUTION_OWNER_ACT_ID,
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

// ============================================================================
// W2 ADAPTERS — DAFNY MODELS
// ============================================================================

export interface DafnySummary {
	readonly verified: number;
	readonly errors: number;
	readonly timeouts: number;
}

export function parseDafnyVerifySummary(output: string): DafnySummary | null {
	const match = /Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(output);
	if (!match) return null;
	const lineEnd = output.indexOf("\n", match.index + match[0].length);
	const tail = output.slice(match.index + match[0].length, lineEnd < 0 ? output.length : lineEnd);
	const timeouts = /,\s*(\d+)\s+time ?outs?/i.exec(tail);
	return {
		verified: Number(match[1]),
		errors: Number(match[2]),
		timeouts: timeouts ? Number(timeouts[1]) : 0,
	};
}

export interface DafnyAuditSummary {
	readonly findings: number;
}

/**
 * ACT-CLINEMM-ESPC-03-C1-C11 — F02: parse the pinned `dafny audit` finding
 * population. Dafny's auditor reports `<N> findings` and can exit 0 WITH
 * findings, so a bare exit-0 check is insufficient; the receiver requires an
 * EXPLICIT parsed zero-finding population (Dafny Reference Manual, § dafny
 * audit). Anything unparseable is fail-closed (null).
 */
export function parseDafnyAuditSummary(output: string): DafnyAuditSummary | null {
	const match = /Dafny auditor completed with (\d+) findings?/.exec(output);
	if (!match) return null;
	return { findings: Number(match[1]) };
}

/**
 * ACT-CLINEMM-ESPC-03-C1-C12 — W1 receiving integrity: unambiguous-summary
 * counts for the two recognisable Dafny summaries. Mirrors the exact patterns
 * used by the incumbent parsers above so a duplicated or conflicting summary
 * (more than one) or an absent one (zero) can be refused fail-closed by the
 * receiving seam instead of trusting the first match.
 */
export function countDafnyVerifySummaries(output: string): number {
	return (output.match(/Dafny program verifier finished with (\d+) verified, (\d+) errors?/g) ?? []).length;
}

export function countDafnyAuditSummaries(output: string): number {
	return (output.match(/Dafny auditor completed with (\d+) findings?/g) ?? []).length;
}

// ACT-CLINEMM-ESPC-03-C1-C6 — W3: the expected verified-declaration counts are
// the ACTUAL verified counts of the AMENDED models, not the historical 43/55/42
// of the superseded equations. The count is a DRIFT DETECTOR over the current
// model bytes: when the model is legitimately amended the expected value must
// move with it, and it must never be lowered to make a failing run pass.
export const MODEL_PHASES: Readonly<Record<string, { modelRel: string; historicVerified: number }>> = {
	PARENT_MODEL: {
		modelRel: "tools/formal-verification/verification/espc02.epistemic-progress-authority.dfy",
		// 43 -> 69 (ACT-CLINEMM-ESPC-03-C1-C6): the false
		// P05_IndependentCapCannotAuthorizeBelowThreshold clause was replaced by
		// three corrected independent-authority clauses, plus the F01 typed
		// cause/AppliedTerminal and F02 inject discharge additions.
		// 69 -> 99 (ACT-CLINEMM-ESPC-03-C1-C9): the composed FINITE
		// MIXED-TRAJECTORY CONTAINMENT result added — MixedRound/MixedStep/
		// RunMixedRounds, the P06Surviving relation with premises H1/H2/H3, the
		// credit/headroom potential, P06_FiniteMixedContainment, the authorized
		// charge finiteness and the composed lexicographic rank, plus the
		// boundary witnesses. Measured under the pinned Dafny 4.11.0.
		// 99 -> 113 (ACT-CLINEMM-ESPC-03-C1-C10 / C11 F01): the mode-indexed
		// effective-authority refinement (RecoveryMode, ModeCorrectiveAvailable,
		// EffectiveAuthority, ModeInjectable, ModeAppliedTerminal, ModeStep and
		// the named effective-charge / inhabited-premise witnesses). Measured
		// under the pinned Dafny 4.11.0 (MODEL_COUNT_DRIFT:PARENT_MODEL:
		// historic=99:observed=113 reproduced the stale 99).
		historicVerified: 113,
	},
	F02_MODEL: {
		modelRel: "tools/formal-verification/verification/espc02c1.bounded-observation-history.dfy",
		// 55 -> 58 (ACT-CLINEMM-ESPC-03-C1-C6): four stale clauses replaced
		// (all-known, mixed-batch, non-productive streak, FoldIsBranch) and the
		// ExhaustedAdvance witness added.
		historicVerified: 58,
	},
	F08_MODEL: {
		modelRel: "tools/formal-verification/verification/espc02c1.terminal-absorption.dfy",
		// 42 -> 47 (ACT-CLINEMM-ESPC-03-C1-C6): the per-reason guard lemmas and
		// the independent-reconnaissance witnesses added.
		historicVerified: 47,
	},
};

/**
 * ACT-CLINEMM-ESPC-03-C1-C7 — the SINGLE authoritative expected verified-declaration
 * population. The composed-receipt receiver imports this instead of keeping an
 * independent stale literal, so a legitimate model amendment moves ONE definition
 * (the model phase spec above) and the receiver follows it. This is still an
 * independently declared expectation — it is NEVER read from the receipt itself.
 */
export const ESPC02_EXPECTED_MODEL_VERIFIED: Readonly<Record<string, number>> = Object.freeze(
	Object.fromEntries(Object.entries(MODEL_PHASES).map(([phase, spec]) => [phase, spec.historicVerified])),
);

function runModelPhase(ctx: CampaignContext, phaseId: ComposedPhaseId): ComposedPhaseResult {
	const spec = MODEL_PHASES[phaseId];
	if (spec === undefined) throw new Error(`no model spec for ${phaseId}`);
	const modelAbspath = join(ctx.repoRoot, spec.modelRel);
	const expectedDigest = sha256File(modelAbspath);
	const dafnyBin = ctx.toolchain.dafny.path ?? "dafny";
	const verifyArgv = [dafnyBin, "verify", spec.modelRel];
	const auditArgv = [dafnyBin, "audit", spec.modelRel];
	// ACT-CLINEMM-ESPC-03-C1-C11 — F02: a model phase runs the pinned verifier
	// AND the pinned auditor on the SAME model input closure, in explicit ordered
	// commands, each with its own fresh log artifact. A verify-only phase is no
	// longer sufficient: `dafny audit` can exit 0 while reporting findings, so we
	// require an EXPLICIT parsed zero-finding population.
	const verifyRun = runChild(verifyArgv, { cwd: ctx.repoRoot, timeoutMs: 1_800_000 });
	const auditRun = runChild(auditArgv, { cwd: ctx.repoRoot, timeoutMs: 1_800_000 });
	const artifacts: ComposedArtifact[] = [
		writeArtifact(ctx, phaseId, `${phaseId}.log`, verifyRun.output),
		writeArtifact(ctx, phaseId, `${phaseId}.audit.log`, auditRun.output),
	];
	const failures: string[] = [];
	if (verifyRun.spawnFailed) failures.push("DAFNY_SPAWN_FAILED");
	if (verifyRun.timedOut) failures.push("DAFNY_TIMED_OUT");
	if (verifyRun.exit !== 0) failures.push(`DAFNY_NONZERO_EXIT:${String(verifyRun.exit)}`);
	const summary = parseDafnyVerifySummary(verifyRun.output);
	if (summary === null) {
		failures.push("DAFNY_SUMMARY_ABSENT");
	} else {
		if (summary.errors !== 0) failures.push(`MODEL_ERRORS:${summary.errors}`);
		if (summary.timeouts !== 0) failures.push(`MODEL_TIMEOUTS:${summary.timeouts}`);
		if (summary.verified <= 0) failures.push("MODEL_NO_VERIFIED_DECLARATIONS");
		if (summary.verified !== spec.historicVerified) {
			failures.push(
				`MODEL_COUNT_DRIFT:${phaseId}:historic=${spec.historicVerified}:observed=${summary.verified}`,
			);
		}
	}
	if (auditRun.spawnFailed) failures.push("DAFNY_AUDIT_SPAWN_FAILED");
	if (auditRun.timedOut) failures.push("DAFNY_AUDIT_TIMED_OUT");
	if (auditRun.exit !== 0) failures.push(`DAFNY_AUDIT_NONZERO_EXIT:${String(auditRun.exit)}`);
	const auditSummary = parseDafnyAuditSummary(auditRun.output);
	if (auditSummary === null) {
		failures.push("DAFNY_AUDIT_SUMMARY_ABSENT");
	} else if (auditSummary.findings !== 0) {
		failures.push(`MODEL_AUDIT_FINDINGS:${auditSummary.findings}`);
	}
	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		command: phaseCommand(verifyRun),
		commands: [phaseCommand(verifyRun), phaseCommand(auditRun)],
		executionCount: 2,
		expected: {
			modelPath: spec.modelRel,
			modelSha256: expectedDigest,
			verified: spec.historicVerified,
			errors: 0,
			timeouts: 0,
			auditFindings: 0,
			commands: ["verify", "audit"],
		},
		actual: {
			verified: summary?.verified ?? null,
			errors: summary?.errors ?? null,
			timeouts: summary?.timeouts ?? null,
			exit: verifyRun.exit,
			timedOut: verifyRun.timedOut,
			auditFindings: auditSummary?.findings ?? null,
			auditExit: auditRun.exit,
			auditTimedOut: auditRun.timedOut,
			modelSha256: expectedDigest,
		},
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// W2 ADAPTER — PARENT CORRESPONDENCE (Q01–Q13, extracted tracked harness)
// ============================================================================

const PARENT_CORRESPONDENCE_HARNESS = "tools/formal-verification/verification/espc02.parent-correspondence.ts";
const PARENT_MODEL_REL = "tools/formal-verification/verification/espc02.epistemic-progress-authority.dfy";
const FROZEN_PARENT_HARNESS_REL =
	".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01/w4-correspondence.ts";
// ACT-CLINEMM-ESPC-03-C1-C6 — W3: QF01/QF02/QF03 are the F01/F02/F03 EXECUTABLE
// DISCRIMINATOR rows the amended parent harness now emits. They run the REAL
// production seam on a stable normalised case, assert the AMENDED oracle
// equation, and record that the SUPERSEDED equation contradicts it.
export const PARENT_Q_ROWS = [
	"Q01", "Q02", "Q03", "Q04", "Q05", "Q06", "Q07", "Q08", "Q09", "Q10", "Q11", "Q12", "Q13",
	"QF01", "QF02", "QF03",
	// ACT-CLINEMM-ESPC-03-C1-C10 — QC01: the mode-indexed effective recovery
	// authority row (legacy versus migrated divergent admission on one
	// normalized input, effective rank decrease on the charged migrated
	// injection, and the legacy MinAuthority discriminator).
	"QC01",
] as const;

function runParentCorrespondence(ctx: CampaignContext): ComposedPhaseResult {
	const phaseId: ComposedPhaseId = "PARENT_CORRESPONDENCE";
	const dir = phaseDir(ctx, phaseId);
	const outPath = join(dir, "parent-correspondence.json");
	const expected = {
		modelSha256: sha256File(join(ctx.repoRoot, PARENT_MODEL_REL)),
		productionSha256: sha256File(join(ctx.repoRoot, PRODUCTION_SEAM_PATH)),
		harnessSha256: sha256File(join(ctx.repoRoot, PARENT_CORRESPONDENCE_HARNESS)),
		originalHarnessSha256: sha256File(join(ctx.repoRoot, FROZEN_PARENT_HARNESS_REL)),
	};
	const argv = [ctx.toolchain.bun.path ?? "bun", PARENT_CORRESPONDENCE_HARNESS, outPath];
	const run = runChild(argv, { cwd: ctx.repoRoot, timeoutMs: 300_000 });
	const artifacts: ComposedArtifact[] = [
		writeArtifact(ctx, phaseId, "parent-correspondence.log", run.output),
	];
	const failures: string[] = [];
	if (run.spawnFailed) failures.push("PARENT_CORRESPONDENCE_SPAWN_FAILED");
	if (run.timedOut) failures.push("PARENT_CORRESPONDENCE_TIMED_OUT");
	if (run.exit !== 0) failures.push(`PARENT_CORRESPONDENCE_NONZERO_EXIT:${String(run.exit)}`);

	let receipt: Record<string, unknown> | null = null;
	if (!existsSync(outPath)) failures.push("PARENT_CORRESPONDENCE_RECEIPT_MISSING");
	else {
		artifacts.unshift({ path: toPosixRelative(ctx.repoRoot, outPath), sha256: sha256File(outPath) });
		try {
			receipt = JSON.parse(readFileSync(outPath, "utf8")) as Record<string, unknown>;
		} catch {
			failures.push("PARENT_CORRESPONDENCE_RECEIPT_MALFORMED");
		}
	}

	const actualRows: Record<string, string> = {};
	let denominator: unknown = null;
	let okValue: unknown = null;
	let modelDigest: unknown = null;
	let productionDigest: unknown = null;
	let harnessDigest: unknown = null;
	let originalHarnessDigest: unknown = null;
	if (receipt !== null) {
		okValue = receipt.ok;
		denominator = receipt.denominator ?? null;
		const model = receipt.model as Record<string, unknown> | undefined;
		const production = receipt.production as Record<string, unknown> | undefined;
		const harness = receipt.harness as Record<string, unknown> | undefined;
		const originalHarness = receipt.originalHarness as Record<string, unknown> | undefined;
		modelDigest = model?.sha256 ?? null;
		productionDigest = production?.sha256 ?? null;
		harnessDigest = harness?.sha256 ?? null;
		originalHarnessDigest = originalHarness?.sha256 ?? null;
		const rows = receipt.rows;
		if (!Array.isArray(rows)) failures.push("PARENT_CORRESPONDENCE_ROWS_NOT_ARRAY");
		else {
			const seen: string[] = [];
			for (const raw of rows as Array<Record<string, unknown>>) {
				const id = typeof raw.row === "string" ? raw.row : "(unlabelled)";
				seen.push(id);
				actualRows[id] = raw.result === "MATCH" ? "MATCH" : "MISMATCH";
				if (actualRows[id] !== "MATCH") failures.push(`PARENT_CORRESPONDENCE_ROW_MISMATCH:${id}`);
			}
			if (JSON.stringify(seen) !== JSON.stringify([...PARENT_Q_ROWS])) {
				failures.push(`PARENT_CORRESPONDENCE_ROW_POPULATION:observed=${seen.join(",")}`);
			}
		}
		if (okValue !== true) failures.push("PARENT_CORRESPONDENCE_OK_NOT_TRUE");
		if (productionDigest !== expected.productionSha256) failures.push("PARENT_CORRESPONDENCE_PRODUCTION_DIGEST_MISMATCH");
		if (modelDigest !== expected.modelSha256) failures.push("PARENT_CORRESPONDENCE_MODEL_DIGEST_MISMATCH");
		if (harnessDigest !== expected.harnessSha256) failures.push("PARENT_CORRESPONDENCE_HARNESS_DIGEST_MISMATCH");
		if (originalHarnessDigest !== expected.originalHarnessSha256) {
			failures.push("PARENT_CORRESPONDENCE_ORIGINAL_HARNESS_DIGEST_MISMATCH");
		}
	}
	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		command: phaseCommand(run),
		executionCount: 1,
		expected: {
			rows: [...PARENT_Q_ROWS],
			allMatch: true,
			...expected,
		},
		actual: {
			rows: actualRows,
			ok: okValue,
			denominator,
			modelSha256: modelDigest,
			productionSha256: productionDigest,
			harnessSha256: harnessDigest,
			originalHarnessSha256: originalHarnessDigest,
			exit: run.exit,
			timedOut: run.timedOut,
		},
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// W2 ADAPTERS — ADVERSE CONTROLS (parent M1–M6, child F02/F08 mutants)
// ============================================================================

const PARENT_MUTANTS_RUNNER = "tools/formal-verification/verification/espc02.parent-mutants.ts";
const FROZEN_PARENT_MUTANTS_REL =
	".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01/w3-dafny-mutants.ts";
const CHILD_MUTANTS_RUNNER = "tools/formal-verification/verification/espc02c1.mutants.ts";
const F02_MODEL_REL = "tools/formal-verification/verification/espc02c1.bounded-observation-history.dfy";
const F08_MODEL_REL = "tools/formal-verification/verification/espc02c1.terminal-absorption.dfy";

// ACT-CLINEMM-ESPC-03-C1-C6 — W3: MF01/MF02 are the two concrete F01/F02 MODEL
// REGRESSIONS the ACT requires: each restores the superseded equation and must
// be rejected by a NAMED lemma.
export const PARENT_MUTANT_IDS = [
	"M1-admit-unsupported-evidence",
	"M2-duplicate-buys-credit",
	"M3-unlimited-grace",
	"M4-terminal-below-threshold-or-with-authority",
	"M5-erase-admitted-evidence",
	"M6-empty-history-guard-restored",
	"MF01-independent-cause-removed",
	"MF02-inject-preserves-overbound",
	// ACT-CLINEMM-ESPC-03-C1-C10 — the P06 effective-authority regressions: the
	// migrated authority modelled as the exhausted legacy MinAuthority, the
	// migrated admission re-imposing the legacy run ceiling (making the actual
	// charged injected premise uninhabited), and an exhausted advance resetting
	// the independent over-bound counter instead of incrementing it.
	"MG01-migrated-authority-as-legacy-minauthority",
	"MG02-migrated-admission-excludes-actual-charge",
	"MG03-exhausted-advance-resets-overbound",
] as const;

interface ChildMutantExpectation {
	readonly id: string;
	readonly modelRel: string;
	readonly markers: readonly string[];
}

const CHILD_MUTANT_EXPECTATIONS: readonly ChildMutantExpectation[] = [
	{ id: "F02-M1-omit-eviction", modelRel: F02_MODEL_REL, markers: ["TruncateTail", "errors"] },
	{
		id: "F08-M-T1-bypass-continuation-guards",
		modelRel: F08_MODEL_REL,
		markers: ["Decide(o, p) == Continue", "errors"],
	},
	{
		id: "F08-M-T2-dispatch-after-applied-terminal",
		modelRel: F08_MODEL_REL,
		markers: ["AutonomousDispatchAdmitted", "errors"],
	},
];

/** The pinned Dafny 4.11.0 verification-error exit status. */
const DAFNY_VERIFICATION_ERROR_EXIT = 4;

/**
 * ACT-CLINEMM-ESPC-03-C1-C7 — ordered child-mutant identity population, derived
 * from the same expectation list the campaign runner enforces. The composed-receipt
 * receiver imports this so the ordered identity check has ONE authority.
 */
export const ESPC02_CHILD_MUTANT_IDS: readonly string[] = CHILD_MUTANT_EXPECTATIONS.map((m) => m.id);

function runParentAdverse(ctx: CampaignContext): ComposedPhaseResult {
	const phaseId: ComposedPhaseId = "PARENT_ADVERSE";
	const dir = phaseDir(ctx, phaseId);
	const outPath = join(dir, "parent-mutants.json");
	const expected = {
		modelSha256: sha256File(join(ctx.repoRoot, PARENT_MODEL_REL)),
		runnerSha256: sha256File(join(ctx.repoRoot, PARENT_MUTANTS_RUNNER)),
		originalRunnerSha256: sha256File(join(ctx.repoRoot, FROZEN_PARENT_MUTANTS_REL)),
		ids: [...PARENT_MUTANT_IDS],
	};
	const argv = [ctx.toolchain.bun.path ?? "bun", PARENT_MUTANTS_RUNNER, outPath];
	const run = runChild(argv, {
		cwd: ctx.repoRoot,
		timeoutMs: 3_600_000,
		env: { DAFNY_BIN: ctx.toolchain.dafny.path ?? "dafny" },
	});
	const artifacts: ComposedArtifact[] = [writeArtifact(ctx, phaseId, "parent-mutants.log", run.output)];
	const failures: string[] = [];
	if (run.spawnFailed) failures.push("PARENT_ADVERSE_SPAWN_FAILED");
	if (run.timedOut) failures.push("PARENT_ADVERSE_TIMED_OUT");
	if (run.exit !== 0) failures.push(`PARENT_ADVERSE_NONZERO_EXIT:${String(run.exit)}`);

	let receipt: Record<string, unknown> | null = null;
	if (!existsSync(outPath)) failures.push("PARENT_ADVERSE_RECEIPT_MISSING");
	else {
		artifacts.unshift({ path: toPosixRelative(ctx.repoRoot, outPath), sha256: sha256File(outPath) });
		try {
			receipt = JSON.parse(readFileSync(outPath, "utf8")) as Record<string, unknown>;
		} catch {
			failures.push("PARENT_ADVERSE_RECEIPT_MALFORMED");
		}
	}

	const observed: Array<Record<string, unknown>> = [];
	let allFailedValue: unknown = null;
	if (receipt !== null) {
		allFailedValue = receipt.allFailedAsIntended ?? null;
		const model = receipt.model as Record<string, unknown> | undefined;
		const runner = receipt.runner as Record<string, unknown> | undefined;
		const originalRunner = receipt.originalRunner as Record<string, unknown> | undefined;
		if (model?.sha256 !== expected.modelSha256) failures.push("PARENT_ADVERSE_MODEL_DIGEST_MISMATCH");
		if (runner?.sha256 !== expected.runnerSha256) failures.push("PARENT_ADVERSE_RUNNER_DIGEST_MISMATCH");
		if (originalRunner?.sha256 !== expected.originalRunnerSha256) {
			failures.push("PARENT_ADVERSE_ORIGINAL_RUNNER_DIGEST_MISMATCH");
		}
		const mutants = receipt.mutants;
		if (!Array.isArray(mutants)) failures.push("PARENT_ADVERSE_MUTANTS_NOT_ARRAY");
		else {
			const seen: string[] = [];
			for (const raw of mutants as Array<Record<string, unknown>>) {
				const id = typeof raw.id === "string" ? raw.id : "(unlabelled)";
				seen.push(id);
				const dafnyExit = raw.dafnyExit;
				const failedAsIntended = raw.failedAsIntended;
				const semanticFailures = raw.semanticFailures;
				const originalSha = raw.originalSha256;
				observed.push({
					id,
					dafnyExit,
					failedAsIntended,
					semanticFailures,
					originalSha256: originalSha,
					reason: raw.reason,
					summary: raw.summary,
				});
				if (failedAsIntended !== true) failures.push(`PARENT_ADVERSE_MUTANT_NOT_REJECTED:${id}`);
				if (dafnyExit !== DAFNY_VERIFICATION_ERROR_EXIT) {
					failures.push(`PARENT_ADVERSE_MUTANT_NONSEMANTIC_EXIT:${id}:${String(dafnyExit)}`);
				}
				if (!Array.isArray(semanticFailures) || semanticFailures.length === 0) {
					failures.push(`PARENT_ADVERSE_MUTANT_NO_SEMANTIC_FAILURE:${id}`);
				}
				if (originalSha !== expected.modelSha256) {
					failures.push(`PARENT_ADVERSE_MUTANT_ORIGINAL_DIGEST:${id}`);
				}
			}
			if (JSON.stringify(seen) !== JSON.stringify([...PARENT_MUTANT_IDS])) {
				failures.push(`PARENT_ADVERSE_MUTANT_POPULATION:observed=${seen.join(",")}`);
			}
		}
		if (allFailedValue !== true) failures.push("PARENT_ADVERSE_ALL_FAILED_NOT_TRUE");
	}
	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		command: phaseCommand(run),
		executionCount: 1,
		expected: { ...expected, allFailedAsIntended: true, verificationErrorExit: DAFNY_VERIFICATION_ERROR_EXIT },
		actual: { mutants: observed, allFailedAsIntended: allFailedValue, exit: run.exit, timedOut: run.timedOut },
		artifacts,
		failureReasons: failures,
	};
}

function runChildAdverse(ctx: CampaignContext): ComposedPhaseResult {
	const phaseId: ComposedPhaseId = "CHILD_ADVERSE";
	const dir = phaseDir(ctx, phaseId);
	const outPath = join(dir, "child-mutants.json");
	const expectedDigests: Record<string, string> = {
		[F02_MODEL_REL]: sha256File(join(ctx.repoRoot, F02_MODEL_REL)),
		[F08_MODEL_REL]: sha256File(join(ctx.repoRoot, F08_MODEL_REL)),
		runner: sha256File(join(ctx.repoRoot, CHILD_MUTANTS_RUNNER)),
	};
	const effectiveDafny = ctx.toolchain.dafny.path ?? "dafny";
	const argv = [ctx.toolchain.bun.path ?? "bun", CHILD_MUTANTS_RUNNER, outPath];
	const run = runChild(argv, {
		cwd: ctx.repoRoot,
		timeoutMs: 1_800_000,
		env: { DAFNY: effectiveDafny },
	});
	const artifacts: ComposedArtifact[] = [writeArtifact(ctx, phaseId, "child-mutants.log", run.output)];
	const failures: string[] = [];
	if (run.spawnFailed) failures.push("CHILD_ADVERSE_SPAWN_FAILED");
	if (run.timedOut) failures.push("CHILD_ADVERSE_TIMED_OUT");
	if (run.exit !== 0) failures.push(`CHILD_ADVERSE_NONZERO_EXIT:${String(run.exit)}`);

	let receipt: Record<string, unknown> | null = null;
	if (!existsSync(outPath)) failures.push("CHILD_ADVERSE_RECEIPT_MISSING");
	else {
		artifacts.unshift({ path: toPosixRelative(ctx.repoRoot, outPath), sha256: sha256File(outPath) });
		try {
			receipt = JSON.parse(readFileSync(outPath, "utf8")) as Record<string, unknown>;
		} catch {
			failures.push("CHILD_ADVERSE_RECEIPT_MALFORMED");
		}
	}

	const observed: Array<Record<string, unknown>> = [];
	let allFailedValue: unknown = null;
	if (receipt !== null) {
		allFailedValue = receipt.allFailedAsIntended ?? null;
		if (receipt.dafny !== effectiveDafny) failures.push("CHILD_ADVERSE_EFFECTIVE_SOLVER_MISMATCH");
		if (receipt.version !== "4.11.0") failures.push(`CHILD_ADVERSE_DAFNY_VERSION:${String(receipt.version)}`);
		const mutants = receipt.mutants;
		if (!Array.isArray(mutants)) failures.push("CHILD_ADVERSE_MUTANTS_NOT_ARRAY");
		else {
			const seen: string[] = [];
			for (const raw of mutants as Array<Record<string, unknown>>) {
				const id = typeof raw.id === "string" ? raw.id : "(unlabelled)";
				seen.push(id);
				const spec = CHILD_MUTANT_EXPECTATIONS.find((entry) => entry.id === id);
				const dafnyExit = raw.dafnyExit;
				const failedAsIntended = raw.failedAsIntended;
				const outputTail = typeof raw.outputTail === "string" ? raw.outputTail : "";
				observed.push({
					id,
					dafnyExit,
					failedAsIntended,
					originalSha256: raw.originalSha256 ?? null,
					mutatedSha256: raw.mutatedSha256 ?? null,
				});
				if (spec === undefined) {
					failures.push(`CHILD_ADVERSE_UNEXPECTED_MUTANT:${id}`);
					continue;
				}
				if (failedAsIntended !== true) failures.push(`CHILD_ADVERSE_MUTANT_NOT_REJECTED:${id}`);
				if (dafnyExit !== DAFNY_VERIFICATION_ERROR_EXIT) {
					failures.push(`CHILD_ADVERSE_MUTANT_NONSEMANTIC_EXIT:${id}:${String(dafnyExit)}`);
				}
				if (raw.originalSha256 !== expectedDigests[spec.modelRel]) {
					failures.push(`CHILD_ADVERSE_MUTANT_ORIGINAL_DIGEST:${id}`);
				}
				if (/parse errors/i.test(outputTail) || /resolution\/type errors/i.test(outputTail)) {
					failures.push(`CHILD_ADVERSE_MUTANT_NONSEMANTIC_DIAGNOSTIC:${id}`);
				}
				if (!/Dafny program verifier finished with \d+ verified, [1-9]\d* errors?/.test(outputTail)) {
					failures.push(`CHILD_ADVERSE_MUTANT_NO_VERIFICATION_SUMMARY:${id}`);
				}
				for (const marker of spec.markers) {
					if (!outputTail.includes(marker)) {
						failures.push(`CHILD_ADVERSE_MUTANT_MISSING_DIAGNOSTIC_MARKER:${id}:${marker}`);
					}
				}
			}
			const expectedIds = CHILD_MUTANT_EXPECTATIONS.map((entry) => entry.id);
			if (JSON.stringify(seen) !== JSON.stringify(expectedIds)) {
				failures.push(`CHILD_ADVERSE_MUTANT_POPULATION:observed=${seen.join(",")}`);
			}
		}
		if (allFailedValue !== true) failures.push("CHILD_ADVERSE_ALL_FAILED_NOT_TRUE");
	}
	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		command: phaseCommand(run),
		executionCount: 1,
		expected: {
			ids: CHILD_MUTANT_EXPECTATIONS.map((entry) => entry.id),
			models: { [F02_MODEL_REL]: expectedDigests[F02_MODEL_REL], [F08_MODEL_REL]: expectedDigests[F08_MODEL_REL] },
			runnerSha256: expectedDigests.runner,
			effectiveDafny,
			allFailedAsIntended: true,
			verificationErrorExit: DAFNY_VERIFICATION_ERROR_EXIT,
		},
		actual: { mutants: observed, allFailedAsIntended: allFailedValue, exit: run.exit, timedOut: run.timedOut },
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// W3 ADAPTERS — SHARED AND F08 NAMED RUNTIME WITNESSES
// ============================================================================

const VITEST_BIN_REL = "node_modules/vitest/vitest.mjs";
const SHARED_PACKAGE_REL = "sdk/packages/shared";
const AGENTS_PACKAGE_REL = "sdk/packages/agents";
const CORE_PACKAGE_REL = "sdk/packages/core";
const SHARED_NOVELTY_TEST = "src/agents/execution-stagnation.sep01c01-novelty-bound.test.ts";
const SHARED_HISTORY_TEST = "src/agents/execution-stagnation.sep01c01-history-bound.test.ts";
const ESR01_TEST_REL = "src/agent-runtime.execution-stagnation-progress-authority.esr01.test.ts";
const HOST_TEST_REL = "src/runtime/orchestration/session-runtime-orchestrator.stop-resume-state-lifetime.esr01.test.ts";
const F08_T_FRESH_HARNESS = "tools/formal-verification/verification/espc02c1.t-correspondence.current.ts";
const ESR01_TEST_REPO_REL = `${AGENTS_PACKAGE_REL}/${ESR01_TEST_REL}`;
const HOST_TEST_REPO_REL = `${CORE_PACKAGE_REL}/${HOST_TEST_REL}`;

// ============================================================================
// ACT-CLINEMM-ESPC-03-C1-C14 — W1 MEASURED R23 apps/vscode WITNESS POPULATION
// ============================================================================
//
// Measured by the authoritative C13 review inventory and independently
// re-declared here from the ACTUAL current test source: 77 real Vitest cases in
// TWO files under apps/vscode (55 tool + 22 telemetry), of which 12 are the
// frozen C8 R23-tagged discriminators (8 tool + 4 telemetry). The declared
// identity is the structured report `fullName` (describe-prefixed), never the
// innermost `title`.
// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): INCUMBENT AFV authority route. These
// are the gate-owned SUPPORTED_ROUTE_PROFILE values (config / baseDir /
// compiled specifiers); `@cline/core` stays SOURCE-DIRECT and is never turned
// into a compiled dependency by this invocation.
const AFV_FRESHNESS_CLI = "factory/scripts/sdk-artifact-freshness.ts";
const AFV_ROUTE_CONFIG = "apps/vscode/vitest.config.ts";
const AFV_ROUTE_BASE = "apps/vscode";
const AFV_ROUTE_SPECIFIERS = "@cline/shared,@cline/llms,@cline/agents";
// ACT-CLINEMM-ESPC-03-C1-C14 — W3 (§2.3): the GATE-OWNED route profile name
// (`SUPPORTED_ROUTE_PROFILE.name` in the AFV authority). Requesting it is what
// makes the preparation a PRODUCTION qualification: the authority then binds the
// route config/base identity, the compiled specifier closure, the actual runner
// resolution observation and the SOURCE-DIRECT `@cline/core` stub, and records
// them in a persisted receipt. Without it the authority only prepares artifacts
// and records `routeProfile: null` — which never bound the route at all.
const AFV_ROUTE_PROFILE = "vscode-vitest-base-sdk-route";
const R23_PACKAGE_REL = "apps/vscode";
const R23_TOOL_TEST = "src/sdk/vscode-run-commands-tool.test.ts";
const R23_TELEMETRY_TEST = "src/sdk/vscode-run-commands-telemetry.test.ts";
export const R23_TOTAL_CASES = 77;

const R23_TELEMETRY_BACKGROUND_EVENTS = [
	"success",
	"nonzero exit",
	"missing executable",
	"signal termination",
	"termination without an exit code",
	"execution error",
] as const;

const R23_TELEMETRY_BACKGROUND_FULL_NAMES: readonly string[] = (
	["'true'", "'false'", "undefined"] as const
).flatMap((standalone) =>
	R23_TELEMETRY_BACKGROUND_EVENTS.map(
		(event) =>
			`background telemetry with IS_STANDALONE=${standalone} captures the '${event}' event with the actual host label`,
	),
);

/** The four frozen C8 R23d/R23e managed fast-path terminal discriminators. */
export const R23_TELEMETRY_TAGGED_FULL_NAMES: readonly string[] = [
	"ESPC-03-C1-C8 / R23d — managed fast-path terminal observation completeness R23d: admits a trusted identity for a COMPLETE managed terminal snapshot",
	"ESPC-03-C1-C8 / R23d — managed fast-path terminal observation completeness R23d: emits NO trusted identity for a TRUNCATED managed terminal snapshot (outputTruncated true)",
	"ESPC-03-C1-C8 / R23d — managed fast-path terminal observation completeness R23e: emits NO trusted identity for a CANCELLED / NON-ZERO managed terminal snapshot",
	"ESPC-03-C1-C8 / R23d — managed fast-path terminal observation completeness R23e: emits NO trusted identity for a non-inspection managed command on complete exit+0",
];

export const R23_TELEMETRY_FULL_NAMES: readonly string[] = [
	...R23_TELEMETRY_BACKGROUND_FULL_NAMES,
	...R23_TELEMETRY_TAGGED_FULL_NAMES,
];

/** The eight frozen C8 R23a/R23b/R23c/R23e foreground terminal discriminators. */
export const R23_TOOL_TAGGED_FULL_NAMES: readonly string[] = [
	"ESPC-03-C1-C8 / R23 — foreground terminal observation completeness R23a: admits ONE stable trusted identity for COMPLETE positive output across two job occurrences",
	"ESPC-03-C1-C8 / R23 — foreground terminal observation completeness R23a: still distinguishes genuinely CHANGED complete positive output",
	"ESPC-03-C1-C8 / R23 — foreground terminal observation completeness R23b: emits NO trusted complete observation for output the host line cap DROPPED",
	"ESPC-03-C1-C8 / R23 — foreground terminal observation completeness R23c: emits NO trusted complete observation for output the character cap ELIDED",
	"ESPC-03-C1-C8 / R23 — foreground terminal observation completeness R23e: emits NO trusted fact for a NON-ZERO foreground exit, and preserves the exit error",
	"ESPC-03-C1-C8 / R23 — foreground terminal observation completeness R23e: emits NO trusted fact for a terminal CLOSED mid-command, and preserves that outcome",
	"ESPC-03-C1-C8 / R23 — foreground terminal observation completeness R23e: emits NO trusted fact for a non-inspection (execution) command even on complete exit+0",
	"ESPC-03-C1-C8 / R23 — foreground terminal observation completeness R23e: reaches the trusted consumer fold with the admitted identity and the exact job reference",
];

export const R23_TOOL_FULL_NAMES: readonly string[] = [
	"createVscodeRunCommandsTool uses the VS Code terminal when the execution mode is omitted",
	"createVscodeRunCommandsTool constructs a cmd tool from the stock array-valued Command Prompt profile",
	"createVscodeRunCommandsTool re-derives the description from the current profile on each read",
	"createVscodeRunCommandsTool keeps the prompted PowerShell edition until the next model request",
	"formatCommandForTerminal 'raw shell command'",
	"formatCommandForTerminal 'raw shell command with pipes and quot…'",
	"formatCommandForTerminal 'structured command with omitted args'",
	"formatCommandForTerminal 'structured shell command with omitted…'",
	"formatCommandForTerminal 'structured executable with explicit e…'",
	"formatCommandForTerminal 'structured executable with simple args'",
	"formatCommandForTerminal 'structured executable with spaced args'",
	"formatCommandForTerminal 'structured executable with apostrophe…'",
	"formatCommandForTerminal 'structured executable with empty arg'",
	"formatCommandForTerminal 'structured executable with shell meta…'",
	"formatCommandForTerminal 'structured executable with quoted args'",
	"formatCommandForTerminal quotes multiple structured args that need shell escaping",
	"executeForeground returns output as-is on success (no exit code captured)",
	"executeForeground returns output as-is when the exit code is 0",
	"executeForeground passes the caller's terminal profile through to getOrCreateTerminal",
	"executeForeground throws CommandExitError with the exit code on non-zero exit",
	"executeForeground caps buffered output lines instead of accumulating without bound",
	"executeForeground throws CommandExitError when the terminal closes mid-command, even with no exit code",
	"executeForeground throws an indeterminate CommandExitError when command completion cannot be observed",
	"executeForeground says markerless terminals will be preserved when completion cannot be observed",
	"executeForeground unregisters its foreground handle when the command completes normally",
	"executeForeground removes per-call listeners when the command completes",
	"executeForeground removes per-call and abort listeners when the command rejects",
	"executeForeground interrupts the running command in the terminal when the task is aborted",
	"executeForeground still cancels the task if interrupting the terminal throws",
	"executeForeground — Proceed While Running automatically proceeds after 300 seconds instead of blocking the agent turn",
	// ACT-CLINEMM-ESPC-03-C1-C14 — W3: MEASURED correction of the declared R23
	// roster for this file. The real canonical report for
	// apps/vscode/src/sdk/vscode-run-commands-tool.test.ts carries 55 titles
	// (55 assertions), not 38: the 17 titles below were reported as UNEXPECTED
	// by the strict receiver (SHARED_WITNESSES_R23_ASSERTION_COUNT:…:55 and
	// SHARED_WITNESSES_R23_NAMED_TEST_UNEXPECTED for each of them). They are
	// transcribed from the ACTUAL report, in report order, and they are the
	// remainder of the measured 77-case population (22 telemetry + 55 tool = 77).
	"executeForeground — Proceed While Running detach returns the partial output with the log file path, and later output lands in the log",
	"executeForeground — Proceed While Running does not label a detached unobserved command as completed in its log",
	"executeForeground — Proceed While Running does not label a detached terminal closure as completed in its log",
	"executeForeground — Proceed While Running records a command failure that occurs after detaching and closes the log",
	"executeForeground — Proceed While Running records a detached failure even after command output reaches the log cap",
	"executeForeground — Proceed While Running detaches each parallel command into its own log file",
	"executeForeground — Proceed While Running registers with the coordinator before terminal acquisition",
	"executeForeground — Proceed While Running unregisters when terminal acquisition fails",
	"executeForeground — Proceed While Running aborts during terminal acquisition without starting the command later",
	"executeForeground — Proceed While Running releases the reservation when acquisition and abort settle in the same promise turn",
	"executeForeground — Proceed While Running detach requested during terminal acquisition applies once the command starts",
	"executeForeground — Proceed While Running records terminal acquisition failure after detach in the promised log",
	"executeForeground — Proceed While Running records a detached process failure after the tool result settles",
	"executeForeground — Proceed While Running detaches a whole parallel batch even when one command is still awaiting its terminal",
	"executeForeground — Proceed While Running stops logging before a line that would exceed the size cap",
	"executeForeground — Proceed While Running applies the size cap to lines buffered before detach",
	"executeForeground — Proceed While Running freezes the partial output at detach while later output still reaches the log",
	...R23_TOOL_TAGGED_FULL_NAMES,
];

/** The 12 frozen C8 R23-tagged discriminators among the measured 77 cases. */
export const R23_TAGGED_FULL_NAMES: readonly string[] = [
	...R23_TOOL_TAGGED_FULL_NAMES,
	...R23_TELEMETRY_TAGGED_FULL_NAMES,
];

export const SHARED_NOVELTY_TITLES: readonly string[] = [
	"a continually NOVEL but IRRELEVANT sequence ACTUALLY TERMINATES at the bounded terminal stop",
	"the terminal predicate terminates a run whose recovery allowance is spent, with the canonical reason",
	"the novelty allowance is FINITE and is NOT automatically renewed by the novelty event that consumes it",
	"a novelty advance is a BOUNDED grace, not an unlimited exemption",
	"the allowance is FINITE: the graces are exhausted and further novel rounds are charged to the streak",
	"the run-scoped ceiling is never replenished by novelty",
];

export const SHARED_HISTORY_TITLES: readonly string[] = [
	"the observation history has a REAL finite retention bound under a long novelty sequence",
	"P1-02: the RETAINED UNION is ALSO explicitly bounded and saturates",
	"P1-02: BOTH retained collections saturate under a single oversized BATCH",
	"P1-02: the batch's COMPLETE evidence is preserved during the CURRENT decision",
	"P1-02: eviction CANNOT replenish the novelty grace",
	"the history does NOT accumulate duplicates",
	"repeat detection is PRESERVED: a repeated observation is still recognised as a repetition",
	"saturation or eviction cannot create unlimited novelty authority",
	"the ownership boundary is explicit: a PRODUCTIVE round resets the STREAK and the comparison reference",
	"the cumulative recovery accounting is preserved",
];

export const ESR01_TITLES: readonly string[] = [
	"reproduces the recorded decision sequence: charge at 5 and 10, terminal at 15",
	"qualified finite task-global composition ADMITS the recovery at run 4 (run 4→5)",
	"legacy composition (unretired run-wide authority) REFUSES at run 4 and never charges 4→5",
	"the shared admission predicate has one deterministic answer at every boundary",
	"legacy reports both_exhausted while the migrated composition reports episode_allowance_exhausted",
	"discharges the streak and the episode allowance, preserves the run counter",
	"conserves one charge and one delivery per attempt and one terminal application",
	"stops at the bounded terminal decision and dispatches nothing afterwards",
	"publishes the canonical stop reason and authority on the observed channels",
	"repeated identical trusted observations are charged to the streak like inspection",
	"a NOVEL trusted observation identity is a BOUNDED grace, never accepted progress",
	"the SAME envelope from an UNTRUSTED producer name grants no observation identity",
];

export const HOST_TITLES: readonly string[] = [
	"W3.1 (ESR-W01/W02): an intra-epoch repetition stops at the INCUMBENT threshold of five",
	"W3.2 (ESR-W03/W04, RETARGETED BY ESR-R01): NORMAL-completion continuation — Resume starts a FRESH repetition episode",
	"W4.1 (ESR-W05/W06, RETARGETED BY ESR-R01): entry-point EQUIVALENCE — neither entry reterminates on a stale count",
	"C02 (ESR-W10): a genuinely PRODUCTIVE post-Resume action continues normally",
	"W1.1 (C1-W01..W04): a GENUINE intra-epoch hard escalation, then production continue() reterminates on the FIRST post-Resume call",
	"C02b (C1-W08 CONTROL): after a GENUINE interruption, a DIFFERENT post-Resume observation does NOT trigger the retained heuristic",
	"C01b (C1-W07 CONTROL): a FRESH execution still escalates on five genuinely consecutive identical calls",
	"C03b (C1-W09 CONTROL, RETARGETED BY ESR-R01): REPEATED Resume — every epoch counts from a FRESH episode and grants NO allowance",
	"R1: an interrupted epoch's repetition episode does not decide the resumed epoch",
	"C04 (TASK-GLOBAL AUTHORITY): an exhausted task-global inference entitlement stays exhausted across Resume and is NOT replenished",
	"C05 (INTERNAL CONTINUATION CONSERVATION): an auth-retried attempt keeps its repetition episode",
];

export interface VitestWitnessExpectation {
	readonly phaseTag: string;
	readonly packageRel: string;
	readonly reportFileName: string;
	readonly logFileName: string;
	readonly expectedTotal: number;
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1: an expectation may bind the structured
	// report `fullName` (describe-prefixed identity) instead of the innermost
	// `title`. At least one of the two must be supplied.
	readonly files: ReadonlyArray<{
		readonly rel: string;
		readonly titles?: readonly string[];
		readonly fullNames?: readonly string[];
	}>;
}

interface VitestWitnessRun {
	readonly run: ChildRunResult;
	readonly reportAbs: string;
	readonly logArtifact: ComposedArtifact;
	readonly reportArtifact: ComposedArtifact | null;
	readonly failures: readonly string[];
	readonly actual: Record<string, unknown>;
}

/**
 * Run the incumbent vitest runner for one witness file set with a STRUCTURED
 * JSON report, then validate the report against the exact named-title roster.
 * A missing, skipped, renamed, foreign or stale report refuses qualification.
 */
function runVitestWitness(
	ctx: CampaignContext,
	phaseId: ComposedPhaseId,
	expectation: VitestWitnessExpectation,
): VitestWitnessRun {
	const dir = phaseDir(ctx, phaseId);
	const reportAbs = join(dir, expectation.reportFileName);
	const packageAbs = join(ctx.repoRoot, expectation.packageRel);
	const vitestAbs = join(ctx.repoRoot, VITEST_BIN_REL);
	const argv = [
		ctx.toolchain.node.path ?? "node",
		vitestAbs,
		"run",
		"--config",
		"vitest.config.ts",
		"--reporter=json",
		`--outputFile=${reportAbs}`,
		...expectation.files.map((file) => file.rel),
	];
	const run = runChild(argv, { cwd: packageAbs, timeoutMs: 900_000 });
	const logArtifact = writeArtifact(ctx, phaseId, expectation.logFileName, run.output);
	const failures: string[] = [];
	if (run.spawnFailed) failures.push(`${expectation.phaseTag}_SPAWN_FAILED`);
	if (run.timedOut) failures.push(`${expectation.phaseTag}_TIMED_OUT`);
	if (run.exit !== 0) failures.push(`${expectation.phaseTag}_NONZERO_EXIT:${String(run.exit)}`);

	let report: Record<string, unknown> | null = null;
	let reportArtifact: ComposedArtifact | null = null;
	if (!existsSync(reportAbs)) failures.push(`${expectation.phaseTag}_REPORT_MISSING`);
	else {
		reportArtifact = {
			path: toPosixRelative(ctx.repoRoot, reportAbs),
			sha256: sha256File(reportAbs),
		};
		try {
			report = JSON.parse(readFileSync(reportAbs, "utf8")) as Record<string, unknown>;
		} catch {
			failures.push(`${expectation.phaseTag}_REPORT_MALFORMED`);
		}
	}
	const actualFiles: Array<Record<string, unknown>> = [];
	if (report !== null) {
		validateVitestReport(ctx, expectation, report, actualFiles, failures);
	}
	return {
		run,
		reportAbs,
		logArtifact,
		reportArtifact,
		failures,
		actual: {
			files: actualFiles,
			totalTests: report?.numTotalTests ?? null,
			passedTests: report?.numPassedTests ?? null,
			failedTests: report?.numFailedTests ?? null,
			pendingTests: report?.numPendingTests ?? null,
			startTime: report?.startTime ?? null,
			exit: run.exit,
			timedOut: run.timedOut,
		},
	};
}

export function validateVitestReport(
	ctx: CampaignContext,
	expectation: VitestWitnessExpectation,
	report: Record<string, unknown>,
	actualFiles: Array<Record<string, unknown>>,
	failures: string[],
): void {
	if (report.success !== true) failures.push(`${expectation.phaseTag}_SUCCESS_NOT_TRUE`);
	if (report.numFailedTests !== 0) failures.push(`${expectation.phaseTag}_FAILED_TESTS:${String(report.numFailedTests)}`);
	if (report.numPendingTests !== 0) failures.push(`${expectation.phaseTag}_PENDING_TESTS:${String(report.numPendingTests)}`);
	if (report.numTodoTests !== 0) failures.push(`${expectation.phaseTag}_TODO_TESTS:${String(report.numTodoTests)}`);
	if (report.numTotalTests !== expectation.expectedTotal) {
		failures.push(`${expectation.phaseTag}_TOTAL_TESTS:${String(report.numTotalTests)}`);
	}
	if (report.numPassedTests !== expectation.expectedTotal) {
		failures.push(`${expectation.phaseTag}_PASSED_TESTS:${String(report.numPassedTests)}`);
	}
	// Freshness: the report must belong to THIS invocation, never a stale file.
	const startTime = report.startTime;
	if (typeof startTime !== "number" || startTime < ctx.invocationStartedAtMs - 5_000) {
		failures.push(`${expectation.phaseTag}_REPORT_NOT_FRESH:${String(startTime)}`);
	}
	const testResults = report.testResults;
	if (!Array.isArray(testResults)) {
		failures.push(`${expectation.phaseTag}_TEST_RESULTS_ABSENT`);
		return;
	}
	const expectedBySuffix = new Map(expectation.files.map((file) => [file.rel, file] as const));
	const matchedSuffixes = new Set<string>();
	for (const entry of testResults as Array<Record<string, unknown>>) {
		const name = typeof entry.name === "string" ? entry.name : "";
		const suffix = [...expectedBySuffix.keys()].find((candidate) => name.endsWith(`/${candidate}`));
		if (suffix === undefined) {
			failures.push(`${expectation.phaseTag}_FOREIGN_REPORT_FILE:${name}`);
			continue;
		}
		if (matchedSuffixes.has(suffix)) {
			failures.push(`${expectation.phaseTag}_DUPLICATE_REPORT_FILE:${suffix}`);
			continue;
		}
		matchedSuffixes.add(suffix);
		const expectationForFile = expectedBySuffix.get(suffix)!;
		const assertions = Array.isArray(entry.assertionResults)
			? (entry.assertionResults as Array<Record<string, unknown>>)
			: [];
		// ACT-CLINEMM-ESPC-03-C1-C14 — W1: an expectation binding `fullNames`
		// (describe-prefixed report identity) is compared against the report
		// `fullName`; the legacy `titles` expectation keeps comparing `title`.
		const identityField: "fullName" | "title" =
			expectationForFile.fullNames !== undefined ? "fullName" : "title";
		const expectedIdentities: readonly string[] =
			expectationForFile.fullNames ?? expectationForFile.titles ?? [];
		const identityOf = (assertion: Record<string, unknown>): string =>
			typeof assertion[identityField] === "string" ? (assertion[identityField] as string) : "";
		const passedTitles: string[] = [];
		const missingTitles: string[] = [];
		const unexpectedTitles: string[] = [];
		const duplicateIdentities: string[] = [];
		const notPassedTitles: string[] = [];
		const seenIdentities = new Set<string>();
		for (const assertion of assertions) {
			const identity = identityOf(assertion);
			const status = typeof assertion.status === "string" ? assertion.status : "unknown";
			if (seenIdentities.has(identity)) duplicateIdentities.push(identity);
			seenIdentities.add(identity);
			if (status !== "passed") notPassedTitles.push(`${identity}:${status}`);
		}
		for (const identity of expectedIdentities) {
			const found = assertions.find((assertion) => identityOf(assertion) === identity);
			if (found === undefined) missingTitles.push(identity);
			else if (found.status === "passed") passedTitles.push(identity);
			else missingTitles.push(identity);
		}
		for (const assertion of assertions) {
			const identity = identityOf(assertion);
			if (!expectedIdentities.includes(identity)) unexpectedTitles.push(identity);
		}
		if (entry.status !== "passed") failures.push(`${expectation.phaseTag}_FILE_NOT_PASSED:${suffix}`);
		if (assertions.length !== expectedIdentities.length) {
			failures.push(`${expectation.phaseTag}_ASSERTION_COUNT:${suffix}:${assertions.length}`);
		}
		for (const identity of duplicateIdentities) {
			failures.push(`${expectation.phaseTag}_DUPLICATE_TEST_IDENTITY:${identity}`);
		}
		for (const title of missingTitles) failures.push(`${expectation.phaseTag}_NAMED_TEST_MISSING:${title}`);
		for (const title of unexpectedTitles) failures.push(`${expectation.phaseTag}_NAMED_TEST_UNEXPECTED:${title}`);
		for (const entryLabel of notPassedTitles) {
			failures.push(`${expectation.phaseTag}_NAMED_TEST_NOT_PASSED:${entryLabel}`);
		}
		actualFiles.push({
			file: suffix,
			status: entry.status ?? null,
			assertions: assertions.length,
			passedTitles: passedTitles.length,
			missingTitles,
			unexpectedTitles,
		});
	}
	for (const suffix of expectedBySuffix.keys()) {
		if (!matchedSuffixes.has(suffix)) failures.push(`${expectation.phaseTag}_EXPECTED_FILE_ABSENT:${suffix}`);
	}
}

function runSharedWitnesses(ctx: CampaignContext): ComposedPhaseResult {
	const phaseId: ComposedPhaseId = "SHARED_WITNESSES";
	const expectation: VitestWitnessExpectation = {
		phaseTag: "SHARED_WITNESSES",
		packageRel: SHARED_PACKAGE_REL,
		reportFileName: "shared-witnesses-report.json",
		logFileName: "shared-witnesses.log",
		expectedTotal: 16,
		files: [
			{ rel: SHARED_NOVELTY_TEST, titles: SHARED_NOVELTY_TITLES },
			{ rel: SHARED_HISTORY_TEST, titles: SHARED_HISTORY_TITLES },
		],
	};
	const witnessRun = runVitestWitness(ctx, phaseId, expectation);
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): generated/compiled ARTIFACT
	// PROVENANCE through the INCUMBENT AFV authority (factory/scripts/
	// sdk-artifact-freshness.ts), never a Git-only assertion. The compiled
	// @cline/shared|llms|agents closure and the consumed dist files are prepared
	// and bound BEFORE the R23 witness consumes them, so a stale/mismatched
	// artifact refuses qualification. The preparation command is recorded
	// SEPARATELY from the two ordered witness invocations (never concealed and
	// never counted as a witness run).
	const afvArgv = [
		ctx.toolchain.bun.path ?? "bun",
		AFV_FRESHNESS_CLI,
		"--config",
		AFV_ROUTE_CONFIG,
		"--base-dir",
		AFV_ROUTE_BASE,
		"--specifiers",
		AFV_ROUTE_SPECIFIERS,
		"--route-profile",
		AFV_ROUTE_PROFILE,
	];
	const afvRun = runChild(afvArgv, { cwd: ctx.repoRoot, timeoutMs: 1_800_000 });
	const afvLogArtifact = writeArtifact(ctx, phaseId, "r23-artifact-freshness.log", afvRun.output);
	const afvReceiptArtifact = writeArtifact(ctx, phaseId, "r23-artifact-freshness.json", afvRun.stdout);
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): GENERATED PROTOS + INSTALLED ZOD
	// DEPENDENCY provenance, MEASURED live from the actual bytes the R23 witness
	// consumes (never a Git-blob claim). Registered expectations come from the
	// measured inventory, not from this receipt.
	const genProvenance = {
		generated: R23_GENERATED_PROTO_PATHS.map((p) => ({
			path: p,
			sha256: sha256File(join(ctx.repoRoot, p)),
		})),
		dependency: R23_ZOD_DEPENDENCY_PATHS.map((p) => ({
			path: p,
			version: /zod@([^/]+)/.exec(p)?.[1] ?? null,
			sha256: sha256File(join(ctx.repoRoot, p)),
		})),
	};
	const genProvenanceArtifact = writeArtifact(
		ctx,
		phaseId,
		"r23-generated-dependency-provenance.json",
		JSON.stringify(genProvenance, null, 1),
	);
	const genProvenanceUnreadable = [...genProvenance.generated, ...genProvenance.dependency].filter(
		(e) => e.sha256 === null,
	).length;
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1: the SECOND ordered witness binds the real
	// measured R23 apps/vscode population (77 cases across two files), so a
	// shared-only PASS can no longer be received as a complete stage.
	const r23Expectation: VitestWitnessExpectation = {
		phaseTag: "SHARED_WITNESSES_R23",
		packageRel: R23_PACKAGE_REL,
		reportFileName: "r23-vscode-report.json",
		logFileName: "r23-vscode.log",
		expectedTotal: R23_TOTAL_CASES,
		files: [
			{ rel: R23_TELEMETRY_TEST, fullNames: R23_TELEMETRY_FULL_NAMES },
			{ rel: R23_TOOL_TEST, fullNames: R23_TOOL_FULL_NAMES },
		],
	};
	const r23Run = runVitestWitness(ctx, phaseId, r23Expectation);
	const failures = [...witnessRun.failures, ...r23Run.failures];
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): AFV preparation failures refuse.
	if (afvRun.spawnFailed) failures.push("SHARED_WITNESSES_AFV_SPAWN_FAILED");
	if (afvRun.timedOut) failures.push("SHARED_WITNESSES_AFV_TIMED_OUT");
	if (afvRun.exit !== 0) failures.push(`SHARED_WITNESSES_AFV_NONZERO_EXIT:${String(afvRun.exit)}`);
	let afvOutcome: string | null = null;
	let afvOk: boolean | null = null;
	try {
		const parsed = JSON.parse(afvRun.stdout) as { outcome?: unknown; ok?: unknown };
		afvOutcome = typeof parsed.outcome === "string" ? parsed.outcome : null;
		afvOk = typeof parsed.ok === "boolean" ? parsed.ok : null;
	} catch {
		failures.push("SHARED_WITNESSES_AFV_RECEIPT_MALFORMED");
	}
	if (afvOk !== true) failures.push("SHARED_WITNESSES_AFV_NOT_OK");
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): an unreadable generated/dependency
	// artifact is a refusal, never a silent omission.
	if (genProvenanceUnreadable > 0) {
		failures.push(`SHARED_WITNESSES_GENERATED_DEPENDENCY_UNREADABLE:${genProvenanceUnreadable}`);
	}
	const artifacts: ComposedArtifact[] = [
		witnessRun.logArtifact,
		r23Run.logArtifact,
		afvLogArtifact,
		afvReceiptArtifact,
		genProvenanceArtifact,
	];
	if (witnessRun.reportArtifact !== null) artifacts.unshift(witnessRun.reportArtifact);
	if (r23Run.reportArtifact !== null) artifacts.unshift(r23Run.reportArtifact);
	const commands: ComposedCommand[] = [phaseCommand(witnessRun.run), phaseCommand(r23Run.run)];
	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		command: commands[0]!,
		commands,
		executionCount: 2,
		expected: {
			totalTests: 16,
			allPassed: true,
			freshReport: true,
			files: expectation.files.map((file) => ({
				file: file.rel,
				namedTests: (file.titles ?? []).length,
			})),
			r23: {
				package: R23_PACKAGE_REL,
				totalTests: R23_TOTAL_CASES,
				r23Tagged: R23_TAGGED_FULL_NAMES.length,
				files: r23Expectation.files.map((file) => ({
					file: file.rel,
					namedTests: (file.fullNames ?? []).length,
				})),
			},
		},
		actual: {
			...witnessRun.actual,
			r23: r23Run.actual,
			afv: { outcome: afvOutcome, ok: afvOk },
			artifactPreparation: phaseCommand(afvRun),
		},
		artifacts,
		failureReasons: failures,
	};
}

function runF08Correspondence(ctx: CampaignContext): ComposedPhaseResult {
	const phaseId: ComposedPhaseId = "F08_CORRESPONDENCE";
	const esr = runVitestWitness(ctx, phaseId, {
		phaseTag: "F08_ESR01",
		packageRel: AGENTS_PACKAGE_REL,
		reportFileName: "esr01-report.json",
		logFileName: "esr01-vitest.log",
		expectedTotal: 12,
		files: [{ rel: ESR01_TEST_REL, titles: ESR01_TITLES }],
	});
	const host = runVitestWitness(ctx, phaseId, {
		phaseTag: "F08_HOST",
		packageRel: CORE_PACKAGE_REL,
		reportFileName: "host-report.json",
		logFileName: "host-vitest.log",
		expectedTotal: 11,
		files: [{ rel: HOST_TEST_REL, titles: HOST_TITLES }],
	});
	const failures = [...esr.failures, ...host.failures];
	const artifacts: ComposedArtifact[] = [esr.logArtifact, host.logArtifact];
	if (esr.reportArtifact !== null) artifacts.unshift(esr.reportArtifact);
	if (host.reportArtifact !== null) artifacts.unshift(host.reportArtifact);
	const commands: ComposedCommand[] = [phaseCommand(esr.run), phaseCommand(host.run)];

	const dir = phaseDir(ctx, phaseId);
	const tOut = join(dir, "t-correspondence.json");
	let tRun: ChildRunResult | null = null;
	let tReceipt: Record<string, unknown> | null = null;
	const actualT = {
		allMatch: null as unknown,
		rows: {} as Record<string, string>,
		modelSha256: null as unknown,
		esrSha256: null as unknown,
		hostSha256: null as unknown,
		esrReportSha256: null as unknown,
		hostReportSha256: null as unknown,
		harnessSha256: null as unknown,
		evidenceLabel: null as unknown,
	};

	if (failures.length === 0) {
		const argv = [
			ctx.toolchain.bun.path ?? "bun",
			F08_T_FRESH_HARNESS,
			"--esr-report",
			esr.reportAbs,
			"--host-report",
			host.reportAbs,
			"--out",
			tOut,
		];
		tRun = runChild(argv, { cwd: ctx.repoRoot, timeoutMs: 300_000 });
		commands.push(phaseCommand(tRun));
		artifacts.push(writeArtifact(ctx, phaseId, "t-correspondence.log", tRun.output));
		if (tRun.spawnFailed) failures.push("F08_T_SPAWN_FAILED");
		if (tRun.timedOut) failures.push("F08_T_TIMED_OUT");
		if (tRun.exit !== 0) failures.push(`F08_T_NONZERO_EXIT:${String(tRun.exit)}`);
		if (!existsSync(tOut)) failures.push("F08_T_RECEIPT_MISSING");
		else {
			artifacts.push({ path: toPosixRelative(ctx.repoRoot, tOut), sha256: sha256File(tOut) });
			try {
				tReceipt = JSON.parse(readFileSync(tOut, "utf8")) as Record<string, unknown>;
			} catch {
				failures.push("F08_T_RECEIPT_MALFORMED");
			}
		}
		if (tReceipt !== null) {
			actualT.allMatch = tReceipt.allMatch;
			actualT.evidenceLabel = tReceipt.evidenceLabel ?? null;
			const rows = tReceipt.rows;
			if (!Array.isArray(rows)) failures.push("F08_T_ROWS_NOT_ARRAY");
			else {
				const seen: string[] = [];
				for (const raw of rows as Array<Record<string, unknown>>) {
					const id = typeof raw.row === "string" ? raw.row : "(unlabelled)";
					seen.push(id);
					actualT.rows[id] = raw.status === "MATCH" ? "MATCH" : "MISMATCH";
					if (raw.status !== "MATCH") failures.push(`F08_T_ROW_MISMATCH:${id}`);
				}
				if (JSON.stringify(seen) !== JSON.stringify(["T1", "T2", "T3", "T4"])) {
					failures.push(`F08_T_ROW_POPULATION:observed=${seen.join(",")}`);
				}
			}
			if (tReceipt.allMatch !== true) failures.push("F08_T_ALL_MATCH_NOT_TRUE");
			const model = tReceipt.model as Record<string, unknown> | undefined;
			const witnesses = tReceipt.witnesses as Record<string, Record<string, unknown>> | undefined;
			const receipts = tReceipt.receipts as Record<string, Record<string, unknown>> | undefined;
			const harness = tReceipt.harness as Record<string, unknown> | undefined;
			actualT.modelSha256 = model?.sha256 ?? null;
			actualT.esrSha256 = witnesses?.esr01?.sha256 ?? null;
			actualT.hostSha256 = witnesses?.hostStopResume?.sha256 ?? null;
			actualT.esrReportSha256 = receipts?.esr?.sha256 ?? null;
			actualT.hostReportSha256 = receipts?.host?.sha256 ?? null;
			actualT.harnessSha256 = harness?.sha256 ?? null;
			if (actualT.modelSha256 !== sha256File(join(ctx.repoRoot, F08_MODEL_REL))) {
				failures.push("F08_T_MODEL_DIGEST_MISMATCH");
			}
			if (actualT.esrSha256 !== sha256File(join(ctx.repoRoot, ESR01_TEST_REPO_REL))) {
				failures.push("F08_T_ESR_WITNESS_DIGEST_MISMATCH");
			}
			if (actualT.hostSha256 !== sha256File(join(ctx.repoRoot, HOST_TEST_REPO_REL))) {
				failures.push("F08_T_HOST_WITNESS_DIGEST_MISMATCH");
			}
			if (actualT.esrReportSha256 !== sha256File(esr.reportAbs)) {
				failures.push("F08_T_ESR_REPORT_DIGEST_MISMATCH");
			}
			if (actualT.hostReportSha256 !== sha256File(host.reportAbs)) {
				failures.push("F08_T_HOST_REPORT_DIGEST_MISMATCH");
			}
			if (actualT.harnessSha256 !== sha256File(join(ctx.repoRoot, F08_T_FRESH_HARNESS))) {
				failures.push("F08_T_HARNESS_DIGEST_MISMATCH");
			}
			if (actualT.evidenceLabel !== "SYNTHETIC_REAL") failures.push("F08_T_EVIDENCE_LABEL_UNEXPECTED");
		}
	} else {
		failures.push("F08_T_NOT_RUN:WITNESS_REPORTS_INVALID");
	}

	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		command: tRun === null ? phaseCommand(host.run) : phaseCommand(tRun),
		commands,
		executionCount: commands.length,
		expected: {
			rows: ["T1", "T2", "T3", "T4"],
			allMatch: true,
			evidenceLabel: "SYNTHETIC_REAL",
			esrTests: 12,
			hostTests: 11,
		},
		actual: {
			esr: esr.actual,
			host: host.actual,
			correspondence: actualT,
		},
		artifacts,
		failureReasons: failures,
	};
}

if (import.meta.main) {
	const result = runCampaign(process.argv.slice(2));
	if (result.stdout) process.stdout.write(result.stdout);
	if (result.stderr) process.stderr.write(result.stderr);
	process.exit(result.exitCode);
}
