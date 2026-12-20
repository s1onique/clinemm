/**
 * ACT-CLINEMM-VTK-CQ-02 — deterministic, repository-owned, READ-ONLY
 * qualification freshness status authority.
 *
 * DEVELOPMENT-ONLY. This is an observation entrypoint: it never awards a new
 * assurance level, never executes a receipt-supplied command, never schedules or
 * retries anything and never mutates the repository. It reads ONE pinned
 * committed snapshot (a single resolved commit/tree, never mixing HEAD reads)
 * plus the incumbent registration/receipt/evidence surfaces and reports a
 * multi-axis observation per subject:
 *
 *   historical assurance  — unchanged historical acceptance fact
 *   source/input freshness — MATCHED / CHANGED / INCOMPLETE
 *   requalification readiness — READY / BLOCKED / UNKNOWN
 *   overall applicability — CURRENT / STALE / UNKNOWN / NOT_QUALIFIED
 *   action                — REUSE / registered requalification candidate /
 *                           acquire evidence / recon-or-contract review / report only
 *
 * Aggregate applicability priority (stable and tested):
 *   NOT_QUALIFIED            no qualification exists (declared NOT_QUALIFIED, no binding)
 *   UNKNOWN (baseline gate)  no valid accepted baseline for the exact subject/scope
 *                            (a proven source mismatch stays visible on the
 *                            freshness axis; it is NOT reported as STALE because a
 *                            STALE claim requires a valid accepted historical baseline)
 *   STALE                    valid baseline + a proven load-bearing input/toolchain
 *                            change (or an invalidated dependency) — a proven change
 *                            is never hidden by an unknown elsewhere
 *   UNKNOWN                  valid baseline, no proven change, but completeness/
 *                            authorization cannot be established (legacy partial
 *                            binding, unrecorded solver identity, unobservable
 *                            artifact, unresolved/cyclic dependency)
 *   CURRENT                  valid baseline + complete binding + matching inputs +
 *                            consistent toolchain + resolved CURRENT dependencies
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { writeFileSync } from "node:fs";
import {
	buildRegistrations,
	CQ01_CENSUS_PATH,
	GATE_FLAKE_LOCK_PATH,
	GATE_KERNEL_RECEIPT,
	GATE_LOCKFILE_PATH,
	GATE_PACKAGE_JSON_PATH,
	type GateKernelBinding,
	type GateTargetBinding,
	type HistoricalDisposition,
	type ManifestBinding,
	type Registration,
	type SubjectKind,
} from "./registrations.ts";

export const CQ02_STATUS_SCHEMA = "cq02-freshness-status-v1";
export const CQ02_STATUS_POLICY_VERSION = "cq02-status-policy-v1";

export type FreshnessStatus = "MATCHED" | "CHANGED" | "INCOMPLETE";
export type ReadinessStatus = "READY" | "BLOCKED" | "UNKNOWN";
export type ApplicabilityStatus = "CURRENT" | "STALE" | "UNKNOWN" | "NOT_QUALIFIED";
export type BindingCompleteness = "COMPLETE_WHOLE_FILE" | "LEGACY_PARTIAL" | "NONE";
export type ToolchainIdentityStatus = "MATCHED" | "CHANGED" | "INCOMPLETE";
export type ActionClass =
	| "REUSE"
	| "REGISTERED_REQUALIFICATION_CANDIDATE"
	| "ACQUIRE_EVIDENCE"
	| "RECON_OR_CONTRACT_REVIEW"
	| "REPORT_ONLY";

export interface TypedReason {
	readonly code: string;
	readonly detail?: string;
}

/** A single pinned committed snapshot. All reads are immutable Git objects. */
export interface SnapshotEntry {
	readonly path: string;
	readonly exists: boolean;
	readonly objectType: "blob" | "tree" | "symlink" | "commit" | "absent" | "unknown";
	readonly mode: string | null;
	readonly sha256: string | null;
	readonly bytes: Buffer | null;
}

export interface Snapshot {
	readonly ref: string;
	readonly commit: string | null;
	readonly tree: string | null;
	read(path: string): SnapshotEntry;
	readText(path: string): string | null;
}

export interface HostToolObservation {
	readonly dafny: string | null;
	readonly node: string | null;
	readonly bun: string | null;
	readonly recordedToolPath: { readonly path: string; readonly observed: "present" | "absent" } | null;
	readonly probeErrors: readonly string[];
}

const ABSENT = (path: string): SnapshotEntry => ({
	path,
	exists: false,
	objectType: "absent",
	mode: null,
	sha256: null,
	bytes: null,
});

export function sha256Hex(data: Buffer | string): string {
	return createHash("sha256").update(data).digest("hex");
}

function git(repoRoot: string, args: readonly string[]): { ok: boolean; stdout: Buffer; stderr: string } {
	const r = spawnSync("git", args, { cwd: repoRoot, encoding: "buffer", maxBuffer: 256 * 1024 * 1024 });
	if (r.status !== 0 || r.stdout === null) {
		return { ok: false, stdout: Buffer.alloc(0), stderr: r.stderr ? r.stderr.toString("utf8") : "git failed" };
	}
	return { ok: true, stdout: r.stdout as Buffer, stderr: "" };
}

/**
 * A committed snapshot pinned to ONE resolved commit + tree. Every read goes
 * through `git ls-tree` / `git cat-file` against that commit, never the working
 * tree, so dirty bytes and concurrent HEAD moves cannot influence a result.
 * Digests are cached per path and per blob oid, so repeated inputs are hashed
 * once within one invocation (no persistent cache infrastructure).
 */
export class GitSnapshot implements Snapshot {
	readonly ref: string;
	readonly commit: string | null;
	readonly tree: string | null;
	private readonly repoRoot: string;
	private readonly lsTreeCache = new Map<string, { mode: string; type: string; oid: string; path: string } | null>();
	private readonly blobCache = new Map<string, { sha256: string; bytes: Buffer }>();
	private readonly entryCache = new Map<string, SnapshotEntry>();

	constructor(repoRoot: string, ref: string) {
		this.repoRoot = repoRoot;
		this.ref = ref;
		const commitRes = git(repoRoot, ["rev-parse", "--verify", `${ref}^{commit}`]);
		this.commit = commitRes.ok ? commitRes.stdout.toString("utf8").trim() : null;
		if (this.commit !== null) {
			const treeRes = git(repoRoot, ["rev-parse", `${this.commit}^{tree}`]);
			this.tree = treeRes.ok ? treeRes.stdout.toString("utf8").trim() : null;
		} else {
			this.tree = null;
		}
	}

	private lsTree(path: string): { mode: string; type: string; oid: string; path: string } | null {
		if (this.lsTreeCache.has(path)) return this.lsTreeCache.get(path) ?? null;
		let result: { mode: string; type: string; oid: string; path: string } | null = null;
		if (this.commit !== null) {
			const r = git(this.repoRoot, ["ls-tree", "-z", this.commit, "--", path]);
			if (r.ok && r.stdout.length > 0) {
				const record = r.stdout.toString("utf8").split("\u0000")[0] ?? "";
				const tab = record.indexOf("\t");
				if (tab > 0) {
					const [mode, type, oid] = record.slice(0, tab).split(" ");
					const entryPath = record.slice(tab + 1);
					result = { mode: mode ?? "", type: type ?? "", oid: oid ?? "", path: entryPath };
				}
			}
		}
		this.lsTreeCache.set(path, result);
		return result;
	}

	read(path: string): SnapshotEntry {
		if (this.entryCache.has(path)) return this.entryCache.get(path) as SnapshotEntry;
		const entry = this.readUncached(path);
		this.entryCache.set(path, entry);
		return entry;
	}

	private readUncached(path: string): SnapshotEntry {
		if (this.commit === null) return ABSENT(path);
		const record = this.lsTree(path);
		if (record === null) return ABSENT(path);
		if (record.type === "tree") {
			return { path, exists: true, objectType: "tree", mode: record.mode, sha256: null, bytes: null };
		}
		if (record.type === "commit") {
			return { path, exists: true, objectType: "commit", mode: record.mode, sha256: null, bytes: null };
		}
		if (record.type !== "blob") {
			return { path, exists: true, objectType: "unknown", mode: record.mode, sha256: null, bytes: null };
		}
		// A symlink is stored as a blob with mode 120000 — its bytes are the link
		// target, not the file content. Treat it as a distinct object type.
		if (record.mode === "120000") {
			return { path, exists: true, objectType: "symlink", mode: record.mode, sha256: null, bytes: null };
		}
		let blob = this.blobCache.get(record.oid);
		if (blob === undefined) {
			const cat = git(this.repoRoot, ["cat-file", "blob", record.oid]);
			if (!cat.ok) return ABSENT(path);
			blob = { bytes: cat.stdout, sha256: sha256Hex(cat.stdout) };
			this.blobCache.set(record.oid, blob);
		}
		return { path, exists: true, objectType: "blob", mode: record.mode, sha256: blob.sha256, bytes: blob.bytes };
	}

