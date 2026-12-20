/**
 * ACT-CLINEMM-VTK-CQ-06 — Unattended Continuous Qualification Activation.
 *
 * DEVELOPMENT-ONLY extension of the CQ-04 CI decision entrypoint. It introduces
 * NO second freshness authority and NO second execution route:
 *
 *   - `freshness-status.ts` remains the SOLE freshness / acceptance authority;
 *   - `selective-requalify.ts` remains the SOLE bounded selective route;
 *   - `canonical-artifact-binding.ts` remains the SOLE independent canonical
 *     observation builder.
 *
 * This module only adds:
 *
 *   1. the FROZEN enrolled unattended automation scope roster (initial scope:
 *      vtk10.elm-obligation-eligibility / VTK10_CANONICAL_COMPILED_ARTIFACT_QUALIFICATION).
 *      It never auto-enrols gate targets or other subjects, and the incumbent
 *      CQ-04 mandatory scope + report-only roster stay untouched;
 *   2. the deterministic action table mapping an observed status to exactly one
 *      action (REUSE_CURRENT / RUN_SELECTIVE_CANDIDATE / PUBLICATION_FOLLOWS /
 *      TYPED_NON_SUCCESS) — never a silent green;
 *   3. the invocation-owned CI evidence root derived from the trusted run
 *      identity + exact subject (replaces the historical ACT-specific CI
 *      destination assumption). Directories are confined, distinct per attempt,
 *      no-clobber and immutable once published;
 *   4. the evidence-only change classifier that prevents a receipt-only
 *      publication commit from generating endless new qualification runs;
 *   5. the CANDIDATE MANIFEST (written by the trusted candidate job, uploaded
 *      as an artifact) and its strict parser;
 *   6. independent publication validation (incumbent authority re-evaluation of
 *      the coherent candidate pair at the CURRENT destination subject, allowed
 *      change set = new run-owned evidence + the exact selected index successor
 *      only, other index entries and historical receipts conserved) and the
 *      transactional compare-and-update publication over an injectable git port;
 *   7. explicit post-publication verification: resolve the ACTUAL resulting
 *      remote commit/tree and re-observe committed CURRENT from that revision
 *      through the incumbent authority. Preparation success or exit 0 is NEVER
 *      acceptance; only a re-observed committed CURRENT is.
 *
 * It never executes a generic command, never retries, never force-pushes, never
 * bypasses branch protection, never edits source/policy/workflow/runtime, and
 * never treats a PR artifact as an authoritative receipt.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	FixtureSnapshot,
	SUPPRESSED_OBSERVER,
	evaluateStatus,
	inputClosureFingerprint,
	parseCanonicalArtifactReceipt,
	sha256Hex,
	type Snapshot,
	type SnapshotOverride,
	type StatusReport,
	type TypedReason,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ACCEPTED_RECEIPT_INDEX_SCHEMA,
	VTK10_CANONICAL_REQUIRED_SCOPES,
	buildRegistrations,
	type CanonicalCompiledArtifactBinding,
	type Registration,
} from "./registrations.ts";
import { buildCanonicalObservation } from "./canonical-artifact-binding.ts";
import {
	SELECTIVE_EXIT_BLOCKED,
	SELECTIVE_EXIT_INVALID_ARGUMENTS,
	SELECTIVE_EXIT_OK,
	SELECTIVE_EXIT_QUALIFICATION_FAILURE,
	type PlanEntry,
} from "./selective-requalify.ts";

export const CI_UNATTENDED_POLICY_VERSION = "cq06-unattended-policy-v1";
export const CI_CANDIDATE_MANIFEST_SCHEMA = "cq06-ci-candidate-manifest-v1";
export const CI_PUBLICATION_OUTCOME_SCHEMA = "cq06-ci-publication-v1";

/** Trusted publication destination branch (frozen; never a PR ref). */
export const CI_PUBLICATION_BRANCH = "main";
/** Trusted publication events: only a trusted main push / authorized dispatch. */
export const CI_TRUSTED_PUBLICATION_EVENTS = ["push", "workflow_dispatch"] as const;

/**
 * FROZEN enrolled unattended automation scope roster (CQ-06).
 *
 * Only the demonstrated supported subject is enrolled. Every other gate kernel,
 * gate target or roster subject remains report-only: `resolveEnrolledScope`
 * refuses an unenrolled subject and nothing is auto-enrolled.
 */
export interface EnrolledScope {
	readonly subjectId: string;
	readonly qualificationScope: string;
}

export const CI_ENROLLED_SCOPES: readonly EnrolledScope[] = [
	{
		subjectId: "vtk10.elm-obligation-eligibility",
		qualificationScope: "VTK10_CANONICAL_COMPILED_ARTIFACT_QUALIFICATION",
	},
];

export function enrolledScopeFor(subjectId: string): EnrolledScope | null {
	return CI_ENROLLED_SCOPES.find((s) => s.subjectId === subjectId) ?? null;
}

export interface EnrolledScopeResolution {
	readonly ok: boolean;
	readonly subjectId: string;
	readonly scope: string;
	readonly registration: Registration | null;
	readonly reasons: readonly TypedReason[];
}

/**
 * Resolve ONE enrolled scope against the LIVE registrations. Fail-closed: a
 * missing / ambiguous registration, a changed declared scope or an unsupported
 * route all refuse — a registration change can never silently widen the
 * enrolled automation surface.
 */
export function resolveEnrolledScope(
	subjectId: string,
	registrations: readonly Registration[] = buildRegistrations(),
	roster?: readonly { readonly subjectId: string }[],
): EnrolledScopeResolution {
	const enrolled = enrolledScopeFor(subjectId);
	if (enrolled === null) {
		return {
			ok: false,
			subjectId,
			scope: "",
			registration: null,
			reasons: [{ code: "CI_ENROLLED_SCOPE_NOT_ENROLLED", detail: subjectId }],
		};
	}
	const matches = registrations.filter((r) => r.subjectId === subjectId);
	if (matches.length !== 1) {
		return {
			ok: false,
			subjectId,
			scope: enrolled.qualificationScope,
			registration: null,
			reasons: [
				{
					code:
						matches.length === 0
							? "CI_ENROLLED_REGISTRATION_MISSING"
							: "CI_ENROLLED_REGISTRATION_AMBIGUOUS",
					detail: `${subjectId}:${matches.length}`,
				},
			],
		};
	}
	const reg = matches[0] as Registration;
	const reasons: TypedReason[] = [];
	if (reg.declaredScope !== enrolled.qualificationScope) {
		reasons.push({
			code: "CI_ENROLLED_SCOPE_CHANGED",
			detail: `${String(reg.declaredScope)}!=${enrolled.qualificationScope}`,
		});
	}
	const effectiveRoster =
		roster ?? registrations.filter((r) => r.binding !== null && r.binding.kind === "canonical-compiled-artifact");
	if (!effectiveRoster.some((r) => r.subjectId === subjectId)) {
		reasons.push({ code: "CI_ENROLLED_ROUTE_UNSUPPORTED", detail: subjectId });
	}
	if (reasons.length > 0) {
		return {
			ok: false,
			subjectId,
			scope: enrolled.qualificationScope,
			registration: null,
			reasons,
		};
	}
	return {
		ok: true,
		subjectId,
		scope: enrolled.qualificationScope,
		registration: reg,
		reasons: [],
	};
}

export interface CiRunIdentityLike {
	readonly source: "github-actions" | "local";
	readonly runId: string | null;
	readonly runAttempt: string | null;
	readonly token: string;
	readonly acceptedByAct: string;
}

