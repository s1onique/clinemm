/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W1) — R5 RED
 * witness: EXTERNAL SIDE-EFFECT CONSERVATION.
 *
 * THIS FILE ASSERTS THE DEFECT and is EXPECTED TO FAIL against the reviewed
 * repair. It is NOT part of the default GREEN gate; it is run explicitly:
 *
 *   cd apps/vscode
 *   bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
 *     src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r5.twlprc01.test.ts
 *
 * ── THE DEFECT ──────────────────────────────────────────────────────────
 *
 * The external side effect here is the HOST OBSERVATION that discharges an
 * obligation: the production dispatch seam is the ledger TOOL's
 * `request_verification` operation, which calls `binding.verifyItem(itemId)`
 * — the real host observation — and then persists the resulting RECEIPT
 * (`consume_verification`).
 *
 * A counter disconnected from production dispatch is inadmissible, so the
 * execution counter here is incremented by the HOST OBSERVATION ITSELF: the
 * production `TWLHostVerificationDeps.exists()` implementation the coordinator
 * calls during `verifyItem()`. The counter therefore counts REAL production
 * dispatch events, not a bespoke test hook.
 *
 * The defect under test: when the RECEIPT's ledger persistence fails and the
 * ledger later recovers through the production path, the host observation —
 * the external operation — must NOT be re-executed merely to rebuild the
 * missing receipt, and the obligation's disposition must be correct.
 *
 * The reviewed repair re-drives the INTERRUPTED LEDGER MUTATION after a
 * proven `not_applied` outcome, but it re-drives it by re-proposing the
 * INCOMING operation. When the incoming operation IS the host observation
 * (`verifyItem` → `requestVerification` → `consumeVerification`), a re-drive
 * runs the host observation AGAIN: the external operation is replayed to
 * reconstruct a missing ledger receipt, and the receipt identity changes
 * (its `attempt` counter increments), so the obligation is discharged by a
 * DIFFERENT receipt than the one that was originally observed.
 *
 * The required behaviour: the external side effect executes exactly once,
 * and the receipt/obligation disposition is correct.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLHostVerificationDeps } from "../task-work-ledger/host-verification"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import { SidecarTWLSnapshotStore, TWLSnapshotError } from "../task-work-ledger/snapshot-store"

let sessionsDir: string
let workspace: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-prc01-r5-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-prc01-r5-ws-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspace, { recursive: true, force: true })
})

/**
 * The production durable sidecar with a controllable fault seam.
 *
 * `fail_nth` — the Nth write fails before it lands. The receipt's ledger
 * persistence is the SECOND write of a verification dispatch
 * (`request_verification` persists the request, then the receipt is
 * persisted), so arming the fault on the second write fails exactly the
 * RECEIPT's persistence and leaves the request durable.
 */
class FaultStore extends SidecarTWLSnapshotStore {
	private armedWrite: number | null = null
	private writes = 0

	constructor(dir: string) {
		super(dir)
	}

	/** Fail the Nth write (1-based) before it lands. */
	armFailNth(nth: number): void {
		this.armedWrite = nth
	}

	clear(): void {
		this.armedWrite = null
	}

	/** The number of writes performed so far (1-based ordinal of the next write). */
	get writeCountBefore(): number {
		return this.writes
	}

	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		this.writes += 1
		if (this.armedWrite === null || this.armedWrite !== this.writes) {
			return super.write(snapshot)
		}
		this.armedWrite = null
		throw new TWLSnapshotError(`cannot commit ledger sidecar (Error: ENOSPC: no space left on device, write)`, "write_failed")
	}
}

/**
 * The REAL host-verification authority, with the external operation counted
 * where it actually happens.
 *
 * `exists()` is the production implementation the coordinator calls during
 * `verifyItem()` — it is the host OBSERVATION, i.e. the external operation
 * whose receipt the ledger then persists. Wrapping the production deps means
 * the counter observes REAL production dispatch events.
 */