	readText(path: string): string | null {
		const e = this.read(path);
		return e.objectType === "blob" && e.bytes !== null ? e.bytes.toString("utf8") : null;
	}
}

export interface SnapshotOverride {
	readonly delete?: boolean;
	/** Rename target: this path mirrors another path's bytes from the base snapshot. */
	readonly aliasOf?: string;
	readonly typeChangeTo?: "symlink" | "tree";
	readonly replaceText?: string;
	readonly transformText?: (text: string) => string;
}

/**
 * In-memory snapshot overrides layered on a read-only base snapshot. Used for
 * executable controls without ever mutating the repository: the base is the
 * real committed snapshot, and each control changes only targeted path reads.
 */
export class FixtureSnapshot implements Snapshot {
	readonly ref: string;
	readonly commit: string | null;
	readonly tree: string | null;
	private readonly base: Snapshot | null;
	private readonly overrides: Record<string, SnapshotOverride>;

	constructor(base: Snapshot | null, overrides: Record<string, SnapshotOverride> = {}) {
		this.base = base;
		this.overrides = overrides;
		this.ref = base?.ref ?? "fixture";
		this.commit = base?.commit ?? null;
		this.tree = base?.tree ?? null;
	}

	read(path: string): SnapshotEntry {
		const o = this.overrides[path];
		if (o !== undefined) {
			if (o.delete === true) return ABSENT(path);
			if (o.aliasOf !== undefined) {
				const src = this.base ? this.base.read(o.aliasOf) : ABSENT(o.aliasOf);
				return { ...src, path };
			}
			if (o.typeChangeTo !== undefined) {
				return {
					path,
					exists: true,
					objectType: o.typeChangeTo,
					mode: o.typeChangeTo === "symlink" ? "120000" : "040000",
					sha256: null,
					bytes: null,
				};
			}
			if (o.replaceText !== undefined) {
				const bytes = Buffer.from(o.replaceText, "utf8");
				return { path, exists: true, objectType: "blob", mode: "100644", sha256: sha256Hex(bytes), bytes };
			}
			if (o.transformText !== undefined) {
				const baseText = this.base ? this.base.readText(path) : null;
				if (baseText === null) return ABSENT(path);
				const bytes = Buffer.from(o.transformText(baseText), "utf8");
				return { path, exists: true, objectType: "blob", mode: "100644", sha256: sha256Hex(bytes), bytes };
			}
		}
		return this.base ? this.base.read(path) : ABSENT(path);
	}

	readText(path: string): string | null {
		const e = this.read(path);
		return e.objectType === "blob" && e.bytes !== null ? e.bytes.toString("utf8") : null;
	}
}

/**
 * Host-local observation. INFORMATIONAL ONLY: the observer's PATH or unrelated
 * Node installation is never the selected qualification environment, and no
 * host observation is allowed to change the source-freshness verdict.
 */
export function probeHostEnvironment(recordedZ3Path: string | null): HostToolObservation {
	const probe = (cmd: string, arg: string): string | null => {
		try {
			const r = spawnSync(cmd, [arg], { encoding: "utf8", timeout: 4000 });
			if (r.status === 0 && typeof r.stdout === "string") {
				const first = r.stdout.trim().split("\n")[0]?.trim();
				return first && first.length > 0 ? first : null;
			}
		} catch {
			/* tool absent — that is an observation, not an error */
		}
		return null;
	};
	const dafny = probe("dafny", "--version");
	const node = probe("node", "--version");
	const bun = probe("bun", "--version");
	let recordedToolPath: HostToolObservation["recordedToolPath"] = null;
	if (recordedZ3Path !== null && recordedZ3Path.length > 0 && recordedZ3Path !== "unresolved") {
		let observed: "present" | "absent" = "absent";
		try {
			observed = existsSync(recordedZ3Path) ? "present" : "absent";
		} catch {
			observed = "absent";
		}
		recordedToolPath = { path: recordedZ3Path, observed };
	}
	return { dafny, node, bun, recordedToolPath, probeErrors: [] };
}

export const SUPPRESSED_OBSERVER: HostToolObservation = {
	dafny: null,
	node: null,
	bun: null,
	recordedToolPath: null,
	probeErrors: ["observer-host-suppressed"],
};

/**
 * The result of parsing ONE acceptance receipt for ONE subject. Acceptance is
 * derived from the receipt's actual accepted-verdict / scope / subject-token /
 * model-sha / verified-count facts — never from a file name, a manifest's mere
 * existence, a substring token or a self-declared PASS.
 */
export interface ParsedBaseline {
	readonly parseError: string | null;
	readonly acceptanceValid: boolean;
	readonly acceptanceReasons: readonly TypedReason[];
	readonly recordedInputs: Readonly<Record<string, string>>;
	readonly recordedTools: Readonly<Record<string, string>>;
	readonly recordedPinnedEnv: Readonly<Record<string, string>>;
	readonly recordedSchemaVersion: string | null;
	readonly recordedToolPath: string | null;
}

function failedBaseline(code: string, detail?: string): ParsedBaseline {
	return {
		parseError: code,
		acceptanceValid: false,
		acceptanceReasons: [{ code, detail }],
		recordedInputs: {},
		recordedTools: {},
		recordedPinnedEnv: {},
		recordedSchemaVersion: null,
		recordedToolPath: null,
	};
}

