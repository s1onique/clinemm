/**
 * ACT-CLINEMM-CQ-06-C1 — CANONICAL PROOF-COVERAGE CENSUS GUARD.
 *
 * WHY IT EXISTS. The parent recon proved a disconnect: proof families added by
 * the recent ACT-local campaigns are verified ONLY by ACT-local scripts, are not
 * referenced by the gate roster, and have no CQ registration — so a new
 * authoritative Dafny contract could enter the qualifying source unnoticed, and
 * nothing refused it. This module is the smallest fail-closed guard over that
 * seam. It checks COMPLETENESS (accounting), never theorem validity, and has no
 * runtime coupling.
 *
 * ONE AUTHORITATIVE DERIVATION, NO SECOND REGISTRY. The roster is DERIVED, not
 * hand-copied: discovery enumerates the revision-tracked `.dfy` population from
 * the evaluated snapshot; the CQ enrollment edge is read from the incumbent
 * registration authority (`buildRegistrations()`); the gate edge is read from
 * the roster those registrations already enumerate.
 *
 * ROLES. Classification is structural and evidence-backed:
 *   NEGATIVE_CONTROL   `verification/mutants/**.dfy` — designated adverse
 *                      fixture, required in its own role and NEVER counted as
 *                      positive coverage.
 *   FROZEN_HISTORICAL  `.factory/evidence/**`, `.factory/acts/**` — sealed
 *                      evidence copies, conserved, never active coverage.
 *   ACTIVE_MODEL       root-level `verification/**.dfy` — must be covered.
 *   UNCLASSIFIED       anything else — fail closed.
 */
import { buildRegistrations, type Registration } from "./registrations.ts";

/** Canonical proof tree (revision-tracked). */
export const CANONICAL_PROOF_ROOT = "tools/formal-verification/verification";
export const DESIGNATED_MUTANT_ROOT = `${CANONICAL_PROOF_ROOT}/mutants`;
export const ARCHIVE_ROOTS = [".factory/evidence", ".factory/acts"] as const;

export type ProofRole =
	| "ACTIVE_MODEL"
	| "NEGATIVE_CONTROL"
	| "FROZEN_HISTORICAL"
	| "UNCLASSIFIED";

export interface ProofPathClassification {
	readonly path: string;
	readonly role: ProofRole;
	/** Stable family identity (basename token before the first `.`); null when none. */
	readonly familyId: string | null;
	readonly reason: string;
}

/** Minimal read-only seam the guard needs; satisfied by GitSnapshot/FixtureSnapshot. */
export interface ProofCoverageSnapshot {
	readonly listBlobPaths?: (prefix: string) => readonly string[] | null;
	readonly readText: (path: string) => string | null;
}

export interface ProofCoverageGap {
	readonly code: string;
	readonly detail: string;
}

export interface ProofCoverageResult {
	readonly ok: boolean;
	readonly population: {
		readonly trackedDfy: number;
		readonly byRole: Readonly<Record<ProofRole, number>>;
	};
	readonly classifications: readonly ProofPathClassification[];
	/** Active paths whose role could not be established. */
	readonly unclassified: readonly string[];
	/** Active paths with no executable verification route (referrer). */
	readonly unroutedActive: readonly string[];
	/** Active paths with no incumbent CQ subject/scope edge. */
	readonly unenrolledActive: readonly string[];
	readonly duplicateFamilyIds: readonly string[];
	readonly gaps: readonly ProofCoverageGap[];
}

/**
 * Stable family identity for an active proof: the basename token before the
 * first `.` (`aa0521c1.correspondence-harness.dfy` → `aa0521c1`). A family is an
 * accounting identity only; it never asserts theorem validity.
 */
export function deriveFamilyId(path: string): string | null {
	const base = path.split("/").pop() ?? path;
	const token = base.split(".")[0] ?? "";
	return token.length === 0 ? null : token;
}

/**
 * Structural role classification. Order matters: the designated mutant root is
 * checked BEFORE the canonical root so a mutant can never be reclassified as an
 * active model by a naming change inside the canonical tree.
 */
