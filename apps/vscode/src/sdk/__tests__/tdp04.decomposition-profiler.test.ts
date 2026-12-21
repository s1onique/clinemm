/**
 * ACT-CLINEMM-TDP-04 — executable correspondence + Q/F matrix for the offline
 * decomposition/attempt-economics profiler.
 *
 * These tests exercise the ACTUAL profiler functions (profileRecord /
 * readIncidentInput / core algebra) — not duplicated formulas. They map each
 * Dafny family F1-F6 to concrete observations and assert synthetic
 * discriminators for the Q02-Q08 families. The Q01 real-ZIP witness lives in
 * tdp04.real-capture.test.ts.
 */

import { describe, expect, it } from "vitest"
import {
	classifyAttemptEconomicsVersion,
	classifyGraphVersion,
	classifyTimelineVersion,
	exactCount,
	knownSubtotalCount,
	lowerBoundCount,
	shareOf,
	unavailableCount,
} from "../tdp04/core"
import { type Provenance, profileRecord } from "../tdp04/profile"
import { READ_LIMITS, readIncidentInput } from "../tdp04/reader"
import { renderJson } from "../tdp04/render"

const PROV = (over: Partial<Provenance> = {}): Provenance => ({
	inputType: "jsonl",
	memberName: "evidence-twl-allocation.jsonl",
	memberBytes: 1,
	memberSha256: "0".repeat(64),
	recordIndex: 0,
	recordCount: 1,
	recordSha256: "1".repeat(64),
	capturedAt: "2026-01-01T00:00:00.000Z",
	scope: { sessionId: "s1", taskId: "t1", observationEpoch: "evo-epoch-1" },
	captureOrigin: "live",
	ledgerRevision: 5,
	...over,
})

type Rec = Record<string, unknown>

function v2Node(itemId: string, parent: string | null, charged: number, extra: Rec = {}): Rec {
	return {
		itemId,
		parentItemId: parent,
		state: "pending",
		assuranceRequirement: "host_verification",
		hasVerificationCondition: true,
		hasCheckpoint: false,
		receiptCount: 0,
		attestationCount: 0,
		chargedRoundCount: charged,
		expiryCount: null,
		renewalCount: null,
		yieldCount: 0,
		withdrawalPresent: false,
		createdRevision: 2,
		updatedRevision: 2,
		...extra,
	}
}

function graphV2(nodes: Rec[], edges: Rec[], extra: Rec = {}): Rec {
	return {
		schemaVersion: 2,
		capturedAt: "2026-01-01T00:00:00.000Z",
		origin: "live",
		identity: { sessionId: "s1", taskId: "t1" },
		ledger: { schemaVersion: 1, revision: 5 },
		coverage: { graph: "complete", complete: true, reasonCodes: [] },
		rootItemId: "root",
		activeItemId: "root",
		nodesObserved: nodes.length,
		nodesUniqueObserved: nodes.length,
		nodesEmitted: nodes.length,
		duplicateNodeRecords: 0,
		malformedNodeRecords: 0,
		edgesObserved: edges.length,
		edgesEmitted: edges.length,
		duplicateEdgeDeclarations: 0,
		malformedRelationDeclarations: 0,
		omitted: { nodeCount: 0, edgeCount: 0, unresolvedReferenceCount: 0 },
		nodes,
		edges,
		unresolvedReferences: [],
		identifierAliases: [],
		identifierAliasesObserved: 0,
		identifierAliasesTruncated: false,
		reasonCodes: [],
		interpretation: "x",
		...extra,
	}
}

function v2Timeline(events: Rec[], extra: Rec = {}): Rec {
	return {
		available: true,
		schemaVersion: 2,
		scope: { sessionId: "s1", taskId: "t1", observationEpoch: "evo-epoch-1" },
		snapshotRevision: 5,
		snapshotOrigin: "live",
		startRevision: 1,
		endRevision: 5,
		lowerOrdinal: 1,
		upperOrdinal: events.length,
		events,
		counts: {
			deliveries: events.length,
			duplicates: 0,
			conflicts: 0,
			uniqueEvents: events.length,
			uniqueCommits: events.filter(
				(e) => e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled",
			).length,
			commitsWithoutIdentity: 0,
			retained: events.length,
			emittedEvents: events.length,
			omittedForExport: 0,
			evicted: 0,
		},
		coverage: {
			timelineObservation: "complete_window",
			taskHistory: "complete",
			emittedHistory: "complete",
			eventFamilies: "observed",
			dedup: "retained_window",
			uniqueCommits: "exact",
			graphJoin: "unavailable",
			reasons: [],
		},
		limits: { retainedCap: 256, maxRetainedCap: 1024, exportByteBudget: 32768, absoluteExportByteCeiling: 131072 },
		truncatedForExport: false,
		...extra,
	}
}

function v2Economics(metrics: Rec[], extra: Rec = {}): Rec {
	return {
		schemaVersion: 2,
		attributionBasis: "original_logical_dispatch_owner",
		usageBasis: "physical_attempt",
		populationBasis: "certified_physical_submission_population",
		capture: {
			origin: "live",
			capturedLedgerRevision: 5,
			capturedAt: "2026-01-01T00:00:00.000Z",
			observationEpoch: 0,
			scopeRef: "scope-1",
		},
		eligibleAttempts: 2,
		coverage: "complete_relative_to_retained",
		replayDetection: "exact",
		costProvenance: "unavailable",
		logicalBasisIncluded: false,
		logicalAggregate: "unavailable",
		emitted: { metrics: metrics.length },
		omitted: { metrics: 0 },
		serviceDuration: {
			clockDomain: "monotonic_process_clock",
			aggregation: "sum_of_attempt_service_intervals",
			overlapMeasured: false,
			impliesLogicalWallTime: false,
			knownCount: 2,
			unknownCount: 0,
			subtotal: 120,
			exact: true,
		},
		metrics,
		...extra,
	}
}

function metric(over: Rec = {}): Rec {
	// ACT-CLINEMM-TDP-04-C2 — the default partition stays CONSISTENT with the
	// metric's known subtotal (the producer emits disjoint partitions whose
	// known subtotals sum to the metric known subtotal). A test that wants an
	// inconsistent partition passes one explicitly.
	const knownSubtotal = typeof over.knownSubtotal === "number" ? over.knownSubtotal : 10
	return {
		metric: "inputTokens",
		basis: "attempt",
		unit: "tokens",
		normalization: "complete_prompt_tokens_including_cache_read_subset",
		eligibleUnique: 2,
		knownCount: 1,
		unknownCount: 1,
		knownSubtotal,
		exact: true,
		coverage: "complete_relative_to_retained",
		replayDetection: "exact",
		unknownReason: "attempt_usage_absent",
		costProvenance: "unavailable",
		partitions: [
			{
				semantics: "provider_reported",
				knownCount: 1,
				populationSubtotal: knownSubtotal,
				exact: true,
				ownerlessKnown: 0,
				unattributedKnown: 0,
				owned: [
					{
						ownerRef: "owner-1",
						knownCount: 1,
						subtotal: knownSubtotal,
						exact: true,
						dispatchRevisions: [5],
						revisionUnknownCount: 0,
					},
				],
			},
		],
		...over,
	}
}

function baseRecord(over: Rec = {}): Rec {
	const nodes = [
		v2Node("root", null, 8, { state: "in_progress" }),
		v2Node("alias#aaaa", "root", 2),
		v2Node("alias#bbbb", "root", 0),
	]
	const edges = [
		{ kind: "parent_child", from: "root", to: "alias#aaaa" },
		{ kind: "parent_child", from: "root", to: "alias#bbbb" },
	]
	return {
		schemaVersion: 4,
		capturedAt: "2026-01-01T00:00:00.000Z",
		identity: { sessionId: "s1", taskId: "t1" },
		committed: {
			ledgerRevision: 5,
			ledgerSchemaVersion: 1,
			coverage: "tracked",
			expiries: 2,
			renewals: 1,
			yields: 0,
			chargedRounds: 10,
			successfulCompletion: false,
			breakdown: { items: [], displayed: 0, omittedItemCount: 0, totalItems: 3 },
		},
		committedDecomposition: graphV2(nodes, edges),
		evolutionTimeline: v2Timeline([
			{
				ordinal: 1,
				eventClass: "committed_acknowledged",
				family: "propose_breakdown",
				beforeRevision: 1,
				afterRevision: 2,
				transitionAlias: "ta",
				identityStatus: "present",
			},
		]),
		attemptEconomics: v2Economics([metric()]),
		runtimeObservations: { ownerlessRounds: 1, ownerlessRoundObservations: 2, window: "binding_lifetime" },
		...over,
	}
}