type Json = Record<string, unknown>;
function asObj(v: unknown): Json | null {
	return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
}
function str(v: unknown): string | null {
	return typeof v === "string" && v.length > 0 ? v : null;
}
function num(v: unknown): number | null {
	return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function parseGateKernelReceipt(text: string, binding: GateKernelBinding): ParsedBaseline {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return failedBaseline("RECEIPT_PARSE_ERROR", binding.receiptPath);
	}
	const entries = Array.isArray(json) ? json : ((asObj(json)?.receipts ?? asObj(json)?.entries) as unknown);
	if (!Array.isArray(entries)) return failedBaseline("RECEIPT_PARSE_ERROR", "no-entry-array");
	const reasons: TypedReason[] = [];
	const byScope = new Map<string, Json>();
	for (const raw of entries) {
		const e = asObj(raw);
		const scope = e !== null ? str(e.scope) : null;
		if (e !== null && scope !== null) byScope.set(scope, e);
	}
	for (const scope of binding.requiredScopes) {
		const e = byScope.get(scope);
		if (e === undefined) {
			reasons.push({ code: "RECEIPT_SCOPE_MISSING", detail: scope });
			continue;
		}
		if (str(e.verdict) !== "PASS") {
			reasons.push({ code: "RECEIPT_VERDICT_NOT_PASS", detail: `${scope}=${String(e.verdict)}` });
		}
		const actId = str(e.act_id);
		if (actId === null || !actId.includes(binding.receiptSubjectMarker)) {
			reasons.push({ code: "RECEIPT_SUBJECT_MARKER_MISMATCH", detail: scope });
		}
	}
	const recordedInputs: Record<string, string> = {};
	const recordedTools: Record<string, string> = {};
	const recordedPinnedEnv: Record<string, string> = {};
	const primary = byScope.get(binding.primaryScope);
	let recordedSchemaVersion: string | null = null;
	if (primary !== undefined) {
		recordedSchemaVersion = str(primary.schema_version);
		const kernel = asObj(asObj(primary.kernels)?.[binding.overlayId]);
		if (kernel === null) {
			reasons.push({ code: "RECEIPT_KERNEL_MISSING", detail: binding.overlayId });
		} else {
			if (num(kernel.verification_errors) !== 0) {
				reasons.push({
					code: "KERNEL_VERIFICATION_ERRORS",
					detail: `${binding.overlayId}=${String(kernel.verification_errors)}`,
				});
			}
			if (num(kernel.verification_timeouts) !== 0) {
				reasons.push({
					code: "KERNEL_VERIFICATION_TIMEOUTS",
					detail: `${binding.overlayId}=${String(kernel.verification_timeouts)}`,
				});
			}
			const perDecl = Array.isArray(kernel.per_declaration) ? kernel.per_declaration : [];
			const decl = perDecl.map(asObj).find((d) => d !== null && str(d.symbol) === binding.kernelSymbol) ?? null;
			if (decl === null) {
				reasons.push({ code: "KERNEL_DECLARATION_MISSING", detail: binding.kernelSymbol });
			} else if ((num(decl.verified) ?? 0) < 1) {
				reasons.push({ code: "KERNEL_DECLARATION_NOT_VERIFIED", detail: binding.kernelSymbol });
			}
			const ps = asObj(primary.production_sources);
			const runners = asObj(primary.runner_identities);
			const declClosure = asObj(primary.declaration_closure_identities);
			for (const req of binding.requiredInputs) {
				let sha: string | null = null;
				if (req.role === "overlay") sha = str(kernel.overlay_sha256);
				else if (req.role === "frozen-contract") sha = str(kernel.frozen_contract_sha256);
				else if (req.role === "production-source" || req.role === "declaration-source") {
					sha = str(ps?.[req.path]) ?? str(declClosure?.[req.path]);
				} else if (req.role === "lockfile") sha = str(primary.lockfile_sha256);
				else if (req.role === "runner") sha = str(runners?.[req.path]);
				if (sha !== null) recordedInputs[req.path] = sha;
			}
		}
		const eff = asObj(primary.effective_tool_identities);
		const solver = asObj(eff?.solver);
		const env = asObj(eff?.environment);
		for (const key of ["dafny", "node", "bun", "lemmascript"] as const) {
			const v = str(primary[key]);
			if (v !== null) recordedTools[key] = v;
		}
		const z3Path = str(primary.z3_path);
		if (z3Path !== null) recordedTools.z3_path = z3Path;
		const z3Version = str(eff?.z3_version) ?? str(solver?.version) ?? str(primary.z3_version);
		if (z3Version !== null) recordedTools.z3_version = z3Version;
		const pinnedRev = str(env?.nixpkgs_rev) ?? str(primary.pinned_nixpkgs_rev);
		if (pinnedRev !== null) recordedPinnedEnv.nixpkgs_rev = pinnedRev;
		const flakeSha = str(env?.flake_lock_sha256);
		if (flakeSha !== null) recordedPinnedEnv.flake_lock_sha256 = flakeSha;
	}
	return {
		parseError: null,
		acceptanceValid: reasons.length === 0,
		acceptanceReasons: reasons,
		recordedInputs,
		recordedTools,
		recordedPinnedEnv,
		recordedSchemaVersion,
		recordedToolPath: str(recordedTools.z3_path),
	};
}

export function parseGateTargetReceipt(text: string, binding: GateTargetBinding): ParsedBaseline {
	const kv: Record<string, string> = {};
	const recordedInputs: Record<string, string> = {};
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (line.length === 0) continue;
		if (line.startsWith(binding.bindPrefix)) {
			const rest = line.slice(binding.bindPrefix.length).trim();
			const eq = rest.lastIndexOf("=");
			if (eq > 0) recordedInputs[rest.slice(0, eq).trim()] = rest.slice(eq + 1).trim();
			continue;
		}
		const eq = line.indexOf("=");
		if (eq > 0) kv[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
	}
	const reasons: TypedReason[] = [];
	const passVal = kv[binding.passKey];
	if (passVal !== "PASS") {
		reasons.push({ code: "RECEIPT_VERDICT_NOT_PASS", detail: `${binding.passKey}=${passVal ?? "missing"}` });
	}
	const tid = kv[binding.targetIdKey];
	if (tid !== binding.targetId) {
		reasons.push({ code: "RECEIPT_TARGET_ID_MISMATCH", detail: `${binding.targetIdKey}=${tid ?? "missing"}` });
	}
	const modelSha = kv[binding.modelShaKey];
	if (modelSha !== binding.expectedModelSha) {
		reasons.push({ code: "RECEIPT_MODEL_SHA_MISMATCH", detail: binding.modelShaKey });
	}
	const verifiedRaw = kv[binding.verifiedKey];
	const verified = verifiedRaw !== undefined ? Number(verifiedRaw) : Number.NaN;
	if (!Number.isFinite(verified) || verified !== binding.expectedVerified) {
		reasons.push({
			code: "RECEIPT_VERIFIED_COUNT_MISMATCH",
			detail: `${binding.verifiedKey}=${verifiedRaw ?? "missing"}`,
		});
	}
	const recordedTools: Record<string, string> = {};
	if (binding.dafnyKey !== null) {
		const dv = kv[binding.dafnyKey];
		if (dv !== undefined) recordedTools.dafny = dv;
	}
	if (Object.keys(recordedInputs).length === 0) {
		reasons.push({ code: "RECEIPT_NO_BINDINGS", detail: binding.bindPrefix.trim() });
	}
	return {
		parseError: null,
		acceptanceValid: reasons.length === 0,
		acceptanceReasons: reasons,
		recordedInputs,
		recordedTools,
		recordedPinnedEnv: {},
		recordedSchemaVersion: null,
		recordedToolPath: null,
	};
}

/**
 * A SHA-256 manifest is an integrity/binding surface, NOT a proof verdict. This
 * parser only extracts recorded input digests; acceptance is bound separately to
 * the terminal disposition + verification log of the accepted qualification.
 */
export function parseManifestReceipt(
	manifestText: string,
	reportText: string | null,
	verificationText: string | null,
	binding: ManifestBinding,
): ParsedBaseline {
	const reasons: TypedReason[] = [];
	const recordedInputs: Record<string, string> = {};
	const bases = binding.manifestSectionBases;
	const exclude = new Set(binding.manifestExcludeSections);
	let currentSection: string | null = null;
	for (const raw of manifestText.split(/\r?\n/)) {
		const line = raw.trimEnd();
		if (line.startsWith("# ")) {
			currentSection = line;
			continue;
		}
		if (currentSection === null || exclude.has(currentSection)) continue;
		if (!(currentSection in bases)) continue;
		const m = /^([0-9a-f]{64})\s+(.+)$/.exec(line.trim());
		if (m === null) continue;
		const rel = m[2].trim();
		const base = bases[currentSection];
		const fullPath = base.length > 0 ? `${base}/${rel}` : rel;
		recordedInputs[fullPath] = m[1];
	}

	// Bind the integrity surface to the accepted qualification verdict.
	const acc = binding.acceptance;
	if (reportText === null) {
		reasons.push({ code: "ACCEPTANCE_REPORT_MISSING", detail: acc.reportPath });
	} else {
		let dispositionValue: string | null = null;
		for (const raw of reportText.split(/\r?\n/)) {
			const line = raw.trim();
			if (line.startsWith(`${acc.dispositionKey}=`)) {
				dispositionValue = line.slice(acc.dispositionKey.length + 1).trim();
				break;
			}
		}
		if (dispositionValue === null) {
			reasons.push({ code: "ACCEPTANCE_DISPOSITION_MISSING", detail: acc.dispositionKey });
		} else if (
			!dispositionValue.startsWith(acc.requiredDispositionPrefix) ||
			!dispositionValue.includes(acc.requiredScopeLabel)
		) {
			reasons.push({ code: "ACCEPTANCE_DISPOSITION_MISMATCH", detail: dispositionValue });
		}
	}
	if (verificationText === null) {
		reasons.push({ code: "VERIFICATION_LOG_MISSING", detail: acc.verificationLogPath });
	} else {
		for (const exp of acc.expectedVerify) {
			const needle = `Dafny program verifier finished with ${exp.verified} verified, ${exp.errors} errors`;
			if (!verificationText.includes(needle)) {
				reasons.push({ code: "VERIFICATION_RESULT_MISMATCH", detail: exp.file });
			}
		}
		const zeroExits = (verificationText.match(/verify_exit=0/g) ?? []).length;
		if (zeroExits < acc.expectedVerify.length) {
			reasons.push({ code: "VERIFICATION_NONZERO_EXIT", detail: `zero-exits=${zeroExits}` });
		}
		const fixedDafny = binding.recordedToolsFixed.dafny;
		if (fixedDafny !== undefined && !verificationText.includes(fixedDafny)) {
			reasons.push({ code: "TOOLCHAIN_VERSION_NOT_OBSERVED", detail: `dafny ${fixedDafny}` });
		}
	}
	if (Object.keys(recordedInputs).length === 0) {
		reasons.push({ code: "MANIFEST_NO_INPUTS", detail: binding.receiptPath });
	}
	return {
		parseError: null,
		acceptanceValid: reasons.length === 0,
		acceptanceReasons: reasons,
		recordedInputs,
		recordedTools: { ...binding.recordedToolsFixed },
		recordedPinnedEnv: {},
		recordedSchemaVersion: null,
		recordedToolPath: null,
	};
}

