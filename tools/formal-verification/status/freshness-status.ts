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
import { readFileSync } from "node:fs";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ACCEPTED_RECEIPT_INDEX_SCHEMA,
	buildRegistrations,
	CQ01_CENSUS_PATH,
	GATE_FLAKE_LOCK_PATH,
	GATE_KERNEL_RECEIPT,
	GATE_LOCKFILE_PATH,
	GATE_PACKAGE_JSON_PATH,
	GATE_PINNED_NODE_MAJOR,
	GATE_PINNED_SOLVER_KIND,
	GATE_PINNED_SOLVER_VERSION,
	STATUS_POLICY_SOURCE_PATHS,
	UNESTABLISHED_TOOL_VALUES,
	VTK10_CANONICAL_BUILD_INPUTS,
	VTK10_CANONICAL_DESCRIPTOR_SCHEMA,
	VTK10_CANONICAL_DESCRIPTOR_SCHEMA_V2,
	VTK10_CANONICAL_FROZEN_PHASES,
	VTK10_CANONICAL_PROOF_CONSUMER_INPUTS,
	type CanonicalCompiledArtifactBinding,
	type GateKernelBinding,
	type GateTargetBinding,
	type HistoricalDisposition,
	type ManifestBinding,
	type Registration,
	type SubjectKind,
} from "./registrations.ts";
import {
	ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH,
	ELM_EXTERNAL_DEPENDENCY_COMMITMENT_SCHEMA,
	type ExternalDependencyPackage,
	externalDependencySetFingerprint,
	verifyResolverCorrespondence,
} from "./external-dependency-commitment.ts";
import {
	type EspcComposedEvidenceView,
	type EspcComposedProvenance,
} from "./espc02.composed.receipt.ts";
import { SDT05_COMPOSED_BINDING_KIND } from "./sdt05.composed.receipt.ts";
import {
	composedProofFamilyFor,
	isComposedProofBindingKind,
} from "./composed-proof-family.ts";

import {
	buildCanonicalObservation,
	type CanonicalArtifactObservation,
	deriveElmSourceMembership,
	type ObservationSnapshotView,
	proofConsumerInputPaths,
	requiredBuildInputPaths,
	VTK10_CANONICAL_RAW_EVIDENCE_PHASES,
	VTK10_CANONICAL_RAW_EVIDENCE_ROOT_PREFIX,
	VTK10_ELM_PROJECT_ROOT,
} from "./canonical-artifact-binding.ts";

export const CQ02_STATUS_SCHEMA = "cq02c1-freshness-status-v2";
export const CQ02_STATUS_POLICY_VERSION = "cq02c1-status-policy-v1";

export type FreshnessStatus = "MATCHED" | "CHANGED" | "INCOMPLETE";
/**
 * ACT-CLINEMM-VTK-CQ-02-C1 (F4). `REGISTERED` means the registered
 * requalification entry and its committed prerequisite files are present in the
 * evaluated snapshot. It is REGISTRATION readiness only: a read-only check can
 * never establish that the selected qualification environment resolves or
 * executes (`executionReadiness` is always NOT_ESTABLISHED here).
 */
export type ReadinessStatus = "REGISTERED" | "BLOCKED" | "UNKNOWN";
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

/**
 * ACT-CLINEMM-VTK-CQ-03 (W1.3) — immutable execution-subject provenance.
 *
 * A new accepted receipt is only qualified against the subject it ACTUALLY ran
 * on. The recorded commit must resolve through local Git object resolution
 * (`git rev-parse --verify <commit>^{commit}`), its tree must equal the recorded
 * tree (`<commit>^{tree}`), and each required-input hash the receipt recorded
 * must equal the blob digest at that immutable subject — never another field in
 * the same index record.
 */
export interface SubjectProvenance {
	/** Commit object id the recorded commit resolved to (exact 40-hex), or null. */
	readonly resolvedCommit: string | null;
	/** Tree object id of the resolved commit (`^{tree}`), or null. */
	readonly resolvedTree: string | null;
	/** sha256 of the blob at `path` in the resolved commit, or null when absent. */
	readBlobSha256(path: string): string | null;
}

export interface Snapshot {
	readonly ref: string;
	readonly commit: string | null;
	readonly tree: string | null;
	read(path: string): SnapshotEntry;
	readText(path: string): string | null;
	/**
	 * Resolve an immutable execution-subject commit. Absent when the snapshot has
	 * no Git object resolution capability (synthetic fixtures, non-git sources):
	 * a new CURRENT is then declined rather than trusting unverified metadata.
	 */
	subjectProvenance?(commit: string): SubjectProvenance | null;
	/**
	 * ACT-CLINEMM-VTK-CQ-05-C4 — committed blob-path listing under a prefix. Used
	 * to derive the exact Elm source membership from the COMMITTED tree. Absent
	 * for synthetic fixtures: an unobservable membership refuses, never shrinks.
	 */
	listBlobPaths?(prefix: string): readonly string[] | null;
	/**
	 * ACT-CLINEMM-VTK-CQ-05-C5 — resolve an immutable EXECUTION snapshot at a
	 * recorded commit through local Git objects. The descriptor's execution
	 * provenance (commit/tree, required-input closure, Elm membership, dependency
	 * commitment, elm.json) is validated against that snapshot, while the
	 * evaluated/publication snapshot supplies the COMMITTED raw evidence bytes —
	 * so an evidence-only publication commit (current HEAD != execution HEAD) is
	 * legitimate. Absent for synthetic fixtures (the evaluated snapshot is used).
	 */
	subSnapshot?(commit: string): Snapshot | null;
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
	private readonly provenanceCache = new Map<string, SubjectProvenance | null>();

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

	/** Committed blob paths under `prefix` at this snapshot's exact commit. */
	listBlobPaths(prefix: string): readonly string[] | null {
		if (this.commit === null) return null;
		const r = git(this.repoRoot, ["ls-tree", "-r", "--name-only", "-z", this.commit, "--", prefix.replace(/\/$/, "")]);
		if (!r.ok) return null;
		const paths = r.stdout
			.toString("utf8")
			.split("\u0000")
			.filter((p) => p.length > 0);
		return paths.sort();
	}

	/**
	 * W1.3 — local Git object resolution of an immutable execution subject. The
	 * recorded commit must be an exact 40-hex commit id that resolves through
	 * `git rev-parse --verify <commit>^{commit}` to ITSELF, and the tree must
	 * resolve through `<commit>^{tree}`. A short/ref/tag/absent value resolves to
	 * null rather than being silently accepted as provenance.
	 */
	subjectProvenance(commit: string): SubjectProvenance | null {
		const cached = this.provenanceCache.get(commit);
		if (cached !== undefined) return cached;
		const result = this.resolveProvenance(commit);
		this.provenanceCache.set(commit, result);
		return result;
	}

	/**
	 * ACT-CLINEMM-VTK-CQ-05-C5 — a fresh immutable snapshot pinned to a resolved
	 * execution commit (local Git objects only), or null when it does not resolve.
	 */
	subSnapshot(commit: string): Snapshot | null {
		if (this.subjectProvenance(commit) === null) return null;
		return new GitSnapshot(this.repoRoot, commit);
	}

