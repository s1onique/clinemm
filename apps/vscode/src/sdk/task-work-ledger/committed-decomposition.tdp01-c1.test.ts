/**
 * ACT-CLINEMM-TDP-01-C1 — RED/GREEN contract qualification of the v2 committed
 * decomposition projection.
 *
 * The first three cases are the frozen R01/R02/R03 counterexamples from the
 * independent review. They are deliberately written against the PUBLIC
 * projection output, never a selected substring or an array-length sum:
 *
 *   R01  a model-authored identifier that merely LOOKS like a safe token must
 *        not survive default structural serialization;
 *   R02  the COMPLETE serialized UTF-8 record must respect the effective byte
 *        budget, including metadata, aliases and omitted diagnostics;
 *   R03  a duplicated node identity cannot yield qualified completeness and
 *        the observed/unique/duplicate/emitted/omitted counts must conserve.
 */

import { describe, expect, it } from "vitest"
import {
	classifyCommittedDecompositionSchema,
	presentScopedIdentities,
	projectCommittedDecomposition,
	TWL_COMMITTED_DECOMPOSITION_LEGACY_SCHEMA_VERSION,
	TWL_COMMITTED_DECOMPOSITION_LEGACY_V1_LIMITATION,
	TWL_COMMITTED_DECOMPOSITION_SCHEMA_VERSION,
	type TWLCommittedDecomposition,
	type TWLCommittedDecompositionOptions,
} from "./committed-decomposition"
import type { TWLSnapshotJson, TWLWorkItemJson } from "./elm-bridge"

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
		sessionId: "session-tdp01-c1",
		taskId: "session-tdp01-c1",
		revision: 7,
		status: { kind: "active" },
		parent: { objective: "SECRET objective text", completionCondition: null },
		items: [item("root", { state: "active", updatedRevision: 7 })],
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

/** The projection may fail closed (null) when the minimum envelope cannot fit. */
function mustProject(input: TWLSnapshotJson, opts: TWLCommittedDecompositionOptions = options()): TWLCommittedDecomposition {
	const record = projectCommittedDecomposition(input, opts)
	if (record === null) throw new Error("expected a bounded decomposition record, got fail-closed null")
	return record
}

function utf8Bytes(value: unknown): number {
	return Buffer.byteLength(JSON.stringify(value), "utf8")
}

describe("ACT-CLINEMM-TDP-01-C1 — R01 structural privacy (RED before repair)", () => {
	it("does not emit a model-authored token-like item identifier verbatim in default structural mode", () => {
		const canaryId = "private-canary-token-12345"
		const graph = mustProject(
			snapshot({
				items: [
					item("root", { state: "decomposed", childItemIds: [canaryId] }),
					item(canaryId, { parentItemId: "root", title: "SECRET model-authored title" }),
				],
				activeItemId: canaryId,
			}),
		)
		const serialized = JSON.stringify(graph)
		expect(serialized).not.toContain(canaryId)
		expect(serialized).not.toContain("SECRET model-authored title")
		expect(graph.nodes.map((node) => node.itemId)).toContain("root")
		expect(graph.rootItemId).toBe("root")
	})

	it("bumps the decomposition subrecord schema because identifier and completeness semantics changed", () => {
		expect(TWL_COMMITTED_DECOMPOSITION_SCHEMA_VERSION).toBe(2)
	})
})

describe("ACT-CLINEMM-TDP-01-C1 — R02 whole-record UTF-8 byte budget (RED before repair)", () => {
	it("keeps the COMPLETE serialized record within the effective byte budget", () => {
		const items = [item("root", { state: "decomposed" })]
		const children: string[] = []
		for (let index = 0; index < 60; index += 1) {
			const id = `node-${String(index).padStart(3, "0")}`
			children.push(id)
			items.push(item(id, { parentItemId: "root" }))
		}
		items[0] = item("root", { state: "decomposed", childItemIds: children })
		const input = snapshot({ items })

		const graph = projectCommittedDecomposition(input, options({ maxBytes: 1024, maxNodes: 2 }))
		if (graph !== null) {
			expect(utf8Bytes(graph)).toBeLessThanOrEqual(graph.limits.maxBytes)
			expect(graph.limits.maxBytes).toBe(1024)
		}
	})
})

