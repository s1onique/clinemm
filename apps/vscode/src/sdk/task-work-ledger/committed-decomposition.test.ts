/**
 * ACT-CLINEMM-TDP-01-COMMITTED-DECOMPOSITION-EVIDENCE-01 — unit qualification
 * of the PURE committed decomposition projection.
 *
 * These assertions exercise the projection directly against snapshot fixtures:
 * determinism, input immutability, topology, authority/progress provenance,
 * allocation coverage rules, bounded truncation, privacy/aliasing and explicit
 * unavailable cases. The production-seam qualification (real compiled kernel,
 * real capture, real incident export) lives in
 * `__tests__/flight-recorder-tdp01-committed-decomposition.test.ts`.
 */

import { describe, expect, it } from "vitest"
import {
	presentScopedIdentities,
	projectCommittedDecomposition as projectCommittedDecompositionNullable,
	TWL_COMMITTED_DECOMPOSITION_SCHEMA_VERSION,
	type TWLCommittedDecomposition,
	type TWLCommittedDecompositionOptions,
} from "./committed-decomposition"
import type { TWLSnapshotJson, TWLWorkItemJson } from "./elm-bridge"
import { projectTerminalTelemetry } from "./terminal-telemetry-projection"

/** The v2 projection fails closed (null) when the minimum envelope cannot fit. */
function mustProject(input: TWLSnapshotJson, opts: TWLCommittedDecompositionOptions = options()): TWLCommittedDecomposition {
	const record = projectCommittedDecompositionNullable(input, opts)
	if (record === null) throw new Error("expected a bounded decomposition record, got fail-closed null")
	return record
}

/** Non-null test view over the bounded projection. */
const projectCommittedDecomposition = mustProject

/** The deterministic v2 scoped alias for a raw identifier in this fixture scope. */
function presentedId(raw: string, sessionId = "session-tdp01", taskId = "session-tdp01"): string {
	return presentScopedIdentities([raw], `${sessionId}\u0000${taskId}`).presented.get(raw) ?? ""
}

function item(itemId: string, overrides: Partial<TWLWorkItemJson> = {}): TWLWorkItemJson {
	return {
		itemId,
		parentItemId: null,
		title: `title of ${itemId}`,
		state: "pending",
		dependencies: [],
		blockers: [],
		evidenceRefs: [],
		checkpoint: null,
		nextAction: null,
		verificationCondition: null,
		conditionId: `cond-${itemId}`,
		pendingRequestRevision: null,
		receipts: [],
		childItemIds: [],
		withdrawalReason: null,
		yieldCount: 0,
		assuranceRequirement: "host_verification",
		attestations: [],
		chargedRoundIds: [],
		createdRevision: 1,
		updatedRevision: 1,
		...overrides,
	}
}

function snapshot(overrides: Partial<TWLSnapshotJson> = {}): TWLSnapshotJson {
	return {
		schemaVersion: 4,
		sessionId: "session-tdp01",
		taskId: "session-tdp01",
		revision: 7,
		status: { kind: "active" },
		parent: { objective: "SECRET objective text", completionCondition: null },
		items: [item("root", { state: "in_progress", updatedRevision: 7 })],
		activeItemId: "root",
		quantum: { roundsUsed: 3, roundLimit: 8 },
		suspended: false,
		lastTransitionId: "transition-1",
		terminalReason: null,
		completionPolicy: "host_verification_only",
		qualificationRequirement: "none",
		allocationTracking: true,
		allocationHistoryComplete: true,
		...overrides,
	}
}

function options(overrides: Partial<TWLCommittedDecompositionOptions> = {}): TWLCommittedDecompositionOptions {
	return { capturedAt: "2026-12-19T00:00:00.000Z", origin: "live", ...overrides }
}

/** A PHASE-oriented committed graph: root -> phase-1 -> phase-2 -> phase-3. */
function phaseOrientedSnapshot(): TWLSnapshotJson {
	return snapshot({
		items: [
			item("root", {
				state: "decomposed",
				childItemIds: ["phase-1"],
				createdRevision: 1,
				updatedRevision: 7,
			}),
			item("phase-1", { state: "decomposed", parentItemId: "root", childItemIds: ["phase-2"] }),
			item("phase-2", { state: "decomposed", parentItemId: "phase-1", childItemIds: ["phase-3"] }),
			item("phase-3", { state: "in_progress", parentItemId: "phase-2", chargedRoundIds: ["r1", "r2"] }),
		],
		activeItemId: "phase-3",
	})
}

