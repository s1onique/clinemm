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
import type { TwlEvolutionTimelineResult, TwlEvolutionTimelineWindow } from "../task-work-ledger/evolution-timeline"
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