	private resolveProvenance(commit: string): SubjectProvenance | null {
		if (!/^[0-9a-f]{40}$/.test(commit)) return null;
		const c = git(this.repoRoot, ["rev-parse", "--verify", `${commit}^{commit}`]);
		if (!c.ok) return null;
		const resolvedCommit = c.stdout.toString("utf8").trim();
		if (resolvedCommit !== commit) return null;
		const t = git(this.repoRoot, ["rev-parse", "--verify", `${commit}^{tree}`]);
		if (!t.ok) return null;
		const resolvedTree = t.stdout.toString("utf8").trim();
		const subject = new GitSnapshot(this.repoRoot, commit);
		return {
			resolvedCommit,
			resolvedTree,
			readBlobSha256: (path: string) => {
				const e = subject.read(path);
				return e.objectType === "blob" ? e.sha256 : null;
			},
		};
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

	/**
	 * Provenance is a property of an IMMUTABLE historical subject, so it is
	 * resolved through the base snapshot — never through the in-memory overrides
	 * that model the evaluated snapshot. Absent when the base has none.
	 */
	subjectProvenance(commit: string): SubjectProvenance | null {
		return this.base?.subjectProvenance ? this.base.subjectProvenance(commit) : null;
	}

	/** Execution snapshot resolution delegates to the immutable base. */
	subSnapshot(commit: string): Snapshot | null {
		return this.base?.subSnapshot ? this.base.subSnapshot(commit) : null;
	}

	/** Listing over the base snapshot plus visible in-memory path overrides. */
	listBlobPaths(prefix: string): readonly string[] | null {
		const basePaths = this.base?.listBlobPaths ? this.base.listBlobPaths(prefix) : null;
		if (basePaths === null) return null;
		const out = new Set(basePaths);
		for (const [path, o] of Object.entries(this.overrides)) {
			if (!path.startsWith(prefix)) continue;
			if (o.delete === true || o.typeChangeTo !== undefined) out.delete(path);
			else out.add(path);
		}
		return [...out].sort();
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
	/**
	 * F2 — scopes/results the receipt ITSELF declares as excluded by its scoped
	 * selection (an explicit `SCOPED_*` reason). Recorded so the observation
	 * never infers the excluded assurance (e.g. composed/adversarial).
	 */
	readonly scopeExclusions: readonly string[];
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
		scopeExclusions: [],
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

/**
 * ACT-CLINEMM-VTK-CQ-02-C1 (F1). An OBSERVED tool identity is only an identity
 * when the value is a real observed value — not a placeholder the producer
 * writes when the observation itself failed (`unavailable`, `unrecorded`,
 * `unresolved`). A placeholder never establishes completeness.
 */
const UNESTABLISHED_VALUES = new Set(UNESTABLISHED_TOOL_VALUES.map((v) => v.toLowerCase()));
export function establishedToolValue(v: unknown): string | null {
	if (typeof v !== "string") return null;
	const t = v.trim();
	if (t.length === 0) return null;
	if (UNESTABLISHED_VALUES.has(t.toLowerCase())) return null;
	return t;
}

/** Extract an exact semantic version (`4.16.0`) from an observed solver banner. */
export function normalizeSolverVersion(raw: unknown): string | null {
	const t = establishedToolValue(raw);
	if (t === null) return null;
	const m = /(\d+\.\d+\.\d+)/.exec(t);
	return m !== null ? (m[1] as string) : null;
}

/** Extract the major version from an observed node/npm-style version string. */
export function versionMajor(raw: unknown): string | null {
	const t = establishedToolValue(raw);
	if (t === null) return null;
	const m = /(\d+)\./.exec(t.replace(/^v/i, ""));
	return m !== null ? (m[1] as string) : null;
}

const SHA256_RE = /^[0-9a-f]{64}$/;
export function isWholeFileSha256(v: unknown): boolean {
	return typeof v === "string" && SHA256_RE.test(v);
}

/** Receipt schema generations this authority understands (strict allow-list). */
export const SUPPORTED_RECEIPT_SCHEMAS: readonly string[] = ["vtk-gate-receipt-v2"];
export const SUPPORTED_FINGERPRINT_ALGORITHMS: readonly string[] = ["sha256-whole-file-v1"];

/**
 * Exact subject-token correspondence (F2): the receipt's `act_id` is a
 * `+`-joined set of ACT ids. A coarse substring match is NOT subject binding —
 * the required subject marker must be an EXACT element of that set.
 */
export function actIdTokens(actId: unknown): string[] {
	const v = establishedToolValue(actId);
	if (v === null) return [];
	return v
		.split("+")
		.map((t) => t.trim())
		.filter((t) => t.length > 0);
}

function recordDigest(
	map: Record<string, string>,
	path: string,
	raw: unknown,
	reasons: TypedReason[],
): void {
	if (raw === undefined || raw === null) return;
	if (!isWholeFileSha256(raw)) {
		reasons.push({ code: "RECEIPT_INPUT_DIGEST_MALFORMED", detail: `${path}=${String(raw)}` });
		return;
	}
	map[path] = raw as string;
}

/**
 * Validate the EXACT required results of one qualification scope for ONE kernel
 * overlay (F2). `generation` is the receipt schema generation: a legacy receipt
 * carries the results its own contract required; a v2 receipt additionally
 * carries the BWA correspondence the incumbent contract requires.
 */
function validateKernelScopeResults(
	entry: Json,
	binding: GateKernelBinding,
	scope: string,
	generation: "LEGACY" | "V2",
	reasons: TypedReason[],
	exclusions: string[],
): void {
	if (scope === "EXECUTABLE_QUALIFICATION") {
		const ex = asObj(entry.executables);
		if (ex === null) {
			reasons.push({ code: "EXECUTABLE_RESULTS_MISSING", detail: scope });
			return;
		}
		const requiredKeys = [
			`differential:${binding.overlayId}`,
			"domain_rejections",
			"conservation",
			"normalization_campaign",
			"correspondence",
			...(generation === "V2" ? ["bwa_correspondence"] : []),
		];
		for (const key of requiredKeys) {
			const v = ex[key];
			if (v === undefined || v === null) {
				reasons.push({ code: "EXECUTABLE_REQUIRED_RESULT_MISSING", detail: key });
				continue;
			}
			const obj = asObj(v);
			if (obj !== null && obj.skipped === true) {
				reasons.push({ code: "EXECUTABLE_REQUIRED_RESULT_SKIPPED", detail: key });
			}
			if (obj !== null && obj.qualified === false) {
				reasons.push({ code: "EXECUTABLE_REQUIRED_RESULT_NOT_QUALIFIED", detail: key });
			}
		}
		const conservation = ex["conservation"];
		if (typeof conservation === "string" && !conservation.includes("mismatches=0")) {
			reasons.push({ code: "EXECUTABLE_CONSERVATION_MISMATCH", detail: conservation.slice(0, 80) });
		}
		const normalization = ex["normalization_campaign"];
		if (typeof normalization === "string" && !normalization.includes("not_rejected=0")) {
			reasons.push({ code: "EXECUTABLE_NORMALIZATION_NOT_SETTLED", detail: normalization.slice(0, 80) });
		}
		const domain = ex["domain_rejections"];
		if (typeof domain === "number" && !(domain > 0)) {
			reasons.push({ code: "EXECUTABLE_DOMAIN_REJECTIONS_EMPTY", detail: String(domain) });
		}
		return;
	}
	if (scope === "FINAL_COMPOSED_QUALIFICATION") {
		// A composed claim is only accepted when composition ACTUALLY settled, OR
		// when the receipt ITSELF declares the composition excluded by its scoped
		// selection (an explicit `SCOPED_*` reason — the incumbent gate contract
		// for a kernel-scoped run). Any other skip/failure is a rejection.
		const ex = asObj(entry.executables);
		if (ex === null) {
			reasons.push({ code: "COMPOSED_RESULTS_MISSING", detail: scope });
			return;
		}
		const composition = asObj(ex["composition"]);
		if (composition === null) {
			reasons.push({ code: "COMPOSITION_RESULT_MISSING", detail: scope });
		} else if (composition.qualified === false || composition.skipped === true) {
			// A refused/skipped composition is only accepted when the receipt ITSELF
			// declares it excluded by its scoped selection (`SCOPED_*` reason).
			if (
				composition.skipped === true &&
				typeof composition.reason === "string" &&
				composition.reason.startsWith("SCOPED_")
			) {
				// Explicit, self-declared scoped exclusion: NOT inferred as qualified.
				exclusions.push(
					`FINAL_COMPOSED_QUALIFICATION:composition:${composition.reason.slice(0, 160)}`,
				);
			} else {
				reasons.push({
					code: "COMPOSITION_NOT_QUALIFIED",
					detail: String(composition.reason ?? "skipped"),
				});
			}
		} else if (Object.keys(composition).length === 0) {
			// An empty composition object establishes nothing.
			reasons.push({ code: "COMPOSITION_RESULT_MISSING", detail: scope });
		}
		// Otherwise: composition ACTUALLY settled (legacy receipts carry no explicit
		// `qualified` flag; their composition object is the settled result).
	}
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
	const scopeCounts = new Map<string, number>();
	for (const raw of entries) {
		const e = asObj(raw);
		const scope = e !== null ? establishedToolValue(e.scope) : null;
		if (e === null || scope === null) {
			reasons.push({ code: "RECEIPT_ENTRY_MALFORMED", detail: "entry without a scope" });
			continue;
		}
		scopeCounts.set(scope, (scopeCounts.get(scope) ?? 0) + 1);
		byScope.set(scope, e);
	}
	for (const [scope, n] of [...scopeCounts.entries()].sort()) {
		// Ambiguous duplicated scope identity is rejected, never silently resolved.
		if (n > 1) reasons.push({ code: "RECEIPT_DUPLICATE_SCOPE", detail: `${scope}x${n}` });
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
		const actId = establishedToolValue(e.act_id);
		if (actId === null || !actIdTokens(actId).includes(binding.receiptSubjectMarker)) {
			reasons.push({
				code: "RECEIPT_SUBJECT_MARKER_MISMATCH",
				detail: `${scope}:${actId ?? "missing"}`,
			});
		}
		if (e.schema_version !== undefined) {
			const schema = e.schema_version;
			if (typeof schema !== "string" || !SUPPORTED_RECEIPT_SCHEMAS.includes(schema)) {
				reasons.push({ code: "RECEIPT_SCHEMA_UNSUPPORTED", detail: `${scope}:${String(schema)}` });
			}
		}
		if (e.fingerprint_algorithm !== undefined) {
			const alg = e.fingerprint_algorithm;
			if (typeof alg !== "string" || !SUPPORTED_FINGERPRINT_ALGORITHMS.includes(alg)) {
				reasons.push({
					code: "RECEIPT_FINGERPRINT_ALGORITHM_UNSUPPORTED",
					detail: `${scope}:${String(alg)}`,
				});
			}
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
				let raw: unknown = null;
				if (req.role === "overlay") raw = kernel.overlay_sha256;
				else if (req.role === "frozen-contract") raw = kernel.frozen_contract_sha256;
				else if (req.role === "production-source" || req.role === "declaration-source") {
					raw = ps?.[req.path] ?? declClosure?.[req.path] ?? null;
				} else if (req.role === "lockfile") raw = primary.lockfile_sha256;
				else if (req.role === "runner") raw = runners?.[req.path] ?? null;
				recordDigest(recordedInputs, req.path, raw, reasons);
			}
		}
		const eff = asObj(primary.effective_tool_identities);
		const solver = asObj(eff?.solver);
		const env = asObj(eff?.environment);
		for (const key of ["dafny", "node", "bun", "lemmascript"] as const) {
			const v = establishedToolValue(primary[key]);
			if (v !== null) recordedTools[key] = v;
		}
		const solverKind = establishedToolValue(solver?.kind);
		if (solverKind !== null) recordedTools.solver_kind = solverKind;
		const z3Path = establishedToolValue(primary.z3_path);
		if (z3Path !== null) recordedTools.z3_path = z3Path;
		const solverRaw = [solver?.version, eff?.z3_version, primary.z3_version].find(
			(v) => normalizeSolverVersion(v) !== null,
		);
		const solverVersion = normalizeSolverVersion(solverRaw);
		if (solverVersion !== null) recordedTools.solver_version = solverVersion;
		const pinnedRev =
			establishedToolValue(env?.nixpkgs_rev) ?? establishedToolValue(primary.pinned_nixpkgs_rev);
		if (pinnedRev !== null) recordedPinnedEnv.nixpkgs_rev = pinnedRev;
		const flakeSha = establishedToolValue(env?.flake_lock_sha256);
		if (flakeSha !== null && isWholeFileSha256(flakeSha)) recordedPinnedEnv.flake_lock_sha256 = flakeSha;
	}
	const scopeExclusions: string[] = [];
	for (const scope of binding.requiredScopes) {
		if (scope === binding.primaryScope) continue;
		const e = byScope.get(scope);
		if (e === undefined) continue;
		validateKernelScopeResults(
			e,
			binding,
			scope,
			recordedSchemaVersion === "vtk-gate-receipt-v2" ? "V2" : "LEGACY",
			reasons,
			scopeExclusions,
		);
	}
	return {
		parseError: null,
		acceptanceValid: reasons.length === 0,
		acceptanceReasons: reasons,
		recordedInputs,
		recordedTools,
		recordedPinnedEnv,
		recordedSchemaVersion,
		recordedToolPath: recordedTools.z3_path ?? null,
		scopeExclusions,
	};
}

export function parseGateTargetReceipt(text: string, binding: GateTargetBinding): ParsedBaseline {
	const kv: Record<string, string> = {};
	const recordedInputs: Record<string, string> = {};
	const reasons: TypedReason[] = [];
	const seenKeys = new Map<string, string>();
	const seenBindings = new Map<string, string>();
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (line.length === 0) continue;
		if (line.startsWith(binding.bindPrefix)) {
			const rest = line.slice(binding.bindPrefix.length).trim();
			const eq = rest.lastIndexOf("=");
			if (eq > 0) {
				const key = rest.slice(0, eq).trim();
				const value = rest.slice(eq + 1).trim();
				if (seenBindings.has(key)) {
					// Ambiguous duplicated or conflicting binding identity is rejected.
					const prev = seenBindings.get(key) as string;
					reasons.push({
						code: prev === value ? "RECEIPT_DUPLICATE_BINDING" : "RECEIPT_CONFLICTING_BINDING",
						detail: key,
					});
					if (prev !== value) continue;
				}
				seenBindings.set(key, value);
				recordDigest(recordedInputs, key, value, reasons);
			}
			continue;
		}
		const eq = line.indexOf("=");
		if (eq > 0) {
			const key = line.slice(0, eq).trim();
			const value = line.slice(eq + 1).trim();
			if (seenKeys.has(key)) {
				const prev = seenKeys.get(key) as string;
				reasons.push({
					code: prev === value ? "RECEIPT_DUPLICATE_KEY" : "RECEIPT_CONFLICTING_KEY",
					detail: key,
				});
				if (prev !== value) continue;
			}
			seenKeys.set(key, value);
			kv[key] = value;
		}
	}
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
		scopeExclusions: [],
	};
}

/**
 * A SHA-256 manifest is an integrity/binding surface, NOT a proof verdict. This
 * parser extracts recorded input digests AND binds the companion acceptance
 * evidence (terminal report + verification log) to the manifest's own
 * EVIDENCE-FILE-HASHES section, so the accepted qualification evidence and the
 * manifest cannot drift apart silently.
 */
export interface ManifestEvidenceIntegrity {
	readonly reportSha256: string | null;
	readonly verificationLogSha256: string | null;
}