export function classifyProofPath(path: string): ProofPathClassification {
	if (!path.endsWith(".dfy")) {
		return {
			path,
			role: "UNCLASSIFIED",
			familyId: null,
			reason: "not a .dfy proof input",
		};
	}
	if (path.startsWith(`${DESIGNATED_MUTANT_ROOT}/`)) {
		return {
			path,
			role: "NEGATIVE_CONTROL",
			familyId: deriveFamilyId(path),
			reason:
				"designated adverse fixture under the mutant root (required in its own role, never positive coverage)",
		};
	}
	for (const archive of ARCHIVE_ROOTS) {
		if (path.startsWith(`${archive}/`)) {
			return {
				path,
				role: "FROZEN_HISTORICAL",
				familyId: deriveFamilyId(path),
				reason:
					"sealed historical evidence copy (conserved, never active positive coverage)",
			};
		}
	}
	if (path.startsWith(`${CANONICAL_PROOF_ROOT}/`)) {
		return {
			path,
			role: "ACTIVE_MODEL",
			familyId: deriveFamilyId(path),
			reason:
				"revision-tracked canonical proof input outside the designated mutant root",
		};
	}
	return {
		path,
		role: "UNCLASSIFIED",
		familyId: deriveFamilyId(path),
		reason:
			"revision-tracked .dfy outside every known proof root — it must be classified explicitly",
	};
}

/**
 * Enumerate the revision-tracked `.dfy` population from the evaluated snapshot.
 *
 * Discovery enumerates the WHOLE tracked tree first (`.` prefix), because a
 * proof added OUTSIDE the canonical root is exactly the omission this guard
 * exists to refuse — walking only the known roots would make a stray proof
 * invisible rather than UNCLASSIFIED. It falls back to the known roots only when
 * a whole-tree listing is unavailable. A null listing (history unavailable) is
 * NOT an empty population — it is a refusal (`POPULATION_UNOBSERVABLE`).
 */
export function discoverTrackedProofPaths(
	snapshot: ProofCoverageSnapshot,
): readonly string[] | null {
	if (typeof snapshot.listBlobPaths !== "function") return null;
	const whole = snapshot.listBlobPaths(".");
	if (whole !== null) return whole.filter((p) => p.endsWith(".dfy")).sort();
	const prefixes = [CANONICAL_PROOF_ROOT, ...ARCHIVE_ROOTS];
	const out = new Set<string>();
	for (const prefix of prefixes) {
		const listed = snapshot.listBlobPaths(prefix);
		if (listed === null) return null;
		for (const p of listed) if (p.endsWith(".dfy")) out.add(p);
	}
	return [...out].sort();
}

/**
 * Index the tracked text population by the proof basenames it references. This
 * is the EXECUTABLE-ROUTE edge: a canonical proof with no referrer anywhere in
 * the tracked tree has no verification route and is a gap.
 */
export function buildReferrerIndex(
	snapshot: ProofCoverageSnapshot,
	referencingPaths: readonly string[],
	proofPaths: readonly string[],
): Map<string, Set<string>> {
	const basenames = new Map<string, string[]>();
	for (const p of proofPaths) {
		const base = p.split("/").pop() as string;
		const list = basenames.get(base) ?? [];
		list.push(p);
		basenames.set(base, list);
	}
	const index = new Map<string, Set<string>>();
	for (const p of proofPaths) index.set(p, new Set());
	for (const ref of referencingPaths) {
		const text = snapshot.readText(ref);
		if (text === null) continue;
		for (const [base, owners] of basenames) {
			if (!text.includes(base)) continue;
			for (const owner of owners) if (owner !== ref) index.get(owner)?.add(ref);
		}
	}
	return index;
}

/** CQ enrollment edge derived from the INCUMBENT registration authority. */
export function deriveCqCoverage(
	registrations: readonly Registration[],
): Map<string, Set<string>> {
	const covered = new Map<string, Set<string>>();
	for (const reg of registrations) {
		if (reg.binding === null || reg.binding.kind === "none") continue;
		if (reg.declaredScope === null) continue;
		const inputs =
			reg.binding.kind === "sha256-manifest"
				? []
				: "requiredInputs" in reg.binding
					? reg.binding.requiredInputs.map((r) => r.path)
					: [];
		for (const p of inputs) {
			if (!p.endsWith(".dfy")) continue;
			const set = covered.get(p) ?? new Set<string>();
			set.add(reg.subjectId);
			covered.set(p, set);
		}
	}
	return covered;
}

