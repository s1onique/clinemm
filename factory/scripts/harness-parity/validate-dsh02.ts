#!/usr/bin/env bun
/**
 * ACT-CLINEMM-DHP-02 — semantic comparison layer validator (ClineMM <-> DSH).
 *
 * PURE over the documents it is given: no fetch, no install, no network, no
 * mutation, no DSH execution. It is the narrow semantic layer that sits on top
 * of the frozen DHP-01 discovery corpus; it never relaxes `validate-dsh.ts`
 * (DHP-01 keeps its UNQUALIFIED / UNREVIEWED refusal).
 *
 * The validator proves STRUCTURAL ADMISSIBILITY and SOURCE IDENTITY. It cannot
 * prove the truth of a source interpretation, and it says so: a schema-valid
 * row is not a semantically true claim.
 *
 * Invariants (each failure carries a stable code):
 *
 *   EPOCH_IDENTITY   the comparison epoch names the exact frozen inputs and both
 *                    sides have an immutable subject; every anchor carries its
 *                    side's subject, and no historical ClineMM anchor is rebound
 *   ID_CONSERVATION  every DHP-01 parent id appears exactly once; no duplicate
 *                    row or addition id; every addition carries a lineage parent
 *   COHORT_LEDGER    every row is assigned exactly one declared review cohort
 *   ANCHOR_RESOLVES  every anchor resolves in its side's pinned index with the
 *                    recorded blob id (a wrong pin or stale object id is refused)
 *   SCOPE_PROFILE    a positive availability rests on an activation anchor AND a
 *                    production-chain anchor; a profile that is not a declared
 *                    selectable route is refused
 *   REVIEW_STATE     review status/confidence are closed sets; a STATIC_REVIEWED
 *                    row needs contract, both side slots, justification, evidence
 *   VERDICT_GUARD    a non-UNQUALIFIED verdict needs STATIC_REVIEWED, qualifying
 *                    static evidence on BOTH sides, an explicit comparison scope
 *                    and a differentiator
 *   UNKNOWN_NOT_ABSENCE  an UNKNOWN / DECLARED_ONLY / STRUCTURAL-only slot cannot
 *                    carry an equivalence, strength or absence verdict
 *   QUALIFICATION_BOUNDARY  static analysis cannot promote a side's evidence to
 *                    TEST_EXECUTED / REAL_PRODUCTION_SEAM / LIVE / FORMAL_*
 *   INTENT_GUARD     adoption intent stays UNREVIEWED in this epoch
 *   RENDER_COVER     the projection has exactly one row per canonical record
 */

import { AVAILABILITY_STATES, EVIDENCE_STRENGTHS, INTENT_STATES } from "./validate";

/** Harness-neutral comparison states. INCUMBENT_CROSSWALK documents the join. */
export const DSH02_COMPARISON_STATES = [
	"UNQUALIFIED",
	"EQUIVALENT",
	"PARTIAL_OVERLAP",
	"DIFFERENT_SEMANTICS",
	"CLINEMM_STRONGER",
	"DSH_STRONGER",
	"CLINEMM_ONLY",
	"DSH_ONLY",
	"NOT_COMPARABLE",
] as const;

/**
 * The accepted CHP enum carries OPENCODE-specific directional labels. They are
 * mapped here by DIRECTION only; an OPENCODE_* result is never reprinted as a
 * DSH result. The mapping is declared, not inferred.
 */
export const INCUMBENT_CROSSWALK: Readonly<Record<string, string>> = Object.freeze({
	UNQUALIFIED: "UNQUALIFIED",
	EQUIVALENT: "EQUIVALENT",
	PARTIAL_OVERLAP: "PARTIAL_OVERLAP",
	DIFFERENT_SEMANTICS: "DIFFERENT_SEMANTICS",
	CLINEMM_STRONGER: "CLINEMM_STRONGER",
	OPENCODE_STRONGER: "DSH_STRONGER",
	CLINEMM_ONLY: "CLINEMM_ONLY",
	OPENCODE_ONLY: "DSH_ONLY",
	NOT_COMPARABLE: "NOT_COMPARABLE",
});