export function parseManifestReceipt(
	manifestText: string,
	reportText: string | null,
	verificationText: string | null,
	binding: ManifestBinding,
	evidenceIntegrity: ManifestEvidenceIntegrity = { reportSha256: null, verificationLogSha256: null },
): ParsedBaseline {
	const reasons: TypedReason[] = [];
	const recordedInputs: Record<string, string> = {};
	const bases = binding.manifestSectionBases;
	const exclude = new Set(binding.manifestExcludeSections);
	const evidenceHashes: Record<string, string> = {};
	let currentSection: string | null = null;
	for (const raw of manifestText.split(/\r?\n/)) {
		const line = raw.trimEnd();
		if (line.startsWith("# ")) {
			currentSection = line;
			continue;
		}
		if (currentSection === null) continue;
		const m = /^([0-9a-f]{64})\s+(.+)$/.exec(line.trim());
		if (m === null) continue;
		const sha = m[1] as string;
		const rel = m[2].trim();
		if (currentSection === binding.evidenceSectionHeader) {
			const normalized = rel.replace(/^\.\//, "");
			const full = `${binding.evidenceSectionBase}/${normalized}`;
			if (full in evidenceHashes && evidenceHashes[full] !== sha) {
				reasons.push({ code: "MANIFEST_CONFLICTING_EVIDENCE_HASH", detail: full });
				continue;
			}
			evidenceHashes[full] = sha;
			continue;
		}
		if (exclude.has(currentSection)) continue;
		if (!(currentSection in bases)) continue;
		const base = bases[currentSection];
		const fullPath = base.length > 0 ? `${base}/${rel}` : rel;
		if (fullPath in recordedInputs && recordedInputs[fullPath] !== sha) {
			reasons.push({ code: "MANIFEST_CONFLICTING_INPUT_HASH", detail: fullPath });
			continue;
		}
		recordedInputs[fullPath] = sha;
	}

	// F2: the companion acceptance evidence must be integrity-bound by the manifest.
	const bindEvidence = (
		path: string,
		observedSha256: string | null,
		missingCode: string,
		absentBoundCode: string,
	): void => {
		const recorded = evidenceHashes[path];
		if (recorded === undefined) {
			reasons.push({ code: "ACCEPTANCE_EVIDENCE_NOT_MANIFEST_BOUND", detail: `${path}:${absentBoundCode}` });
			return;
		}
		if (observedSha256 === null) {
			reasons.push({ code: missingCode, detail: path });
			return;
		}
		if (observedSha256 !== recorded) {
			reasons.push({ code: "ACCEPTANCE_EVIDENCE_INTEGRITY_MISMATCH", detail: path });
		}
	};
	if (reportText !== null) {
		bindEvidence(
			binding.acceptance.reportPath,
			evidenceIntegrity.reportSha256,
			"ACCEPTANCE_REPORT_NOT_IN_SNAPSHOT",
			"report",
		);
	}
	if (verificationText !== null) {
		bindEvidence(
			binding.acceptance.verificationLogPath,
			evidenceIntegrity.verificationLogSha256,
			"VERIFICATION_LOG_NOT_IN_SNAPSHOT",
			"verification-log",
		);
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
		scopeExclusions: [],
	};
}

/**
 * ACT-CLINEMM-VTK-CQ-05-C1 — parse the committed CANONICAL COMPILED ARTIFACT
 * descriptor. A descriptor/hash alone is NEVER proof: this validates the EXACT
 * canonical scope + subject, the execution subject identity, the artifact digest
 * and byte size, the material build-input fingerprint, the pinned compiler
 * identity, the effective environment identity, the COMPLETE committed input
 * closure and the required successful results. Any missing/ambiguous/inconsistent
 * binding is a typed acceptance refusal (never a silent CURRENT).
 */
export function parseCanonicalArtifactReceipt(
	descriptorText: string,
	binding: CanonicalCompiledArtifactBinding,
	subjectId: string,
	observation?: CanonicalArtifactObservation | null,
): ParsedBaseline {
	let json: unknown;
	try {
		json = JSON.parse(descriptorText);
	} catch {
		return failedBaseline("DESCRIPTOR_PARSE_ERROR", binding.receiptPath);
	}
	const obj = asObj(json);
	if (obj === null) return failedBaseline("DESCRIPTOR_NOT_OBJECT", binding.receiptPath);
	const reasons: TypedReason[] = [];
	const schema = str(obj.schema);
	// ACT-CLINEMM-VTK-CQ-05-C3 — fail closed: the historical v1 descriptor schema is
	// DECLINED for this scope. v1 validated self-declared totals and lacked a frozen
	// phase/provenance contract, so it can never yield canonical CURRENT again.
	if (schema === VTK10_CANONICAL_DESCRIPTOR_SCHEMA) {
		reasons.push({ code: "DESCRIPTOR_V1_DECLINED_FOR_SCOPE", detail: String(schema) });
	}
	if (schema !== binding.descriptorSchema) {
		reasons.push({ code: "DESCRIPTOR_SCHEMA_MISMATCH", detail: String(schema) });
	}
	const isV2 = schema === VTK10_CANONICAL_DESCRIPTOR_SCHEMA_V2;
	if (isV2) {
		// Provenance of the immutable evaluation subject must be present and well-formed.
		if (!/^[0-9a-f]{40}$/.test(String(obj.qualifiedSubjectCommit))) {
			reasons.push({ code: "DESCRIPTOR_SUBJECT_COMMIT_INVALID", detail: String(obj.qualifiedSubjectCommit) });
		}
		if (!/^[0-9a-f]{40}$/.test(String(obj.qualifiedSubjectTree))) {
			reasons.push({ code: "DESCRIPTOR_SUBJECT_TREE_INVALID", detail: String(obj.qualifiedSubjectTree) });
		}
		if (str(obj.buildArguments) !== "elm make src/Main.elm --output=vendor/task-work-ledger.js") {
			reasons.push({ code: "DESCRIPTOR_BUILD_ARGUMENTS_INVALID", detail: String(obj.buildArguments) });
		}
	}
	if (str(obj.subjectId) !== subjectId) {
		reasons.push({ code: "DESCRIPTOR_SUBJECT_MISMATCH", detail: String(obj.subjectId) });
	}
	if (str(obj.qualificationScope) !== binding.qualificationScope) {
		reasons.push({ code: "DESCRIPTOR_SCOPE_MISMATCH", detail: String(obj.qualificationScope) });
	}
	if (str(obj.artifactPath) !== binding.artifactPath) {
		reasons.push({ code: "DESCRIPTOR_ARTIFACT_PATH_MISMATCH", detail: String(obj.artifactPath) });
	}
	if (!isWholeFileSha256(obj.artifactSha256)) {
		reasons.push({ code: "DESCRIPTOR_ARTIFACT_DIGEST_INVALID" });
	}
	const artifactSize = num(obj.artifactSizeBytes);
	if (artifactSize === null || artifactSize <= 0 || !Number.isInteger(artifactSize)) {
		reasons.push({ code: "DESCRIPTOR_ARTIFACT_SIZE_INVALID" });
	}
	if (typeof obj.buildInputDigest !== "string" || !/^sha256:[0-9a-f]{64}$/.test(obj.buildInputDigest)) {
		reasons.push({ code: "DESCRIPTOR_BUILD_INPUT_DIGEST_INVALID" });
	}
	if (
		typeof obj.compilerIdentity !== "string" ||
		!/^elm 0\.19\.2 sha256:[0-9a-f]{64}$/.test(obj.compilerIdentity)
	) {
		reasons.push({ code: "DESCRIPTOR_COMPILER_IDENTITY_INVALID", detail: String(obj.compilerIdentity) });
	}
	const rawInputs = asObj(obj.recordedInputs);
	const recordedInputs: Record<string, string> = {};
	if (rawInputs === null) {
		reasons.push({ code: "DESCRIPTOR_INPUT_CLOSURE_MISSING" });
	} else {
		for (const [p, v] of Object.entries(rawInputs)) {
			if (!isWholeFileSha256(v)) {
				reasons.push({ code: "DESCRIPTOR_INPUT_DIGEST_INVALID", detail: p });
				continue;
			}
			recordedInputs[p] = v;
		}
	}
	for (const req of binding.requiredInputs) {
		if (!(req.path in recordedInputs)) {
			reasons.push({ code: "DESCRIPTOR_REQUIRED_INPUT_UNRECORDED", detail: req.path });
		}
	}
	if (isV2) {
		// ACT-CLINEMM-VTK-CQ-05-C3 — INDEPENDENT recomputation of the closure
		// fingerprints from the recorded whole-file digests. The candidate's own
		// declared fingerprints are never trusted; they are recomputed against the
		// frozen build and proof/consumer input rosters.
		const recompute = (paths: readonly string[]): string | null => {
			const lines: string[] = [];
			for (const p of [...paths].sort()) {
				const sha = recordedInputs[p];
				if (sha === undefined) return null;
				lines.push(`${p}:${sha}`);
			}
			return `sha256:${sha256Hex(lines.join("\n"))}`;
		};
		const buildPaths = VTK10_CANONICAL_BUILD_INPUTS.map((r) => r.path);
		const proofPaths = VTK10_CANONICAL_PROOF_CONSUMER_INPUTS.map((r) => r.path);
		const buildFp = recompute(buildPaths);
		const proofFp = recompute(proofPaths);
		if (buildFp === null || obj.buildClosureFingerprint !== buildFp) {
			reasons.push({ code: "DESCRIPTOR_BUILD_CLOSURE_FINGERPRINT_MISMATCH" });
		}
		if (proofFp === null || obj.proofConsumerClosureFingerprint !== proofFp) {
			reasons.push({ code: "DESCRIPTOR_PROOF_CONSUMER_CLOSURE_FINGERPRINT_MISMATCH" });
		}
		// External dependency commitment binding: the committed commitment's own
		// digest must be recorded in the closure, and the package-set fingerprint
		// must be recomputed from the declared material digests.
		const edc = asObj(obj.externalDependencyCommitment);
		if (edc === null) {
			reasons.push({ code: "DESCRIPTOR_EXTERNAL_DEPENDENCY_BINDING_MISSING" });
		} else {
			if (edc.schema !== ELM_EXTERNAL_DEPENDENCY_COMMITMENT_SCHEMA) {
				reasons.push({ code: "DESCRIPTOR_EXTERNAL_DEPENDENCY_SCHEMA_MISMATCH", detail: String(edc.schema) });
			}
			if (edc.path !== ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH) {
				reasons.push({ code: "DESCRIPTOR_EXTERNAL_DEPENDENCY_PATH_MISMATCH", detail: String(edc.path) });
			}
			if (!isWholeFileSha256(edc.commitmentSha256)) {
				reasons.push({ code: "DESCRIPTOR_EXTERNAL_COMMITMENT_DIGEST_INVALID" });
			} else if (recordedInputs[ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH] !== edc.commitmentSha256) {
				reasons.push({ code: "DESCRIPTOR_EXTERNAL_COMMITMENT_NOT_IN_CLOSURE" });
			}
			const pkgsRaw = edc.packages;
			if (!Array.isArray(pkgsRaw) || pkgsRaw.length === 0) {
				reasons.push({ code: "DESCRIPTOR_EXTERNAL_PACKAGES_MISSING" });
			} else {
				const pkgs: ExternalDependencyPackage[] = [];
				let pkgsValid = true;
				for (const rawPkg of pkgsRaw) {
					const p = asObj(rawPkg);
					if (
						p === null ||
						typeof p.name !== "string" ||
						typeof p.version !== "string" ||
						typeof p.materialFileCount !== "number" ||
						!isWholeFileSha256(String(p.contentDigest).replace(/^sha256:/, ""))
					) {
						pkgsValid = false;
						reasons.push({ code: "DESCRIPTOR_EXTERNAL_PACKAGE_INVALID", detail: String((p ?? {}).name) });
						continue;
					}
					pkgs.push({
						name: p.name as string,
						version: p.version as string,
						materialFileCount: p.materialFileCount as number,
						contentDigest: p.contentDigest as string,
					});
				}
				if (pkgsValid && pkgs.length > 0) {
					const recomputed = externalDependencySetFingerprint({
						schema: String(edc.schema),
						elmVersion: "0.19.2",
						resolvedFrom: "apps/vscode/elm/task-work-ledger/elm.json",
						digestAlgorithm: "",
						packages: pkgs,
						exclusions: [],
					});
					if (edc.setFingerprint !== recomputed) {
						reasons.push({ code: "DESCRIPTOR_EXTERNAL_SET_FINGERPRINT_MISMATCH" });
					}
				}
			}
		}
	}
	if (isV2) {
		// ACT-CLINEMM-VTK-CQ-05-C4 — INDEPENDENT BINDING. The descriptor's own
		// numbers are never trusted: the execution subject, the committed Elm source
		// membership, the committed whole-file digests, the committed dependency
		// commitment and the raw phase evidence are observed independently.
		if (observation === undefined || observation === null) {
			reasons.push({ code: "DESCRIPTOR_INDEPENDENT_OBSERVATION_UNAVAILABLE" });
		} else {
			const descCommit = String(obj.qualifiedSubjectCommit);
			const descTree = String(obj.qualifiedSubjectTree);
			if (observation.subjectCommit === null || descCommit !== observation.subjectCommit) {
				reasons.push({
					code: "DESCRIPTOR_SUBJECT_COMMIT_NOT_OBSERVED",
					detail: `${descCommit}!=${observation.subjectCommit ?? "unresolved"}`,
				});
			}
			if (observation.subjectTree === null || descTree !== observation.subjectTree) {
				reasons.push({
					code: "DESCRIPTOR_SUBJECT_TREE_NOT_OBSERVED",
					detail: `${descTree}!=${observation.subjectTree ?? "unresolved"}`,
				});
			}
			const idx = observation.selectedIndexEntry;
			if (idx !== null && (idx.qualifiedSubjectCommit !== descCommit || idx.qualifiedSubjectTree !== descTree)) {
				reasons.push({ code: "DESCRIPTOR_INDEX_SUBJECT_MISMATCH" });
			}
			const membership = observation.elmSourceMembership;
			if (membership === null || membership.length === 0) {
				reasons.push({ code: "DESCRIPTOR_ELM_MEMBERSHIP_UNOBSERVABLE" });
			} else {
				for (const member of membership) {
					if (!(member in recordedInputs)) {
						reasons.push({ code: "DESCRIPTOR_ELM_SOURCE_MEMBER_UNRECORDED", detail: member });
					}
				}
			}
			const observed: Record<string, string> = {};
			const buildPaths = requiredBuildInputPaths(membership);
			const proofPaths = proofConsumerInputPaths();
			const requiredSet = new Set<string>([
				...binding.requiredInputs.map((r) => r.path),
				...(membership ?? []),
				...proofPaths,
			]);
			for (const p of [...requiredSet].sort()) {
				const sha = observation.readCommittedSha256(p);
				if (sha === null) {
					reasons.push({ code: "DESCRIPTOR_REQUIRED_INPUT_UNOBSERVABLE", detail: p });
					continue;
				}
				observed[p] = sha;
				if (recordedInputs[p] !== sha) {
					reasons.push({ code: "DESCRIPTOR_INPUT_NOT_COMMITTED", detail: p });
				}
			}
			const recomputeObserved = (paths: readonly string[] | null): string | null => {
				if (paths === null) return null;
				const lines: string[] = [];
				for (const p of paths) {
					const sha = observed[p];
					if (sha === undefined) return null;
					lines.push(`${p}:${sha}`);
				}
				return `sha256:${sha256Hex(lines.join("\n"))}`;
			};
			const buildFpObserved = recomputeObserved(buildPaths);
			const proofFpObserved = recomputeObserved(proofPaths);
			if (buildFpObserved === null || obj.buildClosureFingerprint !== buildFpObserved) {
				reasons.push({ code: "DESCRIPTOR_BUILD_CLOSURE_NOT_COMMITTED" });
			}
			if (proofFpObserved === null || obj.proofConsumerClosureFingerprint !== proofFpObserved) {
				reasons.push({ code: "DESCRIPTOR_PROOF_CONSUMER_CLOSURE_NOT_COMMITTED" });
			}
		}
	}
	if (isV2 && observation !== undefined && observation !== null) {
		// External dependency commitment: independently parsed COMMITTED commitment.
		const obsCommit = observation.committedCommitment;
		if (obsCommit === null || obsCommit.commitment === null) {
			reasons.push({
				code: "DESCRIPTOR_EXTERNAL_COMMITMENT_UNOBSERVABLE",
				detail: obsCommit === null ? "absent" : obsCommit.reasons.map((r) => r.code).join(","),
			});
		} else {
			const committedCommitment = obsCommit.commitment;
			const committedSha = observation.readCommittedSha256(ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH);
			const edcObj = asObj(obj.externalDependencyCommitment);
			if (committedSha === null || edcObj === null || edcObj.commitmentSha256 !== committedSha) {
				reasons.push({ code: "DESCRIPTOR_EXTERNAL_COMMITMENT_NOT_OBSERVED" });
			}
			if (edcObj !== null) {
				const claimed = Array.isArray(edcObj.packages) ? edcObj.packages : [];
				const claimedMap = new Map<string, { materialFileCount: unknown; contentDigest: unknown }>();
				for (const rawPkg of claimed) {
					const p = asObj(rawPkg);
					if (p === null) continue;
					claimedMap.set(`${String(p.name)}@${String(p.version)}`, {
						materialFileCount: p.materialFileCount,
						contentDigest: p.contentDigest,
					});
				}
				const committedMap = new Map(
					committedCommitment.packages.map((p) => [
						`${p.name}@${p.version}`,
						{ materialFileCount: p.materialFileCount, contentDigest: p.contentDigest },
					]),
				);
				if (claimedMap.size !== committedMap.size) {
					reasons.push({ code: "DESCRIPTOR_EXTERNAL_PACKAGE_SET_MISMATCH" });
				}
				for (const [key, committedPkg] of committedMap) {
					const claimedPkg = claimedMap.get(key);
					if (claimedPkg === undefined) {
						reasons.push({ code: "DESCRIPTOR_EXTERNAL_PACKAGE_NOT_COMMITTED", detail: key });
						continue;
					}
					if (
						claimedPkg.materialFileCount !== committedPkg.materialFileCount ||
						claimedPkg.contentDigest !== committedPkg.contentDigest
					) {
						reasons.push({ code: "DESCRIPTOR_EXTERNAL_PACKAGE_DIFFERS_FROM_COMMITMENT", detail: key });
					}
				}
				if (edcObj.setFingerprint !== obsCommit.setFingerprint) {
					reasons.push({ code: "DESCRIPTOR_EXTERNAL_SET_FINGERPRINT_NOT_COMMITTED" });
				}
			}
			if (observation.elmJsonText === null) {
				reasons.push({ code: "DESCRIPTOR_RESOLVER_ELM_JSON_UNOBSERVABLE" });
			} else {
				const resolver = verifyResolverCorrespondence(observation.elmJsonText, committedCommitment);
				if (!resolver.ok) {
					reasons.push({
						code: "DESCRIPTOR_RESOLVER_CORRESPONDENCE_MISMATCH",
						detail: resolver.reasons.map((r) => r.code).join(","),
					});
				}
			}
		}
	}
	if (isV2 && observation !== undefined && observation !== null) {
		// Raw phase evidence: exact phase membership, uniqueness, ACT-owned committed bytes.
		const evObj = asObj(obj.evidence);
		const rawArtifacts = evObj === null ? null : evObj.rawArtifacts;
		if (evObj === null || !Array.isArray(rawArtifacts)) {
			reasons.push({ code: "DESCRIPTOR_RAW_EVIDENCE_MISSING" });
		} else {
			const seenPhases = new Set<string>();
			for (const rawEntry of rawArtifacts) {
				const entry = asObj(rawEntry);
				if (entry === null) {
					reasons.push({ code: "DESCRIPTOR_RAW_EVIDENCE_ENTRY_INVALID" });
					continue;
				}
				const phase = str(entry.phase);
				const path = str(entry.path);
				const digest = entry.sha256;
				const byteSize = num(entry.byteSize);
				if (phase === null || !(VTK10_CANONICAL_RAW_EVIDENCE_PHASES as readonly string[]).includes(phase)) {
					reasons.push({ code: "DESCRIPTOR_RAW_EVIDENCE_PHASE_UNKNOWN", detail: String(phase) });
					continue;
				}
				if (seenPhases.has(phase)) {
					reasons.push({ code: "DESCRIPTOR_RAW_EVIDENCE_PHASE_DUPLICATE", detail: phase });
					continue;
				}
				seenPhases.add(phase);
				if (
					path === null ||
					!path.startsWith(VTK10_CANONICAL_RAW_EVIDENCE_ROOT_PREFIX) ||
					path.includes("..") ||
					!path.startsWith(`${VTK10_CANONICAL_RAW_EVIDENCE_ROOT_PREFIX}ACT-`)
				) {
					reasons.push({ code: "DESCRIPTOR_RAW_EVIDENCE_PATH_OUTSIDE_ACT_ROOT", detail: String(path) });
					continue;
				}
				if (!isWholeFileSha256(digest) || byteSize === null || byteSize <= 0) {
					reasons.push({ code: "DESCRIPTOR_RAW_EVIDENCE_IDENTITY_INVALID", detail: phase });
					continue;
				}
				const observedDigest = observation.readEvidenceSha256(path);
				if (observedDigest === null || observedDigest !== digest) {
					reasons.push({ code: "DESCRIPTOR_RAW_EVIDENCE_NOT_OBSERVED", detail: `${phase}:${path}` });
				}
			}
			for (const phase of VTK10_CANONICAL_RAW_EVIDENCE_PHASES) {
				if (!seenPhases.has(phase)) {
					reasons.push({ code: "DESCRIPTOR_RAW_EVIDENCE_PHASE_MISSING", detail: phase });
				}
			}
		}
	}
	const env = asObj(obj.environment);
	const recordedTools: Record<string, string> = {};
	const recordedPinnedEnv: Record<string, string> = {};
	if (env === null) {
		reasons.push({ code: "DESCRIPTOR_ENVIRONMENT_MISSING" });
	} else {
		const dafny = establishedToolValue(env.dafny);
		const solverVersion = normalizeSolverVersion(env.solverVersion ?? env.z3Version ?? null);
		const solverKind = establishedToolValue(env.solverKind);
		const elm = establishedToolValue(env.elm);
		const node = establishedToolValue(env.node);
		const bun = establishedToolValue(env.bun);
		if (dafny === null) reasons.push({ code: "DESCRIPTOR_DAFNY_IDENTITY_MISSING" });
		else recordedTools.dafny = dafny;
		if (solverVersion === null) reasons.push({ code: "DESCRIPTOR_SOLVER_IDENTITY_MISSING" });
		else recordedTools.solver_version = solverVersion;
		if (solverKind === null) reasons.push({ code: "DESCRIPTOR_SOLVER_KIND_MISSING" });
		else recordedTools.solver_kind = solverKind;
		const solverPath = establishedToolValue(env.solverPath);
		if (solverPath === null) reasons.push({ code: "DESCRIPTOR_SOLVER_PATH_MISSING" });
		else recordedPinnedEnv.solver_path = solverPath;
		if (elm === null) reasons.push({ code: "DESCRIPTOR_ELM_IDENTITY_MISSING" });
		else recordedPinnedEnv.elm = elm;
		if (node === null) reasons.push({ code: "DESCRIPTOR_NODE_IDENTITY_MISSING" });
		else recordedPinnedEnv.node = node;
		if (bun === null) reasons.push({ code: "DESCRIPTOR_BUN_IDENTITY_MISSING" });
		else recordedPinnedEnv.bun = bun;
		const platform = establishedToolValue(env.platform);
		if (platform === null) reasons.push({ code: "DESCRIPTOR_PLATFORM_MISSING" });
		else recordedPinnedEnv.platform = platform;
		const boundary = establishedToolValue(env.boundary);
		if (boundary === null) reasons.push({ code: "DESCRIPTOR_ENV_BOUNDARY_MISSING" });
		else recordedPinnedEnv.boundary = boundary;
	}
	if (typeof obj.artifactSha256 === "string") recordedPinnedEnv.artifact_sha256 = obj.artifactSha256;
	if (artifactSize !== null) recordedPinnedEnv.artifact_size_bytes = String(artifactSize);
	validateCanonicalResults(obj, reasons, isV2);
	return {
		parseError: null,
		acceptanceValid: reasons.length === 0,
		acceptanceReasons: reasons,
		recordedInputs,
		recordedTools,
		recordedPinnedEnv,
		recordedSchemaVersion: schema,
		recordedToolPath: recordedPinnedEnv.solver_path ?? null,
		scopeExclusions: [],
	};
}

/**
 * ACT-CLINEMM-VTK-CQ-05-C1 — the descriptor's required successful results must all
 * be present and genuinely successful. A missing phase, a failed count or a
 * surviving adverse mutant is a typed refusal: the required phase set is NEVER
 * inferred from a self-declared PASS.
 */
/**
 * ACT-CLINEMM-VTK-CQ-05-C3 — STRICT frozen phase census for v2 descriptors.
 *
 * The required phase identities, result types and counts are FROZEN from the
 * historical VTK-10-02 evidence and are validated INDEPENDENTLY of any candidate's
 * own self-declared expected totals. A candidate that reports a self-consistent
 * but incomplete roster (e.g. `expected: 10, verified: 10` for theorems but only
 * one formal group) is refused. No phase may be silently excluded.
 */
function validateCanonicalFrozenPhases(ev: Json, obj: Json, reasons: TypedReason[]): void {
	const F = VTK10_CANONICAL_FROZEN_PHASES;
	// adapter
	const adapter = asObj(ev.adapter);
	if (adapter === null || num(adapter.exit) !== F.adapter.exit || adapter.byteIdentical !== F.adapter.byteIdentical) {
		reasons.push({ code: "DESCRIPTOR_V2_ADAPTER_PHASE_FAILED" });
	}
	// theorems: T1–T10 verified + required formal groups 3/53/5 with zero errors.
	const theorems = asObj(ev.theorems);
	if (theorems === null) {
		reasons.push({ code: "DESCRIPTOR_V2_THEOREM_PHASE_MISSING" });
	} else {
		if (
			num(theorems.expected) !== F.theorems.expected ||
			num(theorems.verified) !== F.theorems.verified ||
			num(theorems.failed) !== F.theorems.failed ||
			num(theorems.notExecuted) !== F.theorems.notExecuted
		) {
			reasons.push({ code: "DESCRIPTOR_V2_THEOREM_CENSUS_MISMATCH" });
		}
		const perTargetRaw = theorems.perTarget;
		if (!Array.isArray(perTargetRaw)) {
			reasons.push({ code: "DESCRIPTOR_V2_THEOREM_GROUPS_MISSING" });
		} else {
			for (const required of F.theorems.groups) {
				const found = perTargetRaw
					.map((t) => asObj(t))
					.find((t) => t !== null && str(t.file) === required.file);
				if (
					found === undefined ||
					found === null ||
					num(found.verified) !== required.verified ||
					num(found.errors) !== required.errors
				) {
					reasons.push({ code: "DESCRIPTOR_V2_THEOREM_GROUP_MISMATCH", detail: required.file });
				}
			}
		}
	}
	// L1 70/70
	const l1 = asObj(ev.l1);
	if (
		l1 === null ||
		num(l1.expected) !== F.l1.expected ||
		num(l1.observed) !== F.l1.observed ||
		num(l1.problems) !== F.l1.problems ||
		num(l1.mismatches) !== F.l1.mismatches ||
		l1.pass !== true
	) {
		reasons.push({ code: "DESCRIPTOR_V2_L1_CENSUS_MISMATCH" });
	}
	// L2 70/70
	const l2 = asObj(ev.l2);
	if (
		l2 === null ||
		num(l2.expected) !== F.l2.expected ||
		num(l2.observed) !== F.l2.observed ||
		num(l2.problems) !== F.l2.problems ||
		l2.pass !== true
	) {
		reasons.push({ code: "DESCRIPTOR_V2_L2_CENSUS_MISMATCH" });
	}
	// L3 5/5 on the exact artifact
	const l3 = asObj(ev.l3);
	if (
		l3 === null ||
		num(l3.tests) !== F.l3.tests ||
		num(l3.passed) !== F.l3.passed ||
		num(l3.failed) !== F.l3.failed ||
		l3.pass !== true ||
		l3.exactArtifactSha256 !== obj.artifactSha256
	) {
		reasons.push({ code: "DESCRIPTOR_V2_L3_CENSUS_MISMATCH" });
	}
	// adverse 12/12 semantic kills, zero survivors/invalid/not executed.
	// `notExecuted` is derived from expected-executed (both pinned to 12) so zero
	// not-executed is enforced even though the incumbent emitter only observes
	// `expected`/`executed`; an explicitly recorded non-zero `notExecuted` is refused.
	const adverse = asObj(ev.adverse);
	const adverseNotExecuted = adverse === null ? null : num(adverse.notExecuted);
	if (
		adverse === null ||
		num(adverse.expected) !== F.adverse.expected ||
		num(adverse.executed) !== F.adverse.executed ||
		num(adverse.semanticKilled) !== F.adverse.semanticKilled ||
		num(adverse.survived) !== F.adverse.survived ||
		num(adverse.invalid) !== F.adverse.invalid ||
		(adverseNotExecuted !== null && adverseNotExecuted !== F.adverse.notExecuted) ||
		adverse.pass !== true
	) {
		reasons.push({ code: "DESCRIPTOR_V2_ADVERSE_CENSUS_MISMATCH" });
	}
	// source-binding 5/5 rejected
	const sb = asObj(ev.sourceBinding);
	if (
		sb === null ||
		num(sb.expected) !== F.sourceBinding.expected ||
		num(sb.executed) !== F.sourceBinding.executed ||
		num(sb.rejected) !== F.sourceBinding.rejected ||
		num(sb.notRejected) !== F.sourceBinding.notRejected ||
		num(sb.invalid) !== F.sourceBinding.invalid ||
		sb.pass !== true
	) {
		reasons.push({ code: "DESCRIPTOR_V2_SOURCE_BINDING_CENSUS_MISMATCH" });
	}
}

function validateCanonicalResults(obj: Json, reasons: TypedReason[], isV2 = false): void {
	const ev = asObj(obj.evidence);
	if (ev === null) {
		reasons.push({ code: "DESCRIPTOR_EVIDENCE_MISSING" });
		return;
	}
	if (isV2) validateCanonicalFrozenPhases(ev, obj, reasons);
	const builds = asObj(ev.twoIndependentBuilds);
	if (builds === null) {
		reasons.push({ code: "DESCRIPTOR_BUILD_WITNESS_MISSING" });
	} else {
		const b1 = num(builds.build1Exit);
		const b2 = num(builds.build2Exit);
		const s1 = num(builds.build1SizeBytes);
		const s2 = num(builds.build2SizeBytes);
		const d1 = isWholeFileSha256(builds.build1Sha256);
		const d2 = isWholeFileSha256(builds.build2Sha256);
		if (b1 !== 0 || b2 !== 0) reasons.push({ code: "DESCRIPTOR_BUILD_EXIT_NONZERO" });
		if (!d1 || !d2) reasons.push({ code: "DESCRIPTOR_BUILD_DIGEST_INVALID" });
		if (s1 === null || s2 === null || s1 <= 0 || s1 !== s2) {
			reasons.push({ code: "DESCRIPTOR_BUILD_SIZE_MISMATCH" });
		}
		if (builds.build1Sha256 !== builds.build2Sha256) {
			reasons.push({ code: "DESCRIPTOR_BUILD_DIGEST_MISMATCH" });
		}
		if (builds.byteEqual !== true) reasons.push({ code: "DESCRIPTOR_BUILD_BYTES_NOT_EQUAL" });
		if (builds.build1Sha256 !== obj.artifactSha256) {
			reasons.push({ code: "DESCRIPTOR_ARTIFACT_DIGEST_NOT_BUILT" });
		}
		if (s1 !== null && obj.artifactSizeBytes !== s1) {
			reasons.push({ code: "DESCRIPTOR_ARTIFACT_SIZE_NOT_BUILT" });
		}
		if (builds.build1InputDigest !== obj.buildInputDigest || builds.build2InputDigest !== obj.buildInputDigest) {
			reasons.push({ code: "DESCRIPTOR_BUILD_INPUT_FINGERPRINT_MISMATCH" });
		}
	}
	const theorems = asObj(ev.theorems);
	if (theorems === null) {
		reasons.push({ code: "DESCRIPTOR_THEOREM_PHASE_MISSING" });
	} else if (
		num(theorems.expected) === null ||
		num(theorems.verified) === null ||
		num(theorems.failed) !== 0 ||
		num(theorems.notExecuted) !== 0 ||
		(num(theorems.verified) as number) < (num(theorems.expected) as number)
	) {
		reasons.push({ code: "DESCRIPTOR_THEOREM_PHASE_FAILED" });
	}
	const l1 = asObj(ev.l1);
	if (
		l1 === null ||
		num(l1.expected) === null ||
		num(l1.observed) !== num(l1.expected) ||
		num(l1.problems) !== 0 ||
		l1.pass !== true
	) {
		reasons.push({ code: "DESCRIPTOR_L1_PHASE_FAILED" });
	}
	const l2 = asObj(ev.l2);
	if (
		l2 === null ||
		num(l2.expected) === null ||
		num(l2.observed) !== num(l2.expected) ||
		num(l2.problems) !== 0 ||
		l2.pass !== true
	) {
		reasons.push({ code: "DESCRIPTOR_L2_PHASE_FAILED" });
	}
	const l3 = asObj(ev.l3);
	if (l3 === null || num(l3.tests) === null || num(l3.passed) !== num(l3.tests) || l3.pass !== true) {
		reasons.push({ code: "DESCRIPTOR_L3_PHASE_FAILED" });
	} else if (l3.exactArtifactSha256 !== obj.artifactSha256) {
		reasons.push({ code: "DESCRIPTOR_L3_ARTIFACT_NOT_EXACT" });
	}
	const adverse = asObj(ev.adverse);
	if (
		adverse === null ||
		num(adverse.executed) === null ||
		num(adverse.semanticKilled) !== num(adverse.executed) ||
		num(adverse.survived) !== 0 ||
		num(adverse.invalid) !== 0 ||
		adverse.pass !== true
	) {
		reasons.push({ code: "DESCRIPTOR_ADVERSE_PHASE_FAILED" });
	}
	const sb = asObj(ev.sourceBinding);
	if (
		sb === null ||
		num(sb.expected) === null ||
		num(sb.executed) !== num(sb.expected) ||
		num(sb.rejected) !== num(sb.expected) ||
		num(sb.notRejected) !== 0 ||
		num(sb.invalid) !== 0 ||
		sb.pass !== true
	) {
		reasons.push({ code: "DESCRIPTOR_SOURCE_BINDING_PHASE_FAILED" });
	}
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
	readonly scope: "COMPILED_CONSUMER_ARTIFACT" | "CANONICAL_COMPILED_ARTIFACT_DERIVATION";
	readonly note: string;
}

export interface BaselineObservation {
	readonly valid: boolean;
	readonly receiptPath: string | null;
	/** Receipt actually selected as the applicability basis by the acceptance index. */
	readonly selectedReceiptPath: string | null;
	readonly receiptIdentity: string | null;
	readonly recordedSchemaVersion: string | null;
	readonly selection: ReceiptSelection;
	readonly reasons: readonly TypedReason[];
	/** F2: scopes the receipt itself declares excluded by its scoped selection. */
	readonly scopeExclusions: readonly string[];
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
	/** What this read-only observation is allowed to establish. */
	readonly basis: "COMMITTED_REGISTRATION_PREREQUISITES";
	/** Never CONFIRMED by a read-only observation (F4). */
	readonly executionReadiness: "NOT_ESTABLISHED" | "UNKNOWN";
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
	readonly registrationPolicy: RegistrationPolicyCorrespondence;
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

/**
 * F5 — explicit acceptance of a NEW qualification receipt.
 *
 * The index is repository-owned committed data read from the EVALUATED
 * SNAPSHOT. Selection binds exact subject, exact declared scope, exact required
 * scopes, exact receipt identity (whole-file sha256), exact input-closure
 * fingerprint and the acceptance state. There is no timestamp ordering, no
 * lexicographic newest-file rule and no generic PASS-based selection.
 */
export interface AcceptedReceiptEntry {
	readonly acceptanceId: string;
	readonly subjectId: string;
	readonly qualificationScope: string;
	readonly requestedScope: string;
	readonly receiptPath: string;
	readonly receiptSha256: string;
	readonly requiredScopes: readonly string[];
	readonly inputFingerprint: string;
	readonly acceptanceState: "ACCEPTED" | "REJECTED" | "INCOMPLETE";
	readonly acceptedByAct: string;
	readonly qualifiedSubjectCommit: string;
	readonly qualifiedSubjectTree: string;
}

export interface AcceptedReceiptIndex {
	readonly present: boolean;
	readonly schema: string | null;
	readonly entries: readonly AcceptedReceiptEntry[];
	readonly reasons: readonly TypedReason[];
}

/** Exact input-closure fingerprint: sorted `path:sha256` lines over required inputs. */
export function inputClosureFingerprint(
	recordedInputs: Readonly<Record<string, string>>,
	paths: readonly string[],
): string | null {
	const lines: string[] = [];
	for (const p of [...paths].sort()) {
		const sha = recordedInputs[p];
		if (sha === undefined) return null;
		lines.push(`${p}:${sha}`);
	}
	return sha256Hex(lines.join("\n"));
}

export function loadAcceptedReceiptIndex(snapshot: Snapshot): AcceptedReceiptIndex {
	const text = snapshot.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	if (text === null) return { present: false, schema: null, entries: [], reasons: [] };
	const reasons: TypedReason[] = [];
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return {
			present: true,
			schema: null,
			entries: [],
			reasons: [{ code: "ACCEPTED_RECEIPT_INDEX_MALFORMED", detail: ACCEPTED_RECEIPT_INDEX_PATH }],
		};
	}
	const obj = asObj(json);
	const schema = obj !== null ? str(obj.schema) : null;
	if (schema !== ACCEPTED_RECEIPT_INDEX_SCHEMA) {
		reasons.push({
			code: "ACCEPTED_RECEIPT_INDEX_SCHEMA_UNSUPPORTED",
			detail: String(schema),
		});
		return { present: true, schema, entries: [], reasons };
	}
	const rawEntries = obj?.entries;
	if (!Array.isArray(rawEntries)) {
		reasons.push({ code: "ACCEPTED_RECEIPT_INDEX_MALFORMED", detail: "entries-not-array" });
		return { present: true, schema, entries: [], reasons };
	}
	const entries: AcceptedReceiptEntry[] = [];
	for (const raw of rawEntries) {
		const e = asObj(raw);
		if (e === null) {
			reasons.push({ code: "ACCEPTED_RECEIPT_ENTRY_MALFORMED", detail: "non-object" });
			continue;
		}
		const acceptanceId = establishedToolValue(e.acceptanceId);
		const subjectId = establishedToolValue(e.subjectId);
		const qualificationScope = establishedToolValue(e.qualificationScope);
		const requestedScope = establishedToolValue(e.requestedScope);
		const receiptPath = establishedToolValue(e.receiptPath);
		const acceptedByAct = establishedToolValue(e.acceptedByAct);
		const qualifiedSubjectCommit = establishedToolValue(e.qualifiedSubjectCommit);
		const qualifiedSubjectTree = establishedToolValue(e.qualifiedSubjectTree);
		const requiredScopes = Array.isArray(e.requiredScopes)
			? e.requiredScopes.filter((s): s is string => typeof s === "string" && s.length > 0)
			: [];
		const stateRaw = str(e.acceptanceState);
		if (
			acceptanceId === null ||
			subjectId === null ||
			qualificationScope === null ||
			requestedScope === null ||
			receiptPath === null ||
			acceptedByAct === null ||
			qualifiedSubjectCommit === null ||
			qualifiedSubjectTree === null ||
			!isWholeFileSha256(e.receiptSha256) ||
			!isWholeFileSha256(e.inputFingerprint) ||
			requiredScopes.length === 0 ||
			(stateRaw !== "ACCEPTED" && stateRaw !== "REJECTED" && stateRaw !== "INCOMPLETE")
		) {
			reasons.push({
				code: "ACCEPTED_RECEIPT_ENTRY_MALFORMED",
				detail: acceptanceId ?? "unknown-entry",
			});
			continue;
		}
		entries.push({
			acceptanceId,
			subjectId,
			qualificationScope,
			requestedScope,
			receiptPath,
			receiptSha256: e.receiptSha256 as string,
			requiredScopes,
			inputFingerprint: e.inputFingerprint as string,
			acceptanceState: stateRaw,
			acceptedByAct,
			qualifiedSubjectCommit,
			qualifiedSubjectTree,
		});
	}
	return { present: true, schema, entries, reasons };
}

export interface ReceiptSelection {
	/** Where the applicability basis came from. */
	readonly source: "HISTORICAL_REGISTERED_BINDING" | "ACCEPTED_INDEX_ENTRY" | "REFUSED";
	/** Selection outcome for this subject (deterministic, read-only). */
	readonly acceptanceId: string | null;
	readonly receiptPath: string | null;
	readonly requiredScopes: readonly string[] | null;
	/** W1.3 — immutable execution subject recorded by the selected acceptance. */
	readonly qualifiedSubjectCommit: string | null;
	readonly qualifiedSubjectTree: string | null;
	readonly inputFingerprint: string | null;
	readonly reasons: readonly TypedReason[];
}

/** Semantic scope-set equality (independent of ordering). */
function sameScopeSet(a: readonly string[], b: readonly string[]): boolean {
	const sa = new Set(a);
	const sb = new Set(b);
	if (sa.size !== sb.size) return false;
	for (const s of sa) if (!sb.has(s)) return false;
	return true;
}

interface BindingParseResult {
	readonly parsed: ParsedBaseline;
	readonly receiptIdentity: string | null;
	/**
	 * ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — the EXACT trusted historical required-input
	 * path set resolved from an authorized, committed accepted-index selection's
	 * read context for an already-accepted composed baseline. It is returned so
	 * F5 evaluates BOTH the fingerprint and the subject-binding over exactly the
	 * same trusted path set the historical parser used. Absent for every current
	 * (fresh) evaluation, which uses the registration's full required inputs.
	 */
	readonly trustedHistoricalRequiredInputPaths?: readonly string[];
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
		scopeExclusions: [],
	};
}