export interface EvaluateProofCoverageInput {
	readonly snapshot: ProofCoverageSnapshot;
	/** Tracked non-proof text paths scanned for executable-route references. */
	readonly referencingPaths: readonly string[];
	readonly registrations?: readonly Registration[];
}

const ZERO_ROLES: Readonly<Record<ProofRole, number>> = {
	ACTIVE_MODEL: 0,
	NEGATIVE_CONTROL: 0,
	FROZEN_HISTORICAL: 0,
	UNCLASSIFIED: 0,
};

function refusal(code: string, detail: string): ProofCoverageResult {
	return {
		ok: false,
		population: { trackedDfy: 0, byRole: ZERO_ROLES },
		classifications: [],
		unclassified: [],
		unroutedActive: [],
		unenrolledActive: [],
		duplicateFamilyIds: [],
		gaps: [{ code, detail }],
	};
}

/**
 * Evaluate coverage. FAIL-CLOSED at every seam:
 *  - an unobservable listing is a refusal, never an empty population;
 *  - an empty population can never pass;
 *  - a tracked `.dfy` outside every known root is UNCLASSIFIED (a new canonical
 *    proof cannot enter the qualifying source unnoticed);
 *  - an active proof with no executable route (referrer) is PROOF_ROUTE_MISSING;
 *  - an active proof with no incumbent CQ subject/scope is CQ_ENROLLMENT_MISSING.
 */
export function evaluateProofCoverage(
	input: EvaluateProofCoverageInput,
): ProofCoverageResult {
	const tracked = discoverTrackedProofPaths(input.snapshot);
	if (tracked === null)
		return refusal(
			"POPULATION_UNOBSERVABLE",
			"the revision-tracked proof population could not be listed",
		);
	if (tracked.length === 0)
		return refusal(
			"POPULATION_EMPTY",
			"an empty proof population can never pass",
		);

	const gaps: ProofCoverageGap[] = [];
	const classifications = tracked.map((p) => classifyProofPath(p));
	const byRole: Record<ProofRole, number> = { ...ZERO_ROLES };
	for (const c of classifications) byRole[c.role] += 1;

	if (byRole.ACTIVE_MODEL === 0) {
		gaps.push({
			code: "NO_ACTIVE_PROOF_POPULATION",
			detail: "no active proof model exists to qualify",
		});
	}
	const unclassified = classifications
		.filter((c) => c.role === "UNCLASSIFIED")
		.map((c) => c.path);
	for (const p of unclassified)
		gaps.push({ code: "PROOF_INPUT_UNCLASSIFIED", detail: p });

	const activePaths = classifications
		.filter((c) => c.role === "ACTIVE_MODEL")
		.map((c) => c.path);
	const referrers = buildReferrerIndex(
		input.snapshot,
		input.referencingPaths,
		activePaths,
	);
	const unroutedActive = activePaths.filter(
		(p) => (referrers.get(p)?.size ?? 0) === 0,
	);
	for (const p of unroutedActive)
		gaps.push({ code: "PROOF_ROUTE_MISSING", detail: p });

	const registrations = input.registrations ?? buildRegistrations();
	const cqCoverage = deriveCqCoverage(registrations);
	const unenrolledActive = activePaths.filter(
		(p) => (cqCoverage.get(p)?.size ?? 0) === 0,
	);
	for (const p of unenrolledActive)
		gaps.push({ code: "CQ_ENROLLMENT_MISSING", detail: p });

	// Family identity uniqueness over the ACTIVE population: two paths sharing a
	// family token are reported as aliases, never silently counted twice.
	const familyCounts = new Map<string, number>();
	for (const p of activePaths) {
		const fam = deriveFamilyId(p);
		if (fam === null) continue;
		familyCounts.set(fam, (familyCounts.get(fam) ?? 0) + 1);
	}
	const duplicateFamilyIds = [...familyCounts.entries()]
		.filter(([, n]) => n > 1)
		.map(([f]) => f);

	return {
		ok: gaps.length === 0,
		population: { trackedDfy: tracked.length, byRole },
		classifications,
		unclassified,
		unroutedActive,
		unenrolledActive,
		duplicateFamilyIds,
		gaps,
	};
}
