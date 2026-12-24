/**
 * ACT-CLINEMM-CQ-06-C1 / C2 — CANONICAL PROOF-COVERAGE CENSUS GUARD.
 *
 * WHY IT EXISTS. The parent recon proved a disconnect: proof families added by
 * the recent ACT-local campaigns are verified ONLY by ACT-local scripts, are not
 * referenced by the gate roster, and have no CQ registration — so a new
 * authoritative Dafny contract could enter the qualifying source unnoticed, and
 * nothing refused it. This module is the smallest fail-closed guard over that
 * seam. It checks COMPLETENESS (accounting), never theorem validity, and has no
 * runtime coupling.
 *
 * C2 CORRECTION (promotion-blocking false greens on the C1 seam):
 *   CG-RED-01  a documentation mention + fabricated binding metadata no longer
 *              satisfies the executable route edge. The edge is derived ONLY from
 *              a SUPPORTED incumbent route (exact gate selector, required phase
 *              roster, exact declared scope) — never from a text substring scan.
 *   CG-RED-02  a whole-revision census that cannot be established is a typed
 *              POPULATION_UNOBSERVABLE refusal. The known-root fallback is a
 *              DIAGNOSTIC only and can never produce a passing verdict.
 *   CG-RED-03  a tracked `.dfy` consumed by a supported route takes precedence
 *              over archive-path classification, even under `.factory/evidence/`
 *              or `.factory/acts/`; an archived mutant consumed by a required
 *              campaign stays a designated NEGATIVE_CONTROL. Consumed inputs
 *              contribute their exact bytes (sha256) to the consuming scope.
 *   CG-RED-04  family identity comes from the DECLARED owner/scope/phase of the
 *              consuming registration, never from a basename token. A path
 *              consumed by two different declared scopes is ambiguous and
 *              refused (`CONSUMING_SCOPE_AMBIGUOUS`).
 *
 * ONE AUTHORITATIVE DERIVATION, NO SECOND REGISTRY. Discovery enumerates the
 * revision-tracked `.dfy` population from the evaluated snapshot; the route edge
 * is derived from the incumbent registration authority (`buildRegistrations()`)
 * intersected with the incumbent gate roster (`KERNELS` / `OVERLAYS`).
 */
import { createHash } from "node:crypto";
import { KERNELS, OVERLAYS } from "../gate/kernels.ts";
import {
	ESPC02_CANONICAL_SCOPE,
	ESPC02_COMPOSED_REQUIRED_INPUTS,
	ESPC02_REQUIRED_PHASE_SCOPES,
	buildRegistrations,
	type EspcComposedProofReceiptBinding,
	type Registration,
} from "./registrations.ts";
import { ESPC02_COMPOSED_BINDING_KIND } from "./espc02.composed.receipt.ts";
import { supportedRouteRoster } from "./selective-requalify.ts";

/** Canonical proof tree (revision-tracked). */
export const CANONICAL_PROOF_ROOT = "tools/formal-verification/verification";
export const DESIGNATED_MUTANT_ROOT = `${CANONICAL_PROOF_ROOT}/mutants`;
export const ARCHIVE_ROOTS = [".factory/evidence", ".factory/acts"] as const;

export type ProofRole =
	| "ACTIVE_MODEL"
	| "ACTIVE_SUPPORT"
	| "NEGATIVE_CONTROL"
	| "FROZEN_HISTORICAL"
	| "UNCLASSIFIED";