/**
 * INVOCATION-OWNED CI evidence root. It is derived from the TRUSTED run identity
 * (the GitHub run id + attempt) and never from a historical ACT-specific path.
 * The `.factory/evidence/ACT-` prefix keeps the incumbent canonical campaign's
 * ACT-owned raw-evidence confinement satisfied without editing the campaign (the
 * campaign is part of the frozen qualified input closure and must not change).
 * Distinct attempts get distinct directories; a downstream publication commits
 * the bytes unchanged (immutable published evidence, no clobber).
 */
export const CI_RUN_EVIDENCE_ROOT_PREFIX = ".factory/evidence/ACT-CLINEMM-CI-QUALIFICATION-RUNS";
const CI_RUN_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function ciRunEvidenceRoot(identity: CiRunIdentityLike): string | null {
	if (identity.source === "github-actions") {
		if (identity.runId === null || !CI_RUN_SEGMENT.test(identity.runId)) return null;
		const attempt = identity.runAttempt ?? "1";
		if (!CI_RUN_SEGMENT.test(attempt)) return null;
		return `${CI_RUN_EVIDENCE_ROOT_PREFIX}/run-${identity.runId}-attempt-${attempt}`;
	}
	if (!CI_RUN_SEGMENT.test(identity.token)) return null;
	return `${CI_RUN_EVIDENCE_ROOT_PREFIX}/local-${identity.token}`;
}

/** Normalized repo-relative path or null (absolute / escaping / empty refused). */
export function normalizeRepoRelative(path: string): string | null {
	if (path.length === 0) return null;
	if (path.startsWith("/") || /^[A-Za-z]:[\\/]/.test(path)) return null;
	const parts: string[] = [];
	for (const seg of path.split("/")) {
		if (seg === "" || seg === ".") continue;
		if (seg === "..") return null;
		parts.push(seg);
	}
	return parts.length === 0 ? null : parts.join("/");
}

/** True when `path` is a normalized path strictly inside `root`. */
export function isConfinedPath(path: string, root: string): boolean {
	const p = normalizeRepoRelative(path);
	const r = normalizeRepoRelative(root);
	if (p === null || r === null) return false;
	if (p === r) return false;
	return p.startsWith(`${r}/`);
}

/**
 * Evidence-only change classification (loop prevention).
 *
 * A publication commit adds ONLY invocation-owned evidence bytes and the exact
 * accepted-index successor. Such a commit is NOT a source change: the freshness
 * check still runs (and reuses CURRENT with zero invocations), while the
 * candidate and publication jobs must skip so a receipt-only commit cannot
 * generate endless new qualification runs.
 */
export function classifyChangedPaths(paths: readonly string[]): {
	readonly evidenceOnly: boolean;
	readonly outside: readonly string[];
} {
	const outside = paths.filter((p) => {
		if (p === ACCEPTED_RECEIPT_INDEX_PATH) return false;
		return !p.startsWith(`${CI_RUN_EVIDENCE_ROOT_PREFIX}/`);
	});
	return { evidenceOnly: paths.length > 0 && outside.length === 0, outside };
}

export interface EvidenceOnlyCommitObservation {
	readonly evidenceOnly: boolean;
	readonly paths: readonly string[];
	readonly reasons: readonly TypedReason[];
}

/** Classify the ACTUAL changed paths of a single evaluated commit. */
export function detectEvidenceOnlyCommit(repoRoot: string, commit: string): EvidenceOnlyCommitObservation {
	const parents = spawnSync("git", ["rev-list", "--parents", "-n", "1", commit], {
		cwd: repoRoot,
		encoding: "utf8",
		timeout: 15_000,
	});
	if (parents.status !== 0) {
		return {
			evidenceOnly: false,
			paths: [],
			reasons: [{ code: "CI_COMMIT_UNRESOLVED", detail: commit }],
		};
	}
	const ids = (parents.stdout ?? "").trim().split(/\s+/).filter((s) => s.length > 0);
	if (ids.length !== 2) {
		// root commit (no parent) or merge commit: not classifiable as evidence-only
		return {
			evidenceOnly: false,
			paths: [],
			reasons: [{ code: "CI_CHANGE_CLASSIFICATION_UNAVAILABLE", detail: `${commit}:parents=${ids.length - 1}` }],
		};
	}
	const diff = spawnSync("git", ["diff-tree", "--no-commit-id", "--name-only", "-r", commit], {
		cwd: repoRoot,
		encoding: "utf8",
		timeout: 30_000,
	});
	if (diff.status !== 0) {
		return {
			evidenceOnly: false,
			paths: [],
			reasons: [{ code: "CI_CHANGE_CLASSIFICATION_UNAVAILABLE", detail: commit }],
		};
	}
	const paths = (diff.stdout ?? "")
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
	const classified = classifyChangedPaths(paths);
	return { evidenceOnly: classified.evidenceOnly, paths, reasons: [] };
}

/**
 * Deterministic CQ-06 action table over the incumbent selection plan entry.
 * ONE observation maps to exactly ONE action; unsupported / failed /
 * unavailable / not-understood work is a typed non-success, never a success.
 */
export type UnattendedAction =
	| "REUSE_CURRENT"
	| "RUN_SELECTIVE_CANDIDATE"
	| "TYPED_NON_SUCCESS"
	| "PUBLICATION_FOLLOWS";

export interface UnattendedActionDecision {
	readonly action: UnattendedAction;
	readonly applicability: string;
	readonly reasons: readonly TypedReason[];
}

export function decideUnattendedAction(entry: PlanEntry | null): UnattendedActionDecision {
	if (entry === null) {
		return {
			action: "TYPED_NON_SUCCESS",
			applicability: "UNOBSERVED",
			reasons: [{ code: "CI_ENROLLED_SUBJECT_NOT_OBSERVED" }],
		};
	}
	if (entry.selectionAction === "REUSE") {
		return { action: "REUSE_CURRENT", applicability: entry.applicability, reasons: entry.reasons };
	}
	if (entry.willExecute) {
		return {
			action: "RUN_SELECTIVE_CANDIDATE",
			applicability: entry.applicability,
			reasons: entry.reasons,
		};
	}
	return { action: "TYPED_NON_SUCCESS", applicability: entry.applicability, reasons: entry.reasons };
}

// ---------------------------------------------------------------------------
// Candidate manifest — written by the trusted candidate job, uploaded as an
// artifact, strictly re-parsed and independently revalidated before publication.
// ---------------------------------------------------------------------------

export const CI_CANDIDATE_MANIFEST_FILE = "cq06-candidate-manifest.json";
export const CI_CANDIDATE_INDEX_FILE = "accepted-receipts.index.candidate.json";

export interface CiCandidateEvidenceFile {
	readonly path: string;
	readonly sha256: string;
	readonly byteSize: number;
}

export interface CiCandidateManifest {
	readonly schema: typeof CI_CANDIDATE_MANIFEST_SCHEMA;
	readonly policyVersion: typeof CI_UNATTENDED_POLICY_VERSION;
	readonly subjectId: string;
	readonly qualificationScope: string;
	readonly executionCommit: string;
	readonly executionTree: string;
	readonly runSource: "github-actions" | "local";
	readonly runId: string | null;
	readonly runAttempt: string | null;
	readonly acceptanceId: string;
	readonly acceptedByAct: string;
	readonly receiptPath: string;
	readonly receiptSha256: string;
	readonly receiptByteSize: number;
	readonly candidateIndexSha256: string;
	readonly evidenceFiles: readonly CiCandidateEvidenceFile[];
}

const SHA256_HEX = /^[0-9a-f]{64}$/;
const COMMIT_HEX = /^[0-9a-f]{40}$/;

