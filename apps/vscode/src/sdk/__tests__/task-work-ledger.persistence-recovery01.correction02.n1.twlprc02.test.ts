/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1) — N1 RED
 * witness: INTERRUPTED-OPERATION DEBT ESCAPES THE AMBIGUITY GUARD.
 *
 * ── THE DEFECT ──────────────────────────────────────────────────────────
 *
 * The reviewed correction separates the AUTHORITATIVE PERSISTENCE STATE
 * from the INTERRUPTED-OPERATION DEBT, but it does so INCOMPLETELY:
 *
 *   - `clearAmbiguous()` clears the AMBIGUITY LATCH — the durable-state
 *     ambiguity — while the interrupted operation's OWED identity is
 *     retained in `ambiguousOperation`;
 *   - `ambiguousCause` therefore becomes `null`, so the ambiguity GUARD in
 *     `runExclusive()` no longer fires, and the ledger accepts a NEW
 *     operation B as if nothing were owed;
 *   - but the debt is only DISCHARGED on the path where A is re-driven
 *     (`redriveInterruptedOperation()`), which sets `ambiguousOperation =
 *     null` only when the re-drive COMMITS.
 *
 * So there is a window in which the debt is OWED but the guard no longer
 * holds it: A's replay can fail or be REFUSED (without establishing a new
 * persistence ambiguity), and then B proceeds and BYPASSES the still-owed A.
 *
 * The required property: an unresolved owed operation must remain
 * ADMISSION-RELEVANT after a successful reconciliation, and the
 * interrupted-operation debt must be cleared ONLY after its legitimate
 * disposition has been established.
 *
 * This file ASSERTS THE DEFECT and is EXPECTED TO FAIL against the
 * reviewed correction. It is NOT part of the default GREEN gate; it is run
 * explicitly:
 *
 *   cd apps/vscode
 *   bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
 *     src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction02.n1.twlprc02.test.ts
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
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-prc02-n1-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-prc02-n1-ws-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspace, { recursive: true, force: true })
})

/**
 * The production durable sidecar with a controllable fault seam.
 *
 * `fail_before` — nothing reaches the disk, so the interrupted candidate
 * provably did NOT land and the interrupted mutation is still OWED.
 */
class FaultStore extends SidecarTWLSnapshotStore {
	private mode: "persist" | "lose_ack" | "fail_before" = "persist"
	private armedWrites = 0

	constructor(dir: string) {
		super(dir)
	}

	/**
	 * `fail_before` — nothing reaches the disk, so the interrupted candidate
	 * provably did NOT land and the interrupted mutation is still OWED.
	 */
	armFailBefore(times = 1): void {
		this.mode = "fail_before"
		this.armedWrites = times
	}

	/**
	 * `lose_ack` — the candidate DID land on the disk but the acknowledgement
	 * was lost, so the coordinator cannot know the write succeeded. The
	 * outcome is ambiguous until a reconciliation proves it.
	 */
	armLoseAcknowledgement(times = 1): void {
		this.mode = "lose_ack"
		this.armedWrites = times
	}

	clear(): void {
		this.mode = "persist"
		this.armedWrites = 0
	}

	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		if (this.armedWrites <= 0) {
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
		// `lose_ack`: the candidate DID land; only the acknowledgement was lost.
		super.write(snapshot)
		throw new TWLSnapshotError(`cannot commit sidecar (Error: EIO: i/o error, read)`, "write_failed")
	}
}

async function openLedger(store: SidecarTWLSnapshotStore, items: Array<{ itemId: string; title: string }> = []) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "prc02-n1-session",
		taskId: "prc02-n1-task",
		objective: "qualify the correction",
		completionCondition: null,
		roundLimit: 8,
		items,
		kernelPath: resolveTaskWorkLedgerKernelPath(),
		store,
		verificationDeps: defaultVerificationDeps([workspace]),
	})
}

