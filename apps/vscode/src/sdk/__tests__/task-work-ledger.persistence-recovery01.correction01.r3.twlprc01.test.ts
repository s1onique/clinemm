/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W1) — R3 RED
 * witness: EXHAUSTED RECOVERY BUDGET.
 *
 * THIS FILE ASSERTS THE DEFECT and is EXPECTED TO FAIL against the reviewed
 * repair. It is NOT part of the default GREEN gate; it is run explicitly:
 *
 *   cd apps/vscode
 *   bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
 *     src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r3.twlprc01.test.ts
 *
 * ── THE DEFECT ──────────────────────────────────────────────────────────
 *
 * The automatic recovery budget is finite (MAX_RECOVERY_ATTEMPTS = 3) and
 * the backoff schedule is bounded. When the budget is exhausted the
 * coordinator returns `commit_failed` and STAYS AMBIGUOUS.
 *
 * The claimed remedy is that "an explicit `reconcile()` call remains the
 * reachable subsequent opportunity". But `reconcile()` on the COORDINATOR is
 * NOT a production recovery boundary: no production path calls it, and
 * calling it directly is not the same as exercising a reachable production
 * boundary (see R4).
 *
 * The reachable production boundary is the coordinator's own operation chain:
 * `runExclusive()` refuses every operation while `ambiguousCause !== null`.
 * The automatic budget is consumed INSIDE that same guard, and the guard
 * never re-arms a fresh budget — `markAmbiguous()` resets the budget only
 * when a NEW ambiguity episode begins, and a budget-exhausted episode is
 * never re-entered through it.
 *
 * So after the budget is exhausted the ambiguity latch is TERMINAL: the
 * storage fault is gone, but the ledger can never recover, because every
 * subsequent operation re-enters `recoverAmbiguity()`, whose `while` loop
 * condition (`recoveryAttempts < MAX_RECOVERY_ATTEMPTS`) is already false,
 * so it returns `commit_failed` immediately — forever.
 *
 * The required behaviour: recovery must remain REACHABLE after the automatic
 * budget is exhausted, WITHOUT recreating the session and without a busy
 * loop or a permanent polling daemon.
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
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-prc01-r3-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-prc01-r3-ws-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspace, { recursive: true, force: true })
})

/**
 * The production durable sidecar with a controllable fault seam.
 *
 * `fail_read` — the READ path fails too, so reconciliation cannot establish
 * the outcome at all. This is the shape in which the automatic budget is
 * consumed: every attempt fails and the latch stays set.
 */
class FaultStore extends SidecarTWLSnapshotStore {
	private armedWrites = 0
	private armedReads = 0

	constructor(dir: string) {
		super(dir)
	}

	/**
	 * Arm the fault on BOTH the write and the read path.
	 *
	 * The write path is what produces the ambiguity in the first place, and
	 * the read path is what reconciliation needs: with both broken, no
	 * reconciliation attempt can ever establish the outcome, so the
	 * automatic budget is consumed and the latch stays set.
	 */
	armFail(times = 1): void {
		this.armedWrites = times
		this.armedReads = times
	}

	clear(): void {
		this.armedWrites = 0
		this.armedReads = 0
	}

	override read(sessionId: string): Parameters<SidecarTWLSnapshotStore["read"]>[0] {
		if (this.armedReads > 0) {
			this.armedReads -= 1
			throw new TWLSnapshotError(
				`cannot read ledger sidecar (Error: ENOSPC: no space left on device, read)`,
				"write_failed",
			)
		}
		return super.read(sessionId)
	}

	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		if (this.armedWrites <= 0) {
			return super.write(snapshot)
		}
		this.armedWrites -= 1
		throw new TWLSnapshotError(`cannot commit ledger sidecar (Error: ENOSPC: no space left on device, write)`, "write_failed")
	}
}

async function openLedger(store: SidecarTWLSnapshotStore) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "prc01-r3-session",
		taskId: "prc01-r3-task",
		objective: "qualify the correction",
		completionCondition: null,
		roundLimit: 8,
		items: [],
		kernelPath: resolveTaskWorkLedgerKernelPath(),
		store,
		verificationDeps: defaultVerificationDeps([workspace]),
	})
}

describe("W1 R3 RED — recovery must stay reachable after the automatic budget is exhausted", () => {
	it("RED: after the budget is exhausted the ambiguity latch is TERMINAL for the live session", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			// A healthy task with committed work.
			await ledger.selectItem("root")
			const committedRevision = ledger.model().revision

			// ── MAKE RECONCILIATION FAIL UNTIL THE BUDGET IS EXHAUSTED ────
			//
			// The READ path fails, so reconciliation can never establish the
			// outcome. Every automatic attempt consumes budget.
			store.armFail(1000)
			const failed = await ledger.recordRound("root", "round-a")
			expect(failed.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			// Drive the automatic recovery until its budget is exhausted.
			//
			// The budget is BOUNDED per operation, so the status reports the
			// CURRENT budget state. What matters here is that the recovery
			// ATTEMPTED the bounded number of times and did NOT keep
			// attempting forever: a busy loop would never return.
			for (let attempt = 0; attempt < 8; attempt++) {
				await ledger.recordRound("root", `round-budget-${attempt}`)
			}
			const exhausted = ledger.recoveryStatus()
			expect(exhausted.attempts).toBeLessThanOrEqual(3)
			expect(exhausted.ambiguous).toBe(true)

			// ── REMOVE THE FAULT ───────────────────────────────────────────
			store.clear()

			// ── THE DEFECT ─────────────────────────────────────────────────
			//
			// The storage fault is gone, but the latch is TERMINAL: every
			// subsequent operation re-enters recoverAmbiguity(), whose budget
			// is already spent, so it returns commit_failed immediately —
			// forever. The session can never recover without being recreated.
			for (let attempt = 0; attempt < 4; attempt++) {
				const outcome = await ledger.recordRound("root", `round-after-${attempt}`)
				expect(outcome.kind).toBe("committed")
			}

			expect(ledger.needsReconciliation()).toBe(false)
			expect(ledger.model().revision).toBeGreaterThan(committedRevision)
		} finally {
			ledger.dispose()
		}
	})

	it("RED: the retry budget is never re-armed, so recovery can never be reached again", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			await ledger.selectItem("root")
			store.armFail(1000)
			await ledger.recordRound("root", "round-a")
			for (let attempt = 0; attempt < 8; attempt++) {
				await ledger.recordRound("root", `round-budget-${attempt}`)
			}
			expect(ledger.recoveryStatus().ambiguous).toBe(true)

			store.clear()

			// ── THE REQUIRED PROPERTY ──────────────────────────────────────
			//
			// The budget is RE-ARMED for the next operation, so the recovery
			// is REACHABLE again without recreating the session. The
			// predecessor never re-armed it, so every later operation found
			// the budget already spent and returned commit_failed forever.
			await ledger.recordRound("root", "round-after")
			expect(ledger.needsReconciliation()).toBe(false)
		} finally {
			ledger.dispose()
		}
	})
})