export interface ManifestParseResult {
	readonly ok: boolean;
	readonly manifest: CiCandidateManifest | null;
	readonly reasons: readonly TypedReason[];
}

/** Strict manifest parse: missing / malformed fields fail closed. */
export function parseCiCandidateManifest(text: string): ManifestParseResult {
	let raw: unknown;
	try {
		raw = JSON.parse(text);
	} catch {
		return { ok: false, manifest: null, reasons: [{ code: "CI_MANIFEST_PARSE_ERROR" }] };
	}
	if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
		return { ok: false, manifest: null, reasons: [{ code: "CI_MANIFEST_PARSE_ERROR" }] };
	}
	const r = raw as Record<string, unknown>;
	const reasons: TypedReason[] = [];
	const required = [
		"schema",
		"policyVersion",
		"subjectId",
		"qualificationScope",
		"executionCommit",
		"executionTree",
		"runSource",
		"runId",
		"runAttempt",
		"acceptanceId",
		"acceptedByAct",
		"receiptPath",
		"receiptSha256",
		"receiptByteSize",
		"candidateIndexSha256",
		"evidenceFiles",
	] as const;
	for (const key of required) {
		if (!(key in r)) reasons.push({ code: "CI_MANIFEST_FIELD_MISSING", detail: key });
	}
	if (reasons.length > 0) return { ok: false, manifest: null, reasons };
	if (r.schema !== CI_CANDIDATE_MANIFEST_SCHEMA) {
		reasons.push({ code: "CI_MANIFEST_SCHEMA_UNKNOWN", detail: String(r.schema) });
	}
	if (r.policyVersion !== CI_UNATTENDED_POLICY_VERSION) {
		reasons.push({ code: "CI_MANIFEST_POLICY_UNKNOWN", detail: String(r.policyVersion) });
	}
	const str = (key: string): string | null => (typeof r[key] === "string" ? (r[key] as string) : null);
	const bad = (detail: string): void => {
		reasons.push({ code: "CI_MANIFEST_FIELD_INVALID", detail });
	};
	const subjectId = str("subjectId");
	const qualificationScope = str("qualificationScope");
	const executionCommit = str("executionCommit");
	const executionTree = str("executionTree");
	const runSource = str("runSource");
	const runId = r.runId === null ? null : str("runId");
	const runAttempt = r.runAttempt === null ? null : str("runAttempt");
	const acceptanceId = str("acceptanceId");
	const acceptedByAct = str("acceptedByAct");
	const receiptPath = str("receiptPath");
	const receiptSha256 = str("receiptSha256");
	const candidateIndexSha256 = str("candidateIndexSha256");
	const receiptByteSize = typeof r.receiptByteSize === "number" ? r.receiptByteSize : null;
	if (subjectId === null) bad("subjectId");
	if (qualificationScope === null) bad("qualificationScope");
	if (executionCommit === null || !COMMIT_HEX.test(executionCommit)) bad("executionCommit");
	if (executionTree === null || !COMMIT_HEX.test(executionTree)) bad("executionTree");
	if (runSource !== "github-actions" && runSource !== "local") bad("runSource");
	if (runSource === "github-actions" && (runId === null || runAttempt === null)) bad("runIdentity");
	if (acceptanceId === null) bad("acceptanceId");
	if (acceptedByAct === null) bad("acceptedByAct");
	if (receiptPath === null || normalizeRepoRelative(receiptPath) === null) bad("receiptPath");
	if (receiptSha256 === null || !SHA256_HEX.test(receiptSha256)) bad("receiptSha256");
	if (candidateIndexSha256 === null || !SHA256_HEX.test(candidateIndexSha256)) bad("candidateIndexSha256");
	if (receiptByteSize === null || receiptByteSize <= 0) bad("receiptByteSize");
	const evidenceFiles: CiCandidateEvidenceFile[] = [];
	if (!Array.isArray(r.evidenceFiles)) {
		bad("evidenceFiles");
	} else {
		for (const item of r.evidenceFiles) {
			const e = item as Record<string, unknown> | null;
			const p = e !== null && typeof e.path === "string" ? e.path : null;
			const s = e !== null && typeof e.sha256 === "string" ? e.sha256 : null;
			const size = e !== null && typeof e.byteSize === "number" ? e.byteSize : null;
			if (
				p === null ||
				normalizeRepoRelative(p) === null ||
				s === null ||
				!SHA256_HEX.test(s) ||
				size === null ||
				size <= 0
			) {
				reasons.push({ code: "CI_MANIFEST_EVIDENCE_INVALID", detail: p ?? "unparsed" });
				continue;
			}
			evidenceFiles.push({ path: p, sha256: s, byteSize: size });
		}
	}
	if (reasons.length > 0) return { ok: false, manifest: null, reasons };
	const manifest: CiCandidateManifest = {
		schema: CI_CANDIDATE_MANIFEST_SCHEMA,
		policyVersion: CI_UNATTENDED_POLICY_VERSION,
		subjectId: subjectId as string,
		qualificationScope: qualificationScope as string,
		executionCommit: executionCommit as string,
		executionTree: executionTree as string,
		runSource: runSource as "github-actions" | "local",
		runId,
		runAttempt,
		acceptanceId: acceptanceId as string,
		acceptedByAct: acceptedByAct as string,
		receiptPath: receiptPath as string,
		receiptSha256: receiptSha256 as string,
		receiptByteSize: receiptByteSize as number,
		candidateIndexSha256: candidateIndexSha256 as string,
		evidenceFiles,
	};
	return { ok: true, manifest, reasons: [] };
}

// ---------------------------------------------------------------------------
// Independent publication validation
// ---------------------------------------------------------------------------

export interface PublicationValidationInput {
	readonly manifest: CiCandidateManifest;
	readonly receiptText: string;
	readonly candidateIndexText: string;
	/** Evidence bytes keyed by their repo-relative destination path. */
	readonly evidenceTexts: Readonly<Record<string, string>>;
	/** Snapshot of the CURRENT destination revision (remote branch subject). */
	readonly destinationSnapshot: Snapshot;
	readonly registrations: readonly Registration[];
}

export interface CiSuccessorEntry {
	readonly acceptanceId: string;
	readonly subjectId: string;
	readonly qualificationScope: string;
	readonly requestedScope: string;
	readonly receiptPath: string;
	readonly receiptSha256: string;
	readonly requiredScopes: readonly string[];
	readonly inputFingerprint: string;
	readonly acceptanceState: "ACCEPTED";
	readonly acceptedByAct: string;
	readonly qualifiedSubjectCommit: string;
	readonly qualifiedSubjectTree: string;
	readonly supersedesAcceptanceId: string | null;
}

export interface PublicationValidationResult {
	readonly ok: boolean;
	readonly reasons: readonly TypedReason[];
	/** New/changed repo paths the publication is allowed to write. */
	readonly changeSetPaths: readonly string[];
	readonly successor: CiSuccessorEntry | null;
	/** The incumbent authority's own observation of the candidate pair. */
	readonly observedApplicability: string | null;
	readonly observedScope: string | null;
}