export const REVIEW_STATUSES = ["STATIC_REVIEWED", "REVIEWED_UNRESOLVED", "PENDING"] as const;
export const REVIEW_CONFIDENCES = ["HIGH", "MEDIUM", "LOW", "NONE"] as const;

/** Static-analysis ceiling: these evidence labels need an inherited receipt. */
const EXECUTED_EVIDENCE = new Set<string>([
	"TEST_EXECUTED",
	"REAL_PRODUCTION_SEAM",
	"LIVE",
	"FORMAL_MODEL",
	"FORMAL_CORRESPONDENCE",
]);

/** Evidence strengths that can support a qualified static comparison claim. */
const QUALIFYING_STATIC_EVIDENCE = new Set<string>(["STATIC_PRODUCTION_PATH"]);

const POSITIVE_PRESENCE = new Set<string>(["REACHABLE_GATED", "REACHABLE_DEFAULT"]);
const NEGATIVE_STATES = new Set<string>(["ABSENT_WITHIN_DECLARED_SCOPE", "CODE_PRESENT_UNREACHABLE", "REMOVED"]);
const ABSENCE_STATES = new Set<string>(["ABSENT_WITHIN_DECLARED_SCOPE", "CODE_PRESENT_UNREACHABLE", "REMOVED"]);
const ACTIVATION_ROLES = new Set<string>(["REGISTRATION", "CONFIG_DEFAULT", "ACTIVATION", "ENTRYPOINT"]);
const CHAIN_ROLES = new Set<string>(["CONSUMER", "POLICY_DECISION", "EFFECT", "STATE_PERSISTENCE", "ACTIVATION", "ENTRYPOINT"]);
const ONLY_VERDICTS = new Set<string>(["CLINEMM_ONLY", "DSH_ONLY"]);
const NON_UNQUALIFIED = new Set<string>(DSH02_COMPARISON_STATES.filter((s) => s !== "UNQUALIFIED"));
const OID = /^[0-9a-f]{40}$/;

export type SideName = "dsh" | "clinemm";

export interface SemanticAnchor {
	readonly path: string;
	readonly objectType: string;
	readonly objectId: string;
	readonly kind: string;
	readonly symbol?: string | null;
	readonly lineRange?: readonly [number, number] | null;
}

export interface SemanticSide {
	readonly availability: string;
	readonly evidence: string | null;
	readonly subject: { readonly commit: string; readonly tree: string };
	readonly profile: string | null;
	readonly platform?: string | null;
	readonly anchors: readonly SemanticAnchor[];
	readonly dependencies?: readonly string[];
	readonly negativeSearchScope: string | null;
	readonly limitations?: readonly string[];
	readonly unknowns?: readonly string[];
	/** Named inherited qualification receipt when evidence exceeds static review. */
	readonly qualificationReceipt?: string | null;
}

export interface SemanticContract {
	readonly actor: string;
	readonly precondition: string;
	readonly action: string;
	readonly outcome: string;
	readonly failureAuthority: string;
}

export interface SemanticReview {
	readonly status: string;
	readonly confidence?: string | null;
	readonly justification: string | null;
}

export interface SemanticRow {
	readonly id: string;
	readonly lineage: { readonly parentId: string; readonly relation: string };
	readonly cohort: string;
	readonly label: string;
	readonly domain: string;
	readonly dsh_led: boolean;
	readonly contract: SemanticContract | null;
	readonly scope: string | null;
	readonly dsh: SemanticSide;
	readonly clinemm: SemanticSide;
	readonly comparison: string;
	readonly comparisonScope: string | null;
	readonly differentiator: string | null;
	readonly review: SemanticReview;
	readonly selfUseValue: string | null;
	readonly investigationPriority: string;
	readonly predecessors: readonly string[];
	readonly intent: string;
}