const HISTORICAL_SELECTION = (reg: Registration): ReceiptSelection => {
	const b = reg.binding;
	const scopes =
		b !== null &&
		(b.kind === "gate-canonical-receipt-json" ||
			b.kind === "canonical-compiled-artifact" ||
			isComposedProofBindingKind(b.kind))
			? b.requiredScopes
			: null;
	return {
		source: "HISTORICAL_REGISTERED_BINDING",
		acceptanceId: null,
		receiptPath: b !== null && b.kind !== "none" ? b.receiptPath : null,
		requiredScopes: scopes,
		qualifiedSubjectCommit: null,
		qualifiedSubjectTree: null,
		inputFingerprint: null,
		reasons: [],
	};
};

/**
 * F5 — deterministic, read-only accepted-receipt selection for ONE subject.
 * A successor entry that is absent, rejected, ambiguous, identity-mismatched or
 * not declared by the registration is REFUSED: it never produces a new CURRENT
 * claim, and the refusal reason is conserved.
 *
 * ACT-CLINEMM-VTK-CQ-03 (W1.1/W1.2/W1.3): a successor acceptance can NO LONGER
 * weaken the registration's policy. The CLI that produced a C1 P0 replaced the
 * parser's registered required-scope set with the (possibly narrower) list
 * declared by the index entry. Now:
 *  - the entry's declared required-scope set must be EXACTLY the registration's
 *    registration-defined set (semantic set equality, order-independent),
 *  - the entry's own required-scope list may not contain duplicates,
 *  - `requestedScope` and `qualificationScope` must both agree with the
 *    registration's declared scope,
 *  - the recorded execution subject must resolve through LOCAL GIT OBJECT
 *    RESOLUTION (`<commit>^{commit}` / `<commit>^{tree}`), and the recorded
 *    tree must equal the resolved tree; the receipt's recorded required-input
 *    hashes must bind to that immutable subject (verified in `evaluateOwn`).
 * A missing provenance capability declines the acceptance rather than promoting
 * incomplete evidence.
 */