export interface ToolchainComponent {
	readonly name: string;
	readonly recorded: string | null;
	readonly required: string | null;
	readonly observed: string | null;
	readonly status: "MATCHED" | "CHANGED" | "INCOMPLETE" | "NOT_APPLICABLE";
	readonly note?: string;
}

export interface ToolchainObservation {
	readonly status: ToolchainIdentityStatus;
	readonly components: readonly ToolchainComponent[];
	readonly selectedEnvironment: string | null;
	readonly recordedSchemaVersion: string | null;
}

export interface ArtifactObservation {
	readonly path: string;
	readonly recordedSha256: string | null;
	readonly commitBound: boolean;
	readonly workingTreeObservation: "not-observed" | "matches-recorded" | "differs-from-recorded" | "absent";
	readonly scope: "COMPILED_CONSUMER_ARTIFACT";
	readonly note: string;
}

export interface BaselineObservation {
	readonly valid: boolean;
	readonly receiptPath: string | null;
	readonly receiptIdentity: string | null;
	readonly recordedSchemaVersion: string | null;
	readonly reasons: readonly TypedReason[];
}

export interface SourceFreshnessObservation {
	readonly status: FreshnessStatus;
	readonly completeness: BindingCompleteness;
	readonly evaluatedCommit: string | null;
	readonly matched: readonly string[];
	readonly changed: readonly string[];
	readonly missing: readonly string[];
	readonly unobservable: readonly string[];
	readonly unrecordedRequired: readonly string[];
	readonly requiredInputCount: number;
	readonly recordedInputCount: number;
	readonly reasons: readonly TypedReason[];
}

export interface ReadinessObservation {
	readonly status: ReadinessStatus;
	readonly selectedEnvironment: string | null;
	readonly registeredEntry: string | null;
	readonly missingPrerequisites: readonly string[];
	readonly reasons: readonly TypedReason[];
}

export interface ApplicabilityObservation {
	readonly status: ApplicabilityStatus;
	readonly policyVersion: string;
	readonly scope: string | null;
	readonly reasons: readonly TypedReason[];
}

export interface SubjectObservation {
	readonly subjectId: string;
	readonly family: string;
	readonly kind: SubjectKind;
	readonly declaredScope: string | null;
	readonly historicalAssurance: {
		readonly disposition: HistoricalDisposition;
		readonly earnedLevel: string | null;
		readonly scope: string | null;
		readonly receiptIdentity: string | null;
		readonly evidenceRoot: string | null;
	};
	readonly baseline: BaselineObservation;
	readonly sourceFreshness: SourceFreshnessObservation;
	readonly toolchain: ToolchainObservation;
	readonly readiness: ReadinessObservation;
	readonly artifactBinding: readonly ArtifactObservation[];
	readonly dependencies: readonly string[];
	readonly dependencyStatuses: Readonly<Record<string, ApplicabilityStatus>>;
	readonly applicability: ApplicabilityObservation;
	readonly action: { readonly class: ActionClass; readonly detail: string | null };
	readonly observerEnvironment: HostToolObservation;
}

export interface StatusSummary {
	readonly policyVersion: string;
	readonly evaluatedCommit: string | null;
	readonly evaluatedTree: string | null;
	readonly subjectCount: number;
	readonly historical: Record<HistoricalDisposition, number>;
	readonly sourceFreshness: Record<FreshnessStatus, number>;
	readonly readiness: Record<ReadinessStatus, number>;
	readonly applicability: Record<ApplicabilityStatus, number>;
	readonly bindingCompleteness: Record<BindingCompleteness, number>;
	readonly inspectedInputs: number;
	readonly elapsedMs: number;
}

export interface BaselineReconciliation {
	readonly censusSubjectCount: number;
	readonly currentSubjectCount: number;
	readonly added: readonly string[];
	readonly removed: readonly string[];
}

export interface StatusReport {
	readonly schema: typeof CQ02_STATUS_SCHEMA;
	readonly policyVersion: string;
	readonly evaluatedCommit: string | null;
	readonly evaluatedTree: string | null;
	readonly summary: StatusSummary;
	readonly baselineReconciliation: BaselineReconciliation | null;
	readonly subjects: readonly SubjectObservation[];
}

function readFlakeNixpkgsRev(snapshot: Snapshot): string | null {
	const text = snapshot.readText(GATE_FLAKE_LOCK_PATH);
	if (text === null) return null;
	try {
		const json = JSON.parse(text) as { nodes?: Record<string, { locked?: { repo?: string; rev?: string } }> };
		const nodes = json.nodes ?? {};
		const nix = nodes["nixpkgs"];
		if (nix?.locked?.rev !== undefined) return nix.locked.rev;
		for (const [, node] of Object.entries(nodes)) {
			if (node?.locked?.repo === "nixpkgs" && node.locked.rev !== undefined) return node.locked.rev;
		}
	} catch {
		return null;
	}
	return null;
}

function readPackageLemmascriptPin(snapshot: Snapshot): string | null {
	const text = snapshot.readText(GATE_PACKAGE_JSON_PATH);
	if (text === null) return null;
	try {
		const json = JSON.parse(text) as { dependencies?: Record<string, string> };
		const v = json.dependencies?.lemmascript;
		return typeof v === "string" ? v : null;
	} catch {
		return null;
	}
}

interface BindingParseResult {
	readonly parsed: ParsedBaseline;
	readonly receiptIdentity: string | null;
}

function emptyBaseline(reason: TypedReason): ParsedBaseline {
	return {
		parseError: null,
		acceptanceValid: false,
		acceptanceReasons: [reason],
		recordedInputs: {},
		recordedTools: {},
		recordedPinnedEnv: {},
		recordedSchemaVersion: null,
		recordedToolPath: null,
	};
}

function parseBindingReceipt(snapshot: Snapshot, reg: Registration): BindingParseResult {
	const binding = reg.binding;
	if (binding === null || binding.kind === "none") {
		return {
			parsed: emptyBaseline({ code: "NO_FRESHNESS_BINDING" }),
			receiptIdentity: null,
		};
	}
	if (binding.kind === "gate-canonical-receipt-json" || binding.kind === "gate-target-receipt-text") {
		const entry = snapshot.read(binding.receiptPath);
		const receiptIdentity = entry.objectType === "blob" ? entry.sha256 : null;
		const text = snapshot.readText(binding.receiptPath);
		if (text === null) {
			return { parsed: failedBaseline("RECEIPT_MISSING", binding.receiptPath), receiptIdentity };
		}
		const parsed =
			binding.kind === "gate-canonical-receipt-json"
				? parseGateKernelReceipt(text, binding)
				: parseGateTargetReceipt(text, binding);
		return { parsed, receiptIdentity };
	}
	// sha256-manifest
	const mEntry = snapshot.read(binding.receiptPath);
	const receiptIdentity = mEntry.objectType === "blob" ? mEntry.sha256 : null;
	const manifestText = snapshot.readText(binding.receiptPath);
	if (manifestText === null) {
		return { parsed: failedBaseline("RECEIPT_MISSING", binding.receiptPath), receiptIdentity };
	}
	const reportText = snapshot.readText(binding.acceptance.reportPath);
	const verificationText = snapshot.readText(binding.acceptance.verificationLogPath);
	return {
		parsed: parseManifestReceipt(manifestText, reportText, verificationText, binding),
		receiptIdentity,
	};
}

interface InputEvaluation {
	readonly matched: string[];
	readonly changed: string[];
	readonly missing: string[];
	readonly unobservable: string[];
	readonly unrecordedRequired: string[];
	readonly typeChanged: string[];
	readonly artifacts: ArtifactObservation[];
	readonly requiredInputCount: number;
	readonly recordedInputCount: number;
}

