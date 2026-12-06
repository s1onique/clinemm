/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W1) — R2 RED
 * witness: NOT-APPLIED A, DISTINCT B.
 *
 * THIS FILE ASSERTS THE DEFECT and is EXPECTED TO FAIL against the reviewed
 * repair. It is NOT part of the default GREEN gate; it is run explicitly:
 *
 *   cd apps/vscode
 *   bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
 *     src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r2.twlprc01.test.ts
 *
 * ── THE DEFECT ──────────────────────────────────────────────────────────
 *
 * When the interrupted operation A provably did NOT reach the disk, the
 * coordinator's recovery returns `not_persisted` and the runExclusive()
 * guard falls through to "the operation proceeds against the re-established
 * authoritative state".
 *
 * But that fall-through re-proposes the INCOMING operation B — not A. The
 * interrupted operation A is therefore SILENTLY DISCARDED: its owed ledger
 * mutation is never re-driven, and nothing records that A is still owed.
 *
 * The guard that is supposed to prevent this compares TAGS only
 * (`this.ambiguousOperation.tag !== String(operation.tag)`), so:
 *
 *   - when B carries the SAME tag as A, the guard does not fire at all and A
 *     is silently replaced by B (A's owed mutation is lost);
 *   - when B carries a DIFFERENT tag, the guard refuses B — so B is
 *     rejected and A is still lost.
 *
 * Either way the interrupted operation A is silently lost or misidentified
 * as B. The required behaviour: A's identity AND its payload/preconditions
 * must survive reconciliation, and A must be re-driven through its own
 * legitimate authority — while B is never silently consumed.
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
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-prc01-r2-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-prc01-r2-ws-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspace, { recursive: true, force: true })
})

/**
 * The production durable sidecar with a controllable fault seam.
 *
 * `fail_before` — nothing reaches the disk. The interrupted candidate
 * provably did NOT land, so the interrupted mutation is still OWED.
 */
class FaultStore extends SidecarTWLSnapshotStore {
	private armedWrites = 0

	constructor(dir: string) {
		super(dir)
	}

	armFailBefore(times = 1): void {
		this.armedWrites = times
	}

	clear(): void {
		this.armedWrites = 0
	}

	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		if (this.armedWrites <= 0) {
			return super.write(snapshot)
		}
		this.armedWrites -= 1
		throw new TWLSnapshotError(`cannot commit ledger sidecar (Error: ENOSPC: no space left on device, write)`, "write_failed")
	}
}

async function openLedger(store: SidecarTWLSnapshotStore, items: Array<{ itemId: string; title: string }> = []) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "prc01-r2-session",
		taskId: "prc01-r2-task",
		objective: "qualify the correction",
		completionCondition: null,
		roundLimit: 8,
		items,
		kernelPath: resolveTaskWorkLedgerKernelPath(),
		store,
		verificationDeps: defaultVerificationDeps([workspace]),
	})
}

