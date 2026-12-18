/**
 * ACT-CLINEMM-VTK-09-C1-PUBLICATION-FENCING-CANONICAL-QUALIFICATION-01
 *
 * Real-production-seam lifecycle / numeric witness roster for the publication
 * fencing authority `PublishedTaskStateStore` and read fence
 * `projectControlSeamTaskState`. Every case drives the REAL production code.
 */
import { describe, expect, it } from "vitest"

import { projectControlSeamTaskState } from "@/sdk/control-seam/control-seam-authority"
import { MessageIdMinter } from "@/sdk/message-id-minter"
import { Controller as SdkController } from "@/sdk/SdkController"
import { type PublishedTaskState, PublishedTaskStateStore } from "@/sdk/published-task-state"

function rec(
	sessionId: string,
	taskId: string,
	epoch: number,
	stateVersion: number,
	seq = 1,
): PublishedTaskState {
	return { sessionId, taskId, epoch, stateVersion, projection: { phase: "streaming", source: "shadow", seq } }
}

describe("VTK-09 C1 lifecycle witness", () => {
	it("VTK09C1-F01 — empty initialization and valid current/successor publication", () => {
		const store = new PublishedTaskStateStore()
		expect(store.read()).toBeUndefined()
		expect(store.capture(rec("sA", "tA", 4, 100))).toBe(true)
		expect(store.read()?.epoch).toBe(4)
		// legitimate successor (higher epoch, owner change)
		expect(store.capture(rec("sB", "tB", 5, 100))).toBe(true)
		expect(store.read()?.sessionId).toBe("sB")
	})

	it("VTK09C1-F02 — lower epoch rejected across identities and conserved", () => {
		const store = new PublishedTaskStateStore()
		store.capture(rec("sB", "tB", 5, 100))
		const before = store.read()
		expect(store.capture(rec("sA", "tA", 4, 999))).toBe(false)
		expect(store.read()).toBe(before)
		expect(store.read()?.sessionId).toBe("sB")
	})

	it("VTK09C1-F03 — a retired identity cannot reacquire authority by a higher sequence", () => {
		const store = new PublishedTaskStateStore()
		store.capture(rec("sB", "tB", 5, 100))
		expect(store.capture(rec("sA", "tA", 4, 100000))).toBe(false)
		expect(store.capture(rec("sA", "tA", 3, 100000))).toBe(false)
		expect(store.read()?.epoch).toBe(5)
	})

	it("VTK09C1-F04 — same-epoch identity change is admitted; same-scope ordering still rejects", () => {
		const store = new PublishedTaskStateStore()
		store.capture(rec("sA", "tA", 5, 100))
		// same epoch, different identity -> owner change admitted (production I6)
		expect(store.capture(rec("sB", "tB", 5, 50))).toBe(true)
		expect(store.read()?.sessionId).toBe("sB")
		// same identity, same epoch, lower version -> rejected
		expect(store.capture(rec("sB", "tB", 5, 49))).toBe(false)
	})

	it("VTK09C1-F05 — same-context ordering and exact duplicate rejection", () => {
		const store = new PublishedTaskStateStore()
		store.capture(rec("sB", "tB", 5, 100))
		expect(store.capture(rec("sB", "tB", 5, 100))).toBe(false)
		expect(store.capture(rec("sB", "tB", 5, 99))).toBe(false)
		expect(store.capture(rec("sB", "tB", 5, 101))).toBe(true)
	})

	it("VTK09C1-F06 — successor epoch admitted (owner change, I6)", () => {
		const store = new PublishedTaskStateStore()
		store.capture(rec("sA", "tA", 4, 100))
		expect(store.capture(rec("sB", "tB", 5, 100))).toBe(true)
		expect(store.read()?.epoch).toBe(5)
	})

	it("VTK09C1-F07 — invalidate/reseed empty window and late-candidate exclusion at the read fence", () => {
		const store = new PublishedTaskStateStore()
		const minter = new MessageIdMinter()
		for (let i = 0; i < 5; i++) minter.bumpEpoch() // live epoch 5
		store.capture(rec("sA", "tA", 5, 100))
		// Real epoch-boundary method: bump epoch + invalidate store.
		const self = {
			messageTranslatorState: { reset: () => {}, getMinter: () => minter },
			publishedTaskState: store,
			turnStateTracker: { setWithWriter: () => {} },
			writerIdentity: () => ({}) as never,
		}
		SdkController.prototype.resetMessageTranslatorAndFence.call(self as never, "idle")
		// empty window
		expect(store.read()).toBeUndefined()
		expect(minter.epoch).toBe(6)
		// a late candidate from the retired epoch is captured into the empty store
		expect(store.capture(rec("sA", "tA", 5, 200))).toBe(true)
		// ...but it is NOT projectable at the live epoch (6) because epoch 5 != 6
		expect(projectControlSeamTaskState(store.read(), "sA", "tA", minter.epoch)).toBeUndefined()
		// a legitimate successor at the live epoch IS projectable
		expect(store.capture(rec("sB", "tB", 6, 300))).toBe(true)
		expect(projectControlSeamTaskState(store.read(), "sB", "tB", minter.epoch)).toBeDefined()
	})

	it("VTK09C1-F08 — refusal conserves the record and its provenance exactly", () => {
		const store = new PublishedTaskStateStore()
		store.capture(rec("sB", "tB", 5, 100, 7))
		const before = store.read()
		expect(store.capture(rec("sA", "tA", 4, 101, 8))).toBe(false)
		expect(store.read()).toEqual(before)
		expect(store.read()?.projection.seq).toBe(7)
	})

	it("VTK09C1-F09 — read fence mismatch cannot yield a falsely current projection", () => {
		const store = new PublishedTaskStateStore()
		store.capture(rec("sB", "tB", 5, 100, 3))
		expect(projectControlSeamTaskState(store.read(), "sB", "tB", 5)).toBeDefined()
		expect(projectControlSeamTaskState(store.read(), "sA", "tB", 5)).toBeUndefined()
		expect(projectControlSeamTaskState(store.read(), "sB", "tA", 5)).toBeUndefined()
		expect(projectControlSeamTaskState(store.read(), "sB", "tB", 6)).toBeUndefined()
		expect(projectControlSeamTaskState(store.read(), "sB", "tB", 4)).toBeUndefined()
	})

	it("VTK09C1-F10 — numeric admission domain edges (NaN/Infinity/negative/fractional/unsafe)", () => {
		const store = new PublishedTaskStateStore()
		store.capture(rec("sB", "tB", 5, 100))
		const before = store.read()
		// malformed numeric values are REJECTED by the finite/non-negative guards
		expect(store.capture({ ...rec("sC", "tC", 9, 100), epoch: Number.NaN })).toBe(false)
		expect(store.capture({ ...rec("sC", "tC", 9, 100), epoch: Number.POSITIVE_INFINITY })).toBe(false)
		expect(store.capture({ ...rec("sC", "tC", -1, 100) })).toBe(false)
		expect(store.capture({ ...rec("sC", "tC", 9, Number.NaN) })).toBe(false)
		expect(store.capture({ ...rec("sC", "tC", 9, -5) })).toBe(false)
		expect(store.read()).toEqual(before)
		// fractional / unsafe-integer values ARE admitted by the guards (documented edge)
		expect(store.capture(rec("sC", "tC", 9.5, 100))).toBe(true)
		expect(store.capture(rec("sD", "tD", Number.MAX_SAFE_INTEGER + 2, 100))).toBe(true)
	})

	it("VTK09C1-F11 — bounded trace composition over {capture, epoch-boundary}", () => {
		// Trace [U, A]: bump clears; late candidate captured into empty window is not
		// projectable at the live epoch (epoch fence + read fence composition).
		const store = new PublishedTaskStateStore()
		const minter = new MessageIdMinter()
		for (let i = 0; i < 4; i++) minter.bumpEpoch() // epoch 4
		minter.bumpEpoch()
		store.invalidate() // U
		store.capture(rec("sA", "tA", 3, 99, 1)) // A
		expect(store.read()?.sessionId).toBe("sA")
		expect(projectControlSeamTaskState(store.read(), "sA", "tA", minter.epoch)).toBeUndefined()
		// Trace [B, U]: valid publication then boundary -> empty window
		const store2 = new PublishedTaskStateStore()
		store2.capture(rec("sB", "tB", 4, 100, 2))
		expect(projectControlSeamTaskState(store2.read(), "sB", "tB", 4)).toBeDefined()
		store2.invalidate()
		expect(store2.read()).toBeUndefined()
	})
})
