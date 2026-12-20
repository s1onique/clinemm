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

import { createHash } from "node:crypto"
import type { TWLSnapshotJson, TWLWorkItemJson } from "./elm-bridge"
import { TWL_TERMINAL_TELEMETRY_MAX_TEXT } from "./terminal-telemetry-projection"

/** The committed decomposition schema version. */
export const TWL_COMMITTED_DECOMPOSITION_SCHEMA_VERSION = 1

/** Default and ceiling bounds for the emitted graph. */
export const TWL_DECOMPOSITION_DEFAULT_MAX_NODES = 128
export const TWL_DECOMPOSITION_MAX_NODES_CEILING = 256
export const TWL_DECOMPOSITION_DEFAULT_MAX_EDGES = 512
export const TWL_DECOMPOSITION_MAX_EDGES_CEILING = 1024
export const TWL_DECOMPOSITION_DEFAULT_MAX_BYTES = 32 * 1024
export const TWL_DECOMPOSITION_MAX_BYTES_CEILING = 128 * 1024
export const TWL_DECOMPOSITION_DEFAULT_MAX_ID_CHARS = 96
export const TWL_DECOMPOSITION_MAX_ID_CHARS_CEILING = 240
/** Aligns with the incumbent terminal telemetry text bound. */
export const TWL_DECOMPOSITION_DEFAULT_MAX_TEXT_CHARS = TWL_TERMINAL_TELEMETRY_MAX_TEXT
export const TWL_DECOMPOSITION_MAX_TEXT_CHARS_CEILING = 512
export const TWL_DECOMPOSITION_DEFAULT_MAX_UNRESOLVED_REFERENCES = 32
export const TWL_DECOMPOSITION_MAX_OMITTED_NODE_IDS = 32
export const TWL_DECOMPOSITION_MAX_BLOCKER_DETAILS = 16

/** The meaning of the graph, stated once so it travels with the data. */
export const TWL_COMMITTED_DECOMPOSITION_INTERPRETATION =
	"the committed decomposition graph is derived from ONE committed Task Work Ledger snapshot revision; it is structural observation of the ledger, not scheduling, transition authority or semantic progress"

/** Where the captured snapshot came from at the capture boundary. */
export type TWLCommittedDecompositionOrigin = "live" | "retained" | "unavailable"

/** Whether the emitted graph is complete relative to the observed snapshot. */
export type TWLCommittedDecompositionCoverage = "complete" | "truncated" | "unavailable"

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
	/** Unique nodes observed but not emitted. */
	readonly nodeCount: number
	/** Presented identities of up to 32 omitted nodes. */
	readonly nodeIds: readonly string[]
	/** True when more omitted node identities exist than were listed. */
	readonly nodeIdsTruncated: boolean
	/** Observed edges not emitted, for any reason. */
	readonly edgeCount: number
	/** Edges omitted because an endpoint was not emitted. */
	readonly edgeCountWithOmittedEndpoint: number
	readonly edgeCountDueToEdgeLimit: number
	readonly edgeCountDueToByteLimit: number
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
	readonly nodesObserved: number
	readonly nodesEmitted: number
	readonly edgesObserved: number
	readonly edgesEmitted: number
	readonly limits: TWLCommittedDecompositionLimits
	readonly omitted: TWLCommittedDecompositionOmitted
	readonly nodes: readonly TWLCommittedDecompositionNode[]
	readonly edges: readonly TWLCommittedDecompositionEdge[]
	readonly unresolvedReferences: readonly TWLCommittedDecompositionUnresolvedReference[]
	/** Deterministic scoped aliases that replaced unsafe/colliding identifiers. */
	readonly identifierAliases: readonly { readonly alias: string; readonly reason: string }[]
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
	readonly maxIdChars?: number
	readonly maxTextChars?: number
	readonly maxUnresolvedReferences?: number
	/**
	 * OPTIONAL bounded text capture. Structural metadata only by default: text
	 * is emitted only when this is explicitly `true`, and the record states so.
	 */
	readonly textCapture?: boolean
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

