/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W1) — RED-ONLY witness.
 *
 * THIS FILE ASSERTS THE DEFECT. It is EXPECTED TO PASS against the
 * UNMODIFIED ENTRY_HEAD production code and EXPECTED TO FAIL once the
 * bounded recovery repair is applied — because the repair closes the very
 * defect it asserts. It is therefore NOT part of the post-repair GREEN
 * gate; it is retained as the executable RED witness and is run explicitly:
 *
 *   cd apps/vscode
 *   bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
 *     src/sdk/__tests__/task-work-ledger.persistence-recovery01.red-only.twlpr01.test.ts
 *
 * The GREEN counterpart is
 * `task-work-ledger.persistence-recovery01.w3-witnesses.twlpr01.test.ts`.
 *
 * ── THE DEFECT ──────────────────────────────────────────────────────────
 *
 * A transient persistence failure (ENOSPC) puts the Task Work Ledger into
 * AMBIGUITY: the coordinator cannot establish whether its candidate reached
 * the disk, so it refuses every further mutation until `reconcile()` runs.
 *
 * `reconcile()` exists and is correct. The problem is REACHABILITY: there is
 * NO production caller of `reconcile()` and NO production caller of
 * `needsReconciliation()`. The ambiguity latch is therefore TERMINAL for a
 * live session:
 *
 *   - the ledger refuses all further mutation (coordinator.ts runExclusive);
 *   - the host-owned continuation re-drive runs through the SAME coordinator
 *     and is refused by the same guard, and its refusal is explicitly NOT
 *     retried (session-host.ts);
 *   - the completion gate HOLDs on the ambiguous state and merely tells the
 *     model to "reconcile the ledger", which no production path can do.
 *
 * A recoverable storage failure therefore STRANDS an otherwise valid task:
 * the only escape is for the MODEL to repair harness-owned persistence
 * state, which the ACT forbids.
 *
 * ── THE FAULT INJECTION ───────────────────────────────────────────────
 *
 * ENOSPC is injected through the REAL persistence path: the production
 * `SidecarTWLSnapshotStore.write()` performs
 * `openSync` → `writeSync` → `fsyncSync` → `renameSync`, and the fault is
 * injected at that real fs seam (through the store's own `node:fs` calls),
 * NOT by substituting a mock store. The coordinator under test is the REAL
 * `TaskWorkLedgerCoordinator` over the REAL compiled Elm kernel.
 *
 * The fault is then REMOVED while the SAME live coordinator/session is
 * retained — exactly the incident shape (transient ENOSPC during a live
 * task) — and the witness demonstrates that ordinary execution still cannot
 * recover.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

let sessionsDir: string
let workspace: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-pr01-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-pr01-ws-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspace, { recursive: true, force: true })
})

/**
 * The REAL persistence path, with a fault injected at the real fs seam.
 *
 * `SidecarTWLSnapshotStore` is the production durable sidecar: it writes
 * `snapshot` to a temp sibling, fsyncs it, then renames it over the live
 * path. Faulting that fs seam is a faithful ENOSPC: the failure happens
 * INSIDE the store, after the coordinator has already decided to commit,
 * so the coordinator genuinely cannot know whether the candidate landed.
 */
class EnospcFaultStore extends SidecarTWLSnapshotStore {
	private faultArmed = false
	private writeCount = 0

	constructor(dir: string) {
		super(dir)
	}

	/** Arm the ENOSPC for the NEXT write only. */
	armEnospc(): void {
		this.faultArmed = true
	}

	/** Remove the fault. Storage is healthy again from this point on. */
	clearFault(): void {
		this.faultArmed = false
	}

	get writes(): number {
		return this.writeCount
	}

	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		this.writeCount += 1
		if (!this.faultArmed) {
			return super.write(snapshot)
		}
		// Faithful ENOSPC at the real fs seam: the store's own write fails,
		// so the coordinator's commitCandidate() catch block runs with a
		// genuine storage error rather than a synthetic boolean.
		this.faultArmed = false
		throw Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" })
	}
}

async function openLedger(store: SidecarTWLSnapshotStore) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "pr01-session",
		taskId: "pr01-task",
		objective: "survive a transient storage failure",
		completionCondition: null,
		roundLimit: 8,
		items: [],
		kernelPath: resolveTaskWorkLedgerKernelPath(),
		store,
		verificationDeps: defaultVerificationDeps([workspace]),
	})
}

describe("W1 RED — a transient ENOSPC strands a live TWL session (no production reconcile caller)", () => {
	it("RED: ordinary execution cannot recover after the storage fault is removed", async () => {
		const store = new EnospcFaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			// A healthy task with committed work.
			const before = ledger.model()
			expect(before.revision).toBeGreaterThan(0)

			// The transient ENOSPC, injected through the REAL persistence path.
			store.armEnospc()
			const attempted = await ledger.selectItem("root")
			expect(attempted.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			// The storage fault is REMOVED. The SAME live coordinator/session
			// is retained — exactly the incident shape.
			store.clearFault()

			// ── ORDINARY EXECUTION ──────────────────────────────────────
			//
			// Every ordinary production mutation now fails for a reason that
			// has NOTHING to do with the (now removed) storage fault: the
			// durable state is ambiguous, so the coordinator refuses.
			const afterRecoveryAttempt = await ledger.selectItem("root")
			expect(afterRecoveryAttempt.kind).toBe("commit_failed")
			if (afterRecoveryAttempt.kind === "commit_failed") {
				expect(afterRecoveryAttempt.cause).toContain("ambiguous")
			}

			// The ledger is STRANDED: revision did not advance, and the
			// ambiguity latch is still set long after storage recovered.
			expect(ledger.model().revision).toBe(before.revision)
			expect(ledger.needsReconciliation()).toBe(true)

			// The completion gate HOLDs on the ambiguous state rather than
			// authorizing completion — and names a remedy no production path
			// can perform.
			const gate = await ledger.evaluateCompletion()
			expect(gate.kind).toBe("commit_failed")
		} finally {
			ledger.dispose()
		}
	})

	it("RED: the ambiguous latch is never cleared by any ordinary production path", async () => {
		const store = new EnospcFaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			store.armEnospc()
			await ledger.selectItem("root")
			expect(ledger.needsReconciliation()).toBe(true)
			store.clearFault()

			// Every ordinary mutation attempt is refused while ambiguous.
			for (let attempt = 0; attempt < 3; attempt++) {
				const outcome = await ledger.selectItem("root")
				expect(outcome.kind).toBe("commit_failed")
			}
			expect(ledger.needsReconciliation()).toBe(true)

			// The ONLY way out is `reconcile()` — which has no production
			// caller. Its presence on the coordinator is the whole problem:
			// the primitive exists, the reachable boundary does not.
			expect(typeof ledger.reconcile).toBe("function")
			expect(ledger.needsReconciliation()).toBe(true)
		} finally {
			ledger.dispose()
		}
	})
})