function asSuccessor(raw: unknown): CiSuccessorEntry | null {
	if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
	const e = raw as Record<string, unknown>;
	const s = (k: string): string | null => (typeof e[k] === "string" ? (e[k] as string) : null);
	const requiredScopes = Array.isArray(e.requiredScopes)
		? e.requiredScopes.filter((x): x is string => typeof x === "string")
		: null;
	if (
		s("acceptanceId") === null ||
		s("subjectId") === null ||
		s("qualificationScope") === null ||
		s("requestedScope") === null ||
		s("receiptPath") === null ||
		s("receiptSha256") === null ||
		s("inputFingerprint") === null ||
		s("acceptedByAct") === null ||
		s("qualifiedSubjectCommit") === null ||
		s("qualifiedSubjectTree") === null ||
		e.acceptanceState !== "ACCEPTED" ||
		requiredScopes === null
	) {
		return null;
	}
	const supersedes = e.supersedesAcceptanceId === null ? null : s("supersedesAcceptanceId");
	return {
		acceptanceId: s("acceptanceId") as string,
		subjectId: s("subjectId") as string,
		qualificationScope: s("qualificationScope") as string,
		requestedScope: s("requestedScope") as string,
		receiptPath: s("receiptPath") as string,
		receiptSha256: s("receiptSha256") as string,
		requiredScopes,
		inputFingerprint: s("inputFingerprint") as string,
		acceptanceState: "ACCEPTED",
		acceptedByAct: s("acceptedByAct") as string,
		qualifiedSubjectCommit: s("qualifiedSubjectCommit") as string,
		qualifiedSubjectTree: s("qualifiedSubjectTree") as string,
		supersedesAcceptanceId: supersedes,
	};
}

function refuse(reasons: readonly TypedReason[]): PublicationValidationResult {
	return {
		ok: false,
		reasons,
		changeSetPaths: [],
		successor: null,
		observedApplicability: null,
		observedScope: null,
	};
}

/**
 * Independently validate a prepared candidate against the CURRENT destination
 * revision. Everything that makes a receipt authoritative is re-derived here —
 * nothing prepared in the candidate job is trusted as a verdict:
 *
 *   - enrolled scope resolution against the LIVE roster;
 *   - manifest byte identities (receipt sha256/size, evidence sha256/size,
 *     candidate index sha256) re-computed from the actual artifact bytes;
 *   - invocation-owned path confinement (run-identity-derived evidence root);
 *   - exact allowed change set (new run-owned bytes + the exact selected index
 *     successor; prior entries and historical receipts conserved unchanged);
 *   - relevant-input closure correspondence at the CURRENT destination subject;
 *   - the INCUMBENT status authority re-evaluating the coherent candidate pair
 *     and reporting the enrolled scope CURRENT.
 *
 * Any mismatch is a typed refusal: nothing is published, the prior receipt
 * bytes and index stay exactly as they are.
 */
export function validatePublicationCandidate(input: PublicationValidationInput): PublicationValidationResult {
	const reasons: TypedReason[] = [];
	const m = input.manifest;
	const resolution = resolveEnrolledScope(m.subjectId, input.registrations);
	if (!resolution.ok || resolution.registration === null) {
		return refuse([...resolution.reasons]);
	}
	const reg = resolution.registration;
	if (m.qualificationScope !== resolution.scope) {
		reasons.push({
			code: "PUBLICATION_SCOPE_MISMATCH",
			detail: `${m.qualificationScope}!=${resolution.scope}`,
		});
	}
	const runRoot = ciRunEvidenceRoot({
		source: m.runSource,
		runId: m.runId,
		runAttempt: m.runAttempt,
		token: "",
		acceptedByAct: m.acceptedByAct,
	});
	if (runRoot === null) {
		reasons.push({ code: "PUBLICATION_RUN_IDENTITY_INVALID", detail: `${String(m.runId)}:${String(m.runAttempt)}` });
		return refuse(reasons);
	}
	if (!isConfinedPath(m.receiptPath, runRoot)) {
		reasons.push({ code: "PUBLICATION_DESTINATION_OUTSIDE_RUN_ROOT", detail: m.receiptPath });
	}
	for (const e of m.evidenceFiles) {
		if (!isConfinedPath(e.path, runRoot)) {
			reasons.push({ code: "PUBLICATION_EVIDENCE_OUTSIDE_RUN_ROOT", detail: e.path });
		}
	}
	// Byte identities re-computed from the actual artifact bytes.
	const receiptSha = sha256Hex(input.receiptText);
	const receiptBytes = Buffer.byteLength(input.receiptText, "utf8");
	if (receiptSha !== m.receiptSha256) {
		reasons.push({ code: "PUBLICATION_RECEIPT_BYTES_MISMATCH", detail: m.receiptPath });
	}
	if (receiptBytes !== m.receiptByteSize) {
		reasons.push({ code: "PUBLICATION_RECEIPT_BYTES_MISMATCH", detail: `${receiptBytes}!=${m.receiptByteSize}` });
	}
	if (sha256Hex(input.candidateIndexText) !== m.candidateIndexSha256) {
		reasons.push({ code: "PUBLICATION_INDEX_BYTES_MISMATCH", detail: ACCEPTED_RECEIPT_INDEX_PATH });
	}
	const evidencePaths = Object.keys(input.evidenceTexts).sort();
	const manifestEvidencePaths = m.evidenceFiles.map((e) => e.path).sort();
	if (
		evidencePaths.length !== manifestEvidencePaths.length ||
		evidencePaths.some((p, i) => p !== manifestEvidencePaths[i])
	) {
		reasons.push({ code: "PUBLICATION_EVIDENCE_SET_MISMATCH" });
	}
	for (const e of m.evidenceFiles) {
		const text = input.evidenceTexts[e.path];
		if (text === undefined) {
			reasons.push({ code: "PUBLICATION_EVIDENCE_MISSING", detail: e.path });
			continue;
		}
		if (sha256Hex(text) !== e.sha256) {
			reasons.push({ code: "PUBLICATION_EVIDENCE_BYTES_MISMATCH", detail: e.path });
		}
		if (Buffer.byteLength(text, "utf8") !== e.byteSize) {
			reasons.push({ code: "PUBLICATION_EVIDENCE_BYTES_MISMATCH", detail: `${e.path}:size` });
		}
	}
	if (reasons.length > 0) return refuse(reasons);
	return validateSuccessorAndAuthority({ input, manifest: m, resolutionScope: resolution.scope, registration: reg });
}

