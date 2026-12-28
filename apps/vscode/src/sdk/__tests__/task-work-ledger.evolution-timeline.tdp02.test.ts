/**
 * ACT-CLINEMM-TDP-02-C1 — production-seam witnesses for the corrected bounded
 * committed-decomposition evolution timeline.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real production path — real coordinator +
 * real compiled Elm kernel + real durable sidecar — synthetic stimulus) and
 * REAL_PRODUCTION_SEAM for the normal acknowledged-commit witnesses.
 */
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { projectCommittedDecomposition, type TWLCommittedDecomposition } from "../task-work-ledger/committed-decomposition"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type {
	TwlEvolutionTimelineRecorder,
	TwlEvolutionTimelineResult,
	TwlEvolutionTimelineWindow,
} from "../task-work-ledger/evolution-timeline"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import { SidecarTWLSnapshotStore, TWLSnapshotError } from "../task-work-ledger/snapshot-store"

let sessionsDir: string
let workspace: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-tdp02c1-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-tdp02c1-ws-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspace, { recursive: true, force: true })
})

type FaultMode = "persist" | "fail_before" | "lose_ack"

class FaultStore extends SidecarTWLSnapshotStore {
	private mode: FaultMode = "persist"
	private armedWrites = 0

	arm(mode: FaultMode, times = 1): void {
		this.mode = mode
		this.armedWrites = times
	}

	clear(): void {
		this.mode = "persist"
		this.armedWrites = 0
	}

	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		if (this.mode === "persist" || this.armedWrites <= 0) return super.write(snapshot)
		this.armedWrites -= 1
		if (this.mode === "lose_ack") {
			// The candidate DID land; only the acknowledgement was lost.
			super.write(snapshot)
			return {
				sessionId: "mismatched-session",
				taskId: snapshot.taskId,
				revision: snapshot.revision,
				transitionId: snapshot.lastTransitionId,
			}
		}
		throw new TWLSnapshotError("ENOSPC: no space left on device, write", "write_failed")
	}
}

async function openLedger(store: FaultStore, sessionId = "tdp02c1-session"): Promise<TaskWorkLedgerCoordinator> {
	return TaskWorkLedgerCoordinator.open({
		sessionId,
		taskId: sessionId,
		objective: "A benign neutral documentation consistency fixture",
		completionCondition: null,
		store,
		verificationDeps: defaultVerificationDeps(),
		kernelPath: resolveTaskWorkLedgerKernelPath(),
	})
}

function asWindow(r: TwlEvolutionTimelineResult): TwlEvolutionTimelineWindow {
	if (r.available !== true) throw new Error(`expected available window, got unavailable: ${r.reason}`)
	return r
}

/**
 * Normalize a committed decomposition to its STRUCTURAL terminal graph,
 * canonically relabeling scoped aliases so two independent histories (which
 * carry different scope-derived alias digests) compare on TOPOLOGY: nodes,
 * states, edges and emitted counts. The kernel-owned `root` identity is
 * preserved verbatim.
 */
function normalizeGraph(g: TWLCommittedDecomposition) {
	const aliasIds = g.nodes
		.map((n) => n.itemId)
		.filter((id) => id !== "root")
		.sort()
	const relabel = new Map<string, string>()
	aliasIds.forEach((id, index) => relabel.set(id, `node-${index}`))
	const map = (id: string | null): string | null => (id === null ? null : (relabel.get(id) ?? id))
	const nodes = g.nodes
		.map((n) => ({
			itemId: map(n.itemId),
			parentItemId: map(n.parentItemId),
			state: n.state,
			childCount: n.childCount,
		}))
		.sort((a, b) => String(a.itemId).localeCompare(String(b.itemId)))
	const edges = g.edges
		.map((e) => ({ kind: e.kind, from: map(e.from), to: map(e.to) }))
		.sort((a, b) => `${a.kind}|${a.from}|${a.to}`.localeCompare(`${b.kind}|${b.from}|${b.to}`))
	return { nodes, edges, nodesEmitted: g.nodesEmitted, edgesEmitted: g.edgesEmitted }
}