/** A FINDING-oriented committed graph over the SAME ids, states and rounds. */
function findingOrientedSnapshot(): TWLSnapshotJson {
	return snapshot({
		items: [
			item("root", {
				state: "decomposed",
				childItemIds: ["phase-1", "phase-2", "phase-3"],
				createdRevision: 1,
				updatedRevision: 7,
			}),
			item("phase-1", { state: "decomposed", parentItemId: "root" }),
			item("phase-2", { state: "decomposed", parentItemId: "root" }),
			item("phase-3", { state: "in_progress", parentItemId: "root", chargedRoundIds: ["r1", "r2"] }),
		],
		activeItemId: "phase-3",
	})
}

describe("ACT-CLINEMM-TDP-01 — the incumbent projection cannot see topology (W0 probe)", () => {
	it("projects two deliberately different graphs identically under projectTerminalTelemetry", () => {
		const phase = projectTerminalTelemetry(phaseOrientedSnapshot())
		const finding = projectTerminalTelemetry(findingOrientedSnapshot())
		// W0 PROBE: the incumbent projection sees states and counters, never the
		// parent/child topology, so the two graphs are indistinguishable to it.
		expect(phase).toEqual(finding)

		// The committed decomposition DOES distinguish them, independent of the
		// total charged rounds (both graphs charge exactly 2 rounds).
		const phaseGraph = projectCommittedDecomposition(phaseOrientedSnapshot(), options())
		const findingGraph = projectCommittedDecomposition(findingOrientedSnapshot(), options())
		expect(phaseGraph.edgesObserved).toBe(findingGraph.edgesObserved)
		const rootOutgoing = (graph: TWLCommittedDecomposition): number =>
			graph.edges.filter((edge) => edge.from === "root").length
		expect(rootOutgoing(phaseGraph)).toBe(1)
		expect(rootOutgoing(findingGraph)).toBe(3)
		const phaseShape = phaseGraph.nodes.map((node) => node.childCount).sort()
		const findingShape = findingGraph.nodes.map((node) => node.childCount).sort()
		expect(phaseShape).not.toEqual(findingShape)
		// Both put 2 charged rounds on a child, yet the SHAPE differs.
		const phaseRounds = phaseGraph.nodes.reduce((sum, node) => sum + node.chargedRoundCount, 0)
		const findingRounds = findingGraph.nodes.reduce((sum, node) => sum + node.chargedRoundCount, 0)
		expect(phaseRounds).toBe(findingRounds)
		expect(phaseGraph.nodes.find((node) => node.itemId === presentedId("phase-2"))?.childCount).toBe(1)
		expect(findingGraph.nodes.find((node) => node.itemId === "root")?.childCount).toBe(3)
	})
})

describe("ACT-CLINEMM-TDP-01 — determinism and input immutability", () => {
	it("emits identical bytes for identical snapshots and never mutates the input", () => {
		const input = phaseOrientedSnapshot()
		const before = JSON.stringify(input)
		const first = projectCommittedDecomposition(input, options())
		const second = projectCommittedDecomposition(input, options())
		expect(JSON.stringify(first)).toBe(JSON.stringify(second))
		expect(JSON.stringify(input)).toBe(before)
		expect(first.schemaVersion).toBe(TWL_COMMITTED_DECOMPOSITION_SCHEMA_VERSION)
		expect(first.ledger).toEqual({ schemaVersion: 4, revision: 7 })
		expect(first.identity).toEqual({ sessionId: "session-tdp01", taskId: "session-tdp01" })
		expect(first.origin).toBe("live")
		expect(first.capturedAt).toBe("2026-12-19T00:00:00.000Z")
		expect(first.coverage).toMatchObject({ graph: "complete", complete: true })
	})

	it("emits nodes, edges and unresolved references in deterministic order", () => {
		const graph = projectCommittedDecomposition(phaseOrientedSnapshot(), options())
		const p1 = presentedId("phase-1")
		const p2 = presentedId("phase-2")
		const p3 = presentedId("phase-3")
		expect(graph.nodes.map((node) => node.itemId)).toEqual([p1, p2, p3, "root"].sort())
		expect(graph.edges.map((edge) => `${edge.kind}:${edge.from}>${edge.to}`)).toEqual(
			[`parent_child:${p1}>${p2}`, `parent_child:${p2}>${p3}`, `parent_child:root>${p1}`].sort(),
		)
	})
})