describe("W1 N1 RED — interrupted-operation debt must remain admission-relevant", () => {
	it("RED: a discharged A leaves a FALSE outstanding operation debt", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-c", title: "obligation C" },
		])
		try {
			// Operation A: a SELECTION whose persistence FAILS BEFORE IT
			// LANDS, so A provably did NOT reach the disk: A is still OWED.
			store.armFailBefore()
			const a = await ledger.selectItem("child-c")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			// The fault is removed, so the recovery can establish the outcome.
			store.clear()

			// ── RECONCILE SUCCESSFULLY TO THE PREVIOUS AUTHORITATIVE
			// SNAPSHOT ───────────────────────────────────────────────────
			//
			// The reconciliation PROVES that A did not land, so the durable
			// state is re-established at the previous authoritative revision
			// and the ambiguity is resolved. The interrupted-operation debt
			// is NOT discharged by this: A's owed mutation is still owed.
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("not_persisted")
			expect(ledger.needsReconciliation()).toBe(false)

			// A is STILL OWED: the debt survived the reconciliation.
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(true)

			// ── THE EXACT RE-PROPOSAL OF A (the legitimate discharge path) ──
			//
			// A's own mutation is re-driven through the ordinary path — it is
			// the SAME request, against the re-established authoritative
			// state, exactly once. A is therefore DISCHARGED.
			const redrive = await ledger.selectItem("child-c")
			expect(redrive.kind).toBe("committed")
			expect(ledger.model().activeItemId).toBe("child-c")

			// ── THE DEFECT ─────────────────────────────────────────────────
			//
			// A has been DISCHARGED — it was committed. The debt must be
			// cleared after its legitimate disposition has been established.
			// But the predecessor clears `ambiguousOperation` ONLY inside
			// `redriveInterruptedOperation()` (the path taken when the
			// incoming operation is DISTINCT from A), so on this path the
			// debt record SURVIVES its own discharge and the ledger reports a
			// FALSE OUTSTANDING OPERATION DEBT forever.
			expect(ledger.pendingInterruptedOperation?.()).toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(false)
		} finally {
			ledger.dispose()
		}
	})

	it("RED: a still-owed A is NOT admission-relevant — a distinct C BYPASSES it", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-c", title: "obligation C" },
		])
		try {
			// Operation A: a SELECTION whose persistence FAILS BEFORE IT
			// LANDS, so A provably did NOT reach the disk: A is still OWED.
			// Nothing is active yet, so the kernel WOULD admit a selection
			// of either item — which is exactly what makes the distinct
			// operation C below a proper admission probe.
			store.armFailBefore()
			const a = await ledger.selectItem("child-c")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			// The fault is removed, so the recovery can establish the outcome.
			store.clear()

			// ── RECONCILE SUCCESSFULLY TO THE PREVIOUS AUTHORITATIVE
			// SNAPSHOT ───────────────────────────────────────────────────
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("not_persisted")
			expect(ledger.needsReconciliation()).toBe(false)

			// A is STILL OWED: the debt survived the reconciliation.
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(true)

			// ── THE REPLAY OF A FAILS ─────────────────────────────────────
			//
			// The storage fault is armed again, so the REPLAY of A cannot
			// be committed. The replay fails at the persistence seam, so the
			// debt is NOT discharged: A is still owed, and the ledger is
			// carrying an obligation it cannot settle on its own.
			//
			// The replay is submitted as A's OWN request — the exact
			// re-proposal of the interrupted operation — so the failure is
			// attributable to A's replay alone and not to C.
			store.armFailBefore()
			const replay = await ledger.selectItem("child-c")
			expect(replay.kind).toBe("commit_failed")

			// A is STILL owed after the failed replay: the debt was never
			// discharged.
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(true)

			// ── THE DISTINCT OPERATION C ──────────────────────────────────
			//
			// C selects a DIFFERENT item. It is a genuinely distinct request
			// and the kernel WOULD admit it (nothing is active).
			//
			// The storage fault is armed AGAIN, so A's owed mutation cannot
			// be re-driven on this attempt either: the debt REMAINS owed, and
			// C must not be admitted while it is owed.
			store.armFailBefore()
			const c = await ledger.selectItem("child-a")

			// ── THE DEFECT ─────────────────────────────────────────────────
			//
			// C must NOT be ADMITTED while A's owed mutation is still owed.
			// The predecessor keyed the ambiguity guard on `ambiguousCause`,
			// which the successful reconciliation cleared, so the guard held
			// nothing: C was evaluated as if the owed mutation had been
			// settled, and the debt was never discharged by anyone.
			expect(c.kind).not.toBe("committed")

			// A's debt is STILL owed: it was never discharged. The owed
			// mutation survives — nothing erased it.
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(true)

			// The refusal NAMES the debt: the distinct request was not
			// admitted because A's owed mutation was still owed, not for
			// some unrelated reason.
			if (c.kind === "refused") {
				expect(String(c.violation)).toContain("interrupted_operation")
			}
		} finally {
			ledger.dispose()
		}
	})
})

/**
 * The TWO SUCCESSFUL DISCHARGE PATHS.
 *
 * Neither may leave a false outstanding operation debt: the debt is
 * cleared only after its legitimate disposition has been established.
 */
describe("W1 N1 GREEN — the successful discharge paths leave NO false outstanding debt", () => {
	it("an APPLIED A recovered WITHOUT replay leaves no outstanding debt", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-c", title: "obligation C" },
		])
		try {
			// A's candidate DID land on the disk, but the acknowledgement was
			// lost — so the coordinator cannot know it.
			store.armLoseAcknowledgement()
			const a = await ledger.selectItem("child-c")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			store.clear()

			// The reconciliation PROVES that A reached the disk and adopts
			// it verbatim. A is therefore already committed: it must NOT be
			// replayed.
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("committed")
			expect(ledger.needsReconciliation()).toBe(false)

			// A's legitimate disposition has been established (it is
			// committed), so NO outstanding operation debt may remain.
			expect(ledger.pendingInterruptedOperation?.()).toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(false)

			// A was NOT replayed: the committed state carries A's own single
			// selection, and the durable revision did not advance twice.
			const durable = store.read("prc02-n1-session")
			expect(durable?.activeItemId).toBe("child-c")
			expect(ledger.model().activeItemId).toBe("child-c")
		} finally {
			ledger.dispose()
		}
	})

	it("a NOT-APPLIED A re-driven through an EXACT retry leaves no outstanding debt", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-c", title: "obligation C" },
		])
		try {
			// A's candidate provably did NOT land.
			store.armFailBefore()
			const a = await ledger.selectItem("child-c")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			store.clear()
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("not_persisted")

			// A is still owed after the reconciliation.
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(true)

			// The EXACT retry of A: the same request, re-driven through its
			// own legitimate authority.
			const retry = await ledger.selectItem("child-c")
			expect(retry.kind).toBe("committed")

			// A's legitimate disposition has been established (it committed),
			// so NO outstanding operation debt may remain.
			expect(ledger.pendingInterruptedOperation?.()).toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(false)
			expect(ledger.model().activeItemId).toBe("child-c")
		} finally {
			ledger.dispose()
		}
	})
})
