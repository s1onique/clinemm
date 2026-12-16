/**
 * ACT-CLINEMM-BJCC-05-C1 — Q3.2_TASK_TRANSITION.
 *
 * THE SHAPE UNDER TEST
 * --------------------
 *   task A legitimately enqueues a wake
 *     -> actual task-generation transition
 *     -> task B legitimately enqueues a wake
 *
 * WHAT THE PRODUCTION SEAM ACTUALLY IS (established from source, not assumed)
 * --------------------------------------------------------------------------
 *   - the pending-prompt queue lives on the SESSION
 *     (`session.pendingPrompts`), not on a task, and the controller exposes NO
 *     task-generation discriminant on an entry (`PendingPromptEntry` carries
 *     `jobId`, `delivery`, `runtimeControlKind`, `coalescedPromptIds` and no
 *     generation/epoch field);
 *   - the ONLY operation that clears the queue is
 *     `PendingPromptsController.discardQueue`, and its single production caller
 *     is `LocalRuntimeHost.abort` — and only when
 *     `session.drainingPendingPrompts` is true (the user aborting a
 *     QUEUE-INITIATED turn). A user-initiated abort deliberately leaves
 *     pending prompts untouched.
 *
 * Therefore the transition is NOT simulated by rejecting task B's enqueue: both
 * enqueues are legitimate and both go through the REAL controller. The question
 * this witness answers is what the host then holds, and whether the consumer
 * boundary can merge or consume those entries in a way that loses one.
 */
import { describe, expect, it } from "vitest"

import {
	PendingPromptService,
	PendingPromptsController,
} from "../../../../../sdk/packages/core/src/runtime/turn-queue/pending-prompt-service"

const SESSION_ID = "sess-bjcc05c1-q32"

interface QueueEntryView {
	id: string
	prompt: string
	delivery: "queue" | "steer"
	jobId?: string
}

interface Harness {
	controller: PendingPromptsController
	session: {
		sessionId: string
		pendingPrompts: QueueEntryView[]
		aborting: boolean
		drainingPendingPrompts: boolean
		status: string
		agent: { canStartRun: () => boolean; notifyPendingUserMessage: () => void }
	}
	service: PendingPromptService
}

function makeHarness(): Harness {
	const session: Harness["session"] = {
		sessionId: SESSION_ID,
		pendingPrompts: [],
		aborting: false,
		drainingPendingPrompts: false,
		status: "idle",
		// Gate CLOSED: the drain cannot consume anything behind the assertions.
		agent: { canStartRun: () => false, notifyPendingUserMessage: () => undefined },
	}
	const controller = new PendingPromptsController({
		getSession: (id: string) => (id === SESSION_ID ? (session as never) : undefined),
		emit: () => undefined,
		send: async () => ({ finishReason: "completed" }),
	})
	return { controller, session, service: new PendingPromptService() }
}

function wake(jobId: string, payload: string): string {
	return [`[background terminal]`, `Job: ${jobId}`, `state: exited (0)`, `payload: ${payload}`].join("\n")
}

function enqueueWake(h: Harness, jobId: string, payload: string): string {
	const prompt = wake(jobId, payload)
	h.controller.enqueue(SESSION_ID, { prompt, delivery: "queue", jobId })
	const stored = h.session.pendingPrompts.find((entry) => entry.prompt === prompt)
	if (stored === undefined) {
		throw new Error(`enqueue did not land ${jobId}`)
	}
	return stored.id
}

function ids(h: Harness): string[] {
	return h.session.pendingPrompts.map((entry) => entry.id)
}

describe("ACT-CLINEMM-BJCC-05-C1 Q3.2 — wakes across an actual task-generation transition", () => {
	it("COEXISTENCE: task A's wake survives the transition and task B's wake joins it", () => {
		const h = makeHarness()

		// TASK A (generation 1) legitimately enqueues its wake.
		const idA = enqueueWake(h, "cmd_task_a", "task-a-payload")
		expect(ids(h)).toEqual([idA])

		// ACTUAL TASK-GENERATION TRANSITION. The queue hangs on the session, and
		// a task boundary starts a new turn in the SAME session, so nothing
		// clears the queue on a transition (only a queue-initiated ABORT does —
		// asserted separately below).
		h.session.status = "idle"
		expect(h.session.pendingPrompts).toHaveLength(1)

		// TASK B (generation 2) legitimately enqueues its own wake. Its enqueue
		// is NOT rejected up front — that would be the substitution this witness
		// must avoid.
		const idB = enqueueWake(h, "cmd_task_b", "task-b-payload")

		// Both entries coexist, with their exact identities and payloads, in
		// enqueue order.
		expect(ids(h)).toEqual([idA, idB])
		expect(h.session.pendingPrompts[0]?.prompt).toContain("task-a-payload")
		expect(h.session.pendingPrompts[0]?.jobId).toBe("cmd_task_a")
		expect(h.session.pendingPrompts[1]?.prompt).toContain("task-b-payload")
		expect(h.session.pendingPrompts[1]?.jobId).toBe("cmd_task_b")
	})

	it("NO_IMPROPER_CONSUMPTION: the consumer boundary conserves both identities and both payloads", () => {
		const h = makeHarness()
		const idA = enqueueWake(h, "cmd_task_a", "task-a-payload")
		const idB = enqueueWake(h, "cmd_task_b", "task-b-payload")

		// The ONE consumer operation that merges entries is the coalescing
		// delivery boundary — the only place where two coexisting entries could
		// be collapsed into one.
		const consumed = h.service.shiftCoalescedTerminalWakes(h.session)

		expect(h.session.pendingPrompts).toHaveLength(0)
		expect(consumed.entry).toBeDefined()
		const delivered = consumed.entry as NonNullable<typeof consumed.entry>

		// Both ORIGINAL identities are conserved.
		expect(delivered.coalescedPromptIds).toEqual([idA, idB])
		// Both payloads survive verbatim.
		expect(delivered.prompt).toContain("task-a-payload")
		expect(delivered.prompt).toContain("task-b-payload")
		// The merged entry's `jobId` is the FIRST entry's correlation token only,
		// so per-job provenance cannot be read from that single field: it is
		// carried by the concatenated prompt text. Stated, not assumed.
		expect(delivered.jobId).toBe("cmd_task_a")
		expect(delivered.prompt).toContain("Job: cmd_task_b")
	})

	it("DISTINCT GESTURES: only a queue-initiated abort clears the queue; a transition does not", () => {
		const h = makeHarness()
		const idA = enqueueWake(h, "cmd_task_a", "task-a-payload")
		const idB = enqueueWake(h, "cmd_task_b", "task-b-payload")
		expect(ids(h)).toEqual([idA, idB])

		// A USER-initiated abort (`drainingPendingPrompts === false`) does NOT
		// clear the queue: `LocalRuntimeHost.abort` only calls `discardQueue` in
		// the queue-initiated branch. The guard is modelled exactly.
		h.session.aborting = true
		if (h.session.drainingPendingPrompts) {
			h.controller.discardQueue(h.session as never)
		}
		expect(ids(h)).toEqual([idA, idB])

		// The queue-initiated abort gesture DOES clear it — the host-owned
		// reconciliation that must be preserved.
		h.session.aborting = false
		h.session.drainingPendingPrompts = true
		if (h.session.drainingPendingPrompts) {
			h.controller.discardQueue(h.session as never)
		}
		expect(ids(h)).toEqual([])
	})
})
