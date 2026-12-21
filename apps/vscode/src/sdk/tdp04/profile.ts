/**
 * ACT-CLINEMM-TDP-04 — normalization + aggregation of ONE captured TWL
 * allocation-evidence record into a deterministic, qualified profile.
 *
 * Pure: it reads a parsed record and returns a profile object. No I/O, no
 * clock, no randomness. Every derived number is a `QualifiedCount`/`QualifiedShare`
 * carrying its kind, basis, population and reason codes.
 */

import {
	type ComponentVersions,
	checkedSum,
	classifyRecordVersions,
	exactCount,
	invalidCount,
	knownSubtotalCount,
	lowerBoundCount,
	nonComparableCount,
	type QualifiedCount,
	type QualifiedShare,
	type SchemaClass,
	shareOf,
	unavailableCount,
	unavailableShare,
} from "./core"

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value)
}

function nonNegInt(value: unknown): number | null {
	return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null
}

function anyInt(value: unknown): number | null {
	return typeof value === "number" && Number.isSafeInteger(value) ? value : null
}

function str(value: unknown, max = 256): string | null {
	return typeof value === "string" && value.length > 0 && value.length <= max ? value : null
}

// ---------------------------------------------------------------------------
// Graph analysis (graph v2 only for exact claims; legacy kept as facts-only)
// ---------------------------------------------------------------------------

export interface GraphNodeView {
	readonly itemId: string
	readonly parentItemId: string | null
	readonly state: string
	readonly assuranceRequirement: string | null
	readonly hasVerificationCondition: boolean
	readonly hasCheckpoint: boolean
	readonly receiptCount: number | null
	readonly attestationCount: number | null
	/**
	 * ACT-CLINEMM-TDP-04-C1 (R07) — CHARGED rounds observed for this item, or
	 * `null` when the committed record did not carry a reliable non-negative
	 * safe integer. A missing/invalid counter is NEVER normalized to 0: an
	 * explicit source `0` stays `0`, and an absent value stays `null` so no
	 * downstream total/top/root claim can silently infer a zero charge.
	 */
	readonly chargedRoundCount: number | null
	readonly expiryCount: number | null
	readonly renewalCount: number | null
	readonly yieldCount: number | null
	readonly withdrawalPresent: boolean
	readonly createdRevision: number | null
	readonly updatedRevision: number | null
}

export interface GraphValidation {
	readonly endpointsResolved: boolean
	readonly edgesUnique: boolean
	readonly rooted: boolean
	readonly parentConsistent: boolean
	readonly acyclic: boolean
	readonly valid: boolean
}

interface RawEdge {
	readonly kind: string
	readonly from: string
	readonly to: string
}

function asNode(raw: Record<string, unknown>): GraphNodeView | null {
	const itemId = str(raw.itemId)
	if (itemId === null) return null
	const parentRaw = raw.parentItemId
	const parentItemId = parentRaw === null || parentRaw === undefined ? null : str(parentRaw)
	return {
		itemId,
		parentItemId,
		state: str(raw.state) ?? "unknown",
		assuranceRequirement: str(raw.assuranceRequirement),
		hasVerificationCondition: raw.hasVerificationCondition === true,
		hasCheckpoint: raw.hasCheckpoint === true,
		receiptCount: nonNegInt(raw.receiptCount),
		attestationCount: nonNegInt(raw.attestationCount),
		chargedRoundCount: nonNegInt(raw.chargedRoundCount),
		expiryCount: anyInt(raw.expiryCount),
		renewalCount: anyInt(raw.renewalCount),
		yieldCount: nonNegInt(raw.yieldCount),
		withdrawalPresent: raw.withdrawalPresent === true,
		createdRevision: anyInt(raw.createdRevision),
		updatedRevision: anyInt(raw.updatedRevision),
	}
}

function asEdge(raw: Record<string, unknown>): RawEdge | null {
	const kind = str(raw.kind)
	const from = str(raw.from)
	const to = str(raw.to)
	if (kind === null || from === null || to === null) return null
	return { kind, from, to }
}

export interface GraphProfile {
	readonly class: SchemaClass
	readonly emittedNodes: QualifiedCount
	readonly parentChildEdges: QualifiedCount
	readonly dependencyEdges: QualifiedCount
	readonly nodesObserved: QualifiedCount
	readonly nodesConservation: {
		readonly observed: number | null
		readonly unique: number | null
		readonly emitted: number | null
		readonly omitted: number | null
		readonly duplicate: number | null
		readonly malformed: number | null
		readonly conserved: boolean
	}
	readonly edgesConservation: {
		readonly observed: number | null
		readonly emitted: number | null
		readonly omitted: number | null
		readonly conserved: boolean
	}
	readonly rootPresent: boolean
	readonly rootChildCount: QualifiedCount
	readonly maxFanout: QualifiedCount
	readonly maxDepth: QualifiedCount
	readonly states: Readonly<Record<string, number>>
	readonly assurance: Readonly<Record<string, number>>
	readonly settledStates: { readonly verified: number; readonly attested: number }
	readonly validation: GraphValidation
	readonly coverageGraph: string | null
	readonly coverageComplete: boolean
	readonly reasonCodes: readonly string[]
	readonly nodes: readonly GraphNodeView[]
}

export function analyzeGraph(record: Record<string, unknown>): GraphProfile | null {
	const versions = classifyRecordVersions(record)
	const graph = record.committedDecomposition
	if (!isRecord(graph)) return null
	const graphClass = versions.graph.class
	const rawNodes = Array.isArray(graph.nodes) ? graph.nodes : []
	const rawEdges = Array.isArray(graph.edges) ? graph.edges : []
	const parsedNodes: GraphNodeView[] = []
	let malformedNodeRecordsDerived = 0
	for (const n of rawNodes) {
		if (isRecord(n)) {
			const view = asNode(n)
			if (view !== null) parsedNodes.push(view)
			else malformedNodeRecordsDerived += 1
		} else {
			malformedNodeRecordsDerived += 1
		}
	}
	// Deduplicate by item identity, but REJECT duplicates instead of silently
	// filtering them into an apparently complete graph (R08).
	const nodeById = new Map<string, GraphNodeView>()
	let duplicateNodeRecordsDerived = 0
	for (const view of parsedNodes) {
		if (nodeById.has(view.itemId)) duplicateNodeRecordsDerived += 1
		else nodeById.set(view.itemId, view)
	}
	const nodes: GraphNodeView[] = [...nodeById.values()]
	const nodeIds = new Set(nodeById.keys())
	const parsedEdges: RawEdge[] = []
	let malformedEdgeDeclarationsDerived = 0
	for (const e of rawEdges) {
		if (isRecord(e)) {
			const edge = asEdge(e)
			if (edge !== null) parsedEdges.push(edge)
			else malformedEdgeDeclarationsDerived += 1
		} else {
			malformedEdgeDeclarationsDerived += 1
		}
	}
	const edgeByKey = new Map<string, RawEdge>()
	let duplicateEdgeDeclarationsDerived = 0
	for (const e of parsedEdges) {
		const key = `${e.kind}\u0000${e.from}\u0000${e.to}`
		if (edgeByKey.has(key)) duplicateEdgeDeclarationsDerived += 1
		else edgeByKey.set(key, e)
	}
	const edges: RawEdge[] = [...edgeByKey.values()]
	const edgesUnique = duplicateEdgeDeclarationsDerived === 0
	const pcEdges = edges.filter((e) => e.kind === "parent_child")
	const depEdges = edges.filter((e) => e.kind === "dependency")
	const coverage = isRecord(graph.coverage) ? graph.coverage : null
	const coverageGraph = coverage ? str(coverage.graph) : null
	const coverageComplete = coverage ? coverage.complete === true : false
	const coverageReasonCodesEmpty = coverage && Array.isArray(coverage.reasonCodes) ? coverage.reasonCodes.length === 0 : true
	const endpointsResolved = edges.every((e) => nodeIds.has(e.from) && nodeIds.has(e.to))
	const rootItemId = str(graph.rootItemId)
	const rootPresent = rootItemId !== null && nodeIds.has(rootItemId)
	const incomingPc = new Map<string, number>()
	for (const e of pcEdges) incomingPc.set(e.to, (incomingPc.get(e.to) ?? 0) + 1)
	let parentConsistent = rootPresent
	if (rootPresent) {
		for (const n of nodes) {
			const inc = incomingPc.get(n.itemId) ?? 0
			if (n.itemId === rootItemId) {
				if (inc !== 0) parentConsistent = false
			} else if (inc !== 1) {
				parentConsistent = false
			}
		}
	}
	let acyclic = false
	if (endpointsResolved && nodes.length > 0) {
		const children = new Map<string, string[]>()
		const indeg = new Map<string, number>()
		for (const n of nodes) indeg.set(n.itemId, 0)
		for (const e of pcEdges) {
			const list = children.get(e.from) ?? []
			list.push(e.to)
			children.set(e.from, list)
			indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1)
		}
		const queue: string[] = []
		for (const [id, d] of indeg) if (d === 0) queue.push(id)
		let visited = 0
		while (queue.length > 0) {
			const cur = queue.shift()
			if (cur === undefined) break
			visited += 1
			for (const child of children.get(cur) ?? []) {
				const d = (indeg.get(child) ?? 0) - 1
				indeg.set(child, d)
				if (d === 0) queue.push(child)
			}
		}
		acyclic = visited === nodes.length
	}
	const noDuplicateOrMalformed =
		duplicateNodeRecordsDerived === 0 &&
		malformedNodeRecordsDerived === 0 &&
		duplicateEdgeDeclarationsDerived === 0 &&
		malformedEdgeDeclarationsDerived === 0
	const valid = endpointsResolved && edgesUnique && rootPresent && parentConsistent && acyclic && noDuplicateOrMalformed
	return buildGraphProfile(graph, graphClass, nodes, pcEdges, depEdges, edges.length, valid, {
		rootItemId,
		rootPresent,
		coverageGraph,
		coverageComplete,
		coverageReasonCodesEmpty,
		endpointsResolved,
		edgesUnique,
		acyclic,
		parentConsistent,
	})
}