const SPEC_A = { itemId: "doc-a", title: "documentation consistency" }
const SPEC_B = { itemId: "doc-b", title: "fixture validation" }
const SPEC_C = { itemId: "doc-c", title: "nested fixture validation" }

type CommittedPayload = Parameters<TwlEvolutionTimelineRecorder["recordCommitted"]>[0]

/**
 * ACT-CLINEMM-RCT-01-C2-C1 — test-only spy on the ACTUAL recorder instance.
 *
 * It observes the exact argument identities handed to `recordCommitted` and
 * DELEGATES to the real implementation (no production debug API, no raw
 * export, no behavioural stand-in). `restore()` puts the instance back.
 */
function spyCommitted(ledger: TaskWorkLedgerCoordinator): {
	readonly payloads: CommittedPayload[]
	readonly clear: () => void
	readonly restore: () => void
} {
	const internal = ledger as unknown as {
		evolutionTimeline: { recordCommitted: TwlEvolutionTimelineRecorder["recordCommitted"] }
	}
	const recorder = internal.evolutionTimeline
	const original = recorder.recordCommitted
	const payloads: CommittedPayload[] = []
	recorder.recordCommitted = (input) => {
		payloads.push(input)
		original(input)
	}
	return {
		payloads,
		clear: () => {
			payloads.length = 0
		},
		restore: () => {
			recorder.recordCommitted = original
		},
	}
}

/** Independently derive the identity set of a committed model (never via the helper). */
function itemIdsOf(ledger: TaskWorkLedgerCoordinator): string[] {
	return ledger.model().items.map((i) => i.itemId)
}

describe("ACT-CLINEMM-TDP-02-C1 — Q01/Q02: committed breakdown observation over distinct histories", () => {
	it("Q01/Q02: a genuine breakdown is recorded as committed events with real operation families and revisions", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "tdp02c1-q01")
		try {
			const decomposed = await ledger.decompose("root", [SPEC_A, SPEC_B])
			expect(decomposed.kind).toBe("committed")

			const w = asWindow(ledger.evolutionTimelineWindow("live"))
			const commits = w.events.filter((e) => e.eventClass === "committed_acknowledged")
			expect(commits.length).toBeGreaterThanOrEqual(1)
			const decomposeEvent = commits.find((e) => e.family === "decompose_item")
			expect(decomposeEvent).toBeDefined()
			expect(decomposeEvent?.afterRevision).toBe(ledger.model().revision)
			expect((decomposeEvent?.afterRevision ?? 0) - (decomposeEvent?.beforeRevision ?? 0)).toBe(1)
			expect(w.counts.uniqueCommits).toBeGreaterThanOrEqual(1)
			expect(w.coverage.graphJoin).toBe("unavailable")
		} finally {
			ledger.dispose()
		}
	})

	it("R09/Q01: two histories reach an equivalent terminal structural graph while the timeline sequence differs", async () => {
		// History A (initial breakdown): decompose(root -> [A,B]) in ONE commit.
		const storeA = new FaultStore(sessionsDir)
		const ledgerA = await openLedger(storeA, "tdp02c1-hist-a")
		let graphA: TWLCommittedDecomposition | null
		let commitsA: number
		let revisionA: number
		let uniqueA: number
		try {
			await ledgerA.decompose("root", [SPEC_A, SPEC_B])
			graphA = projectCommittedDecomposition(ledgerA.model(), { capturedAt: "2026-12-20T00:00:00.000Z", origin: "live" })
			const wA = asWindow(ledgerA.evolutionTimelineWindow("live"))
			commitsA = wA.events.filter((e) => e.eventClass === "committed_acknowledged").length
			uniqueA = wA.counts.uniqueCommits
			revisionA = ledgerA.model().revision
		} finally {
			ledgerA.dispose()
		}
		// History B (additive breakdown): decompose(root -> [A]) then decompose(root -> [B]).
		const storeB = new FaultStore(sessionsDir)
		const ledgerB = await openLedger(storeB, "tdp02c1-hist-b")
		let graphB: TWLCommittedDecomposition | null
		let commitsB: number
		let revisionB: number
		let uniqueB: number
		try {
			await ledgerB.decompose("root", [SPEC_A])
			await ledgerB.decompose("root", [SPEC_B])
			graphB = projectCommittedDecomposition(ledgerB.model(), { capturedAt: "2026-12-20T00:00:00.000Z", origin: "live" })
			const wB = asWindow(ledgerB.evolutionTimelineWindow("live"))
			commitsB = wB.events.filter((e) => e.eventClass === "committed_acknowledged").length
			uniqueB = wB.counts.uniqueCommits
			revisionB = ledgerB.model().revision
		} finally {
			ledgerB.dispose()
		}
		expect(graphA).not.toBeNull()
		expect(graphB).not.toBeNull()
		// Structural terminal graph equality (nodes, states, edges, counts).
		expect(normalizeGraph(graphA!)).toEqual(normalizeGraph(graphB!))
		// The timeline earns its place: the committed SEQUENCE differs.
		expect(commitsA).toBe(2) // initialize + one decompose
		expect(commitsB).toBe(3) // initialize + two decomposes
		expect(commitsA).not.toBe(commitsB)
		expect(uniqueA).not.toBe(uniqueB)
		// Revisions differ — reported honestly, not falsified.
		expect(revisionA).not.toBe(revisionB)
	})
})