export interface ProofPathClassification {
	readonly path: string;
	readonly role: ProofRole;
	/**
	 * Declared family of the CONSUMING registration (`VTK-02`, `ESPC-02`); null
	 * when no supported route consumes the input. Never a basename token.
	 */
	readonly familyId: string | null;
	/** Exact declared scope of the consuming route; null when unconsumed. */
	readonly declaredScope: string | null;
	/** Registered subject ids that consume the input through a supported route. */
	readonly consumedBy: readonly string[];
	/** Exact-bytes digest of a consumed input (never null when consumed). */
	readonly inputDigest: string | null;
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

/** A route that incumbent authority actually supports for execution. */
export interface SupportedRoute {
	readonly subjectId: string;
	readonly family: string;
	readonly declaredScope: string;
	readonly selectorKind: "kernel" | "gate-target" | "canonical-artifact" | "composed-proof";
	readonly selectorValue: string;
	/** Required phase roster (non-empty by construction). */
	readonly requiredPhases: readonly string[];
	readonly proofInputs: readonly { readonly path: string; readonly role: string }[];
}

export interface RefusedRoute {
	readonly subjectId: string;
	readonly reason: string;
}

export interface RouteAuthority {
	readonly supported: readonly SupportedRoute[];
	readonly refused: readonly RefusedRoute[];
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
	/**
	 * Canonical-root paths with no SUPPORTED executable route (diagnostic of the
	 * incumbent route authority — never a text-reference count).
	 */
	readonly unroutedActive: readonly string[];
	/** Active paths with no supported CQ subject/scope edge. */
	readonly unenrolledActive: readonly string[];
	/** Consumed inputs by declared scope (the exact-bytes scope closure). */
	readonly consumingScopes: Readonly<Record<string, readonly string[]>>;
	/** Out-of-cohort diagnostics: unconsumed canonical paths, marked PENDING. */
	readonly pendingOutOfCohort: readonly string[];
	readonly routeAuthority: RouteAuthority;
	readonly gaps: readonly ProofCoverageGap[];
}

/**
 * Stable family token used ONLY as a display diagnostic for an UNCONSUMED path.
 * It is never an authoritative family identity and never satisfies a coverage
 * edge (see C2 CG-RED-04).
 */
export function deriveFamilyId(path: string): string | null {
	const base = path.split("/").pop() ?? path;
	const token = base.split(".")[0] ?? "";
	return token.length === 0 ? null : token;
}

function isDfy(path: string): boolean {
	return path.endsWith(".dfy");
}

function sha256Hex(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex");
}

/** Roles that mark a designated adverse control rather than positive coverage. */
function isAdverseRole(role: string): boolean {
	return /mutant|adverse|negative/i.test(role);
}

/**
 * G-C2-06 — roles that confer OWNERSHIP of a proof input (positive model or
 * designated adverse control). Shared SUPPORT roles (`gate-harness`, `support`,
 * `overlay`, `lockfile`, `runner`, `frozen-contract`, `production-source`,
 * `binding-file`, `proof-spec`, `proof-census`) are legitimately shared across
 * scopes and are never an alias or contradictory ownership.
 */
function isOwnershipRole(role: string): boolean {
	if (/harness|support/i.test(role)) return false;
	return /model|mutant|adverse|negative/i.test(role);
}

interface ConsumptionEdge {
	readonly subjectId: string;
	readonly family: string;
	readonly declaredScope: string;
	readonly role: string;
}

/**
 * Derive the EXECUTABLE route authority from the incumbent registration
 * authority intersected with the incumbent gate roster. A registration whose
 * declared scope, selector, required phase roster or required-input closure is
 * missing/mismatched is REFUSED (reported, never silently dropped).
 */
export function deriveRouteAuthority(
	registrations: readonly Registration[] = buildRegistrations(),
): RouteAuthority {
	const supported: SupportedRoute[] = [];
	const refused: RefusedRoute[] = [];
	// ACT-CLINEMM-CQ-06-C2-C2-C1 G-C2-08: the derivation is INTERSECTED with the
	// actual selective executable roster (`supportedRouteRoster`) so the guard
	// can never support a subject the incumbent executable route authority does
	// not admit. There is exactly ONE roster implementation; drift between the
	// guard and the executable roster is refused here and conserved by test.
	const roster = supportedRouteRoster(registrations);
	const rosterKeys = new Set(
		roster.map((r) => `${r.subjectId}::${r.selectorKind}::${r.selectorValue}`),
	);
	const inRoster = (subjectId: string, selectorKind: SupportedRoute["selectorKind"], selectorValue: string): boolean =>
		rosterKeys.has(`${subjectId}::${selectorKind}::${selectorValue}`);

	for (const reg of registrations) {
		const binding = reg.binding;
		if (binding === null) {
			refused.push({ subjectId: reg.subjectId, reason: "no binding declared" });
			continue;
		}
		if (binding.kind === "none") {
			refused.push({ subjectId: reg.subjectId, reason: "unbound registration (binding: none)" });
			continue;
		}
		if (binding.kind === "sha256-manifest") {
			refused.push({
				subjectId: reg.subjectId,
				reason: "manifest-only registration never establishes an executable route",
			});
			continue;
		}
		if (reg.declaredScope === null || reg.declaredScope.trim() === "") {
			refused.push({ subjectId: reg.subjectId, reason: "declared scope is missing" });
			continue;
		}

		if (binding.kind === "gate-canonical-receipt-json") {
			if (reg.kind !== "GATE_KERNEL") {
				refused.push({ subjectId: reg.subjectId, reason: "canonical receipt binding on a non-kernel subject" });
				continue;
			}
			const prefix = "vtk-kernel.";
			if (!reg.subjectId.startsWith(prefix)) {
				refused.push({ subjectId: reg.subjectId, reason: "kernel subject id has no vtk-kernel selector" });
				continue;
			}
			const kernelId = reg.subjectId.slice(prefix.length);
			const kernel = KERNELS.find((k) => k.kernelId === kernelId);
			if (kernel === undefined) {
				refused.push({ subjectId: reg.subjectId, reason: `no incumbent gate kernel selector '${kernelId}'` });
				continue;
			}
			if (kernel.scope !== reg.declaredScope) {
				refused.push({
					subjectId: reg.subjectId,
					reason: `declared scope ${reg.declaredScope} != gate kernel scope ${kernel.scope}`,
				});
				continue;
			}
			if (binding.kernelSymbol !== kernel.symbol || binding.overlayId !== kernel.overlay) {
				refused.push({ subjectId: reg.subjectId, reason: "binding selector disagrees with the gate kernel roster" });
				continue;
			}
			if (binding.requiredScopes.length === 0 || !binding.requiredScopes.includes(binding.primaryScope)) {
				refused.push({
					subjectId: reg.subjectId,
					reason: "required phase roster is empty or excludes the primary scope",
				});
				continue;
			}
			const overlay = OVERLAYS.find((o) => o.id === kernel.overlay);
			if (overlay === undefined) {
				refused.push({ subjectId: reg.subjectId, reason: "gate kernel overlay is absent from the incumbent roster" });
				continue;
			}
			const proofInputs = binding.requiredInputs
				.map((i) => ({ path: i.path, role: i.role }))
				.concat(isDfy(overlay.harness) ? [{ path: overlay.harness, role: "gate-harness" }] : []);
			if (!inRoster(reg.subjectId, "kernel", kernelId)) {
				refused.push({
					subjectId: reg.subjectId,
					reason: "kernel route is not in the supported selective executable roster (incomplete registered required-input closure)",
				});
				continue;
			}
			supported.push({
				subjectId: reg.subjectId,
				family: reg.family,
				declaredScope: reg.declaredScope,
				selectorKind: "kernel",
				selectorValue: kernelId,
				requiredPhases: [...binding.requiredScopes],
				proofInputs,
			});
			continue;
		}

		if (binding.kind === "gate-target-receipt-text") {
			// G-C2-08: a legacy gate-target receipt-text registration is NOT a
			// supported complete CQ acceptance format solely because it references
			// a Dafny proof path. It never appears in the selective executable
			// roster, so it is refused (pending unsupported CQ route, not enrolled).
			refused.push({
				subjectId: reg.subjectId,
				reason:
					"legacy gate-target receipt-text is not a supported selective executable CQ route (target receipt text never records the load-bearing toolchain identity)",
			});
			continue;
		}

		// ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1-C1 — composed-proof projection. The
		// incumbent ESPC registration contributes its exact declared scope, the
		// nine fixed stages + derived final and the complete whole-file input
		// closure; it is supported ONLY when the executable roster admits it and
		// the closure equals the imported campaign roster EXACTLY.
		if (binding.kind === ESPC02_COMPOSED_BINDING_KIND) {
			const espc = binding as EspcComposedProofReceiptBinding;
			if (espc.qualificationScope !== reg.declaredScope) {
				refused.push({
					subjectId: reg.subjectId,
					reason: "composed-proof qualification scope disagrees with the declared scope",
				});
				continue;
			}
			if (reg.declaredScope !== ESPC02_CANONICAL_SCOPE) {
				refused.push({
					subjectId: reg.subjectId,
					reason: "composed-proof declared scope is not the incumbent ESPC declared scope",
				});
				continue;
			}
			if (
				espc.requiredScopes.length !== ESPC02_REQUIRED_PHASE_SCOPES.length ||
				!ESPC02_REQUIRED_PHASE_SCOPES.every((s) => espc.requiredScopes.includes(s))
			) {
				refused.push({
					subjectId: reg.subjectId,
					reason: "composed-proof required phase roster is not the exact nine-stage + derived-final set",
				});
				continue;
			}
			if (espc.requiredInputs.length !== ESPC02_COMPOSED_REQUIRED_INPUTS.length) {
				refused.push({
					subjectId: reg.subjectId,
					reason: "composed-proof required-input closure is not the complete imported campaign roster",
				});
				continue;
			}
			if (!inRoster(reg.subjectId, "composed-proof", reg.subjectId)) {
				refused.push({
					subjectId: reg.subjectId,
					reason: "composed-proof route is not in the supported selective executable roster",
				});
				continue;
			}
			supported.push({
				subjectId: reg.subjectId,
				family: reg.family,
				declaredScope: reg.declaredScope,
				selectorKind: "composed-proof",
				selectorValue: reg.subjectId,
				requiredPhases: [...espc.requiredScopes],
				proofInputs: espc.requiredInputs.map((i) => ({ path: i.path, role: i.role })),
			});
			continue;
		}

		// canonical-compiled-artifact
		if (binding.qualificationScope !== reg.declaredScope) {
			refused.push({
				subjectId: reg.subjectId,
				reason: "canonical qualification scope disagrees with the declared scope",
			});
			continue;
		}
		if (binding.requiredScopes.length === 0) {
			refused.push({ subjectId: reg.subjectId, reason: "canonical required phase roster is empty" });
			continue;
		}
		if (binding.requiredInputs.length === 0) {
			refused.push({ subjectId: reg.subjectId, reason: "canonical required-input closure is empty" });
			continue;
		}
		if (!inRoster(reg.subjectId, "canonical-artifact", reg.subjectId)) {
			refused.push({
				subjectId: reg.subjectId,
				reason: "canonical-artifact route is not in the supported selective executable roster",
			});
			continue;
		}
		supported.push({
			subjectId: reg.subjectId,
			family: reg.family,
			declaredScope: reg.declaredScope,
			selectorKind: "canonical-artifact",
			selectorValue: reg.subjectId,
			requiredPhases: [...binding.requiredScopes],
			proofInputs: binding.requiredInputs.map((i) => ({ path: i.path, role: i.role })),
		});
	}

	return { supported, refused };
}

function buildConsumptionIndex(authority: RouteAuthority): Map<string, ConsumptionEdge[]> {
	const index = new Map<string, ConsumptionEdge[]>();
	for (const route of authority.supported) {
		for (const input of route.proofInputs) {
			if (!isDfy(input.path)) continue;
			const list = index.get(input.path) ?? [];
			list.push({
				subjectId: route.subjectId,
				family: route.family,
				declaredScope: route.declaredScope,
				role: input.role,
			});
			index.set(input.path, list);
		}
	}
	return index;
}

/**
 * Structural role classification, WITH consumed-by-route precedence over the
 * archive-path classification (C2 CG-RED-03).
 *
 * Order:
 *  1. `consumedBy` (a SUPPORTED route consumes the input) — positive model
 *     unless the consuming input role is a designated adverse role.
 *  2. designated mutant root under the canonical tree — NEGATIVE_CONTROL.
 *  3. archive roots — FROZEN_HISTORICAL (conserved, never coverage).
 *  4. canonical root — ACTIVE_MODEL.
 *  5. anything else — UNCLASSIFIED (fail closed).
 */
export function classifyProofPath(
	path: string,
	consumedBy: readonly ConsumptionEdge[] = [],
	inputDigest: string | null = null,
): ProofPathClassification {
	if (!isDfy(path)) {
		return {
			path,
			role: "UNCLASSIFIED",
			familyId: null,
			declaredScope: null,
			consumedBy: [],
			inputDigest: null,
			reason: "not a .dfy proof input",
		};
	}
	if (consumedBy.length > 0) {
		const first = consumedBy[0] as ConsumptionEdge;
		const facts = {
			path,
			familyId: first.family,
			declaredScope: first.declaredScope,
			consumedBy: [...new Set(consumedBy.map((c) => c.subjectId))],
			inputDigest,
		};
		if (consumedBy.some((c) => isAdverseRole(c.role))) {
			return {
				...facts,
				role: "NEGATIVE_CONTROL",
				reason: "designated adverse control consumed by a supported route (never positive coverage)",
			};
		}
		return {
			...facts,
			role: "ACTIVE_MODEL",
			reason: `consumed by a supported route for scope ${first.declaredScope} (exact bytes bound)`,
		};
	}
	if (path.startsWith(`${DESIGNATED_MUTANT_ROOT}/`)) {
		return {
			path,
			role: "NEGATIVE_CONTROL",
			familyId: deriveFamilyId(path),
			declaredScope: null,
			consumedBy: [],
			inputDigest: null,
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
				declaredScope: null,
				consumedBy: [],
				inputDigest: null,
				reason:
					"sealed historical evidence copy NOT consumed by any supported route (conserved, never coverage)",
			};
		}
	}
	if (path.startsWith(`${CANONICAL_PROOF_ROOT}/`)) {
		return {
			path,
			role: "ACTIVE_MODEL",
			familyId: deriveFamilyId(path),
			declaredScope: null,
			consumedBy: [],
			inputDigest: null,
			reason:
				"revision-tracked canonical proof input outside the designated mutant root, with no supported route",
		};
	}
	return {
		path,
		role: "UNCLASSIFIED",
		familyId: deriveFamilyId(path),
		declaredScope: null,
		consumedBy: [],
		inputDigest: null,
		reason:
			"revision-tracked .dfy outside every known proof root — it must be classified explicitly",
	};
}

