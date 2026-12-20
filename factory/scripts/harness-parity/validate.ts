#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-01 — harness-parity inventory validator.
 *
 * Invariants enforced (each failure carries a stable code):
 *
 *   IDENTITY        pins / source-inventory / capabilities agree on commit+tree
 *   LEAF_ACCOUNT    every tracked leaf is accounted for and counts recompute
 *   LEAF_COMPLETE   no PENDING leaf inside a declared EXAMINED_COMPLETE root
 *   LEAF_CLASS      every leaf classification is in the closed CHP-01 set
 *   CAP_ID          unique, well-formed, implementation-independent IDs
 *   ALIAS_GRAPH     aliases resolve to a canonical id, no cycles, no reuse
 *   STATE_ENUM      availability / evidence / comparison / intent are closed sets
 *   ANCHOR_EXISTS   the anchor exists in the pinned tree with matching object id
 *   ANCHOR_LINE     a declared line range is inside a resolvable blob text
 *   PROMOTION_GUARD no stronger / equivalent claim without contract + both sides
 *   NO_UNQUALIFIED_ABSENCE  absence needs a declared scope + two-sided evidence
 *   DOC_NOT_AVAILABILITY    documentation-only anchors cannot assert availability
 *   GATE_DEFAULT    a declared feature-gate default must match the observation
 *   COVERAGE_ROWS   every coverage row is EXAMINED, PARTIAL or explicitly PENDING
 *
 * The validator is PURE over the documents it is given: it never fetches, never
 * installs, never mutates and never touches the network.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { LEAF_CLASSES } from "./classify";

export const AVAILABILITY_STATES = [
	"UNKNOWN",
	"ABSENT_WITHIN_DECLARED_SCOPE",
	"DECLARED_ONLY",
	"CODE_PRESENT_UNREACHABLE",
	"REACHABLE_GATED",
	"REACHABLE_DEFAULT",
	"REMOVED",
	"EXTERNAL_SERVICE_UNVERIFIED",
] as const;

export const EVIDENCE_STRENGTHS = [
	"STRUCTURAL",
	"DOC_REPORTED",
	"STATIC_PRODUCTION_PATH",
	"TEST_EXECUTED",
	"REAL_PRODUCTION_SEAM",
	"LIVE",
	"FORMAL_MODEL",
	"FORMAL_CORRESPONDENCE",
] as const;

export const COMPARISON_STATES = [
	"UNQUALIFIED",
	"EQUIVALENT",
	"PARTIAL_OVERLAP",
	"DIFFERENT_SEMANTICS",
	"CLINEMM_STRONGER",
	"OPENCODE_STRONGER",
	"CLINEMM_ONLY",
	"OPENCODE_ONLY",
	"NOT_COMPARABLE",
] as const;

export const INTENT_STATES = [
	"UNREVIEWED",
	"KEEP",
	"ADOPT",
	"ADAPT",
	"INTENTIONALLY_OMIT",
	"DEFER",
	"RETIRE",
] as const;

/** Evidence strengths that can support a qualified comparison claim. */
const QUALIFYING_EVIDENCE = new Set<string>([
	"STATIC_PRODUCTION_PATH",
	"TEST_EXECUTED",
	"REAL_PRODUCTION_SEAM",
	"LIVE",
	"FORMAL_MODEL",
	"FORMAL_CORRESPONDENCE",
]);

/**
 * States that assert non-presence / unreachability and therefore need a
 * declared bounded search scope and evidence. Presence states (REACHABLE_*)
 * are deliberately NOT here: they need positive activation evidence instead.
 */
const NEGATIVE_SEARCH_REQUIRED_STATES = new Set<string>([
	"ABSENT_WITHIN_DECLARED_SCOPE",
	"CODE_PRESENT_UNREACHABLE",
	"REMOVED",
]);

/** States that assert positive presence and need activation evidence. */
const POSITIVE_PRESENCE_STATES = new Set<string>(["REACHABLE_GATED", "REACHABLE_DEFAULT"]);

/** Source-anchor roles that evidence a real production implementation seam. */
const IMPLEMENTATION_ROLES = new Set<string>([
	"REGISTRATION",
	"CONSUMER",
	"POLICY_DECISION",
	"EFFECT",
	"STATE_PERSISTENCE",
	"CONFIG_DEFAULT",
	"ACTIVATION",
	"ENTRYPOINT",
]);