describe("ACT-CLINEMM-TDP-02-C1 — Q03: refusal/unresolved never count as committed", () => {
	it("Q03: an acknowledgement mismatch is recorded unresolved (commit_unresolved), NOT a committed transition", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "tdp02c1-q03")
		try {
			const before = asWindow(ledger.evolutionTimelineWindow("live"))
			const commitsBefore = before.events.filter(
				(e) => e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled",
			).length

			store.arm("lose_ack")
			const outcome = await ledger.decompose("root", [SPEC_A])
			expect(outcome.kind).toBe("commit_failed")

			const w = asWindow(ledger.evolutionTimelineWindow("live"))
			const commitsAfter = w.events.filter(
				(e) => e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled",
			).length
			expect(commitsAfter).toBe(commitsBefore)
			const unresolved = w.events.find((e) => e.eventClass === "commit_unresolved")
			expect(unresolved).toBeDefined()
			// R02: the unresolved event carries the published cut, candidate separately typed.
			expect(unresolved?.afterRevision).toBe(before.endRevision)
			expect(unresolved?.candidateRevision).toBe((before.endRevision ?? 0) + 1)
			expect(w.counts.uniqueCommits).toBe(before.counts.uniqueCommits)
		} finally {
			ledger.dispose()
		}
	})
})

describe("ACT-CLINEMM-TDP-02-C1 — Q04: recovery adoption is ONE reconciled commit", () => {
	it("Q04: a lost acknowledgement followed by exact adoption yields exactly one reconciled commit", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "tdp02c1-q04")
		try {
			store.arm("lose_ack")
			const failed = await ledger.decompose("root", [SPEC_A])
			expect(failed.kind).toBe("commit_failed")

			store.clear()
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("committed")

			const w = asWindow(ledger.evolutionTimelineWindow("live"))
			const reconciledEvents = w.events.filter((e) => e.eventClass === "committed_reconciled")
			expect(reconciledEvents.length).toBe(1)
			expect(reconciledEvents[0]?.family).toBe("decompose_item")
			expect((reconciledEvents[0]?.afterRevision ?? 0) - (reconciledEvents[0]?.beforeRevision ?? 0)).toBe(1)
			expect(w.events.some((e) => e.eventClass === "commit_unresolved")).toBe(true)
			expect(w.counts.uniqueCommits).toBe(2)
		} finally {
			ledger.dispose()
		}
	})
})

