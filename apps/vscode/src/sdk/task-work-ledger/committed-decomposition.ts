/**
 * ACT-CLINEMM-TDP-01-COMMITTED-DECOMPOSITION-EVIDENCE-01 — the PURE, versioned
 * committed decomposition projection.
 *
 * WHAT THIS IS
 * ------------
 * One committed Task Work Ledger snapshot in, one bounded, privacy-safe
 * STRUCTURAL description of the committed decomposition graph out:
 *
 *   - the canonical committed WORK GRAPH (root, parent/child relations,
 *     dependency relations, active item, pending and zero-round nodes);
 *   - the per-node authority and progress structure (assurance requirement,
 *     verification condition presence, pending request revision, checkpoint
 *     presence/revision, receipt/attestation counts, creation/update revisions);
 *   - the per-node allocation structure (charged rounds, committed expiries,
 *     renewals, yields), WITHOUT recomputing the canonical TEL-03 totals: the
 *     existing allocation accounting remains authoritative and is carried
 *     separately by the same evidence record;
 *   - explicit LIMITS, full observed counts, emitted counts and the exact
 *     reason codes for anything omitted or unresolved.
 *
 * WHY IT EXISTS
 * -------------
 * The incumbent terminal telemetry projection (`projectTerminalTelemetry`)
 * exposes per-item states and counters, but it cannot distinguish a
 * phase-oriented decomposition from a finding-oriented one: two graphs with the
 * same item ids and counters project identically. This module adds the missing
 * TOPOLOGY, derived from the SAME immutable committed snapshot the existing
 * capture already read.
 *
 * WHAT IT IS NOT
 * --------------
 * It is OBSERVATION of the committed ledger, never ledger authority:
 *
 *   - it never mutates the snapshot, never writes state and never advances a
 *     revision;
 *   - it NEVER invents an edge: a relation is emitted only when the committed
 *     snapshot carries it;
 *   - it is DETERMINISTIC: nodes, edges, unresolved references, aliases and
 *     reason codes are all ordered explicitly, so two identical snapshots
 *     serialize identically;
 *   - it is BOUNDED on node, edge, byte and text limits, and the omission is
 *     always reported so a truncated graph can never be read as a complete one;
 *   - UNAVAILABLE IS NOT ZERO: an unknown allocation counter stays `null`.
 *
 * PRIVACY
 * -------
 * The default mode is STRUCTURAL: no title, objective, verification condition,
 * checkpoint summary, next action or blocker text is emitted. Identifiers are
 * bounded; an identifier that is not a safe, short token (or that would collide
 * with another presented identifier) is replaced by a deterministic, SCOPED
 * opaque alias so joins and topology are preserved without leaking arbitrary
 * model-supplied text. Bounded TEXT capture is an explicit opt-in that is
 * marked in the record.
 */

import { Buffer } from "node:buffer"
import { createHash } from "node:crypto"
import type { TWLSnapshotJson, TWLWorkItemJson } from "./elm-bridge"
import { TWL_TERMINAL_TELEMETRY_MAX_TEXT } from "./terminal-telemetry-projection"

/**
 * The committed decomposition schema version.
 *
 * v2 (ACT-CLINEMM-TDP-01-C1) changes three observable contracts:
 *   - every model-authored identifier is presented as a scoped opaque alias
 *     (only the host-owned fixed `root` identifier is presented verbatim);
 *   - the byte budget bounds the COMPLETE UTF-8 serialized record, measured
 *     exactly, not a character-count estimate over selected arrays;
 *   - completeness is truthful: invalid/duplicate/unresolved inputs can never
 *     satisfy `complete`, and observed/unique/emitted/omitted counts conserve.
 *
 * A v1 record remains readable as JSON, but its weaker privacy/budget/
 * completeness guarantees are NOT silently promoted to v2. See
 * `classifyCommittedDecompositionSchema`.
 */
export const TWL_COMMITTED_DECOMPOSITION_SCHEMA_VERSION = 2

/** The legacy subrecord schema version, with weaker guarantees. */
export const TWL_COMMITTED_DECOMPOSITION_LEGACY_SCHEMA_VERSION = 1

/** Default and ceiling bounds for the emitted graph. */
export const TWL_DECOMPOSITION_DEFAULT_MAX_NODES = 128
export const TWL_DECOMPOSITION_MAX_NODES_CEILING = 256
export const TWL_DECOMPOSITION_DEFAULT_MAX_EDGES = 512
export const TWL_DECOMPOSITION_MAX_EDGES_CEILING = 1024
/** The documented EFFECTIVE minimum; a smaller request clamps to this value. */
export const TWL_DECOMPOSITION_MIN_BYTES = 1024
export const TWL_DECOMPOSITION_DEFAULT_MAX_BYTES = 32 * 1024
export const TWL_DECOMPOSITION_MAX_BYTES_CEILING = 128 * 1024
export const TWL_DECOMPOSITION_DEFAULT_MAX_ID_CHARS = 96
export const TWL_DECOMPOSITION_MAX_ID_CHARS_CEILING = 240
/** Aligns with the incumbent terminal telemetry text bound. */
export const TWL_DECOMPOSITION_DEFAULT_MAX_TEXT_CHARS = TWL_TERMINAL_TELEMETRY_MAX_TEXT
export const TWL_DECOMPOSITION_MAX_TEXT_CHARS_CEILING = 512
export const TWL_DECOMPOSITION_DEFAULT_MAX_UNRESOLVED_REFERENCES = 32
export const TWL_DECOMPOSITION_MAX_OMITTED_NODE_IDS = 32
export const TWL_DECOMPOSITION_MAX_ALIAS_DIAGNOSTICS = 128
export const TWL_DECOMPOSITION_MAX_BLOCKER_DETAILS = 16

/** The meaning of the graph, stated once so it travels with the data. */
export const TWL_COMMITTED_DECOMPOSITION_INTERPRETATION =
	"the committed decomposition graph is derived from ONE committed Task Work Ledger snapshot revision; it is structural observation of the ledger, not scheduling, transition authority or semantic progress"

/**
 * The explicit unavailability reason recorded at the existing
 * `committedDecomposition` / `committedDecompositionUnavailableReason`
 * boundary when the mandatory envelope cannot fit the effective byte budget.
 */
export const TWL_COMMITTED_DECOMPOSITION_BUDGET_UNAVAILABLE_REASON =
	"the committed decomposition could not fit its mandatory envelope inside the effective UTF-8 byte budget, so no decomposition was emitted rather than an unbounded or under-counted record"