function selectAcceptedReceipt(
	snapshot: Snapshot,
	reg: Registration,
	index: AcceptedReceiptIndex,
): ReceiptSelection {
	if (!index.present) return HISTORICAL_SELECTION(reg);
	const refuse = (reasons: TypedReason[]): ReceiptSelection => ({
		source: "REFUSED",
		acceptanceId: null,
		receiptPath: null,
		requiredScopes: null,
		qualifiedSubjectCommit: null,
		qualifiedSubjectTree: null,
		inputFingerprint: null,
		reasons,
	});
	if (index.reasons.length > 0) return refuse([...index.reasons]);
	const candidates = index.entries.filter((e) => e.subjectId === reg.subjectId);
	if (candidates.length === 0) return HISTORICAL_SELECTION(reg);
	const binding = reg.binding;
	if (
		binding === null ||
		(binding.kind !== "gate-canonical-receipt-json" &&
			binding.kind !== "canonical-compiled-artifact" &&
			!isComposedProofBindingKind(binding.kind))
	) {
		return refuse([{ code: "ACCEPTED_RECEIPT_SUBJECT_NOT_BINDABLE", detail: reg.subjectId }]);
	}
	const accepted = candidates.filter((e) => e.acceptanceState === "ACCEPTED");
	const notAccepted = candidates.filter((e) => e.acceptanceState !== "ACCEPTED");
	if (notAccepted.length > 0) {
		return refuse(
			notAccepted.map((e) => ({
				code: "ACCEPTED_RECEIPT_NOT_ACCEPTED",
				detail: `${e.acceptanceId}:${e.acceptanceState}`,
			})),
		);
	}
	if (accepted.length > 1) {
		return refuse([
			{
				code: "AMBIGUOUS_ACCEPTED_RECEIPT_SELECTION",
				detail: accepted
					.map((e) => e.acceptanceId)
					.sort()
					.join(","),
			},
		]);
	}
	const entry = accepted[0] as AcceptedReceiptEntry;
	const reasons: TypedReason[] = [];
	if (entry.qualificationScope !== reg.declaredScope) {
		reasons.push({
			code: "ACCEPTED_RECEIPT_SCOPE_NOT_DECLARED",
			detail: `${entry.qualificationScope}!=${String(reg.declaredScope)}`,
		});
	}
	// W1.2 — requested/qualification scope correspondence: both must agree with
	// the registration's declared scope. A scoped composition exclusion is a
	// property of the receipt within the intended qualified scope, never a way to
	// drop a mandatory scope check.
	if (entry.requestedScope !== entry.qualificationScope) {
		reasons.push({
			code: "ACCEPTED_RECEIPT_REQUESTED_SCOPE_MISMATCH",
			detail: `${entry.requestedScope}!=${entry.qualificationScope}`,
		});
	}
	// W1.1 — index entries cannot weaken policy: the entry's required-scope list
	// must be EXACTLY the registration-defined set, with no duplicates.
	const dups = entry.requiredScopes.filter((s, i) => entry.requiredScopes.indexOf(s) !== i);
	if (dups.length > 0) {
		reasons.push({
			code: "ACCEPTED_RECEIPT_REQUIRED_SCOPE_DUPLICATE",
			detail: [...new Set(dups)].sort().join(","),
		});
	}
	const undeclared = entry.requiredScopes.filter((s) => !binding.requiredScopes.includes(s));
	if (undeclared.length > 0) {
		reasons.push({ code: "ACCEPTED_RECEIPT_REQUIRED_SCOPE_NOT_DECLARED", detail: undeclared.join(",") });
	}
	const missing = binding.requiredScopes.filter((s) => !entry.requiredScopes.includes(s));
	if (missing.length > 0) {
		// The exact registration-required scope set is NOT conserved: an entry
		// that narrows the policy can no longer replace the parser's required set.
		reasons.push({
			code: "ACCEPTED_RECEIPT_REQUIRED_SCOPE_SET_NOT_CONSERVED",
			detail: missing.join(","),
		});
	} else if (!sameScopeSet(entry.requiredScopes, binding.requiredScopes)) {
		reasons.push({
			code: "ACCEPTED_RECEIPT_REQUIRED_SCOPE_SET_NOT_CONSERVED",
			detail: `${entry.requiredScopes.join(",")}!=${binding.requiredScopes.join(",")}`,
		});
	}
	const blob = snapshot.read(entry.receiptPath);
	if (blob.objectType !== "blob" || blob.sha256 === null) {
		reasons.push({ code: "ACCEPTED_RECEIPT_MISSING", detail: entry.receiptPath });
	} else if (blob.sha256 !== entry.receiptSha256) {
		reasons.push({ code: "ACCEPTED_RECEIPT_IDENTITY_MISMATCH", detail: entry.receiptPath });
	}
	// W1.3 — established execution-subject provenance through local Git object
	// resolution, not merely nonempty metadata.
	const provenance = snapshot.subjectProvenance
		? snapshot.subjectProvenance(entry.qualifiedSubjectCommit)
		: null;
	if (provenance === null) {
		reasons.push({
			code: "ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE",
			detail: entry.qualifiedSubjectCommit,
		});
	} else {
		if (provenance.resolvedCommit !== entry.qualifiedSubjectCommit) {
			reasons.push({
				code: "ACCEPTED_RECEIPT_SUBJECT_COMMIT_UNRESOLVED",
				detail: entry.qualifiedSubjectCommit,
			});
		}
		if (provenance.resolvedTree === null || provenance.resolvedTree !== entry.qualifiedSubjectTree) {
			reasons.push({
				code: "ACCEPTED_RECEIPT_SUBJECT_TREE_MISMATCH",
				detail: `${entry.qualifiedSubjectTree}!=${String(provenance.resolvedTree)}`,
			});
		}
	}
	if (reasons.length > 0) return refuse(reasons);
	return {
		source: "ACCEPTED_INDEX_ENTRY",
		acceptanceId: entry.acceptanceId,
		receiptPath: entry.receiptPath,
		requiredScopes: binding.requiredScopes,
		qualifiedSubjectCommit: entry.qualifiedSubjectCommit,
		qualifiedSubjectTree: entry.qualifiedSubjectTree,
		inputFingerprint: entry.inputFingerprint,
		reasons: [],
	};
}

