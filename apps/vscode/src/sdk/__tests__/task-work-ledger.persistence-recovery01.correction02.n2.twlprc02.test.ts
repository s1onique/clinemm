/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W2) — N2 RED
 * witness: RUNTIME-OWNED SCHEDULING ADVANCES THE ENGINEERING REVISION
 * DURING RECOVERY.
 *
 * ── THE DEFECT ──────────────────────────────────────────────────────────
 *
 * A runtime-owned scheduling transition is NOT a model engineering decision:
 * it advances the durable revision (the assignment must be persisted and
 * acknowledged like any other transition) but it MUST NOT consume the
 * model's mutation authority, so it must never move the ENGINEERING
 * baseline.
 *
 * The coordinator therefore computes the advancement decision ONCE, at the
 * transition site:
 *
 *     const advancesEngineering =
 *       String(operation.tag) !== "record_round" && !runtimeOwnedScheduling
 *
 * and carries it across an interruption as the boolean
 * `ambiguousAdvancesEngineering`.
 *
 * The replay path does NOT use it. `redriveInterruptedOperation()`
 * RE-INFERS the decision from the operation TAG ALONE:
 *
 *     const advancesEngineering = interrupted.tag !== "record_round"
 *
 * A runtime-owned scheduling operation carries the tag `select_item`, so
 * the replay treats it as a MODEL engineering decision and ADVANCES the
 * engineering revision — losing the original scheduling authority that the
 * healthy transition had correctly preserved.
 *
 * This file ASSERTS THE DEFECT and is EXPECTED TO FAIL against the
 * reviewed correction. It is NOT part of the default GREEN gate; it is run
 * explicitly:
 *
 *   cd apps/vscode
 *   bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
 *     src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction02.n2.twlprc02.test.ts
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
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-prc02-n2-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-prc02-n2-ws-"))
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

async function openLedger(store: SidecarTWLSnapshotStore, sessionId: string) {
	return TaskWorkLedgerCoordinator.open({
		sessionId,
		taskId: "prc02-n2-task",
		objective: "qualify the correction",
		completionCondition: null,
		roundLimit: 8,
		items: [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-b", title: "obligation B" },
			{ itemId: "child-c", title: "obligation C" },
		],
		kernelPath: resolveTaskWorkLedgerKernelPath(),
		store,
		verificationDeps: defaultVerificationDeps([workspace]),
	})
}

describe("W2 N2 RED — a replayed runtime-owned scheduling transition must not advance the engineering revision", () => {
	it("RED: the replayed runtime-owned transition advances the engineering revision", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "prc02-n2-healthy")
		try {
			// ── THE EQUIVALENT HEALTHY TRANSITION ──────────────────────────
			//
			// A model-owned selection and a withdrawal free the quantum, so
			// the runtime-owned scheduling transition below is a REAL
			// transition rather than a no-op.
			await ledger.selectItem("child-a")
			await ledger.withdraw("child-a", "free the quantum for the runtime")
			const baselineRevision = ledger.model().revision
			const baselineEngineering = ledger.engineeringRevisionValue()

			// The HEALTHY runtime-owned scheduling transition: it COMMITS and
			// it MUST NOT advance the engineering baseline — runtime-owned
			// scheduling is not a model engineering decision.
			const healthy = await ledger.selectItem("child-b", { runtimeOwnedScheduling: true })
			expect(healthy.kind).toBe("committed")

			// The durable revision advanced, the ENGINEERING revision did not.
			expect(ledger.model().revision).toBeGreaterThan(baselineRevision)
			expect(ledger.engineeringRevisionValue()).toBe(baselineEngineering)
		} finally {
			ledger.dispose()
		}
	})

	it("RED: the recovered runtime-owned transition ADVANCES the engineering revision", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, "prc02-n2-recovered")
		try {
			// Same setup as the healthy case, so the interrupted operation is
			// a REAL runtime-owned scheduling transition.
			await ledger.selectItem("child-a")
			await ledger.withdraw("child-a", "free the quantum for the runtime")
			const baselineRevision = ledger.model().revision
			const baselineEngineering = ledger.engineeringRevisionValue()

			// ── INTERRUPT THE RUNTIME-OWNED SCHEDULING OPERATION BEFORE
			// PERSISTENCE ─────────────────────────────────────────────────
			store.armFailBefore()
			const interrupted = await ledger.selectItem("child-b", { runtimeOwnedScheduling: true })
			expect(interrupted.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)
			// The interrupted operation's identity is retained.
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(true)

			store.clear()

			// ── RECOVER IT THROUGH THE INTERRUPTED-OPERATION REPLAY PATH ───
			//
			// The reconciliation proves the candidate did not land, so the
			// operation is still owed and must be REPLAYED through the
			// ledger's own re-drive path.
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("not_persisted")
			expect(ledger.engineeringRevisionValue()).toBe(baselineEngineering)

			// A DISTINCT incoming operation drives the replay path: the
			// coordinator re-drives the interrupted runtime-owned operation
			// from its own payload BEFORE processing the incoming request.
			//
			// The incoming request targets a FRESH item, so the kernel
			// admits it and the replay actually commits — which is what
			// makes the engineering-revision behaviour observable.
			//
			// The incoming request is RUNTIME-OWNED too, so it is the exact
			// equivalent of the healthy transition above: a runtime-owned
			// act must not move the engineering baseline, whether it is
			// applied directly or recovered through a replay.
			const incoming = await ledger.selectItem("child-c", { runtimeOwnedScheduling: true })
			expect(["committed", "refused"]).toContain(incoming.kind)

			// ── THE DEFECT ─────────────────────────────────────────────────
			//
			// The replayed runtime-owned scheduling transition advanced the
			// ENGINEERING revision. The healthy equivalent did NOT. The
			// original scheduling authority was therefore LOST: the replay
			// re-inferred the advancement decision from the operation tag
			// alone and treated a runtime-owned act as a model engineering
			// decision.
			expect(ledger.engineeringRevisionValue()).toBe(baselineEngineering)
		} finally {
			ledger.dispose()
		}
	})
})