function validateSuccessorAndAuthority(args: {
	readonly input: PublicationValidationInput;
	readonly manifest: CiCandidateManifest;
	readonly resolutionScope: string;
	readonly registration: Registration;
}): PublicationValidationResult {
	const { input, manifest: m, resolutionScope, registration: reg } = args;
	const reasons: TypedReason[] = [];
	const binding = reg.binding;
	if (
		binding === null ||
		(binding.kind !== "canonical-compiled-artifact" && binding.kind !== "gate-canonical-receipt-json")
	) {
		return refuse([{ code: "PUBLICATION_BINDING_UNSUPPORTED", detail: m.subjectId }]);
	}
	const priorText = input.destinationSnapshot.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	if (priorText === null) {
		return refuse([{ code: "PUBLICATION_INDEX_MISSING", detail: ACCEPTED_RECEIPT_INDEX_PATH }]);
	}
	let prior: { schema?: unknown; entries?: unknown };
	let candidate: { schema?: unknown; entries?: unknown };
	try {
		prior = JSON.parse(priorText) as { schema?: unknown; entries?: unknown };
		candidate = JSON.parse(input.candidateIndexText) as { schema?: unknown; entries?: unknown };
	} catch {
		return refuse([{ code: "PUBLICATION_INDEX_PARSE_ERROR" }]);
	}
	if (prior.schema !== ACCEPTED_RECEIPT_INDEX_SCHEMA) {
		reasons.push({ code: "PUBLICATION_INDEX_SCHEMA_MISMATCH", detail: String(prior.schema) });
	}
	if (candidate.schema !== prior.schema) {
		reasons.push({ code: "PUBLICATION_INDEX_SCHEMA_MISMATCH", detail: "candidate" });
	}
	if (!Array.isArray(prior.entries) || !Array.isArray(candidate.entries)) {
		return refuse([{ code: "PUBLICATION_INDEX_PARSE_ERROR" }]);
	}
	const priorEntries = prior.entries as unknown[];
	const candidateEntries = candidate.entries as unknown[];
	const isAcceptedForSubject = (e: unknown): boolean => {
		const r = e as Record<string, unknown> | null;
		return r !== null && r.subjectId === m.subjectId && r.acceptanceState === "ACCEPTED";
	};
	const supersededRaw = priorEntries.find((e) => isAcceptedForSubject(e)) ?? null;
	const superseded = supersededRaw === null ? null : asSuccessor(supersededRaw);
	const kept = priorEntries.filter((e) => !isAcceptedForSubject(e));
	if (candidateEntries.length !== kept.length + 1) {
		reasons.push({
			code: "PUBLICATION_INDEX_ENTRY_SET_INVALID",
			detail: `${candidateEntries.length}!=${kept.length + 1}`,
		});
	} else {
		for (let i = 0; i < kept.length; i += 1) {
			if (JSON.stringify(candidateEntries[i]) !== JSON.stringify(kept[i])) {
				reasons.push({
					code: "PUBLICATION_OTHER_ENTRY_CHANGED",
					detail: `index:${String(i)}`,
				});
			}
		}
	}
	const successor = asSuccessor(candidateEntries[kept.length]);
	if (successor === null) {
		reasons.push({ code: "PUBLICATION_SUCCESSOR_INVALID" });
		return refuse(reasons);
	}
	const expectEqual = (label: string, actual: string | null, expected: string): void => {
		if (actual !== expected) {
			reasons.push({ code: "PUBLICATION_SUCCESSOR_MISMATCH", detail: `${label}:${String(actual)}!=${expected}` });
		}
	};
	expectEqual("subjectId", successor.subjectId, m.subjectId);
	expectEqual("qualificationScope", successor.qualificationScope, resolutionScope);
	expectEqual("requestedScope", successor.requestedScope, resolutionScope);
	expectEqual("receiptPath", successor.receiptPath, m.receiptPath);
	expectEqual("receiptSha256", successor.receiptSha256, m.receiptSha256);
	expectEqual("acceptanceId", successor.acceptanceId, m.acceptanceId);
	expectEqual("acceptedByAct", successor.acceptedByAct, m.acceptedByAct);
	expectEqual("qualifiedSubjectCommit", successor.qualifiedSubjectCommit, m.executionCommit);
	expectEqual("qualifiedSubjectTree", successor.qualifiedSubjectTree, m.executionTree);
	expectEqual("supersedesAcceptanceId", successor.supersedesAcceptanceId, superseded?.acceptanceId ?? "");
	if (
		supersededRaw !== null &&
		successor.supersedesAcceptanceId !== ((supersededRaw as Record<string, unknown>).acceptanceId as string)
	) {
		reasons.push({ code: "PUBLICATION_SUPERSESSION_MISMATCH" });
	}
	if (JSON.stringify([...successor.requiredScopes]) !== JSON.stringify([...binding.requiredScopes])) {
		reasons.push({ code: "PUBLICATION_SCOPE_SET_CHANGED", detail: m.subjectId });
	}
	if (reasons.length > 0) return refuse(reasons);
	return validateAuthorityAndChangeSet({ input, manifest: m, resolutionScope, binding, successor, reasons });
}

function validateAuthorityAndChangeSet(args: {
	readonly input: PublicationValidationInput;
	readonly manifest: CiCandidateManifest;
	readonly resolutionScope: string;
	readonly binding: CanonicalCompiledArtifactBinding | Extract<NonNullable<Registration["binding"]>, { kind: "gate-canonical-receipt-json" }>;
	readonly successor: CiSuccessorEntry;
	readonly reasons: TypedReason[];
}): PublicationValidationResult {
	const { input, manifest: m, resolutionScope, binding, successor, reasons } = args;
	const evidenceOverrides: Record<string, SnapshotOverride> = {};
	for (const [path, text] of Object.entries(input.evidenceTexts)) {
		evidenceOverrides[path] = { replaceText: text };
	}
	const receiptBinding = { ...binding, receiptPath: m.receiptPath };
	let recordedInputs: Readonly<Record<string, string>> = {};
	if (binding.kind === "canonical-compiled-artifact") {
		const evidenceObserved = new FixtureSnapshot(input.destinationSnapshot, evidenceOverrides);
		const observation = buildCanonicalObservation(evidenceObserved, {
			selectedIndexEntry: {
				qualifiedSubjectCommit: m.executionCommit,
				qualifiedSubjectTree: m.executionTree,
			},
		});
		const parsed = parseCanonicalArtifactReceipt(
			input.receiptText,
			receiptBinding as CanonicalCompiledArtifactBinding,
			m.subjectId,
			observation,
		);
		reasons.push(...parsed.acceptanceReasons);
		recordedInputs = parsed.recordedInputs;
	} else {
		const parsed = parseGateKernelReceipt(input.receiptText, receiptBinding as never);
		reasons.push(...parsed.acceptanceReasons);
		recordedInputs = parsed.recordedInputs;
	}
	if (reasons.length > 0) return refuse(reasons);
	const requiredPaths = binding.requiredInputs.map((r) => r.path);
	// Relevant-input closure correspondence at the CURRENT destination subject.
	for (const p of requiredPaths) {
		const recorded = recordedInputs[p];
		const destinationEntry = input.destinationSnapshot.read(p);
		if (recorded === undefined) {
			reasons.push({ code: "PUBLICATION_RELEVANT_INPUT_UNRECORDED", detail: p });
			continue;
		}
		if (destinationEntry.objectType !== "blob" || destinationEntry.sha256 === null) {
			reasons.push({ code: "PUBLICATION_RELEVANT_INPUT_UNOBSERVABLE", detail: p });
			continue;
		}
		if (destinationEntry.sha256 !== recorded) {
			reasons.push({ code: "PUBLICATION_RELEVANT_INPUT_DRIFT", detail: p });
		}
	}
	const fingerprint = inputClosureFingerprint(recordedInputs, requiredPaths);
	if (fingerprint === null) {
		reasons.push({ code: "PUBLICATION_RELEVANT_CLOSURE_INCOMPLETE", detail: m.subjectId });
	} else if (fingerprint !== successor.inputFingerprint) {
		reasons.push({ code: "PUBLICATION_INPUT_FINGERPRINT_MISMATCH", detail: m.subjectId });
	}
	if (reasons.length > 0) return refuse(reasons);

	// The coherent candidate pair, re-evaluated by the INCUMBENT authority.
	const overrides: Record<string, SnapshotOverride> = {
		...evidenceOverrides,
		[m.receiptPath]: { replaceText: input.receiptText },
		[ACCEPTED_RECEIPT_INDEX_PATH]: { replaceText: input.candidateIndexText },
	};
	const candidateSnapshot = new FixtureSnapshot(input.destinationSnapshot, overrides);
	const report: StatusReport = evaluateStatus(candidateSnapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: input.registrations,
	});
	const obs = report.subjects.find((s) => s.subjectId === m.subjectId);
	if (obs === undefined) {
		return refuse([{ code: "PUBLICATION_SUBJECT_OBSERVATION_MISSING", detail: m.subjectId }]);
	}
	if (obs.applicability.status !== "CURRENT" || obs.applicability.scope !== resolutionScope) {
		return refuse([
			{
				code: "PUBLICATION_CANDIDATE_NOT_CURRENT",
				detail: `${m.subjectId}:${obs.applicability.status}:${obs.applicability.scope ?? "none"}`,
			},
			...obs.applicability.reasons,
		]);
	}

	// Exact ALLOWED CHANGE SET: new run-owned bytes + the exact selected index
	// successor ONLY. No existing evidence path may be rewritten (no-clobber).
	const changeSetPaths = [m.receiptPath, ...m.evidenceFiles.map((e) => e.path), ACCEPTED_RECEIPT_INDEX_PATH];
	const unique = new Set(changeSetPaths);
	if (unique.size !== changeSetPaths.length) {
		reasons.push({ code: "PUBLICATION_CHANGESET_DUPLICATE" });
	}
	for (const p of [m.receiptPath, ...m.evidenceFiles.map((e) => e.path)]) {
		const existing = input.destinationSnapshot.read(p);
		if (existing.exists) {
			reasons.push({ code: "PUBLICATION_DESTINATION_EXISTS", detail: p });
		}
	}
	if (reasons.length > 0) return refuse(reasons);
	return {
		ok: true,
		reasons: [],
		changeSetPaths,
		successor,
		observedApplicability: obs.applicability.status,
		observedScope: obs.applicability.scope ?? null,
	};
}