/** Source-anchor roles that evidence positive activation/presence. */
const ACTIVATION_ROLES = new Set<string>(["REGISTRATION", "CONFIG_DEFAULT", "ACTIVATION", "ENTRYPOINT"]);

/**
 * CHP-02-C1 (P1): a positive availability claim must rest on the actual
 * production chain, not on a role label alone. A REGISTRATION or CONFIG_DEFAULT
 * anchor says only that something is declared; at least one anchor must show
 * the consumer / decision / effect / persistence seam that the registration
 * feeds. These roles are the downstream half of that chain.
 */
const PRODUCTION_CHAIN_ROLES = new Set<string>([
	"CONSUMER",
	"POLICY_DECISION",
	"EFFECT",
	"STATE_PERSISTENCE",
	"ACTIVATION",
	"ENTRYPOINT",
]);

const isProductionChainAnchor = (a: Anchor): boolean =>
	a.objectType === "blob" && PRODUCTION_CHAIN_ROLES.has(a.kind);

const OID = /^[0-9a-f]{40}$/;

const isImplementationAnchor = (a: Anchor): boolean => a.objectType === "blob" && IMPLEMENTATION_ROLES.has(a.kind);
const isActivationAnchor = (a: Anchor): boolean => a.objectType === "blob" && ACTIVATION_ROLES.has(a.kind);

function repoShortKeyForFullName(full: string, repos: InventoryDocument["repositories"]): string | null {
	for (const [short, info] of Object.entries(repos)) {
		if (info.repository && info.repository === full) return short;
		if (full === short || full.endsWith("/" + short)) return short;
	}
	return null;
}

/** Resolve which repository a snapshot key belongs to. */
function snapshotRepository(
	snapshot: { key: string; repository?: string },
	repos: InventoryDocument["repositories"],
): string | null {
	if (snapshot.repository) {
		const k = repoShortKeyForFullName(snapshot.repository, repos);
		if (k) return k;
	}
	for (const short of Object.keys(repos)) {
		if (snapshot.key === short || snapshot.key.startsWith(short + "-")) return short;
	}
	return null;
}

export interface ValidationFailure {
	readonly code: string;
	readonly message: string;
}

export interface ValidationResult {
	readonly ok: boolean;
	readonly failures: readonly ValidationFailure[];
}

export interface LeafIndexEntry {
	readonly path: string;
	readonly mode: string;
	readonly objectType: "blob" | "commit";
	readonly objectId: string;
	readonly sizeBytes: number | null;
	readonly classification: string;
	readonly ruleId: string;
}

export interface Anchor {
	readonly snapshot: string;
	readonly path: string;
	readonly objectType: "blob" | "tree" | "commit";
	readonly objectId: string;
	readonly kind: string;
	readonly lineRange?: readonly [number, number];
}

export interface HarnessState {
	readonly availability: string;
	/** `null` = no evidence at all (no anchor on this side). Never implied. */
	readonly evidence: string | null;
	readonly anchors: readonly Anchor[];
	readonly negativeSearchScope: string | null;
}

export interface CapabilityRecord {
	readonly id: string;
	readonly domain: string;
	readonly label: string;
	readonly origin: string;
	readonly contract: null | {
		readonly actor: string;
		readonly precondition: string;
		readonly action: string;
		readonly observableResult: string;
		readonly failureAuthority: string;
		readonly commonDimensions?: readonly string[];
		readonly differingDimensions?: readonly string[];
		readonly notComparableReason?: string;
	};
	readonly surfaces: readonly string[];
	readonly legacyStatus: string;
	readonly gate: null | {
		readonly flag: string;
		readonly defaultAtPin: string;
		readonly side?: string;
		readonly profile?: string;
		readonly pin?: string;
	};
	readonly harness: { readonly opencode: HarnessState; readonly clinemm: HarnessState };
	readonly comparison: string;
	readonly intent: string;
	readonly aliases: readonly { readonly id: string; readonly relation: string; readonly note: string }[];
	readonly predecessor: string | null;
	readonly successor: string | null;
	readonly reviewedAt: string | null;
	readonly disposition: string;
}

export interface CatalogueDocument {
	readonly schema_version: number;
	readonly capabilities: readonly CapabilityRecord[];
	readonly repositories: Record<string, { commit: string; tree: string }>;
}