/** A safe identifier token: short, non-empty and free of arbitrary text. */
function isSafeIdentifier(raw: string, maxIdChars: number): boolean {
	if (raw.length === 0 || raw.length > maxIdChars) return false
	if (raw === "." || raw === "..") return false
	return /^[A-Za-z0-9][A-Za-z0-9_.:@/-]*$/.test(raw)
}

interface IdentityTable {
	readonly presented: Map<string, string>
	readonly aliases: readonly { readonly alias: string; readonly reason: string }[]
	readonly reasonCodes: readonly string[]
}

/**
 * Present the raw identifiers of ONE snapshot scope.
 *
 * Safe tokens are presented verbatim so they join with the incumbent TEL-03
 * allocation breakdown. An unsafe identifier (long, containing arbitrary text,
 * control characters or empty) is replaced by a deterministic opaque alias
 * scoped to this session/task, so the same raw identity always maps to the
 * same alias and topology/joins are preserved without leaking the raw text.
 * An alias collision is detected and re-aliased explicitly, never swallowed.
 */
function buildIdentityTable(rawIds: readonly string[], scope: string, maxIdChars: number): IdentityTable {
	const unique = [...new Set(rawIds)].sort()
	const digest = (raw: string, tag: string): string =>
		createHash("sha256").update(`${scope}\u0000${raw}\u0000${tag}`, "utf8").digest("hex")
	const reasonCodes = new Set<string>()
	const candidates = new Map<string, { readonly value: string; readonly reason: string | null }>()
	for (const raw of unique) {
		if (isSafeIdentifier(raw, maxIdChars)) {
			candidates.set(raw, { value: raw, reason: null })
		} else {
			candidates.set(raw, { value: `alias#${digest(raw, "identifier").slice(0, 16)}`, reason: "identifier_aliased" })
			reasonCodes.add("identifier_aliased")
		}
	}
	const byValue = new Map<string, string[]>()
	for (const raw of unique) {
		const value = candidates.get(raw)?.value ?? ""
		const list = byValue.get(value)
		if (list === undefined) byValue.set(value, [raw])
		else list.push(raw)
	}
	for (const [value, raws] of byValue) {
		if (raws.length <= 1) continue
		reasonCodes.add("identifier_collision_aliased")
		const sorted = [...raws].sort()
		sorted.forEach((raw, index) => {
			candidates.set(raw, {
				value: `alias#${digest(raw, `collision:${index}`).slice(0, 24)}`,
				reason: "identifier_collision_aliased",
			})
		})
	}
	const presented = new Map<string, string>()
	const aliases: Array<{ readonly alias: string; readonly reason: string }> = []
	const seenAliases = new Set<string>()
	for (const raw of unique) {
		const candidate = candidates.get(raw)
		const value = candidate?.value ?? ""
		presented.set(raw, value)
		if (candidate?.reason !== null && candidate?.reason !== undefined && !seenAliases.has(value)) {
			seenAliases.add(value)
			aliases.push({ alias: value, reason: candidate.reason })
		}
	}
	aliases.sort((left, right) => compareText(left.alias, right.alias))
	return { presented, aliases, reasonCodes: [...reasonCodes].sort() }
}