interface GraphStructure {
	readonly rootItemId: string | null
	readonly rootPresent: boolean
	readonly coverageGraph: string | null
	readonly coverageComplete: boolean
	readonly coverageReasonCodesEmpty: boolean
	readonly endpointsResolved: boolean
	readonly edgesUnique: boolean
	readonly acyclic: boolean
	readonly parentConsistent: boolean
}

function buildGraphProfile(
	graph: Record<string, unknown>,
	graphClass: SchemaClass,
	nodes: readonly GraphNodeView[],
	pcEdges: readonly RawEdge[],
	depEdges: readonly RawEdge[],
	uniqueEdgeCount: number,
	valid: boolean,
	s: GraphStructure,
): GraphProfile {
	const childCounts = new Map<string, number>()
	for (const e of pcEdges) childCounts.set(e.from, (childCounts.get(e.from) ?? 0) + 1)
	const fanoutValues = [...childCounts.values()]
	const maxFanoutRaw = fanoutValues.length === 0 ? 0 : Math.max(...fanoutValues)
	const rootChildCountRaw = s.rootItemId !== null ? (childCounts.get(s.rootItemId) ?? 0) : 0

	let maxDepthRaw: number | null = null
	let witnessDepth = -1
	const rootReachable = s.rootPresent && s.endpointsResolved && s.acyclic && s.parentConsistent
	if (rootReachable && s.rootItemId !== null) {
		const children = new Map<string, string[]>()
		for (const e of pcEdges) {
			const list = children.get(e.from) ?? []
			list.push(e.to)
			children.set(e.from, list)
		}
		const depth = new Map<string, number>([[s.rootItemId, 0]])
		const queue: string[] = [s.rootItemId]
		let best = 0
		while (queue.length > 0) {
			const cur = queue.shift()
			if (cur === undefined) break
			const d = depth.get(cur) ?? 0
			if (d > best) best = d
			for (const child of children.get(cur) ?? []) {
				if (!depth.has(child)) {
					depth.set(child, d + 1)
					queue.push(child)
				}
			}
		}
		maxDepthRaw = best
		witnessDepth = best
	}

	const states: Record<string, number> = {}
	const assurance: Record<string, number> = {}
	for (const n of nodes) {
		states[n.state] = (states[n.state] ?? 0) + 1
		const a = n.assuranceRequirement ?? "unknown"
		assurance[a] = (assurance[a] ?? 0) + 1
	}

	const omitted = isRecord(graph.omitted) ? graph.omitted : null
	const nodesObserved = nonNegInt(graph.nodesObserved)
	const nodesUnique = nonNegInt(graph.nodesUniqueObserved)
	const nodesEmittedRaw = nonNegInt(graph.nodesEmitted)
	const omittedNodeCount = omitted ? nonNegInt(omitted.nodeCount) : null
	const duplicate = nonNegInt(graph.duplicateNodeRecords)
	const malformed = nonNegInt(graph.malformedNodeRecords)
	const edgesObservedRaw = nonNegInt(graph.edgesObserved)
	const edgesEmittedRaw = nonNegInt(graph.edgesEmitted)
	const omittedEdgeCount = omitted ? nonNegInt(omitted.edgeCount) : null
	const unresolvedReferenceCount = omitted ? nonNegInt(omitted.unresolvedReferenceCount) : null
	const unresolvedReferencesNonEmpty = Array.isArray(graph.unresolvedReferences) && graph.unresolvedReferences.length > 0
	// ACT-CLINEMM-TDP-04-C1 (R08) — producer conservation equations:
	//   nodesObserved  = nodesUniqueObserved + duplicateNodeRecords + malformedNodeRecords
	//   nodesUniqueObserved = nodesEmitted + omitted.nodeCount
	//   edgesObserved  = edgesEmitted + omitted.edgeCount
	// and the emitted cardinality must equal the parsed validated unique records.
	const nodesConserved =
		nodesObserved !== null &&
		nodesUnique !== null &&
		nodesEmittedRaw !== null &&
		omittedNodeCount !== null &&
		duplicate !== null &&
		malformed !== null &&
		nodesObserved === nodesUnique + duplicate + malformed &&
		nodesUnique === nodesEmittedRaw + omittedNodeCount &&
		nodesEmittedRaw === nodes.length
	const edgesConserved =
		edgesObservedRaw !== null &&
		edgesEmittedRaw !== null &&
		omittedEdgeCount !== null &&
		edgesObservedRaw === edgesEmittedRaw + omittedEdgeCount &&
		edgesEmittedRaw === uniqueEdgeCount
	return finishGraphProfile(graphClass, nodes, pcEdges, depEdges, valid, s, {
		maxFanoutRaw,
		rootChildCountRaw,
		maxDepthRaw,
		witnessDepth,
		states,
		assurance,
		nodesObserved,
		nodesUnique,
		nodesEmittedRaw,
		omittedNodeCount,
		duplicate,
		malformed,
		edgesObservedRaw,
		edgesEmittedRaw,
		omittedEdgeCount,
		unresolvedReferenceCount,
		unresolvedReferencesNonEmpty,
		nodesConserved,
		edgesConserved,
	})
}

interface GraphFacts {
	readonly maxFanoutRaw: number
	readonly rootChildCountRaw: number
	readonly maxDepthRaw: number | null
	readonly witnessDepth: number
	readonly states: Readonly<Record<string, number>>
	readonly assurance: Readonly<Record<string, number>>
	readonly nodesObserved: number | null
	readonly nodesUnique: number | null
	readonly nodesEmittedRaw: number | null
	readonly omittedNodeCount: number | null
	readonly duplicate: number | null
	readonly malformed: number | null
	readonly edgesObservedRaw: number | null
	readonly edgesEmittedRaw: number | null
	readonly omittedEdgeCount: number | null
	readonly unresolvedReferenceCount: number | null
	readonly unresolvedReferencesNonEmpty: boolean
	readonly nodesConserved: boolean
	readonly edgesConserved: boolean
}