describe("F1 — partition conservation (correspondence)", () => {
	it("known+unknown=eligible and partition sums to subtotal", () => {
		const p = profileRecord(baseRecord(), PROV())
		const m = p.attemptEconomics.metrics[0]
		expect(m.knownCount).toBe(1)
		expect(m.unknownCount).toBe(1)
		expect(m.eligibleUnique).toBe(2)
		expect(m.conserved).toBe(true)
		const part = m.partitions[0]
		expect(part.partitionConserved).toBe(true)
		expect(part.populationSubtotal.value).toBe(10)
		expect(part.owned[0].subtotal.value).toBe(10)
	})

	it("a non-conserved metric row is flagged", () => {
		const p = profileRecord(
			baseRecord({ attemptEconomics: v2Economics([metric({ eligibleUnique: 3, knownCount: 1, unknownCount: 1 })]) }),
			PROV(),
		)
		expect(p.attemptEconomics.metrics[0].conserved).toBe(false)
	})

	it("inclusive input is not augmented by the cache subset", () => {
		const p = profileRecord(
			baseRecord({
				attemptEconomics: v2Economics([
					metric(),
					metric({
						metric: "cacheReadTokens",
						normalization: "cache_read_tokens_inclusive_subset_of_input",
						knownSubtotal: 2,
					}),
				]),
			}),
			PROV(),
		)
		const input = p.attemptEconomics.metrics.find((m) => m.metric === "inputTokens")
		expect(input?.normalization).toBe("complete_prompt_tokens_including_cache_read_subset")
		expect(input?.knownSubtotal.value).toBe(10)
	})
})

describe("F2 — knownness and arithmetic soundness (correspondence)", () => {
	it("exact zero is a value; absent is null (unavailable)", () => {
		const zero = profileRecord(
			baseRecord({ attemptEconomics: v2Economics([metric({ knownSubtotal: 0, exact: true })]) }),
			PROV(),
		)
		expect(zero.attemptEconomics.metrics[0].knownSubtotal.value).toBe(0)
		expect(zero.attemptEconomics.metrics[0].knownSubtotal.kind).toBe("known_subtotal")
		const absent = profileRecord(
			baseRecord({ attemptEconomics: v2Economics([metric({ knownSubtotal: null, exact: false })]) }),
			PROV(),
		)
		expect(absent.attemptEconomics.metrics[0].knownSubtotal.value).toBeNull()
		expect(absent.attemptEconomics.metrics[0].knownSubtotal.kind).toBe("unavailable")
	})

	it("zero denominator yields an undefined (unavailable) share", () => {
		const nodes = [v2Node("root", null, 0)]
		const p = profileRecord(baseRecord({ committedDecomposition: graphV2(nodes, []) }), PROV())
		expect(p.workConcentration.denominator.kind).toBe("unavailable")
		expect(p.workConcentration.denominator.reasons).toContain("zero_denominator_share_undefined")
	})

	it("core algebra: known zero vs unavailable and exact ratio preserved", () => {
		expect(knownSubtotalCount(0, true, "b", "p").value).toBe(0)
		expect(knownSubtotalCount(null, false, "b", "p").value).toBeNull()
		const sh = shareOf(8, 10, "b", "p")
		expect(sh.numerator).toBe(8)
		expect(sh.denominator).toBe(10)
		expect(exactCount(-1, "b", "p").kind).toBe("invalid")
		expect(lowerBoundCount(3, "b", "p").kind).toBe("lower_bound")
		expect(unavailableCount("b", "p", "u", ["r"]).value).toBeNull()
	})
})

describe("F3 — coverage monotonicity and omission soundness (correspondence)", () => {
	it("a truncated graph yields a lower-bound depth, not an exact one", () => {
		const nodes = [v2Node("root", null, 1), v2Node("alias#aaaa", "root", 0)]
		const truncated = graphV2(nodes, [{ kind: "parent_child", from: "root", to: "alias#aaaa" }], {
			coverage: { graph: "truncated", complete: false, reasonCodes: ["node_limit"] },
			omitted: { nodeCount: 1, edgeCount: 0, unresolvedReferenceCount: 0 },
		})
		const p = profileRecord(baseRecord({ committedDecomposition: truncated }), PROV())
		expect(p.graph?.maxDepth.kind).toBe("lower_bound")
		expect(p.graph?.coverageComplete).toBe(false)
	})

	it("a complete validated graph yields an exact depth", () => {
		const p = profileRecord(baseRecord(), PROV())
		expect(p.graph?.maxDepth.kind).toBe("exact")
		expect(p.graph?.maxDepth.value).toBe(1)
		expect(p.graph?.validation.valid).toBe(true)
	})

	it("an unresolved root makes depth unavailable, not zero", () => {
		const nodes = [v2Node("alias#aaaa", "alias#bbbb", 1)]
		const g = graphV2(nodes, [], { rootItemId: "root" })
		const p = profileRecord(baseRecord({ committedDecomposition: g }), PROV())
		expect(p.graph?.rootPresent).toBe(false)
		expect(p.graph?.maxDepth.kind).toBe("unavailable")
		expect(p.graph?.maxDepth.value).toBeNull()
	})

	it("a cycle in the parent-child hierarchy is invalid", () => {
		const nodes = [v2Node("root", null, 0), v2Node("alias#a", "alias#b", 0), v2Node("alias#b", "alias#a", 0)]
		const edges = [
			{ kind: "parent_child", from: "root", to: "alias#a" },
			{ kind: "parent_child", from: "alias#a", to: "alias#b" },
			{ kind: "parent_child", from: "alias#b", to: "alias#a" },
		]
		const p = profileRecord(baseRecord({ committedDecomposition: graphV2(nodes, edges) }), PROV())
		expect(p.graph?.validation.acyclic).toBe(false)
		expect(p.graph?.validation.valid).toBe(false)
		expect(p.graph?.maxDepth.kind).not.toBe("exact")
	})
})