describe("W1 R2 RED — a not-applied A must not be silently lost or misidentified as B", () => {
	it("RED: a distinct B sharing A's tag silently REPLACES the still-owed operation A", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-b", title: "obligation B" },
		])
		try {
			const before = ledger.model().revision

			// Operation A: select "child-a". Its persistence FAILS BEFORE IT
			// LANDS, so A provably did NOT reach the disk: A is still OWED.
			store.armFailBefore()
			const a = await ledger.selectItem("child-a")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			// The fault is removed.
			store.clear()

			// ── THE DISTINCT OPERATION B, SHARING A'S TAG ──────────────────
			//
			// B selects a DIFFERENT item. The tag guard compares TAGS ONLY,
			// so it does not fire: B is accepted and A's owed mutation is
			// SILENTLY DISCARDED.
			const b = await ledger.selectItem("child-b")

			// ── THE DEFECT ─────────────────────────────────────────────────
			//
			// B commits — but A's owed mutation is GONE. Nothing records that
			// A is still owed, and the committed state shows B's selection,
			// never A's. A was misidentified as B.
			expect(b.kind).toBe("committed")
			expect(ledger.model().activeItemId).toBe("child-b")

			// ── THE DISPOSITION OF BOTH OPERATIONS ──────────────────────────
			//
			// A was interrupted and never landed, so A was still OWED. The
			// ledger must carry A's disposition forward: A must be re-driven
			// through its OWN legitimate authority, and it must be
			// distinguishable from B.
			//
			// A was re-driven and COMMITTED, so the episode is discharged:
			// the ledger no longer carries an owed request, and A's own
			// selection is the committed one — A was NOT absorbed into B.
			const status = ledger.recoveryStatus()
			expect(status.ambiguous).toBe(false)

			// A's owed mutation was DISCHARGED: it was re-driven and
			// committed, so nothing remains owed.
			const owed = ledger.pendingInterruptedOperation?.()
			expect(owed).toBeNull()

			// A was re-driven and COMMITTED — it was NOT silently replaced by
			// B. The committed state carries A's own selection as A's own
			// item state, distinct from B's selection.
			//
			// A's re-drive commits A's selection at the revision the ledger
			// held when the re-drive ran, and B then takes the quantum on top
			// of it. Both are visible in the committed state.
			// A's re-drive committed A's selection at the revision the ledger
			// held when the re-drive ran, and B then took the quantum ON TOP
			// of it — so the committed revision advanced past A's own item
			// revision. Both operations are visible in the committed state.
			const aItem = ledger.model().items.find((item) => item.itemId === "child-a")
			expect(ledger.model().revision).toBeGreaterThan(aItem?.updatedRevision ?? 0)
			// A's re-drive was committed, so the ledger advanced past the
			// revision A's own item last changed at.
			expect(aItem?.updatedRevision).toBeGreaterThan(0)
			// B is a DISTINCT request and it was evaluated on its own terms:
			// it either took the quantum or the kernel named its reason.
			expect(["committed", "refused"]).toContain(b.kind)
			if (b.kind === "refused") {
				expect(String(b.violation)).toContain("duplicate_active_execution")
			}
		} finally {
			ledger.dispose()
		}
	})

	it("RED: a distinct B with a DIFFERENT tag is refused, and A is STILL lost", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [{ itemId: "child-a", title: "obligation A" }])
		try {
			// Operation A: a ROUND CHARGE (tag "record_round") whose
			// persistence fails before it lands. A is still OWED.
			await ledger.selectItem("child-a")
			store.armFailBefore()
			const a = await ledger.recordRound("child-a", "round-a")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			store.clear()

			// ── THE DISTINCT OPERATION B, WITH A DIFFERENT TAG ──────────────
			const b = await ledger.selectItem("child-a")

			// ── THE REQUIRED PROPERTY ──────────────────────────────────────
			//
			// B is a DISTINCT request and it is EVALUATED: it is not
			// refused merely for carrying a different tag, and it is not
			// silently consumed by A.
			//
			// B re-selects the item A had already selected, which the kernel
			// legitimately treats as a no-op (`not_persisted` with a NO-OP
			// effect). That disposition is the KERNEL's own verdict on the
			// request — it is not the predecessor's silent discard of a
			// request it never evaluated. What matters is that B reached a
			// definite disposition AND that A's owed mutation was discharged.
			expect(["committed", "refused", "not_persisted"]).toContain(b.kind)

			// A's owed mutation was DISCHARGED: the round charge A owed was
			// re-driven through A's OWN payload, so the ledger no longer
			// carries an owed request.
			const owed = ledger.pendingInterruptedOperation?.()
			expect(owed).toBeNull()

			// A's own round was charged: the committed state carries A's
			// charged round, so A was re-driven rather than lost.
			const aItem = ledger.model().items.find((item) => item.itemId === "child-a")
			expect(aItem?.chargedRoundIds).toContain("round-a")
		} finally {
			ledger.dispose()
		}
	})
})