function finishGraphProfile(
	graphClass: SchemaClass,
	nodes: readonly GraphNodeView[],
	pcEdges: readonly RawEdge[],
	depEdges: readonly RawEdge[],
	valid: boolean,
	s: GraphStructure,
	f: GraphFacts,
): GraphProfile {
	const v2 = graphClass === "v2"
	// ACT-CLINEMM-TDP-04-C1 (R08) — an EXACT whole-graph claim requires a
	// qualified v2 structurally valid capture with CONSERVED node AND edge
	// counts, no omission/duplicate/malformed/unresolved records and a complete
	// coverage with no reason codes. Depth/fanout computed from the retained
	// edges is only a LOWER BOUND otherwise.
	const exactWhole =
		v2 &&
		s.coverageComplete &&
		s.coverageGraph === "complete" &&
		s.coverageReasonCodesEmpty &&
		valid &&
		f.nodesConserved &&
		f.edgesConserved &&
		f.omittedNodeCount === 0 &&
		f.omittedEdgeCount === 0 &&
		f.duplicate === 0 &&
		f.malformed === 0 &&
		f.unresolvedReferenceCount === 0 &&
		!f.unresolvedReferencesNonEmpty
	const reasons: string[] = []
	if (!v2) reasons.push("graph_not_v2_exact_claims_withheld")
	if (!s.coverageComplete) reasons.push("graph_coverage_not_complete")
	if (!valid) reasons.push("graph_structure_not_validated")
	if (!f.nodesConserved) reasons.push("graph_node_counts_not_conserved")
	if (!f.edgesConserved) reasons.push("graph_edge_counts_not_conserved")
	if (f.omittedNodeCount !== null && f.omittedNodeCount > 0) reasons.push("graph_nodes_omitted")
	if (f.omittedEdgeCount !== null && f.omittedEdgeCount > 0) reasons.push("graph_edges_omitted")
	if (f.unresolvedReferenceCount !== null && f.unresolvedReferenceCount > 0) reasons.push("graph_unresolved_references")
	const legacy = ["legacy_v1_facts_only"]
	const emittedNodes = v2
		? exactCount(nodes.length, "graph_emitted_nodes", "emitted_graph", "nodes", reasons)
		: exactCount(nodes.length, "graph_legacy_emitted_nodes_fact_only", "emitted_graph", "nodes", legacy)
	const parentChildEdges = v2
		? exactCount(pcEdges.length, "graph_parent_child_edges", "emitted_graph", "edges", reasons)
		: exactCount(pcEdges.length, "graph_legacy_parent_child_edges_fact_only", "emitted_graph", "edges", legacy)
	const dependencyEdges = v2
		? exactCount(depEdges.length, "graph_dependency_edges", "emitted_graph", "edges", reasons)
		: exactCount(depEdges.length, "graph_legacy_dependency_edges_fact_only", "emitted_graph", "edges", legacy)
	const maxFanout = v2
		? exactWhole
			? exactCount(f.maxFanoutRaw, "graph_max_validated_direct_fanout", "emitted_graph", "children", [])
			: valid
				? lowerBoundCount(f.maxFanoutRaw, "graph_max_validated_direct_fanout", "emitted_subset", "children", [
						"lower_bound_validated_retained_fanout",
						...reasons,
					])
				: unavailableCount("graph_max_validated_direct_fanout", "emitted_graph", "children", [
						"graph_structure_not_validated",
					])
		: unavailableCount("graph_max_validated_direct_fanout", "emitted_graph", "children", ["legacy_v1_no_v2_fanout_claim"])
	const rootChildCount = !s.rootPresent
		? unavailableCount("graph_root_child_count", "emitted_graph", "children", ["root_absent_or_unresolved"])
		: v2
			? exactWhole
				? exactCount(f.rootChildCountRaw, "graph_root_child_count", "emitted_graph", "children", [])
				: valid
					? lowerBoundCount(f.rootChildCountRaw, "graph_root_child_count", "emitted_subset", "children", [
							"lower_bound_validated_retained_root_children",
							...reasons,
						])
					: unavailableCount("graph_root_child_count", "emitted_graph", "children", ["graph_structure_not_validated"])
			: exactCount(f.rootChildCountRaw, "graph_root_child_count", "emitted_graph", "children", legacy)
	let maxDepth: QualifiedCount
	if (f.maxDepthRaw === null) {
		maxDepth = unavailableCount("graph_root_reachable_depth", "emitted_graph", "depth", [
			"root_absent_or_unresolved_or_invalid_hierarchy",
		])
	} else if (exactWhole) {
		maxDepth = exactCount(f.maxDepthRaw, "graph_root_reachable_parent_child_depth", "whole_emitted_graph", "depth", [
			"path_witness",
		])
	} else {
		maxDepth = lowerBoundCount(f.maxDepthRaw, "graph_root_reachable_parent_child_depth", "emitted_subset", "depth", [
			"lower_bound_path_witness",
			`witness_depth=${f.witnessDepth}`,
			...reasons,
		])
	}
	const settledVerified = f.states.verified ?? 0
	const settledAttested = f.states.attested ?? 0
	return {
		class: graphClass,
		emittedNodes,
		parentChildEdges,
		dependencyEdges,
		nodesObserved:
			f.nodesObserved !== null
				? exactCount(f.nodesObserved, "graph_nodes_observed_raw", "observed_snapshot", "nodes")
				: unavailableCount("graph_nodes_observed_raw", "observed_snapshot", "nodes", ["unavailable"]),
		nodesConservation: {
			observed: f.nodesObserved,
			unique: f.nodesUnique,
			emitted: f.nodesEmittedRaw,
			omitted: f.omittedNodeCount,
			duplicate: f.duplicate,
			malformed: f.malformed,
			conserved: f.nodesConserved,
		},
		edgesConservation: {
			observed: f.edgesObservedRaw,
			emitted: f.edgesEmittedRaw,
			omitted: f.omittedEdgeCount,
			conserved: f.edgesConserved,
		},
		rootPresent: s.rootPresent,
		rootChildCount,
		maxFanout,
		maxDepth,
		states: f.states,
		assurance: f.assurance,
		settledStates: { verified: settledVerified, attested: settledAttested },
		validation: {
			endpointsResolved: s.endpointsResolved,
			edgesUnique: s.edgesUnique,
			rooted: s.rootPresent,
			parentConsistent: s.parentConsistent,
			acyclic: s.acyclic,
			valid,
		},
		coverageGraph: s.coverageGraph,
		coverageComplete: s.coverageComplete,
		reasonCodes: reasons,
		nodes,
	}
}

// ---------------------------------------------------------------------------
// Per-item structural rows (graph-local)
// ---------------------------------------------------------------------------

export interface PerItemRow {
	readonly rowAlias: string
	readonly parentItemId: string | null
	readonly state: string
	readonly assuranceRequirement: string | null
	readonly hasVerificationCondition: boolean
	readonly hasConditionIdentity: boolean
	readonly pendingRequestRevision: number | null
	readonly hasCheckpoint: boolean
	readonly checkpointRevision: number | null
	readonly createdRevision: number | null
	readonly updatedRevision: number | null
	readonly receiptCount: number | null
	readonly attestationCount: number | null
	readonly chargedRoundCount: number | null
	readonly expiryCount: number | null
	readonly renewalCount: number | null
	readonly yieldCount: number | null
	readonly withdrawalPresent: boolean
}

export function buildPerItemRows(record: Record<string, unknown>): PerItemRow[] {
	const graph = record.committedDecomposition
	if (!isRecord(graph) || !Array.isArray(graph.nodes)) return []
	const rows: PerItemRow[] = []
	for (const raw of graph.nodes) {
		if (!isRecord(raw)) continue
		const itemId = str(raw.itemId)
		if (itemId === null) continue
		const parentRaw = raw.parentItemId
		rows.push({
			rowAlias: itemId,
			parentItemId: parentRaw === null || parentRaw === undefined ? null : str(parentRaw),
			state: str(raw.state) ?? "unknown",
			assuranceRequirement: str(raw.assuranceRequirement),
			hasVerificationCondition: raw.hasVerificationCondition === true,
			hasConditionIdentity: raw.hasConditionIdentity === true,
			pendingRequestRevision: anyInt(raw.pendingRequestRevision),
			hasCheckpoint: raw.hasCheckpoint === true,
			checkpointRevision: anyInt(raw.checkpointRevision),
			createdRevision: anyInt(raw.createdRevision),
			updatedRevision: anyInt(raw.updatedRevision),
			receiptCount: nonNegInt(raw.receiptCount),
			attestationCount: nonNegInt(raw.attestationCount),
			chargedRoundCount: nonNegInt(raw.chargedRoundCount),
			expiryCount: anyInt(raw.expiryCount),
			renewalCount: anyInt(raw.renewalCount),
			yieldCount: nonNegInt(raw.yieldCount),
			withdrawalPresent: raw.withdrawalPresent === true,
		})
	}
	rows.sort((a, b) => (a.rowAlias < b.rowAlias ? -1 : a.rowAlias > b.rowAlias ? 1 : 0))
	return rows
}

// ---------------------------------------------------------------------------
// Work concentration (charged rounds: scheduling accounting)
// ---------------------------------------------------------------------------

export interface WorkConcentration {
	readonly rootCharge: QualifiedCount
	readonly top1: { readonly rowAlias: string | null; readonly charge: QualifiedCount }
	readonly emittedSetTotal: QualifiedCount
	readonly denominator: QualifiedShare
	readonly tieBreak: string
	readonly ownerless: {
		readonly rounds: QualifiedCount
		readonly observations: QualifiedCount | null
		readonly window: string | null
	}
	readonly committedTotal: QualifiedCount
	readonly committedBreakdownOmitted: number | null
}