describe("ACT-CLINEMM-TDP-01 — authority, progress and allocation provenance", () => {
	it("carries per-node authority/progress fields and keeps pending and zero-round nodes visible", () => {
		const graph = projectCommittedDecomposition(
			snapshot({
				items: [
					item("root", {
						state: "decomposed",
						childItemIds: ["pending-node", "active-node"],
						createdRevision: 1,
						updatedRevision: 7,
					}),
					item("pending-node", {
						state: "pending",
						parentItemId: "root",
						assuranceRequirement: "semantic_attestation",
						verificationCondition: "structure:/tmp/x.md:marker",
						pendingRequestRevision: 5,
						receipts: [
							{
								receiptId: "rc1",
								itemId: "pending-node",
								source: "host",
								verdict: "verified",
								revision: 4,
								conditionId: "c1",
								requestRevision: 4,
							},
							{
								receiptId: "rc2",
								itemId: "pending-node",
								source: "host",
								verdict: "unverified",
								revision: 4,
								conditionId: "c1",
								requestRevision: 4,
							},
							{
								receiptId: "rc3",
								itemId: "pending-node",
								source: "host",
								verdict: "weird",
								revision: 4,
								conditionId: "c1",
								requestRevision: 4,
							},
						],
						createdRevision: 2,
						updatedRevision: 6,
					}),
					item("active-node", {
						state: "in_progress",
						parentItemId: "root",
						chargedRoundIds: ["r1", "r2", "r3"],
						checkpoint: {
							checkpointId: "cp1",
							summary: "SECRET checkpoint summary",
							evidenceRefs: [],
							nextAction: "SECRET next action",
							revision: 9,
						},
						nextAction: "SECRET next action",
						expiryCount: 1,
						renewalCount: 2,
						yieldCount: 1,
						renewalPending: true,
						attestations: [
							{
								attestationId: "a1",
								itemId: "active-node",
								conditionId: "c1",
								evidenceRefs: [],
								account: "SECRET attestation account",
								limitations: ["SECRET limitation"],
								requestRevision: 3,
								revision: 8,
							},
						],
						createdRevision: 3,
						updatedRevision: 9,
					}),
				],
				activeItemId: "active-node",
			}),
			options(),
		)
		const pending = graph.nodes.find((node) => node.itemId === presentedId("pending-node"))
		const active = graph.nodes.find((node) => node.itemId === presentedId("active-node"))
		const root = graph.nodes.find((node) => node.itemId === "root")
		expect(root).toBeDefined()
		expect(pending).toMatchObject({
			parentItemId: "root",
			state: "pending",
			assuranceRequirement: "semantic_attestation",
			hasVerificationCondition: true,
			hasConditionIdentity: true,
			pendingRequestRevision: 5,
			receiptCount: 3,
			receiptVerdicts: { verified: 1, unverified: 1, unavailable: 0, unknown: 1 },
			chargedRoundCount: 0,
			createdRevision: 2,
			updatedRevision: 6,
		})
		expect(active).toMatchObject({
			chargedRoundCount: 3,
			hasCheckpoint: true,
			checkpointRevision: 9,
			attestationCount: 1,
			expiryCount: 1,
			renewalCount: 2,
			yieldCount: 1,
			renewalPending: true,
		})
		expect(graph.rootItemId).toBe("root")
		expect(graph.activeItemId).toBe(presentedId("active-node"))
		expect(graph.quantum).toEqual({ roundsUsed: 3, roundLimit: 8, ownerItemId: presentedId("active-node") })
	})

	it("reports an unknown allocation counter as null, never as zero", () => {
		const legacy = snapshot({
			allocationTracking: undefined,
			allocationHistoryComplete: undefined,
			items: [item("root", { state: "in_progress" })],
		})
		const graph = projectCommittedDecomposition(legacy, options())
		expect(graph.allocationCoverage).toBe("unavailable")
		expect(graph.nodes[0]?.expiryCount).toBeNull()
		expect(graph.nodes[0]?.renewalCount).toBeNull()
		expect(graph.nodes[0]?.yieldCount).toBe(0)
	})

	it("reports partial allocation coverage when the history is incomplete", () => {
		const partial = snapshot({ allocationHistoryComplete: false })
		expect(projectCommittedDecomposition(partial, options()).allocationCoverage).toBe("partial")
	})
})

