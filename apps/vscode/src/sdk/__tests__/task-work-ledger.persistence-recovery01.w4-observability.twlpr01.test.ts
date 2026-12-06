/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01 (W4) — the recovery observability
 * witnesses.
 *
 * They prove that the EXISTING Flight Recorder and the EXISTING task-status
 * presentation can establish every fact the ACT requires:
 *
 *   - failure classification;
 *   - task/session identity;
 *   - attempted operation identity, where available;
 *   - last known authoritative revision;
 *   - reconciliation result;
 *   - operation outcome;
 *   - retry disposition;
 *   - continuation re-drive outcome.
 *
 * NO separate telemetry store is introduced: the assertions read the EXISTING
 * consolidated Flight Recorder's records.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	getCompletionIncidentRecords,
	isCompletionIncidentFlightRecorderEnabled,
	resetCompletionIncidentRecorderBounds,
	setCompletionIncidentFlightRecorderEnabled,
} from "../../shared/completion-incident-flight-recorder"
import type { TWLRecoveryObservation } from "../task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import { SidecarTWLSnapshotStore, TWLSnapshotError } from "../task-work-ledger/snapshot-store"

let sessionsDir: string
let workspace: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-pr01-w4-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-pr01-w4-ws-"))
	setCompletionIncidentFlightRecorderEnabled(true)
	resetCompletionIncidentRecorderBounds()
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspace, { recursive: true, force: true })
	setCompletionIncidentFlightRecorderEnabled(false)
})

/** The production durable sidecar with a controllable write fault. */
class FaultStore extends SidecarTWLSnapshotStore {
	private armedWrites = 0

	armFault(times = 1): void {
		this.armedWrites = times
	}

	clearFault(): void {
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

async function openLedger(store: SidecarTWLSnapshotStore) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "pr01-w4-session",
		taskId: "pr01-w4-task",
		objective: "observe the recovery",
		completionCondition: null,
		roundLimit: 8,
		items: [],
		kernelPath: resolveTaskWorkLedgerKernelPath(),
		store,
		verificationDeps: defaultVerificationDeps([workspace]),
	})
}

describe("W4 — recovery observability through the existing authorities", () => {
	it("W4-A: the recovery observer reports every fact the ACT requires", async () => {
		expect(isCompletionIncidentFlightRecorderEnabled()).toBe(true)
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		const observed: TWLRecoveryObservation[] = []
		ledger.setRecoveryObserver((observation) => {
			observed.push(observation)
		})
		try {
			await ledger.selectItem("root")
			store.armFault()
			const failed = await ledger.recordRound("root", "round-obs")
			expect(failed.kind).toBe("commit_failed")

			// The recovery runs on the NEXT mutation.
			store.clearFault()
			await ledger.recordRound("root", "round-obs-2")

			// The observer saw the ESTABLISHED outcome exactly once.
			expect(observed.length).toBe(1)
			const observation = observed[0]
			// Failure classification.
			expect(observation.failureCause).toContain("ENOSPC")
			expect(observation.outcome).toBe("not_applied")
			// Task/session identity.
			expect(observation.sessionId).toBe("pr01-w4-session")
			expect(observation.taskId).toBe("pr01-w4-task")
			// Attempted operation identity.
			expect(observation.operation).toBe("record_round")
			// Last known authoritative revision.
			expect(typeof observation.committedRevision).toBe("number")
			expect(observation.committedRevision).toBeGreaterThan(0)
			// Reconciliation result.
			expect(observation.reconciliationResult).toBe("candidate_absent")
			// Operation outcome.
			expect(observation.operationOutcome).toBe("not_applied_may_be_redriven")
			// Retry disposition.
			//
			// ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W2.15):
			// the retry disposition is emitted only AFTER the ACTUAL retry
			// outcome is established. The reconciliation has PROVEN that the
			// candidate did not land, so the owed ledger mutation may be
			// re-driven — but the observation is emitted at that moment, so
			// it cannot yet claim that a re-drive happened.
			//
			// The predecessor claimed "ledger_mutation_redriven" HERE, which
			// asserted a re-drive that had not happened and might never
			// happen: a recovery claim the host had not established.
			expect(observation.retryDisposition).toBe("ledger_mutation_owed_replayable_not_yet_redriven")
		} finally {
			ledger.dispose()
		}
	})

	it("W4-B: the truthful IN-MEMORY status is exposed while storage is unavailable, with no false durability claim", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store)
		try {
			await ledger.selectItem("root")
			store.armFault(1000)
			await ledger.recordRound("root", "round-unavailable")

			const status = ledger.recoveryStatus()
			// The classification is truthful and in-memory.
			expect(status.ambiguous).toBe(true)
			expect(status.outcome).toBe("unresolved")
			expect(status.cause).toContain("ENOSPC")
			expect(status.operation).toBe("record_round")
			// NOTHING claims the telemetry was durably persisted: the
			// Flight Recorder holds no recovery record yet, because the
			// outcome has not been ESTABLISHED.
			expect(recoveryRecords().length).toBe(0)
		} finally {
			ledger.dispose()
		}
	})
})

/** The records the EXISTING consolidated Flight Recorder holds. */
function recoveryRecords() {
	return getCompletionIncidentRecords().filter((record) => record.outcome.startsWith("twl_persistence_recovery:"))
}