export function analyzeWorkConcentration(record: Record<string, unknown>, graph: GraphProfile | null): WorkConcentration {
	const nodes = graph ? graph.nodes : []
	// ACT-CLINEMM-TDP-04-C1 (R07) — a node whose chargedRoundCount is UNKNOWN
	// (absent/invalid) makes the whole-set total, the top-item rank and any
	// whole-population share NOT exact. We never normalize an unknown counter to
	// zero, never infer a zero charge, and never promote an unknown member out of
	// the population: the known records stay in the denominator population as a
	// lower bound, and the affected aggregate is typed lower_bound/unavailable.
	const unknownMember = nodes.some((n) => n.chargedRoundCount === null)
	const knownCharges = nodes.map((n) => n.chargedRoundCount).filter((c): c is number => c !== null)
	const checkedKnown = checkedSum(knownCharges)
	const totalKnown = checkedKnown.exact && checkedKnown.value !== null ? checkedKnown.value : null

	// Deterministic tie-break over the KNOWN counters only.
	let topAlias: string | null = null
	let topCharge = -1
	for (const n of nodes) {
		if (n.chargedRoundCount === null) continue
		if (n.chargedRoundCount > topCharge || (n.chargedRoundCount === topCharge && topAlias !== null && n.itemId < topAlias)) {
			topCharge = n.chargedRoundCount
			topAlias = n.itemId
		}
	}

	const emittedTotalQ =
		totalKnown === null
			? invalidCount(
					"graph_emitted_charged_round_sum_overflow_or_invalid",
					"graph_emitted_charged_round_sum",
					"emitted_graph",
					"charged_rounds",
				)
			: unknownMember
				? lowerBoundCount(totalKnown, "graph_emitted_charged_round_sum", "emitted_graph", "charged_rounds", [
						"unknown_charged_round_member_excluded_from_total",
					])
				: exactCount(totalKnown, "graph_emitted_charged_round_sum", "emitted_graph", "charged_rounds")

	const rootNode = nodes.find((n) => n.itemId === "root")
	const rootCharge = !rootNode
		? unavailableCount("graph_root_charged_rounds", "emitted_graph", "charged_rounds", ["root_not_emitted"])
		: rootNode.chargedRoundCount === null
			? unavailableCount("graph_root_charged_rounds", "emitted_graph", "charged_rounds", [
					"root_charged_round_count_unknown",
				])
			: exactCount(rootNode.chargedRoundCount, "graph_root_charged_rounds", "emitted_graph", "charged_rounds")

	const top1Charge = unknownMember
		? unavailableCount("graph_top1_node_charged_rounds", "emitted_graph", "charged_rounds", [
				"unknown_charged_round_member_prevents_exact_top_rank",
			])
		: topAlias !== null
			? exactCount(topCharge, "graph_top1_node_charged_rounds", "emitted_graph", "charged_rounds")
			: unavailableCount("graph_top1_node_charged_rounds", "emitted_graph", "charged_rounds", ["no_emitted_nodes"])

	// Root share over the emitted-set denominator (a lower bound on whole-task
	// share when the graph is truncated). Exact whole-task share needs the graph
	// to be complete + conserved, so the denominator is the whole emitted set.
	const rootValue = rootNode && rootNode.chargedRoundCount !== null ? rootNode.chargedRoundCount : null
	let denominator: QualifiedShare
	if (rootValue === null) {
		denominator = unavailableShare(
			"charged_round_share_denominator",
			"emitted_graph",
			[rootNode ? "root_charged_round_count_unknown" : "root_not_emitted"],
			totalKnown,
		)
	} else if (unknownMember || totalKnown === null) {
		denominator = unavailableShare(
			"charged_round_share_denominator",
			"emitted_graph",
			["unknown_charged_round_member_prevents_exact_denominator"],
			totalKnown,
		)
	} else if (totalKnown === 0) {
		denominator = shareOf(rootValue, 0, "charged_round_share_denominator", "emitted_graph", "unavailable")
	} else if (
		graph &&
		graph.class === "v2" &&
		graph.coverageComplete &&
		graph.validation.valid &&
		graph.nodesConservation.conserved &&
		graph.nodesConservation.omitted === 0
	) {
		denominator = shareOf(rootValue, totalKnown, "charged_round_share_denominator", "whole_emitted_graph", "exact")
	} else {
		denominator = shareOf(rootValue, totalKnown, "charged_round_share_denominator", "emitted_graph", "lower_bound", [
			"emitted_set_denominator_may_under_count_whole_task",
		])
	}

	const committed = isRecord(record.committed) ? record.committed : null
	const committedCharged = committed ? nonNegInt(committed.chargedRounds) : null
	const committedTotal =
		committedCharged !== null
			? exactCount(committedCharged, "committed_charged_rounds", "committed_ledger", "charged_rounds")
			: unavailableCount("committed_charged_rounds", "committed_ledger", "charged_rounds", ["committed_accounting_absent"])

	const runtimeObs = isRecord(record.runtimeObservations) ? record.runtimeObservations : null
	const ownerlessRounds = runtimeObs ? nonNegInt(runtimeObs.ownerlessRounds) : null
	const ownerlessObservations = runtimeObs ? nonNegInt(runtimeObs.ownerlessRoundObservations) : null
	const ownerless = {
		rounds:
			ownerlessRounds !== null
				? exactCount(ownerlessRounds, "runtime_ownerless_rounds_binding_lifetime", "binding_lifetime", "charged_rounds")
				: unavailableCount("runtime_ownerless_rounds_binding_lifetime", "binding_lifetime", "charged_rounds", [
						"runtime_observations_absent",
					]),
		observations:
			ownerlessObservations !== null
				? exactCount(ownerlessObservations, "runtime_ownerless_round_observations", "binding_lifetime", "observations")
				: null,
		window: runtimeObs && typeof runtimeObs.window === "string" ? runtimeObs.window : null,
	}

	const breakdown = committed && isRecord(committed.breakdown) ? committed.breakdown : null
	const committedBreakdownOmitted = breakdown ? nonNegInt(breakdown.omittedItemCount) : null

	return {
		rootCharge,
		top1: { rowAlias: topAlias, charge: top1Charge },
		emittedSetTotal: emittedTotalQ,
		denominator,
		tieBreak: "highest_charged_round_count_then_lexicographically_smallest_alias",
		ownerless,
		committedTotal,
		committedBreakdownOmitted,
	}
}

// ---------------------------------------------------------------------------
// Evolution (timeline v2) and settlement/renewal proxies
// ---------------------------------------------------------------------------

const EVENT_CLASSES = [
	"committed_acknowledged",
	"committed_reconciled",
	"refused",
	"not_persisted",
	"commit_unresolved",
	"reconciliation_not_applied",
	"reconciliation_unresolved",
	"baseline_loaded",
] as const

const OPERATION_FAMILIES = [
	"initialize",
	"restore_snapshot",
	"propose_breakdown",
	"decompose_item",
	"admit_relative_obligation",
	"select_item",
	"yield_quantum",
	"block_item",
	"unblock_item",
	"withdraw_item",
	"observe_progress",
	"checkpoint_item",
	"request_verification",
	"consume_verification",
	"record_qualification_evidence",
	"invalidate_qualification_evidence",
	"attest_semantic_completion",
	"record_round",
	"suspend",
	"resume",
	"evaluate_completion",
	"cancel",
	"other",
] as const

export interface EvolutionProfile {
	readonly class: SchemaClass
	readonly exactHistory: boolean
	/**
	 * ACT-CLINEMM-TDP-04-C1 (R03) — whether the timeline's own `scope`
	 * (session/task) matches the SELECTED capture identity. A timeline whose
	 * scope does not match the selected capture is never attributed to it.
	 */
	readonly scopeMatchesCapture: boolean
	readonly eventClassCounts: Readonly<Record<string, number>>
	readonly familyCounts: Readonly<Record<string, number>>
	readonly counts: {
		readonly deliveries: number | null
		readonly duplicates: number | null
		readonly conflicts: number | null
		readonly uniqueEvents: number | null
		readonly uniqueCommits: number | null
		readonly commitsWithoutIdentity: number | null
		readonly retained: number | null
		readonly emittedEvents: number | null
		readonly omittedForExport: number | null
		readonly evicted: number | null
	}
	readonly coverage: {
		readonly timelineObservation: string | null
		readonly taskHistory: string | null
		readonly emittedHistory: string | null
		readonly eventFamilies: string | null
		readonly uniqueCommits: string | null
	}
	readonly snapshot: {
		readonly revision: number | null
		readonly origin: string | null
		readonly startRevision: number | null
		readonly endRevision: number | null
		readonly observationEpoch: string | null
	}
	readonly reasons: readonly string[]
	readonly certifiedCommitEvents: number
	readonly nonCommittedEvents: number
}