/**
 * Enumerate the revision-tracked `.dfy` population from the evaluated snapshot.
 *
 * C2 CG-RED-02 CORRECTION: discovery is a WHOLE-REVISION census. When the
 * whole-tree listing is unavailable the census is UNOBSERVABLE (null) — the
 * known-root fallback is no longer a substitute that can produce a verdict.
 */
export function discoverTrackedProofPaths(
	snapshot: ProofCoverageSnapshot,
): readonly string[] | null {
	if (typeof snapshot.listBlobPaths !== "function") return null;
	const whole = snapshot.listBlobPaths(".");
	if (whole === null) return null;
	return whole.filter(isDfy).sort();
}

/**
 * DIAGNOSTIC ONLY: a bounded known-root listing used to report partial
 * visibility when the whole-revision census is unavailable. It never
 * contributes to a passing verdict.
 */
export function diagnosticKnownRootListing(
	snapshot: ProofCoverageSnapshot,
): readonly string[] | null {
	if (typeof snapshot.listBlobPaths !== "function") return null;
	const prefixes = [CANONICAL_PROOF_ROOT, ...ARCHIVE_ROOTS];
	const out = new Set<string>();
	for (const prefix of prefixes) {
		const listed = snapshot.listBlobPaths(prefix);
		if (listed === null) return null;
		for (const p of listed) if (isDfy(p)) out.add(p);
	}
	return [...out].sort();
}