describe("ACT-CLINEMM-TDP-02-C1 — Q05/Q06: identity uniqueness and cut validation", () => {
	it("Q05: distinct commits get distinct proven identities; uniqueCommits is exact", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "tdp02c1-q05")
		try {
			await ledger.decompose("root", [SPEC_A])
			await ledger.decompose("root", [SPEC_B])
			const w = asWindow(ledger.evolutionTimelineWindow("live"))
			expect(w.coverage.uniqueCommits).toBe("exact")
			expect(w.counts.commitsWithoutIdentity).toBe(0)
			const aliases = w.events.filter((e) => e.identityStatus === "present").map((e) => e.transitionAlias)
			expect(new Set(aliases).size).toBe(aliases.length)
		} finally {
			ledger.dispose()
		}
	})

	it("Q06: a future/mismatched snapshot cut is rejected as typed unavailable (R02)", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "tdp02c1-q06")
		try {
			await ledger.decompose("root", [SPEC_A])
			const future = ledger.evolutionTimelineWindow({ snapshotRevision: 0, snapshotOrigin: "live" })
			expect(future.available).toBe(false)
			if (future.available === false) expect(future.reason).toBe("snapshot_cut_mismatch")
			const exact = asWindow(
				ledger.evolutionTimelineWindow({ snapshotRevision: ledger.model().revision, snapshotOrigin: "live" }),
			)
			expect(exact.snapshotRevision).toBe(ledger.model().revision)
		} finally {
			ledger.dispose()
		}
	})
})

/**
 * ACT-CLINEMM-RCT-01-C2-C1 — X-RED1/X-RED2: the two REAL committed-publication
 * boundaries must carry the AUTHORITY-derived affected-item references.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real coordinator + real Elm kernel + real
 * durable sidecar, synthetic stimulus). The spy delegates to the real recorder.
 */
describe("ACT-CLINEMM-RCT-01-C2-C1 — X-RED1: acknowledged publication carries the exact affected identities", () => {
	it("X-RED1: an acknowledged decomposition records root + both new items, and a nested decomposition excludes the untouched sibling", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "rct01c2c1-red1")
		const spy = spyCommitted(ledger)
		try {
			const decomposed = await ledger.decompose("root", [SPEC_A, SPEC_B])
			expect(decomposed.kind).toBe("committed")

			// INDEPENDENT oracle: the committed endpoint identities themselves.
			const ids = itemIdsOf(ledger)
			expect(ids.length).toBe(3)
			expect(ids).toContain("root")
			const expected = new Set(ids)

			const payload = spy.payloads.find((p) => p.family === "decompose_item")
			expect(payload).toBeDefined()
			// The authority-derived affected set (raw ids, recorder-private scope).
			expect(payload?.affectedRefs).toBeDefined()
			expect(new Set(payload?.affectedRefs ?? [])).toEqual(expected)
			expect((payload?.affectedRefs ?? []).length).toBe(expected.size)

			// The frozen event carries the same set as DISTINCT opaque aliases.
			const w = asWindow(ledger.evolutionTimelineWindow("live"))
			const event = w.events.find((e) => e.family === "decompose_item" && e.eventClass === "committed_acknowledged")
			expect(event).toBeDefined()
			expect((event?.affectedRefs ?? []).length).toBe(3)
			expect(new Set(event?.affectedRefs ?? []).size).toBe(3)
			for (const alias of event?.affectedRefs ?? []) {
				expect(alias.startsWith("rf-")).toBe(true)
				// never the raw identity
				expect(expected.has(alias)).toBe(false)
			}
			expect(w.coverage.graphJoin).toBe("unavailable")

			// A subsequent item-local/decomposition operation on ONE child must
			// include that child and the new grandchild and NEVER the untouched
			// sibling.
			const children = ledger
				.model()
				.items.filter((i) => i.parentItemId === "root")
				.map((i) => i.itemId)
				.sort()
			expect(children.length).toBe(2)
			const target = children[0]!
			const untouchedSibling = children[1]!
			spy.clear()

			const nested = await ledger.decompose(target, [SPEC_C])
			expect(nested.kind).toBe("committed")
			const after = ledger.model().items
			const grandchild = after.find((i) => i.parentItemId === target)
			expect(grandchild).toBeDefined()
			const nestedExpected = new Set([target, grandchild!.itemId])

			const nestedPayload = spy.payloads.find((p) => p.family === "decompose_item")
			expect(nestedPayload).toBeDefined()
			expect(nestedPayload?.affectedRefs).toBeDefined()
			expect(new Set(nestedPayload?.affectedRefs ?? [])).toEqual(nestedExpected)
			expect(nestedPayload?.affectedRefs ?? []).not.toContain(untouchedSibling)
		} finally {
			spy.restore()
			ledger.dispose()
		}
	})
})

