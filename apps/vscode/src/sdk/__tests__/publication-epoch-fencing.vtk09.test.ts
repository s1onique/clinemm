/**
 * ACT-CLINEMM-VTK-09-EPOCH-PUBLICATION-FENCING-01
 *
 * Production-seam regression witness for the bounded repair in
 * `PublishedTaskStateStore.capture` (apps/vscode/src/sdk/published-task-state.ts).
 *
 * DEFECT (RED, pre-repair):
 *   The I5 epoch fence (`record.epoch < current.epoch` -> reject) was nested
 *   INSIDE the `if (sameIdentity)` block. A superseded identity's OLDER-epoch
 *   publication was therefore ACCEPTED and REPLACED the newer identity's
 *   fenced record — a stale-authority publication defect (F02/F04/F08).
 *
 * REPAIR (GREEN, post-repair):
 *   The epoch fence is hoisted OUT of the identity scope, so a lower epoch is
 *   rejected across ANY identity while:
 *     - a different-identity publication with a HIGHER epoch (owner change,
 *       I6) is still accepted;
 *     - same-identity ordering (I3/I5) is unchanged.
 *
 * The witness drives the REAL production kernel `PublishedTaskStateStore`
 * and the REAL production read fence `projectControlSeamTaskState`.
 */
import { describe, expect, it } from "vitest"

import { projectControlSeamTaskState } from "@/sdk/control-seam/control-seam-authority"
import { type PublishedTaskState, PublishedTaskStateStore } from "@/sdk/published-task-state"

function rec(
	sessionId: string,
	taskId: string,
	epoch: number,
	stateVersion: number,
	seq = 1,
): PublishedTaskState {
	return {
		sessionId,
		taskId,
		epoch,
		stateVersion,
		projection: { phase: "streaming", source: "shadow", seq },
	}
}

describe("VTK-09 — publication epoch fencing (PublishedTaskStateStore.capture)", () => {
	it("VTK09-F02: a superseded-identity OLDER-epoch publication is rejected and conserves the newer record", () => {
		const store = new PublishedTaskStateStore()
		// Newer valid publication (identity B, epoch 5).
		expect(store.capture(rec("sB", "tB", 5, 100))).toBe(true)

		// A late publication from a PREVIOUS owner (identity A, epoch 4) —
		// superseded context, otherwise acceptable shape.
		expect(store.capture(rec("sA", "tA", 4, 101))).toBe(false)

		// The newer context's fenced record is conserved (F08).
		const record = store.read()
		expect(record?.sessionId).toBe("sB")
		expect(record?.taskId).toBe("tB")
		expect(record?.epoch).toBe(5)
		expect(record?.stateVersion).toBe(100)
	})

	it("VTK09-F02 consequence: the current context's projection survives the stale delivery", () => {
		const store = new PublishedTaskStateStore()
		store.capture(rec("sB", "tB", 5, 100))
		expect(projectControlSeamTaskState(store.read(), "sB", "tB", 5)).toBeDefined()

		store.capture(rec("sA", "tA", 4, 101))

		const projected = projectControlSeamTaskState(store.read(), "sB", "tB", 5)
		expect(projected).toBeDefined()
		expect(projected?.phase).toBe("streaming")
		expect(projected?.epoch).toBe(5)
	})

	it("VTK09-F06 control: a different-identity HIGHER-epoch publication (owner change, I6) is still accepted", () => {
		const store = new PublishedTaskStateStore()
		expect(store.capture(rec("sA", "tA", 4, 100))).toBe(true)
		expect(store.capture(rec("sB", "tB", 5, 100))).toBe(true)
		expect(store.read()?.sessionId).toBe("sB")
		expect(store.read()?.epoch).toBe(5)
	})

	it("VTK09-F05 control: same-identity older-epoch and duplicate-stateVersion remain rejected", () => {
		const store = new PublishedTaskStateStore()
		store.capture(rec("sB", "tB", 5, 100))
		expect(store.capture(rec("sB", "tB", 4, 999))).toBe(false)
		expect(store.capture(rec("sB", "tB", 5, 100))).toBe(false)
		// legitimate successor within the same epoch still advances
		expect(store.capture(rec("sB", "tB", 5, 101))).toBe(true)
	})

	it("VTK09-F01 control: a permitted current-context publication is admitted (non-vacuity)", () => {
		const store = new PublishedTaskStateStore()
		expect(store.capture(rec("sB", "tB", 5, 100))).toBe(true)
		expect(store.read()?.stateVersion).toBe(100)
		const before = store.read()
		expect(store.capture(rec("sC", "tC", 6, 200))).toBe(true)
		expect(store.read()?.epoch).toBe(6)
		expect(store.read()?.stateVersion).toBe(200)
		expect(before?.epoch).toBe(5)
	})
})
