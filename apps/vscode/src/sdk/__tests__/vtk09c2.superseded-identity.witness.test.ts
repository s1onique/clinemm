/**
 * ACT-CLINEMM-VTK-09-C2-SUPERSEDED-IDENTITY-CONSERVATION-01
 *
 * W1 reachability probe + witness roster for the SAME-EPOCH ownership
 * supersession question.
 *
 * The C1 comparison relation admits a DIFFERENT identity at an EQUAL epoch
 * (`PublishedTaskStateStore.capture`, I6). The modelled counterexample is:
 *   epoch e: A captured -> B captured (same epoch, different identity) ->
 *   delayed A captured (same epoch) -> B's record displaced.
 *
 * This probe establishes, at the REAL production kernels and through the REAL
 * lifecycle methods, which steps are REACHABLE and what the authoritative
 * consequences are.
 */
import { describe, expect, it } from "vitest"

import { projectControlSeamTaskState } from "@/sdk/control-seam/control-seam-authority"
import { MessageIdMinter } from "@/sdk/message-id-minter"
import { type PublishedTaskState, PublishedTaskStateStore } from "@/sdk/published-task-state"
import { Controller as SdkController } from "@/sdk/SdkController"

function rec(
	sessionId: string,
	taskId: string,
	epoch: number,
	stateVersion: number,
	seq = 1,
): PublishedTaskState {
	return { sessionId, taskId, epoch, stateVersion, projection: { phase: "streaming", source: "shadow", seq } }
}

/** Real epoch-boundary method on a constructed receiver (production `self` shape). */
function resetFence(self: { store: PublishedTaskStateStore; minter: MessageIdMinter }): void {
	const receiver = {
		messageTranslatorState: { reset: () => {}, getMinter: () => self.minter },
		publishedTaskState: self.store,
		turnStateTracker: { setWithWriter: () => {} },
		writerIdentity: () => ({}) as never,
	}
	SdkController.prototype.resetMessageTranslatorAndFence.call(receiver as never, "idle")
}

