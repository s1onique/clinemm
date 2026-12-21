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
	readonly receiptCount: number
	readonly attestationCount: number
	readonly chargedRoundCount: number
	readonly expiryCount: number | null
	readonly renewalCount: number | null
	readonly yieldCount: number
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
		receiptCount: nonNegInt(raw.receiptCount) ?? 0,
		attestationCount: nonNegInt(raw.attestationCount) ?? 0,
		chargedRoundCount: nonNegInt(raw.chargedRoundCount) ?? 0,
		expiryCount: anyInt(raw.expiryCount),
		renewalCount: anyInt(raw.renewalCount),
		yieldCount: nonNegInt(raw.yieldCount) ?? 0,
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
	const nodes: GraphNodeView[] = []
	for (const n of rawNodes) {
		if (isRecord(n)) {
			const view = asNode(n)
			if (view !== null) nodes.push(view)
		}
	}
	const nodeIds = new Set(nodes.map((n) => n.itemId))
	const edges: RawEdge[] = []
	for (const e of rawEdges) {
		if (isRecord(e)) {
			const edge = asEdge(e)
			if (edge !== null) edges.push(edge)
		}
	}
	const pcEdges = edges.filter((e) => e.kind === "parent_child")
	const depEdges = edges.filter((e) => e.kind === "dependency")
	const coverage = isRecord(graph.coverage) ? graph.coverage : null
	const coverageGraph = coverage ? str(coverage.graph) : null
	const coverageComplete = coverage ? coverage.complete === true : false
	const endpointsResolved = edges.every((e) => nodeIds.has(e.from) && nodeIds.has(e.to))
	const edgeKeys = new Set<string>()
	let edgesUnique = true
	for (const e of edges) {
		const key = `${e.kind}\u0000${e.from}\u0000${e.to}`
		if (edgeKeys.has(key)) {
			edgesUnique = false
			break
		}
		edgeKeys.add(key)
	}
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
	const valid = endpointsResolved && edgesUnique && rootPresent && parentConsistent && acyclic
	return buildGraphProfile(graph, graphClass, nodes, pcEdges, depEdges, valid, {
		rootItemId,
		rootPresent,
		coverageGraph,
		coverageComplete,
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
	const nodesConserved =
		nodesObserved !== null &&
		nodesUnique !== null &&
		nodesEmittedRaw !== null &&
		omittedNodeCount !== null &&
		nodesUnique + omittedNodeCount === nodesObserved &&
		nodesEmittedRaw === nodes.length
	const edgesConserved =
		edgesObservedRaw !== null &&
		edgesEmittedRaw !== null &&
		omittedEdgeCount !== null &&
		edgesEmittedRaw + omittedEdgeCount === edgesObservedRaw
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
	const exactWhole =
		v2 && s.coverageComplete && s.coverageGraph === "complete" && valid && f.nodesConserved && f.omittedNodeCount === 0
	const reasons: string[] = []
	if (!v2) reasons.push("graph_not_v2_exact_claims_withheld")
	if (!s.coverageComplete) reasons.push("graph_coverage_not_complete")
	if (!valid) reasons.push("graph_structure_not_validated")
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
		? exactCount(
				f.maxFanoutRaw,
				"graph_max_validated_direct_fanout",
				"emitted_graph",
				"children",
				valid ? [] : ["graph_structure_not_validated"],
			)
		: unavailableCount("graph_max_validated_direct_fanout", "emitted_graph", "children", ["legacy_v1_no_v2_fanout_claim"])
	const rootChildCount = s.rootPresent
		? exactCount(f.rootChildCountRaw, "graph_root_child_count", "emitted_graph", "children", v2 ? [] : legacy)
		: unavailableCount("graph_root_child_count", "emitted_graph", "children", ["root_absent_or_unresolved"])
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
	readonly receiptCount: number
	readonly attestationCount: number
	readonly chargedRoundCount: number
	readonly expiryCount: number | null
	readonly renewalCount: number | null
	readonly yieldCount: number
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
			receiptCount: nonNegInt(raw.receiptCount) ?? 0,
			attestationCount: nonNegInt(raw.attestationCount) ?? 0,
			chargedRoundCount: nonNegInt(raw.chargedRoundCount) ?? 0,
			expiryCount: anyInt(raw.expiryCount),
			renewalCount: anyInt(raw.renewalCount),
			yieldCount: nonNegInt(raw.yieldCount) ?? 0,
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
	// Deterministic tie-break: highest charge, then lexicographically smallest alias.
	let topAlias: string | null = null
	let topCharge = -1
	let total = 0
	const rootNode = nodes.find((n) => n.itemId === "root")
	for (const n of nodes) {
		total += n.chargedRoundCount
		if (n.chargedRoundCount > topCharge || (n.chargedRoundCount === topCharge && topAlias !== null && n.itemId < topAlias)) {
			topCharge = n.chargedRoundCount
			topAlias = n.itemId
		}
	}
	const emittedTotalQ = exactCount(total, "graph_emitted_charged_round_sum", "emitted_graph", "charged_rounds")
	const rootCharge = rootNode
		? exactCount(rootNode.chargedRoundCount, "graph_root_charged_rounds", "emitted_graph", "charged_rounds")
		: unavailableCount("graph_root_charged_rounds", "emitted_graph", "charged_rounds", ["root_not_emitted"])
	const top1Charge =
		topAlias !== null
			? exactCount(topCharge, "graph_top1_node_charged_rounds", "emitted_graph", "charged_rounds")
			: unavailableCount("graph_top1_node_charged_rounds", "emitted_graph", "charged_rounds", ["no_emitted_nodes"])

	// Root share over the emitted-set denominator (a lower bound on whole-task
	// share when the graph is truncated). Exact whole-task share needs the graph
	// to be complete + conserved, so the denominator is the whole emitted set.
	const rootValue = rootNode ? rootNode.chargedRoundCount : null
	let denominator: QualifiedShare
	if (rootValue === null) {
		denominator = unavailableShare("charged_round_share_denominator", "emitted_graph", ["root_not_emitted"], total)
	} else if (total === 0) {
		denominator = shareOf(rootValue, 0, "charged_round_share_denominator", "emitted_graph", "unavailable")
	} else if (
		graph &&
		graph.class === "v2" &&
		graph.coverageComplete &&
		graph.validation.valid &&
		graph.nodesConservation.conserved &&
		graph.nodesConservation.omitted === 0
	) {
		denominator = shareOf(rootValue, total, "charged_round_share_denominator", "whole_emitted_graph", "exact")
	} else {
		denominator = shareOf(rootValue, total, "charged_round_share_denominator", "emitted_graph", "lower_bound", [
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
	const exactHistory =
		v2 &&
		coverage.taskHistory === "complete" &&
		coverage.emittedHistory === "complete" &&
		(coverage.timelineObservation === "complete_window" || coverage.timelineObservation === "known_empty")
	const reasons: string[] = []
	if (!v2) reasons.push("timeline_not_v2")
	if (coverage.taskHistory !== "complete") reasons.push("timeline_task_history_not_complete")
	if (coverage.emittedHistory !== "complete") reasons.push("timeline_emitted_history_not_complete")
	if (counts.omittedForExport !== null && counts.omittedForExport > 0) reasons.push("timeline_export_truncated")
	if (counts.evicted !== null && counts.evicted > 0) reasons.push("timeline_ring_evicted")
	return {
		class: timelineClass,
		exactHistory,
		eventClassCounts,
		familyCounts,
		counts,
		coverage,
		snapshot: {
			revision: anyInt(timeline.snapshotRevision),
			origin: str(timeline.snapshotOrigin),
			startRevision: anyInt(timeline.startRevision),
			endRevision: anyInt(timeline.endRevision),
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

function parseAttemptMetric(raw: Record<string, unknown>, certifiedV2: boolean): AttemptMetricProfile {
	const eligibleUnique = anyInt(raw.eligibleUnique)
	const knownCount = anyInt(raw.knownCount)
	const unknownCount = anyInt(raw.unknownCount)
	const subtotal = certifiedV2
		? knownSubtotalCount(
				anyInt(raw.knownSubtotal),
				raw.exact === true,
				"attempt_metric_known_subtotal",
				"certified_attempts",
				"tokens",
				[],
			)
		: nonComparableCount("attempt_metric_known_subtotal", "certified_attempts", "tokens", ["attempt_economics_not_v2"])
	const conserved =
		eligibleUnique !== null && knownCount !== null && unknownCount !== null && knownCount + unknownCount === eligibleUnique
	const rawParts = Array.isArray(raw.partitions) ? raw.partitions : []
	const partitions = rawParts
		.filter((p): p is Record<string, unknown> => isRecord(p))
		.map((p) => parseAttemptPartition(p, certifiedV2))
	const unknownReasonsRaw = isRecord(raw.unknownReasons) ? raw.unknownReasons : null
	const unknownReasons: Record<string, number> | null = unknownReasonsRaw
		? Object.fromEntries(Object.entries(unknownReasonsRaw).map(([k, val]) => [k, typeof val === "number" ? val : 0]))
		: null
	return {
		metric: str(raw.metric) ?? "unknown",
		basis: str(raw.basis),
		unit: str(raw.unit),
		normalization: str(raw.normalization),
		eligibleUnique,
		knownCount,
		unknownCount,
		knownSubtotal: subtotal,
		coverage: str(raw.coverage),
		replayDetection: str(raw.replayDetection),
		unknownReason: str(raw.unknownReason),
		unknownReasons,
		partitions,
		conserved,
	}
}

function parseAttemptPartition(p: Record<string, unknown>, certifiedV2: boolean): AttemptMetricPartition {
	const owned = Array.isArray(p.owned) ? p.owned : []
	const ownedBuckets = owned
		.filter((o): o is Record<string, unknown> => isRecord(o))
		.map((o) => ({
			ownerRef: typeof o.ownerRef === "string" ? o.ownerRef : null,
			knownCount: anyInt(o.knownCount),
			subtotal: knownSubtotalCount(
				anyInt(o.subtotal),
				o.exact === true,
				"attempt_owner_bucket_subtotal",
				"certified_attempts",
				"tokens",
				certifiedV2 ? [] : ["attempt_economics_not_v2"],
			),
			dispatchRevisions: Array.isArray(o.dispatchRevisions)
				? o.dispatchRevisions.filter((r): r is number => typeof r === "number")
				: [],
			revisionUnknownCount: anyInt(o.revisionUnknownCount),
		}))
	const ownerlessKnown = knownSubtotalCount(
		anyInt(p.ownerlessKnown),
		true,
		"attempt_partition_ownerless_known",
		"certified_attempts",
		"tokens",
	)
	const unattributedKnown = knownSubtotalCount(
		anyInt(p.unattributedKnown),
		true,
		"attempt_partition_unattributed_known",
		"certified_attempts",
		"tokens",
	)
	const populationSubtotal = knownSubtotalCount(
		anyInt(p.populationSubtotal),
		p.exact === true,
		"attempt_partition_subtotal",
		"certified_attempts",
		"tokens",
		certifiedV2 ? [] : ["attempt_economics_not_v2"],
	)
	const sameMetricPopulation =
		populationSubtotal.value !== null &&
		ownedBuckets.every((b) => b.subtotal.value !== null) &&
		ownerlessKnown.value !== null &&
		unattributedKnown.value !== null
	const summed = sameMetricPopulation
		? checkedSum([...ownedBuckets.map((b) => b.subtotal.value), ownerlessKnown.value, unattributedKnown.value])
		: { exact: false, value: null }
	const partitionConserved = sameMetricPopulation && summed.value === populationSubtotal.value
	return {
		semantics: str(p.semantics) ?? "unknown",
		knownCount: anyInt(p.knownCount),
		populationSubtotal,
		ownerlessKnown,
		unattributedKnown,
		owned: ownedBuckets,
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
	const certifiedV2 = v.class === "v2"
	const rawMetrics = Array.isArray(econ.metrics) ? econ.metrics : []
	const metrics = rawMetrics
		.filter((m): m is Record<string, unknown> => isRecord(m))
		.map((m) => parseAttemptMetric(m, certifiedV2))
	const emitted = isRecord(econ.emitted) ? anyInt(econ.emitted.metrics) : null
	const omitted = isRecord(econ.omitted) ? anyInt(econ.omitted.metrics) : null
	const adapterLossRaw = isRecord(econ.adapterLoss) ? econ.adapterLoss : null
	return {
		class: v.class,
		attributable: certifiedV2,
		comparableAsSubmittedAttemptDenominator: v.comparableAsSubmittedAttemptDenominator,
		populationSemantics: v.populationSemantics,
		versionReason: certifiedV2
			? null
			: v.class === "legacy_v1"
				? "attempt_economics_legacy_v1_non_comparable"
				: "attempt_economics_version_unsupported",
		schemaVersion: v.declared,
		eligibleAttempts: anyInt(econ.eligibleAttempts),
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
	// Same-cut juxtaposition: the components sit in ONE immutable enclosing
	// capture and encode the SAME committed cut. Equal revisions alone do not
	// establish common scope, so the graph/timeline/economics cut fields must be
	// present and agree where they are encoded.
	const graphCut = graph
		? isRecord(record.committedDecomposition)
			? anyInt(
					(record.committedDecomposition as Record<string, unknown>).ledger &&
						isRecord((record.committedDecomposition as Record<string, unknown>).ledger)
						? ((record.committedDecomposition as Record<string, unknown>).ledger as Record<string, unknown>).revision
						: null,
				)
			: null
		: null
	const committedCut = isRecord(record.committed) ? anyInt((record.committed as Record<string, unknown>).ledgerRevision) : null
	const timelineCut = evolution ? evolution.snapshot.revision : null
	const econCut = (() => {
		const e = record.attemptEconomics
		if (!isRecord(e) || !isRecord(e.capture)) return null
		return anyInt((e.capture as Record<string, unknown>).capturedLedgerRevision)
	})()
	const cuts = [graphCut, committedCut, timelineCut, econCut].filter((c): c is number => c !== null)
	const cutAgrees = cuts.length > 0 && cuts.every((c) => c === cuts[0])
	// Scope agreement on the source-comparable identity fields (session/task). An
	// economics observationEpoch is numeric and a timeline observationEpoch is a
	// string: those encodings are NOT comparable and are never equated.
	const recIdentity = isRecord(record.identity) ? record.identity : null
	const recSession = recIdentity ? str(recIdentity.sessionId) : null
	const recTask = recIdentity ? str(recIdentity.taskId) : null
	const graphIdentity =
		isRecord(record.committedDecomposition) && isRecord((record.committedDecomposition as Record<string, unknown>).identity)
			? ((record.committedDecomposition as Record<string, unknown>).identity as Record<string, unknown>)
			: null
	const graphSession = graphIdentity ? str(graphIdentity.sessionId) : null
	const graphTask = graphIdentity ? str(graphIdentity.taskId) : null
	const identityAgrees = recSession !== null && recTask !== null && graphSession === recSession && graphTask === recTask
	const sameCutJuxtaposition =
		outerSupported &&
		graph !== null &&
		(evolution !== null || attemptEconomics.class !== "absent") &&
		versions.graph.present &&
		cutAgrees &&
		identityAgrees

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