export function analyzeEvolution(record: Record<string, unknown>): EvolutionProfile | null {
	const versions = classifyRecordVersions(record)
	const timeline = record.evolutionTimeline
	if (!isRecord(timeline)) return null
	const timelineClass = versions.timeline.class
	const events = Array.isArray(timeline.events) ? timeline.events : []
	const eventClassCounts: Record<string, number> = {}
	const familyCounts: Record<string, number> = {}
	for (const c of EVENT_CLASSES) eventClassCounts[c] = 0
	for (const f of OPERATION_FAMILIES) familyCounts[f] = 0
	let certifiedCommitEvents = 0
	let nonCommittedEvents = 0
	for (const raw of events) {
		if (!isRecord(raw)) continue
		const ec = str(raw.eventClass)
		if (ec !== null) {
			if (ec in eventClassCounts) eventClassCounts[ec] += 1
			else eventClassCounts[ec] = 1
			if (ec === "committed_acknowledged" || ec === "committed_reconciled") certifiedCommitEvents += 1
			else nonCommittedEvents += 1
		}
		const fam = str(raw.family)
		if (fam !== null) {
			if (fam in familyCounts) familyCounts[fam] += 1
			else familyCounts[fam] = 1
		}
	}
	const countsRaw = isRecord(timeline.counts) ? timeline.counts : null
	const covRaw = isRecord(timeline.coverage) ? timeline.coverage : null
	const scope = isRecord(timeline.scope) ? timeline.scope : null
	const counts = {
		deliveries: countsRaw ? anyInt(countsRaw.deliveries) : null,
		duplicates: countsRaw ? anyInt(countsRaw.duplicates) : null,
		conflicts: countsRaw ? anyInt(countsRaw.conflicts) : null,
		uniqueEvents: countsRaw ? anyInt(countsRaw.uniqueEvents) : null,
		uniqueCommits: countsRaw ? anyInt(countsRaw.uniqueCommits) : null,
		commitsWithoutIdentity: countsRaw ? anyInt(countsRaw.commitsWithoutIdentity) : null,
		retained: countsRaw ? anyInt(countsRaw.retained) : null,
		emittedEvents: countsRaw ? anyInt(countsRaw.emittedEvents) : null,
		omittedForExport: countsRaw ? anyInt(countsRaw.omittedForExport) : null,
		evicted: countsRaw ? anyInt(countsRaw.evicted) : null,
	}
	const coverage = {
		timelineObservation: covRaw ? str(covRaw.timelineObservation) : null,
		taskHistory: covRaw ? str(covRaw.taskHistory) : null,
		emittedHistory: covRaw ? str(covRaw.emittedHistory) : null,
		eventFamilies: covRaw ? str(covRaw.eventFamilies) : null,
		uniqueCommits: covRaw ? str(covRaw.uniqueCommits) : null,
	}
	const v2 = timelineClass === "v2"
	const reasons: string[] = []
	const eventRecords = events.filter((e): e is Record<string, unknown> => isRecord(e))
	const observedEventCount = eventRecords.length

	// --- availability / captured snapshot cut ---
	const available = timeline.available !== false
	const snapshotRevision = anyInt(timeline.snapshotRevision)
	const snapshotOrigin = str(timeline.snapshotOrigin)
	const startRevision = anyInt(timeline.startRevision)
	const endRevision = anyInt(timeline.endRevision)
	if (!available) reasons.push("timeline_unavailable_subrecord")
	if (snapshotRevision === null || snapshotRevision < 0) reasons.push("timeline_snapshot_cut_unavailable")
	if (snapshotOrigin !== "live" && snapshotOrigin !== "retained") reasons.push("timeline_snapshot_origin_unavailable")

	// --- scope vs selected capture identity (R03) ---
	const identity = isRecord(record.identity) ? record.identity : null
	const recSession = identity ? str(identity.sessionId) : null
	const recTask = identity ? str(identity.taskId) : null
	const tlSession = scope ? str(scope.sessionId) : null
	const tlTask = scope ? str(scope.taskId) : null
	const scopeMatchesCapture = recSession !== null && recTask !== null && tlSession === recSession && tlTask === recTask
	if (!scopeMatchesCapture) reasons.push("timeline_scope_not_matching_selected_capture")

	// --- coverage flags ---
	if (!v2) reasons.push("timeline_not_v2")
	if (coverage.taskHistory !== "complete") reasons.push("timeline_task_history_not_complete")
	if (coverage.emittedHistory !== "complete") reasons.push("timeline_emitted_history_not_complete")
	const observationComplete = coverage.timelineObservation === "complete_window"
	const observationKnownEmpty = coverage.timelineObservation === "known_empty"
	if (!observationComplete && !observationKnownEmpty) reasons.push("timeline_observation_not_complete")

	// --- count-partition validation (producer namespaces) ---
	const countValues = [
		counts.deliveries,
		counts.duplicates,
		counts.conflicts,
		counts.uniqueEvents,
		counts.uniqueCommits,
		counts.commitsWithoutIdentity,
		counts.retained,
		counts.emittedEvents,
		counts.omittedForExport,
		counts.evicted,
	]
	const countsIntegersPresent = countValues.every((c) => c !== null && c >= 0)
	if (!countsIntegersPresent) reasons.push("timeline_counts_incomplete_or_invalid")
	const countsConserved =
		countsIntegersPresent &&
		counts.retained === (counts.emittedEvents as number) + (counts.omittedForExport as number) &&
		counts.uniqueEvents === (counts.retained as number) + (counts.evicted as number) &&
		counts.deliveries === (counts.uniqueEvents as number) + (counts.duplicates as number) + (counts.conflicts as number) &&
		counts.emittedEvents === observedEventCount
	if (!countsConserved) reasons.push("timeline_counts_not_conserved")
	if (counts.omittedForExport !== null && counts.omittedForExport > 0) reasons.push("timeline_export_truncated")
	if (counts.evicted !== null && counts.evicted > 0) reasons.push("timeline_ring_evicted")
	if (counts.conflicts !== null && counts.conflicts > 0) reasons.push("timeline_conflict_present")
	if (counts.commitsWithoutIdentity !== null && counts.commitsWithoutIdentity > 0)
		reasons.push("timeline_commit_identity_unavailable")
	// --- certified committed successor chain (origin 0 -> captured cut) ---
	interface CommitEventView {
		readonly ordinal: number
		readonly before: number | null
		readonly after: number | null
		readonly identityStatus: string | null
		readonly transitionAlias: string | null
		readonly candidateRevision: number | null
	}
	const commitEvents: CommitEventView[] = []
	let restorePresent = false
	for (const raw of eventRecords) {
		const ec = str(raw.eventClass)
		const fam = str(raw.family)
		if (ec === "baseline_loaded" || fam === "restore_snapshot") restorePresent = true
		if (ec === "committed_acknowledged" || ec === "committed_reconciled") {
			commitEvents.push({
				ordinal: anyInt(raw.ordinal) ?? 0,
				before: anyInt(raw.beforeRevision),
				after: anyInt(raw.afterRevision),
				identityStatus: str(raw.identityStatus),
				transitionAlias: str(raw.transitionAlias),
				candidateRevision: anyInt(raw.candidateRevision),
			})
		}
	}
	commitEvents.sort((a, b) => a.ordinal - b.ordinal)
	let chainOk = true
	const aliasSet = new Set<string>()
	for (const ce of commitEvents) {
		if (ce.identityStatus !== "present" || ce.transitionAlias === null) {
			chainOk = false
			reasons.push("timeline_commit_identity_missing")
		} else if (aliasSet.has(ce.transitionAlias)) {
			chainOk = false
			reasons.push("timeline_commit_identity_duplicate")
		} else {
			aliasSet.add(ce.transitionAlias)
		}
		if (ce.candidateRevision !== null) {
			chainOk = false
			reasons.push("timeline_candidate_revision_in_commit_chain")
		}
		if (ce.before === null || ce.after === null) {
			chainOk = false
			reasons.push("timeline_commit_endpoint_unobserved")
		} else if (ce.after !== ce.before + 1) {
			chainOk = false
			reasons.push("timeline_commit_non_successor")
		}
	}
	for (let i = 1; i < commitEvents.length; i += 1) {
		const prevAfter = commitEvents[i - 1]!.after
		const curBefore = commitEvents[i]!.before
		if (prevAfter === null || curBefore === null || curBefore !== prevAfter) {
			chainOk = false
			reasons.push("timeline_commit_chain_gap")
		}
	}
	const emptyAtCutZero = observationKnownEmpty && snapshotRevision === 0 && commitEvents.length === 0
	const observedStart = commitEvents.length > 0 ? commitEvents[0]!.before : emptyAtCutZero ? 0 : null
	const observedEnd = commitEvents.length > 0 ? commitEvents[commitEvents.length - 1]!.after : emptyAtCutZero ? 0 : null
	const originAtZero = observedStart === 0
	const endpointAtCut = observedEnd !== null && snapshotRevision !== null && observedEnd === snapshotRevision
	if (!originAtZero) reasons.push("timeline_origin_not_revision_zero")
	if (!endpointAtCut) reasons.push("timeline_endpoint_not_at_cut")
	if (restorePresent) reasons.push("timeline_restored_baseline_prefix")

	const distinctCommitIdentities = new Set<string>()
	for (const ce of commitEvents) if (ce.transitionAlias !== null) distinctCommitIdentities.add(ce.transitionAlias)
	const uniqueCommitsMatches = counts.uniqueCommits !== null && counts.uniqueCommits === distinctCommitIdentities.size
	if (!uniqueCommitsMatches) reasons.push("timeline_unique_commits_count_mismatch")

	const exactHistory =
		v2 &&
		available &&
		scopeMatchesCapture &&
		coverage.taskHistory === "complete" &&
		coverage.emittedHistory === "complete" &&
		(observationComplete || observationKnownEmpty) &&
		countsConserved &&
		counts.omittedForExport === 0 &&
		counts.evicted === 0 &&
		counts.conflicts === 0 &&
		counts.commitsWithoutIdentity === 0 &&
		uniqueCommitsMatches &&
		chainOk &&
		originAtZero &&
		endpointAtCut &&
		!restorePresent &&
		snapshotOrigin !== "unavailable"
	return {
		class: timelineClass,
		exactHistory,
		scopeMatchesCapture,
		eventClassCounts,
		familyCounts,
		counts,
		coverage,
		snapshot: {
			revision: snapshotRevision,
			origin: snapshotOrigin,
			startRevision,
			endRevision,
			observationEpoch: scope ? str(scope.observationEpoch) : null,
		},
		reasons,
		certifiedCommitEvents,
		nonCommittedEvents,
	}
}

// ---------------------------------------------------------------------------
// Settlement / renewal proxies + timing/cost limits
// ---------------------------------------------------------------------------

export interface SettlementRenewalProfile {
	readonly settledOutcomes: {
		readonly hostVerified: QualifiedCount
		readonly semanticAttested: QualifiedCount
		readonly note: string
	}
	readonly checkpointUpdates: {
		readonly nodesWithCheckpoint: QualifiedCount
		readonly familyCheckpointEvents: number | null
	}
	readonly allocationBoundaries: {
		readonly expiries: QualifiedCount
		readonly renewals: QualifiedCount
		readonly yields: QualifiedCount
	}
	readonly firstSettlement: {
		readonly kind: "unavailable"
		readonly reasons: readonly string[]
	}
	readonly timing: {
		readonly serviceDuration: {
			readonly knownCount: number | null
			readonly unknownCount: number | null
			readonly subtotal: QualifiedCount
			readonly clockDomain: string | null
			readonly aggregation: string | null
			readonly overlapMeasured: boolean | null
			readonly impliesLogicalWallTime: boolean | null
		}
		readonly wallTime: { readonly kind: "unavailable"; readonly reasons: readonly string[] }
		readonly cost: { readonly kind: "unavailable"; readonly reasons: readonly string[] }
	}
}