/** The honest statement of what a legacy v1 subrecord does NOT guarantee. */
export const TWL_COMMITTED_DECOMPOSITION_LEGACY_V1_LIMITATION =
	"schemaVersion 1 predates the C1 contract: it may present model-authored identifiers verbatim, counts only a partial character-length estimate instead of the complete UTF-8 record, and can report a duplicate-identity snapshot as complete"

/**
 * The host-owned fixed identifiers that may be presented verbatim.
 *
 * `root` is created by the host kernel; every other item identifier is
 * model-supplied through `propose_breakdown` and is therefore aliased.
 */
const TWL_HOST_OWNED_FIXED_IDENTIFIERS: ReadonlySet<string> = new Set(["root"])

/** Kernel-owned item state vocabulary (Domain.elm `workStateName`). */
const TWL_KNOWN_ITEM_STATES: ReadonlySet<string> = new Set([
	"pending",
	"in_progress",
	"blocked",
	"awaiting_verification",
	"verified",
	"attested",
	"decomposed",
	"withdrawn",
])

/** Kernel-owned assurance vocabulary. */
const TWL_KNOWN_ASSURANCE_REQUIREMENTS: ReadonlySet<string> = new Set([
	"host_verification",
	"semantic_attestation",
	"executable_verification",
])

/** Where the captured snapshot came from at the capture boundary. */
export type TWLCommittedDecompositionOrigin = "live" | "retained" | "unavailable"

/**
 * Whether the emitted graph is complete relative to the observed snapshot.
 *
 *   complete     valid input, every observed node/relation represented, no
 *                material omission, unresolved reference or auxiliary cut;
 *   truncated    valid input, but a node/edge/unresolved/auxiliary bound cut
 *                some evidence (the cut is explicit in `omitted`/reason codes);
 *   invalid      the observed snapshot is structurally invalid, duplicated,
 *                ambiguous, missing its root or contains unresolved/malformed
 *                references — it can never look like a smaller complete graph;
 *   unavailable  the snapshot could not be read as a projection input.
 */
export type TWLCommittedDecompositionCoverage = "complete" | "truncated" | "invalid" | "unavailable"

/** How a serialized decomposition subrecord's schema version is classified. */
export type TWLCommittedDecompositionSchemaClass = "v2" | "legacy_v1" | "unreadable"

/** The allocation-counter coverage carried by the snapshot. */
export type TWLCommittedDecompositionAllocationCoverage = "tracked" | "partial" | "unavailable"

/** Per-node receipt counts by verdict (a separate namespace from obligations). */
export interface TWLCommittedDecompositionReceiptVerdicts {
	readonly verified: number
	readonly unverified: number
	readonly unavailable: number
	readonly unknown: number
}

/** ONE committed decomposition node. */
export interface TWLCommittedDecompositionNode {
	/** The presented (safe or scoped opaque alias) node identity. */
	readonly itemId: string
	/** The presented parent identity, or `null` when the item has no parent. */
	readonly parentItemId: string | null
	readonly state: string
	readonly assuranceRequirement: string | null
	readonly hasVerificationCondition: boolean
	readonly hasConditionIdentity: boolean
	readonly pendingRequestRevision: number | null
	readonly hasCheckpoint: boolean
	readonly checkpointRevision: number | null
	readonly receiptCount: number
	readonly receiptVerdicts: TWLCommittedDecompositionReceiptVerdicts
	readonly attestationCount: number
	/** Rounds CHARGED to this item (scheduling accounting, not model requests). */
	readonly chargedRoundCount: number
	/** Committed expiries, or `null` when the allocation coverage is unknown. */
	readonly expiryCount: number | null
	/** Committed same-item renewals, or `null` when unknown. */
	readonly renewalCount: number | null
	readonly yieldCount: number
	readonly renewalPending: boolean
	readonly createdRevision: number | null
	readonly updatedRevision: number | null
	/** Observed child/dependency/blocker counts from the snapshot (not emitted). */
	readonly childCount: number
	readonly dependencyCount: number
	readonly blockerCount: number
	readonly withdrawalPresent: boolean
	/** OPT-IN text fields: present ONLY when bounded text capture is enabled. */
	readonly title?: string
	readonly verificationCondition?: string | null
	readonly checkpointSummary?: string | null
	readonly nextAction?: string | null
	readonly blockerDetails?: readonly string[]
}

/** The kinds of relation the committed snapshot actually carries. */
export type TWLCommittedDecompositionEdgeKind = "parent_child" | "dependency"

/** ONE committed relation between two presented node identities. */
export interface TWLCommittedDecompositionEdge {
	readonly kind: TWLCommittedDecompositionEdgeKind
	readonly from: string
	readonly to: string
}

export type TWLCommittedDecompositionReferenceKind = "parent" | "child" | "dependency" | "active"

/** A reference the committed snapshot carries but cannot resolve to a node. */
export interface TWLCommittedDecompositionUnresolvedReference {
	readonly kind: TWLCommittedDecompositionReferenceKind
	readonly from: string | null
	readonly target: string
	readonly reason: string
}

export interface TWLCommittedDecompositionLimits {
	readonly maxNodes: number
	readonly maxEdges: number
	readonly maxBytes: number
	readonly maxIdChars: number
	readonly maxTextChars: number
	readonly maxUnresolvedReferences: number
}

export interface TWLCommittedDecompositionOmitted {
	/** Unique representable nodes observed but not emitted. */
	readonly nodeCount: number
	/** Omitted nodes cut by the configured `maxNodes` bound. */
	readonly nodeCountDueToNodeLimit: number
	/** Omitted nodes cut by the effective byte budget. */
	readonly nodeCountDueToByteLimit: number
	/** Presented identities of up to 32 omitted nodes. */
	readonly nodeIds: readonly string[]
	/** True when more omitted node identities exist than were listed. */
	readonly nodeIdsTruncated: boolean
	/** Resolved unique edges not emitted, for any reason. */
	readonly edgeCount: number
	/** Resolved edges omitted because an endpoint was not emitted. */
	readonly edgeCountWithOmittedEndpoint: number
	/** Resolved edges whose endpoints are emitted but cut by `maxEdges`. */
	readonly edgeCountDueToEdgeLimit: number
	/** Resolved edges whose endpoints are emitted but cut by the byte budget. */
	readonly edgeCountDueToByteLimit: number
	/** Unique unresolved references observed (all kinds). */
	readonly unresolvedReferenceCount: number
	readonly unresolvedReferencesTruncated: boolean
}

/** The bounded text-capture indication carried on every record. */
export interface TWLCommittedDecompositionTextCapture {
	readonly enabled: boolean
	readonly bounded: true
	readonly maxTextChars: number
	readonly includedFields: readonly string[]
}