/**
 * ACT-CLINEMM-VTK-CQ-05-C5 — resolve the immutable EXECUTION snapshot view for a
 * canonical acceptance's recorded execution provenance. When the evaluated
 * snapshot can resolve that commit through local Git objects, committed-input
 * reads use the execution snapshot; otherwise the evaluated snapshot is used
 * (synthetic fixtures) and the existing strict provenance checks decide.
 */
function canonicalExecutionObservationView(snapshot: Snapshot, selection: ReceiptSelection): ObservationSnapshotView {
	if (selection.source === "ACCEPTED_INDEX_ENTRY" && selection.qualifiedSubjectCommit !== null) {
		const exec = snapshot.subSnapshot ? snapshot.subSnapshot(selection.qualifiedSubjectCommit) : null;
		if (exec !== null) return exec;
	}
	return snapshot;
}

/**
 * ACT-CLINEMM-CQ-06-C3-C2 — SHARED composed evidence view for BOTH known
 * composed families: reads the committed artifact bytes from the
 * PUBLICATION/evaluated snapshot (never the local mutable filesystem).
 */
export function composedEvidenceView(snapshot: Snapshot): {
	readText(relPath: string): string | null;
	sha256(relPath: string): string | null;
} {
	return {
		readText: (relPath: string) => snapshot.readText(relPath),
		sha256: (relPath: string) => {
			const e = snapshot.read(relPath);
			return e.objectType === "blob" ? e.sha256 : null;
		},
	};
}

/**
 * ACT-CLINEMM-CQ-06-C3-C2 — SHARED independent execution-subject provenance for
 * BOTH known composed families, from actual resolved local Git objects. Never
 * falls back to the evaluated HEAD: an unresolvable commit or missing blob
 * yields null so the family's typed parser refuses the receipt.
 */
export function composedProvenance(snapshot: Snapshot): {
	resolveTree(commit: string): string | null;
	readBlobSha256(commit: string, path: string): string | null;
	readBlobText(commit: string, path: string): string | null;
} {
	return {
		resolveTree: (commit: string) => {
			const p = snapshot.subjectProvenance ? snapshot.subjectProvenance(commit) : null;
			if (p === null || p.resolvedCommit !== commit) return null;
			return p.resolvedTree;
		},
		readBlobSha256: (commit: string, path: string) => {
			const p = snapshot.subjectProvenance ? snapshot.subjectProvenance(commit) : null;
			if (p === null || p.resolvedCommit !== commit) return null;
			return p.readBlobSha256(path);
		},
		readBlobText: (commit: string, path: string) => {
			const sub = snapshot.subSnapshot ? snapshot.subSnapshot(commit) : null;
			if (sub === null) return null;
			return sub.readText(path);
		},
	};
}

/**
 * ESPC-02 typed evidence view: the shared composed evidence view (conserved
 * export for the incumbent ESPC callers).
 */
export function espcEvidenceView(snapshot: Snapshot): EspcComposedEvidenceView {
	return composedEvidenceView(snapshot);
}

/**
 * ESPC-02 independent execution-subject provenance: the shared composed
 * provenance (conserved export for the incumbent ESPC callers).
 */
export function espcProvenance(snapshot: Snapshot): EspcComposedProvenance {
	return composedProvenance(snapshot);
}

/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1-C1 — ESPC-02 invocation-root CUSTODY.
 *
 * The typed W2 parser confines the recorded invocation root broadly to a
 * `.factory/evidence` descendant. That is not enough: a receipt committed under
 * ONE ACT-owned evidence root must not be able to bind artifacts published under
 * a DIFFERENT ACT's evidence root (or directly at `.factory/evidence`). This
 * helper derives the ACT-owned evidence root from the committed receipt path
 * (`.factory/evidence/<ACT-ID>`) and requires the recorded invocation root to be
 * strictly INSIDE that same ACT-owned root.
 */
export function espcInvocationRootReason(
	receiptPath: string,
	invocationRoot: string | null,
): TypedReason | null {
	return composedInvocationRootReason("ESPC", receiptPath, invocationRoot);
}

/**
 * ACT-CLINEMM-CQ-06-C3-C2 — SHARED composed invocation-root CUSTODY for BOTH
 * known composed families. The committed receipt's recorded invocation root must
 * be strictly INSIDE the ACT-owned evidence root that owns the receipt path
 * (derived from `.factory/evidence/<ACT-ID>`). The typed reason codes are
 * prefixed with the family's own code prefix so a refusal stays attributable.
 */
export function composedInvocationRootReason(
	prefix: string,
	receiptPath: string,
	invocationRoot: string | null,
): TypedReason | null {
	const parts = receiptPath.split("/");
	if (parts.length < 4 || parts[0] !== ".factory" || parts[1] !== "evidence") {
		return { code: `${prefix}_RECEIPT_NOT_IN_ACT_EVIDENCE_ROOT`, detail: receiptPath };
	}
	const actRoot = `${parts[0]}/${parts[1]}/${parts[2]}`;
	if (invocationRoot === null) return { code: `${prefix}_INVOCATION_ROOT_UNCONFINED` };
	if (invocationRoot === actRoot) {
		return { code: `${prefix}_INVOCATION_ROOT_NOT_UNDER_ACT_ROOT`, detail: invocationRoot };
	}
	if (!invocationRoot.startsWith(`${actRoot}/`) || invocationRoot.split("/").includes("..")) {
		return {
			code: `${prefix}_INVOCATION_ROOT_OUTSIDE_ACT_EVIDENCE_ROOT`,
			detail: `${invocationRoot} !< ${actRoot}`,
		};
	}
	return null;
}