describe("ACT-CLINEMM-RCT-01-C2-C1 — X03: only a certified advancing commit carries affected evidence", () => {
	it("X03a: baseline and a kernel refusal certify NO delta; a real acknowledged no-item-change commit is KNOWN-EMPTY", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "rct01c2c1-x03a")
		const spy = spyCommitted(ledger)
		try {
			// initialize / baseline: explicitly NOT APPLICABLE, never known-empty
			const w0 = asWindow(ledger.evolutionTimelineWindow("live"))
			const initEvent = w0.events.find((e) => e.family === "initialize" && e.eventClass === "committed_acknowledged")
			expect(initEvent).toBeDefined()
			expect(initEvent?.affectedStatus).toBe("not_applicable")
			expect(initEvent?.affectedRefs.length).toBe(0)

			// a kernel refusal certifies nothing: NO committed affected evidence
			const refused = await ledger.decompose("no-such-item", [SPEC_C])
			expect(refused.kind).toBe("refused")
			expect(spy.payloads.filter((p) => p.family === "decompose_item").length).toBe(0)
			const w1 = asWindow(ledger.evolutionTimelineWindow("live"))
			const refusedEvent = w1.events.find((e) => e.eventClass === "refused")
			expect(refusedEvent).toBeDefined()
			expect(refusedEvent?.affectedStatus).toBe("not_applicable")
			expect(refusedEvent?.affectedRefs.length).toBe(0)
			expect(
				w1.events.filter((e) => e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled")
					.length,
			).toBe(1)

			// a REAL acknowledged commit whose bounded graph-bearing state did
			// not change is a certified KNOWN-EMPTY set — distinct from the
			// baseline's not_applicable and from an unavailable extraction.
			const suspended = await ledger.suspend()
			expect(suspended.kind).toBe("committed")
			const suspendPayload = spy.payloads.find((p) => p.family === "suspend")
			expect(suspendPayload).toBeDefined()
			expect(suspendPayload?.affectedStatus).toBe("known")
			expect(suspendPayload?.affectedRefs ?? []).toEqual([])
			const w2 = asWindow(ledger.evolutionTimelineWindow("live"))
			const suspendEvent = w2.events.find((e) => e.family === "suspend" && e.eventClass === "committed_acknowledged")
			expect(suspendEvent?.affectedStatus).toBe("known")
			expect(suspendEvent?.affectedRefs.length).toBe(0)
			expect(suspendEvent?.affectedRefsOmitted).toBe(0)
			expect(w2.coverage.graphJoin).toBe("unavailable")
		} finally {
			spy.restore()
			ledger.dispose()
		}
	})
})

describe("ACT-CLINEMM-RCT-01-C2-C1 — X03b: fail-before persistence certifies nothing", () => {
	it("X03b: a candidate that never landed, and its not-persisted reconciliation, create NO committed affected evidence", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "rct01c2c1-x03b")
		const spy = spyCommitted(ledger)
		try {
			// fail-BEFORE-persistence: the candidate never landed
			store.arm("fail_before")
			const failed = await ledger.decompose("root", [SPEC_A])
			expect(failed.kind).not.toBe("committed")
			expect(spy.payloads.filter((p) => p.family === "decompose_item").length).toBe(0)

			// reconcile proves it was NOT applied — still no committed delta
			store.clear()
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("not_persisted")
			expect(spy.payloads.filter((p) => p.family === "decompose_item").length).toBe(0)

			const w = asWindow(ledger.evolutionTimelineWindow("live"))
			expect(w.events.some((e) => e.eventClass === "reconciliation_not_applied")).toBe(true)
			expect(
				w.events.filter((e) => e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled")
					.length,
			).toBe(1)
			expect(w.counts.uniqueCommits).toBe(1)
		} finally {
			spy.restore()
			ledger.dispose()
		}
	})
})