function compareText(left: string, right: string): number {
	return left < right ? -1 : left > right ? 1 : 0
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
): TWLCommittedDecomposition {
	const capturedAt = typeof options.capturedAt === "string" ? options.capturedAt : ""
	const origin: TWLCommittedDecompositionOrigin =
		options.origin === "live" || options.origin === "retained" ? options.origin : "unavailable"
	const textEnabled = options.textCapture === true
	const limits: TWLCommittedDecompositionLimits = {
		maxNodes: clampInt(options.maxNodes, TWL_DECOMPOSITION_DEFAULT_MAX_NODES, 1, TWL_DECOMPOSITION_MAX_NODES_CEILING),
		maxEdges: clampInt(options.maxEdges, TWL_DECOMPOSITION_DEFAULT_MAX_EDGES, 1, TWL_DECOMPOSITION_MAX_EDGES_CEILING),
		maxBytes: clampInt(options.maxBytes, TWL_DECOMPOSITION_DEFAULT_MAX_BYTES, 1024, TWL_DECOMPOSITION_MAX_BYTES_CEILING),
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
		return {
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
			nodesEmitted: 0,
			edgesObserved: 0,
			edgesEmitted: 0,
			limits,
			omitted: {
				nodeCount: 0,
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
			reasonCodes: unavailableReasons,
			...(optionalObjective !== undefined ? { objective: optionalObjective } : {}),
			interpretation: TWL_COMMITTED_DECOMPOSITION_INTERPRETATION,
		}
	}

	// The deduplicated node index: a duplicated identity is malformed ledger
	// state and is reported, never silently merged into a second node.
	const itemByRawId = new Map<string, TWLWorkItemJson>()
	const rawNodeIds: string[] = []
	for (const item of rawItems) {
		const rawId = typeof item?.itemId === "string" ? item.itemId : ""
		if (typeof item?.itemId !== "string") reasonCodes.add("malformed_item_identity")
		if (rawId.length === 0) reasonCodes.add("empty_item_identity")
		if (itemByRawId.has(rawId)) {
			reasonCodes.add("duplicate_item_identity")
			continue
		}
		itemByRawId.set(rawId, item)
		rawNodeIds.push(rawId)
	}

	// Every identifier the snapshot references takes part in the identity table.
	const scopeRawIds: string[] = [...rawNodeIds]
	for (const item of itemByRawId.values()) {
		if (typeof item.parentItemId === "string") scopeRawIds.push(item.parentItemId)
		for (const child of Array.isArray(item.childItemIds) ? item.childItemIds : []) {
			if (typeof child === "string") scopeRawIds.push(child)
		}
		for (const dependency of Array.isArray(item.dependencies) ? item.dependencies : []) {
			if (typeof dependency === "string") scopeRawIds.push(dependency)
		}
	}
	if (typeof snapshot.activeItemId === "string" && snapshot.activeItemId.length > 0) {
		scopeRawIds.push(snapshot.activeItemId)
	}
	const identities = buildIdentityTable(scopeRawIds, scope, limits.maxIdChars)
	for (const code of identities.reasonCodes) reasonCodes.add(code)
	const present = (raw: string): string => identities.presented.get(raw) ?? raw
	if (!itemByRawId.has("root")) reasonCodes.add("root_obligation_missing")

	// ---------------------------------------------------------------------
	// NODES
	// ---------------------------------------------------------------------
	interface NodeCandidate {
		readonly node: TWLCommittedDecompositionNode
		readonly bytes: number
	}
	const nodeCandidates: NodeCandidate[] = []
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
		const node: TWLCommittedDecompositionNode = {
			itemId: present(rawId),
			parentItemId: parentRaw === null ? null : present(parentRaw),
			state: boundStructureText(typeof item.state === "string" ? item.state : "unknown", limits.maxTextChars),
			assuranceRequirement: boundOptionalStructureText(item.assuranceRequirement, limits.maxTextChars),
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
		nodeCandidates.push({ node, bytes: JSON.stringify(node).length + 1 })
	}
	nodeCandidates.sort((left, right) => compareText(left.node.itemId, right.node.itemId))

	let usedBytes = 2 // the enclosing array brackets
	const emittedNodes: TWLCommittedDecompositionNode[] = []
	for (const candidate of nodeCandidates) {
		if (emittedNodes.length >= limits.maxNodes) break
		if (usedBytes + candidate.bytes > limits.maxBytes) break
		emittedNodes.push(candidate.node)
		usedBytes += candidate.bytes
	}
	const emittedNodeIds = new Set(emittedNodes.map((node) => node.itemId))
	const nextOmittedNode = nodeCandidates[emittedNodes.length]
	if (nextOmittedNode !== undefined) {
		reasonCodes.add(emittedNodes.length >= limits.maxNodes ? "node_limit_reached" : "byte_limit_reached")
	}

	// ---------------------------------------------------------------------
	// EDGES and UNRESOLVED REFERENCES (from the FULL snapshot, never emitted rows)
	// ---------------------------------------------------------------------
	const edgeByKey = new Map<string, TWLCommittedDecompositionEdge>()
	const unresolved: TWLCommittedDecompositionUnresolvedReference[] = []
	const addEdge = (kind: TWLCommittedDecompositionEdgeKind, fromRaw: string, toRaw: string): void => {
		const from = present(fromRaw)
		const to = present(toRaw)
		const key = `${kind}\u0000${from}\u0000${to}`
		if (!edgeByKey.has(key)) edgeByKey.set(key, { kind, from, to })
	}
	for (const rawId of rawNodeIds) {
		const item = itemByRawId.get(rawId)
		if (item === undefined) continue
		const from = present(rawId)
		const parentRaw = typeof item.parentItemId === "string" && item.parentItemId.length > 0 ? item.parentItemId : null
		if (parentRaw !== null) {
			if (itemByRawId.has(parentRaw)) {
				addEdge("parent_child", parentRaw, rawId)
				const parent = itemByRawId.get(parentRaw)
				const parentListsChild = Array.isArray(parent?.childItemIds) && parent.childItemIds.includes(rawId)
				if (!parentListsChild) reasonCodes.add("parent_child_mismatch")
			} else {
				reasonCodes.add("unresolved_parent_reference")
				unresolved.push({ kind: "parent", from, target: present(parentRaw), reason: "parent_item_absent" })
			}
		}
		for (const child of Array.isArray(item.childItemIds) ? item.childItemIds : []) {
			if (typeof child !== "string") {
				reasonCodes.add("malformed_reference")
				continue
			}
			if (itemByRawId.has(child)) {
				addEdge("parent_child", rawId, child)
				const childItem = itemByRawId.get(child)
				if (childItem?.parentItemId !== rawId) reasonCodes.add("parent_child_mismatch")
			} else {
				reasonCodes.add("unresolved_child_reference")
				unresolved.push({ kind: "child", from, target: present(child), reason: "child_item_absent" })
			}
		}
		for (const dependency of Array.isArray(item.dependencies) ? item.dependencies : []) {
			if (typeof dependency !== "string") {
				reasonCodes.add("malformed_reference")
				continue
			}
			if (itemByRawId.has(dependency)) {
				addEdge("dependency", rawId, dependency)
			} else {
				reasonCodes.add("unresolved_dependency_reference")
				unresolved.push({
					kind: "dependency",
					from,
					target: present(dependency),
					reason: "dependency_item_absent",
				})
			}
		}
	}

	const activeRaw = typeof snapshot.activeItemId === "string" && snapshot.activeItemId.length > 0 ? snapshot.activeItemId : null
	const activeItemId = activeRaw === null ? null : present(activeRaw)
	if (activeRaw !== null && !itemByRawId.has(activeRaw)) {
		reasonCodes.add("active_item_absent")
		unresolved.push({ kind: "active", from: null, target: activeItemId ?? "", reason: "active_item_absent" })
	}
	if (activeItemId !== null && !emittedNodeIds.has(activeItemId)) reasonCodes.add("active_item_omitted")
	const rootItemId = itemByRawId.has("root") ? present("root") : null
	if (rootItemId !== null && !emittedNodeIds.has(rootItemId)) reasonCodes.add("root_obligation_omitted")
	quantum.ownerItemId = activeItemId

	const allEdges = [...edgeByKey.values()].sort((left, right) => {
		return compareText(left.kind, right.kind) || compareText(left.from, right.from) || compareText(left.to, right.to)
	})
	const emittedEdges: TWLCommittedDecompositionEdge[] = []
	let edgeCountWithOmittedEndpoint = 0
	let edgeCountDueToEdgeLimit = 0
	let edgeCountDueToByteLimit = 0
	for (const edge of allEdges) {
		if (!emittedNodeIds.has(edge.from) || !emittedNodeIds.has(edge.to)) {
			edgeCountWithOmittedEndpoint += 1
			continue
		}
		if (emittedEdges.length >= limits.maxEdges) {
			edgeCountDueToEdgeLimit += 1
			continue
		}
		const bytes = JSON.stringify(edge).length + 1
		if (usedBytes + bytes > limits.maxBytes) {
			edgeCountDueToByteLimit += 1
			continue
		}
		emittedEdges.push(edge)
		usedBytes += bytes
	}
	if (edgeCountWithOmittedEndpoint > 0) reasonCodes.add("node_limit_reached")
	if (edgeCountDueToEdgeLimit > 0) reasonCodes.add("edge_limit_reached")
	if (edgeCountDueToByteLimit > 0) reasonCodes.add("byte_limit_reached")

	const sortedUnresolved = [...unresolved].sort((left, right) => {
		return (
			compareText(left.kind, right.kind) ||
			compareText(left.from ?? "", right.from ?? "") ||
			compareText(left.target, right.target) ||
			compareText(left.reason, right.reason)
		)
	})
	const emittedUnresolved = sortedUnresolved.slice(0, limits.maxUnresolvedReferences)
	const unresolvedTruncated = sortedUnresolved.length > emittedUnresolved.length
	if (unresolvedTruncated) reasonCodes.add("unresolved_reference_limit_reached")

	const omittedNodeIds = nodeCandidates.slice(emittedNodes.length).map((candidate) => candidate.node.itemId)
	const omittedNodeIdsShown = omittedNodeIds.slice(0, TWL_DECOMPOSITION_MAX_OMITTED_NODE_IDS)
	const graphTruncated =
		emittedNodes.length < nodeCandidates.length || emittedEdges.length < allEdges.length || unresolvedTruncated
	const sortedReasonCodes = [...reasonCodes].sort()
	return {
		schemaVersion: TWL_COMMITTED_DECOMPOSITION_SCHEMA_VERSION,
		capturedAt,
		origin,
		identity: { sessionId, taskId },
		ledger: { schemaVersion: ledgerSchemaVersion, revision: ledgerRevision },
		coverage: {
			graph: graphTruncated ? "truncated" : "complete",
			complete: !graphTruncated,
			reasonCodes: sortedReasonCodes,
		},
		textCapture,
		rootItemId,
		activeItemId,
		quantum,
		allocationCoverage,
		nodesObserved: rawItems.length,
		nodesEmitted: emittedNodes.length,
		edgesObserved: allEdges.length,
		edgesEmitted: emittedEdges.length,
		limits,
		omitted: {
			nodeCount: omittedNodeIds.length,
			nodeIds: omittedNodeIdsShown,
			nodeIdsTruncated: omittedNodeIds.length > omittedNodeIdsShown.length,
			edgeCount: allEdges.length - emittedEdges.length,
			edgeCountWithOmittedEndpoint,
			edgeCountDueToEdgeLimit,
			edgeCountDueToByteLimit,
			unresolvedReferenceCount: sortedUnresolved.length,
			unresolvedReferencesTruncated: unresolvedTruncated,
		},
		nodes: emittedNodes,
		edges: emittedEdges,
		unresolvedReferences: emittedUnresolved,
		identifierAliases: identities.aliases,
		reasonCodes: sortedReasonCodes,
		...(optionalObjective !== undefined ? { objective: optionalObjective } : {}),
		interpretation: TWL_COMMITTED_DECOMPOSITION_INTERPRETATION,
	}
}