export interface EvaluateOptions {
	readonly observer?: HostToolObservation;
	/** Scoped optional observation of a local (uncommitted) artifact hash. */
	readonly observeUncommittedArtifact?: (path: string) => string | null;
	readonly registrations?: readonly Registration[];
}

function evaluateInputs(
	snapshot: Snapshot,
	reg: Registration,
	parsed: ParsedBaseline,
	options: EvaluateOptions,
): InputEvaluation {
	const matched: string[] = [];
	const changed: string[] = [];
	const missing: string[] = [];
	const unobservable: string[] = [];
	const unrecordedRequired: string[] = [];
	const typeChanged: string[] = [];
	const artifacts: ArtifactObservation[] = [];
	const recorded = parsed.recordedInputs;
	const uncommitted =
		reg.binding?.kind === "sha256-manifest" ? new Set(reg.binding.uncommittedArtifacts) : new Set<string>();
	const recordedPaths = Object.keys(recorded).sort();
	for (const path of recordedPaths) {
		const recordedSha = recorded[path];
		const entry = snapshot.read(path);
		if (uncommitted.has(path) && entry.objectType === "absent") {
			// Typed build-artifact input class: never commit-bound from the subject.
			let wt: ArtifactObservation["workingTreeObservation"] = "not-observed";
			if (options.observeUncommittedArtifact !== undefined) {
				const observed = options.observeUncommittedArtifact(path);
				if (observed !== null) {
					wt = observed === recordedSha ? "matches-recorded" : "differs-from-recorded";
				}
			}
			unobservable.push(path);
			artifacts.push({
				path,
				recordedSha256: recordedSha,
				commitBound: false,
				workingTreeObservation: wt,
				scope: "COMPILED_CONSUMER_ARTIFACT",
				note: "gitignored build artifact not bound to the committed subject; a local hash (even matching) is a scoped environment observation, not commit-bound evidence, and cannot yield compiled-scope CURRENT",
			});
			continue;
		}
		if (!entry.exists || entry.objectType === "absent") {
			missing.push(path);
			continue;
		}
		if (entry.objectType !== "blob") {
			changed.push(path);
			typeChanged.push(path);
			continue;
		}
		if (entry.sha256 === recordedSha) matched.push(path);
		else changed.push(path);
	}
	let requiredPaths: string[];
	if (reg.binding?.kind === "sha256-manifest") {
		const set = new Set(recordedPaths);
		// Consistency guard: the manifest cannot shrink below the files the
		// acceptance verification actually verified.
		for (const exp of reg.binding.acceptance.expectedVerify) {
			const present = recordedPaths.some((p) => p === exp.file || p.endsWith(`/${exp.file}`));
			if (!present) set.add(`verification-input:${exp.file}`);
		}
		requiredPaths = [...set];
	} else if (reg.binding?.kind === "none" || reg.binding === null) {
		requiredPaths = [];
	} else {
		requiredPaths = [...new Set(reg.binding.requiredInputs.map((r) => r.path))];
	}
	for (const req of requiredPaths.sort()) {
		if (!(req in recorded)) unrecordedRequired.push(req);
	}
	return {
		matched,
		changed,
		missing,
		unobservable,
		unrecordedRequired,
		typeChanged,
		artifacts,
		requiredInputCount: requiredPaths.length,
		recordedInputCount: recordedPaths.length,
	};
}

function evaluateToolchain(
	snapshot: Snapshot,
	reg: Registration,
	parsed: ParsedBaseline,
	observer: HostToolObservation,
): ToolchainObservation {
	if (reg.binding === null || reg.binding.kind === "none") {
		return {
			status: "MATCHED",
			components: [
				{
					name: "toolchain",
					recorded: null,
					required: null,
					observed: null,
					status: "NOT_APPLICABLE",
					note: "no qualification binding; toolchain identity not applicable",
				},
			],
			selectedEnvironment: null,
			recordedSchemaVersion: null,
		};
	}
	const isGate = reg.kind === "GATE_KERNEL" || reg.kind === "GATE_TARGET";
	const components: ToolchainComponent[] = [];

	// 1. Dafny version (load-bearing translator) vs the pinned requirement.
	{
		const required = reg.requiredDafnyVersion;
		const recorded = parsed.recordedTools.dafny ?? null;
		let status: ToolchainComponent["status"];
		let note: string | undefined;
		if (required === null && recorded === null) status = "NOT_APPLICABLE";
		else if (required !== null && recorded === null) {
			status = "INCOMPLETE";
			note = "required Dafny version not recorded in the acceptance receipt";
		} else if (required !== null && recorded !== null) status = recorded === required ? "MATCHED" : "CHANGED";
		else status = "MATCHED";
		components.push({ name: "dafny", recorded, required, observed: observer.dafny, status, note });
	}

	// 2. Effective SMT solver identity (version, not path).
	{
		const recorded = parsed.recordedTools.z3_version ?? parsed.recordedTools.solver_version ?? null;
		let status: ToolchainComponent["status"];
		let note: string | undefined;
		if (!reg.requireSolverIdentity) status = "NOT_APPLICABLE";
		else if (recorded === null) {
			status = "INCOMPLETE";
			note = "effective solver version not recorded (legacy receipt records only a path); path relocation/absence is NOT a semantic change";
		} else status = "MATCHED";
		const pathObs = observer.recordedToolPath;
		components.push({
			name: "solver",
			recorded,
			required: null,
			observed: pathObs !== null ? `${pathObs.path}:${pathObs.observed}` : null,
			status,
			note,
		});
	}

	// 3. Pinned qualification environment (nixpkgs rev) — gate only.
	{
		const committedRev = readFlakeNixpkgsRev(snapshot);
		const recordedRev = parsed.recordedPinnedEnv.nixpkgs_rev ?? null;
		let status: ToolchainComponent["status"];
		let note: string | undefined;
		if (reg.selectedEnvironment === null) status = "NOT_APPLICABLE";
		else if (recordedRev === null) {
			status = "INCOMPLETE";
			note = "pinned environment identity not recorded in the legacy acceptance receipt";
		} else if (committedRev === null) status = "NOT_APPLICABLE";
		else status = recordedRev === committedRev ? "MATCHED" : "CHANGED";
		components.push({
			name: "pinned_environment",
			recorded: recordedRev,
			required: committedRev,
			observed: null,
			status,
			note,
		});
	}

	// 4. Lemmascript pin — gate toolchain only.
	{
		const committedPin = isGate ? readPackageLemmascriptPin(snapshot) : null;
		const recorded = parsed.recordedTools.lemmascript ?? null;
		let status: ToolchainComponent["status"];
		let note: string | undefined;
		if (committedPin === null && recorded === null) status = "NOT_APPLICABLE";
		else if (committedPin !== null && recorded === null) {
			status = "INCOMPLETE";
			note = "pinned lemmascript version not recorded in the acceptance receipt";
		} else if (committedPin !== null && recorded !== null) {
			status = recorded === committedPin ? "MATCHED" : "CHANGED";
		} else status = "MATCHED";
		components.push({ name: "lemmascript", recorded, required: committedPin, observed: null, status, note });
	}

	// 5. Historical tool PATH is informational only — never a change.
	components.push({
		name: "historical_tool_path",
		recorded: parsed.recordedTools.z3_path ?? null,
		required: null,
		observed: observer.recordedToolPath !== null ? observer.recordedToolPath.observed : null,
		status: "NOT_APPLICABLE",
		note: "path-only identity; relocation or absence is NOT treated as a semantic toolchain change",
	});

	const status: ToolchainIdentityStatus = components.some((c) => c.status === "CHANGED")
		? "CHANGED"
		: components.some((c) => c.status === "INCOMPLETE")
			? "INCOMPLETE"
			: "MATCHED";
	return {
		status,
		components,
		selectedEnvironment: reg.selectedEnvironment,
		recordedSchemaVersion: parsed.recordedSchemaVersion,
	};
}

function hasBinding(reg: Registration): boolean {
	return reg.binding !== null && reg.binding.kind !== "none";
}

function deriveCompleteness(
	reg: Registration,
	inputs: InputEvaluation,
	toolchain: ToolchainObservation,
): BindingCompleteness {
	if (!hasBinding(reg) || inputs.recordedInputCount === 0) return "NONE";
	const inputRecordingComplete = inputs.unrecordedRequired.length === 0;
	const toolchainComplete = toolchain.status !== "INCOMPLETE";
	const artifactObservable = inputs.unobservable.length === 0;
	return inputRecordingComplete && toolchainComplete && artifactObservable
		? "COMPLETE_WHOLE_FILE"
		: "LEGACY_PARTIAL";
}