// ---------------------------------------------------------------------------
// Publication git port — injectable so controls never touch a real remote.
// ---------------------------------------------------------------------------

export interface CiPublicationGitPort {
	/** Fetch the trusted destination branch from the configured remote. */
	readonly fetchBranch: (branch: string) => { readonly ok: boolean; readonly detail: string };
	/** Resolve a commit id for a rev (e.g. `origin/main`). */
	readonly resolveCommit: (rev: string) => string | null;
	/** Resolve the tree id of a commit. */
	readonly resolveTree: (commit: string) => string | null;
	/** Read a blob's text at a commit (null when absent). */
	readonly readTextAt: (commit: string, path: string) => string | null;
	/**
	 * Create ONE commit on top of `parent` adding/replacing exactly `files`.
	 * Never edits anything else; returns null on failure.
	 */
	readonly createCommit: (input: {
		readonly parent: string;
		readonly files: Readonly<Record<string, string>>;
		readonly message: string;
	}) => { readonly ok: boolean; readonly commit: string | null; readonly detail: string };
	/**
	 * Non-force, compare-and-update push of `commit` to `refs/heads/<branch>`.
	 * The remote rejects a non-fast-forward update, so a stale writer never wins.
	 */
	readonly pushCommit: (commit: string, branch: string) => { readonly ok: boolean; readonly detail: string };
}

const EMPTY_TREE_SHA = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