/**
 * DIAGNOSTIC ONLY. Index tracked text by the proof basenames it mentions. A
 * text mention is NEVER executable-route authority (C2 CG-RED-01): it only
 * reports which tracked files name a proof.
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

/**
 * CQ enrollment edge derived from the INCUMBENT registration authority, limited
 * to routes the authority actually supports (a manifest-only or unbound
 * registration never satisfies the edge).
 */
export function deriveCqCoverage(
	registrations: readonly Registration[],
	authority: RouteAuthority = deriveRouteAuthority(registrations),
): Map<string, Set<string>> {
	const covered = new Map<string, Set<string>>();
	for (const route of authority.supported) {
		for (const input of route.proofInputs) {
			if (!isDfy(input.path)) continue;
			const set = covered.get(input.path) ?? new Set<string>();
			set.add(route.subjectId);
			covered.set(input.path, set);
		}
	}
	return covered;
}

export interface EvaluateProofCoverageInput {
	readonly snapshot: ProofCoverageSnapshot;
	/**
	 * DIAGNOSTIC ONLY: tracked non-proof text paths scanned for mentions. Never
	 * establishes an executable route (C2 CG-RED-01).
	 */
	readonly referencingPaths?: readonly string[];
	readonly registrations?: readonly Registration[];
}

