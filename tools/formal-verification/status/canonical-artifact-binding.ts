/**
 * ACT-CLINEMM-VTK-CQ-05-C4 — INDEPENDENT CANONICAL ARTIFACT BINDING.
 *
 * The C3 canonical acceptance verified a descriptor's INTERNAL consistency. C4
 * closes the remaining acceptance P0s by binding the descriptor to observations
 * taken INDEPENDENTLY of the descriptor itself:
 *
 *   - DYNAMIC ELM SOURCE MEMBERSHIP: the required Elm source set is derived from
 *     the COMMITTED elm.json `source-directories` plus the committed Git tree, so
 *     an added or deleted `.elm` file changes the required membership.
 *   - WHOLE-FILE DIGESTS AT THE EXECUTION SUBJECT: recorded digests are compared
 *     with the committed blob digests at the evaluated subject.
 *   - EXTERNAL DEPENDENCY COMMITMENT: the descriptor's claimed package set is
 *     compared with the independently parsed COMMITTED commitment file and the
 *     exact resolved `elm.json` dependency set.
 *   - RAW PHASE EVIDENCE: each required phase must bind a unique ACT-owned raw
 *     evidence path whose committed bytes hash to the recorded digest.
 *
 * HONEST LIMIT: this is a deterministic correspondence over declared inputs and
 * committed bytes. It is NOT an authenticated upstream supply-chain attestation
 * and it does NOT claim compiler correctness.
 */
import { createHash } from "node:crypto";
import { VTK10_CANONICAL_BUILD_INPUTS, VTK10_CANONICAL_PROOF_CONSUMER_INPUTS } from "./registrations.ts";
import {
	ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH,
	type ExternalDependencyCommitment,
	parseExternalDependencyCommitment,
} from "./external-dependency-commitment.ts";

/** Kernel project root relative to the repository root. */
export const VTK10_ELM_PROJECT_ROOT = "apps/vscode/elm/task-work-ledger";

/** Frozen roster of phase-specific raw evidence artifacts a v2 descriptor binds. */
export const VTK10_CANONICAL_RAW_EVIDENCE_PHASES = [
	"adapter",
	"theorems:model",
	"theorems:spec",
	"theorems:census",
	"l1",
	"l2",
	"l3",
	"adverse",
	"source-binding",
	"build-1",
	"build-2",
	"loader-correspondence",
] as const;

/** Every ACT-owned raw evidence artifact must live under this committed prefix. */
export const VTK10_CANONICAL_RAW_EVIDENCE_ROOT_PREFIX = ".factory/evidence/";

function normalizeSourceDirectory(declared: string): string {
	let normalized = declared.replace(/\\/g, "/").trim();
	while (normalized.startsWith("./")) normalized = normalized.slice(2);
	normalized = normalized.replace(/\/+$/, "");
	return normalized;
}

/**
 * Derive the EXACT required Elm source membership from the committed `elm.json`
 * and the committed tree listing. Returns `null` when the membership cannot be
 * established — a resolution failure must refuse, never silently shrink the set.
 */
export function deriveElmSourceMembership(input: {
	readonly elmJsonText: string | null;
	readonly listBlobPaths: ((prefix: string) => readonly string[] | null) | null;
	readonly projectRoot?: string;
}): string[] | null {
	if (input.elmJsonText === null || input.listBlobPaths === null) return null;
	const projectRoot = input.projectRoot ?? VTK10_ELM_PROJECT_ROOT;
	let parsed: unknown;
	try {
		parsed = JSON.parse(input.elmJsonText);
	} catch {
		return null;
	}
	if (typeof parsed !== "object" || parsed === null) return null;
	const declared = (parsed as Record<string, unknown>)["source-directories"];
	if (!Array.isArray(declared) || declared.length === 0) return null;
	const directories = declared
		.filter((entry): entry is string => typeof entry === "string")
		.map(normalizeSourceDirectory)
		.filter((entry) => entry.length > 0 && entry !== ".");
	if (directories.length === 0) return null;
	const members = new Set<string>();
	for (const directory of directories) {
		const prefix = `${projectRoot}/${directory}/`;
		const listed = input.listBlobPaths(prefix);
		if (listed === null) return null;
		for (const path of listed) {
			if (path.startsWith(prefix) && path.endsWith(".elm")) members.add(path);
		}
	}
	return [...members].sort();
}