export interface ComparisonEpoch {
	readonly epochId: string;
	readonly dsh: {
		readonly repository: string;
		readonly commit: string;
		readonly tree: string;
		readonly pinKind: string;
		readonly manifestVersion: string;
	};
	readonly clinemm: { readonly repository: string; readonly ref: string; readonly commit: string; readonly tree: string };
	readonly opencodeReference: { readonly repository: string; readonly ref: string; readonly commit: string; readonly tree: string };
	readonly dshInventory: { readonly path: string; readonly actId: string; readonly sha256: string; readonly rowCount: number };
	readonly chpCatalogue: { readonly path: string; readonly actId: string; readonly sha256: string; readonly capabilityCount: number };
	readonly cohorts: ReadonlyArray<{ readonly id: string; readonly title: string }>;
	/** DSH profile routes a comparison may select, besides `null`. */
	readonly selectableProfiles: readonly string[];
}

export interface SemanticSidecar {
	readonly schema_version: number;
	readonly epoch: ComparisonEpoch;
	readonly rows: readonly SemanticRow[];
	readonly additions?: readonly SemanticRow[];
}

export interface SemanticValidationInput {
	readonly sidecar: SemanticSidecar;
	/** Every DHP-01 parent id (97 accepted CHP + 12 DSH-led). */
	readonly parentIds: readonly string[];
	/** Accepted CHP catalogue ids (97). */
	readonly acceptedIds: readonly string[];
	/** Frozen DHP-01 sidecar bytes digest (hex sha256). */
	readonly dshInventorySha256: string;
	/** Accepted CHP catalogue bytes digest (hex sha256). */
	readonly chpCatalogueSha256: string;
	/** DSH pinned leaf index: path -> blob object id at the DSH pin. */
	readonly dshLeaves: ReadonlyMap<string, string>;
	/** ClineMM comparison-pin blob index: path -> blob object id. */
	readonly clinemmBlobs: ReadonlyMap<string, string>;
	/** Optional line counts for anchor line-range bounds. */
	readonly lineCounts?: { readonly dsh?: ReadonlyMap<string, number>; readonly clinemm?: ReadonlyMap<string, number> };
	/** Rendered projection row ids, for the render-coverage check. */
	readonly renderedIds?: readonly string[];
}

export interface SemanticValidationResult {
	readonly ok: boolean;
	readonly failures: readonly { readonly code: string; readonly message: string }[];
}

const oneOf = (set: readonly string[], value: string | null | undefined): boolean => value != null && set.includes(value);