/** ONE committed decomposition evidence record. */
export interface TWLCommittedDecomposition {
	readonly schemaVersion: number
	readonly capturedAt: string
	readonly origin: TWLCommittedDecompositionOrigin
	readonly identity: { readonly sessionId: string; readonly taskId: string }
	readonly ledger: { readonly schemaVersion: number; readonly revision: number }
	readonly coverage: {
		readonly graph: TWLCommittedDecompositionCoverage
		readonly complete: boolean
		readonly reasonCodes: readonly string[]
	}
	readonly textCapture: TWLCommittedDecompositionTextCapture
	readonly rootItemId: string | null
	readonly activeItemId: string | null
	readonly quantum: {
		readonly roundsUsed: number
		readonly roundLimit: number
		readonly ownerItemId: string | null
	}
	readonly allocationCoverage: TWLCommittedDecompositionAllocationCoverage
	/**
	 * Node-record conservation:
	 *   nodesObserved = nodesUniqueObserved + duplicateNodeRecords + malformedNodeRecords
	 *   nodesUniqueObserved = nodesEmitted + omitted.nodeCount
	 * `nodesObserved` is the RAW input record count (one per `snapshot.items`
	 * entry), never the deduplicated count.
	 */
	readonly nodesObserved: number
	readonly nodesUniqueObserved: number
	readonly nodesEmitted: number
	readonly duplicateNodeRecords: number
	readonly malformedNodeRecords: number
	/**
	 * Resolved-edge conservation:
	 *   edgesObserved = edgesEmitted + omitted.edgeCount
	 * where `edgesObserved` counts UNIQUE resolved canonical edges. Unresolved
	 * and malformed declarations are separate observed facts, never fabricated
	 * resolved edges.
	 */
	readonly edgesObserved: number
	readonly edgesEmitted: number
	readonly duplicateEdgeDeclarations: number
	readonly malformedRelationDeclarations: number
	readonly limits: TWLCommittedDecompositionLimits
	readonly omitted: TWLCommittedDecompositionOmitted
	readonly nodes: readonly TWLCommittedDecompositionNode[]
	readonly edges: readonly TWLCommittedDecompositionEdge[]
	readonly unresolvedReferences: readonly TWLCommittedDecompositionUnresolvedReference[]
	/**
	 * Bounded deterministic scoped aliases that replaced MODEL-SUPPLIED
	 * identifiers. There is deliberately NO raw→alias dictionary: an alias
	 * diagnostic carries only the alias and its reason.
	 */
	readonly identifierAliases: readonly { readonly alias: string; readonly reason: string }[]
	/** How many alias diagnostics exist in total (before the diagnostic bound). */
	readonly identifierAliasesObserved: number
	/** True when `identifierAliases` lists fewer aliases than exist. */
	readonly identifierAliasesTruncated: boolean
	readonly reasonCodes: readonly string[]
	/** OPT-IN: the objective and completion condition, bounded and marked. */
	readonly objective?: {
		readonly objective: string
		readonly completionCondition: string | null
	}
	readonly interpretation: string
}

export interface TWLCommittedDecompositionOptions {
	/** The capture boundary the record was taken at. */
	readonly capturedAt: string
	/** Where the snapshot came from (live binding, retained snapshot, none). */
	readonly origin: TWLCommittedDecompositionOrigin
	readonly maxNodes?: number
	readonly maxEdges?: number
	readonly maxBytes?: number
	/**
	 * Retained for configuration compatibility and reported in `limits`.
	 * Identifier presentation NO LONGER trusts a grammar or length; every
	 * model-authored identifier is presented as a scoped alias.
	 */
	readonly maxIdChars?: number
	readonly maxTextChars?: number
	readonly maxUnresolvedReferences?: number
	/**
	 * OPTIONAL bounded text capture. Structural metadata only by default: text
	 * is emitted only when this is explicitly `true`, and the record states so.
	 */
	readonly textCapture?: boolean
	/**
	 * QUALIFICATION-ONLY seam: substitute the deterministic digest used for
	 * scoped alias presentation so alias COLLISION handling can be exercised
	 * with a synthetic colliding digest. Production capture never supplies it.
	 */
	readonly qualificationIdentityDigest?: TWLScopedIdentityDigest
}

function clampInt(value: number | undefined, fallback: number, min: number, max: number): number {
	if (value === undefined || !Number.isFinite(value)) return fallback
	const floor = Math.floor(value)
	if (floor < min) return min
	if (floor > max) return max
	return floor
}

/**
 * Escape control characters and bound an untrusted presentation value.
 *
 * Used for kernel-owned tokens (state, assurance requirement) and for the
 * OPT-IN text fields only. Identifiers never pass through this function: they
 * are either safe tokens or scoped opaque aliases, so escaping can never
 * create an identifier collision.
 */