function runGit(
	repoRoot: string,
	args: readonly string[],
	env?: Readonly<Record<string, string>>,
	timeoutMs = 120_000,
): { status: number | null; stdout: string; stderr: string } {
	const r = spawnSync("git", [...args], {
		cwd: repoRoot,
		encoding: "utf8",
		timeout: timeoutMs,
		maxBuffer: 128 * 1024 * 1024,
		env: env === undefined ? process.env : { ...process.env, ...env },
	});
	return { status: r.status ?? null, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

/** The real git-backed publication port (trusted publication job only). */
export function createGitPublicationPort(repoRoot: string, remote = "origin"): CiPublicationGitPort {
	return {
		fetchBranch: (branch: string) => {
			const r = runGit(repoRoot, ["fetch", "--no-tags", "--prune", remote, branch]);
			return { ok: r.status === 0, detail: (r.stderr || r.stdout).trim().slice(0, 500) };
		},
		resolveCommit: (rev: string) => {
			const r = runGit(repoRoot, ["rev-parse", "--verify", "--quiet", `${rev}^{commit}`], undefined, 15_000);
			const out = r.stdout.trim();
			return r.status === 0 && out.length > 0 ? out : null;
		},
		resolveTree: (commit: string) => {
			const r = runGit(repoRoot, ["rev-parse", "--verify", "--quiet", `${commit}^{tree}`], undefined, 15_000);
			const out = r.stdout.trim();
			return r.status === 0 && out.length > 0 ? out : null;
		},
		readTextAt: (commit: string, path: string) => {
			const r = runGit(repoRoot, ["cat-file", "blob", `${commit}:${path}`], undefined, 60_000);
			return r.status === 0 ? r.stdout : null;
		},
		createCommit: ({ parent, files, message }) => {
			const scratch = mkdtempSync(join(tmpdir(), "cq06-index-"));
			const indexFile = join(scratch, "index");
			const env = { GIT_INDEX_FILE: indexFile };
			try {
				const readTree = runGit(repoRoot, ["read-tree", parent], env, 60_000);
				if (readTree.status !== 0) {
					return { ok: false, commit: null, detail: `read-tree:${readTree.stderr.trim().slice(0, 200)}` };
				}
				for (const [path, text] of Object.entries(files)) {
					const hashed = spawnSync("git", ["hash-object", "-w", "--stdin"], {
						cwd: repoRoot,
						input: text,
						encoding: "utf8",
						timeout: 60_000,
					});
					const sha = (hashed.stdout ?? "").trim();
					if (hashed.status !== 0 || sha.length === 0) {
						return { ok: false, commit: null, detail: `hash-object:${path}` };
					}
					const add = runGit(
						repoRoot,
						["update-index", "--add", "--cacheinfo", "100644", sha, path],
						env,
						60_000,
					);
					if (add.status !== 0) {
						return { ok: false, commit: null, detail: `update-index:${path}` };
					}
				}
				const writeTree = runGit(repoRoot, ["write-tree"], env, 60_000);
				const tree = writeTree.stdout.trim();
				if (writeTree.status !== 0 || tree.length === 0) {
					return { ok: false, commit: null, detail: `write-tree:${writeTree.stderr.trim().slice(0, 200)}` };
				}
				const commit = runGit(repoRoot, ["commit-tree", tree, "-p", parent, "-m", message], undefined, 60_000);
				const commitId = commit.stdout.trim();
				if (commit.status !== 0 || commitId.length === 0) {
					return { ok: false, commit: null, detail: `commit-tree:${commit.stderr.trim().slice(0, 200)}` };
				}
				return { ok: true, commit: commitId, detail: "" };
			} finally {
				try {
					rmSync(scratch, { recursive: true, force: true });
				} catch {
					/* scratch cleanup is best-effort */
				}
			}
		},
		pushCommit: (commit: string, branch: string) => {
			// NOTE: no --force, no --force-with-lease, no bypass: a plain
			// fast-forward-only push is the remote's own compare-and-update.
			const r = runGit(repoRoot, ["push", "--porcelain", remote, `${commit}:refs/heads/${branch}`], undefined, 120_000);
			return { ok: r.status === 0, detail: (r.stderr || r.stdout).trim().slice(0, 500) };
		},
	};
}

export { EMPTY_TREE_SHA };

/** The repository variable that records the ONE-TIME operator authorization. */
export const CI_ACTIVATION_AUTHORIZATION_VAR = "CQ06_UNATTENDED_ACTIVATION";
export const CI_ACTIVATION_AUTHORIZED_VALUE = "authorized";

export interface TrustedPublicationContext {
	readonly ok: boolean;
	readonly reasons: readonly TypedReason[];
	readonly runId: string | null;
	readonly runAttempt: string | null;
}

/**
 * Trusted publication context policy. A pull_request (especially from a fork)
 * can NEVER authorize publication: only a trusted push to the protected target
 * branch, or an operator-dispatched run on that exact branch, in an authorized
 * activation, with the trusted run identity present.
 */
export function trustedPublicationContext(
	env: Readonly<Record<string, string | undefined>>,
	branch: string = CI_PUBLICATION_BRANCH,
): TrustedPublicationContext {
	const reasons: TypedReason[] = [];
	const runId = env.GITHUB_RUN_ID ?? null;
	const runAttempt = env.GITHUB_RUN_ATTEMPT ?? null;
	if (env.GITHUB_ACTIONS !== "true") reasons.push({ code: "CI_PUBLICATION_NOT_TRUSTED_CONTEXT", detail: "not github-actions" });
	const event = env.GITHUB_EVENT_NAME ?? "";
	if (!(CI_TRUSTED_PUBLICATION_EVENTS as readonly string[]).includes(event)) {
		reasons.push({ code: "CI_PUBLICATION_EVENT_NOT_TRUSTED", detail: event || "absent" });
	}
	if (env.GITHUB_REF !== `refs/heads/${branch}`) {
		reasons.push({ code: "CI_PUBLICATION_REF_NOT_TRUSTED", detail: env.GITHUB_REF ?? "absent" });
	}
	if (runId === null || !CI_RUN_SEGMENT.test(runId)) {
		reasons.push({ code: "CI_PUBLICATION_RUN_IDENTITY_ABSENT", detail: "GITHUB_RUN_ID" });
	}
	if (runAttempt === null || !CI_RUN_SEGMENT.test(runAttempt)) {
		reasons.push({ code: "CI_PUBLICATION_RUN_IDENTITY_ABSENT", detail: "GITHUB_RUN_ATTEMPT" });
	}
	if (env[CI_ACTIVATION_AUTHORIZATION_VAR] !== CI_ACTIVATION_AUTHORIZED_VALUE) {
		reasons.push({
			code: "CI_PUBLICATION_ACTIVATION_NOT_AUTHORIZED",
			detail: CI_ACTIVATION_AUTHORIZATION_VAR,
		});
	}
	return { ok: reasons.length === 0, reasons, runId, runAttempt };
}

export type CiPublicationStage =
	| "INVALID_ARGUMENTS"
	| "TRUSTED_CONTEXT_REFUSED"
	| "CANDIDATE_REFUSED"
	| "PUBLICATION_CONFLICT"
	| "PUBLICATION_FAILED"
	| "COMMITTED_NOT_CURRENT"
	| "COMMITTED_CURRENT";

export interface CiPublicationOutcome {
	readonly schema: typeof CI_PUBLICATION_OUTCOME_SCHEMA;
	readonly policyVersion: typeof CI_UNATTENDED_POLICY_VERSION;
	readonly subjectId: string;
	readonly qualificationScope: string | null;
	readonly stage: CiPublicationStage;
	readonly exit: number;
	readonly reasons: readonly TypedReason[];
	readonly acceptanceId: string | null;
	readonly receiptSha256: string | null;
	readonly inputFingerprint: string | null;
	readonly destinationBaseCommit: string | null;
	readonly destinationBaseTree: string | null;
	readonly publicationCommit: string | null;
	readonly publicationTree: string | null;
	readonly observedCommit: string | null;
	readonly observedTree: string | null;
	readonly observedApplicability: string | null;
	readonly observedScope: string | null;
	readonly changeSet: readonly string[];
	readonly invokedCount: 0;
}

export interface CiPublishInput {
	readonly manifestText: string;
	readonly receiptText: string;
	readonly candidateIndexText: string;
	readonly evidenceTexts: Readonly<Record<string, string>>;
	readonly environment: Readonly<Record<string, string | undefined>>;
	readonly registrations: readonly Registration[];
	readonly git: CiPublicationGitPort;
	/** Snapshot over a commit's committed content (real git or fixture). */
	readonly snapshotFor: (commit: string) => Snapshot | null;
	readonly branch?: string;
}

function publicationOutcome(
	base: Partial<CiPublicationOutcome> & {
		readonly subjectId: string;
		readonly stage: CiPublicationStage;
		readonly exit: number;
		readonly reasons: readonly TypedReason[];
	},
): CiPublicationOutcome {
	return {
		schema: CI_PUBLICATION_OUTCOME_SCHEMA,
		policyVersion: CI_UNATTENDED_POLICY_VERSION,
		qualificationScope: null,
		acceptanceId: null,
		receiptSha256: null,
		inputFingerprint: null,
		destinationBaseCommit: null,
		destinationBaseTree: null,
		publicationCommit: null,
		publicationTree: null,
		observedCommit: null,
		observedTree: null,
		observedApplicability: null,
		observedScope: null,
		changeSet: [],
		invokedCount: 0,
		...base,
	};
}

/**
 * Authorized publication + explicit post-publication verification.
 *
 * Order of operations (every refusal conserves prior receipt bytes / index):
 *   trusted context -> manifest/run identity -> destination fetch ->
 *   independent validation at the CURRENT destination -> ONE commit over the
 *   exact allowed change set -> non-force compare-and-update push ->
 *   re-resolve the ACTUAL remote commit/tree -> incumbent authority observes
 *   committed CURRENT from that resulting revision.
 *
 * Success is reported ONLY for COMMITTED_CURRENT. A push that succeeded but
 * whose resulting revision does not observe committed CURRENT is
 * COMMITTED_NOT_CURRENT — never a green.
 */
export function publishCiCandidate(input: CiPublishInput): CiPublicationOutcome {
	const branch = input.branch ?? CI_PUBLICATION_BRANCH;
	const parsed = parseCiCandidateManifest(input.manifestText);
	const subjectId = parsed.manifest?.subjectId ?? "unresolved";
	if (!parsed.ok || parsed.manifest === null) {
		return publicationOutcome({
			subjectId,
			stage: "CANDIDATE_REFUSED",
			exit: SELECTIVE_EXIT_QUALIFICATION_FAILURE,
			reasons: parsed.reasons,
		});
	}
	const m = parsed.manifest;
	const context = trustedPublicationContext(input.environment, branch);
	if (!context.ok) {
		return publicationOutcome({
			subjectId,
			qualificationScope: m.qualificationScope,
			stage: "TRUSTED_CONTEXT_REFUSED",
			exit: SELECTIVE_EXIT_BLOCKED,
			reasons: context.reasons,
		});
	}
	const identityReasons: TypedReason[] = [];
	if (m.runSource !== "github-actions") {
		identityReasons.push({ code: "CI_PUBLICATION_RUN_SOURCE_NOT_TRUSTED", detail: m.runSource });
	}
	if (m.runId !== context.runId) {
		identityReasons.push({
			code: "CI_PUBLICATION_RUN_ID_MISMATCH",
			detail: `${String(m.runId)}!=${String(context.runId)}`,
		});
	}
	if (m.runAttempt !== context.runAttempt) {
		identityReasons.push({
			code: "CI_PUBLICATION_RUN_ATTEMPT_MISMATCH",
			detail: `${String(m.runAttempt)}!=${String(context.runAttempt)}`,
		});
	}
	const expectedOwner = `CI-QUALIFICATION-RUN:github-actions:${String(context.runId)}:attempt:${String(context.runAttempt)}`;
	if (m.acceptedByAct !== expectedOwner) {
		identityReasons.push({ code: "CI_PUBLICATION_OWNER_MISMATCH", detail: m.acceptedByAct });
	}
	if (identityReasons.length > 0) {
		return publicationOutcome({
			subjectId,
			qualificationScope: m.qualificationScope,
			stage: "TRUSTED_CONTEXT_REFUSED",
			exit: SELECTIVE_EXIT_BLOCKED,
			reasons: identityReasons,
		});
	}

	const fetch = input.git.fetchBranch(branch);
	if (!fetch.ok) {
		return publicationOutcome({
			subjectId,
			qualificationScope: m.qualificationScope,
			stage: "PUBLICATION_FAILED",
			exit: SELECTIVE_EXIT_QUALIFICATION_FAILURE,
			reasons: [{ code: "CI_PUBLICATION_DESTINATION_UNRESOLVED", detail: fetch.detail }],
		});
	}
	const baseRev = `origin/${branch}`;
	const baseCommit = input.git.resolveCommit(baseRev);
	const baseTree = baseCommit === null ? null : input.git.resolveTree(baseCommit);
	if (baseCommit === null || baseTree === null) {
		return publicationOutcome({
			subjectId,
			qualificationScope: m.qualificationScope,
			stage: "PUBLICATION_FAILED",
			exit: SELECTIVE_EXIT_QUALIFICATION_FAILURE,
			reasons: [{ code: "CI_PUBLICATION_DESTINATION_UNRESOLVED", detail: baseRev }],
		});
	}
	const destinationSnapshot = input.snapshotFor(baseCommit);
	if (destinationSnapshot === null) {
		return publicationOutcome({
			subjectId,
			qualificationScope: m.qualificationScope,
			stage: "PUBLICATION_FAILED",
			exit: SELECTIVE_EXIT_QUALIFICATION_FAILURE,
			destinationBaseCommit: baseCommit,
			destinationBaseTree: baseTree,
			reasons: [{ code: "CI_PUBLICATION_DESTINATION_UNOBSERVABLE", detail: baseCommit }],
		});
	}
	const validation = validatePublicationCandidate({
		manifest: m,
		receiptText: input.receiptText,
		candidateIndexText: input.candidateIndexText,
		evidenceTexts: input.evidenceTexts,
		destinationSnapshot,
		registrations: input.registrations,
	});
	if (!validation.ok || validation.successor === null) {
		return publicationOutcome({
			subjectId,
			qualificationScope: m.qualificationScope,
			stage: "CANDIDATE_REFUSED",
			exit: SELECTIVE_EXIT_QUALIFICATION_FAILURE,
			reasons: validation.reasons,
			destinationBaseCommit: baseCommit,
			destinationBaseTree: baseTree,
		});
	}
	return commitAndVerifyPublication({ input, manifest: m, context, validation, baseCommit, baseTree, branch });
}

function commitAndVerifyPublication(args: {
	readonly input: CiPublishInput;
	readonly manifest: CiCandidateManifest;
	readonly context: TrustedPublicationContext;
	readonly validation: PublicationValidationResult;
	readonly baseCommit: string;
	readonly baseTree: string;
	readonly branch: string;
}): CiPublicationOutcome {
	const { input, manifest: m, context, validation, baseCommit, baseTree, branch } = args;
	const successor = validation.successor as CiSuccessorEntry;
	const files: Record<string, string> = {
		[m.receiptPath]: input.receiptText,
		[ACCEPTED_RECEIPT_INDEX_PATH]: input.candidateIndexText,
	};
	for (const e of m.evidenceFiles) files[e.path] = input.evidenceTexts[e.path] as string;
	const created = input.git.createCommit({
		parent: baseCommit,
		files,
		message: `ci-qualification: accept ${m.subjectId} ${successor.acceptanceId} (run ${String(context.runId)})`,
	});
	const shared = {
		subjectId: m.subjectId,
		qualificationScope: m.qualificationScope,
		acceptanceId: successor.acceptanceId,
		receiptSha256: m.receiptSha256,
		inputFingerprint: successor.inputFingerprint,
		destinationBaseCommit: baseCommit,
		destinationBaseTree: baseTree,
	};
	if (!created.ok || created.commit === null) {
		return publicationOutcome({
			...shared,
			stage: "PUBLICATION_FAILED",
			exit: SELECTIVE_EXIT_QUALIFICATION_FAILURE,
			reasons: [{ code: "CI_PUBLICATION_COMMIT_FAILED", detail: created.detail }],
		});
	}
	const publicationTree = input.git.resolveTree(created.commit);
	const push = input.git.pushCommit(created.commit, branch);
	if (!push.ok) {
		// Compare-and-update conflict (the destination moved) or transport
		// failure: prior receipt bytes / index stay conserved, no retry, no force.
		return publicationOutcome({
			...shared,
			stage: "PUBLICATION_CONFLICT",
			exit: SELECTIVE_EXIT_QUALIFICATION_FAILURE,
			reasons: [{ code: "CI_PUBLICATION_COMPARE_AND_UPDATE_CONFLICT", detail: push.detail }],
			publicationCommit: created.commit,
			publicationTree,
		});
	}
	// EXPLICIT post-publication verification (never assume an implicit trigger):
	// resolve the ACTUAL resulting remote commit/tree and re-observe committed
	// CURRENT from that revision through the incumbent authority.
	const refetch = input.git.fetchBranch(branch);
	const observedCommit = refetch.ok ? input.git.resolveCommit(`origin/${branch}`) : null;
	const observedTree = observedCommit === null ? null : input.git.resolveTree(observedCommit);
	if (!refetch.ok || observedCommit !== created.commit || observedTree === null) {
		return publicationOutcome({
			...shared,
			stage: "PUBLICATION_FAILED",
			exit: SELECTIVE_EXIT_QUALIFICATION_FAILURE,
			reasons: [{ code: "CI_PUBLICATION_RESULT_AMBIGUOUS", detail: String(observedCommit) }],
			publicationCommit: created.commit,
			publicationTree,
			observedCommit,
			observedTree,
		});
	}
	const observedSnapshot = input.snapshotFor(observedCommit);
	const observedReasons: TypedReason[] = [];
	let observedApplicability: string | null = null;
	let observedScope: string | null = null;
	if (observedSnapshot === null) {
		observedReasons.push({ code: "CI_PUBLICATION_OBSERVATION_UNOBSERVABLE", detail: observedCommit });
	} else {
		const report = evaluateStatus(observedSnapshot, {
			observer: SUPPRESSED_OBSERVER,
			registrations: input.registrations,
		});
		const obs = report.subjects.find((s) => s.subjectId === m.subjectId);
		if (obs === undefined) {
			observedReasons.push({ code: "CI_PUBLICATION_SUBJECT_OBSERVATION_MISSING", detail: m.subjectId });
		} else {
			observedApplicability = obs.applicability.status;
			observedScope = obs.applicability.scope ?? null;
			if (obs.applicability.status !== "CURRENT" || obs.applicability.scope !== m.qualificationScope) {
				observedReasons.push({
					code: "CI_PUBLICATION_COMMITTED_NOT_CURRENT",
					detail: `${m.subjectId}:${obs.applicability.status}:${obs.applicability.scope ?? "none"}`,
				});
				observedReasons.push(...obs.applicability.reasons);
			}
		}
	}
	const current = observedReasons.length === 0;
	return publicationOutcome({
		...shared,
		stage: current ? "COMMITTED_CURRENT" : "COMMITTED_NOT_CURRENT",
		exit: current ? SELECTIVE_EXIT_OK : SELECTIVE_EXIT_QUALIFICATION_FAILURE,
		reasons: observedReasons,
		publicationCommit: created.commit,
		publicationTree,
		observedCommit,
		observedTree,
		observedApplicability,
		observedScope,
		changeSet: validation.changeSetPaths,
	});
}

/** Construct a typed publication refusal (never a success). */
export function ciPublicationRefusal(input: {
	readonly subjectId?: string;
	readonly stage: CiPublicationStage;
	readonly exit?: number;
	readonly reasons: readonly TypedReason[];
}): CiPublicationOutcome {
	return publicationOutcome({
		subjectId: input.subjectId ?? "unresolved",
		stage: input.stage,
		exit: input.exit ?? SELECTIVE_EXIT_QUALIFICATION_FAILURE,
		reasons: input.reasons,
	});
}