export function validateDsh02(input: SemanticValidationInput): SemanticValidationResult {
	const failures: { code: string; message: string }[] = [];
	const fail = (code: string, message: string) => failures.push({ code, message });
	const { sidecar } = input;
	const epoch = sidecar.epoch;
	const parents = input.parentIds;
	const parentSet = new Set(parents);
	const acceptedSet = new Set(input.acceptedIds);
	const rows = sidecar.rows;
	const additions = sidecar.additions ?? [];
	const all = [...rows, ...additions];

	// --- epoch identity -------------------------------------------------
	if (!OID.test(epoch.dsh.commit) || !OID.test(epoch.dsh.tree)) fail("EPOCH_IDENTITY", "epoch declares a malformed DSH pin");
	if (!OID.test(epoch.clinemm.commit) || !OID.test(epoch.clinemm.tree)) fail("EPOCH_IDENTITY", "epoch declares a malformed ClineMM pin");
	if (epoch.dshInventory.sha256 !== input.dshInventorySha256) {
		fail("EPOCH_IDENTITY", `epoch dshInventory.sha256 ${epoch.dshInventory.sha256} != frozen sidecar ${input.dshInventorySha256}`);
	}
	if (epoch.chpCatalogue.sha256 !== input.chpCatalogueSha256) {
		fail("EPOCH_IDENTITY", `epoch chpCatalogue.sha256 ${epoch.chpCatalogue.sha256} != accepted catalogue ${input.chpCatalogueSha256}`);
	}
	if (epoch.dshInventory.rowCount !== parents.length) {
		fail("EPOCH_IDENTITY", `epoch dshInventory.rowCount ${epoch.dshInventory.rowCount} != DHP-01 population ${parents.length}`);
	}
	if (epoch.chpCatalogue.capabilityCount !== input.acceptedIds.length) {
		fail("EPOCH_IDENTITY", `epoch chpCatalogue.capabilityCount ${epoch.chpCatalogue.capabilityCount} != accepted catalogue ${input.acceptedIds.length}`);
	}
	const cohortIds: readonly string[] = epoch.cohorts.map((c) => c.id);
	const selectableProfiles = new Set(epoch.selectableProfiles);

	// --- id conservation ------------------------------------------------
	const seen = new Set<string>();
	for (const row of all) {
		if (seen.has(row.id)) fail("ID_CONSERVATION", `duplicate comparison row id ${row.id}`);
		seen.add(row.id);
		if (!/^[a-z0-9]+([.-][a-z0-9]+)+$/.test(row.id)) fail("ID_CONSERVATION", `malformed comparison row id ${row.id}`);
	}
	for (const id of parents) {
		if (!rows.some((r) => r.id === id)) fail("ID_CONSERVATION", `DHP-01 parent id missing from the comparison epoch: ${id}`);
	}
	for (const row of rows) {
		if (!parentSet.has(row.id)) fail("ID_CONSERVATION", `row ${row.id} is not a DHP-01 parent id; a new contract must be a declared addition`);
		if (row.lineage.parentId !== row.id) {
			fail("ID_CONSERVATION", `row ${row.id}: inherited lineage must name itself as parent, got ${row.lineage.parentId}`);
		}
	}
	for (const row of additions) {
		if (parentSet.has(row.id)) fail("ID_CONSERVATION", `addition ${row.id} collides with a DHP-01 parent id`);
		if (acceptedSet.has(row.id)) fail("ID_CONSERVATION", `addition ${row.id} collides with an accepted CHP id`);
		if (row.lineage.relation !== "ADDED_CONTRACT") {
			fail("ID_CONSERVATION", `addition ${row.id}: lineage relation must be ADDED_CONTRACT, got ${row.lineage.relation}`);
		}
		if (!all.some((r) => r.id === row.lineage.parentId)) {
			fail("ID_CONSERVATION", `addition ${row.id}: lineage parent ${row.lineage.parentId} does not exist in the epoch`);
		}
	}

	// --- per-row invariants ---------------------------------------------
	for (const row of all) {
		if (!oneOf(cohortIds, row.cohort)) fail("COHORT_LEDGER", `${row.id}: cohort ${row.cohort} is not a declared cohort`);
		if (!oneOf(INTENT_STATES as readonly string[], row.intent)) fail("INTENT_GUARD", `${row.id}: unknown intent ${row.intent}`);
		if (row.intent !== "UNREVIEWED") fail("INTENT_GUARD", `${row.id}: intent ${row.intent} is not allowed in the DHP-02 epoch`);

		if (!oneOf(REVIEW_STATUSES as readonly string[], row.review.status)) {
			fail("REVIEW_STATE", `${row.id}: unknown review status ${row.review.status}`);
		}
		if (row.review.confidence != null && !oneOf(REVIEW_CONFIDENCES as readonly string[], row.review.confidence)) {
			fail("REVIEW_STATE", `${row.id}: unknown review confidence ${row.review.confidence}`);
		}

		const sides: ReadonlyArray<readonly [SideName, SemanticSide]> = [
			["dsh", row.dsh],
			["clinemm", row.clinemm],
		];

		for (const [sideName, side] of sides) {
			if (!(AVAILABILITY_STATES as readonly string[]).includes(side.availability)) {
				fail("REVIEW_STATE", `${row.id}/${sideName}: unknown availability ${side.availability}`);
			}
			if (side.evidence !== null && !(EVIDENCE_STRENGTHS as readonly string[]).includes(side.evidence)) {
				fail("REVIEW_STATE", `${row.id}/${sideName}: unknown evidence ${side.evidence}`);
			}
			if (side.evidence === null && side.anchors.length > 0) {
				fail("REVIEW_STATE", `${row.id}/${sideName}: null evidence with ${side.anchors.length} anchors`);
			}
			if (side.anchors.length === 0 && side.evidence !== null) {
				fail("REVIEW_STATE", `${row.id}/${sideName}: evidence ${side.evidence} with no anchor`);
			}

			const pinned = sideName === "dsh" ? epoch.dsh : epoch.clinemm;
			if (side.subject.commit !== pinned.commit || side.subject.tree !== pinned.tree) {
				fail(
					"EPOCH_IDENTITY",
					`${row.id}/${sideName}: anchor subject ${side.subject.commit.slice(0, 12)} is not the epoch pin ${pinned.commit.slice(0, 12)}`,
				);
			}

			if (side.profile !== null && !selectableProfiles.has(side.profile)) {
				fail("SCOPE_PROFILE", `${row.id}/${sideName}: profile ${side.profile} is not a declared selectable route`);
			}

			const index = sideName === "dsh" ? input.dshLeaves : input.clinemmBlobs;
			for (const anchor of side.anchors) {
				if (anchor.objectType !== "blob") {
					fail(
						"ANCHOR_RESOLVES",
						`${row.id}/${sideName}: only blob anchors are admissible here, got ${anchor.objectType} for ${anchor.path}`,
					);
					continue;
				}
				const oid = index.get(anchor.path);
				if (!oid) fail("ANCHOR_RESOLVES", `${row.id}/${sideName}: anchor path absent from the pinned tree: ${anchor.path}`);
				else if (oid !== anchor.objectId) {
					fail(
						"ANCHOR_RESOLVES",
						`${row.id}/${sideName}: stale object id for ${anchor.path} (recorded ${anchor.objectId}, pinned ${oid})`,
					);
				}
				if (!OID.test(anchor.objectId)) fail("ANCHOR_RESOLVES", `${row.id}/${sideName}: malformed object id on ${anchor.path}`);
				if (anchor.lineRange) {
					const [start, end] = anchor.lineRange;
					if (start < 1 || end < start) fail("ANCHOR_RESOLVES", `${row.id}/${sideName}: malformed line range on ${anchor.path}`);
					const lines = input.lineCounts?.[sideName]?.get(anchor.path);
					if (lines !== undefined && end > lines) {
						fail("ANCHOR_RESOLVES", `${row.id}/${sideName}: line range ${start}-${end} outside ${lines} lines of ${anchor.path}`);
					}
				}
			}

			if (POSITIVE_PRESENCE.has(side.availability)) {
				const hasActivation = side.anchors.some((a) => a.objectType === "blob" && ACTIVATION_ROLES.has(a.kind));
				const hasChain = side.anchors.some((a) => a.objectType === "blob" && CHAIN_ROLES.has(a.kind));
				if (!hasActivation || !hasChain) {
					fail(
						"SCOPE_PROFILE",
						`${row.id}/${sideName}: positive availability ${side.availability} without an activation anchor and a production-chain anchor in the selected scope`,
					);
				}
			}

			if (NEGATIVE_STATES.has(side.availability) && (side.negativeSearchScope === null || side.negativeSearchScope.length === 0)) {
				fail("UNKNOWN_NOT_ABSENCE", `${row.id}/${sideName}: ${side.availability} without a bounded negative-search scope`);
			}

			if (side.evidence !== null && EXECUTED_EVIDENCE.has(side.evidence)) {
				const receipt = side.qualificationReceipt;
				if (receipt == null || receipt.length === 0) {
					fail(
						"QUALIFICATION_BOUNDARY",
						`${row.id}/${sideName}: evidence ${side.evidence} beyond static review needs a named inherited qualification receipt`,
					);
				}
			}
		}

		// --- review and verdict -------------------------------------------
		const decided = row.review.status === "STATIC_REVIEWED";
		const unresolved = row.review.status === "REVIEWED_UNRESOLVED";
		if (decided || unresolved) {
			if (row.review.justification == null || row.review.justification.length === 0) {
				fail("REVIEW_STATE", `${row.id}: ${row.review.status} without a review justification`);
			}
			if (row.contract == null) fail("REVIEW_STATE", `${row.id}: ${row.review.status} without a contract`);
			if (row.scope == null || row.scope.length === 0) fail("REVIEW_STATE", `${row.id}: ${row.review.status} without a shared comparison scope`);
		}
		if (decided) {
			for (const [sideName, side] of sides) {
				if (side.anchors.length === 0) {
					fail("REVIEW_STATE", `${row.id}/${sideName}: STATIC_REVIEWED without independently anchored evidence`);
				}
				if (side.evidence === null) fail("REVIEW_STATE", `${row.id}/${sideName}: STATIC_REVIEWED with no evidence state`);
			}
		}
		if (unresolved && row.comparison !== "UNQUALIFIED") {
			fail("VERDICT_GUARD", `${row.id}: REVIEWED_UNRESOLVED cannot carry a settled verdict (${row.comparison})`);
		}

		if (!(DSH02_COMPARISON_STATES as readonly string[]).includes(row.comparison)) {
			fail("VERDICT_GUARD", `${row.id}: unknown comparison ${row.comparison}`);
		}
		if (NON_UNQUALIFIED.has(row.comparison)) {
			if (!decided) fail("VERDICT_GUARD", `${row.id}: verdict ${row.comparison} requires STATIC_REVIEWED, got ${row.review.status}`);
			if (row.comparisonScope == null || row.comparisonScope.length === 0) {
				fail("VERDICT_GUARD", `${row.id}: verdict ${row.comparison} without an explicit comparison scope`);
			}
			if (row.differentiator == null || row.differentiator.length === 0) {
				fail("VERDICT_GUARD", `${row.id}: verdict ${row.comparison} without a differentiator`);
			}
			for (const [sideName, side] of sides) {
				if (side.evidence === null || !QUALIFYING_STATIC_EVIDENCE.has(side.evidence)) {
					fail(
						"UNKNOWN_NOT_ABSENCE",
						`${row.id}/${sideName}: verdict ${row.comparison} needs qualifying static production-path evidence on both sides, got ${side.evidence ?? "null"}`,
					);
				}
				if (side.availability === "UNKNOWN" || side.availability === "DECLARED_ONLY") {
					fail("UNKNOWN_NOT_ABSENCE", `${row.id}/${sideName}: ${side.availability} cannot support verdict ${row.comparison}`);
				}
			}
			if (ONLY_VERDICTS.has(row.comparison)) {
				const absentName: SideName = row.comparison === "DSH_ONLY" ? "clinemm" : "dsh";
				const absentSide = absentName === "clinemm" ? row.clinemm : row.dsh;
				if (absentSide.negativeSearchScope == null || absentSide.negativeSearchScope.length === 0) {
					fail("UNKNOWN_NOT_ABSENCE", `${row.id}: ${row.comparison} needs a bounded negative-search scope on ${absentName}`);
				}
				if (!ABSENCE_STATES.has(absentSide.availability)) {
					fail("UNKNOWN_NOT_ABSENCE", `${row.id}: ${row.comparison} needs an absence-state slot on ${absentName}, got ${absentSide.availability}`);
				}
			}
		}
	}

	// --- projection coverage ---------------------------------------------
	if (input.renderedIds) {
		const canonical = all.map((r) => r.id);
		if (input.renderedIds.length !== canonical.length) {
			fail("RENDER_COVER", `projection has ${input.renderedIds.length} rows for ${canonical.length} canonical records`);
		}
		for (const id of canonical) {
			if (!input.renderedIds.includes(id)) fail("RENDER_COVER", `projection omits canonical record ${id}`);
		}
	}

	return { ok: failures.length === 0, failures };
}