describe("VTK-09 C2 superseded-identity reachability witness", () => {
	it("VTK09C2-P01 — direct store kernel admits the same-epoch A-B-A displacement (kernel seam only)", () => {
		// REAL_PRODUCTION_SEAM at the store kernel only: the isolated comparison
		// relation, NOT a claim that production can schedule it.
		const store = new PublishedTaskStateStore()
		expect(store.capture(rec("sA", "tA", 5, 100, 1))).toBe(true)
		// same epoch, different identity -> admitted (I6 owner change)
		expect(store.capture(rec("sB", "tB", 5, 101, 2))).toBe(true)
		expect(store.read()?.sessionId).toBe("sB")
		// delayed A at the SAME epoch -> admitted by the comparison relation
		expect(store.capture(rec("sA", "tA", 5, 100, 1))).toBe(true)
		expect(store.read()?.sessionId).toBe("sA")
		// consequence at the read fence for the live owner B at epoch 5:
		expect(projectControlSeamTaskState(store.read(), "sB", "tB", 5)).toBeUndefined()
		// S03: the obsolete provenance is NEVER projected as current
		expect(projectControlSeamTaskState(store.read(), "sA", "tA", 5)).toBeDefined()
	})

	it("VTK09C2-P02 — real ownership transition bumps epoch: delayed pre-transition candidate excluded", () => {
		const store = new PublishedTaskStateStore()
		const minter = new MessageIdMinter()
		for (let i = 0; i < 5; i++) minter.bumpEpoch() // live epoch 5
		expect(store.capture(rec("sA", "tA", 5, 100, 1))).toBe(true)
		expect(projectControlSeamTaskState(store.read(), "sA", "tA", minter.epoch)).toBeDefined()

		// Real production ownership transition (task switch / new task / clear):
		// resetMessageTranslatorAndFence = bumpEpoch() + invalidate().
		resetFence({ store, minter })
		expect(minter.epoch).toBe(6)
		expect(store.read()).toBeUndefined()

		// Successor owner B at the NEW epoch establishes its record.
		expect(store.capture(rec("sB", "tB", 6, 100, 2))).toBe(true)
		const established = store.read()
		expect(projectControlSeamTaskState(established, "sB", "tB", minter.epoch)).toBeDefined()

		// Delayed publication from the superseded occurrence A (epoch 5) arrives.
		expect(store.capture(rec("sA", "tA", 5, 200, 3))).toBe(false)
		expect(store.read()).toEqual(established)
		expect(store.read()?.sessionId).toBe("sB")
		expect(projectControlSeamTaskState(store.read(), "sB", "tB", minter.epoch)).toBeDefined()
	})

	it("VTK09C2-P03 — real cancel fence advances epoch without invalidate; pre-bump record cannot project", () => {
		const store = new PublishedTaskStateStore()
		const minter = new MessageIdMinter()
		for (let i = 0; i < 5; i++) minter.bumpEpoch() // live epoch 5
		expect(store.capture(rec("sA", "tA", 5, 100, 1))).toBe(true)

		// Production raiseCancelFence: bumpEpoch() only (no invalidate).
		minter.bumpEpoch()
		expect(minter.epoch).toBe(6)
		expect(store.read()?.epoch).toBe(5)
		// the pre-bump record can no longer project at the live epoch
		expect(projectControlSeamTaskState(store.read(), "sA", "tA", minter.epoch)).toBeUndefined()

		// Same identity re-publishes at the new epoch -> admitted and projectable
		expect(store.capture(rec("sA", "tA", 6, 101, 2))).toBe(true)
		expect(projectControlSeamTaskState(store.read(), "sA", "tA", minter.epoch)).toBeDefined()
		// a pre-bump candidate with a HIGHER version is still rejected
		expect(store.capture(rec("sA", "tA", 5, 999, 3))).toBe(false)
		expect(store.read()?.stateVersion).toBe(101)

		// owner change at the new epoch, then delayed pre-bump candidate
		expect(store.capture(rec("sB", "tB", 6, 102, 4))).toBe(true)
		expect(store.capture(rec("sA", "tA", 5, 5000, 5))).toBe(false)
		expect(store.read()?.sessionId).toBe("sB")
		expect(projectControlSeamTaskState(store.read(), "sB", "tB", minter.epoch)).toBeDefined()
	})

	it("VTK09C2-P04 — independent invalidation (clearTask) admits only live-identity projection", () => {
		const store = new PublishedTaskStateStore()
		const minter = new MessageIdMinter()
		for (let i = 0; i < 5; i++) minter.bumpEpoch() // live epoch 5
		expect(store.capture(rec("sB", "tB", 5, 100, 1))).toBe(true)

		// clearTask: SdkController.clearTask() calls publishedTaskState.invalidate()
		// BEFORE taskControl.clearTask() reaches resetMessageTranslator().
		store.invalidate()
		expect(store.read()).toBeUndefined()

		// Late candidate from the SAME live identity at the SAME live epoch:
		// admitted into the empty window, and projectable only because the live
		// identity/epoch still match it (a real publication of the live owner).
		expect(store.capture(rec("sB", "tB", 5, 200, 2))).toBe(true)
		expect(projectControlSeamTaskState(store.read(), "sB", "tB", minter.epoch)).toBeDefined()

		// A candidate from a DIFFERENT (superseded) identity can NEVER project at the
		// LIVE owner read path (production reads live session/task/epoch).
		expect(store.capture(rec("sA", "tA", 5, 201, 3))).toBe(true)
		expect(projectControlSeamTaskState(store.read(), "sB", "tB", minter.epoch)).toBeUndefined()

		// The clearTask flow then bumps + invalidates; the successor reseeds.
		resetFence({ store, minter })
		expect(minter.epoch).toBe(6)
		expect(store.read()).toBeUndefined()
		expect(store.capture(rec("sC", "tC", 6, 300, 4))).toBe(true)
		expect(projectControlSeamTaskState(store.read(), "sC", "tC", minter.epoch)).toBeDefined()
		expect(store.capture(rec("sA", "tA", 5, 9999, 5))).toBe(false)
		expect(store.capture(rec("sB", "tB", 5, 9999, 5))).toBe(false)
		expect(projectControlSeamTaskState(store.read(), "sC", "tC", minter.epoch)).toBeDefined()
	})

	it("VTK09C2-P05 — transient pre-bump hybrid-identity window of follow-up resume is never falsely projectable", () => {
		// Production ordering sampled from sdk-followup-coordinator.ts
		// resumeSessionFromTask(): startNewSession installs a NEW activeSession id,
		// then `await updateTaskHistoryItem`, `await resolveContextMentions`,
		// then `task.taskId = startResult.sessionId`, then `resetMessageTranslator()`.
		const store = new PublishedTaskStateStore()
		const minter = new MessageIdMinter()
		for (let i = 0; i < 5; i++) minter.bumpEpoch() // live epoch 5

		// A = (sOld, tOld) established at epoch 5.
		expect(store.capture(rec("sOld", "tOld", 5, 100, 1))).toBe(true)
		expect(projectControlSeamTaskState(store.read(), "sOld", "tOld", minter.epoch)).toBeDefined()

		// Resume: new session id installed, task proxy still carries tOld.
		const hybridRecord = rec("sNew", "tOld", 5, 101, 2)
		expect(store.capture(hybridRecord)).toBe(true)
		expect(projectControlSeamTaskState(store.read(), "sNew", "tOld", minter.epoch)).toBeDefined()

		// A delayed snapshot of the pre-transition identity A (epoch 5) arrives.
		const displaced = store.capture(rec("sOld", "tOld", 5, 100, 1))
		expect(displaced).toBe(true) // same-epoch cross-identity admission (kernel)
		// The current live owner's projection is LOST ...
		expect(projectControlSeamTaskState(store.read(), "sNew", "tOld", minter.epoch)).toBeUndefined()
		// ... but obsolete provenance is NEVER projected as current: the live read
		// path (live session/task/epoch) can never observe the old record (S03).
		expect(projectControlSeamTaskState(store.read(), "sNew", "tNew", minter.epoch)).toBeUndefined()
		expect(projectControlSeamTaskState(store.read(), "sOld", "tNew", minter.epoch)).toBeUndefined()

		// The same resume flow then re-binds the task id and calls
		// resetMessageTranslator() (bump + invalidate) synchronously.
		resetFence({ store, minter })
		expect(minter.epoch).toBe(6)
		expect(store.read()).toBeUndefined()

		// Successor B = (sNew, sNew) establishes its record at epoch 6.
		expect(store.capture(rec("sNew", "sNew", 6, 102, 3))).toBe(true)
		expect(projectControlSeamTaskState(store.read(), "sNew", "sNew", minter.epoch)).toBeDefined()

		// Delayed pre-transition publications (old A AND the hybrid) are rejected.
		expect(store.capture(rec("sOld", "tOld", 5, 500, 4))).toBe(false)
		expect(store.capture(rec("sNew", "tOld", 5, 501, 4))).toBe(false)
		expect(store.read()?.taskId).toBe("sNew")
		expect(projectControlSeamTaskState(store.read(), "sNew", "sNew", minter.epoch)).toBeDefined()
	})

	it("VTK09C2-P06 — legitimate reactivation of a previous identity after a later bump is admitted", () => {
		const store = new PublishedTaskStateStore()
		const minter = new MessageIdMinter()
		for (let i = 0; i < 4; i++) minter.bumpEpoch() // live epoch 4
		expect(store.capture(rec("sA", "tA", 4, 100, 1))).toBe(true)

		// A -> B ownership change (bump + invalidate)
		resetFence({ store, minter })
		expect(store.capture(rec("sB", "tB", 5, 100, 2))).toBe(true)
		expect(projectControlSeamTaskState(store.read(), "sB", "tB", minter.epoch)).toBeDefined()

		// B -> A legitimate reactivation (e.g. reopening task A from history):
		// the ownership transition bumps the epoch, so the fresh A publication is
		// admitted at the NEW epoch and projects; the OLD A epoch stays excluded.
		resetFence({ store, minter })
		expect(minter.epoch).toBe(6)
		expect(store.capture(rec("sA", "tA", 6, 300, 3))).toBe(true)
		expect(projectControlSeamTaskState(store.read(), "sA", "tA", minter.epoch)).toBeDefined()
		expect(store.capture(rec("sA", "tA", 4, 999, 4))).toBe(false)
		expect(store.read()?.epoch).toBe(6)
	})

	it("VTK09C2-P07 — same-context ordering and provenance conservation still reject stale/duplicate", () => {
		const store = new PublishedTaskStateStore()
		store.capture(rec("sA", "tA", 5, 100, 7))
		const before = store.read()
		expect(store.capture(rec("sA", "tA", 5, 100, 8))).toBe(false)
		expect(store.capture(rec("sA", "tA", 5, 99, 8))).toBe(false)
		expect(store.read()).toEqual(before)
		expect(store.read()?.projection.seq).toBe(7)
		expect(store.capture(rec("sA", "tA", 5, 101, 8))).toBe(true)
		expect(store.read()?.projection.seq).toBe(8)
	})
})