export function analyzeSettlementRenewal(
	record: Record<string, unknown>,
	graph: GraphProfile | null,
	evolution: EvolutionProfile | null,
): SettlementRenewalProfile {
	const verified = graph ? graph.settledStates.verified : 0
	const attested = graph ? graph.settledStates.attested : 0
	const hostVerified = graph
		? exactCount(
				verified,
				"graph_state_verified",
				"emitted_graph",
				"nodes",
				graph.class === "v2" ? [] : ["legacy_v1_facts_only"],
			)
		: unavailableCount("graph_state_verified", "emitted_graph", "nodes", ["graph_unavailable"])
	const semanticAttested = graph
		? exactCount(
				attested,
				"graph_state_attested",
				"emitted_graph",
				"nodes",
				graph.class === "v2" ? [] : ["legacy_v1_facts_only"],
			)
		: unavailableCount("graph_state_attested", "emitted_graph", "nodes", ["graph_unavailable"])

	const nodesWithCheckpoint = graph ? graph.nodes.filter((n) => n.hasCheckpoint).length : null
	const checkpointUpdates = {
		nodesWithCheckpoint:
			nodesWithCheckpoint !== null
				? exactCount(nodesWithCheckpoint, "graph_nodes_with_checkpoint", "emitted_graph", "nodes")
				: unavailableCount("graph_nodes_with_checkpoint", "emitted_graph", "nodes", ["graph_unavailable"]),
		familyCheckpointEvents: evolution ? (evolution.familyCounts.checkpoint_item ?? 0) : null,
	}

	const committed = isRecord(record.committed) ? record.committed : null
	const expiries = committed ? anyInt(committed.expiries) : null
	const renewals = committed ? anyInt(committed.renewals) : null
	const yields = committed ? nonNegInt(committed.yields) : null
	const allocationBoundaries = {
		expiries:
			expiries !== null
				? exactCount(expiries, "committed_expiries", "committed_ledger", "expiries")
				: unavailableCount("committed_expiries", "committed_ledger", "expiries", ["committed_expiries_unknown"]),
		renewals:
			renewals !== null
				? exactCount(renewals, "committed_renewals", "committed_ledger", "renewals")
				: unavailableCount("committed_renewals", "committed_ledger", "renewals", ["committed_renewals_unknown"]),
		yields:
			yields !== null
				? exactCount(yields, "committed_yields", "committed_ledger", "yields")
				: unavailableCount("committed_yields", "committed_ledger", "yields", ["committed_accounting_absent"]),
	}

	// First-settlement latency: the committed record carries NO certified
	// settlement boundary clock comparable to a task start, so this stays
	// explicitly unavailable. We never derive timestamps from revisions/rounds.
	const firstSettlement = {
		kind: "unavailable" as const,
		reasons: ["no_certified_settlement_boundary_clock", "no_comparable_start_end_clocks_in_capture"],
	}

	const econ = isRecord(record.attemptEconomics) ? record.attemptEconomics : null
	const sd = econ && isRecord(econ.serviceDuration) ? econ.serviceDuration : null
	const serviceDuration = {
		knownCount: sd ? anyInt(sd.knownCount) : null,
		unknownCount: sd ? anyInt(sd.unknownCount) : null,
		subtotal: sd
			? knownSubtotalCount(
					anyInt(sd.subtotal),
					sd.exact === true,
					"attempt_service_duration_ms_sum",
					"certified_attempts",
					"milliseconds",
					["sum_of_attempt_service_intervals_not_wall_time"],
				)
			: unavailableCount("attempt_service_duration_ms_sum", "certified_attempts", "milliseconds", [
					"service_duration_absent",
				]),
		clockDomain: sd ? str(sd.clockDomain) : null,
		aggregation: sd ? str(sd.aggregation) : null,
		overlapMeasured: sd ? sd.overlapMeasured === true : null,
		impliesLogicalWallTime: sd ? sd.impliesLogicalWallTime === true : null,
	}
	const timing = {
		serviceDuration,
		wallTime: {
			kind: "unavailable" as const,
			reasons: ["overlap_not_measured_or_incomparable_clocks", "service_duration_sum_is_not_task_or_logical_wall_time"],
		},
		cost: {
			kind: "unavailable" as const,
			reasons: ["no_cost_or_price_provenance_in_capture", "never_extrapolated_from_tokens_or_subscription_price"],
		},
	}

	return {
		settledOutcomes: {
			hostVerified,
			semanticAttested,
			note: "host verification and semantic attestation are distinct; receipt count alone does not imply a settled state",
		},
		checkpointUpdates,
		allocationBoundaries,
		firstSettlement,
		timing,
	}
}

// ---------------------------------------------------------------------------
// Attempt economics (v2 certified submission basis)
// ---------------------------------------------------------------------------

/**
 * ACT-CLINEMM-TDP-04-C1 (R04/R05/R06) — the CLOSED v2 admission vocabulary,
 * mirrored from the source producer (`dispatch-attribution.ts`). These literals
 * are the source authority the consumer requires before it may certify a
 * submitted-attempt denominator; a record that lacks them is NOT promoted by
 * shape.
 */
const ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS = "certified_physical_submission_population"
const ATTEMPT_ECONOMICS_ATTRIBUTION_BASIS_ORIGINAL_DISPATCH = "original_logical_dispatch_owner"
const ATTEMPT_ECONOMICS_USAGE_BASIS_PHYSICAL_ATTEMPT = "physical_attempt"
const ATTEMPT_METRIC_NORMALIZATION_BY_METRIC: Readonly<Record<string, string>> = {
	inputTokens: "complete_prompt_tokens_including_cache_read_subset",
	outputTokens: "generated_output_tokens",
	cacheReadTokens: "cache_read_tokens_inclusive_subset_of_input",
	cacheWriteTokens: "cache_write_tokens_provider_reported",
}

export interface AttemptMetricPartition {
	readonly semantics: string
	readonly knownCount: number | null
	readonly populationSubtotal: QualifiedCount
	readonly ownerlessKnown: QualifiedCount
	readonly unattributedKnown: QualifiedCount
	readonly owned: readonly {
		readonly ownerRef: string | null
		readonly knownCount: number | null
		readonly subtotal: QualifiedCount
		readonly dispatchRevisions: readonly number[]
		readonly revisionUnknownCount: number | null
	}[]
	readonly partitionValid: boolean
	readonly partitionConserved: boolean
}

export interface AttemptMetricProfile {
	readonly metric: string
	readonly basis: string | null
	readonly unit: string | null
	readonly normalization: string | null
	readonly eligibleUnique: number | null
	readonly knownCount: number | null
	readonly unknownCount: number | null
	readonly knownSubtotal: QualifiedCount
	readonly coverage: string | null
	readonly replayDetection: string | null
	readonly unknownReason: string | null
	readonly unknownReasons: Readonly<Record<string, number>> | null
	readonly partitions: readonly AttemptMetricPartition[]
	/**
	 * ACT-CLINEMM-TDP-04-C1 (R06) — whether this metric's `eligibleUnique`
	 * equals the outer source-certified retained submission population
	 * (`eligibleAttempts`). A broken population consistency governs the returned
	 * quantity, never a bare `conserved:false` flag next to a certified subtotal.
	 */
	readonly eligibleMatchesOuter: boolean
	readonly conserved: boolean
}

export interface AttemptEconomicsProfile {
	readonly class: SchemaClass
	readonly attributable: boolean
	readonly comparableAsSubmittedAttemptDenominator: boolean
	readonly populationSemantics: string
	readonly versionReason: string | null
	readonly schemaVersion: number | null
	readonly eligibleAttempts: number | null
	readonly coverage: string | null
	readonly replayDetection: string | null
	readonly costProvenance: string | null
	readonly logicalBasisIncluded: boolean | null
	readonly logicalAggregate: string | null
	readonly emittedMetrics: number | null
	readonly omittedMetrics: number | null
	readonly adapterLoss: {
		readonly attemptObservationDrops: number | null
		readonly unsubmittedCompletions: number | null
		readonly ambiguousCompletions: number | null
	} | null
	readonly metrics: readonly AttemptMetricProfile[]
}

interface AttemptMetricCtx {
	readonly versionComparable: boolean
	readonly basisComplete: boolean
	readonly outerEligible: number | null
}