function parseBindingReceipt(
	snapshot: Snapshot,
	reg: Registration,
	selection: ReceiptSelection,
): BindingParseResult {
	const binding = reg.binding;
	if (binding === null || binding.kind === "none") {
		return {
			parsed: emptyBaseline({ code: "NO_FRESHNESS_BINDING" }),
			receiptIdentity: null,
		};
	}
	const selected = selection.source === "ACCEPTED_INDEX_ENTRY" && selection.receiptPath !== null;
	let effective: typeof binding = binding;
	if (selected && binding.kind === "gate-canonical-receipt-json") {
		effective = {
			...binding,
			receiptPath: selection.receiptPath as string,
			requiredScopes: selection.requiredScopes ?? binding.requiredScopes,
		};
	} else if (selected && binding.kind === "canonical-compiled-artifact") {
		effective = { ...binding, receiptPath: selection.receiptPath as string };
	} else if (selected && isComposedProofBindingKind(binding.kind)) {
		effective = { ...binding, receiptPath: selection.receiptPath as string };
	}
	if (effective.kind === "canonical-compiled-artifact") {
		const cEntry = snapshot.read(effective.receiptPath);
		const cReceiptIdentity = cEntry.objectType === "blob" ? cEntry.sha256 : null;
		const cText = snapshot.readText(effective.receiptPath);
		if (cText === null) {
			return {
				parsed: failedBaseline("RECEIPT_MISSING", effective.receiptPath),
				receiptIdentity: cReceiptIdentity,
			};
		}
		// ACT-CLINEMM-VTK-CQ-05-C5 — EXECUTION vs EVALUATED vs PUBLICATION snapshot.
		// The descriptor's immutable EXECUTION provenance (commit/tree, required-input
		// closure, Elm membership, dependency commitment, elm.json) is validated
		// against the EXECUTION snapshot resolved through actual Git objects; the
		// evaluated/publication snapshot supplies the COMMITTED raw evidence bytes.
		// After an evidence-only publication commit the current HEAD need NOT equal
		// the execution commit; required-input drift against the evaluated snapshot
		// is decided separately in evaluateInputs (STALE on known drift, UNKNOWN when
		// the baseline is invalid/unobservable).
		const executionView = canonicalExecutionObservationView(snapshot, selection);
		const observation = buildCanonicalObservation(executionView, {
			selectedIndexEntry: selected
				? {
						qualifiedSubjectCommit: selection.qualifiedSubjectCommit,
						qualifiedSubjectTree: selection.qualifiedSubjectTree,
					}
				: null,
			evidenceSnapshot: snapshot,
		});
		return {
			parsed: parseCanonicalArtifactReceipt(cText, effective, reg.subjectId, observation),
			receiptIdentity: cReceiptIdentity,
		};
	}
	if (isComposedProofBindingKind(effective.kind)) {
		// ACT-CLINEMM-CQ-06-C3-C2 — ONE shared composed dispatch for BOTH known
		// families (ESPC-02 incumbent, SDT-05). Each family's own typed parser
		// stays authoritative; the status authority only dispatches by the
		// registered binding discriminator.
		const family = composedProofFamilyFor(effective.kind);
		if (family === null) {
			return {
				parsed: emptyBaseline({ code: "COMPOSED_BINDING_FAMILY_UNKNOWN", detail: reg.subjectId }),
				receiptIdentity: null,
			};
		}
		const composed = effective as unknown as {
			readonly receiptPath: string;
			readonly executionOwnerAct: string;
			readonly confinedEvidenceRoot?: string;
		};
		const entry = snapshot.read(composed.receiptPath);
		const receiptIdentity = entry.objectType === "blob" ? entry.sha256 : null;
		const text = snapshot.readText(composed.receiptPath);
		if (text === null) {
			return { parsed: failedBaseline("RECEIPT_MISSING", composed.receiptPath), receiptIdentity };
		}
		// ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1 — EXECUTION vs PUBLICATION snapshot.
		// The invocation's recorded execution subject/toolchain/source-input
		// provenance is validated against the actual resolved EXECUTION Git object
		// (subjectProvenance + subSnapshot). The evaluated/publication snapshot
		// supplies ONLY the committed artifact bytes (evidence view) and the
		// freshness/material-drift comparison (evaluateInputs). An accepted index
		// entry additionally binds the exact recorded execution subject.
		const expectedExecutionSubject =
			selected && selection.qualifiedSubjectCommit !== null && selection.qualifiedSubjectTree !== null
				? { commit: selection.qualifiedSubjectCommit, tree: selection.qualifiedSubjectTree }
				: null;
		// ACT-CLINEMM-CQ-06-C3-C2-C1 — HISTORICAL READ context for an accepted
		// baseline. The fresh execution identity is the only context a NEW candidate
		// (and the new accepted receipt) may be recorded under; an incumbent
		// accepted baseline is read under its EXACT previously authorized
		// (owner, root) tuple selected from the trusted committed selection and the
		// family's own metadata — never from the receipt's asserted owner/root.
		let readContext: {
			executionOwnerAct: string;
			confinedEvidenceRoot: string;
			historicalRequiredInputPaths?: readonly string[];
		} = {
			executionOwnerAct: composed.executionOwnerAct,
			confinedEvidenceRoot: composed.confinedEvidenceRoot ?? ".factory/evidence",
		};
		if (selected && family.resolveAcceptedReadContext !== undefined) {
			const resolvedContext = family.resolveAcceptedReadContext({
				acceptanceId: selection.acceptanceId,
				receiptPath: selection.receiptPath,
				qualifiedSubjectCommit: selection.qualifiedSubjectCommit,
				qualifiedSubjectTree: selection.qualifiedSubjectTree,
			});
			if (!resolvedContext.ok) {
				return {
					parsed: failedBaseline(resolvedContext.reason.code, resolvedContext.reason.detail),
					receiptIdentity,
				};
			}
			readContext = resolvedContext.context;
		}
		const parsed = family.parseReceipt(text, {
			evidence: composedEvidenceView(snapshot),
			provenance: composedProvenance(snapshot),
			expectedExecutionOwnerAct: readContext.executionOwnerAct,
			expectedExecutionSubject,
			confinedEvidenceRoot: readContext.confinedEvidenceRoot,
			historicalRequiredInputPaths: readContext.historicalRequiredInputPaths,
		});
		return {
			parsed,
			receiptIdentity,
			trustedHistoricalRequiredInputPaths: readContext.historicalRequiredInputPaths,
		};
	}
	if (effective.kind === "gate-canonical-receipt-json" || effective.kind === "gate-target-receipt-text") {
		const entry = snapshot.read(effective.receiptPath);
		const receiptIdentity = entry.objectType === "blob" ? entry.sha256 : null;
		const text = snapshot.readText(effective.receiptPath);
		if (text === null) {
			return { parsed: failedBaseline("RECEIPT_MISSING", effective.receiptPath), receiptIdentity };
		}
		const parsed =
			effective.kind === "gate-canonical-receipt-json"
				? parseGateKernelReceipt(text, effective)
				: parseGateTargetReceipt(text, effective);
		return { parsed, receiptIdentity };
	}
	// sha256-manifest
	const mEntry = snapshot.read(effective.receiptPath);
	const receiptIdentity = mEntry.objectType === "blob" ? mEntry.sha256 : null;
	const manifestText = snapshot.readText(effective.receiptPath);
	if (manifestText === null) {
		return { parsed: failedBaseline("RECEIPT_MISSING", effective.receiptPath), receiptIdentity };
	}
	const reportText = snapshot.readText(effective.acceptance.reportPath);
	const verificationText = snapshot.readText(effective.acceptance.verificationLogPath);
	const reportEntry = snapshot.read(effective.acceptance.reportPath);
	const verificationEntry = snapshot.read(effective.acceptance.verificationLogPath);
	return {
		parsed: parseManifestReceipt(manifestText, reportText, verificationText, effective, {
			reportSha256: reportEntry.objectType === "blob" ? reportEntry.sha256 : null,
			verificationLogSha256: verificationEntry.objectType === "blob" ? verificationEntry.sha256 : null,
		}),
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
	if (reg.binding?.kind === "canonical-compiled-artifact") {
		// A canonical compiled artifact is a deterministic DERIVATION from the
		// committed closure — it is NOT a committed input and NOT a local/installed/
		// executing artifact. It is reported as a scoped observation only; the
		// canonical claim never asserts a local or installed artifact identity.
		const recordedSha = parsed.recordedPinnedEnv.artifact_sha256 ?? null;
		let canonicalWt: ArtifactObservation["workingTreeObservation"] = "not-observed";
		if (options.observeUncommittedArtifact !== undefined) {
			const observed = options.observeUncommittedArtifact(reg.binding.artifactPath);
			if (observed !== null) {
				canonicalWt = observed === recordedSha ? "matches-recorded" : "differs-from-recorded";
			}
		}
		artifacts.push({
			path: reg.binding.artifactPath,
			recordedSha256: recordedSha,
			commitBound: false,
			workingTreeObservation: canonicalWt,
			scope: "CANONICAL_COMPILED_ARTIFACT_DERIVATION",
			note: "canonical compiled artifact is bound as a committed DERIVATION (descriptor + reproducible build); it does NOT claim a local, installed or executing artifact identity (NOT_OBSERVED unless separately observed)",
		});
	}
	let requiredPaths: string[];
	if (reg.binding?.kind === "canonical-compiled-artifact") {
		// ACT-CLINEMM-VTK-CQ-05-C5 — dynamic Elm source membership must be compared
		// on the EVALUATED snapshot as well as on the recorded closure: an ADDED
		// `.elm` source member is not in recordedPaths, so it would otherwise be
		// invisible and reuse could wrongly stay CURRENT. Derive the evaluated
		// membership from the evaluated elm.json + tree; an added member is known
		// relevant drift (CHANGED → STALE), an unobservable membership degrades.
		const elmJsonText = snapshot.readText(`${VTK10_ELM_PROJECT_ROOT}/elm.json`);
		const listBlobs = typeof snapshot.listBlobPaths === "function" ? (p: string) => snapshot.listBlobPaths?.(p) ?? null : null;
		const evaluatedMembership = deriveElmSourceMembership({ elmJsonText, listBlobPaths: listBlobs });
		if (evaluatedMembership === null || evaluatedMembership.length === 0) {
			unobservable.push("elm-source-membership");
		} else {
			const recordedMembership = new Set(
				recordedPaths.filter((p) => p.startsWith(`${VTK10_ELM_PROJECT_ROOT}/`) && p.endsWith(".elm")),
			);
			for (const member of evaluatedMembership) {
				if (!recordedMembership.has(member)) changed.push(member);
			}
		}
	}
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
	// F1: an unestablished required identity is INCOMPLETE, never NOT_APPLICABLE
	// and never MATCHED. The DECLARED PIN and the OBSERVED IDENTITY stay distinct.
	{
		const required = establishedToolValue(reg.requiredDafnyVersion);
		const recorded = establishedToolValue(parsed.recordedTools.dafny);
		let status: ToolchainComponent["status"];
		let note: string | undefined;
		if (required === null && recorded === null) status = "NOT_APPLICABLE";
		else if (required === null) {
			status = "INCOMPLETE";
			note = "no declared Dafny pin established; an observed version alone cannot establish completeness";
		} else if (recorded === null) {
			status = "INCOMPLETE";
			note = "required Dafny version not observed in the acceptance receipt (missing/unavailable value does not establish completeness)";
		} else status = recorded === required ? "MATCHED" : "CHANGED";
		components.push({ name: "dafny", recorded, required, observed: observer.dafny, status, note });
	}

	// 2. Effective SMT solver identity (version, not path) vs the declared pin.
	// F1: `requireSolverIdentity` is the independent exclusion declaration; when
	// it is set the observed solver version must be established AND equal the
	// repository-pinned solver identity. A path is never an identity.
	{
		const recorded = normalizeSolverVersion(
			parsed.recordedTools.solver_version ?? parsed.recordedTools.z3_version ?? null,
		);
		const required = reg.requireSolverIdentity ? GATE_PINNED_SOLVER_VERSION : null;
		let status: ToolchainComponent["status"];
		let note: string | undefined;
		if (!reg.requireSolverIdentity) {
			status = "NOT_APPLICABLE";
			note = "solver identity explicitly excluded by the registration (requireSolverIdentity=false)";
		} else if (recorded === null) {
			status = "INCOMPLETE";
			note = "effective solver version not observed (legacy receipt records only a path); path relocation/absence is NOT a semantic change";
		} else if (required === null) {
			status = "INCOMPLETE";
			note = "no declared solver pin established";
		} else status = recorded === required ? "MATCHED" : "CHANGED";
		const recordedKind = establishedToolValue(parsed.recordedTools.solver_kind);
		if (recordedKind !== null && recordedKind !== GATE_PINNED_SOLVER_KIND) {
			status = "CHANGED";
			note = `observed solver kind '${recordedKind}' differs from declared '${GATE_PINNED_SOLVER_KIND}'`;
		}
		const pathObs = observer.recordedToolPath;
		components.push({
			name: "solver",
			recorded,
			required,
			observed: pathObs !== null ? `${pathObs.path}:${pathObs.observed}` : null,
			status,
			note,
		});
	}

	// 3. Pinned qualification environment (nixpkgs rev) — selected env only.
	// F1: a missing committed pin is INCOMPLETE, NOT NOT_APPLICABLE.
	{
		const committedRev = readFlakeNixpkgsRev(snapshot);
		const recordedRev = establishedToolValue(parsed.recordedPinnedEnv.nixpkgs_rev);
		let status: ToolchainComponent["status"];
		let note: string | undefined;
		if (reg.selectedEnvironment === null) {
			status = "NOT_APPLICABLE";
			note = "no selected qualification environment registered for this subject";
		} else if (committedRev === null) {
			status = "INCOMPLETE";
			note = "required pinned-environment identity (flake.lock nixpkgs rev) not established in the evaluated snapshot";
		} else if (recordedRev === null) {
			status = "INCOMPLETE";
			note = "pinned environment identity not observed in the acceptance receipt";
		} else status = recordedRev === committedRev ? "MATCHED" : "CHANGED";
		components.push({
			name: "pinned_environment",
			recorded: recordedRev,
			required: committedRev,
			observed: null,
			status,
			note,
		});
	}

	// 3b. Exact environment lock identity (flake.lock whole-file digest).
	{
		const committedLockSha = snapshot.read(GATE_FLAKE_LOCK_PATH).sha256;
		const recordedLockSha = establishedToolValue(parsed.recordedPinnedEnv.flake_lock_sha256);
		let status: ToolchainComponent["status"];
		let note: string | undefined;
		if (reg.selectedEnvironment === null) {
			status = "NOT_APPLICABLE";
		} else if (committedLockSha === null || !isWholeFileSha256(committedLockSha)) {
			status = "INCOMPLETE";
			note = "evaluated snapshot flake.lock identity not established";
		} else if (recordedLockSha === null) {
			status = "INCOMPLETE";
			note = "environment lock identity not observed in the acceptance receipt";
		} else status = recordedLockSha === committedLockSha ? "MATCHED" : "CHANGED";
		components.push({
			name: "pinned_environment_lock",
			recorded: recordedLockSha,
			required: committedLockSha,
			observed: null,
			status,
			note,
		});
	}

	// 3c. Node major version (pinned devShell package nodejs_22) — selected env only.
	{
		const required = reg.selectedEnvironment === null ? null : GATE_PINNED_NODE_MAJOR;
		const recorded = versionMajor(parsed.recordedTools.node);
		let status: ToolchainComponent["status"];
		let note: string | undefined;
		if (required === null && recorded === null) status = "NOT_APPLICABLE";
		else if (required === null) {
			status = "INCOMPLETE";
			note = "no declared node requirement established";
		} else if (recorded === null) {
			status = "INCOMPLETE";
			note = "node version not observed in the acceptance receipt";
		} else status = recorded === required ? "MATCHED" : "CHANGED";
		components.push({
			name: "node",
			recorded: parsed.recordedTools.node ?? null,
			required: required === null ? null : `major ${required}`,
			observed: observer.node,
			status,
			note,
		});
	}

	// 4. Lemmascript pin — gate toolchain only.
	// F1: a missing committed pin is INCOMPLETE, NOT MATCHED.
	{
		const committedPin = isGate ? establishedToolValue(readPackageLemmascriptPin(snapshot)) : null;
		const recorded = establishedToolValue(parsed.recordedTools.lemmascript);
		let status: ToolchainComponent["status"];
		let note: string | undefined;
		if (committedPin === null && recorded === null) status = "NOT_APPLICABLE";
		else if (committedPin === null) {
			status = "INCOMPLETE";
			note = "declared lemmascript pin not established in the evaluated snapshot";
		} else if (recorded === null) {
			status = "INCOMPLETE";
			note = "pinned lemmascript version not observed in the acceptance receipt";
		} else status = recorded === committedPin ? "MATCHED" : "CHANGED";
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

/**
 * F4 — readiness semantics. A READ-ONLY observation over the evaluated snapshot
 * can establish REGISTRATION readiness (the registered requalification entry
 * exists and its committed prerequisite files are present). It can NEVER
 * establish that the selected qualification environment resolves or executes:
 * that requires materializing the pinned toolchain in the authorized execution
 * path. `executionReadiness` is therefore always NOT_ESTABLISHED here, and the
 * reason is recorded explicitly instead of being hidden behind READY.
 */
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
			status = "REGISTERED";
			reasons.push({
				code: "READINESS_REGISTRATION_PREREQUISITES_PRESENT",
				detail: reg.selectedEnvironment ?? "environment-unregistered",
			});
		}
	}
	reasons.push({ code: "SELECTED_ENVIRONMENT_EXECUTION_NOT_ESTABLISHED" });
	return {
		status,
		executionReadiness: "NOT_ESTABLISHED",
		basis: "COMMITTED_REGISTRATION_PREREQUISITES",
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
	readonly selection: ReceiptSelection;
}

function evaluateOwn(
	snapshot: Snapshot,
	reg: Registration,
	observer: HostToolObservation,
	options: EvaluateOptions,
	index: AcceptedReceiptIndex,
): OwnResult {
	const initialSelection = selectAcceptedReceipt(snapshot, reg, index);
	const { parsed, receiptIdentity, trustedHistoricalRequiredInputPaths } = parseBindingReceipt(
		snapshot,
		reg,
		initialSelection,
	);
	// F5: the selected acceptance must bind the EXACT input closure it qualified.
	let selection = initialSelection;
	const isCanonicalBinding = reg.binding?.kind === "canonical-compiled-artifact";
	const isComposedBinding = isComposedProofBindingKind(reg.binding?.kind);
	if (
		selection.source === "ACCEPTED_INDEX_ENTRY" &&
		(reg.binding?.kind === "gate-canonical-receipt-json" || isCanonicalBinding || isComposedBinding)
	) {
		// ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — for an authorized historical committed
		// READ of an already-accepted baseline, F5 evaluates the ORIGINAL index
		// fingerprint and the recorded-blob subject binding over EXACTLY the
		// trusted historical path set the family's parser resolved (never the
		// grown current roster, never a receipt-supplied list). Current
		// applicability still compares the registration's FULL required inputs —
		// a newly required path the old receipt never recorded keeps the result
		// STALE, never CURRENT.
		const requiredPaths =
			trustedHistoricalRequiredInputPaths ?? reg.binding.requiredInputs.map((r) => r.path);
		const fingerprint = inputClosureFingerprint(parsed.recordedInputs, requiredPaths);
		const refuseSelection = (reason: TypedReason): void => {
			selection = {
				source: "REFUSED",
				acceptanceId: selection.acceptanceId,
				receiptPath: selection.receiptPath,
				requiredScopes: selection.requiredScopes,
				qualifiedSubjectCommit: selection.qualifiedSubjectCommit,
				qualifiedSubjectTree: selection.qualifiedSubjectTree,
				inputFingerprint: selection.inputFingerprint,
				reasons: [reason],
			};
		};
		if (fingerprint === null || fingerprint !== selection.inputFingerprint) {
			refuseSelection({
				code:
					fingerprint === null
						? "ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE"
						: "ACCEPTED_RECEIPT_INPUT_FINGERPRINT_MISMATCH",
				detail: selection.acceptanceId ?? "unknown",
			});
		}
		// W1.3 — bind the receipt's recorded required-input hashes to the IMMUTABLE
		// execution subject resolved through local Git objects. A receipt recording
		// inputs that differ from the resolved subject is refused (no false CURRENT).
		if (selection.source === "ACCEPTED_INDEX_ENTRY") {
			const provenance =
				selection.qualifiedSubjectCommit !== null && snapshot.subjectProvenance
					? snapshot.subjectProvenance(selection.qualifiedSubjectCommit)
					: null;
			if (provenance === null) {
				refuseSelection({
					code: "ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE",
					detail: selection.qualifiedSubjectCommit ?? "unknown",
				});
			} else {
				const mismatched: string[] = [];
				for (const p of requiredPaths) {
					const recorded = parsed.recordedInputs[p];
					if (recorded === undefined) continue;
					const atSubject = provenance.readBlobSha256(p);
					if (atSubject === null || atSubject !== recorded) mismatched.push(p);
				}
				if (mismatched.length > 0) {
					refuseSelection({
						code: "ACCEPTED_RECEIPT_INPUT_NOT_BOUND_TO_SUBJECT",
						detail: mismatched.sort().join(","),
					});
				}
			}
		}
	}
	// ACT-CLINEMM-VTK-CQ-05-C1 — a canonical compiled artifact CURRENT requires the
	// ACCEPTED INDEX entry, not merely a present descriptor: the acceptance must
	// correspond for the exact canonical scope. A descriptor alone is never proof.
	//
	// ACT-CLINEMM-CQ-06-C4-C3 — the not-indexed refusal is APPENDED, never
	// SUBSTITUTED, exactly as the composed-proof guard below already does. An
	// ACCEPTED index entry that was REFUSED (unavailable qualified-subject
	// provenance, scope/identity mismatch, missing receipt, ambiguity, custody)
	// keeps its ORIGINAL typed reasons so a first-candidate admission can tell a
	// genuinely ABSENT baseline apart from a REJECTED acceptance. Substituting
	// the generic not-indexed reason here discarded the real
	// ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE refusal and made an
	// existing refused acceptance indistinguishable from a missing row.
	if (isCanonicalBinding && selection.source !== "ACCEPTED_INDEX_ENTRY") {
		const priorReasons = selection.source === "REFUSED" ? selection.reasons : [];
		selection = {
			source: "REFUSED",
			acceptanceId: selection.acceptanceId,
			receiptPath: selection.receiptPath,
			requiredScopes: selection.requiredScopes,
			qualifiedSubjectCommit: selection.qualifiedSubjectCommit,
			qualifiedSubjectTree: selection.qualifiedSubjectTree,
			inputFingerprint: selection.inputFingerprint,
			reasons: [
				...priorReasons,
				{ code: "CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED", detail: reg.subjectId },
			],
		};
	}
	// ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1 — a genuinely executed composed receipt
	// becomes CURRENT ONLY through the incumbent ACCEPTED INDEX entry. Bootstrap
	// (no accepted entry) is exactly unqualified/UNKNOWN; a present or historical
	// receipt can never by itself establish CURRENT.
	// ACT-CLINEMM-CQ-06-C3-C2 — the same guard now applies identically to BOTH
	// known composed families, dispatched by the registered binding discriminator.
	const composedFamily = composedProofFamilyFor(reg.binding?.kind ?? "");
	if (composedFamily !== null && selection.source !== "ACCEPTED_INDEX_ENTRY") {
		// The not-indexed refusal is APPENDED, never substituted: an ACCEPTED
		// index entry that was refused (conflict / scope / ambiguity / custody)
		// keeps its typed reasons so the first-candidate admission can tell a
		// genuinely absent baseline apart from a rejected acceptance.
		const priorReasons = selection.source === "REFUSED" ? selection.reasons : [];
		selection = {
			source: "REFUSED",
			acceptanceId: selection.acceptanceId,
			receiptPath: selection.receiptPath,
			requiredScopes: selection.requiredScopes,
			qualifiedSubjectCommit: selection.qualifiedSubjectCommit,
			qualifiedSubjectTree: selection.qualifiedSubjectTree,
			inputFingerprint: selection.inputFingerprint,
			reasons: [
				...priorReasons,
				{ code: composedFamily.notIndexedReasonCode, detail: reg.subjectId },
			],
		};
	}
	const inputs = evaluateInputs(snapshot, reg, parsed, options);
	const toolchain = evaluateToolchain(snapshot, reg, parsed, observer);
	const bindingPresent = hasBinding(reg);
	const baselineValid = bindingPresent && parsed.acceptanceValid && selection.source !== "REFUSED";
	const completeness = deriveCompleteness(reg, inputs, toolchain);
	const { status: sourceStatus, reasons: sourceReasons } = deriveSourceFreshness(
		reg,
		inputs,
		toolchain,
		completeness,
	);
	const readiness = deriveReadiness(snapshot, reg);
	const selectionReasons = selection.source === "REFUSED" ? [...selection.reasons] : [];
	const baseline: BaselineObservation = {
		valid: baselineValid,
		receiptPath: bindingPresent && reg.binding !== null && reg.binding.kind !== "none" ? reg.binding.receiptPath : null,
		selectedReceiptPath: selection.source === "ACCEPTED_INDEX_ENTRY" ? selection.receiptPath : null,
		receiptIdentity,
		recordedSchemaVersion: parsed.recordedSchemaVersion,
		selection,
		reasons: bindingPresent
			? [...selectionReasons, ...parsed.acceptanceReasons]
			: [{ code: "NO_FRESHNESS_BINDING" }],
		scopeExclusions: parsed.scopeExclusions,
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
			["REGISTERED", "BLOCKED", "UNKNOWN"],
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

/**
 * F3 — immutable registration/subject correspondence.
 *
 * The roster and registration policy are CODE (the modules that enumerated the
 * subjects). When the evaluated snapshot is a historical `--ref`, today's roster
 * may differ from that tree. The correspondence check compares the evaluated
 * snapshot's policy-source digests against the LIVE policy sources the running
 * checker was loaded from. If they differ (or cannot be established), the
 * authority DECLINES to make any applicability claim about that tree rather
 * than silently mixing rosters. No historical registration code is interpreted
 * or executed: the check is a read-only digest comparison.
 */
export interface PolicySourceIdentity {
	readonly path: string;
	readonly liveSha256: string | null;
	readonly snapshotSha256: string | null;
	readonly match: boolean;
}

export interface RegistrationPolicyCorrespondence {
	readonly established: boolean;
	readonly source: "LIVE_ROSTER" | "CALLER_SUPPLIED";
	readonly sources: readonly PolicySourceIdentity[];
	readonly reasons: readonly TypedReason[];
}

const LIVE_REPO_ROOT = resolve(import.meta.dir, "../../..");

export function readLivePolicySourceSha256(path: string, repoRoot: string = LIVE_REPO_ROOT): string | null {
	try {
		return sha256Hex(readFileSync(resolve(repoRoot, path)));
	} catch {
		return null;
	}
}

export function evaluatePolicyCorrespondence(
	snapshot: Snapshot,
	source: RegistrationPolicyCorrespondence["source"],
): RegistrationPolicyCorrespondence {
	if (source === "CALLER_SUPPLIED") {
		return { established: true, source, sources: [], reasons: [] };
	}
	const sources: PolicySourceIdentity[] = [];
	const reasons: TypedReason[] = [];
	for (const path of STATUS_POLICY_SOURCE_PATHS) {
		const liveSha256 = readLivePolicySourceSha256(path);
		const snapshotSha256 = snapshot.read(path).sha256;
		const match = liveSha256 !== null && snapshotSha256 !== null && liveSha256 === snapshotSha256;
		sources.push({ path, liveSha256, snapshotSha256, match });
		if (!match) {
			reasons.push({
				code: "REGISTRATION_POLICY_SNAPSHOT_MISMATCH",
				detail: `${path}:live=${liveSha256 ?? "absent"}:snapshot=${snapshotSha256 ?? "absent"}`,
			});
		}
	}
	return { established: reasons.length === 0, source, sources, reasons };
}

export function evaluateStatus(snapshot: Snapshot, options: EvaluateOptions = {}): StatusReport {
	const startedAt = Date.now();
	const regs = options.registrations ?? buildRegistrations();
	const observer = options.observer ?? SUPPRESSED_OBSERVER;
	const acceptedIndex = loadAcceptedReceiptIndex(snapshot);
	const policyCorrespondence = evaluatePolicyCorrespondence(
		snapshot,
		options.registrations === undefined ? "LIVE_ROSTER" : "CALLER_SUPPLIED",
	);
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
		own.set(
			id,
			evaluateOwn(snapshot, byId.get(id) as Registration, observer, options, acceptedIndex),
		);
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
		// F3: when the registration/roster policy does not correspond to the
		// evaluated snapshot, DECLINE any applicability claim about that tree.
		if (!policyCorrespondence.established && status !== "NOT_QUALIFIED") {
			status = "UNKNOWN";
			reasons.push(...policyCorrespondence.reasons);
		}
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
		registrationPolicy: policyCorrespondence,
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
			["REGISTERED", "BLOCKED", "UNKNOWN"],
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
	lines.push(`readiness REG/BLK/UNK=${sum.readiness.REGISTERED}/${sum.readiness.BLOCKED}/${sum.readiness.UNKNOWN}`);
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