export interface InventoryDocument {
	readonly schema_version: number;
	readonly repositories: Record<string, { commit: string; tree: string; accounting: string; repository?: string }>;
	readonly snapshots: ReadonlyArray<{
		readonly key: string;
		readonly repository?: string;
		readonly commit: string;
		readonly tree: string;
		readonly leafCount: number;
		readonly byClassification: Record<string, number>;
		readonly pendingCount: number;
		readonly coverageStatus: string;
	}>;
}

export interface CoverageRow {
	readonly id: string;
	readonly domain: string;
	readonly repository: string;
	readonly status: "EXAMINED" | "PARTIAL" | "PENDING";
	readonly note: string;
}

export interface CoverageDocument {
	readonly schema_version: number;
	readonly rows: readonly CoverageRow[];
}

export interface GateObservation {
	readonly default: string;
	/** CHP-02-C1 (G1/G2): complete identity provenance. All four are required. */
	readonly side?: string;
	readonly profile?: string;
	readonly pin?: string;
	/** Repository-relative path of the pinned source that states the default. */
	readonly source?: string;
}

export interface ValidationInput {
	readonly inventory: InventoryDocument;
	readonly catalogue: CatalogueDocument;
	readonly coverage: CoverageDocument;
	/** snapshot key -> classified leaves, in pinned-tree order. */
	readonly leaves: Record<string, readonly LeafIndexEntry[]>;
	/**
	 * flag name -> observed default. A bare string (legacy, unbound) is
	 * discovery-only and never authority; a bound observation, or several bound
	 * observations disambiguated by side/profile/pin identity, is required for a
	 * concrete gate default claim (CHP-02-C1 G1/G2).
	 */
	readonly gateObservations?: Record<string, string | GateObservation | readonly GateObservation[]>;
	/** snapshot key -> path -> blob text, only where locally resolvable. */
	readonly blobText?: Record<string, Record<string, string>>;
	/** snapshot key -> directory entries (tree anchors resolve here). */
	readonly dirs?: Record<string, readonly { path: string; objectId: string }[]>;
}