function deriveSourceFreshness(
	reg: Registration,
	inputs: InputEvaluation,
	toolchain: ToolchainObservation,
	completeness: BindingCompleteness,
): { status: FreshnessStatus; reasons: TypedReason[] } {
	const reasons: TypedReason[] = [];
	if (inputs.changed.length > 0) reasons.push({ code: "INPUT_CHANGED", detail: inputs.changed.join(",") });
	if (inputs.typeChanged.length > 0) {
		reasons.push({ code: "INPUT_OBJECT_TYPE_CHANGED", detail: inputs.typeChanged.join(",") });
	}
	if (inputs.missing.length > 0) reasons.push({ code: "INPUT_MISSING", detail: inputs.missing.join(",") });
	if (inputs.unobservable.length > 0) {
		reasons.push({ code: "ARTIFACT_INPUT_UNOBSERVABLE", detail: inputs.unobservable.join(",") });
	}
	if (inputs.unrecordedRequired.length > 0) {
		reasons.push({
			code: "LEGACY_UNRECORDED_REQUIRED_INPUTS",
			detail: inputs.unrecordedRequired.join(","),
		});
	}
	if (toolchain.status === "CHANGED") {
		reasons.push({
			code: "TOOLCHAIN_INPUT_CHANGED",
			detail: toolchain.components
				.filter((c) => c.status === "CHANGED")
				.map((c) => c.name)
				.join(","),
		});
	}
	if (toolchain.status === "INCOMPLETE") {
		reasons.push({
			code: "TOOLCHAIN_IDENTITY_INCOMPLETE",
			detail: toolchain.components
				.filter((c) => c.status === "INCOMPLETE")
				.map((c) => c.name)
				.join(","),
		});
	}
	if (!hasBinding(reg)) reasons.push({ code: "NO_FRESHNESS_BINDING" });

	let status: FreshnessStatus;
	if (!hasBinding(reg) || inputs.recordedInputCount === 0) {
		status = "INCOMPLETE";
	} else if (inputs.changed.length > 0 || inputs.missing.length > 0 || toolchain.status === "CHANGED") {
		// A proven change is visible even if other inputs are missing/unknown.
		status = "CHANGED";
	} else if (
		inputs.unobservable.length > 0 ||
		inputs.unrecordedRequired.length > 0 ||
		toolchain.status === "INCOMPLETE" ||
		completeness !== "COMPLETE_WHOLE_FILE"
	) {
		status = "INCOMPLETE";
	} else {
		status = "MATCHED";
	}
	return { status, reasons };
}

function deriveReadiness(snapshot: Snapshot, reg: Registration): ReadinessObservation {
	const missingPrerequisites: string[] = [];
	const reasons: TypedReason[] = [];
	let status: ReadinessStatus;
	if (reg.requalificationEntry === null) {
		status = "UNKNOWN";
		reasons.push({ code: "NO_REGISTERED_REQUALIFICATION_ENTRY" });
	} else {
		for (const p of reg.readinessPrerequisites) {
			if (snapshot.read(p).objectType !== "blob") missingPrerequisites.push(p);
		}
		if (missingPrerequisites.length > 0) {
			status = "BLOCKED";
			reasons.push({ code: "READINESS_PREREQUISITE_MISSING", detail: missingPrerequisites.join(",") });
		} else {
			status = "READY";
		}
	}
	return {
		status,
		selectedEnvironment: reg.selectedEnvironment,
		registeredEntry: reg.requalificationEntry,
		missingPrerequisites,
		reasons,
	};
}

function deriveOwnStatus(
	reg: Registration,
	baselineValid: boolean,
	baselineReasons: readonly TypedReason[],
	sourceStatus: FreshnessStatus,
	sourceReasons: readonly TypedReason[],
): { status: ApplicabilityStatus; reasons: TypedReason[] } {
	const reasons: TypedReason[] = [];
	if (!hasBinding(reg)) {
		reasons.push({ code: "NO_FRESHNESS_BINDING" });
		return {
			status: reg.historical.disposition === "NOT_QUALIFIED" ? "NOT_QUALIFIED" : "UNKNOWN",
			reasons,
		};
	}
	if (!baselineValid) {
		// The baseline gate: without a valid accepted baseline for the exact
		// subject/scope a STALE claim is not available; a known input mismatch
		// stays visible on the freshness axis and is named here.
		reasons.push(...baselineReasons);
		if (sourceStatus === "CHANGED") {
			reasons.push({ code: "KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE" });
		}
		reasons.push(...sourceReasons.filter((r) => r.code !== "NO_FRESHNESS_BINDING"));
		return { status: "UNKNOWN", reasons };
	}
	reasons.push(...sourceReasons);
	if (sourceStatus === "CHANGED") return { status: "STALE", reasons };
	if (sourceStatus === "INCOMPLETE") return { status: "UNKNOWN", reasons };
	return { status: "CURRENT", reasons };
}

interface OwnResult {
	readonly reg: Registration;
	readonly baseline: BaselineObservation;
	readonly baselineValid: boolean;
	readonly receiptIdentity: string | null;
	readonly source: SourceFreshnessObservation;
	readonly toolchain: ToolchainObservation;
	readonly readiness: ReadinessObservation;
	readonly artifacts: readonly ArtifactObservation[];
	readonly ownStatus: ApplicabilityStatus;
	readonly ownReasons: readonly TypedReason[];
}

function evaluateOwn(
	snapshot: Snapshot,
	reg: Registration,
	observer: HostToolObservation,
	options: EvaluateOptions,
): OwnResult {
	const { parsed, receiptIdentity } = parseBindingReceipt(snapshot, reg);
	const inputs = evaluateInputs(snapshot, reg, parsed, options);
	const toolchain = evaluateToolchain(snapshot, reg, parsed, observer);
	const bindingPresent = hasBinding(reg);
	const baselineValid = bindingPresent && parsed.acceptanceValid;
	const completeness = deriveCompleteness(reg, inputs, toolchain);
	const { status: sourceStatus, reasons: sourceReasons } = deriveSourceFreshness(
		reg,
		inputs,
		toolchain,
		completeness,
	);
	const readiness = deriveReadiness(snapshot, reg);
	const baseline: BaselineObservation = {
		valid: baselineValid,
		receiptPath: bindingPresent && reg.binding !== null && reg.binding.kind !== "none" ? reg.binding.receiptPath : null,
		receiptIdentity,
		recordedSchemaVersion: parsed.recordedSchemaVersion,
		reasons: bindingPresent ? parsed.acceptanceReasons : [{ code: "NO_FRESHNESS_BINDING" }],
	};
	const { status: ownStatus, reasons: ownReasons } = deriveOwnStatus(
		reg,
		baselineValid,
		baseline.reasons,
		sourceStatus,
		sourceReasons,
	);
	const source: SourceFreshnessObservation = {
		status: sourceStatus,
		completeness,
		evaluatedCommit: snapshot.commit,
		matched: inputs.matched,
		changed: inputs.changed,
		missing: inputs.missing,
		unobservable: inputs.unobservable,
		unrecordedRequired: inputs.unrecordedRequired,
		requiredInputCount: inputs.requiredInputCount,
		recordedInputCount: inputs.recordedInputCount,
		reasons: sourceReasons,
	};
	return {
		reg,
		baseline,
		baselineValid,
		receiptIdentity,
		source,
		toolchain,
		readiness,
		artifacts: inputs.artifacts,
		ownStatus,
		ownReasons,
	};
}

const SEVERITY: Record<"CURRENT" | "UNKNOWN" | "STALE", number> = { CURRENT: 0, UNKNOWN: 1, STALE: 2 };

/** Precedence: a proven STALE outranks UNKNOWN, which outranks CURRENT. */
function maxSeverity(a: ApplicabilityStatus, b: ApplicabilityStatus): ApplicabilityStatus {
	if (a === "NOT_QUALIFIED") return a;
	if (b === "NOT_QUALIFIED") return "UNKNOWN";
	return SEVERITY[b] > SEVERITY[a] ? b : a;
}