const ZERO_ROLES: Readonly<Record<ProofRole, number>> = {
	ACTIVE_MODEL: 0,
	ACTIVE_SUPPORT: 0,
	NEGATIVE_CONTROL: 0,
	FROZEN_HISTORICAL: 0,
	UNCLASSIFIED: 0,
};

function emptyResult(
	gaps: readonly ProofCoverageGap[],
	population: { trackedDfy: number; byRole: Readonly<Record<ProofRole, number>> } = {
		trackedDfy: 0,
		byRole: ZERO_ROLES,
	},
	authority: RouteAuthority = { supported: [], refused: [] },
): ProofCoverageResult {
	return {
		ok: false,
		population,
		classifications: [],
		unclassified: [],
		unroutedActive: [],
		unenrolledActive: [],
		consumingScopes: {},
		pendingOutOfCohort: [],
		routeAuthority: authority,
		gaps,
	};
}

/**
 * Evaluate the FULL-ACTIVE-POPULATION census. FAIL-CLOSED at every seam:
 *  - a whole-revision listing that is unavailable is POPULATION_UNOBSERVABLE —
 *    a known-root fallback is reported diagnostically and never passes;
 *  - an empty population can never pass;
 *  - a tracked `.dfy` outside every known root is UNCLASSIFIED;
 *  - the route edge is the SUPPORTED incumbent route authority, never a text scan;
 *  - a path consumed by two different declared scopes is ambiguous and refused;
 *  - every canonical-root proof input must be consumed by a supported route with
 *    an exact declared scope and a non-empty required phase roster.
 */