describe("ACT-CLINEMM-RCT-01-C2-C1 — X06: observer failure never alters authority", () => {
	it("X06: a throwing recordCommitted cannot change the commit outcome, the durable state or the adoption", async () => {
		// The SAME session identity in an isolated store, so the two durable
		// models are directly comparable.
		const baselineDir = mkdtempSync(join(tmpdir(), "twl-tdp02c1-x06-"))
		// Uninstrumented authority result.
		const baseline = await (async () => {
			const store = new FaultStore(baselineDir)
			const ledger = await openLedger(store, "rct01c2c1-x06")
			try {
				const outcome = await ledger.decompose("root", [SPEC_A, SPEC_B])
				return { kind: outcome.kind, model: ledger.model() }
			} finally {
				ledger.dispose()
			}
		})()

		// Instrumented: the recording path THROWS on every committed delivery.
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "rct01c2c1-x06")
		const internal = ledger as unknown as {
			evolutionTimeline: { recordCommitted: TwlEvolutionTimelineRecorder["recordCommitted"] }
		}
		const recorder = internal.evolutionTimeline
		const original = recorder.recordCommitted
		let throws = 0
		recorder.recordCommitted = () => {
			throws += 1
			throw new Error("injected observer failure at the affected-reference recording path")
		}
		try {
			const outcome = await ledger.decompose("root", [SPEC_A, SPEC_B])
			expect(outcome.kind).toBe(baseline.kind)
			expect(outcome.kind).toBe("committed")
			expect(throws).toBeGreaterThan(0)
			// durable state is byte-identical to the uninstrumented authority
			expect(ledger.model()).toEqual(baseline.model)
			// the observer failure is truthfully reported, not hidden
			const w = ledger.evolutionTimelineWindow("live")
			if (w.available === true) {
				expect(w.coverage.timelineObservation).toBe("observer_failed")
				expect(w.coverage.reasons).toContain("observer_failed")
			}
		} finally {
			recorder.recordCommitted = original
			ledger.dispose()
		}
	})
})

/**
 * ACT-CLINEMM-RCT-01-C2-C1-C1 — R1: the REAL acknowledged-publication seam must
 * carry the exact incident affected identities when a kernel-admitted identity
 * contains the relation-key delimiter. The dependency target is implicated by
 * the committed relation itself, even though its per-item facts are unchanged.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (real coordinator +
 * real compiled Elm kernel + real durable sidecar; synthetic stimulus).
 */