function deriveAction(
	reg: Registration,
	status: ApplicabilityStatus,
	reasons: readonly TypedReason[],
): { class: ActionClass; detail: string | null } {
	if (status === "CURRENT") return { class: "REUSE", detail: null };
	if (status === "STALE") {
		return reg.requalificationEntry !== null
			? { class: "REGISTERED_REQUALIFICATION_CANDIDATE", detail: reg.requalificationEntry }
			: { class: "RECON_OR_CONTRACT_REVIEW", detail: null };
	}
	if (status === "NOT_QUALIFIED") return { class: "REPORT_ONLY", detail: null };
	// UNKNOWN
	if (!hasBinding(reg)) return { class: "RECON_OR_CONTRACT_REVIEW", detail: null };
	const depIssue = reasons.some(
		(r) => r.code === "DEPENDENCY_UNRESOLVED" || r.code === "DEPENDENCY_CYCLE",
	);
	if (depIssue) return { class: "RECON_OR_CONTRACT_REVIEW", detail: null };
	return { class: "ACQUIRE_EVIDENCE", detail: reg.requalificationEntry };
}

interface ResolvedStatus {
	readonly status: ApplicabilityStatus;
	readonly reasons: TypedReason[];
	readonly depStatuses: Record<string, ApplicabilityStatus>;
}

function countBy<T extends string>(values: readonly T[], keys: readonly T[]): Record<T, number> {
	const out = {} as Record<T, number>;
	for (const k of keys) out[k] = 0;
	for (const v of values) out[v] = (out[v] ?? 0) + 1;
	return out;
}

function summarize(snapshot: Snapshot, subjects: readonly SubjectObservation[], elapsedMs: number): StatusSummary {
	const inspectedInputs = subjects.reduce((n, s) => n + s.sourceFreshness.recordedInputCount, 0);
	return {
		policyVersion: CQ02_STATUS_POLICY_VERSION,
		evaluatedCommit: snapshot.commit,
		evaluatedTree: snapshot.tree,
		subjectCount: subjects.length,
		historical: countBy(
			subjects.map((s) => s.historicalAssurance.disposition),
			["QUALIFIED", "PARTIAL", "NOT_QUALIFIED", "UNKNOWN"],
		),
		sourceFreshness: countBy(
			subjects.map((s) => s.sourceFreshness.status),
			["MATCHED", "CHANGED", "INCOMPLETE"],
		),
		readiness: countBy(
			subjects.map((s) => s.readiness.status),
			["READY", "BLOCKED", "UNKNOWN"],
		),
		applicability: countBy(
			subjects.map((s) => s.applicability.status),
			["CURRENT", "STALE", "UNKNOWN", "NOT_QUALIFIED"],
		),
		bindingCompleteness: countBy(
			subjects.map((s) => s.sourceFreshness.completeness),
			["COMPLETE_WHOLE_FILE", "LEGACY_PARTIAL", "NONE"],
		),
		inspectedInputs,
		elapsedMs,
	};
}

function reconcileBaseline(snapshot: Snapshot, currentIds: readonly string[]): BaselineReconciliation | null {
	const text = snapshot.readText(CQ01_CENSUS_PATH);
	if (text === null) return null;
	try {
		const json = JSON.parse(text) as unknown;
		const arr = Array.isArray(json) ? json : ((asObj(json)?.subjects ?? asObj(json)?.entries) as unknown);
		if (!Array.isArray(arr)) return null;
		const censusIds: string[] = [];
		for (const raw of arr) {
			const id = asObj(raw)?.subjectId;
			if (typeof id === "string") censusIds.push(id);
		}
		const censusSet = new Set(censusIds);
		const currentSet = new Set(currentIds);
		return {
			censusSubjectCount: censusIds.length,
			currentSubjectCount: currentIds.length,
			added: currentIds.filter((id) => !censusSet.has(id)),
			removed: censusIds.filter((id) => !currentSet.has(id)),
		};
	} catch {
		return null;
	}
}

export function evaluateStatus(snapshot: Snapshot, options: EvaluateOptions = {}): StatusReport {
	const startedAt = Date.now();
	const regs = options.registrations ?? buildRegistrations();
	const observer = options.observer ?? SUPPRESSED_OBSERVER;
	const idCounts = new Map<string, number>();
	for (const r of regs) idCounts.set(r.subjectId, (idCounts.get(r.subjectId) ?? 0) + 1);
	const byId = new Map<string, Registration>();
	const orderedIds: string[] = [];
	for (const r of regs) {
		if (!byId.has(r.subjectId)) {
			byId.set(r.subjectId, r);
			orderedIds.push(r.subjectId);
		}
	}
	const own = new Map<string, OwnResult>();
	for (const id of orderedIds) {
		own.set(id, evaluateOwn(snapshot, byId.get(id) as Registration, observer, options));
	}
	const resolved = new Map<string, ResolvedStatus>();
	const visiting = new Set<string>();
	const resolve = (id: string): ResolvedStatus => {
		const cached = resolved.get(id);
		if (cached !== undefined) return cached;
		if (visiting.has(id)) {
			return { status: "UNKNOWN", reasons: [{ code: "DEPENDENCY_CYCLE", detail: id }], depStatuses: {} };
		}
		const reg = byId.get(id);
		const o = own.get(id);
		if (reg === undefined || o === undefined) {
			return { status: "UNKNOWN", reasons: [{ code: "DEPENDENCY_UNRESOLVED", detail: id }], depStatuses: {} };
		}
		visiting.add(id);
		let status: ApplicabilityStatus = o.ownStatus;
		const reasons: TypedReason[] = [...o.ownReasons];
		const depStatuses: Record<string, ApplicabilityStatus> = {};
		if ((idCounts.get(id) ?? 0) > 1) {
			if (status !== "NOT_QUALIFIED") status = "UNKNOWN";
			reasons.push({ code: "DUPLICATE_REGISTRATION", detail: id });
		}
		if (status !== "NOT_QUALIFIED") {
			for (const depId of reg.dependencies) {
				if (!byId.has(depId)) {
					depStatuses[depId] = "UNKNOWN";
					status = maxSeverity(status, "UNKNOWN");
					reasons.push({ code: "DEPENDENCY_UNRESOLVED", detail: depId });
					continue;
				}
				if (visiting.has(depId)) {
					depStatuses[depId] = "UNKNOWN";
					status = maxSeverity(status, "UNKNOWN");
					reasons.push({ code: "DEPENDENCY_CYCLE", detail: depId });
					continue;
				}
				const dep = resolve(depId);
				depStatuses[depId] = dep.status;
				if (dep.status === "STALE") {
					if (o.baselineValid) {
						status = maxSeverity(status, "STALE");
						reasons.push({ code: "DEPENDENCY_INVALIDATED", detail: depId });
					} else {
						status = maxSeverity(status, "UNKNOWN");
						reasons.push({ code: "DEPENDENCY_INVALIDATED_BASELINE_UNAVAILABLE", detail: depId });
					}
				} else if (dep.status !== "CURRENT") {
					status = maxSeverity(status, "UNKNOWN");
					reasons.push({ code: "DEPENDENCY_INDETERMINATE", detail: `${depId}=${dep.status}` });
				}
			}
		}
		visiting.delete(id);
		const result: ResolvedStatus = { status, reasons, depStatuses };
		resolved.set(id, result);
		return result;
	};
	for (const id of orderedIds) resolve(id);
	const subjects: SubjectObservation[] = [];
	for (const id of orderedIds) {
		const o = own.get(id) as OwnResult;
		const r = resolved.get(id) as ResolvedStatus;
		const reg = o.reg;
		subjects.push({
			subjectId: id,
			family: reg.family,
			kind: reg.kind,
			declaredScope: reg.declaredScope,
			historicalAssurance: {
				disposition: reg.historical.disposition,
				earnedLevel: reg.historical.earnedLevel,
				scope: reg.historical.scope,
				receiptIdentity: o.receiptIdentity,
				evidenceRoot: reg.historical.evidenceRoot,
			},
			baseline: o.baseline,
			sourceFreshness: o.source,
			toolchain: o.toolchain,
			readiness: o.readiness,
			artifactBinding: o.artifacts,
			dependencies: reg.dependencies,
			dependencyStatuses: r.depStatuses,
			applicability: {
				status: r.status,
				policyVersion: CQ02_STATUS_POLICY_VERSION,
				scope: reg.declaredScope,
				reasons: r.reasons,
			},
			action: deriveAction(reg, r.status, r.reasons),
			observerEnvironment: observer,
		});
	}
	const elapsedMs = Date.now() - startedAt;
	return {
		schema: CQ02_STATUS_SCHEMA,
		policyVersion: CQ02_STATUS_POLICY_VERSION,
		evaluatedCommit: snapshot.commit,
		evaluatedTree: snapshot.tree,
		summary: summarize(snapshot, subjects, elapsedMs),
		baselineReconciliation: reconcileBaseline(snapshot, orderedIds),
		subjects,
	};
}