describe("ACT-CLINEMM-TDP-01 — truncation is deterministic, bounded and explicit", () => {
	function manyNodes(count: number): TWLSnapshotJson {
		const items = [item("root", { state: "decomposed", childItemIds: [] as string[] })]
		const children: string[] = []
		for (let index = 0; index < count; index += 1) {
			const id = `n${String(index).padStart(2, "0")}`
			children.push(id)
			items.push(
				item(id, {
					parentItemId: "root",
					state: "pending",
					dependencies: index > 0 ? [`n${String(index - 1).padStart(2, "0")}`] : [],
				}),
			)
		}
		items[0] = item("root", { state: "decomposed", childItemIds: children })
		return snapshot({ items })
	}

	it("bounds nodes deterministically and reports omitted nodes and cross-limit links", () => {
		const input = manyNodes(6)
		const graph = projectCommittedDecomposition(input, options({ maxNodes: 3 }))
		expect(graph.nodesEmitted).toBe(3)
		expect(graph.nodesObserved).toBe(7)
		const ordered = ["n00", "n01", "n02", "n03", "n04", "n05", "root"]
			.map((raw) => (raw === "root" ? "root" : presentedId(raw)))
			.sort()
		expect(graph.nodes.map((node) => node.itemId)).toEqual(ordered.slice(0, 3))
		// The omitted nodes are listed (bounded) and the graph is explicitly
		// truncated, never a smaller-looking complete graph.
		expect(graph.coverage.graph).toBe("truncated")
		expect(graph.coverage.complete).toBe(false)
		expect(graph.omitted.nodeCount).toBe(4)
		expect(graph.omitted.nodeIds).toEqual(ordered.slice(3))
		expect(graph.reasonCodes).toContain("node_limit_reached")
		// The total observed edge count is conserved; the links touching omitted
		// nodes are reported as omitted, not silently dropped.
		expect(graph.omitted.edgeCountWithOmittedEndpoint).toBeGreaterThan(0)
		expect(graph.edgesObserved).toBe(graph.edgesEmitted + graph.omitted.edgeCount)
		// Determinism of the truncation itself.
		const again = projectCommittedDecomposition(input, options({ maxNodes: 3 }))
		expect(JSON.stringify(again)).toBe(JSON.stringify(graph))
	})

	it("bounds edges deterministically and reports the edge limit", () => {
		const graph = projectCommittedDecomposition(manyNodes(6), options({ maxEdges: 2 }))
		expect(graph.edgesEmitted).toBe(2)
		expect(graph.omitted.edgeCountDueToEdgeLimit).toBe(graph.edgesObserved - 2)
		expect(graph.reasonCodes).toContain("edge_limit_reached")
		expect(graph.coverage.graph).toBe("truncated")
	})

	it("fails closed below the mandatory envelope and bounds a larger record by exact UTF-8 bytes", () => {
		const input = manyNodes(30)
		expect(projectCommittedDecompositionNullable(input, options({ maxBytes: 1024 }))).toBeNull()
		const graph = mustProject(input, options({ maxBytes: 4096 }))
		expect(Buffer.byteLength(JSON.stringify(graph), "utf8")).toBeLessThanOrEqual(4096)
		expect(graph.limits.maxBytes).toBe(4096)
		expect(graph.coverage.graph).not.toBe("complete")
		expect(graph.reasonCodes).toContain("byte_limit_reached")
		expect(graph.omitted.nodeCount).toBeGreaterThan(0)
	})

	it("bounds unresolved references and reports the truncation", () => {
		const items = [item("root", { state: "decomposed", childItemIds: ["missing-a", "missing-b", "missing-c"] })]
		const graph = projectCommittedDecomposition(snapshot({ items }), options({ maxUnresolvedReferences: 1 }))
		expect(graph.unresolvedReferences).toHaveLength(1)
		expect(graph.omitted.unresolvedReferenceCount).toBe(3)
		expect(graph.omitted.unresolvedReferencesTruncated).toBe(true)
		expect(graph.reasonCodes).toContain("unresolved_reference_limit_reached")
	})
})

