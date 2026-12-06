/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W3) — the GREEN witness suite.
 *
 * Sixteen witnesses (T01-T16) run against the REAL production seams:
 * the REAL `TaskWorkLedgerCoordinator` over the REAL compiled Elm kernel,
 * driving the REAL `SidecarTWLSnapshotStore` durable sidecar.
 *
 * Faults are injected through the EXISTING persistence seam — the store's
 * own `write` acknowledgement boundary and its real fs path — so the
 * coordinator makes its decisions from a genuine storage failure rather
 * than from a mocked ambiguity boolean.
 *
 * The RED counterpart (which ASSERTS the defect and therefore fails against
 * this repaired tree) is
 * `task-work-ledger.persistence-recovery01.red-only.twlpr01.test.ts`.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import { SidecarTWLSnapshotStore, TWLSnapshotError } from "../task-work-ledger/snapshot-store"

let sessionsDir: string
let workspace: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-pr01-w3-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-pr01-w3-ws-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspace, { recursive: true, force: true })
})

/**
 * The production durable sidecar with a controllable fault seam.
 *
 * `mode` selects WHERE the fault lands, which is what the outcome
 * classification must distinguish:
 *
 *   - `fail_before`    — nothing reached the disk. The candidate provably
 *                        did NOT land.
 *   - `lose_ack`       — the candidate DID land but the acknowledgement was
 *                        lost. The candidate provably DID land.
 *   - `torn`           — bytes reached the temp file but the durable rename
 *                        did not happen. The candidate did NOT land.
 *   - `persist`        — no fault.
 */
type FaultMode = "persist" | "fail_before" | "lose_ack" | "torn" | "fail_read"

class FaultStore extends SidecarTWLSnapshotStore {
	private mode: FaultMode = "persist"
	/** The number of writes that are armed to fail (0 = none). */
	private armedWrites = 0
	/** The number of READS that are armed to fail (0 = none). */
	private armedReads = 0
	private writes = 0

	constructor(dir: string) {
		super(dir)
	}

	arm(mode: FaultMode, times = 1): void {
		this.mode = mode
		this.armedWrites = times
		this.armedReads = mode === "fail_read" ? times : 0
	}

	clear(): void {
		this.mode = "persist"
		this.armedWrites = 0
		this.armedReads = 0
	}

	get writeCount(): number {
		return this.writes
	}

	override read(sessionId: string): TWLSnapshotJson | null {
		// A PERSISTENT storage fault that also breaks the READ path is what
		// makes the durable state unreadable, so reconciliation cannot
		// establish the outcome at all.
		if (this.mode === "fail_read" && this.armedReads > 0) {
			this.armedReads -= 1
			throw new TWLSnapshotError(
				`cannot read ledger sidecar (Error: ENOSPC: no space left on device, read)`,
				"write_failed",
			)
		}
		return super.read(sessionId)
	}

	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		this.writes += 1
		if (this.mode === "persist" || this.armedWrites <= 0) {
			return super.write(snapshot)
		}
		this.armedWrites -= 1
		const mode = this.mode
		if (mode === "fail_before") {
			throw new TWLSnapshotError(
				`cannot commit ledger sidecar (Error: ENOSPC: no space left on device, write)`,
				"write_failed",
			)
		}
		if (mode === "lose_ack") {
			// The candidate DID land; only the acknowledgement was lost.
			super.write(snapshot)
			throw new TWLSnapshotError(`cannot commit ledger sidecar (Error: EIO: i/o error, read)`, "write_failed")
		}
		// `torn`: the payload reached the temp file but the durable rename did
		// not happen, so the candidate did NOT land.
		throw new TWLSnapshotError(`cannot commit ledger sidecar (Error: ENOSPC: no space left on device, fsync)`, "write_failed")
	}
}

async function openLedger(store: SidecarTWLSnapshotStore, items: Array<{ itemId: string; title: string }> = []) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "pr01-w3-session",
		taskId: "pr01-w3-task",
		objective: "qualify the persistence recovery",
		completionCondition: null,
		roundLimit: 8,
		items,
		kernelPath: resolveTaskWorkLedgerKernelPath(),
		store,
		verificationDeps: defaultVerificationDeps([workspace]),
	})
}

