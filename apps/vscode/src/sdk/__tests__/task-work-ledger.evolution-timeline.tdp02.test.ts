/**
 * ACT-CLINEMM-TDP-02 — production-seam witnesses for the committed
 * decomposition evolution timeline.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real production path — real coordinator +
 * real compiled Elm kernel + real durable sidecar — synthetic stimulus) and
 * REAL_PRODUCTION_SEAM for the normal acknowledged-commit witnesses.
 */
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import { SidecarTWLSnapshotStore, TWLSnapshotError } from "../task-work-ledger/snapshot-store"

let sessionsDir: string
let workspace: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-tdp02-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-tdp02-ws-"))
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

async function openLedger(store: FaultStore, sessionId = "tdp02-session"): Promise<TaskWorkLedgerCoordinator> {
	const ledger = await TaskWorkLedgerCoordinator.open({
		sessionId,
		taskId: sessionId,
		objective: "A benign neutral documentation consistency fixture",
		completionCondition: null,
		store,
		verificationDeps: defaultVerificationDeps(),
		kernelPath: resolveTaskWorkLedgerKernelPath(),
	})
	return ledger
}

const SPEC_A = { itemId: "doc-a", title: "documentation consistency" }
const SPEC_B = { itemId: "doc-b", title: "fixture validation" }

describe("ACT-CLINEMM-TDP-02 — Q01/Q02: committed breakdown observation over distinct histories", () => {
	it("Q01/Q02: a genuine breakdown + selection is recorded as committed events with real operation families and revisions", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "tdp02-q01")
		try {
			// Initial breakdown is proposed AFTER open (root exists). Use decompose
			// on root to add two children.
			const decomposed = await ledger.decompose("root", [SPEC_A, SPEC_B])
			expect(decomposed.kind).toBe("committed")

			const w = ledger.evolutionTimelineWindow("live")
			// At least the decompose transition is a certified acknowledged commit.
			const commits = w.events.filter((e) => e.eventClass === "committed_acknowledged")
			expect(commits.length).toBeGreaterThanOrEqual(1)
			const decomposeEvent = commits.find((e) => e.family === "decompose_item")
			expect(decomposeEvent).toBeDefined()
			// The after-revision is the committed snapshot revision.
			expect(decomposeEvent?.afterRevision).toBe(ledger.model().revision)
			// Before/after endpoints are consecutive revisions of a real commit.
			expect((decomposeEvent?.afterRevision ?? 0) - (decomposeEvent?.beforeRevision ?? 0)).toBe(1)
			// Every commit is a certified class, never a refusal/non-persistence.
			expect(w.counts.uniqueCommits).toBeGreaterThanOrEqual(1)
			expect(w.coverage.graphJoin).toBe("unavailable")
		} finally {
			ledger.dispose()
		}
	})

	it("Q01: two histories that end in an equivalent terminal breakdown can differ in the committed event sequence", async () => {
		// History A (initial breakdown): decompose(root -> [A,B]) in ONE commit.
		const storeA = new FaultStore(sessionsDir)
		const ledgerA = await openLedger(storeA, "tdp02-hist-a")
		let committedA: number
		let baselineA: boolean
		try {
			await ledgerA.decompose("root", [SPEC_A, SPEC_B])
			const wA = ledgerA.evolutionTimelineWindow("live")
			committedA = wA.events.filter((e) => e.eventClass === "committed_acknowledged").length
			baselineA = wA.events.some((e) => e.eventClass === "baseline_loaded")
		} finally {
			ledgerA.dispose()
		}
		// History B (additive breakdown): decompose(root -> [A]), then decompose(root -> [B]).
		const storeB = new FaultStore(sessionsDir)
		const ledgerB = await openLedger(storeB, "tdp02-hist-b")
		let committedB: number
		let baselineB: boolean
		try {
			await ledgerB.decompose("root", [SPEC_A])
			await ledgerB.decompose("root", [SPEC_B])
			const wB = ledgerB.evolutionTimelineWindow("live")
			committedB = wB.events.filter((e) => e.eventClass === "committed_acknowledged").length
			baselineB = wB.events.some((e) => e.eventClass === "baseline_loaded")
		} finally {
			ledgerB.dispose()
		}
		// Each history has ONE initialize commit + decompose commits. History A has
		// ONE decompose; History B has TWO — a distinguishing committed sequence
		// even though both reach a structurally equivalent terminal breakdown.
		expect(committedA).toBe(2) // initialize + one decompose
		expect(committedB).toBe(3) // initialize + two decomposes
		expect(committedA).not.toBe(committedB)
		// A fresh ledger was INITIALIZED, not restored: no baseline_loaded event.
		expect(baselineA).toBe(false)
		expect(baselineB).toBe(false)
	})
})

describe("ACT-CLINEMM-TDP-02 — Q03: refusal/unresolved never count as committed", () => {
	it("Q03: an acknowledgement mismatch is recorded unresolved (commit_unresolved), NOT a committed transition", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "tdp02-q03")
		try {
			// The initialize commit is a legitimate acknowledged commit.
			const before = ledger.evolutionTimelineWindow("live")
			const commitsBefore = before.events.filter(
				(e) => e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled",
			).length

			// Drive a real publish whose acknowledgement is lost (returns mismatched ack).
			store.arm("lose_ack")
			const outcome = await ledger.decompose("root", [SPEC_A])
			expect(outcome.kind).toBe("commit_failed")

			const w = ledger.evolutionTimelineWindow("live")
			// The unresolved attempt added NO certified commit.
			const commitsAfter = w.events.filter(
				(e) => e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled",
			).length
			expect(commitsAfter).toBe(commitsBefore)
			expect(w.events.some((e) => e.eventClass === "commit_unresolved")).toBe(true)
			// The unresolved decompose did not add a unique commit either.
			expect(w.counts.uniqueCommits).toBe(before.counts.uniqueCommits)
		} finally {
			ledger.dispose()
		}
	})
})

describe("ACT-CLINEMM-TDP-02 — Q04: recovery adoption is ONE reconciled commit", () => {
	it("Q04: a lost acknowledgement followed by exact adoption yields exactly one reconciled commit", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "tdp02-q04")
		try {
			// The candidate DOES land on disk, but its acknowledgement is lost.
			store.arm("lose_ack")
			const failed = await ledger.decompose("root", [SPEC_A])
			expect(failed.kind).toBe("commit_failed")

			// Storage is healthy again; reconciliation adopts the EXACT candidate.
			store.clear()
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("committed")

			const w = ledger.evolutionTimelineWindow("live")
			const reconciledEvents = w.events.filter((e) => e.eventClass === "committed_reconciled")
			// Exactly ONE reconciled commit was certified for the interrupted attempt.
			expect(reconciledEvents.length).toBe(1)
			expect(reconciledEvents[0]?.family).toBe("decompose_item")
			// The reconciled commit carries the real before/after endpoint.
			expect((reconciledEvents[0]?.afterRevision ?? 0) - (reconciledEvents[0]?.beforeRevision ?? 0)).toBe(1)
			// The earlier unresolved observation is preserved (chronology + linkage).
			expect(w.events.some((e) => e.eventClass === "commit_unresolved")).toBe(true)
			// uniqueCommits = initialize (ack) + decompose (reconciled) = 2 — the
			// lost-ack attempt is counted ONCE, never twice.
			expect(w.counts.uniqueCommits).toBe(2)
		} finally {
			ledger.dispose()
		}
	})
})