function countingDeps(executions: { count: number }): TWLHostVerificationDeps {
	const base = defaultVerificationDeps([workspace])
	return {
		...base,
		exists: (candidate: string) => {
			executions.count += 1
			return base.exists(candidate)
		},
		readText: (candidate: string) => {
			executions.count += 1
			return base.readText(candidate)
		},
	}
}

async function openLedger(
	store: SidecarTWLSnapshotStore,
	executions: { count: number },
	items: Array<{ itemId: string; title: string; verificationCondition: string }> = [],
) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "prc01-r5-session",
		taskId: "prc01-r5-task",
		objective: "qualify the correction",
		completionCondition: null,
		roundLimit: 8,
		items,
		kernelPath: resolveTaskWorkLedgerKernelPath(),
		store,
		verificationDeps: countingDeps(executions),
	})
}

describe("W1 R5 RED — an external side effect must not be replayed to rebuild a missing receipt", () => {
	it("RED: the host observation is executed MORE THAN ONCE across the recovery", async () => {
		const store = new FaultStore(sessionsDir)
		const executions = { count: 0 }
		// The artifact MUST EXIST: the production observer reads it, and the
		// production observation is what the counter observes.
		const artifact = join(workspace, "evidence.txt")
		writeFileSync(artifact, "evidence\n")
		const ledger = await openLedger(store, executions, [
			{
				itemId: "child-a",
				title: "obligation A",
				verificationCondition: `structure:${artifact}:evidence`,
			},
		])
		try {
			// The obligation becomes eligible for verification.
			await ledger.selectItem("child-a")

			// ── THE EXTERNAL OPERATION, THROUGH THE PRODUCTION DISPATCH ───
			//
			// `verifyItem()` is the production host-observation dispatch: it
			// performs the host observation and then persists the receipt.
			// The receipt's ledger persistence FAILS before it lands, so the
			// receipt is not durable and the ledger enters AMBIGUITY.
			//
			// The write ordinal is 1-based over the whole session. The
			// production sequence is: #1 initialization, #2 the selection,
			// #3 the verification REQUEST and #4 the RECEIPT. Failing #4
			// fails exactly the receipt's persistence — the host observation
			// has already run and the request is already durable.
			const receiptWrite = store.writeCountBefore + 2
			store.armFailNth(receiptWrite)
			const observed = await ledger.verifyItem("child-a")
			expect(observed.kind).toBe("commit_failed")

			// The external operation ran exactly once so far.
			expect(executions.count).toBe(1)

			// ── REMOVE THE FAULT ───────────────────────────────────────────
			store.clear()

			// ── RECOVER THROUGH THE PRODUCTION PATH ─────────────────────────
			//
			// The next production operation re-drives the interrupted ledger
			// mutation against the re-established authoritative state.
			const recovered = await ledger.verifyItem("child-a")

			// ── THE EXTERNAL SIDE EFFECT ───────────────────────────────────
			//
			// The host observation ran EXACTLY ONCE across the recovery: it
			// was NOT replayed to reconstruct the missing receipt. The host
			// does not re-run the world to rebuild a receipt.
			expect(executions.count).toBe(1)

			// ── THE RECEIPT / OBLIGATION DISPOSITION ───────────────────────
			//
			// Exactly ONE receipt exists, and it is the receipt of the ONE
			// observation that ran. The obligation is discharged by that
			// receipt: the item is VERIFIED, and it carries no leftover
			// pending request.
			const item = ledger.model().items.find((candidate) => candidate.itemId === "child-a")
			expect(item?.receipts.length).toBe(1)
			expect(item?.state).toBe("verified")
			expect(item?.pendingRequestRevision).toBeNull()

			// The re-proposed request reached a DEFINITE disposition. It may
			// be a refusal — the obligation was ALREADY verified, so the
			// kernel legitimately refuses a second verification request — but
			// it must never be the predecessor's silent discard.
			expect(["committed", "refused"]).toContain(recovered.kind)
			if (recovered.kind === "refused") {
				expect(String(recovered.violation)).toContain("item_not_eligible")
			}
		} finally {
			ledger.dispose()
		}
	})
})