describe("ACT-CLINEMM-RCT-01-C2-C1-C1 — R1: pipe-bearing committed identities keep the exact incident affected set", () => {
	it("R1: decomposing a container into an item that DEPENDS on a pipe-bearing identity includes the dependency target", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "rct01c2c1c1-r1")
		const spy = spyCommitted(ledger)
		try {
			// The kernel ADMITS both the pipe-bearing identity and the container.
			const first = await ledger.decompose("root", [
				{ itemId: "a|b", title: "A" },
				{ itemId: "z", title: "Z" },
			])
			expect(first.kind).toBe("committed")
			expect(itemIdsOf(ledger)).toContain("a|b")
			expect(itemIdsOf(ledger)).toContain("z")

			spy.clear()

			// Snapshot the committed before-endpoint identities independently.
			const beforeIds = new Set(itemIdsOf(ledger))
			expect(new Set(["root", "a|b", "z"])).toEqual(beforeIds)

			// Second commit: z is decomposed into c, which DEPENDS on the pipe-bearing a|b.
			const second = await ledger.decompose("z", [{ itemId: "c", title: "C", dependencies: ["a|b"] }])
			expect(second.kind).toBe("committed")
			expect(itemIdsOf(ledger)).toContain("c")

			// INDEPENDENT expected set from the committed relation contract:
			//   z (state changed + parent/child rewire), c (added + relations),
			//   a|b (the unchanged dependency TARGET of the committed c -> a|b relation).
			// root is untouched: its per-item facts and its relations are unchanged.
			const expected = new Set(["a|b", "c", "z"])

			const payload = spy.payloads.find((p) => p.family === "decompose_item")
			expect(payload).toBeDefined()
			expect(payload?.affectedRefs).toBeDefined()
			expect(new Set(payload?.affectedRefs ?? [])).toEqual(expected)
			expect((payload?.affectedRefs ?? []).length).toBe(expected.size)

			// The frozen committed event presents the same EXACT population as
			// three distinct opaque aliases, known, zero omitted.
			const w = asWindow(ledger.evolutionTimelineWindow("live"))
			const event = w.events.find((e) => e.family === "decompose_item" && e.eventClass === "committed_acknowledged")
			expect(event).toBeDefined()
			expect(event?.affectedStatus).toBe("known")
			expect((event?.affectedRefs ?? []).length).toBe(3)
			expect(new Set(event?.affectedRefs ?? []).size).toBe(3)
			expect(event?.affectedRefsOmitted).toBe(0)
			for (const alias of event?.affectedRefs ?? []) expect(expected.has(alias)).toBe(false)
		} finally {
			spy.restore()
			ledger.dispose()
		}
	})
})

describe("ACT-CLINEMM-RCT-01-C2-C1 — X-RED2: reconciliation carries the exact previous→durable delta", () => {
	it("X-RED2: a lost acknowledgement records nothing committed until exact adoption, which records exactly one event with the exact delta", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "rct01c2c1-red2")
		const spy = spyCommitted(ledger)
		try {
			const beforeIds = new Set(itemIdsOf(ledger))
			expect(beforeIds.size).toBe(1)

			store.arm("lose_ack")
			const failed = await ledger.decompose("root", [SPEC_A])
			expect(failed.kind).toBe("commit_failed")

			// BEFORE reconcile: no committed observation exists for that attempt.
			const committedBefore = spy.payloads.filter((p) => p.family === "decompose_item")
			expect(committedBefore.length).toBe(0)
			const wBefore = asWindow(ledger.evolutionTimelineWindow("live"))
			const committedEventsBefore = wBefore.events.filter(
				(e) => e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled",
			)
			expect(committedEventsBefore.length).toBe(1) // initialize only
			expect(wBefore.counts.uniqueCommits).toBe(1)

			store.clear()
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("committed")

			// INDEPENDENT oracle: the durable adopted endpoint identities.
			const durableIds = itemIdsOf(ledger)
			expect(durableIds.length).toBe(2)
			const newItem = durableIds.find((i) => !beforeIds.has(i))
			expect(newItem).toBeDefined()
			const expectedDelta = new Set(["root", newItem!])

			const reconciledPayloads = spy.payloads.filter((p) => p.family === "decompose_item")
			expect(reconciledPayloads.length).toBe(1)
			const payload = reconciledPayloads[0]!
			expect(payload.reconciled).toBe(true)
			expect(payload.affectedRefs).toBeDefined()
			expect(new Set(payload.affectedRefs ?? [])).toEqual(expectedDelta)
			expect((payload.affectedRefs ?? []).length).toBe(expectedDelta.size)

			const w = asWindow(ledger.evolutionTimelineWindow("live"))
			const reconciledEvents = w.events.filter((e) => e.eventClass === "committed_reconciled")
			expect(reconciledEvents.length).toBe(1)
			expect((reconciledEvents[0]?.affectedRefs ?? []).length).toBe(2)
			expect(new Set(reconciledEvents[0]?.affectedRefs ?? []).size).toBe(2)
			for (const alias of reconciledEvents[0]?.affectedRefs ?? []) {
				expect(alias.startsWith("rf-")).toBe(true)
				expect(expectedDelta.has(alias)).toBe(false)
			}
			expect(w.counts.uniqueCommits).toBe(2)
		} finally {
			spy.restore()
			ledger.dispose()
		}
	})
})