describe("ACT-CLINEMM-TDP-01-C1 — R03 truthful completeness and count conservation (RED before repair)", () => {
	it("does not report a duplicate-identity snapshot as complete and conserves node counts", () => {
		const graph = mustProject(
			snapshot({
				items: [item("root", { state: "active" }), item("root", { state: "verified" })],
			}),
		)
		expect(graph.coverage.complete).toBe(false)
		expect(graph.coverage.graph).not.toBe("complete")
		expect(graph.reasonCodes).toContain("duplicate_item_identity")
		expect(graph.nodesObserved).toBe(2)
		expect(graph.nodesUniqueObserved).toBe(1)
		expect(graph.duplicateNodeRecords).toBe(1)
		expect(graph.malformedNodeRecords).toBe(0)
		expect(graph.nodesObserved).toBe(graph.nodesUniqueObserved + graph.duplicateNodeRecords + graph.malformedNodeRecords)
		expect(graph.nodesUniqueObserved).toBe(graph.nodesEmitted + graph.omitted.nodeCount)
		expect(graph.nodesEmitted).toBe(1)
		expect(graph.omitted.nodeCount).toBe(0)
	})
})

describe("ACT-CLINEMM-TDP-01-C1 — Q01 structural privacy boundary", () => {
	it("excludes raw identifiers from nodes, omitted ids, unresolved targets and alias diagnostics", () => {
		const rawA = "token-like-private-id-001"
		const rawMissing = "unresolved-private-ref-002"
		const input = snapshot({
			items: [
				item("root", { state: "decomposed", childItemIds: [rawA, rawMissing] }),
				item(rawA, { parentItemId: "root", title: "SECRET model title" }),
			],
		})
		const graph = mustProject(input, options({ maxNodes: 1 }))
		const serialized = JSON.stringify(graph)
		for (const raw of [rawA, rawMissing, "SECRET model title"]) expect(serialized).not.toContain(raw)
		expect(graph.nodes.every((node) => node.itemId === "root" || node.itemId.startsWith("alias#"))).toBe(true)
		expect(graph.reasonCodes).toContain("identifier_aliased")
	})

	it("includes bounded, marked text only under explicit opt-in", () => {
		const graph = mustProject(
			snapshot({ items: [item("root", { state: "in_progress", title: `TITLE ${"é".repeat(600)}` })] }),
			options({ textCapture: true }),
		)
		expect(graph.textCapture.enabled).toBe(true)
		expect(Buffer.byteLength(JSON.stringify(graph), "utf8")).toBeLessThanOrEqual(graph.limits.maxBytes)
		expect(graph.nodes[0]?.title?.length ?? 0).toBeLessThanOrEqual(graph.limits.maxTextChars)
	})
})