export function validate(input: ValidationInput): ValidationResult {
	const failures: ValidationFailure[] = [];
	const fail = (code: string, message: string) => failures.push({ code, message });
	const { inventory, catalogue, coverage, leaves, gateObservations, blobText } = input;

	// --- identity -------------------------------------------------------
	if (inventory.schema_version !== 1) fail("IDENTITY", `inventory schema_version ${inventory.schema_version}`);
	if (catalogue.schema_version !== 1) fail("IDENTITY", `catalogue schema_version ${catalogue.schema_version}`);
	for (const [repo, snap] of Object.entries(inventory.repositories)) {
		if (!OID.test(snap.commit) || !OID.test(snap.tree)) fail("IDENTITY", `bad object id for repository ${repo}`);
		const other = catalogue.repositories[repo];
		if (!other) {
			fail("IDENTITY", `catalogue omits required repository identity ${repo}`);
			continue;
		}
		if (other.commit !== snap.commit || other.tree !== snap.tree) {
			fail("IDENTITY", `catalogue/inventory identity mismatch for ${repo}`);
		}
	}
	for (const snapshot of inventory.snapshots) {
		if (!OID.test(snapshot.commit) || !OID.test(snapshot.tree)) fail("IDENTITY", `bad snapshot id ${snapshot.key}`);
		if (snapshotRepository(snapshot, inventory.repositories) === null) {
			fail("IDENTITY", `snapshot ${snapshot.key} does not reconcile to a declared repository`);
		}
	}

	// --- leaf accounting ------------------------------------------------
	for (const snapshot of inventory.snapshots) {
		const rows = leaves[snapshot.key];
		if (!rows) {
			fail("LEAF_ACCOUNT", `no leaves supplied for snapshot ${snapshot.key}`);
			continue;
		}
		if (rows.length !== snapshot.leafCount) {
			fail("LEAF_ACCOUNT", `${snapshot.key}: ${rows.length} leaves but inventory declares ${snapshot.leafCount}`);
		}
		const seen = new Set<string>();
		const computed: Record<string, number> = {};
		for (const c of LEAF_CLASSES) computed[c] = 0;
		for (const row of rows) {
			if (seen.has(row.path)) fail("LEAF_ACCOUNT", `${snapshot.key}: duplicate leaf ${row.path}`);
			seen.add(row.path);
			if (!(LEAF_CLASSES as readonly string[]).includes(row.classification)) {
				fail("LEAF_CLASS", `${snapshot.key}: ${row.path} has invalid classification ${row.classification}`);
			}
			computed[row.classification] = (computed[row.classification] ?? 0) + 1;
		}
		for (const [cls, count] of Object.entries(snapshot.byClassification)) {
			if ((computed[cls] ?? 0) !== count) {
				fail("LEAF_ACCOUNT", `${snapshot.key}: ${cls} declared ${count} but recomputed ${computed[cls] ?? 0}`);
			}
		}
		const pending = computed.PENDING ?? 0;
		if (pending !== snapshot.pendingCount) {
			fail("LEAF_ACCOUNT", `${snapshot.key}: pending declared ${snapshot.pendingCount} but recomputed ${pending}`);
		}
		if (snapshot.coverageStatus === "EXAMINED_COMPLETE" && pending > 0) {
			fail("LEAF_COMPLETE", `${snapshot.key}: EXAMINED_COMPLETE claimed with ${pending} PENDING leaves`);
		}
	}

	// --- capability identity + alias graph -------------------------------
	const ids = new Set<string>();
	for (const cap of catalogue.capabilities) {
		if (ids.has(cap.id)) fail("CAP_ID", `duplicate capability id ${cap.id}`);
		ids.add(cap.id);
		if (!/^[a-z0-9]+([.-][a-z0-9]+)+$/.test(cap.id)) fail("CAP_ID", `malformed capability id ${cap.id}`);
	}
	for (const cap of catalogue.capabilities) {
		for (const alias of cap.aliases) {
			if (alias.id === cap.id) fail("ALIAS_GRAPH", `${cap.id}: self alias`);
			if (ids.has(alias.id)) fail("ALIAS_GRAPH", `${cap.id}: alias ${alias.id} is also a canonical id`);
		}
	}

	// --- per-capability state, anchors and promotion guards ---------------
	for (const cap of catalogue.capabilities) {
		if (!(COMPARISON_STATES as readonly string[]).includes(cap.comparison)) {
			fail("STATE_ENUM", `${cap.id}: bad comparison ${cap.comparison}`);
		}
		if (!(INTENT_STATES as readonly string[]).includes(cap.intent)) {
			fail("STATE_ENUM", `${cap.id}: bad intent ${cap.intent}`);
		}
		const namedSides = [
			["opencode", cap.harness.opencode],
			["clinemm", cap.harness.clinemm],
		] as const;
		const decisive =
			cap.comparison !== "UNQUALIFIED" ||
			POSITIVE_PRESENCE_STATES.has(cap.harness.opencode.availability) ||
			POSITIVE_PRESENCE_STATES.has(cap.harness.clinemm.availability) ||
			NEGATIVE_SEARCH_REQUIRED_STATES.has(cap.harness.opencode.availability) ||
			NEGATIVE_SEARCH_REQUIRED_STATES.has(cap.harness.clinemm.availability);
		for (const [sideName, state] of namedSides) {
			if (!(AVAILABILITY_STATES as readonly string[]).includes(state.availability)) {
				fail("STATE_ENUM", `${cap.id}: bad availability ${state.availability}`);
			}
			if (state.evidence !== null && !(EVIDENCE_STRENGTHS as readonly string[]).includes(state.evidence)) {
				fail("STATE_ENUM", `${cap.id}: bad evidence ${state.evidence}`);
			}
			// `null` evidence is only legitimate when the side has no anchor at
			// all; claiming no evidence while holding anchors is a contradiction.
			if (state.evidence === null && state.anchors.length > 0) {
				fail("STATE_ENUM", `${cap.id}: null evidence with ${state.anchors.length} anchors`);
			}
			for (const anchor of state.anchors) {
				const snapMeta = inventory.snapshots.find((s) => s.key === anchor.snapshot);
				if (!snapMeta) {
					fail("ANCHOR_EXISTS", `${cap.id}: unknown snapshot ${anchor.snapshot}`);
					continue;
				}
				const snapRepo = snapshotRepository(snapMeta, inventory.repositories);
				if (snapRepo !== sideName) {
					fail("SIDE_IDENTITY", `${cap.id}: ${sideName} anchor ${anchor.path} refers to snapshot ${anchor.snapshot} (repository ${snapRepo ?? "UNKNOWN"})`);
				}
				if (decisive) {
					const pinned = catalogue.repositories[sideName];
					if (!pinned) {
						fail("SIDE_IDENTITY", `${cap.id}: no pinned identity for side ${sideName}`);
					} else if (snapMeta.commit !== pinned.commit || snapMeta.tree !== pinned.tree) {
						fail("SIDE_IDENTITY", `${cap.id}: ${sideName} anchor snapshot ${anchor.snapshot} is not the pinned identity (stable/dev misattribution)`);
					}
				}
				const rows = leaves[anchor.snapshot];
				if (!rows) {
					fail("ANCHOR_EXISTS", `${cap.id}: unknown snapshot ${anchor.snapshot}`);
					continue;
				}
				if (anchor.objectType === "tree") {
					const dirs = input.dirs?.[anchor.snapshot];
					if (!dirs) {
						fail("ANCHOR_EXISTS", `${cap.id}: tree anchor ${anchor.path} with no directory index`);
						continue;
					}
					const dir = dirs.find((d) => d.path === anchor.path);
					if (!dir) fail("ANCHOR_EXISTS", `${cap.id}: tree anchor absent at pinned tree: ${anchor.path}`);
					else if (dir.objectId !== anchor.objectId) {
						fail("ANCHOR_EXISTS", `${cap.id}: tree id mismatch for ${anchor.path}`);
					}
					continue;
				}
				const row = rows.find((r) => r.path === anchor.path);
				if (!row) {
					fail("ANCHOR_EXISTS", `${cap.id}: anchor path absent at pinned tree: ${anchor.path}`);
					continue;
				}
				if (row.objectId !== anchor.objectId) {
					fail("ANCHOR_EXISTS", `${cap.id}: blob id mismatch for ${anchor.path}`);
				}
				if (anchor.objectType === "blob" && row.objectType !== "blob") {
					fail("ANCHOR_EXISTS", `${cap.id}: object type mismatch for ${anchor.path}`);
				}
				if (anchor.lineRange && blobText) {
					const text = blobText[anchor.snapshot]?.[anchor.path];
					if (text !== undefined) {
						const lines = text.split("\n").length;
						const [start, end] = anchor.lineRange;
						if (start < 1 || end < start || end > lines) {
							fail("ANCHOR_LINE", `${cap.id}: line range ${start}-${end} outside ${lines} lines`);
						}
					}
				}
			}
		}

		// A documentation-only anchor set cannot assert availability.
		for (const [sideName, state] of [
			["opencode", cap.harness.opencode],
			["clinemm", cap.harness.clinemm],
		] as const) {
			const docOnly = state.anchors.length > 0 && state.anchors.every((a) => a.kind.startsWith("DOC_"));
			if (docOnly && state.availability !== "UNKNOWN" && state.availability !== "DECLARED_ONLY") {
				fail("DOC_NOT_AVAILABILITY", `${cap.id}/${sideName}: doc-only anchors claim ${state.availability}`);
			}
			if (docOnly && QUALIFYING_EVIDENCE.has(state.evidence)) {
				fail("DOC_NOT_AVAILABILITY", `${cap.id}/${sideName}: doc-only anchors claim ${state.evidence}`);
			}
		}

		// Availability semantics: absence/unreachability needs a bounded search;
		// presence needs positive activation evidence (not a negative-search
		// scope); a qualifying evidence label must rest on a real anchor role.
		for (const [sideName, state] of namedSides) {
			if (NEGATIVE_SEARCH_REQUIRED_STATES.has(state.availability)) {
				if (!state.negativeSearchScope || state.negativeSearchScope.trim().length === 0) {
					fail("NO_UNQUALIFIED_ABSENCE", `${cap.id}/${sideName}: ${state.availability} without negativeSearchScope`);
				}
				if (!QUALIFYING_EVIDENCE.has(state.evidence)) {
					fail("NO_UNQUALIFIED_ABSENCE", `${cap.id}/${sideName}: ${state.availability} on ${state.evidence}`);
				}
			}
			if (POSITIVE_PRESENCE_STATES.has(state.availability)) {
				if (!state.anchors.some(isActivationAnchor)) {
					fail("EVIDENCE_ANCHOR_BINDING", `${cap.id}/${sideName}: ${state.availability} without a positive activation anchor`);
				}
				// P1: a role label alone is not a demonstrated consumer/activation
				// path. Presence needs at least one downstream production-chain
				// anchor in addition to the registration/declaration anchor.
				if (!state.anchors.some(isProductionChainAnchor)) {
					fail(
						"EVIDENCE_ANCHOR_BINDING",
						`${cap.id}/${sideName}: ${state.availability} rests on registration/declaration alone (no consumer, decision, effect or persistence anchor in the production chain)`,
					);
				}
				if (!["STATIC_PRODUCTION_PATH", "TEST_EXECUTED", "REAL_PRODUCTION_SEAM", "LIVE"].includes(state.evidence ?? "")) {
					fail("EVIDENCE_ANCHOR_BINDING", `${cap.id}/${sideName}: ${state.availability} on evidence ${state.evidence}`);
				}
			}
			const absenceLike = NEGATIVE_SEARCH_REQUIRED_STATES.has(state.availability);
			if (state.evidence === "STATIC_PRODUCTION_PATH" && !absenceLike) {
				if (!state.anchors.some(isImplementationAnchor)) {
					fail("EVIDENCE_ANCHOR_BINDING", `${cap.id}/${sideName}: STATIC_PRODUCTION_PATH without an implementation anchor`);
				}
			}
			if (
				state.evidence === "TEST_EXECUTED" ||
				state.evidence === "REAL_PRODUCTION_SEAM" ||
				state.evidence === "LIVE" ||
				state.evidence === "FORMAL_CORRESPONDENCE"
			) {
				if (!state.anchors.some((a) => a.kind === "RECEIPT")) {
					fail("EVIDENCE_ANCHOR_BINDING", `${cap.id}/${sideName}: ${state.evidence} without a RECEIPT anchor`);
				}
			}
			if (state.evidence === "FORMAL_MODEL") {
				if (!state.anchors.some((a) => a.kind === "FORMAL_MODEL")) {
					fail("EVIDENCE_ANCHOR_BINDING", `${cap.id}/${sideName}: FORMAL_MODEL without a formal-model anchor`);
				}
			}
		}

		// No stronger / equivalent claim without a contract and two-sided evidence.
		if (cap.comparison !== "UNQUALIFIED") {
			if (cap.contract === null) {
				fail("PROMOTION_GUARD", `${cap.id}: comparison ${cap.comparison} without a semantic contract`);
			}
			for (const [sideName, state] of [
				["opencode", cap.harness.opencode],
				["clinemm", cap.harness.clinemm],
			] as const) {
				if (state.anchors.length === 0) {
					fail("PROMOTION_GUARD", `${cap.id}: comparison ${cap.comparison} with no ${sideName} anchor`);
				}
				if (!QUALIFYING_EVIDENCE.has(state.evidence)) {
					fail("PROMOTION_GUARD", `${cap.id}: comparison ${cap.comparison} on ${sideName} evidence ${state.evidence}`);
				}
			}
			if ((cap.comparison === "CLINEMM_ONLY" || cap.comparison === "OPENCODE_ONLY") && !cap.contract) {
				fail("PROMOTION_GUARD", `${cap.id}: ${cap.comparison} needs a declared negative-search scope`);
			}

			const oc = cap.harness.opencode;
			const cl = cap.harness.clinemm;
			const bothImpl = oc.anchors.some(isImplementationAnchor) && cl.anchors.some(isImplementationAnchor);
			if (["EQUIVALENT", "CLINEMM_STRONGER", "OPENCODE_STRONGER"].includes(cap.comparison)) {
				if (!POSITIVE_PRESENCE_STATES.has(oc.availability) || !POSITIVE_PRESENCE_STATES.has(cl.availability)) {
					fail("COMPARISON_TRANSITION", `${cap.id}: ${cap.comparison} requires compatible positive availability on both sides`);
				}
				if (!bothImpl) {
					fail("COMPARISON_TRANSITION", `${cap.id}: ${cap.comparison} requires bilateral implementation anchors`);
				}
				if (!cap.contract || !cap.contract.action?.trim() || !cap.contract.observableResult?.trim()) {
					fail("COMPARISON_TRANSITION", `${cap.id}: ${cap.comparison} requires a shared testable contract`);
				}
			}
			if (["PARTIAL_OVERLAP", "DIFFERENT_SEMANTICS"].includes(cap.comparison)) {
				const c = cap.contract;
				const hasCommon = !!c && Array.isArray(c.commonDimensions) && c.commonDimensions.length > 0;
				const hasDiffering = !!c && Array.isArray(c.differingDimensions) && c.differingDimensions.length > 0;
				if (!hasCommon || !hasDiffering) {
					fail("COMPARISON_TRANSITION", `${cap.id}: ${cap.comparison} requires explicit common and differing contract dimensions`);
				}
				if (!bothImpl) {
					fail("COMPARISON_TRANSITION", `${cap.id}: ${cap.comparison} requires bilateral implementation anchors`);
				}
				if (oc.availability === "UNKNOWN" || cl.availability === "UNKNOWN") {
					fail("COMPARISON_TRANSITION", `${cap.id}: ${cap.comparison} cannot rest on an UNKNOWN side`);
				}
			}
			if (cap.comparison === "CLINEMM_ONLY" || cap.comparison === "OPENCODE_ONLY") {
				const named = cap.comparison === "CLINEMM_ONLY" ? cl : oc;
				const other = cap.comparison === "CLINEMM_ONLY" ? oc : cl;
				const otherName = cap.comparison === "CLINEMM_ONLY" ? "opencode" : "clinemm";
				if (!POSITIVE_PRESENCE_STATES.has(named.availability)) {
					fail("COMPARISON_TRANSITION", `${cap.id}: ${cap.comparison} requires positive presence evidence on the named side`);
				}
				if (!named.anchors.some(isImplementationAnchor)) {
					fail("COMPARISON_TRANSITION", `${cap.id}: ${cap.comparison} requires an implementation anchor on the named side`);
				}
				if (other.availability !== "ABSENT_WITHIN_DECLARED_SCOPE") {
					fail("COMPARISON_TRANSITION", `${cap.id}: ${cap.comparison} requires ABSENT_WITHIN_DECLARED_SCOPE on ${otherName} (UNKNOWN is never ABSENT)`);
				}
				if (!other.negativeSearchScope || other.negativeSearchScope.trim().length === 0) {
					fail("COMPARISON_TRANSITION", `${cap.id}: ${cap.comparison} requires a bound negative-search witness on ${otherName}`);
				}
			}
			if (cap.comparison === "NOT_COMPARABLE") {
				if (!cap.contract || !cap.contract.notComparableReason?.trim()) {
					fail("COMPARISON_TRANSITION", `${cap.id}: NOT_COMPARABLE requires a defined reason/subject boundary`);
				}
			}
		}

		// A declared feature-gate default is side-, profile- and pin-specific and
		// fails closed without a complete, source-bound observation (PV3 + the
		// CHP-02-C1 G1/G2 evidence-integrity corrections):
		//   - a bare string observation is unbound (discovery only), never authority;
		//   - the declared pin must be the pinned comparison commit of that side;
		//   - the observation must carry side + profile + pin + a source anchor that
		//     resolves to a tracked leaf at that pinned snapshot;
		//   - several observations for one flag are disambiguated by actual
		//     identity (side/profile/pin), never by global string equality.
		if (cap.gate) {
			const g = cap.gate;
			const gateFail = (message: string) => fail("GATE_DEFAULT", `${cap.id}: gate ${g.flag} ${message}`);
			if (!g.side || !g.profile || !g.pin || !OID.test(g.pin)) {
				gateFail("must bind side, profile and a well-formed pin");
			} else {
				const pinned = catalogue.repositories[g.side];
				if (!pinned || pinned.commit !== g.pin) {
					gateFail(`declares commit ${g.pin} which is not the pinned ${g.side} comparison commit`);
				}
				const raw = gateObservations?.[g.flag];
				if (raw === undefined) {
					gateFail(`declared ${g.defaultAtPin} but no source-bound observation exists`);
				} else if (typeof raw === "string") {
					gateFail(`observation is an unbound string (${raw === g.defaultAtPin ? "matching" : "mismatched"}) and is discovery-only, not authority for a concrete default`);
				} else {
					const candidates: readonly GateObservation[] = Array.isArray(raw)
						? (raw as readonly GateObservation[])
						: [raw as GateObservation];
					const matching = candidates.filter(
						(o) => o.side === g.side && o.profile === g.profile && o.pin === g.pin,
					);
					if (matching.length === 0) {
						gateFail(`has no observation bound to side=${g.side} profile=${g.profile} pin=${g.pin} (incomplete or mismatched identity provenance)`);
					} else if (matching.length > 1) {
						gateFail(`has ${matching.length} observations for the same identity (ambiguous provenance)`);
					} else {
						const obs = matching[0]!;
						if (obs.default !== g.defaultAtPin) {
							gateFail(`declared ${g.defaultAtPin} but observed ${obs.default}`);
						}
						const source = obs.source;
						if (!source || source.trim().length === 0) {
							gateFail(`observation carries no pinned source anchor`);
						} else {
							const snap = inventory.snapshots.find(
								(s) => snapshotRepository(s, inventory.repositories) === g.side && s.commit === g.pin,
							);
							const rows = snap ? leaves[snap.key] : undefined;
							if (!snap || !rows) {
								gateFail(`source anchor ${source} has no resolvable pinned snapshot for ${g.side}@${g.pin}`);
							} else if (!rows.some((r) => r.path === source)) {
								gateFail(`source anchor ${source} does not resolve to a tracked leaf at the pinned tree`);
							}
						}
					}
				}
			}
		}
	}

	// --- coverage rows ----------------------------------------------------
	if (coverage.schema_version !== 1) fail("COVERAGE_ROWS", `coverage schema_version ${coverage.schema_version}`);
	for (const row of coverage.rows) {
		if (!["EXAMINED", "PARTIAL", "PENDING"].includes(row.status)) {
			fail("COVERAGE_ROWS", `coverage row ${row.id}: bad status ${row.status}`);
		}
		if (row.status === "PENDING" && row.note.trim().length === 0) {
			fail("COVERAGE_ROWS", `coverage row ${row.id}: PENDING without an explicit note`);
		}
	}

	return { ok: failures.length === 0, failures };
}