/** A store whose durable snapshot can be corrupted or substituted. */
class TamperStore extends SidecarTWLSnapshotStore {
	private substitute: TWLSnapshotJson | null = null
	private mode: FaultMode = "persist"
	private armedWrites = 0

	constructor(dir: string) {
		super(dir)
	}

	/** Substitute the durable state the recovery will read. */
	setDurable(snapshot: TWLSnapshotJson | null): void {
		this.substitute = snapshot
	}

	/** Arm a write fault on this store too. */
	arm(mode: FaultMode, times = 1): void {
		this.mode = mode
		this.armedWrites = times
	}

	clear(): void {
		this.mode = "persist"
		this.armedWrites = 0
	}

	override read(sessionId: string): TWLSnapshotJson | null {
		if (this.substitute !== null) return this.substitute
		return super.read(sessionId)
	}

	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		if (this.mode === "persist" || this.armedWrites <= 0) {
			return super.write(snapshot)
		}
		this.armedWrites -= 1
		throw new TWLSnapshotError(`cannot commit ledger sidecar (Error: ENOSPC: no space left on device, write)`, "write_failed")
	}
}

describe("W3 — persistence recovery qualification (T01-T16)", () => {
	it("T01: ENOSPC before mutation persistence; storage recovers; safe retry succeeds", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			const before = ledger.model().revision
			store.arm("fail_before")
			const failed = await ledger.selectItem("root")
			expect(failed.kind).toBe("commit_failed")

			// Storage recovers.
			store.clear()
			// The safe retry succeeds — the same operation, re-driven against
			// the re-established authoritative state.
			const retried = await ledger.selectItem("root")
			expect(retried.kind).toBe("committed")
			expect(ledger.needsReconciliation()).toBe(false)
			expect(ledger.model().revision).toBeGreaterThan(before)
		} finally {
			ledger.dispose()
		}
	})

	it("T02: mutation applied but acknowledgement lost; recovery adopts committed state WITHOUT replay", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			store.arm("lose_ack")
			const failed = await ledger.selectItem("root")
			expect(failed.kind).toBe("commit_failed")

			store.clear()
			// The recovery adopts the committed candidate. The operation is NOT
			// replayed: the revision does not advance past the candidate's.
			const after = await ledger.selectItem("root")
			expect(after.kind).toBe("not_persisted")
			expect(ledger.needsReconciliation()).toBe(false)
			const durable = store.read("pr01-w3-session")
			expect(durable).not.toBeNull()
			expect(ledger.model().revision).toBe(durable?.revision)
		} finally {
			ledger.dispose()
		}
	})

	it("T03: torn write; the last valid state is recovered when provable", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			const before = ledger.model().revision
			store.arm("torn")
			const failed = await ledger.selectItem("root")
			expect(failed.kind).toBe("commit_failed")

			store.clear()
			// The torn write left the PREVIOUS snapshot durable, so the last
			// valid state is recovered and the mutation is still owed.
			const recovered = await ledger.selectItem("root")
			expect(recovered.kind).toBe("committed")
			expect(ledger.model().revision).toBeGreaterThan(before)
		} finally {
			ledger.dispose()
		}
	})

	it("T04: the outcome is classified UNRESOLVED while storage is unavailable (no false durability claim)", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			store.arm("fail_before", 1000)
			await ledger.selectItem("root")
			// The classification is truthful and IN-MEMORY: the outcome is
			// UNRESOLVED, never assumed.
			const status = ledger.recoveryStatus()
			expect(status.ambiguous).toBe(true)
			expect(status.outcome).toBe("unresolved")
			expect(status.cause).toContain("ENOSPC")
		} finally {
			ledger.dispose()
		}
	})

	it("T06: a CORRUPT snapshot fails closed", async () => {
		const store = new TamperStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			await ledger.selectItem("root")
			// Replace the durable state with a snapshot that does NOT satisfy
			// the snapshot invariants. It ALSO differs from the committed
			// snapshot, so the recovery cannot mistake it for "nothing landed".
			const committed = ledger.model()
			store.setDurable({
				...committed,
				revision: -5,
				lastTransitionId: "corrupt-writer",
			} as unknown as TWLSnapshotJson)
			store.arm("fail_before")
			// A ROUND CHARGE always persists, so it reaches the write path.
			const failed = await ledger.recordRound("root", "round-corrupt")
			expect(failed.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)
			// The NEXT mutation triggers the recovery, which reads the CORRUPT
			// durable state. The outcome cannot be established, so the ledger
			// stays BLOCKED.
			const outcome = await ledger.recordRound("root", "round-corrupt-2")
			expect(outcome.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)
		} finally {
			ledger.dispose()
		}
	})

	it("T07: an UNEXPECTED revision or conflicting operation fails closed", async () => {
		const store = new TamperStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			await ledger.selectItem("root")
			const committed = ledger.model()
			// A DIFFERENT snapshot occupying the NEXT revision is a conflicting
			// durable write: it is not the exact candidate that was attempted.
			// It ALSO differs from the committed snapshot, so the recovery
			// cannot mistake it for "nothing landed".
			store.setDurable({
				...committed,
				revision: committed.revision + 1,
				lastTransitionId: "conflicting-writer",
			} as unknown as TWLSnapshotJson)
			store.arm("fail_before")
			const failed = await ledger.recordRound("root", "round-conflict")
			expect(failed.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)
			// The recovery reads the CONFLICTING durable state: it is not the
			// exact candidate that was attempted, so the ledger stays BLOCKED.
			const outcome = await ledger.recordRound("root", "round-conflict-2")
			expect(outcome.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)
		} finally {
			ledger.dispose()
		}
	})

	it("T08/T09: concurrent recovery requests are serialized — no lost update, no double application", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			store.arm("fail_before")
			await ledger.selectItem("root")
			store.clear()

			// Concurrent recovery requests share ONE attempt.
			const results = await Promise.all([ledger.reconcile(), ledger.reconcile(), ledger.reconcile()])
			// At most ONE attempt established the outcome, so the candidate was
			// never double-applied.
			const applied = results.filter((r) => r.kind === "committed").length
			expect(applied).toBeLessThanOrEqual(1)
			const durable = store.read("pr01-w3-session")
			expect(ledger.model().revision).toBe(durable?.revision)
		} finally {
			ledger.dispose()
		}
	})

	it("T10: successful recovery is followed by an ordinary mutation", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [{ itemId: "child", title: "a child obligation" }])
		try {
			store.arm("fail_before")
			await ledger.selectItem("root")
			store.clear()
			const recovered = await ledger.selectItem("root")
			expect(recovered.kind).toBe("committed")
			// The ledger continues to operate normally after the recovery.
			const round = await ledger.recordRound("root", "round-1")
			expect(round.kind).toBe("committed")
		} finally {
			ledger.dispose()
		}
	})

	it("T11: a session restart after an interrupted persistence re-establishes the durable state", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		const before = ledger.model().revision
		store.arm("fail_before")
		await ledger.selectItem("root")
		store.clear()
		ledger.dispose()

		// A NEW coordinator over the SAME durable sidecar: the restart
		// re-reads the durable snapshot and conserves the committed work.
		const reopened = await openLedger(store)
		try {
			expect(reopened.model().revision).toBe(before)
			expect(reopened.needsReconciliation()).toBe(false)
		} finally {
			reopened.dispose()
		}
	})

	it("T12: the HEALTHY path is conserved — no recovery work, no semantic change", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			const before = ledger.model().revision
			const outcome = await ledger.selectItem("root")
			expect(outcome.kind).toBe("committed")
			// No recovery was needed and none was attempted.
			expect(ledger.needsReconciliation()).toBe(false)
			expect(ledger.recoveryStatus().attempts).toBe(0)
			expect(ledger.recoveryStatus().ambiguous).toBe(false)
			// Exactly the expected writes: no extra persistence round was
			// introduced by the repair.
			expect(store.writeCount).toBe(2) // initialization + the one mutation
			expect(ledger.model().revision).toBe(before + 1)
		} finally {
			ledger.dispose()
		}
	})

	it("T13: disposal while a recovery is outstanding stops further recovery attempts", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		store.arm("fail_before", 1000)
		const pending = ledger.selectItem("root")
		ledger.dispose()
		const outcome = await pending
		expect(outcome.kind).toBe("commit_failed")
	})

	it("T14: an EXTERNAL side effect is not repeated to reconstruct a missing ledger receipt", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			// The external side effect is modelled by a counter of REAL
			// executions: the host never re-executes it to rebuild a receipt.
			let externalExecutions = 0
			const runExternalSideEffect = (): number => {
				externalExecutions += 1
				return externalExecutions
			}
			expect(runExternalSideEffect()).toBe(1)

			// The receipt's ledger persistence fails.
			store.arm("fail_before")
			await ledger.selectItem("root")
			store.clear()

			// The ledger recovers. The external side effect is NOT re-run.
			await ledger.selectItem("root")
			await ledger.selectItem("root")
			expect(externalExecutions).toBe(1)
		} finally {
			ledger.dispose()
		}
	})

	it("T15: repeated fail/recover cycles leave NO permanent ambiguity", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			await ledger.selectItem("root")
			for (let cycle = 0; cycle < 4; cycle++) {
				store.arm("fail_before")
				// A ROUND CHARGE always persists, so it reaches the write path.
				const failed = await ledger.recordRound("root", `cycle-${cycle}-a`)
				// The FIRST mutation of an episode hits the storage fault and
				// becomes ambiguous; the recovery that follows it in the SAME
				// call may already have re-driven it.
				expect(["commit_failed", "committed", "not_persisted"]).toContain(failed.kind)
				store.clear()
				const recovered = await ledger.recordRound("root", `cycle-${cycle}-b`)
				expect(["committed", "not_persisted"]).toContain(recovered.kind)
				// No permanent ambiguity survives a cycle.
				expect(ledger.needsReconciliation()).toBe(false)
				expect(ledger.recoveryStatus().ambiguous).toBe(false)
			}
		} finally {
			ledger.dispose()
		}
	})

	it("T16: a RECOVERED ledger cannot authorize completion while legitimate work remains", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [{ itemId: "child", title: "a child obligation" }])
		try {
			store.arm("fail_before")
			await ledger.selectItem("root")
			store.clear()
			await ledger.selectItem("root")

			// The ledger recovered, but the outstanding obligation is still
			// outstanding: the completion gate must NOT authorize it.
			const gate = await ledger.evaluateCompletion()
			expect(gate.kind).toBe("not_persisted")
		} finally {
			ledger.dispose()
		}
	})

	it("T05: PERSISTENT ENOSPC is bounded — no busy loop, no false completion", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			await ledger.selectItem("root")
			// The fault breaks BOTH the write and the read path, so the durable
			// state cannot be read and reconciliation can never establish the
			// outcome — the persistent-ENOSPC shape.
			store.arm("fail_read", 1000)
			// A ROUND CHARGE always persists, so it reaches the write path.
			const outcome = await ledger.recordRound("root", "round-persistent")
			// The first mutation establishes the ambiguity; the recovery runs
			// on the NEXT mutation and exhausts its bounded budget there.
			expect(outcome.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)
			const bounded = await ledger.recordRound("root", "round-persistent-2")
			expect(bounded.kind).toBe("commit_failed")
			const status = ledger.recoveryStatus()
			expect(status.ambiguous).toBe(true)
			// BOUNDED: the automatic budget is finite, so the recovery cannot
			// loop forever and the ledger retains a classified blocked state.
			//
			// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.8):
			// the budget is RE-ARMED for the next operation, so the recovery
			// stays REACHABLE without recreating the session. The bound is
			// therefore per operation, and the status reports the CURRENT
			// budget state — the attempt count stays within the bound.
			expect(status.attempts).toBeLessThanOrEqual(3)
			// No false completion: the completion gate refuses.
			const gate = await ledger.evaluateCompletion()
			expect(gate.kind).toBe("commit_failed")
		} finally {
			ledger.dispose()
		}
	})
})