export function evaluateProofCoverage(
	input: EvaluateProofCoverageInput,
): ProofCoverageResult {
	const authority = deriveRouteAuthority(input.registrations ?? buildRegistrations());
	const tracked = discoverTrackedProofPaths(input.snapshot);
	if (tracked === null) {
		const partial = diagnosticKnownRootListing(input.snapshot);
		return emptyResult(
			[
				{
					code: "POPULATION_UNOBSERVABLE",
					detail:
						partial === null
							? "the revision-tracked proof population could not be listed"
							: `the whole-revision proof census could not be listed; a known-root partial listing of ${partial.length} paths is diagnostic only and can never pass`,
				},
			],
			{ trackedDfy: partial?.length ?? 0, byRole: ZERO_ROLES },
			authority,
		);
	}
	if (tracked.length === 0) {
		return emptyResult(
			[{ code: "POPULATION_EMPTY", detail: "an empty proof population can never pass" }],
			undefined,
			authority,
		);
	}

	const gaps: ProofCoverageGap[] = [];
	const consumption = buildConsumptionIndex(authority);
	const classifications: ProofPathClassification[] = [];
	for (const path of tracked) {
		const consumedBy = consumption.get(path) ?? [];
		const text = consumedBy.length > 0 ? input.snapshot.readText(path) : null;
		classifications.push(
			classifyProofPath(path, consumedBy, text === null ? null : sha256Hex(text)),
		);
	}
	const byRole: Record<ProofRole, number> = { ...ZERO_ROLES };
	for (const c of classifications) byRole[c.role] += 1;

	if (byRole.ACTIVE_MODEL === 0) {
		gaps.push({
			code: "NO_ACTIVE_PROOF_POPULATION",
			detail: "no active proof model exists to qualify",
		});
	}
	for (const c of classifications) {
		if (c.role === "UNCLASSIFIED") {
			gaps.push({ code: "PROOF_INPUT_UNCLASSIFIED", detail: c.path });
		}
	}

	// Consuming-scope closure: exact declared scope -> exact byte-bound inputs.
	const scopeInputs = new Map<string, Set<string>>();
	for (const route of authority.supported) {
		for (const p of route.proofInputs) {
			if (!isDfy(p.path)) continue;
			const set = scopeInputs.get(route.declaredScope) ?? new Set<string>();
			set.add(p.path);
			scopeInputs.set(route.declaredScope, set);
		}
	}
	for (const [path, edges] of consumption) {
		// G-C2-06: legitimate shared SUPPORT across scopes (e.g. a single
		// gate-harness consumed by two kernels) is NOT an alias or contradictory
		// ownership. Only a POSITIVE/ADVERSE model owned by more than one declared
		// scope is an ownership conflict.
		const ownership = edges.filter((e) => isOwnershipRole(e.role));
		const scopes = new Set(ownership.map((e) => e.declaredScope));
		if (scopes.size > 1) {
			gaps.push({
				code: "CONSUMING_SCOPE_AMBIGUOUS",
				detail: `${path}:${[...scopes].sort().join("|")}`,
			});
		}
	}

	const trackedSet = new Set(tracked);
	for (const route of authority.supported) {
		for (const p of route.proofInputs) {
			if (!isDfy(p.path)) continue;
			if (!trackedSet.has(p.path)) {
				gaps.push({ code: "ROUTE_INPUT_ABSENT", detail: `${route.subjectId}:${p.path}` });
			}
		}
	}

	const activePaths = classifications
		.filter((c) => c.role === "ACTIVE_MODEL")
		.map((c) => c.path);
	const unroutedActive = activePaths.filter((p) => (consumption.get(p)?.length ?? 0) === 0);
	for (const p of unroutedActive) {
		gaps.push({ code: "PROOF_ROUTE_MISSING", detail: p });
	}
	const unenrolledActive = classifications
		.filter((c) => c.role === "ACTIVE_MODEL" && c.consumedBy.length === 0)
		.map((c) => c.path);
	for (const p of unenrolledActive) {
		gaps.push({ code: "CQ_ENROLLMENT_MISSING", detail: p });
	}
	for (const r of authority.refused) {
		gaps.push({ code: "ROUTE_UNSUPPORTED", detail: `${r.subjectId}:${r.reason}` });
	}

	const consumingScopes: Record<string, readonly string[]> = {};
	for (const [scope, set] of [...scopeInputs.entries()].sort(([a], [b]) => a.localeCompare(b))) {
		consumingScopes[scope] = [...set].sort();
	}

	return {
		ok: gaps.length === 0,
		population: { trackedDfy: tracked.length, byRole },
		classifications,
		unclassified: classifications.filter((c) => c.role === "UNCLASSIFIED").map((c) => c.path),
		unroutedActive,
		unenrolledActive,
		consumingScopes,
		pendingOutOfCohort: unenrolledActive,
		routeAuthority: authority,
		gaps,
	};
}

