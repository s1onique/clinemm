/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W1) — R4 RED
 * witness: HOST-OWNED CONTINUATION.
 *
 * THIS FILE ASSERTS THE DEFECT and is EXPECTED TO FAIL against the reviewed
 * repair. It is NOT part of the default GREEN gate; it is run explicitly:
 *
 *   cd apps/vscode
 *   bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
 *     src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r4.twlprc01.test.ts
 *
 * ── THE DEFECT ──────────────────────────────────────────────────────────
 *
 * The ACTUAL host-owned continuation boundary is
 * `ensureInitialSchedulingOwner()` in session-host.ts. It is reached in
 * production through `feedTaskWorkLedgerRuntimeRound()` — the runtime's own
 * round feed — and it commits the continuation through
 * `binding.coordinator.selectItem(target, { runtimeOwnedScheduling: true })`.
 *
 * The reviewed repair added a DEFERRED CONTINUATION RE-DRIVE here: when the
 * continuation's `selectItem` is refused with `commit_failed` AND
 * `coordinator.needsReconciliation()` is true, the continuation is
 * RE-DRIVEN through its existing authority.
 *
 * The defect: the re-drive is reached only when the coordinator's OWN
 * bounded automatic recovery has ALREADY failed inside that same call. By
 * then the automatic budget for the ambiguity episode is spent, so the
 * re-drive hits the SAME exhausted budget and is refused again — and the
 * ONE-permitted-attempt discipline (`state.continuationAttempted`) means
 * the boundary is never attempted again. The continuation therefore never
 * takes ownership, and the outstanding work stays stranded.
 *
 * DIRECT COORDINATOR INVOCATION IS INSUFFICIENT for this witness: the
 * witness drives the real session-host boundary through the real round
 * feed and observes the real committed ownership.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import {
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	observeTaskWorkLedgerControlPlaneExhaustion,
	openTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore, TWLSnapshotError } from "../task-work-ledger/snapshot-store"

let sessionsDir: string
let workspace: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-prc01-r4-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-prc01-r4-ws-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspace, { recursive: true, force: true })
})

/**
 * The production durable sidecar with a controllable fault seam.
 *
 * `lose_ack` — the candidate DID land on the disk but the acknowledgement
 * was lost. The continuation's `selectItem` therefore fails with
 * `commit_failed` and the coordinator enters AMBIGUITY.
 */
class FaultStore extends SidecarTWLSnapshotStore {
	private armedWrites = 0

	constructor(dir: string) {
		super(dir)
	}

	armLoseAck(times = 1): void {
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
		// The candidate DID land; only the acknowledgement was lost.
		super.write(snapshot)
		throw new TWLSnapshotError(`cannot commit sidecar (Error: EIO: i/o error, read)`, "write_failed")
	}
}

const SESSION_ID = "prc01-r4-session"

/**
 * The ledger's own operator opt-in.
 *
 * `openTaskWorkLedgerBinding()` opens nothing unless the ledger is enabled,
 * and the enablement is read from the environment at OPEN time. The witness
 * enables it for the duration of the suite, which is what lets the REAL
 * session-host boundary be reached.
 */
const previousLedgerOverride = process.env.CLINEMM_TASK_WORK_LEDGER

beforeEach(() => {
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	if (previousLedgerOverride === undefined) {
		delete process.env.CLINEMM_TASK_WORK_LEDGER
	} else {
		process.env.CLINEMM_TASK_WORK_LEDGER = previousLedgerOverride
	}
})

async function openBinding(store: SidecarTWLSnapshotStore) {
	return openTaskWorkLedgerBinding({
		sessionId: SESSION_ID,
		taskId: "prc01-r4-task",
		objective: "qualify the correction",
		completionCondition: null,
		items: [{ itemId: "child-a", title: "obligation A" }],
		roundLimit: 8,
		sessionsDir,
		store,
		verificationDeps: defaultVerificationDeps([workspace]),
	})
}

describe("W1 R4 RED — the host-owned continuation must actually take ownership after recovery", () => {
	it("RED: the existing continuation is NOT re-driven and never takes ownership", async () => {
		const store = new FaultStore(sessionsDir)
		const openedBinding = await openBinding(store)
		if (openedBinding === null) {
			throw new Error("the ledger binding was not opened")
		}
		const binding = openedBinding
		try {
			// The quantum is ownerless: no item has been selected yet, so the
			// host-owned continuation boundary is OPEN.
			expect(binding.coordinator.model().activeItemId).toBeNull()

			// ── FAIL THE CONTINUATION'S LEDGER PERSISTENCE ─────────────────
			//
			// The continuation's `selectItem` lands on the disk but its
			// acknowledgement is lost, so the coordinator enters AMBIGUITY.
			store.armLoseAck()

			// ── EXERCISE THE ACTUAL SESSION-HOST CONTINUATION BOUNDARY ───
			//
			// The production round feed is what reaches
			// `ensureInitialSchedulingOwner()`. The bounded grace is three
			// ordinary turns, so the boundary is acted on from the fourth
			// observation onward.
			for (let turn = 1; turn <= 6; turn++) {
				await feedTaskWorkLedgerRuntimeRound(SESSION_ID, turn, `run-${turn}`)
			}

			// ── REMOVE THE FAULT ───────────────────────────────────────────
			store.clear()

			// ── THE DEFECT ─────────────────────────────────────────────────
			//
			// The continuation did NOT take ownership: the durable state is
			// still ambiguous and the quantum is still ownerless. The
			// existing continuation was never actually re-driven — the
			// re-drive hit the already-exhausted automatic budget and was
			// refused, and the ONE-permitted-attempt discipline means the
			// boundary is never attempted again.
			const exhaustion = observeTaskWorkLedgerControlPlaneExhaustion(SESSION_ID)
			expect(exhaustion?.activeItemId).toBe("child-a")
			expect(binding.coordinator.needsReconciliation()).toBe(false)
		} finally {
			disposeTaskWorkLedgerBinding(SESSION_ID)
		}
	})
})