/** Load the committed inventory documents from the repository root. */
export function loadRepositoryDocuments(root: string): ValidationInput {
	const dir = join(root, "factory/inventories/harness-parity");
	const inventory = JSON.parse(readFileSync(join(dir, "source-inventory.json"), "utf8")) as InventoryDocument;
	const catalogue = JSON.parse(readFileSync(join(dir, "capabilities.json"), "utf8")) as CatalogueDocument;
	const coverage = JSON.parse(readFileSync(join(dir, "coverage.json"), "utf8")) as CoverageDocument;

	const leaves: Record<string, LeafIndexEntry[]> = {};
	const dirs: Record<string, { path: string; objectId: string }[]> = {};
	for (const snapshot of inventory.snapshots) {
		const leafPath = join(root, snapshot.leavesFile);
		if (existsSync(leafPath)) {
			const lines = readFileSync(leafPath, "utf8").split("\n").slice(1).filter(Boolean);
			leaves[snapshot.key] = lines.map((line) => {
				const [path, mode, objectType, objectId, size, classification, ruleId] = line.split("\t");
				return {
					path: path as string,
					mode: mode as string,
					objectType: objectType === "commit" ? "commit" : "blob",
					objectId: objectId as string,
					sizeBytes: size === "" || size === undefined ? null : Number.parseInt(size, 10),
					classification: classification as string,
					ruleId: ruleId as string,
				};
			});
		}
		const dirPath = join(dir, "leaves", `${snapshot.key}.dirs.tsv`);
		if (existsSync(dirPath)) {
			dirs[snapshot.key] = readFileSync(dirPath, "utf8")
				.split("\n")
				.slice(1)
				.filter(Boolean)
				.map((line) => {
					const [path, objectId] = line.split("\t");
					return { path: path as string, objectId: objectId as string };
				});
		}
	}

	const gatePath = join(dir, "feature-gate-observations.json");
	const gateObservations = existsSync(gatePath)
		? (JSON.parse(readFileSync(gatePath, "utf8")) as { observations: Record<string, string> }).observations
		: undefined;

	return { inventory, catalogue, coverage, leaves, dirs, gateObservations };
}

function main(): number {
	const root = process.cwd();
	const input = loadRepositoryDocuments(root);
	const result = validate(input);
	process.stdout.write(
		JSON.stringify(
			{
				result: result.ok ? "PASS" : "FAIL",
				capabilities: input.catalogue.capabilities.length,
				coverageRows: input.coverage.rows.length,
				snapshots: Object.fromEntries(
					Object.entries(input.leaves).map(([k, v]) => [k, v.length]),
				),
				failureCount: result.failures.length,
				failures: result.failures.slice(0, 50),
			},
			null,
			1,
		) + "\n",
	);
	return result.ok ? 0 : 1;
}

if (import.meta.main) {
	process.exit(main());
}