describe("ACT-CLINEMM-TDP-01 — privacy: structural default, bounded opt-in, safe identifiers", () => {
	it("excludes arbitrary model text by default and marks text capture disabled", () => {
		const input = snapshot({
			items: [
				item("root", {
					state: "decomposed",
					childItemIds: ["node-a"],
					blockers: ["SECRET blocker detail"],
				}),
				item("node-a", {
					parentItemId: "root",
					title: "SECRET node title",
					verificationCondition: "SECRET verification condition",
					nextAction: "SECRET next action",
					checkpoint: {
						checkpointId: "cp",
						summary: "SECRET checkpoint summary",
						evidenceRefs: [],
						nextAction: "SECRET next action",
						revision: 3,
					},
				}),
			],
		})
		const graph = projectCommittedDecomposition(input, options())
		const serialized = JSON.stringify(graph)
		for (const secret of [
			"SECRET objective text",
			"SECRET node title",
			"SECRET verification condition",
			"SECRET next action",
			"SECRET checkpoint summary",
			"SECRET blocker detail",
		]) {
			expect(serialized).not.toContain(secret)
		}
		expect(graph.textCapture).toEqual({
			enabled: false,
			bounded: true,
			maxTextChars: 240,
			includedFields: [],
		})
		expect(graph.objective).toBeUndefined()
		const nodeA = graph.nodes.find((node) => node.itemId === presentedId("node-a"))
		expect(nodeA?.title).toBeUndefined()
		expect(nodeA?.checkpointSummary).toBeUndefined()
		expect(nodeA?.nextAction).toBeUndefined()
		expect(nodeA?.blockerDetails).toBeUndefined()
		// Structural facts are still present.
		expect(nodeA?.hasCheckpoint).toBe(true)
		expect(nodeA?.checkpointRevision).toBe(3)
		expect(nodeA?.blockerCount).toBe(0)
		expect(graph.nodes.find((node) => node.itemId === "root")?.blockerCount).toBe(1)
	})

	it("includes bounded, marked text only under explicit opt-in", () => {
		const longTitle = `T${"x".repeat(600)}`
		const graph = projectCommittedDecomposition(
			snapshot({
				items: [item("root", { state: "in_progress", title: longTitle, blockers: ["blocker one"] })],
			}),
			options({ textCapture: true }),
		)
		expect(graph.textCapture.enabled).toBe(true)
		expect(graph.textCapture.includedFields).toContain("title")
		expect(graph.textCapture.includedFields).toContain("checkpointSummary")
		expect(graph.textCapture.includedFields).toContain("blockerDetails")
		expect(graph.objective?.objective).toBe("SECRET objective text")
		const title = graph.nodes[0]?.title ?? ""
		expect(title.length).toBeLessThanOrEqual(240)
		expect(title.endsWith("...")).toBe(true)
		expect(graph.nodes[0]?.blockerDetails).toEqual(["blocker one"])
	})

	it("aliases unsafe identifiers deterministically without leaking raw text and preserves joins", () => {
		const longId = `id-${"y".repeat(300)}__CANARY__`
		const siblingId = `id-${"y".repeat(300)}__OTHER__`
		const input = snapshot({
			items: [
				item("root", { state: "decomposed", childItemIds: [longId, siblingId] }),
				item(longId, { parentItemId: "root", state: "pending" }),
				item(siblingId, { parentItemId: "root", state: "pending" }),
			],
		})
		const graph = projectCommittedDecomposition(input, options())
		const serialized = JSON.stringify(graph)
		expect(serialized).not.toContain("CANARY")
		expect(serialized).not.toContain(longId)
		expect(graph.reasonCodes).toContain("identifier_aliased")
		const aliases = graph.nodes.map((node) => node.itemId).filter((id) => id.startsWith("alias#"))
		expect(aliases).toHaveLength(2)
		expect(new Set(aliases).size).toBe(2)
		// Topology/joins are preserved through the alias: both aliased nodes are
		// still root's children with a resolvable edge.
		expect(graph.unresolvedReferences).toHaveLength(0)
		expect(graph.edges.every((edge) => edge.from === "root" || edge.to === "root")).toBe(true)
		expect(graph.edges).toHaveLength(2)
		// Deterministic per snapshot scope.
		const again = projectCommittedDecomposition(input, options())
		expect(JSON.stringify(again)).toBe(serialized)
		// The alias is SCOPED: a different session/task gets a different alias for
		// the same raw identifier, so cross-subject joins cannot occur silently.
		const otherScope = projectCommittedDecomposition(
			snapshot({
				sessionId: "session-other",
				taskId: "session-other",
				items: [
					item("root", { state: "decomposed", childItemIds: [longId] }),
					item(longId, { parentItemId: "root", state: "pending" }),
				],
			}),
			options(),
		)
		const otherAlias = otherScope.nodes.find((node) => node.itemId.startsWith("alias#"))?.itemId
		expect(otherAlias).toBeDefined()
		expect(aliases).not.toContain(otherAlias)
	})

	it("aliases an unsafe reference instead of leaking it in unresolved references", () => {
		const unsafeTarget = `dep-${"z".repeat(300)}__CANARY__`
		const graph = projectCommittedDecomposition(
			snapshot({
				items: [item("root", { state: "in_progress", dependencies: [unsafeTarget] })],
			}),
			options(),
		)
		const serialized = JSON.stringify(graph)
		expect(serialized).not.toContain("CANARY")
		expect(graph.unresolvedReferences).toHaveLength(1)
		expect(graph.unresolvedReferences[0]?.target.startsWith("alias#")).toBe(true)
		expect(graph.reasonCodes).toContain("unresolved_dependency_reference")
	})
})