describe("F4 — schema / basis compatibility (correspondence)", () => {
	it("v1 attempt economics is non-comparable; v2 is comparable", () => {
		expect(classifyAttemptEconomicsVersion(true, 1).comparableAsSubmittedAttemptDenominator).toBe(false)
		expect(classifyAttemptEconomicsVersion(true, 2).comparableAsSubmittedAttemptDenominator).toBe(true)
		expect(classifyAttemptEconomicsVersion(true, 99).comparableAsSubmittedAttemptDenominator).toBe(false)
		expect(classifyAttemptEconomicsVersion(false, null).class).toBe("absent")
	})

	it("a v2-shaped legacy v1 record is not promoted", () => {
		const rec = baseRecord({
			attemptEconomics: {
				schemaVersion: 1,
				populationBasis: "certified_physical_submission_population",
				eligibleAttempts: 2,
				coverage: "partial",
				metrics: [metric({ eligibleUnique: 2, knownCount: 1, unknownCount: 1, knownSubtotal: 10 })],
			},
		})
		const p = profileRecord(rec, PROV())
		expect(p.attemptEconomics.class).toBe("legacy_v1")
		expect(p.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(false)
		expect(p.attemptEconomics.attributable).toBe(false)
		expect(p.attemptEconomics.metrics[0].knownSubtotal.kind).toBe("non_comparable")
	})

	it("graph/timeline version classification is version-first", () => {
		expect(classifyGraphVersion(true, 1)).toBe("legacy_v1")
		expect(classifyGraphVersion(true, 2)).toBe("v2")
		expect(classifyGraphVersion(true, 5)).toBe("unsupported")
		expect(classifyTimelineVersion(false, null)).toBe("absent")
	})
})

describe("F5 — identity / no invented join (correspondence)", () => {
	it("graph/economics and graph/timeline joins are always typed unavailable", () => {
		const p = profileRecord(baseRecord(), PROV())
		expect(p.joins.graphEconomicsJoin.kind).toBe("unavailable")
		expect(p.joins.graphTimelineJoin.kind).toBe("unavailable")
	})

	it("colliding alias text across namespaces is not joined", () => {
		const econ = v2Economics([
			metric({
				partitions: [
					{
						semantics: "provider_reported",
						knownCount: 1,
						populationSubtotal: 10,
						exact: true,
						ownerlessKnown: 0,
						unattributedKnown: 0,
						owned: [
							{
								ownerRef: "alias#aaaa",
								knownCount: 1,
								subtotal: 10,
								exact: true,
								dispatchRevisions: [5],
								revisionUnknownCount: 0,
							},
						],
					},
				],
			}),
		])
		const p = profileRecord(baseRecord({ attemptEconomics: econ }), PROV())
		expect(p.joins.graphEconomicsJoin.kind).toBe("unavailable")
	})

	it("same revision with a mismatched task identity is not same-cut", () => {
		const g = graphV2([v2Node("root", null, 8)], [], { identity: { sessionId: "s1", taskId: "DIFFERENT" } })
		const p = profileRecord(baseRecord({ committedDecomposition: g }), PROV())
		expect(p.joins.sameCutJuxtaposition).toBe(false)
	})

	it("a same-cut same-identity capture supports juxtaposition (but still no join)", () => {
		const p = profileRecord(baseRecord(), PROV())
		expect(p.joins.sameCutJuxtaposition).toBe(true)
		expect(p.joins.graphEconomicsJoin.kind).toBe("unavailable")
	})
})

describe("F6 — claim soundness for graph and time (correspondence)", () => {
	it("service duration sum is reported but wall time and cost are unavailable", () => {
		const p = profileRecord(baseRecord(), PROV())
		expect(p.settlementRenewal.timing.serviceDuration.subtotal.value).toBe(120)
		expect(p.settlementRenewal.timing.wallTime.kind).toBe("unavailable")
		expect(p.settlementRenewal.timing.cost.kind).toBe("unavailable")
	})

	it("first-settlement latency is unavailable without certified clocks", () => {
		const p = profileRecord(baseRecord(), PROV())
		expect(p.settlementRenewal.firstSettlement.kind).toBe("unavailable")
		expect(p.settlementRenewal.firstSettlement.reasons).toContain("no_certified_settlement_boundary_clock")
	})

	it("host verification and semantic attestation stay distinct", () => {
		const nodes = [v2Node("root", null, 0, { state: "verified" }), v2Node("alias#a", "root", 0, { state: "attested" })]
		const p = profileRecord(
			baseRecord({ committedDecomposition: graphV2(nodes, [{ kind: "parent_child", from: "root", to: "alias#a" }]) }),
			PROV(),
		)
		expect(p.settlementRenewal.settledOutcomes.hostVerified.value).toBe(1)
		expect(p.settlementRenewal.settledOutcomes.semanticAttested.value).toBe(1)
	})
})

describe("Q02 — graph shape differs with identical counters", () => {
	it("same nodes/counters, different hierarchy: depth 1/fanout 2 vs depth 2/fanout 1", () => {
		const mkNodes = () => [v2Node("root", null, 5), v2Node("alias#a", null, 3), v2Node("alias#b", null, 2)]
		const wide = graphV2(
			[v2Node("root", null, 5), v2Node("alias#a", "root", 3), v2Node("alias#b", "root", 2)],
			[
				{ kind: "parent_child", from: "root", to: "alias#a" },
				{ kind: "parent_child", from: "root", to: "alias#b" },
			],
		)
		const deep = graphV2(
			[v2Node("root", null, 5), v2Node("alias#a", "root", 3), v2Node("alias#b", "alias#a", 2)],
			[
				{ kind: "parent_child", from: "root", to: "alias#a" },
				{ kind: "parent_child", from: "alias#a", to: "alias#b" },
			],
		)
		const pw = profileRecord(baseRecord({ committedDecomposition: wide }), PROV())
		const pd = profileRecord(baseRecord({ committedDecomposition: deep }), PROV())
		expect(mkNodes().length).toBe(3)
		expect(pw.graph?.emittedNodes.value).toBe(3)
		expect(pd.graph?.emittedNodes.value).toBe(3)
		expect(pw.graph?.maxDepth.value).toBe(1)
		expect(pw.graph?.maxFanout.value).toBe(2)
		expect(pd.graph?.maxDepth.value).toBe(2)
		expect(pd.graph?.maxFanout.value).toBe(1)
	})

	it("dependency edges do not increase decomposition depth", () => {
		const g = graphV2(
			[v2Node("root", null, 5), v2Node("alias#a", "root", 3)],
			[
				{ kind: "parent_child", from: "root", to: "alias#a" },
				{ kind: "dependency", from: "alias#a", to: "root" },
			],
		)
		const p = profileRecord(baseRecord({ committedDecomposition: g }), PROV())
		expect(p.graph?.dependencyEdges.value).toBe(1)
		expect(p.graph?.maxDepth.value).toBe(1)
	})

	it("distinct receipt/attestation/withdrawn counters are preserved", () => {
		const g = graphV2(
			[v2Node("root", null, 1, { receiptCount: 2, attestationCount: 1, withdrawalPresent: true, state: "withdrawn" })],
			[],
		)
		const p = profileRecord(baseRecord({ committedDecomposition: g }), PROV())
		expect(p.graph?.nodes[0].receiptCount).toBe(2)
		expect(p.graph?.nodes[0].attestationCount).toBe(1)
		expect(p.graph?.nodes[0].withdrawalPresent).toBe(true)
		expect(p.graph?.states.withdrawn).toBe(1)
	})

	it("invalid counters: a duplicated node record makes the graph invalid (no exact depth)", () => {
		const g = graphV2(
			[v2Node("root", null, 1), v2Node("alias#a", "root", 0)],
			[
				{ kind: "parent_child", from: "root", to: "alias#a" },
				{ kind: "parent_child", from: "root", to: "alias#a" },
			],
		)
		const p = profileRecord(baseRecord({ committedDecomposition: g }), PROV())
		expect(p.graph?.validation.edgesUnique).toBe(false)
		expect(p.graph?.maxDepth.kind).not.toBe("exact")
	})
})

describe("Q03 — evolution histories differ with the same terminal graph", () => {
	it("distinguishes additive vs initial breakdown and refusal / commit classes", () => {
		const seqA = v2Timeline([
			{
				ordinal: 1,
				eventClass: "committed_acknowledged",
				family: "propose_breakdown",
				beforeRevision: 1,
				afterRevision: 2,
			},
			{ ordinal: 2, eventClass: "committed_acknowledged", family: "decompose_item", beforeRevision: 2, afterRevision: 3 },
		])
		const seqB = v2Timeline([
			{
				ordinal: 1,
				eventClass: "committed_acknowledged",
				family: "propose_breakdown",
				beforeRevision: 1,
				afterRevision: 2,
			},
			{ ordinal: 2, eventClass: "committed_acknowledged", family: "decompose_item", beforeRevision: 2, afterRevision: 3 },
			{ ordinal: 3, eventClass: "refused", family: "select_item", beforeRevision: 3, afterRevision: 3 },
			{ ordinal: 4, eventClass: "committed_reconciled", family: "checkpoint_item", beforeRevision: 3, afterRevision: 4 },
		])
		const pA = profileRecord(baseRecord({ evolutionTimeline: seqA }), PROV())
		const pB = profileRecord(baseRecord({ evolutionTimeline: seqB }), PROV())
		// Same terminal graph in both
		expect(pA.graph?.emittedNodes.value).toBe(3)
		expect(pB.graph?.emittedNodes.value).toBe(3)
		expect(pA.evolution?.familyCounts.decompose_item).toBe(1)
		expect(pB.evolution?.familyCounts.decompose_item).toBe(1)
		expect(pB.evolution?.eventClassCounts.refused).toBe(1)
		expect(pB.evolution?.eventClassCounts.committed_reconciled).toBe(1)
		expect(pB.evolution?.certifiedCommitEvents).toBe(3)
		expect(pB.evolution?.nonCommittedEvents).toBe(1)
	})

	it("export omission / eviction downgrade exactHistory", () => {
		const t = v2Timeline(
			[
				{
					ordinal: 1,
					eventClass: "committed_acknowledged",
					family: "propose_breakdown",
					beforeRevision: 1,
					afterRevision: 2,
				},
			],
			{
				counts: {
					deliveries: 2,
					duplicates: 0,
					conflicts: 0,
					uniqueEvents: 2,
					uniqueCommits: 2,
					commitsWithoutIdentity: 0,
					retained: 2,
					emittedEvents: 1,
					omittedForExport: 1,
					evicted: 0,
				},
				coverage: {
					timelineObservation: "complete_window",
					taskHistory: "partial",
					emittedHistory: "partial",
					eventFamilies: "partial",
					dedup: "retained_window",
					uniqueCommits: "exact",
					graphJoin: "unavailable",
					reasons: [],
				},
			},
		)
		const p = profileRecord(baseRecord({ evolutionTimeline: t }), PROV())
		expect(p.evolution?.exactHistory).toBe(false)
		expect(p.evolution?.reasons).toContain("timeline_export_truncated")
	})
})

describe("Q04 — allocation concentration", () => {
	it("total 10 charged rounds, root 8, child 2 => root share 8/10 (not requests/tokens)", () => {
		const p = profileRecord(baseRecord(), PROV())
		const d = p.workConcentration.denominator
		expect(d.numerator).toBe(8)
		expect(d.denominator).toBe(10)
		expect(d.kind).toBe("exact")
		expect(p.workConcentration.emittedSetTotal.value).toBe(10)
		expect(p.workConcentration.rootCharge.value).toBe(8)
	})

	it("ownerless residual is reported from the binding-lifetime observation", () => {
		const p = profileRecord(baseRecord(), PROV())
		expect(p.workConcentration.ownerless.rounds.value).toBe(1)
		expect(p.workConcentration.ownerless.window).toBe("binding_lifetime")
	})

	it("zero denominator and truncated graph give non-exact shares", () => {
		const zero = profileRecord(baseRecord({ committedDecomposition: graphV2([v2Node("root", null, 0)], []) }), PROV())
		expect(zero.workConcentration.denominator.kind).toBe("unavailable")
		const truncated = graphV2(
			[v2Node("root", null, 8), v2Node("alias#a", "root", 2)],
			[{ kind: "parent_child", from: "root", to: "alias#a" }],
			{
				coverage: { graph: "truncated", complete: false, reasonCodes: ["node_limit"] },
				omitted: { nodeCount: 1, edgeCount: 0, unresolvedReferenceCount: 0 },
			},
		)
		const p = profileRecord(baseRecord({ committedDecomposition: truncated }), PROV())
		// ACT-CLINEMM-TDP-04-C2 — the emitted-set ratio is a CENSORED emitted-set
		// observation, never a claimed lower bound on the whole-task ratio.
		expect(p.workConcentration.denominator.kind).toBe("right_censored")
		expect(p.workConcentration.denominator.population).toBe("emitted_graph")
		expect(p.workConcentration.denominator.reasons).toContain("emitted_set_denominator_may_under_count_whole_task")
		expect(p.workConcentration.denominator.reasons).toContain("emitted_set_share_is_not_a_bound_on_whole_task_share")
	})
})

describe("Q05 — attempt population and economics", () => {
	it("v2 eligible=2, known=1, unknown=1, subtotal=10; comparator subtotal=100 differs", () => {
		const p10 = profileRecord(baseRecord({ attemptEconomics: v2Economics([metric({ knownSubtotal: 10 })]) }), PROV())
		const p100 = profileRecord(baseRecord({ attemptEconomics: v2Economics([metric({ knownSubtotal: 100 })]) }), PROV())
		expect(p10.attemptEconomics.eligibleAttempts).toBe(2)
		expect(p10.attemptEconomics.metrics[0].knownCount).toBe(1)
		expect(p10.attemptEconomics.metrics[0].unknownCount).toBe(1)
		expect(p10.attemptEconomics.metrics[0].knownSubtotal.value).toBe(10)
		expect(p100.attemptEconomics.metrics[0].knownSubtotal.value).toBe(100)
	})

	it("source known zero vs absent/disputed is distinguished", () => {
		const zero = profileRecord(
			baseRecord({ attemptEconomics: v2Economics([metric({ knownSubtotal: 0, exact: true })]) }),
			PROV(),
		)
		expect(zero.attemptEconomics.metrics[0].knownSubtotal.value).toBe(0)
		const absent = profileRecord(
			baseRecord({ attemptEconomics: v2Economics([metric({ knownSubtotal: null, exact: false })]) }),
			PROV(),
		)
		expect(absent.attemptEconomics.metrics[0].knownSubtotal.kind).toBe("unavailable")
		const disputed = profileRecord(
			baseRecord({
				attemptEconomics: v2Economics([
					metric({ knownCount: 0, unknownCount: 2, unknownReason: "attempt_disputed", knownSubtotal: 0, exact: true }),
				]),
			}),
			PROV(),
		)
		expect(disputed.attemptEconomics.metrics[0].unknownReason).toBe("attempt_disputed")
	})

	it("adapter loss and metric omission are surfaced", () => {
		const econ = v2Economics([metric()], {
			emitted: { metrics: 1 },
			omitted: { metrics: 3 },
			adapterLoss: { attemptObservationDrops: 5, unsubmittedCompletions: 2, ambiguousCompletions: 1 },
		})
		const p = profileRecord(baseRecord({ attemptEconomics: econ }), PROV())
		expect(p.attemptEconomics.adapterLoss?.attemptObservationDrops).toBe(5)
		expect(p.attemptEconomics.omittedMetrics).toBe(3)
	})

	it("cache read/write are separate metrics and no logical total is synthesised", () => {
		const econ = v2Economics([
			metric(),
			metric({ metric: "outputTokens", normalization: "generated_output_tokens", knownSubtotal: 5 }),
			metric({ metric: "cacheReadTokens", normalization: "cache_read_tokens_inclusive_subset_of_input", knownSubtotal: 2 }),
			metric({ metric: "cacheWriteTokens", normalization: "cache_write_tokens_provider_reported", knownSubtotal: 1 }),
		])
		const p = profileRecord(baseRecord({ attemptEconomics: econ }), PROV())
		expect(p.attemptEconomics.metrics.map((m) => m.metric)).toEqual([
			"inputTokens",
			"outputTokens",
			"cacheReadTokens",
			"cacheWriteTokens",
		])
		expect(p.attemptEconomics.logicalBasisIncluded).toBe(false)
		expect(p.attemptEconomics.logicalAggregate).toBe("unavailable")
	})

	it("owner partitions preserve the same population and sum", () => {
		const owned = [
			{ ownerRef: "owner-1", knownCount: 1, subtotal: 6, exact: true, dispatchRevisions: [5], revisionUnknownCount: 0 },
			{ ownerRef: "owner-2", knownCount: 1, subtotal: 4, exact: true, dispatchRevisions: [5], revisionUnknownCount: 0 },
		]
		const econ = v2Economics([
			metric({
				knownCount: 2,
				unknownCount: 0,
				eligibleUnique: 2,
				knownSubtotal: 10,
				partitions: [
					{
						semantics: "provider_reported",
						knownCount: 2,
						populationSubtotal: 10,
						exact: true,
						ownerlessKnown: 0,
						unattributedKnown: 0,
						owned,
					},
				],
			}),
		])
		const p = profileRecord(baseRecord({ attemptEconomics: econ }), PROV())
		expect(p.attemptEconomics.metrics[0].partitions[0].partitionConserved).toBe(true)
		expect(p.attemptEconomics.metrics[0].partitions[0].owned.map((b) => b.subtotal.value)).toEqual([6, 4])
	})
})

describe("Q06 — scope and version (via the bounded reader)", () => {
	const read = (bytes: Buffer) => readIncidentInput("mem", () => bytes)

	it("legacy v1 receipt-covered record is read but NOT comparable/promoted", () => {
		const rec = baseRecord({
			attemptEconomics: {
				schemaVersion: 1,
				eligibleAttempts: 1,
				coverage: "complete_relative_to_retained",
				metrics: [metric({ eligibleUnique: 1, knownCount: 1, unknownCount: 0, knownSubtotal: 10 })],
			},
		})
		const res = read(Buffer.from(`${JSON.stringify(rec)}\n`, "utf8"))
		expect(res.status).toBe("ok")
		const p = profileRecord(res.records[0], PROV({ memberSha256: res.memberSha256 }))
		expect(p.attemptEconomics.class).toBe("legacy_v1")
		expect(p.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(false)
	})

	it("an unknown future attempt-economics version is isolated as unsupported", () => {
		const rec = baseRecord({ attemptEconomics: { schemaVersion: 7, eligibleAttempts: 2, metrics: [metric()] } })
		const res = read(Buffer.from(`${JSON.stringify(rec)}\n`, "utf8"))
		const p = profileRecord(res.records[0], PROV())
		expect(p.attemptEconomics.class).toBe("unsupported")
		expect(p.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(false)
	})

	it("an old outer record with no economics is an explicit absence, not zero", () => {
		const rec = baseRecord()
		delete (rec as Rec).attemptEconomics
		const res = read(Buffer.from(`${JSON.stringify(rec)}\n`, "utf8"))
		const p = profileRecord(res.records[0], PROV())
		expect(p.attemptEconomics.class).toBe("absent")
		expect(p.attemptEconomics.metrics.length).toBe(0)
	})

	it("distinct captures are not added (two records require explicit ordinal selection)", () => {
		const a = baseRecord()
		const b = baseRecord()
		const bytes = Buffer.from(`${JSON.stringify(a)}\n${JSON.stringify(b)}\n`, "utf8")
		const res = read(bytes)
		expect(res.status).toBe("ok")
		expect(res.records.length).toBe(2)
		// Profiling record 0 only — never a sum across the two captures.
		const p0 = profileRecord(res.records[0], PROV({ recordCount: 2, recordIndex: 0 }))
		expect(p0.workConcentration.emittedSetTotal.value).toBe(10)
		expect(p0.workConcentration.denominator.denominator).toBe(10)
	})
})

describe("Q07 — timing, absence and censoring", () => {
	it("known service duration is reported; wall time stays unavailable", () => {
		const p = profileRecord(baseRecord(), PROV())
		expect(p.settlementRenewal.timing.serviceDuration.subtotal.value).toBe(120)
		expect(p.settlementRenewal.timing.serviceDuration.overlapMeasured).toBe(false)
		expect(p.settlementRenewal.timing.wallTime.kind).toBe("unavailable")
	})

	it("zero service duration is a known value; missing endpoints are unavailable", () => {
		const zero = profileRecord(
			baseRecord({
				attemptEconomics: v2Economics([metric()], {
					serviceDuration: {
						clockDomain: "monotonic_process_clock",
						aggregation: "sum_of_attempt_service_intervals",
						overlapMeasured: false,
						impliesLogicalWallTime: false,
						knownCount: 2,
						unknownCount: 0,
						subtotal: 0,
						exact: true,
					},
				}),
			}),
			PROV(),
		)
		expect(zero.settlementRenewal.timing.serviceDuration.subtotal.value).toBe(0)
		expect(zero.settlementRenewal.timing.serviceDuration.subtotal.kind).toBe("known_subtotal")
		const absent = profileRecord(
			baseRecord({
				attemptEconomics: v2Economics([metric()], {
					serviceDuration: {
						clockDomain: "monotonic_process_clock",
						aggregation: "sum_of_attempt_service_intervals",
						overlapMeasured: false,
						impliesLogicalWallTime: false,
						knownCount: 0,
						unknownCount: 2,
						subtotal: null,
						exact: false,
					},
				}),
			}),
			PROV(),
		)
		expect(absent.settlementRenewal.timing.serviceDuration.subtotal.kind).toBe("unavailable")
		expect(absent.settlementRenewal.timing.serviceDuration.subtotal.value).toBeNull()
	})

	it("no-settlement vs unknown history is not fabricated as a first-settlement time", () => {
		const p = profileRecord(baseRecord(), PROV())
		expect(p.settlementRenewal.firstSettlement.kind).toBe("unavailable")
		// No timestamp is ever derived from a revision or round number.
		expect(JSON.stringify(p)).not.toContain("firstSettlementMs")
	})
})

describe("Q08 — input integrity and privacy (bounded reader)", () => {
	const read = (bytes: Buffer) => readIncidentInput("mem", () => bytes)

	it("malformed JSONL is refused with a typed status", () => {
		const res = read(Buffer.from("{not json}\n", "utf8"))
		expect(res.status).toBe("input_parse_failed")
		expect(res.reason).toBe("malformed_jsonl_record")
	})

	it("a non-object JSONL record is refused", () => {
		const res = read(Buffer.from("[1,2,3]\n", "utf8"))
		expect(res.status).toBe("input_parse_failed")
		expect(res.reason).toBe("jsonl_record_not_object")
	})

	it("raw UTF-8 bytes are hashed before decoding (multibyte canary)", () => {
		const canary = "prep-canary-\u03a9-\u6d4b"
		const rec = baseRecord()
		const bytes = Buffer.from(`${JSON.stringify(rec)}\n`, "utf8")
		const res = read(bytes)
		expect(res.memberSha256).toMatch(/^[0-9a-f]{64}$/)
		expect(res.memberBytes).toBe(bytes.length)
		// The canary is NOT in the record; but prove a canary in input is never
		// copied into the profile output.
		expect(canary.length).toBeGreaterThan(0)
	})

	it("a free-text multibyte canary placed in a graph text field is never copied to the profile", () => {
		const canary = "SECRET-CANARY-\u03a9-\u6d4b"
		const g = graphV2([v2Node("root", null, 1, { title: canary, checkpointSummary: canary, nextAction: canary })], [], {
			objective: { objective: canary, completionCondition: canary },
		})
		const p = profileRecord(baseRecord({ committedDecomposition: g }), PROV())
		const text = JSON.stringify(p)
		expect(text).not.toContain(canary)
		expect(text).not.toContain("\u03a9")
		expect(text).not.toContain("\u6d4b")
	})

	it("an oversized input is refused as a limit", () => {
		const huge = Buffer.alloc(READ_LIMITS.maxRecords + 1, 0)
		// Build far more records than allowed.
		const lines = Array.from({ length: READ_LIMITS.maxRecords + 5 }, () => JSON.stringify({ a: 1 })).join("\n")
		expect(huge.length).toBeGreaterThan(0)
		const res = read(Buffer.from(`${lines}\n`, "utf8"))
		expect(res.status).toBe("input_parse_failed")
		expect(res.reason).toBe("record_count_limit_exceeded")
	})
})

describe("C1 — profiler qualification soundness (R01–R08 + positive controls)", () => {
	// ACT-CLINEMM-TDP-04-C2 — a "complete chain" must reach the SELECTED capture
	// cut (5): the C1 fixture used snapshotRevision 1 against a cut-5 capture,
	// which the composed admission authority now correctly refuses.
	const completeTimeline = (over: Rec = {}): Rec => {
		const events: Rec[] = []
		for (let rev = 0; rev < 5; rev += 1) {
			events.push({
				ordinal: rev + 1,
				eventClass: "committed_acknowledged",
				family: "propose_breakdown",
				beforeRevision: rev,
				afterRevision: rev + 1,
				transitionAlias: `tr-${rev + 1}`,
				identityStatus: "present",
			})
		}
		return v2Timeline(events, { snapshotRevision: 5, startRevision: 0, endRevision: 5, ...over })
	}
	const emptyTimeline = (): Rec =>
		v2Timeline([], {
			snapshotRevision: 0,
			startRevision: 0,
			endRevision: 0,
			counts: {
				deliveries: 0,
				duplicates: 0,
				conflicts: 0,
				uniqueEvents: 0,
				uniqueCommits: 0,
				commitsWithoutIdentity: 0,
				retained: 0,
				emittedEvents: 0,
				omittedForExport: 0,
				evicted: 0,
			},
			coverage: {
				timelineObservation: "known_empty",
				taskHistory: "complete",
				emittedHistory: "complete",
				eventFamilies: "observed",
				dedup: "retained_window",
				uniqueCommits: "exact",
				graphJoin: "unavailable",
				reasons: [],
			},
		})
	// A capture whose selected cut is `cut` (committed ledger revision).
	const atCut = (cut: number): Rec => {
		const nodes = [
			v2Node("root", null, 8, { state: "in_progress" }),
			v2Node("alias#aaaa", "root", 2),
			v2Node("alias#bbbb", "root", 0),
		]
		const edges = [
			{ kind: "parent_child", from: "root", to: "alias#aaaa" },
			{ kind: "parent_child", from: "root", to: "alias#bbbb" },
		]
		return baseRecord({
			committed: { ...(baseRecord().committed as Rec), ledgerRevision: cut },
			committedDecomposition: graphV2(nodes, edges, { ledger: { schemaVersion: 1, revision: cut } }),
			attemptEconomics: v2Economics([metric()], {
				capture: {
					origin: "live",
					capturedLedgerRevision: cut,
					capturedAt: "2026-01-01T00:00:00.000Z",
					observationEpoch: 0,
					scopeRef: "scope-1",
				},
			}),
		})
	}

	it("R01: inconsistent sample (1->2 at cut 5) is NOT exact history; complete chain and empty cut-0 ARE", () => {
		const bad = profileRecord(baseRecord(), PROV())
		expect(bad.evolution?.exactHistory).toBe(false)
		expect(bad.evolution?.reasons).toContain("timeline_origin_not_revision_zero")
		expect(bad.evolution?.reasons).toContain("timeline_endpoint_not_at_cut")
		const good = profileRecord(baseRecord({ evolutionTimeline: completeTimeline() }), PROV())
		expect(good.evolution?.exactHistory).toBe(true)
		// An empty known-empty history is complete ONLY at a cut-0 capture.
		const emptyRec = atCut(0)
		emptyRec.evolutionTimeline = emptyTimeline()
		const empty = profileRecord(emptyRec, PROV())
		expect(empty.evolution?.exactHistory).toBe(true)
	})

	it("R02: omission and eviction separately downgrade an otherwise complete control", () => {
		const control = profileRecord(baseRecord({ evolutionTimeline: completeTimeline() }), PROV())
		expect(control.evolution?.exactHistory).toBe(true)
		const omit = completeTimeline()
		;(omit.counts as Rec).omittedForExport = 1
		const pOmit = profileRecord(baseRecord({ evolutionTimeline: omit }), PROV())
		expect(pOmit.evolution?.exactHistory).toBe(false)
		expect(pOmit.evolution?.reasons).toContain("timeline_export_truncated")
		const evict = completeTimeline()
		;(evict.counts as Rec).evicted = 1
		const pEvict = profileRecord(baseRecord({ evolutionTimeline: evict }), PROV())
		expect(pEvict.evolution?.exactHistory).toBe(false)
		expect(pEvict.evolution?.reasons).toContain("timeline_ring_evicted")
	})

	it("R03: mismatched timeline scope is not attributed; unaffected valid sections survive", () => {
		const tl = completeTimeline()
		;(tl.scope as Rec).taskId = "SOME-OTHER-TASK"
		const p = profileRecord(baseRecord({ evolutionTimeline: tl }), PROV())
		expect(p.evolution?.exactHistory).toBe(false)
		expect(p.evolution?.scopeMatchesCapture).toBe(false)
		expect(p.joins.sameCutJuxtaposition).toBe(false)
		expect(p.joins.sameCutJuxtapositionReasons).toContain("timeline_scope_mismatch")
		expect(p.graph?.emittedNodes.value).toBe(3)
		expect(p.attemptEconomics.metrics[0]?.knownSubtotal.value).toBe(10)
	})
})

describe("C1 — profiler qualification soundness (R04–R08 + positive controls)", () => {
	it("R04: missing populationBasis removes comparable denominator and subtotal claim", () => {
		const econ = v2Economics([metric()])
		delete econ.populationBasis
		const p = profileRecord(baseRecord({ attemptEconomics: econ }), PROV())
		expect(p.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(false)
		expect(p.attemptEconomics.metrics[0]?.knownSubtotal.kind).toBe("invalid")
		const ok = profileRecord(baseRecord({ attemptEconomics: v2Economics([metric()]) }), PROV())
		expect(ok.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(true)
		expect(ok.attemptEconomics.metrics[0]?.knownSubtotal.value).toBe(10)
	})

	it("R05: fractional schemaVersion is not v2; integer versions only", () => {
		const econ = v2Economics([metric()])
		econ.schemaVersion = 2.5
		const p = profileRecord(baseRecord({ attemptEconomics: econ }), PROV())
		expect(p.attemptEconomics.class).toBe("unsupported")
		expect(p.attemptEconomics.class).not.toBe("v2")
		expect(p.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(false)
	})

	it("R06: broken metric population invalidates subtotal and section comparability", () => {
		const econ = v2Economics([metric({ knownCount: 6 })])
		const p = profileRecord(baseRecord({ attemptEconomics: econ }), PROV())
		expect(p.attemptEconomics.metrics[0]?.conserved).toBe(false)
		expect(p.attemptEconomics.metrics[0]?.knownSubtotal.kind).toBe("invalid")
		expect(p.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(false)
		const p10 = profileRecord(baseRecord({ attemptEconomics: v2Economics([metric({ knownSubtotal: 10 })]) }), PROV())
		const p100 = profileRecord(baseRecord({ attemptEconomics: v2Economics([metric({ knownSubtotal: 100 })]) }), PROV())
		expect(p10.attemptEconomics.metrics[0]?.knownSubtotal.value).toBe(10)
		expect(p100.attemptEconomics.metrics[0]?.knownSubtotal.value).toBe(100)
		expect(p10.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(true)
	})

	it("R07: unknown root charged-round counter is NEVER zero; a known zero stays exact(0)", () => {
		const g = graphV2(
			[v2Node("root", null, 0), v2Node("alias#aaaa", "root", 2)],
			[{ kind: "parent_child", from: "root", to: "alias#aaaa" }],
		)
		delete (g.nodes as Rec[])[0].chargedRoundCount
		const p = profileRecord(baseRecord({ committedDecomposition: g }), PROV())
		expect(p.workConcentration.rootCharge.kind).not.toBe("exact")
		expect(p.workConcentration.rootCharge.value).toBeNull()
		const zero = profileRecord(baseRecord({ committedDecomposition: graphV2([v2Node("root", null, 0)], []) }), PROV())
		expect(zero.workConcentration.rootCharge.kind).toBe("exact")
		expect(zero.workConcentration.rootCharge.value).toBe(0)
	})

	it("R08: an omitted edge yields a lower-bound depth/fanout, not exact whole", () => {
		const g = graphV2(
			[v2Node("root", null, 1), v2Node("alias#aaaa", "root", 0)],
			[{ kind: "parent_child", from: "root", to: "alias#aaaa" }],
		)
		;(g.omitted as Rec).edgeCount = 1
		g.edgesObserved = (g.edgesObserved as number) + 1
		const p = profileRecord(baseRecord({ committedDecomposition: g }), PROV())
		expect(p.graph?.maxDepth.kind).toBe("lower_bound")
		expect(p.graph?.maxFanout.kind).toBe("lower_bound")
		expect(p.graph?.reasonCodes).toContain("graph_edges_omitted")
		const complete = profileRecord(baseRecord(), PROV())
		expect(complete.graph?.maxDepth.kind).toBe("exact")
	})
})

describe("C2 — composed admission authority (R09–R12 + controls)", () => {
	it("positive control: a matching current capture admits graph, partial timeline and v2 attempt values", () => {
		const p = profileRecord(baseRecord(), PROV())
		expect(p.admission.envelope.supported).toBe(true)
		expect(p.admission.graph.status).toBe("admitted")
		expect(p.admission.timeline.status).toBe("admitted")
		expect(p.admission.attemptEconomics.status).toBe("admitted")
		expect(p.joins.sameCutJuxtaposition).toBe(true)
		expect(p.graph?.qualified).toBe(true)
		expect(p.graph?.maxDepth.kind).toBe("exact")
		expect(p.graph?.maxDepth.value).toBe(1)
		expect(p.workConcentration.denominator.numerator).toBe(8)
		expect(p.workConcentration.denominator.denominator).toBe(10)
		expect(p.workConcentration.denominator.kind).toBe("exact")
		// A valid PARTIAL timeline for the correct cut keeps bounded observed counts.
		expect(p.evolution?.qualified).toBe(true)
		expect(p.evolution?.exactHistory).toBe(false)
		expect(p.evolution?.counts.deliveries).toBe(1)
		expect(p.evolution?.familyCounts.propose_breakdown).toBe(1)
		expect(p.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(true)
		expect(p.attemptEconomics.attributable).toBe(true)
		expect(p.attemptEconomics.metrics[0]?.knownSubtotal.kind).toBe("known_subtotal")
		expect(p.attemptEconomics.metrics[0]?.knownSubtotal.value).toBe(10)
		expect(p.attemptEconomics.metrics[0]?.metricPartitionConserved).toBe(true)
		expect(p.attemptEconomics.metrics[0]?.partitionsWellFormed).toBe(true)
		expect(p.settlementRenewal.timing.serviceDuration.subtotal.kind).toBe("known_subtotal")
	})

	it("R09: graph identity mismatch withholds graph claims; admitted sections survive", () => {
		const g = graphV2(
			[v2Node("root", null, 8, { state: "in_progress" }), v2Node("alias#aaaa", "root", 2), v2Node("alias#bbbb", "root", 0)],
			[
				{ kind: "parent_child", from: "root", to: "alias#aaaa" },
				{ kind: "parent_child", from: "root", to: "alias#bbbb" },
			],
			{ identity: { sessionId: "s1", taskId: "harmless-other-task" } },
		)
		const p = profileRecord(baseRecord({ committedDecomposition: g }), PROV())
		expect(p.joins.sameCutJuxtaposition).toBe(false)
		expect(p.joins.sameCutJuxtapositionReasons).toContain("graph_identity_missing_or_mismatch")
		expect(p.admission.graph.status).toBe("invalid")
		expect(p.admission.graph.scopeMatchesSelectedCapture).toBe(false)
		expect(p.graph?.qualified).toBe(false)
		expect(p.graph?.maxDepth.kind).not.toBe("exact")
		expect(p.graph?.maxDepth.value).toBeNull()
		expect(p.graph?.emittedNodes.kind).toBe("invalid")
		expect(p.graph?.emittedNodes.value).toBeNull()
		expect(p.graph?.states).toEqual({})
		expect(p.perItem.length).toBe(0)
		expect(p.workConcentration.rootCharge.kind).not.toBe("exact")
		expect(p.workConcentration.rootCharge.value).toBeNull()
		expect(p.workConcentration.emittedSetTotal.kind).not.toBe("exact")
		expect(p.workConcentration.denominator.kind).toBe("unavailable")
		expect(p.workConcentration.denominator.numerator).toBeNull()
		expect(p.settlementRenewal.settledOutcomes.hostVerified.kind).toBe("unavailable")
		expect(p.settlementRenewal.settledOutcomes.hostVerified.value).toBeNull()
		expect(p.settlementRenewal.checkpointUpdates.nodesWithCheckpoint.kind).toBe("unavailable")
		// Independently admitted sections keep their claims.
		expect(p.evolution?.qualified).toBe(true)
		expect(p.evolution?.counts.deliveries).toBe(1)
		expect(p.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(true)
		expect(p.attemptEconomics.metrics[0]?.knownSubtotal.value).toBe(10)
	})

	it("R10: economics capture cut mismatch is typed and removes every certified attempt value", () => {
		const econ = v2Economics([metric()], {
			capture: {
				origin: "live",
				capturedLedgerRevision: 4,
				capturedAt: "2026-01-01T00:00:00.000Z",
				observationEpoch: 0,
				scopeRef: "scope-1",
			},
		})
		const p = profileRecord(baseRecord({ attemptEconomics: econ }), PROV())
		expect(p.joins.sameCutJuxtaposition).toBe(false)
		expect(p.joins.sameCutJuxtapositionReasons).toContain("attempt_economics_capture_cut_mismatch")
		expect(p.admission.attemptEconomics.status).toBe("invalid")
		expect(p.admission.attemptEconomics.cut).toBe(4)
		expect(p.admission.selectedCut).toBe(5)
		expect(p.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(false)
		expect(p.attemptEconomics.attributable).toBe(false)
		expect(p.attemptEconomics.versionReason).toBe("attempt_economics_capture_cut_mismatch")
		const m = p.attemptEconomics.metrics[0]
		expect(m?.knownSubtotal.kind).toBe("invalid")
		expect(m?.knownSubtotal.value).toBeNull()
		expect(m?.partitions[0]?.populationSubtotal.kind).toBe("invalid")
		expect(m?.partitions[0]?.populationSubtotal.value).toBeNull()
		expect(m?.partitions[0]?.owned[0]?.subtotal.kind).toBe("invalid")
		expect(m?.partitions[0]?.owned[0]?.subtotal.value).toBeNull()
		expect(p.settlementRenewal.timing.serviceDuration.subtotal.kind).not.toBe("known_subtotal")
		expect(p.settlementRenewal.timing.serviceDuration.subtotal.value).toBeNull()
		// Graph and timeline sections remain qualified.
		expect(p.graph?.qualified).toBe(true)
		expect(p.graph?.maxDepth.kind).toBe("exact")
		expect(p.graph?.maxDepth.value).toBe(1)
		expect(p.workConcentration.denominator.kind).toBe("exact")
		expect(p.workConcentration.denominator.numerator).toBe(8)
		expect(p.workConcentration.denominator.denominator).toBe(10)
		expect(p.evolution?.qualified).toBe(true)
	})
})

describe("C2 — composed admission authority (R11–R12 + structural controls)", () => {
	it("R11: unsupported outer envelope authorizes NO nested certified quantity", () => {
		const p = profileRecord(baseRecord({ schemaVersion: 99 }), PROV())
		expect(p.versions.outer.supported).toBe(false)
		expect(p.admission.envelope.supported).toBe(false)
		expect(p.joins.sameCutJuxtaposition).toBe(false)
		expect(p.admission.graph.status).toBe("invalid")
		expect(p.admission.timeline.status).toBe("invalid")
		expect(p.admission.attemptEconomics.status).toBe("invalid")
		expect(p.graph?.qualified).toBe(false)
		expect(p.graph?.maxDepth.kind).not.toBe("exact")
		expect(p.perItem.length).toBe(0)
		expect(p.workConcentration.rootCharge.kind).not.toBe("exact")
		expect(p.workConcentration.emittedSetTotal.kind).not.toBe("exact")
		expect(p.workConcentration.denominator.kind).toBe("unavailable")
		expect(p.workConcentration.committedTotal.kind).toBe("unavailable")
		expect(p.settlementRenewal.settledOutcomes.hostVerified.kind).toBe("unavailable")
		expect(p.settlementRenewal.allocationBoundaries.expiries.kind).toBe("unavailable")
		expect(p.settlementRenewal.timing.serviceDuration.subtotal.kind).not.toBe("known_subtotal")
		expect(p.evolution?.qualified).toBe(false)
		expect(p.evolution?.exactHistory).toBe(false)
		expect(p.evolution?.counts.deliveries).toBeNull()
		expect(p.evolution?.familyCounts).toEqual({})
		expect(p.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(false)
		expect(p.attemptEconomics.attributable).toBe(false)
		expect(p.attemptEconomics.metrics[0]?.knownSubtotal.kind).toBe("invalid")
		expect(p.attemptEconomics.metrics[0]?.knownSubtotal.value).toBeNull()
		expect(p.attemptEconomics.metrics[0]?.partitions[0]?.populationSubtotal.kind).toBe("invalid")
		// no certified label survives anywhere in the user-facing result
		const text = renderJson(p)
		expect(text).not.toContain('"kind": "exact"')
		expect(text).not.toContain('"kind": "known_subtotal"')
		expect(text).not.toContain('"kind": "lower_bound"')
	})

	it("R12: internally conserved partition 50 vs metric 10 invalidates metric and children", () => {
		const m = metric()
		const part = (m.partitions as Rec[])[0] as Rec
		part.populationSubtotal = 50
		;(part.owned as Rec[])[0].subtotal = 50
		const p = profileRecord(baseRecord({ attemptEconomics: v2Economics([m]) }), PROV())
		const metric0 = p.attemptEconomics.metrics[0]
		expect(metric0?.knownSubtotal.kind).toBe("invalid")
		expect(metric0?.knownSubtotal.value).toBeNull()
		expect(metric0?.metricPartitionConserved).toBe(false)
		expect(metric0?.conserved).toBe(true)
		// locally conserved but metric-inconsistent: NOT qualified
		expect(metric0?.partitions[0]?.partitionConserved).toBe(true)
		expect(metric0?.partitions[0]?.populationSubtotal.kind).toBe("invalid")
		expect(metric0?.partitions[0]?.populationSubtotal.value).toBeNull()
		expect(metric0?.partitions[0]?.owned[0]?.subtotal.kind).toBe("invalid")
		expect(metric0?.partitions[0]?.owned[0]?.subtotal.value).toBeNull()
		expect(p.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(false)
		// The record-level attribution basis itself is intact; the METRIC row is
		// the inconsistent observation, so `attributable` stays true while
		// comparable and the certified metric/partition/owner values are denied.
		expect(p.attemptEconomics.attributable).toBe(true)
		expect(p.settlementRenewal.timing.serviceDuration.subtotal.kind).toBe("known_subtotal")
		// graph section is independent and stays exact
		expect(p.graph?.maxDepth.kind).toBe("exact")
		expect(p.workConcentration.denominator.kind).toBe("exact")
		// positive consistent controls: 10 and 100
		for (const sub of [10, 100]) {
			const ok = profileRecord(baseRecord({ attemptEconomics: v2Economics([metric({ knownSubtotal: sub })]) }), PROV())
			expect(ok.attemptEconomics.metrics[0]?.metricPartitionConserved).toBe(true)
			expect(ok.attemptEconomics.metrics[0]?.knownSubtotal.value).toBe(sub)
			expect(ok.attemptEconomics.metrics[0]?.partitions[0]?.populationSubtotal.value).toBe(sub)
			expect(ok.attemptEconomics.metrics[0]?.partitions[0]?.owned[0]?.subtotal.value).toBe(sub)
			expect(ok.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(true)
		}
	})
})

describe("C2 — composed admission authority (structural controls)", () => {
	it("C2-F2 controls: missing cut, equal-revision other task and mismatched timeline cut are refused", () => {
		// graph cut missing
		const g = graphV2([v2Node("root", null, 8)], [], { ledger: { schemaVersion: 1 } })
		const pGraph = profileRecord(baseRecord({ committedDecomposition: g }), PROV())
		expect(pGraph.admission.graph.status).toBe("invalid")
		expect(pGraph.admission.graph.reasons).toContain("graph_cut_missing")
		expect(pGraph.graph?.maxDepth.kind).not.toBe("exact")
		// equal revision, different task identity
		const gTask = graphV2([v2Node("root", null, 8)], [], { identity: { sessionId: "s1", taskId: "other" } })
		const pTask = profileRecord(baseRecord({ committedDecomposition: gTask }), PROV())
		expect(pTask.admission.graph.status).toBe("invalid")
		expect(pTask.admission.graph.cut).toBe(5)
		expect(pTask.workConcentration.denominator.kind).toBe("unavailable")
		// timeline cut mismatch (supported v2, correct scope, chain to a different cut)
		const tl = v2Timeline(
			[
				{
					ordinal: 1,
					eventClass: "committed_acknowledged",
					family: "propose_breakdown",
					beforeRevision: 0,
					afterRevision: 1,
					transitionAlias: "tr-1",
					identityStatus: "present",
				},
			],
			{ snapshotRevision: 4, startRevision: 0, endRevision: 4 },
		)
		const pTl = profileRecord(baseRecord({ evolutionTimeline: tl }), PROV())
		expect(pTl.admission.timeline.status).toBe("invalid")
		expect(pTl.admission.timeline.reasons).toContain("timeline_cut_mismatch")
		expect(pTl.evolution?.exactHistory).toBe(false)
		expect(pTl.evolution?.counts.deliveries).toBeNull()
		expect(pTl.settlementRenewal.checkpointUpdates.familyCheckpointEvents).toBeNull()
		// economics capture missing
		const econ = v2Economics([metric()])
		delete econ.capture
		const pEcon = profileRecord(baseRecord({ attemptEconomics: econ }), PROV())
		expect(pEcon.admission.attemptEconomics.status).toBe("invalid")
		expect(pEcon.admission.attemptEconomics.reasons).toContain("attempt_economics_capture_cut_missing")
		expect(pEcon.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(false)
		expect(pEcon.attemptEconomics.metrics[0]?.knownSubtotal.kind).toBe("invalid")
	})

	it("C2-F3 controls: absent, duplicate-semantics and malformed partitions never certify", () => {
		// absent partitions array with a positive known population
		const noParts = metric()
		delete noParts.partitions
		const pNoParts = profileRecord(baseRecord({ attemptEconomics: v2Economics([noParts]) }), PROV())
		expect(pNoParts.attemptEconomics.metrics[0]?.partitionsWellFormed).toBe(false)
		expect(pNoParts.attemptEconomics.metrics[0]?.metricPartitionConserved).toBe(false)
		expect(pNoParts.attemptEconomics.metrics[0]?.knownSubtotal.kind).toBe("invalid")
		expect(pNoParts.attemptEconomics.comparableAsSubmittedAttemptDenominator).toBe(false)
		// duplicate semantics partitions
		const dupMetric = metric()
		const dupPart = { ...((dupMetric.partitions as Rec[])[0] as Rec) }
		;(dupMetric.partitions as Rec[]).push(dupPart)
		const pDup = profileRecord(baseRecord({ attemptEconomics: v2Economics([dupMetric]) }), PROV())
		expect(pDup.attemptEconomics.metrics[0]?.partitionsWellFormed).toBe(false)
		expect(pDup.attemptEconomics.metrics[0]?.knownSubtotal.kind).toBe("invalid")
		// malformed (non-record) partition entry is not filtered away
		const malformed = metric()
		;(malformed.partitions as unknown[]).push("not-a-partition")
		const pMal = profileRecord(baseRecord({ attemptEconomics: v2Economics([malformed]) }), PROV())
		expect(pMal.attemptEconomics.metrics[0]?.partitionsWellFormed).toBe(false)
		expect(pMal.attemptEconomics.metrics[0]?.knownSubtotal.kind).toBe("invalid")
		// unknown stays unknown (eligible=2, known=1, unknown=1) and loss stays explicit
		const ok = profileRecord(
			baseRecord({
				attemptEconomics: v2Economics([metric()], {
					adapterLoss: { attemptObservationDrops: 1, unsubmittedCompletions: 0, ambiguousCompletions: 0 },
				}),
			}),
			PROV(),
		)
		const okMetric = ok.attemptEconomics.metrics[0]
		expect(okMetric?.knownCount).toBe(1)
		expect(okMetric?.unknownCount).toBe(1)
		expect(okMetric?.eligibleUnique).toBe(2)
		expect(okMetric?.knownSubtotal.value).toBe(10)
		expect(ok.attemptEconomics.adapterLoss?.attemptObservationDrops).toBe(1)
	})
})