describe("ACT-CLINEMM-TDP-01-C1 — Q02 scoped identity presentation", () => {
	it("is injective, scope-isolated, deterministic and collision-safe without raw leakage", () => {
		const rawIds = ["root", "private-canary-alpha", "model free text β", "x"]
		const first = presentScopedIdentities(rawIds, "scope-A\u0000task")
		const second = presentScopedIdentities(rawIds, "scope-A\u0000task")
		expect([...first.presented.entries()]).toEqual([...second.presented.entries()])
		expect(first.presented.get("root")).toBe("root")
		for (const raw of rawIds.filter((id) => id !== "root")) {
			expect(first.presented.get(raw)).toMatch(/^alias#/)
			expect(JSON.stringify(first.aliases)).not.toContain(raw)
		}
		const values = [...first.presented.values()]
		expect(new Set(values).size).toBe(values.length)
		expect(presentScopedIdentities(rawIds, "scope-B\u0000task").presented.get("x")).not.toBe(first.presented.get("x"))
		for (const entry of first.aliases) expect(Object.keys(entry).sort()).toEqual(["alias", "reason"])
		const colliding = presentScopedIdentities(rawIds, "scope-A\u0000task", () => "constant")
		const collidingValues = [...colliding.presented.values()]
		expect(new Set(collidingValues).size).toBe(collidingValues.length)
		expect(colliding.reasonCodes).toContain("identifier_collision_aliased")
		for (const raw of rawIds.filter((id) => id !== "root")) {
			expect(colliding.presented.get(raw)).not.toBe(raw)
			expect(JSON.stringify(colliding.aliases)).not.toContain(raw)
		}
	})

	it("maps an aliased edge graph through a colliding digest without inventing a join", () => {
		const input = snapshot({
			items: [
				item("root", { state: "decomposed", childItemIds: ["child-one"] }),
				item("child-one", { parentItemId: "root" }),
			],
		})
		const graph = mustProject(input, options({ qualificationIdentityDigest: () => "constant" }))
		expect(graph.nodes).toHaveLength(2)
		const ids = graph.nodes.map((node) => node.itemId)
		expect(new Set(ids).size).toBe(2)
		expect(ids).toContain("root")
		expect(graph.edges).toHaveLength(1)
		expect(ids).toContain(graph.edges[0]?.from)
		expect(ids).toContain(graph.edges[0]?.to)
		expect(JSON.stringify(graph)).not.toContain("child-one")
	})
})

describe("ACT-CLINEMM-TDP-01-C1 — Q03 whole-record UTF-8 budget boundaries", () => {
	it("bounds metadata-heavy non-ASCII records within the effective budget", () => {
		const items = [item("root", { state: "decomposed" })]
		const children: string[] = []
		for (let index = 0; index < 40; index += 1) {
			const id = `meta-node-${index}`
			children.push(id)
			items.push(item(id, { parentItemId: "root", title: `TITLE é-${index}-🚀` }))
		}
		items[0] = item("root", { state: "decomposed", childItemIds: children })
		const input = snapshot({ items })
		for (const cap of [1500, 2048, 4096]) {
			const graph = projectCommittedDecomposition(input, options({ maxBytes: cap, textCapture: true }))
			if (graph !== null) {
				expect(Buffer.byteLength(JSON.stringify(graph), "utf8")).toBeLessThanOrEqual(graph.limits.maxBytes)
				expect(graph.limits.maxBytes).toBe(cap)
			}
		}
	})

	it("accepts an exact fit and does not claim completeness one byte below", () => {
		const input = snapshot({
			items: [item("root", { state: "in_progress", childItemIds: ["child-a"] }), item("child-a", { parentItemId: "root" })],
		})
		const probe = mustProject(input, options({ maxBytes: 8192 }))
		const exact = Buffer.byteLength(JSON.stringify(probe), "utf8")
		const at = projectCommittedDecomposition(input, options({ maxBytes: exact }))
		expect(at).not.toBeNull()
		expect(Buffer.byteLength(JSON.stringify(at), "utf8")).toBeLessThanOrEqual(exact)
		const below = projectCommittedDecomposition(input, options({ maxBytes: exact - 1 }))
		if (below !== null) {
			expect(Buffer.byteLength(JSON.stringify(below), "utf8")).toBeLessThanOrEqual(exact - 1)
			expect(below.coverage.graph).not.toBe("complete")
		}
	})
})

describe("ACT-CLINEMM-TDP-01-C1 — Q04/Q05 completeness, partitions and topology", () => {
	it("conserves node and edge partitions across malformed, duplicate and unresolved records", () => {
		const input = snapshot({
			items: [
				item("root", { state: "in_progress" }),
				{ itemId: "" } as unknown as TWLWorkItemJson,
				{ itemId: 5 } as unknown as TWLWorkItemJson,
			],
		})
		const graph = mustProject(input)
		expect(graph.coverage.graph).toBe("invalid")
		expect(graph.coverage.complete).toBe(false)
		expect(graph.nodesObserved).toBe(3)
		expect(graph.nodesObserved).toBe(graph.nodesUniqueObserved + graph.duplicateNodeRecords + graph.malformedNodeRecords)
		expect(graph.nodesUniqueObserved).toBe(graph.nodesEmitted + graph.omitted.nodeCount)
		expect(graph.omitted.nodeCount).toBe(graph.omitted.nodeCountDueToNodeLimit + graph.omitted.nodeCountDueToByteLimit)
	})

	it("keeps missing root, unresolved references and mismatch invalid rather than smaller complete", () => {
		const inputs = [
			snapshot({ items: [item("some-rootless", { state: "in_progress" })] }),
			snapshot({ items: [item("root", { state: "decomposed", childItemIds: ["missing"] })] }),
			snapshot({
				items: [item("root", { state: "decomposed" }), item("child", { parentItemId: "root" })],
			}),
		]
		for (const input of inputs) {
			const graph = mustProject(input)
			expect(graph.coverage.complete).toBe(false)
			expect(graph.coverage.graph).toBe("invalid")
		}
	})

	it("distinguishes valid complete from valid truncated with exact partitions and valid edge joins", () => {
		const input = snapshot({
			items: [
				item("root", { state: "decomposed", childItemIds: ["a", "b"] }),
				item("a", { parentItemId: "root" }),
				item("b", { parentItemId: "root" }),
			],
		})
		const complete = mustProject(input)
		expect(complete.coverage).toMatchObject({ graph: "complete", complete: true })
		expect(complete.edgesObserved).toBe(2)
		expect(complete.edgesEmitted).toBe(2)
		expect(complete.omitted.edgeCount).toBe(0)
		const truncated = mustProject(input, options({ maxNodes: 2 }))
		expect(truncated.coverage.graph).toBe("truncated")
		expect(truncated.coverage.complete).toBe(false)
		expect(truncated.nodesObserved).toBe(truncated.nodesUniqueObserved)
		expect(truncated.nodesUniqueObserved).toBe(truncated.nodesEmitted + truncated.omitted.nodeCount)
		expect(truncated.omitted.nodeCount).toBe(
			truncated.omitted.nodeCountDueToNodeLimit + truncated.omitted.nodeCountDueToByteLimit,
		)
		expect(truncated.edgesObserved).toBe(truncated.edgesEmitted + truncated.omitted.edgeCount)
		expect(truncated.omitted.edgeCount).toBe(
			truncated.omitted.edgeCountWithOmittedEndpoint +
				truncated.omitted.edgeCountDueToEdgeLimit +
				truncated.omitted.edgeCountDueToByteLimit,
		)
		for (const edge of complete.edges) {
			expect(complete.nodes.map((node) => node.itemId)).toContain(edge.from)
			expect(complete.nodes.map((node) => node.itemId)).toContain(edge.to)
		}
		const ids = complete.nodes.map((node) => node.itemId)
		expect(new Set(ids).size).toBe(ids.length)
	})
})

describe("ACT-CLINEMM-TDP-01-C1 — Q06/Q07/Q08 conservation, legacy and safe malformed handling", () => {
	it("keeps unknown allocation counters null independently of truncation", () => {
		const legacy = snapshot({
			allocationTracking: undefined,
			allocationHistoryComplete: undefined,
			items: [item("root", { state: "decomposed", childItemIds: ["c"] }), item("c", { parentItemId: "root" })],
		})
		const graph = mustProject(legacy, options({ maxNodes: 1 }))
		expect(graph.allocationCoverage).toBe("unavailable")
		expect(graph.coverage.graph).toBe("truncated")
		for (const node of graph.nodes) {
			expect(node.expiryCount).toBeNull()
			expect(node.renewalCount).toBeNull()
		}
	})

	it("classifies v2, legacy v1 and unreadable separately", () => {
		expect(classifyCommittedDecompositionSchema({ schemaVersion: 2 })).toBe("v2")
		expect(classifyCommittedDecompositionSchema({ schemaVersion: 1 })).toBe("legacy_v1")
		expect(classifyCommittedDecompositionSchema({ schemaVersion: 99 })).toBe("unreadable")
		expect(classifyCommittedDecompositionSchema(null)).toBe("unreadable")
		expect(TWL_COMMITTED_DECOMPOSITION_LEGACY_SCHEMA_VERSION).toBe(1)
		expect(TWL_COMMITTED_DECOMPOSITION_LEGACY_V1_LIMITATION).toContain("predates the C1 contract")
	})

	it("returns bounded explicit invalidity for malformed snapshot fields without throwing", () => {
		const broken = snapshot() as unknown as Record<string, unknown>
		broken.items = "not-an-array"
		const graph = mustProject(broken as unknown as TWLSnapshotJson)
		expect(graph.coverage.graph).toBe("unavailable")
		expect(Buffer.byteLength(JSON.stringify(graph), "utf8")).toBeLessThanOrEqual(graph.limits.maxBytes)
		const defaced = snapshot({
			items: [null as unknown as TWLWorkItemJson, { itemId: "root", state: 42 } as unknown as TWLWorkItemJson],
		})
		const second = mustProject(defaced)
		expect(second.coverage.complete).toBe(false)
		expect(second.nodes[0]?.state).toBe("unknown")
	})
})
