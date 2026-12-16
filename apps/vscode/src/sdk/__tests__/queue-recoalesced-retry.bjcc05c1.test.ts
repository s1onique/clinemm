/**
 * ACT-CLINEMM-BJCC-05-C1 — Q3.1_RECOALESCED_RETRY.
 *
 * THE SHAPE UNDER TEST
 * --------------------
 *   [A,B,C] coalesced -> rejected dispatch -> requeue -> D arrives
 *     -> further coalescence -> successful delivery
 *
 * Every step is the REAL `PendingPromptService` boundary the production queue
 * consumer uses: `enqueue`, `shiftCoalescedTerminalWakes`, `requeueFront`. No
 * test-owned queue and no re-implementation of the merge rule.
 *
 * THE QUESTION. When an ALREADY-COALESCED entry is merged a second time, are
 * the ORIGINAL queue-entry identities conserved?
 *
 * `shiftCoalescedTerminalWakes` seeds its batch provenance with
 * `[entry.id]` — the AGGREGATE entry's id. After a rejected dispatch the
 * aggregate entry is requeued and merged again, so the seed is the aggregate id
 * rather than the original `coalescedPromptIds`. If that is what happens, A, B
 * and C stop being individually identifiable: only "the aggregate" and D remain.
 *
 * Payload conservation is a SEPARATE property: prompts are concatenated
 * VERBATIM, so every payload should survive even when the identity set does
 * not. Both are asserted so the two cannot be confused.
 */
import { describe, expect, it } from "vitest"

import {
	type PendingPromptQueueState,
	PendingPromptService,
} from "../../../../../sdk/packages/core/src/runtime/turn-queue/pending-prompt-service"

const service = new PendingPromptService()

function state(): PendingPromptQueueState {
	return { pendingPrompts: [] }
}

/** Every identity in the queue, in order — the authoritative observation. */
function queueIds(queue: PendingPromptQueueState): string[] {
	return queue.pendingPrompts.map((entry) => entry.id)
}

function wakePrompt(jobId: string, payload: string): string {
	return [`[background terminal]`, `Job: ${jobId}`, `state: exited (0)`, `payload: ${payload}`].join("\n")
}

function enqueueWake(queue: PendingPromptQueueState, jobId: string, payload: string): string {
	service.enqueue(queue, { prompt: wakePrompt(jobId, payload), delivery: "queue", jobId })
	const stored = queue.pendingPrompts.find((entry) => entry.prompt === wakePrompt(jobId, payload))
	if (stored === undefined) {
		throw new Error(`enqueue did not land ${jobId}`)
	}
	return stored.id
}

describe("ACT-CLINEMM-BJCC-05-C1 Q3.1 — re-coalesced retry", () => {
	it("conserves all four original queue-entry identities and every payload", () => {
		const queue = state()

		// 1. [A,B,C] queued while one provider request is in flight.
		const idA = enqueueWake(queue, "cmd_a", "alpha-payload")
		const idB = enqueueWake(queue, "cmd_b", "beta-payload")
		const idC = enqueueWake(queue, "cmd_c", "gamma-payload")
		expect(queueIds(queue)).toEqual([idA, idB, idC])

		// 2. First coalescence at the delivery boundary.
		const first = service.shiftCoalescedTerminalWakes(queue)
		expect(first.entry).toBeDefined()
		const firstEntry = first.entry as NonNullable<typeof first.entry>
		expect(firstEntry.coalescedPromptIds).toEqual([idA, idB, idC])
		expect(queue.pendingPrompts).toHaveLength(0)

		// 3. The dispatch is REJECTED, so the aggregate entry is requeued at the
		//    front with its batch provenance intact.
		service.requeueFront(queue, firstEntry)
		expect(queueIds(queue)).toEqual([firstEntry.id])
		expect(queue.pendingPrompts[0]?.coalescedPromptIds).toEqual([idA, idB, idC])

		// 4. D arrives behind the requeued aggregate.
		const idD = enqueueWake(queue, "cmd_d", "delta-payload")
		expect(queueIds(queue)).toEqual([firstEntry.id, idD])

		// 5. Further coalescence.
		const second = service.shiftCoalescedTerminalWakes(queue)
		expect(second.entry).toBeDefined()
		const delivered = second.entry as NonNullable<typeof second.entry>
		expect(queue.pendingPrompts).toHaveLength(0)

		// PAYLOAD CONSERVATION: every payload survives verbatim.
		for (const payload of ["alpha-payload", "beta-payload", "gamma-payload", "delta-payload"]) {
			expect(delivered.prompt).toContain(payload)
		}

		// IDENTITY CONSERVATION: all FOUR original queue-entry identities, in
		// order, and the aggregate identity is NOT substituted for them.
		expect(delivered.coalescedPromptIds).toEqual([idA, idB, idC, idD])

		// 6. Successful delivery. The aggregate entry reuses the FIRST entry's
		//    identity (the merge spreads the shifted entry), so `idA` is
		//    legitimately part of the conserved set — it is not an extra
		//    identity and it does not stand in for B or C.
		expect(firstEntry.id).toBe(idA)
		expect(delivered.coalescedPromptIds).toEqual([idA, idB, idC, idD])
		expect(new Set(delivered.coalescedPromptIds).size).toBe(4)
	})
})