describe("ACT-CLINEMM-TDP-01 — unresolved references and explicit unavailability", () => {
	it("reports unresolved, malformed and mismatched references without inventing edges", () => {
		const graph = projectCommittedDecomposition(
			snapshot({
				items: [
					item("root", {
						state: "decomposed",
						childItemIds: ["missing-child"],
						dependencies: ["missing-dep"],
					}),
					item("orphan", { parentItemId: "missing-parent", state: "pending" }),
				],
				activeItemId: "missing-active",
			}),
			options(),
		)
		expect(graph.reasonCodes).toEqual(
			expect.arrayContaining([
				"unresolved_parent_reference",
				"unresolved_child_reference",
				"unresolved_dependency_reference",
				"active_item_absent",
			]),
		)
		// Only the references that resolve to a node become edges — never an
		// invented edge for a missing target.
		for (const edge of graph.edges) {
			expect(graph.nodes.map((node) => node.itemId)).toContain(edge.from)
			expect(graph.nodes.map((node) => node.itemId)).toContain(edge.to)
		}
		expect(graph.edges).toHaveLength(0)
		expect(graph.unresolvedReferences.map((ref) => `${ref.kind}:${ref.target}`)).toEqual([
			`active:${presentedId("missing-active")}`,
			`child:${presentedId("missing-child")}`,
			`dependency:${presentedId("missing-dep")}`,
			`parent:${presentedId("missing-parent")}`,
		])
		expect(graph.coverage.complete).toBe(false)
		expect(graph.coverage.graph).toBe("invalid")
	})

	it("reports the absence of a root obligation explicitly", () => {
		const graph = projectCommittedDecomposition(snapshot({ items: [item("some-item", { state: "in_progress" })] }), options())
		expect(graph.rootItemId).toBeNull()
		expect(graph.reasonCodes).toContain("root_obligation_missing")
	})

	it("projects an unavailable graph instead of an empty one when items are unreadable", () => {
		const broken = snapshot() as unknown as Record<string, unknown>
		broken.items = "not-an-array"
		const graph = projectCommittedDecomposition(broken as unknown as TWLSnapshotJson, options())
		expect(graph.coverage.graph).toBe("unavailable")
		expect(graph.coverage.complete).toBe(false)
		expect(graph.reasonCodes).toContain("snapshot_items_unreadable")
		expect(graph.nodes).toEqual([])
	})

	it("reports duplicate item identities instead of silently merging them", () => {
		const graph = projectCommittedDecomposition(
			snapshot({ items: [item("root", { state: "in_progress" }), item("root", { state: "verified" })] }),
			options(),
		)
		expect(graph.reasonCodes).toContain("duplicate_item_identity")
		expect(graph.nodesObserved).toBe(2)
		expect(graph.nodes).toHaveLength(1)
		expect(graph.nodes[0]?.state).toBe("in_progress")
		expect(graph.nodesUniqueObserved).toBe(1)
		expect(graph.duplicateNodeRecords).toBe(1)
		expect(graph.coverage.complete).toBe(false)
		expect(graph.coverage.graph).toBe("invalid")
	})
})