/** One required cohort member: exact declared subject + exact declared scope. */
export interface CohortMember {
	readonly subjectId: string;
	readonly declaredScope: string;
}

export interface CohortCoverageResult {
	readonly ok: boolean;
	readonly members: readonly {
		readonly subjectId: string;
		readonly declaredScope: string;
		readonly supported: boolean;
		readonly requiredPhases: readonly string[];
		readonly requiredInputs: readonly string[];
		readonly missingInputs: readonly string[];
	}[];
	readonly gaps: readonly ProofCoverageGap[];
	/**
	 * The bounded cohort verdict NEVER implies whole-population coverage. The
	 * full census is reported beside it and its `ok` is part of the record.
	 */
	readonly fullCensusOk: boolean;
	readonly fullCensusGaps: readonly string[];
}

/**
 * CENSUS conditions that are FATAL at the mandatory cohort boundary
 * (G-C2-05). They mean the whole-revision census itself is untrustworthy, so a
 * bounded cohort verdict cannot be issued. Explicitly NOT fatal: the classified
 * but unresolved out-of-cohort canonical families (`CQ_ENROLLMENT_MISSING`,
 * `PROOF_ROUTE_MISSING`, `ROUTE_UNSUPPORTED`, `ROUTE_INPUT_ABSENT` for other
 * routes) — those stay pending for a later enrollment wave and are reported
 * truthfully via `fullCensusOk=false`.
 */
const FATAL_CENSUS_CODES = [
	"POPULATION_UNOBSERVABLE",
	"POPULATION_EMPTY",
	"NO_ACTIVE_PROOF_POPULATION",
	"PROOF_INPUT_UNCLASSIFIED",
	"CONSUMING_SCOPE_AMBIGUOUS",
] as const;
const FATAL_CENSUS_SET = new Set<string>(FATAL_CENSUS_CODES);

/**
 * BOUNDED COHORT coverage (CQ-06-C2 W4, corrected by CQ-06-C2-C2-C1).
 *
 * Succeeds ONLY when:
 *  (G-C2-05) no FATAL whole-revision census condition holds (unclassified
 *            tracked proof, unobservable/empty population, ownership ambiguity);
 *  (G-C2-06) every required proof input is observed in the census AND its exact
 *            bytes are readable/bound (a null `inputDigest` can never qualify a
 *            required input);
 *  (G-C2-07) the cohort population is exact, non-empty and UNIQUE, each member
 *            resolves to exactly ONE supported route with a non-empty,
 *            well-formed required phase roster (no arbitrary first-match);
 *  plus every required member resolves to a SUPPORTED route with the EXACT
 *  declared scope. The full-population census is evaluated and reported
 *  truthfully beside the bounded verdict and its `ok` is part of the record.
 */