function boundStructureText(value: string, limit: number): string {
	const escaped = value
		.replace(/\\/g, "\\\\")
		// biome-ignore lint/suspicious/noControlCharactersInRegex: escaping control characters IS the purpose here
		.replace(/[\u0000-\u001f\u007f-\u009f]/g, (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`)
	if (escaped.length <= limit) return escaped
	return `${escaped.slice(0, Math.max(0, limit - 3))}...`
}

function boundOptionalStructureText(value: unknown, limit: number): string | null {
	if (typeof value !== "string") return null
	return boundStructureText(value, limit)
}

function finiteNumberOrNull(value: unknown): number | null {
	return typeof value === "number" && Number.isFinite(value) ? value : null
}

function stringArrayOf(value: unknown): readonly string[] {
	return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : []
}

/**
 * A deterministic scoped alias digest function.
 *
 * The production function is SHA-256 over `scope`, the raw identifier and a
 * tag. It is a DETERMINISTIC PSEUDONYM, not a cryptographic confidentiality or
 * anonymity guarantee: anyone who knows the scope and can guess the raw value
 * can recompute the alias. No persistent secret key store is introduced here.
 */
export type TWLScopedIdentityDigest = (raw: string, tag: string, scope: string) => string

export interface TWLScopedIdentityAlias {
	readonly alias: string
	readonly reason: string
}

export interface TWLScopedIdentityPresentation {
	/** Injective raw→presented mapping over the observed identity universe. */
	readonly presented: ReadonlyMap<string, string>
	/** Deterministic alias diagnostics (alias + reason only; never raw). */
	readonly aliases: readonly TWLScopedIdentityAlias[]
	/** How many identities were aliased (== `aliases.length`). */
	readonly identifiersAliased: number
	readonly reasonCodes: readonly string[]
}

function defaultIdentityDigest(raw: string, tag: string, scope: string): string {
	return createHash("sha256").update(`${scope}\u0000${raw}\u0000${tag}`, "utf8").digest("hex")
}

/**
 * Present the raw identifiers of ONE snapshot scope.
 *
 * ONLY a proven host-owned fixed identifier (`root`) is presented verbatim.
 * Every other identifier is MODEL-SUPPLIED, so it is replaced by a
 * deterministic opaque alias scoped to this session/task. Character-set
 * admission is NOT confidentiality admission: a model-authored token that
 * matches a "safe" regex is aliased just like free-form text.
 *
 * Injectivity is guaranteed by construction: a candidate that collides with an
 * already-used presented value is deterministically re-aliased (and, if the
 * digest itself still collides, disambiguated with a bounded counter) so the
 * final mapping is single-valued and never silently merges two identities.
 */
export function presentScopedIdentities(
	rawIds: readonly string[],
	scope: string,
	digestHex: TWLScopedIdentityDigest = defaultIdentityDigest,
): TWLScopedIdentityPresentation {
	const unique = [...new Set(rawIds)].sort(compareText)
	const presented = new Map<string, string>()
	const aliases: TWLScopedIdentityAlias[] = []
	const used = new Set<string>()
	const reasonCodes = new Set<string>()
	for (const raw of unique) {
		if (TWL_HOST_OWNED_FIXED_IDENTIFIERS.has(raw)) {
			presented.set(raw, raw)
			used.add(raw)
			continue
		}
		const firstCandidate = `alias#${digestHex(raw, "identifier", scope).slice(0, 16)}`
		let alias = firstCandidate
		let reason = "identifier_aliased"
		if (used.has(firstCandidate)) {
			reason = "identifier_collision_aliased"
			reasonCodes.add("identifier_collision_aliased")
			const base = `alias#${digestHex(raw, "collision", scope).slice(0, 24)}`
			alias = base
			let suffix = 1
			while (used.has(alias)) {
				suffix += 1
				alias = `${base}#${suffix}`
			}
		} else {
			reasonCodes.add("identifier_aliased")
		}
		used.add(alias)
		presented.set(raw, alias)
		aliases.push({ alias, reason })
	}
	aliases.sort((left, right) => compareText(left.alias, right.alias))
	return { presented, aliases, identifiersAliased: aliases.length, reasonCodes: [...reasonCodes].sort() }
}

/**
 * Classify the schema version of a serialized/parsed decomposition subrecord.
 *
 * A v1 record is explicitly classified as legacy so its weaker privacy/budget/
 * completeness guarantees can never be silently assigned to the v2 contract.
 */
export function classifyCommittedDecompositionSchema(value: unknown): TWLCommittedDecompositionSchemaClass {
	if (value === null || typeof value !== "object") return "unreadable"
	const version = (value as { readonly schemaVersion?: unknown }).schemaVersion
	if (version === TWL_COMMITTED_DECOMPOSITION_SCHEMA_VERSION) return "v2"
	if (version === TWL_COMMITTED_DECOMPOSITION_LEGACY_SCHEMA_VERSION) return "legacy_v1"
	return "unreadable"
}

function compareText(left: string, right: string): number {
	return left < right ? -1 : left > right ? 1 : 0
}

function serializedUtf8Bytes(value: unknown): number {
	return Buffer.byteLength(JSON.stringify(value), "utf8")
}

/**
 * Project ONE committed snapshot into the committed decomposition evidence.
 *
 * The function reads the snapshot and nothing else. It allocates no state that
 * survives the call and performs no I/O.
 */
export function projectCommittedDecomposition(
	snapshot: TWLSnapshotJson,
	options: TWLCommittedDecompositionOptions,
): TWLCommittedDecomposition | null {
	const capturedAt = typeof options.capturedAt === "string" ? options.capturedAt : ""
	const origin: TWLCommittedDecompositionOrigin =
		options.origin === "live" || options.origin === "retained" ? options.origin : "unavailable"
	const textEnabled = options.textCapture === true
	const limits: TWLCommittedDecompositionLimits = {
		maxNodes: clampInt(options.maxNodes, TWL_DECOMPOSITION_DEFAULT_MAX_NODES, 1, TWL_DECOMPOSITION_MAX_NODES_CEILING),
		maxEdges: clampInt(options.maxEdges, TWL_DECOMPOSITION_DEFAULT_MAX_EDGES, 1, TWL_DECOMPOSITION_MAX_EDGES_CEILING),
		maxBytes: clampInt(
			options.maxBytes,
			TWL_DECOMPOSITION_DEFAULT_MAX_BYTES,
			TWL_DECOMPOSITION_MIN_BYTES,
			TWL_DECOMPOSITION_MAX_BYTES_CEILING,
		),
		maxIdChars: clampInt(
			options.maxIdChars,
			TWL_DECOMPOSITION_DEFAULT_MAX_ID_CHARS,
			16,
			TWL_DECOMPOSITION_MAX_ID_CHARS_CEILING,
		),
		maxTextChars: clampInt(
			options.maxTextChars,
			TWL_DECOMPOSITION_DEFAULT_MAX_TEXT_CHARS,
			16,
			TWL_DECOMPOSITION_MAX_TEXT_CHARS_CEILING,
		),
		maxUnresolvedReferences: clampInt(
			options.maxUnresolvedReferences,
			TWL_DECOMPOSITION_DEFAULT_MAX_UNRESOLVED_REFERENCES,
			1,
			TWL_DECOMPOSITION_DEFAULT_MAX_UNRESOLVED_REFERENCES,
		),
	}
	const textCapture: TWLCommittedDecompositionTextCapture = {
		enabled: textEnabled,
		bounded: true,
		maxTextChars: limits.maxTextChars,
		includedFields: textEnabled
			? [
					"objective",
					"objectiveCompletionCondition",
					"title",
					"verificationCondition",
					"checkpointSummary",
					"nextAction",
					"blockerDetails",
				]
			: [],
	}
	const reasonCodes = new Set<string>()
	const sessionId = boundStructureText(typeof snapshot.sessionId === "string" ? snapshot.sessionId : "", limits.maxTextChars)
	const taskId = boundStructureText(typeof snapshot.taskId === "string" ? snapshot.taskId : "", limits.maxTextChars)
	const ledgerSchemaVersion = finiteNumberOrNull(snapshot.schemaVersion) ?? 0
	const ledgerRevision = finiteNumberOrNull(snapshot.revision) ?? 0
	const allocationCoverage: TWLCommittedDecompositionAllocationCoverage =
		snapshot.allocationTracking !== true ? "unavailable" : snapshot.allocationHistoryComplete === true ? "tracked" : "partial"
	const quantum = {
		roundsUsed: finiteNumberOrNull(snapshot.quantum?.roundsUsed) ?? 0,
		roundLimit: finiteNumberOrNull(snapshot.quantum?.roundLimit) ?? 0,
		ownerItemId: null as string | null,
	}
	const optionalObjective = textEnabled
		? {
				objective: boundStructureText(String(snapshot.parent?.objective ?? ""), limits.maxTextChars),
				completionCondition: boundOptionalStructureText(snapshot.parent?.completionCondition, limits.maxTextChars),
			}
		: undefined

	const scope = `${typeof snapshot.sessionId === "string" ? snapshot.sessionId : ""}\u0000${
		typeof snapshot.taskId === "string" ? snapshot.taskId : ""
	}`

	const rawItems: readonly TWLWorkItemJson[] = Array.isArray(snapshot.items) ? snapshot.items : []
	if (!Array.isArray(snapshot.items)) {
		reasonCodes.add("snapshot_items_unreadable")
		const unavailableReasons = [...reasonCodes].sort()
		const unavailable: TWLCommittedDecomposition = {
			schemaVersion: TWL_COMMITTED_DECOMPOSITION_SCHEMA_VERSION,
			capturedAt,
			origin,
			identity: { sessionId, taskId },
			ledger: { schemaVersion: ledgerSchemaVersion, revision: ledgerRevision },
			coverage: { graph: "unavailable", complete: false, reasonCodes: unavailableReasons },
			textCapture,
			rootItemId: null,
			activeItemId: null,
			quantum,
			allocationCoverage,
			nodesObserved: 0,
			nodesUniqueObserved: 0,
			nodesEmitted: 0,
			duplicateNodeRecords: 0,
			malformedNodeRecords: 0,
			edgesObserved: 0,
			edgesEmitted: 0,
			duplicateEdgeDeclarations: 0,
			malformedRelationDeclarations: 0,
			limits,
			omitted: {
				nodeCount: 0,
				nodeCountDueToNodeLimit: 0,
				nodeCountDueToByteLimit: 0,
				nodeIds: [],
				nodeIdsTruncated: false,
				edgeCount: 0,
				edgeCountWithOmittedEndpoint: 0,
				edgeCountDueToEdgeLimit: 0,
				edgeCountDueToByteLimit: 0,
				unresolvedReferenceCount: 0,
				unresolvedReferencesTruncated: false,
			},
			nodes: [],
			edges: [],
			unresolvedReferences: [],
			identifierAliases: [],
			identifierAliasesObserved: 0,
			identifierAliasesTruncated: false,
			reasonCodes: unavailableReasons,
			...(optionalObjective !== undefined ? { objective: optionalObjective } : {}),
			interpretation: TWL_COMMITTED_DECOMPOSITION_INTERPRETATION,
		}
		return serializedUtf8Bytes(unavailable) <= limits.maxBytes ? unavailable : null
	}

	// NODE RECORD CLASSIFICATION — a disjoint partition:
	// nodesObserved = uniqueRepresentableNodes + duplicateNodeRecords + malformedNodeRecords
	const itemByRawId = new Map<string, TWLWorkItemJson>()
	const rawNodeIds: string[] = []
	let duplicateNodeRecords = 0
	let malformedNodeRecords = 0
	for (const rawEntry of rawItems as readonly unknown[]) {
		const entry = rawEntry as Partial<TWLWorkItemJson> | null | undefined
		if (entry === null || entry === undefined || typeof entry !== "object") {
			malformedNodeRecords += 1
			reasonCodes.add("malformed_item_identity")
			continue
		}
		if (typeof entry.itemId !== "string") {
			malformedNodeRecords += 1
			reasonCodes.add("malformed_item_identity")
			continue
		}
		if (entry.itemId.length === 0) {
			malformedNodeRecords += 1
			reasonCodes.add("empty_item_identity")
			continue
		}
		if (itemByRawId.has(entry.itemId)) {
			duplicateNodeRecords += 1
			reasonCodes.add("duplicate_item_identity")
			continue
		}
		itemByRawId.set(entry.itemId, entry as TWLWorkItemJson)
		rawNodeIds.push(entry.itemId)
	}

	// RELATION DECLARATIONS — resolved unique edges, unresolved references and
	// malformed declarations are SEPARATE observed facts. Reciprocal consistent
	// parent/child declarations of the same edge are one relation, never two.
	interface RawEdge {
		readonly kind: TWLCommittedDecompositionEdgeKind
		readonly fromRaw: string
		readonly toRaw: string
	}
	interface RawUnresolved {
		readonly kind: TWLCommittedDecompositionReferenceKind
		readonly fromRaw: string | null
		readonly targetRaw: string
		readonly reason: string
	}
	const edgeByRawKey = new Map<string, RawEdge>()
	const unresolvedByRawKey = new Map<string, RawUnresolved>()
	const resolvedClasses = new Map<string, Set<string>>()
	const unresolvedClasses = new Map<string, Set<string>>()
	let duplicateEdgeDeclarations = 0
	let malformedRelationDeclarations = 0
	let parentChildMismatch = false
	const declareResolved = (
		kind: TWLCommittedDecompositionEdgeKind,
		fromRaw: string,
		toRaw: string,
		declarationClass: string,
	): void => {
		const key = `${kind}\u0000${fromRaw}\u0000${toRaw}`
		if (!edgeByRawKey.has(key)) edgeByRawKey.set(key, { kind, fromRaw, toRaw })
		const seen = resolvedClasses.get(key) ?? new Set<string>()
		if (seen.has(declarationClass)) {
			duplicateEdgeDeclarations += 1
			reasonCodes.add("duplicate_relation_declaration")
		}
		seen.add(declarationClass)
		resolvedClasses.set(key, seen)
	}
	const declareUnresolved = (
		kind: TWLCommittedDecompositionReferenceKind,
		fromRaw: string | null,
		targetRaw: string,
		reason: string,
		declarationClass: string,
	): void => {
		const key = `${kind}\u0000${fromRaw ?? ""}\u0000${targetRaw}`
		if (!unresolvedByRawKey.has(key)) unresolvedByRawKey.set(key, { kind, fromRaw, targetRaw, reason })
		const seen = unresolvedClasses.get(key) ?? new Set<string>()
		if (seen.has(declarationClass)) {
			duplicateEdgeDeclarations += 1
			reasonCodes.add("duplicate_relation_declaration")
		}
		seen.add(declarationClass)
		unresolvedClasses.set(key, seen)
	}
	const scopeRawIds: string[] = [...rawNodeIds]

	for (const rawId of rawNodeIds) {
		const item = itemByRawId.get(rawId)
		if (item === undefined) continue
		const parentValue = (item as { parentItemId?: unknown }).parentItemId
		if (typeof parentValue === "string" && parentValue.length > 0) {
			scopeRawIds.push(parentValue)
			if (itemByRawId.has(parentValue)) {
				declareResolved("parent_child", parentValue, rawId, "parent_field")
				const parent = itemByRawId.get(parentValue)
				const parentLists = Array.isArray(parent?.childItemIds) && parent.childItemIds.includes(rawId)
				if (!parentLists) {
					parentChildMismatch = true
					reasonCodes.add("parent_child_mismatch")
				}
			} else {
				reasonCodes.add("unresolved_parent_reference")
				declareUnresolved("parent", rawId, parentValue, "parent_item_absent", "parent_field")
			}
		} else if (parentValue !== undefined && parentValue !== null && parentValue !== "") {
			malformedRelationDeclarations += 1
			reasonCodes.add("malformed_reference")
		}
		const childValue = (item as { childItemIds?: unknown }).childItemIds
		if (childValue !== undefined && childValue !== null && !Array.isArray(childValue)) {
			malformedRelationDeclarations += 1
			reasonCodes.add("malformed_reference")
		}
		for (const childEntry of Array.isArray(childValue) ? childValue : []) {
			if (typeof childEntry !== "string" || childEntry.length === 0) {
				malformedRelationDeclarations += 1
				reasonCodes.add("malformed_reference")
				continue
			}
			scopeRawIds.push(childEntry)
			if (itemByRawId.has(childEntry)) {
				declareResolved("parent_child", rawId, childEntry, "child_list")
				const childItem = itemByRawId.get(childEntry)
				if (childItem?.parentItemId !== rawId) {
					parentChildMismatch = true
					reasonCodes.add("parent_child_mismatch")
				}
			} else {
				reasonCodes.add("unresolved_child_reference")
				declareUnresolved("child", rawId, childEntry, "child_item_absent", "child_list")
			}
		}
		const dependencyValue = (item as { dependencies?: unknown }).dependencies
		if (dependencyValue !== undefined && dependencyValue !== null && !Array.isArray(dependencyValue)) {
			malformedRelationDeclarations += 1
			reasonCodes.add("malformed_reference")
		}
		for (const dependencyEntry of Array.isArray(dependencyValue) ? dependencyValue : []) {
			if (typeof dependencyEntry !== "string" || dependencyEntry.length === 0) {
				malformedRelationDeclarations += 1
				reasonCodes.add("malformed_reference")
				continue
			}
			scopeRawIds.push(dependencyEntry)
			if (itemByRawId.has(dependencyEntry)) {
				declareResolved("dependency", rawId, dependencyEntry, "dependency")
			} else {
				reasonCodes.add("unresolved_dependency_reference")
				declareUnresolved("dependency", rawId, dependencyEntry, "dependency_item_absent", "dependency")
			}
		}
	}
	const activeRaw = typeof snapshot.activeItemId === "string" && snapshot.activeItemId.length > 0 ? snapshot.activeItemId : null
	if (activeRaw !== null) {
		scopeRawIds.push(activeRaw)
		if (!itemByRawId.has(activeRaw)) {
			reasonCodes.add("active_item_absent")
			declareUnresolved("active", null, activeRaw, "active_item_absent", "active_field")
		}
	}
	const rootPresent = itemByRawId.has("root")
	if (!rootPresent) reasonCodes.add("root_obligation_missing")

	// Every identifier the snapshot references takes part in the presentation
	// universe; only the host-owned fixed `root` id is presented verbatim.
	const identities = presentScopedIdentities(scopeRawIds, scope, options.qualificationIdentityDigest)
	for (const code of identities.reasonCodes) reasonCodes.add(code)
	const present = (raw: string): string => {
		const value = identities.presented.get(raw)
		if (value === undefined) throw new Error("identity outside the presentation universe")
		return value
	}

	// ---------------------------------------------------------------------
	// NODES
	// ---------------------------------------------------------------------
	interface NodeCandidate {
		readonly presentedId: string
		readonly node: TWLCommittedDecompositionNode
	}
	const nodeCandidates: NodeCandidate[] = []
	let malformedNodeField = false
	for (const rawId of rawNodeIds) {
		const item = itemByRawId.get(rawId)
		if (item === undefined) continue
		const receipts = Array.isArray(item.receipts) ? item.receipts : []
		const verdicts = { verified: 0, unverified: 0, unavailable: 0, unknown: 0 }
		for (const receipt of receipts) {
			switch (receipt?.verdict) {
				case "verified":
					verdicts.verified += 1
					break
				case "unverified":
					verdicts.unverified += 1
					break
				case "unavailable":
					verdicts.unavailable += 1
					break
				default:
					verdicts.unknown += 1
					break
			}
		}
		const chargedRoundIds = Array.isArray(item.chargedRoundIds) ? item.chargedRoundIds : []
		const checkpoint = item.checkpoint !== null && typeof item.checkpoint === "object" ? item.checkpoint : null
		const expiryCount = allocationCoverage === "unavailable" ? null : (finiteNumberOrNull(item.expiryCount) ?? 0)
		const renewalCount = allocationCoverage === "unavailable" ? null : (finiteNumberOrNull(item.renewalCount) ?? 0)
		const parentRaw = typeof item.parentItemId === "string" && item.parentItemId.length > 0 ? item.parentItemId : null
		const blockerTexts = stringArrayOf(item.blockers)
		const stateValue = (item as { state?: unknown }).state
		let state = "unknown"
		if (typeof stateValue === "string" && TWL_KNOWN_ITEM_STATES.has(stateValue)) state = stateValue
		else {
			malformedNodeField = true
			reasonCodes.add("malformed_item_state")
		}
		const assuranceValue = (item as { assuranceRequirement?: unknown }).assuranceRequirement
		let assuranceRequirement: string | null = null
		if (assuranceValue === undefined || assuranceValue === null) assuranceRequirement = null
		else if (typeof assuranceValue === "string" && TWL_KNOWN_ASSURANCE_REQUIREMENTS.has(assuranceValue)) {
			assuranceRequirement = assuranceValue
		} else {
			malformedNodeField = true
			reasonCodes.add("malformed_assurance_requirement")
		}
		const node: TWLCommittedDecompositionNode = {
			itemId: present(rawId),
			parentItemId: parentRaw === null ? null : present(parentRaw),
			state,
			assuranceRequirement,
			hasVerificationCondition: typeof item.verificationCondition === "string" && item.verificationCondition.length > 0,
			hasConditionIdentity: typeof item.conditionId === "string" && item.conditionId.length > 0,
			pendingRequestRevision: finiteNumberOrNull(item.pendingRequestRevision),
			hasCheckpoint: checkpoint !== null,
			checkpointRevision: checkpoint === null ? null : finiteNumberOrNull(checkpoint.revision),
			receiptCount: receipts.length,
			receiptVerdicts: verdicts,
			attestationCount: Array.isArray(item.attestations) ? item.attestations.length : 0,
			chargedRoundCount: chargedRoundIds.length,
			expiryCount,
			renewalCount,
			yieldCount: finiteNumberOrNull(item.yieldCount) ?? 0,
			renewalPending: item.renewalPending === true,
			createdRevision: finiteNumberOrNull(item.createdRevision),
			updatedRevision: finiteNumberOrNull(item.updatedRevision),
			childCount: Array.isArray(item.childItemIds) ? item.childItemIds.length : 0,
			dependencyCount: Array.isArray(item.dependencies) ? item.dependencies.length : 0,
			blockerCount: Array.isArray(item.blockers) ? item.blockers.length : 0,
			withdrawalPresent: typeof item.withdrawalReason === "string" && item.withdrawalReason.length > 0,
			...(textEnabled
				? {
						title: boundStructureText(typeof item.title === "string" ? item.title : "", limits.maxTextChars),
						verificationCondition: boundOptionalStructureText(item.verificationCondition, limits.maxTextChars),
						checkpointSummary:
							checkpoint === null ? null : boundOptionalStructureText(checkpoint.summary, limits.maxTextChars),
						nextAction: boundOptionalStructureText(item.nextAction, limits.maxTextChars),
						blockerDetails: blockerTexts
							.slice(0, TWL_DECOMPOSITION_MAX_BLOCKER_DETAILS)
							.map((blocker) => boundStructureText(blocker, limits.maxTextChars)),
					}
				: {}),
		}
		if (textEnabled && blockerTexts.length > TWL_DECOMPOSITION_MAX_BLOCKER_DETAILS) {
			reasonCodes.add("blocker_details_truncated")
		}
		nodeCandidates.push({ presentedId: node.itemId, node })
	}
	nodeCandidates.sort((left, right) => compareText(left.presentedId, right.presentedId))

	// ---------------------------------------------------------------------
	// RESOLVED EDGES and UNRESOLVED REFERENCES (from the FULL snapshot)
	// ---------------------------------------------------------------------
	const edgeCandidates: TWLCommittedDecompositionEdge[] = [...edgeByRawKey.values()]
		.map((edge) => ({ kind: edge.kind, from: present(edge.fromRaw), to: present(edge.toRaw) }))
		.sort(
			(left, right) =>
				compareText(left.kind, right.kind) || compareText(left.from, right.from) || compareText(left.to, right.to),
		)
	const unresolvedCandidates: TWLCommittedDecompositionUnresolvedReference[] = [...unresolvedByRawKey.values()]
		.map((reference) => ({
			kind: reference.kind,
			from: reference.fromRaw === null ? null : present(reference.fromRaw),
			target: present(reference.targetRaw),
			reason: reference.reason,
		}))
		.sort(
			(left, right) =>
				compareText(left.kind, right.kind) ||
				compareText(left.from ?? "", right.from ?? "") ||
				compareText(left.target, right.target) ||
				compareText(left.reason, right.reason),
		)
	const allAliases = identities.aliases
	const unresolvedTotal = unresolvedCandidates.length
	const invalidInput =
		malformedNodeRecords > 0 ||
		duplicateNodeRecords > 0 ||
		malformedNodeField ||
		malformedRelationDeclarations > 0 ||
		duplicateEdgeDeclarations > 0 ||
		parentChildMismatch ||
		unresolvedTotal > 0 ||
		!rootPresent
	const rootItemId = rootPresent ? present("root") : null
	const activeItemId = activeRaw === null ? null : present(activeRaw)
	const activePresent = activeRaw !== null && itemByRawId.has(activeRaw)
	quantum.ownerItemId = activeItemId
	const omittedNodeLimit = TWL_DECOMPOSITION_MAX_OMITTED_NODE_IDS
	const aliasLimit = TWL_DECOMPOSITION_MAX_ALIAS_DIAGNOSTICS
	const eligibleEdgeCount = (nodeCount: number): number => {
		if (nodeCount <= 0) return 0
		const ids = new Set(nodeCandidates.slice(0, nodeCount).map((candidate) => candidate.presentedId))
		let count = 0
		for (const edge of edgeCandidates) if (ids.has(edge.from) && ids.has(edge.to)) count += 1
		return count
	}
	interface Selection {
		nodeCount: number
		edgeCount: number
		unresolvedCount: number
		omittedIdsShown: number
		aliasCount: number
	}

	const buildRecord = (selection: Selection): TWLCommittedDecomposition => {
		const limitAllowedNodes = Math.min(nodeCandidates.length, limits.maxNodes)
		const nodeCount = Math.min(selection.nodeCount, limitAllowedNodes)
		const selectedNodes = nodeCandidates.slice(0, nodeCount).map((candidate) => candidate.node)
		const selectedNodeIds = new Set(selectedNodes.map((node) => node.itemId))
		const omittedNodeIdsAll = nodeCandidates.slice(nodeCount).map((candidate) => candidate.presentedId)
		const omittedIdsShownCount = Math.min(selection.omittedIdsShown, omittedNodeIdsAll.length, omittedNodeLimit)
		const omittedIdsShown = omittedNodeIdsAll.slice(0, omittedIdsShownCount)
		const nodeCountDueToNodeLimit = nodeCandidates.length - limitAllowedNodes
		const nodeCountDueToByteLimit = limitAllowedNodes - nodeCount

		const eligibleEdges = edgeCandidates.filter((edge) => selectedNodeIds.has(edge.from) && selectedNodeIds.has(edge.to))
		const limitAllowedEdges = Math.min(eligibleEdges.length, limits.maxEdges)
		const emittedEdgeCount = Math.min(selection.edgeCount, limitAllowedEdges)
		const emittedEdges = eligibleEdges.slice(0, emittedEdgeCount)
		const edgeCountDueToByteLimit = limitAllowedEdges - emittedEdgeCount
		const edgeCountDueToEdgeLimit = eligibleEdges.length - limitAllowedEdges
		const edgeCountWithOmittedEndpoint = edgeCandidates.length - eligibleEdges.length
		const omittedEdgeCount = edgeCandidates.length - emittedEdgeCount

		const limitAllowedUnresolved = Math.min(unresolvedCandidates.length, limits.maxUnresolvedReferences)
		const unresolvedShownCount = Math.min(selection.unresolvedCount, limitAllowedUnresolved)
		const emittedUnresolved = unresolvedCandidates.slice(0, unresolvedShownCount)
		const unresolvedTruncated = unresolvedShownCount < unresolvedCandidates.length
		const unresolvedDueToByte = unresolvedShownCount < limitAllowedUnresolved
		const unresolvedDueToLimit = unresolvedCandidates.length > limits.maxUnresolvedReferences

		const limitAllowedAliases = Math.min(allAliases.length, aliasLimit)
		const aliasesShownCount = Math.min(selection.aliasCount, limitAllowedAliases)
		const emittedAliases = allAliases.slice(0, aliasesShownCount)
		const aliasTruncated = aliasesShownCount < allAliases.length
		const aliasDueToByte = aliasesShownCount < limitAllowedAliases

		const recordReasonCodes = new Set(reasonCodes)
		if (nodeCountDueToNodeLimit > 0) recordReasonCodes.add("node_limit_reached")
		if (nodeCountDueToByteLimit > 0) recordReasonCodes.add("byte_limit_reached")
		if (edgeCountDueToEdgeLimit > 0) recordReasonCodes.add("edge_limit_reached")
		if (edgeCountDueToByteLimit > 0) recordReasonCodes.add("byte_limit_reached")
		if (unresolvedDueToLimit) recordReasonCodes.add("unresolved_reference_limit_reached")
		if (unresolvedDueToByte) recordReasonCodes.add("byte_limit_reached")
		if (aliasTruncated) recordReasonCodes.add("identifier_alias_diagnostics_truncated")
		if (aliasDueToByte) recordReasonCodes.add("byte_limit_reached")
		const omittedIdsLimitAllowed = Math.min(omittedNodeIdsAll.length, omittedNodeLimit)
		if (omittedIdsShownCount < omittedIdsLimitAllowed) recordReasonCodes.add("byte_limit_reached")
		if (rootItemId !== null && !selectedNodeIds.has(rootItemId)) recordReasonCodes.add("root_obligation_omitted")
		if (activePresent && activeItemId !== null && !selectedNodeIds.has(activeItemId)) {
			recordReasonCodes.add("active_item_omitted")
		}

		const graphTruncated = omittedNodeIdsAll.length > 0 || omittedEdgeCount > 0 || unresolvedTruncated || aliasTruncated
		const graph: TWLCommittedDecompositionCoverage = invalidInput ? "invalid" : graphTruncated ? "truncated" : "complete"
		const sortedReasonCodes = [...recordReasonCodes].sort()

		return {
			schemaVersion: TWL_COMMITTED_DECOMPOSITION_SCHEMA_VERSION,
			capturedAt,
			origin,
			identity: { sessionId, taskId },
			ledger: { schemaVersion: ledgerSchemaVersion, revision: ledgerRevision },
			coverage: { graph, complete: graph === "complete", reasonCodes: sortedReasonCodes },
			textCapture,
			rootItemId,
			activeItemId,
			quantum,
			allocationCoverage,
			nodesObserved: rawItems.length,
			nodesUniqueObserved: nodeCandidates.length,
			nodesEmitted: selectedNodes.length,
			duplicateNodeRecords,
			malformedNodeRecords,
			edgesObserved: edgeCandidates.length,
			edgesEmitted: emittedEdges.length,
			duplicateEdgeDeclarations,
			malformedRelationDeclarations,
			limits,
			omitted: {
				nodeCount: omittedNodeIdsAll.length,
				nodeCountDueToNodeLimit,
				nodeCountDueToByteLimit,
				nodeIds: omittedIdsShown,
				nodeIdsTruncated: omittedIdsShownCount < omittedNodeIdsAll.length,
				edgeCount: omittedEdgeCount,
				edgeCountWithOmittedEndpoint,
				edgeCountDueToEdgeLimit,
				edgeCountDueToByteLimit,
				unresolvedReferenceCount: unresolvedCandidates.length,
				unresolvedReferencesTruncated: unresolvedTruncated,
			},
			nodes: selectedNodes,
			edges: emittedEdges,
			unresolvedReferences: emittedUnresolved,
			identifierAliases: emittedAliases,
			identifierAliasesObserved: allAliases.length,
			identifierAliasesTruncated: aliasTruncated,
			reasonCodes: sortedReasonCodes,
			...(optionalObjective !== undefined ? { objective: optionalObjective } : {}),
			interpretation: TWL_COMMITTED_DECOMPOSITION_INTERPRETATION,
		}
	}

	// Exact whole-record UTF-8 byte selection. The COMPLETE serialized record
	// (envelope + metadata + retained references + diagnostics) is measured at
	// every step; an oversize record is reduced deterministically or fails
	// closed with `null` when even the mandatory envelope does not fit.
	const selection: Selection = {
		nodeCount: Math.min(nodeCandidates.length, limits.maxNodes),
		edgeCount: 0,
		unresolvedCount: Math.min(unresolvedCandidates.length, limits.maxUnresolvedReferences),
		omittedIdsShown: 0,
		aliasCount: Math.min(allAliases.length, aliasLimit),
	}
	selection.edgeCount = Math.min(eligibleEdgeCount(selection.nodeCount), limits.maxEdges)
	selection.omittedIdsShown = Math.min(nodeCandidates.length - selection.nodeCount, omittedNodeLimit)
	let record = buildRecord(selection)
	let recordBytes = serializedUtf8Bytes(record)
	while (recordBytes > limits.maxBytes) {
		if (selection.aliasCount > 0) selection.aliasCount -= 1
		else if (selection.omittedIdsShown > 0) selection.omittedIdsShown -= 1
		else if (selection.unresolvedCount > 0) selection.unresolvedCount -= 1
		else if (selection.edgeCount > 0) selection.edgeCount -= 1
		else if (selection.nodeCount > 0) {
			selection.nodeCount -= 1
			selection.edgeCount = Math.min(selection.edgeCount, eligibleEdgeCount(selection.nodeCount))
		} else break
		record = buildRecord(selection)
		recordBytes = serializedUtf8Bytes(record)
	}
	// Final exact serialized-byte guard: never emit a record over the effective cap.
	if (recordBytes > limits.maxBytes) return null
	return record
}