/** Every required BUILD input path for a subject, including dynamic Elm membership. */
export function requiredBuildInputPaths(elmSourceMembership: readonly string[] | null): string[] | null {
	if (elmSourceMembership === null) return null;
	const paths = new Set<string>(VTK10_CANONICAL_BUILD_INPUTS.map((r) => r.path));
	for (const member of elmSourceMembership) paths.add(member);
	return [...paths].sort();
}

/** Exact proof/consumer closure paths (static roster). */
export function proofConsumerInputPaths(): string[] {
	return VTK10_CANONICAL_PROOF_CONSUMER_INPUTS.map((r) => r.path).sort();
}

/** sha256 of raw evidence text (candidate validation). */
export function sha256Hex(data: Buffer | string): string {
	return createHash("sha256").update(data).digest("hex");
}

/** An INDEPENDENT observation of the evaluated execution subject. */
export interface CanonicalArtifactObservation {
	readonly subjectCommit: string | null;
	readonly subjectTree: string | null;
	readonly readCommittedSha256: (path: string) => string | null;
	readonly elmSourceMembership: readonly string[] | null;
	readonly committedCommitment: {
		readonly text: string;
		readonly commitment: ExternalDependencyCommitment | null;
		readonly setFingerprint: string | null;
		readonly reasons: readonly { readonly code: string; readonly detail?: string }[];
	} | null;
	readonly elmJsonText: string | null;
	readonly selectedIndexEntry: {
		readonly qualifiedSubjectCommit: string | null;
		readonly qualifiedSubjectTree: string | null;
	} | null;
	readonly readEvidenceSha256: (path: string) => string | null;
}

/** A snapshot view sufficient to build an independent observation. */
export interface ObservationSnapshotView {
	readonly commit: string | null;
	readonly tree: string | null;
	read(path: string): { readonly objectType: string; readonly sha256: string | null };
	readText(path: string): string | null;
	listBlobPaths?(prefix: string): readonly string[] | null;
}

export function buildCanonicalObservation(
	snapshot: ObservationSnapshotView,
	options: {
		readonly selectedIndexEntry?: CanonicalArtifactObservation["selectedIndexEntry"];
		readonly evidenceTexts?: Readonly<Record<string, string>> | null;
		/**
		 * ACT-CLINEMM-VTK-CQ-05-C5 — PUBLICATION EVIDENCE SNAPSHOT. The committed
		 * raw-evidence bytes live in the publication/evaluated snapshot, which may be
		 * a LATER evidence-only commit than the immutable EXECUTION snapshot the
		 * descriptor binds. `snapshot` supplies the execution-binding reads (subject
		 * commit/tree, required-input closure, Elm membership, dependency commitment,
		 * elm.json); `evidenceSnapshot` (default: same) supplies raw-evidence reads.
		 */
		readonly evidenceSnapshot?: ObservationSnapshotView;
	} = {},
): CanonicalArtifactObservation {
	const committedSha = (path: string): string | null => {
		const entry = snapshot.read(path);
		return entry.objectType === "blob" ? entry.sha256 : null;
	};
	const evidenceView = options.evidenceSnapshot ?? snapshot;
	const evidenceCommittedSha = (path: string): string | null => {
		const entry = evidenceView.read(path);
		return entry.objectType === "blob" ? entry.sha256 : null;
	};
	const list = typeof snapshot.listBlobPaths === "function" ? (p: string) => snapshot.listBlobPaths?.(p) ?? null : null;
	const elmJsonText = snapshot.readText(`${VTK10_ELM_PROJECT_ROOT}/elm.json`);
	const elmSourceMembership = deriveElmSourceMembership({ elmJsonText, listBlobPaths: list });
	const commitmentText = snapshot.readText(ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH);
	let committedCommitment: CanonicalArtifactObservation["committedCommitment"] = null;
	if (commitmentText !== null) {
		const parsed = parseExternalDependencyCommitment(commitmentText);
		committedCommitment = {
			text: commitmentText,
			commitment: parsed.commitment,
			setFingerprint: parsed.setFingerprint,
			reasons: parsed.reasons,
		};
	}
	const evidenceTexts = options.evidenceTexts ?? null;
	return {
		subjectCommit: snapshot.commit,
		subjectTree: snapshot.tree,
		readCommittedSha256: committedSha,
		elmSourceMembership,
		committedCommitment,
		elmJsonText,
		selectedIndexEntry: options.selectedIndexEntry ?? null,
		readEvidenceSha256: (path: string): string | null => {
			if (evidenceTexts !== null) {
				const text = evidenceTexts[path];
				if (typeof text === "string") return sha256Hex(text);
			}
			return evidenceCommittedSha(path);
		},
	};
}