export function evaluateCohortCoverage(
	input: EvaluateProofCoverageInput,
	cohort: readonly CohortMember[],
): CohortCoverageResult {
	const full = evaluateProofCoverage(input);
	const classification = new Map(full.classifications.map((c) => [c.path, c] as const));
	const gaps: ProofCoverageGap[] = [];
	const members: CohortCoverageResult["members"] = [];

	// G-C2-05 — a fatal whole-revision census condition refuses the cohort.
	const fatalCensus = [...new Set(full.gaps.map((g) => g.code))]
		.filter((c) => FATAL_CENSUS_SET.has(c))
		.sort();
	for (const code of fatalCensus) {
		gaps.push({ code: "COHORT_CENSUS_FATAL", detail: code });
	}

	if (cohort.length === 0) {
		gaps.push({ code: "COHORT_POLICY_EMPTY", detail: "an empty mandatory cohort can never pass" });
	}

	// G-C2-07 — exact, unique subject/scope population (no duplicates).
	const seenKeys = new Map<string, number>();
	for (const member of cohort) {
		const key = `${member.subjectId}::${member.declaredScope}`;
		seenKeys.set(key, (seenKeys.get(key) ?? 0) + 1);
	}
	for (const [key, count] of [...seenKeys.entries()].sort(([a], [b]) => a.localeCompare(b))) {
		if (count > 1) {
			gaps.push({ code: "COHORT_MEMBER_DUPLICATE", detail: `${key} x${count}` });
		}
	}

	for (const member of cohort) {
		const bySubject = full.routeAuthority.supported.filter((r) => r.subjectId === member.subjectId);
		const exact = bySubject.filter((r) => r.declaredScope === member.declaredScope);
		const route = exact.length === 1 ? exact[0] : undefined;

		// G-C2-07 — no arbitrary first-match: an ambiguous subject/scope pair is
		// refused rather than resolved by picking one route. A subject that maps
		// to conflicting declared scopes is a conflicting owning contract.
		const subjectScopes = new Set(bySubject.map((r) => r.declaredScope));
		if (subjectScopes.size > 1) {
			gaps.push({
				code: "COHORT_SUBJECT_SCOPE_CONFLICT",
				detail: `${member.subjectId}:${[...subjectScopes].sort().join("|")}`,
			});
		}
		if (exact.length > 1) {
			gaps.push({
				code: "COHORT_ROUTE_AMBIGUOUS",
				detail: `${member.subjectId}:${member.declaredScope} x${exact.length}`,
			});
		}

		const requiredInputs = (route?.proofInputs ?? []).filter((i) => isDfy(i.path)).map((i) => i.path);
		const missingInputs = requiredInputs.filter((p) => !classification.has(p));
		if (route === undefined) {
			gaps.push({
				code: "COHORT_MEMBER_UNSUPPORTED",
				detail: `${member.subjectId}:${member.declaredScope}`,
			});
		} else {
			// G-C2-07 — the required phase population must be non-empty and
			// well-formed (no blank or duplicate phase entries).
			if (route.requiredPhases.length === 0) {
				gaps.push({ code: "COHORT_PHASE_ROSTER_EMPTY", detail: member.subjectId });
			}
			const phaseSet = new Set(route.requiredPhases);
			const malformed =
				phaseSet.size !== route.requiredPhases.length ||
				route.requiredPhases.some((p) => p.trim() === "");
			if (malformed) {
				gaps.push({ code: "COHORT_PHASE_ROSTER_MALFORMED", detail: member.subjectId });
			}
		}
		for (const p of missingInputs) {
			gaps.push({ code: "COHORT_REQUIRED_INPUT_ABSENT", detail: `${member.subjectId}:${p}` });
		}
		// G-C2-06 — a required input whose exact bytes are not readable/bound
		// (`inputDigest === null`) can never qualify the cohort.
		for (const p of requiredInputs) {
			const cls = classification.get(p);
			if (cls !== undefined && cls.inputDigest === null) {
				gaps.push({ code: "COHORT_REQUIRED_INPUT_UNREADABLE", detail: `${member.subjectId}:${p}` });
			}
		}

		members.push({
			subjectId: member.subjectId,
			declaredScope: member.declaredScope,
			supported: route !== undefined,
			requiredPhases: route?.requiredPhases ?? [],
			requiredInputs,
			missingInputs,
		});
	}

	return {
		ok: gaps.length === 0,
		members,
		gaps,
		fullCensusOk: full.ok,
		fullCensusGaps: [...new Set(full.gaps.map((g) => g.code))].sort(),
	};
}