function parseAttemptMetric(raw: Record<string, unknown>, ctx: AttemptMetricCtx): AttemptMetricProfile {
	const metricName = str(raw.metric) ?? "unknown"
	const basis = str(raw.basis)
	const unit = str(raw.unit)
	const normalization = str(raw.normalization)
	const eligibleUnique = nonNegInt(raw.eligibleUnique)
	const knownCount = nonNegInt(raw.knownCount)
	const unknownCount = nonNegInt(raw.unknownCount)
	const conserved =
		eligibleUnique !== null && knownCount !== null && unknownCount !== null && knownCount + unknownCount === eligibleUnique
	const eligibleMatchesOuter = eligibleUnique !== null && ctx.outerEligible !== null && eligibleUnique === ctx.outerEligible
	const metricFieldsValid =
		Object.hasOwn(ATTEMPT_METRIC_NORMALIZATION_BY_METRIC, metricName) &&
		basis === "attempt" &&
		unit === "tokens" &&
		normalization === ATTEMPT_METRIC_NORMALIZATION_BY_METRIC[metricName]
	const rawParts = Array.isArray(raw.partitions) ? raw.partitions : []
	const partitionAdmitted = ctx.basisComplete && conserved && eligibleMatchesOuter
	const partitions = rawParts
		.filter((p): p is Record<string, unknown> => isRecord(p))
		.map((p) => parseAttemptPartition(p, partitionAdmitted))
	const partitionsValidAndConserved = partitions.every((p) => p.partitionValid && p.partitionConserved)
	const subtotal = !ctx.versionComparable
		? nonComparableCount("attempt_metric_known_subtotal", "certified_attempts", "tokens", ["attempt_economics_not_v2"])
		: !ctx.basisComplete
			? invalidCount(
					"attempt_metric_subtotal_unadmitted_basis",
					"attempt_metric_known_subtotal",
					"certified_attempts",
					"tokens",
				)
			: !conserved || !eligibleMatchesOuter || !metricFieldsValid || !partitionsValidAndConserved
				? invalidCount(
						"attempt_metric_population_or_partition_not_conserved",
						"attempt_metric_known_subtotal",
						"certified_attempts",
						"tokens",
					)
				: knownSubtotalCount(
						anyInt(raw.knownSubtotal),
						raw.exact === true,
						"attempt_metric_known_subtotal",
						"certified_attempts",
						"tokens",
						[],
					)
	const unknownReasonsRaw = isRecord(raw.unknownReasons) ? raw.unknownReasons : null
	const unknownReasons: Record<string, number> | null = unknownReasonsRaw
		? Object.fromEntries(Object.entries(unknownReasonsRaw).map(([k, val]) => [k, nonNegInt(val) ?? 0]))
		: null
	return {
		metric: metricName,
		basis,
		unit,
		normalization,
		eligibleUnique,
		knownCount,
		unknownCount,
		knownSubtotal: subtotal,
		coverage: str(raw.coverage),
		replayDetection: str(raw.replayDetection),
		unknownReason: str(raw.unknownReason),
		unknownReasons,
		partitions,
		eligibleMatchesOuter,
		conserved,
	}
}

function parseAttemptPartition(p: Record<string, unknown>, certified: boolean): AttemptMetricPartition {
	const semantics = str(p.semantics) ?? "unknown"
	const semanticsValid = semantics === "provider_reported" || semantics === "estimated"
	const owned = Array.isArray(p.owned) ? p.owned : []
	const ownedInts = owned
		.filter((o): o is Record<string, unknown> => isRecord(o))
		.map((o) => ({
			ownerRef: typeof o.ownerRef === "string" ? o.ownerRef : null,
			knownCount: nonNegInt(o.knownCount),
			subtotalRaw: nonNegInt(o.subtotal),
			exact: o.exact === true,
			dispatchRevisions: Array.isArray(o.dispatchRevisions)
				? o.dispatchRevisions.filter((r): r is number => typeof r === "number")
				: [],
			revisionUnknownCount: nonNegInt(o.revisionUnknownCount),
		}))
	const ownerlessRaw = nonNegInt(p.ownerlessKnown)
	const unattributedRaw = nonNegInt(p.unattributedKnown)
	const populationSubtotalRaw = nonNegInt(p.populationSubtotal)
	const allPresent =
		populationSubtotalRaw !== null &&
		ownerlessRaw !== null &&
		unattributedRaw !== null &&
		ownedInts.every((b) => b.subtotalRaw !== null)
	const summed = allPresent
		? checkedSum([...ownedInts.map((b) => b.subtotalRaw as number), ownerlessRaw as number, unattributedRaw as number])
		: { exact: false, value: null }
	const partitionConserved = allPresent && summed.exact && summed.value === populationSubtotalRaw
	// A partition claim is certified only when the parent metric's v2 population
	// and this partition's own conservation both hold; otherwise it is an
	// UNQUALIFIED local observation, never a certified amount/share.
	const partitionValid = semanticsValid && partitionConserved
	const certify = certified && partitionValid
	const ownedBuckets = ownedInts.map((b) => ({
		ownerRef: b.ownerRef,
		knownCount: b.knownCount,
		subtotal: certify
			? knownSubtotalCount(b.subtotalRaw, b.exact, "attempt_owner_bucket_subtotal", "certified_attempts", "tokens", [])
			: invalidCount(
					"attempt_owner_bucket_subtotal_unqualified",
					"attempt_owner_bucket_subtotal",
					"certified_attempts",
					"tokens",
				),
		dispatchRevisions: b.dispatchRevisions,
		revisionUnknownCount: b.revisionUnknownCount,
	}))
	const ownerlessKnown = certify
		? knownSubtotalCount(ownerlessRaw, true, "attempt_partition_ownerless_known", "certified_attempts", "tokens", [])
		: invalidCount(
				"attempt_partition_ownerless_known_unqualified",
				"attempt_partition_ownerless_known",
				"certified_attempts",
				"tokens",
			)
	const unattributedKnown = certify
		? knownSubtotalCount(unattributedRaw, true, "attempt_partition_unattributed_known", "certified_attempts", "tokens", [])
		: invalidCount(
				"attempt_partition_unattributed_known_unqualified",
				"attempt_partition_unattributed_known",
				"certified_attempts",
				"tokens",
			)
	const populationSubtotal = certify
		? knownSubtotalCount(
				populationSubtotalRaw,
				p.exact === true,
				"attempt_partition_subtotal",
				"certified_attempts",
				"tokens",
				[],
			)
		: invalidCount("attempt_partition_subtotal_unqualified", "attempt_partition_subtotal", "certified_attempts", "tokens")
	return {
		semantics,
		knownCount: nonNegInt(p.knownCount),
		populationSubtotal,
		ownerlessKnown,
		unattributedKnown,
		owned: ownedBuckets,
		partitionValid,
		partitionConserved,
	}
}

export function analyzeAttemptEconomics(record: Record<string, unknown>): AttemptEconomicsProfile {
	const versions = classifyRecordVersions(record)
	const econ = isRecord(record.attemptEconomics) ? record.attemptEconomics : null
	const v = versions.attemptEconomics
	if (econ === null) {
		return {
			class: "absent",
			attributable: false,
			comparableAsSubmittedAttemptDenominator: false,
			populationSemantics: "unknown",
			versionReason: "attemptEconomics_subrecord_absent",
			schemaVersion: null,
			eligibleAttempts: null,
			coverage: null,
			replayDetection: null,
			costProvenance: null,
			logicalBasisIncluded: null,
			logicalAggregate: null,
			emittedMetrics: null,
			omittedMetrics: null,
			adapterLoss: null,
			metrics: [],
		}
	}
	// ACT-CLINEMM-TDP-04-C1 (R04/R05/R06) — v2 SUBMISSION denial admission.
	// The version is exact (2, already safe-integer validated); the record MUST
	// also carry the certified population-basis marker, the original-dispatch
	// attribution basis, physical-attempt usage and a valid capture scope/cut. A
	// record that fails any of these is NOT a comparable submitted-attempt
	// denominator and never certifies a subtotal by shape.
	const versionComparable = v.class === "v2"
	const markerValid = econ.populationBasis === ATTEMPT_ECONOMICS_POPULATION_BASIS_CERTIFIED_SUBMISSIONS
	const attributionValid = econ.attributionBasis === ATTEMPT_ECONOMICS_ATTRIBUTION_BASIS_ORIGINAL_DISPATCH
	const usageValid = econ.usageBasis === ATTEMPT_ECONOMICS_USAGE_BASIS_PHYSICAL_ATTEMPT
	const captureRaw = isRecord(econ.capture) ? econ.capture : null
	const captureOrigin = captureRaw ? str(captureRaw.origin) : null
	const captureCut = captureRaw ? anyInt(captureRaw.capturedLedgerRevision) : null
	const captureValid =
		captureRaw !== null &&
		(captureOrigin === "live" || captureOrigin === "retained") &&
		captureCut !== null &&
		captureCut >= 0
	const eligibleAttempts = nonNegInt(econ.eligibleAttempts)
	const basisComplete =
		versionComparable && markerValid && attributionValid && usageValid && captureValid && eligibleAttempts !== null
	const basisReasons: string[] = []
	if (!versionComparable) {
		basisReasons.push(
			v.class === "legacy_v1" ? "attempt_economics_legacy_v1_non_comparable" : "attempt_economics_version_unsupported",
		)
	} else {
		if (!markerValid) basisReasons.push("attempt_economics_population_basis_missing_or_invalid")
		if (!attributionValid) basisReasons.push("attempt_economics_attribution_basis_invalid")
		if (!usageValid) basisReasons.push("attempt_economics_usage_basis_invalid")
		if (!captureValid) basisReasons.push("attempt_economics_capture_scope_or_cut_invalid")
		if (eligibleAttempts === null) basisReasons.push("attempt_economics_eligible_population_invalid")
	}
	const metricCtx: AttemptMetricCtx = { versionComparable, basisComplete, outerEligible: eligibleAttempts }
	const rawMetrics = Array.isArray(econ.metrics) ? econ.metrics : []
	const metrics = rawMetrics
		.filter((m): m is Record<string, unknown> => isRecord(m))
		.map((m) => parseAttemptMetric(m, metricCtx))
	// The section is comparable as a fully qualified submitted-attempt observation
	// only when the basis is complete AND every emitted metric conserves its
	// population against the outer certified submission population.
	const allMetricsPopulationConsistent = metrics.every((m) => m.conserved && m.eligibleMatchesOuter)
	const comparableAsSubmittedAttemptDenominator = basisComplete && allMetricsPopulationConsistent
	const populationSemantics = comparableAsSubmittedAttemptDenominator
		? "certified_submissions"
		: v.class === "legacy_v1"
			? "legacy_receipt_population"
			: "unknown"
	const versionReason = basisComplete ? null : (basisReasons[0] ?? "attempt_economics_basis_incomplete")
	const emitted = isRecord(econ.emitted) ? anyInt(econ.emitted.metrics) : null
	const omitted = isRecord(econ.omitted) ? anyInt(econ.omitted.metrics) : null
	const adapterLossRaw = isRecord(econ.adapterLoss) ? econ.adapterLoss : null
	return {
		class: v.class,
		attributable: basisComplete,
		comparableAsSubmittedAttemptDenominator,
		populationSemantics,
		versionReason,
		schemaVersion: v.declared,
		eligibleAttempts,
		coverage: str(econ.coverage),
		replayDetection: str(econ.replayDetection),
		costProvenance: str(econ.costProvenance),
		logicalBasisIncluded: typeof econ.logicalBasisIncluded === "boolean" ? econ.logicalBasisIncluded : null,
		logicalAggregate: str(econ.logicalAggregate),
		emittedMetrics: emitted,
		omittedMetrics: omitted,
		adapterLoss: adapterLossRaw
			? {
					attemptObservationDrops: anyInt(adapterLossRaw.attemptObservationDrops),
					unsubmittedCompletions: anyInt(adapterLossRaw.unsubmittedCompletions),
					ambiguousCompletions: anyInt(adapterLossRaw.ambiguousCompletions),
				}
			: null,
		metrics,
	}
}