export function filterReport(report: StatusReport, subjectIds: readonly string[]): StatusReport {
	const wanted = new Set(subjectIds);
	const subjects = report.subjects.filter((s) => wanted.has(s.subjectId));
	const summary: StatusSummary = {
		...report.summary,
		subjectCount: subjects.length,
		historical: countBy(
			subjects.map((s) => s.historicalAssurance.disposition),
			["QUALIFIED", "PARTIAL", "NOT_QUALIFIED", "UNKNOWN"],
		),
		sourceFreshness: countBy(
			subjects.map((s) => s.sourceFreshness.status),
			["MATCHED", "CHANGED", "INCOMPLETE"],
		),
		readiness: countBy(
			subjects.map((s) => s.readiness.status),
			["READY", "BLOCKED", "UNKNOWN"],
		),
		applicability: countBy(
			subjects.map((s) => s.applicability.status),
			["CURRENT", "STALE", "UNKNOWN", "NOT_QUALIFIED"],
		),
		bindingCompleteness: countBy(
			subjects.map((s) => s.sourceFreshness.completeness),
			["COMPLETE_WHOLE_FILE", "LEGACY_PARTIAL", "NONE"],
		),
		inspectedInputs: subjects.reduce((n, s) => n + s.sourceFreshness.recordedInputCount, 0),
	};
	return { ...report, summary, subjects };
}

export function formatHuman(report: StatusReport): string {
	const lines: string[] = [];
	lines.push(`CQ-02 qualification freshness status (${report.schema}) policy=${report.policyVersion}`);
	lines.push(`evaluated commit=${report.evaluatedCommit ?? "UNRESOLVED"} tree=${report.evaluatedTree ?? "UNRESOLVED"}`);
	lines.push("");
	lines.push("SUBJECT | historical | freshness/completeness | readiness | applicability | action");
	for (const s of report.subjects) {
		lines.push(
			`${s.subjectId} | ${s.historicalAssurance.disposition} | ${s.sourceFreshness.status}/${s.sourceFreshness.completeness} | ${s.readiness.status} | ${s.applicability.status} | ${s.action.class}`,
		);
	}
	lines.push("");
	const sum = report.summary;
	lines.push(`subjects=${sum.subjectCount} inspectedInputs=${sum.inspectedInputs} elapsedMs=${sum.elapsedMs}`);
	lines.push(
		`historical Q/P/NQ/U=${sum.historical.QUALIFIED}/${sum.historical.PARTIAL}/${sum.historical.NOT_QUALIFIED}/${sum.historical.UNKNOWN}`,
	);
	lines.push(
		`freshness M/C/I=${sum.sourceFreshness.MATCHED}/${sum.sourceFreshness.CHANGED}/${sum.sourceFreshness.INCOMPLETE}`,
	);
	lines.push(`readiness R/B/U=${sum.readiness.READY}/${sum.readiness.BLOCKED}/${sum.readiness.UNKNOWN}`);
	lines.push(
		`applicability C/S/U/NQ=${sum.applicability.CURRENT}/${sum.applicability.STALE}/${sum.applicability.UNKNOWN}/${sum.applicability.NOT_QUALIFIED}`,
	);
	lines.push(
		`binding complete/legacy/none=${sum.bindingCompleteness.COMPLETE_WHOLE_FILE}/${sum.bindingCompleteness.LEGACY_PARTIAL}/${sum.bindingCompleteness.NONE}`,
	);
	if (report.baselineReconciliation !== null) {
		const r = report.baselineReconciliation;
		lines.push(
			`reconciliation census=${r.censusSubjectCount} current=${r.currentSubjectCount} added=${r.added.length} removed=${r.removed.length}`,
		);
	}
	return lines.join("\n");
}

interface CliArgs {
	ref: string;
	subjects: string[];
	requireIds: string[];
	strict: boolean;
	human: boolean;
	out: string | null;
	observeHost: boolean;
}

function parseArgs(argv: readonly string[]): { args: CliArgs; error: string | null } {
	const args: CliArgs = {
		ref: "HEAD",
		subjects: [],
		requireIds: [],
		strict: false,
		human: false,
		out: null,
		observeHost: false,
	};
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a === "--ref") {
			const v = argv[++i];
			if (v === undefined) return { args, error: "--ref requires a value" };
			args.ref = v;
		} else if (a === "--subject") {
			const v = argv[++i];
			if (v === undefined) return { args, error: "--subject requires a value" };
			args.subjects.push(v);
		} else if (a === "--require") {
			const v = argv[++i];
			if (v === undefined) return { args, error: "--require requires a value" };
			args.requireIds.push(...v.split(",").map((x) => x.trim()).filter((x) => x.length > 0));
		} else if (a === "--out") {
			const v = argv[++i];
			if (v === undefined) return { args, error: "--out requires a value" };
			args.out = v;
		} else if (a === "--strict") {
			args.strict = true;
		} else if (a === "--human") {
			args.human = true;
		} else if (a === "--observe-host") {
			args.observeHost = true;
		} else {
			return { args, error: `unknown argument: ${a}` };
		}
	}
	return { args, error: null };
}

function findRecordedZ3Path(snapshot: Snapshot): string | null {
	const text = snapshot.readText(GATE_KERNEL_RECEIPT);
	if (text === null) return null;
	try {
		const entries = JSON.parse(text) as unknown;
		if (!Array.isArray(entries)) return null;
		for (const e of entries) {
			const p = asObj(e)?.z3_path;
			if (typeof p === "string") return p;
		}
	} catch {
		return null;
	}
	return null;
}

/**
 * The read-only status invocation. Arguments are plain strings; nothing from the
 * command line or from any receipt is ever executed. The ordinary invocation
 * exits 0 as an observation even when subjects are non-CURRENT. Opt-in --strict
 * mode requires an explicit non-empty --require selection.
 */
export function runCli(
	argv: readonly string[],
	io?: { readonly stdout?: (s: string) => void; readonly repoRoot?: string; readonly snapshot?: Snapshot },
): number {
	const write = io?.stdout ?? ((s: string) => process.stdout.write(s));
	const { args, error } = parseArgs(argv);
	if (error !== null) {
		write(`error: ${error}\n`);
		return 2;
	}
	if (args.strict && args.requireIds.length === 0) {
		write("error: --strict requires a non-empty --require selection; an empty selection is not success\n");
		return 2;
	}
	const repoRoot = io?.repoRoot ?? process.cwd();
	const snapshot = io?.snapshot ?? new GitSnapshot(repoRoot, args.ref);
	if (snapshot.commit === null) {
		write(`error: cannot resolve ref ${JSON.stringify(args.ref)} to a commit\n`);
		return 2;
	}
	let observer: HostToolObservation = SUPPRESSED_OBSERVER;
	if (args.observeHost) observer = probeHostEnvironment(findRecordedZ3Path(snapshot));
	let report = evaluateStatus(snapshot, { observer });
	if (args.subjects.length > 0) report = filterReport(report, args.subjects);
	const jsonText = JSON.stringify(report, null, 2);
	if (args.out !== null) writeFileSync(args.out, `${jsonText}\n`, "utf8");
	if (args.human) write(`${formatHuman(report)}\n`);
	else write(`${jsonText}\n`);
	if (args.strict) {
		const byId = new Map(report.subjects.map((s) => [s.subjectId, s]));
		let failed = false;
		for (const id of args.requireIds) {
			const s = byId.get(id);
			if (s === undefined) {
				write(`strict: required subject ${id} not found in selection\n`);
				failed = true;
				continue;
			}
			if (s.applicability.status !== "CURRENT") {
				write(`strict: required subject ${id} is ${s.applicability.status}\n`);
				failed = true;
			}
		}
		if (failed) return 1;
	}
	return 0;
}

if (typeof import.meta !== "undefined" && (import.meta as { main?: boolean }).main === true) {
	process.exit(runCli(process.argv.slice(2)));
}