// ---------------------------------------------------------------------------
// Top-level profile assembly
// ---------------------------------------------------------------------------

export const PROFILE_SCHEMA_VERSION = 1

export interface Provenance {
	readonly inputType: "zip" | "jsonl"
	readonly memberName: string | null
	readonly memberBytes: number | null
	readonly memberSha256: string | null
	readonly recordIndex: number
	readonly recordCount: number
	readonly recordSha256: string | null
	readonly capturedAt: string | null
	readonly scope: {
		readonly sessionId: string | null
		readonly taskId: string | null
		readonly observationEpoch: string | null
	}
	readonly captureOrigin: string | null
	readonly ledgerRevision: number | null
}

export interface DecompositionProfile {
	readonly profileSchemaVersion: number
	readonly actId: string
	readonly provenance: Provenance
	readonly versions: ComponentVersions
	readonly graph: GraphProfile | null
	readonly perItem: readonly PerItemRow[]
	readonly workConcentration: WorkConcentration
	readonly evolution: EvolutionProfile | null
	readonly settlementRenewal: SettlementRenewalProfile
	readonly attemptEconomics: AttemptEconomicsProfile
	readonly joins: {
		readonly graphEconomicsJoin: { readonly kind: "unavailable"; readonly reasons: readonly string[] }
		readonly graphTimelineJoin: { readonly kind: "unavailable"; readonly reasons: readonly string[] }
		readonly sameCutJuxtaposition: boolean
		readonly sameCutJuxtapositionReasons: readonly string[]
	}
	readonly limitations: readonly string[]
}

export const PROFILE_ACT_ID = "ACT-CLINEMM-TDP-04-DETERMINISTIC-DECOMPOSITION-AND-ATTEMPT-ECONOMICS-PROFILER-01"

export const PROFILE_LIMITATIONS: readonly string[] = [
	"read-only offline consumer of an already-captured allocation-evidence record; no live capture, no SDK/model/provider",
	"graph node aliases, timeline transition aliases, economics owner aliases and charged-round owners are DISTINCT namespaces and are never joined",
	"graphEconomicsJoin and graphTimelineJoin are unavailable: no source-qualified exact join authority exists",
	"charged rounds are scheduling accounting, not requests, tokens, elapsed time or useful work",
	"no semantic score, no model good/bad label, no causal repair claim",
	"attempt economics logical totals, billed cost and whole-task wall/overlap time are unavailable by contract",
	"format recognition is not an authenticity claim; schema version is interpreted version-first, never by shape",
]

export function profileRecord(record: Record<string, unknown>, provenance: Provenance): DecompositionProfile {
	const versions = classifyRecordVersions(record)
	const graph = analyzeGraph(record)
	const perItem = buildPerItemRows(record)
	const workConcentration = analyzeWorkConcentration(record, graph)
	const evolution = analyzeEvolution(record)
	const settlementRenewal = analyzeSettlementRenewal(record, graph, evolution)
	const attemptEconomics = analyzeAttemptEconomics(record)

	const outerSupported = versions.outer.supported
	// ACT-CLINEMM-TDP-04-C1 (R03/F5) — same-cut juxtaposition is a COMPONENT
	// SCOPE/CUT validation, not a revision equality check. Every present
	// component must carry its cut and source scope and they must agree with the
	// selected capture; a missing/contradictory field is never filtered away to
	// make a subset look equal. A mismatched component is not attributed to the
	// selected capture, while unaffected valid sections keep their bounded claims.
	const recIdentity = isRecord(record.identity) ? record.identity : null
	const recSession = recIdentity ? str(recIdentity.sessionId) : null
	const recTask = recIdentity ? str(recIdentity.taskId) : null
	const graphPresent = graph !== null
	const timelinePresent = evolution !== null
	const econPresent = attemptEconomics.class !== "absent"
	const committedPresent = isRecord(record.committed)
	const graphCut = (() => {
		const g = record.committedDecomposition
		if (!graphPresent || !isRecord(g) || !isRecord(g.ledger)) return null
		return anyInt((g.ledger as Record<string, unknown>).revision)
	})()
	const committedCut = committedPresent ? anyInt((record.committed as Record<string, unknown>).ledgerRevision) : null
	const timelineCut = evolution ? evolution.snapshot.revision : null
	const econCut = (() => {
		const e = record.attemptEconomics
		if (!econPresent || !isRecord(e) || !isRecord(e.capture)) return null
		return anyInt((e.capture as Record<string, unknown>).capturedLedgerRevision)
	})()
	const sameCutReasons: string[] = []
	if (!outerSupported) sameCutReasons.push("outer_schema_version_not_supported")
	if (!graphPresent) sameCutReasons.push("graph_component_absent")
	if (!timelinePresent && !econPresent) sameCutReasons.push("no_second_component_present")
	const componentCuts: Array<{ readonly name: string; readonly cut: number | null }> = []
	if (graphPresent) componentCuts.push({ name: "graph", cut: graphCut })
	if (committedPresent) componentCuts.push({ name: "committed", cut: committedCut })
	if (timelinePresent) componentCuts.push({ name: "timeline", cut: timelineCut })
	if (econPresent) componentCuts.push({ name: "economics_capture", cut: econCut })
	for (const cc of componentCuts) {
		if (cc.cut === null) sameCutReasons.push(`${cc.name}_cut_missing`)
	}
	const nonNullCuts = componentCuts.map((cc) => cc.cut).filter((c): c is number => c !== null)
	const cutAgrees =
		componentCuts.length > 0 && componentCuts.every((cc) => cc.cut !== null) && nonNullCuts.every((c) => c === nonNullCuts[0])
	if (!cutAgrees) sameCutReasons.push("component_cuts_do_not_agree_or_missing")
	// Scope agreement on the source-comparable identity fields (session/task). An
	// economics observationEpoch is numeric and a timeline observationEpoch is a
	// string: those encodings are NOT comparable and are never equated.
	const graphIdentity =
		isRecord(record.committedDecomposition) && isRecord((record.committedDecomposition as Record<string, unknown>).identity)
			? ((record.committedDecomposition as Record<string, unknown>).identity as Record<string, unknown>)
			: null
	const graphSession = graphIdentity ? str(graphIdentity.sessionId) : null
	const graphTask = graphIdentity ? str(graphIdentity.taskId) : null
	const graphIdentityAgrees =
		graphPresent && recSession !== null && recTask !== null && graphSession === recSession && graphTask === recTask
	if (!graphIdentityAgrees) sameCutReasons.push("graph_identity_missing_or_mismatch")
	if (timelinePresent && evolution !== null && !evolution.scopeMatchesCapture) {
		sameCutReasons.push("timeline_scope_mismatch")
	}
	const sameCutJuxtaposition = sameCutReasons.length === 0

	const joins = {
		graphEconomicsJoin: {
			kind: "unavailable" as const,
			reasons: ["no_source_qualified_owner_to_graph_node_join_authority", "aliases_are_distinct_namespaces"],
		},
		graphTimelineJoin: {
			kind: "unavailable" as const,
			reasons: ["no_source_qualified_transition_to_graph_node_join_authority", "aliases_are_distinct_namespaces"],
		},
		sameCutJuxtaposition,
		sameCutJuxtapositionReasons: sameCutReasons,
	}

	return {
		profileSchemaVersion: PROFILE_SCHEMA_VERSION,
		actId: PROFILE_ACT_ID,
		provenance,
		versions,
		graph,
		perItem,
		workConcentration,
		evolution,
		settlementRenewal,
		attemptEconomics,
		joins,
		limitations: PROFILE_LIMITATIONS,
	}
}
