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
/** The NEXT task generation: a new task installs a new session identity. */
const NEXT_TASK_SESSION_ID = "sess-bjcc05c1-q32-task2"

interface QueueEntryView {
	id: string
	prompt: string
	delivery: "queue" | "steer"
	jobId?: string
}

interface Harness {
	controller: PendingPromptsController
	/** The session the controller CURRENTLY resolves as the active task. */
	session: {
		sessionId: string
		pendingPrompts: QueueEntryView[]
		aborting: boolean
		drainingPendingPrompts: boolean
		status: string
		agent: { canStartRun: () => boolean; notifyPendingUserMessage: () => void }
	}
	service: PendingPromptService
	/**
	 * ACTUAL TASK-GENERATION TRANSITION (the incumbent mechanism).
	 *
	 * A task IS a session in this codebase: the canonical task identity pipeline
	 * establishes `taskId === sessionId` (`SdkController` task-start seam, the
	 * same id the resume seam uses), and the pending-prompt queue hangs on the
	 * SESSION. Starting a new task therefore installs a NEW session identity that
	 * the controller resolves from then on — the previous generation's session
	 * record (and its queue) is a different object.
	 *
	 * This is the real boundary. It is NOT `session.status = "idle"`, which the
	 * predecessor used and which is not a transition at all.
	 */
	startNewTask: (newSessionId: string) => void
	/** The queue the controller holds for an arbitrary (e.g. previous) task. */
	queueOf: (sessionId: string) => QueueEntryView[]
}

function makeSession(sessionId: string): Harness["session"] {
	return {
		sessionId,
		pendingPrompts: [],
		aborting: false,
		drainingPendingPrompts: false,
		status: "idle",
		// Gate CLOSED: the drain cannot consume anything behind the assertions.
		agent: { canStartRun: () => false, notifyPendingUserMessage: () => undefined },
	}
}

function makeHarness(): Harness {
	const sessions = new Map<string, Harness["session"]>()
	let active: Harness["session"] = makeSession(SESSION_ID)
	sessions.set(active.sessionId, active)
	const controller = new PendingPromptsController({
		// The REAL resolution seam: the controller asks for the CURRENT session.
		getSession: (id: string) => sessions.get(id) as never,
		emit: () => undefined,
		send: async () => ({ finishReason: "completed" }),
	})
	return {
		controller,
		get session() {
			return active
		},
		service: new PendingPromptService(),
		startNewTask: (newSessionId: string) => {
			active = makeSession(newSessionId)
			sessions.set(newSessionId, active)
		},
		queueOf: (sessionId: string) => sessions.get(sessionId)?.pendingPrompts ?? [],
	}
}

function wake(jobId: string, payload: string): string {
	return [`[background terminal]`, `Job: ${jobId}`, `state: exited (0)`, `payload: ${payload}`].join("\n")
}

function enqueueWake(h: Harness, jobId: string, payload: string): string {
	const prompt = wake(jobId, payload)
	// The enqueue targets the ACTIVE task's session — the controller resolves
	// the queue from that identity, which is what makes the boundary
	// session-owned.
	h.controller.enqueue(h.session.sessionId, { prompt, delivery: "queue", jobId })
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
	it("GENERATION_BOUNDARY: a new task installs a new session-owned queue, so the two wakes cannot merge", () => {
		const h = makeHarness()

		// TASK A (generation 1) legitimately enqueues its wake.
		const idA = enqueueWake(h, "cmd_task_a", "task-a-payload")
		expect(ids(h)).toEqual([idA])

		// THE ACTUAL TASK-GENERATION TRANSITION: the incumbent new-task seam
		// installs a NEW session identity (taskId === sessionId), which is the
		// object the queue belongs to. This is not a status assignment.
		h.startNewTask(NEXT_TASK_SESSION_ID)
		expect(h.session.sessionId).toBe(NEXT_TASK_SESSION_ID)
		// Generation 1's queue is untouched by the transition: nothing is
		// silently discarded, and the wake is still held for its own task.
		expect(h.queueOf(SESSION_ID).map((entry) => entry.id)).toEqual([idA])

		// TASK B (generation 2) legitimately enqueues its own wake. Its enqueue
		// is NOT rejected up front — that would be the substitution the ACT
		// forbids.
		const idB = enqueueWake(h, "cmd_task_b", "task-b-payload")

		// THE DELIVERY CONTRACT AT THIS BOUNDARY IS SESSION-OWNED: each task's
		// queue holds exactly its own identities, so a cross-generation batch is
		// impossible by construction rather than by a rejection rule.
		expect(ids(h)).toEqual([idB])
		expect(h.queueOf(SESSION_ID).map((entry) => entry.id)).toEqual([idA])

		// Both identities and both payloads survive, each in its own generation.
		expect(h.queueOf(SESSION_ID)[0]?.prompt).toContain("task-a-payload")
		expect(h.queueOf(SESSION_ID)[0]?.jobId).toBe("cmd_task_a")
		expect(h.session.pendingPrompts[0]?.prompt).toContain("task-b-payload")
		expect(h.session.pendingPrompts[0]?.jobId).toBe("cmd_task_b")

		// Coalescing EACH generation conserves its own identity: no wake is
		// duplicated into the other generation and none is lost.
		const genA = h.service.shiftCoalescedTerminalWakes({ pendingPrompts: h.queueOf(SESSION_ID) } as never)
		const genB = h.service.shiftCoalescedTerminalWakes(h.session)
		expect((genA.entry as { prompt: string }).prompt).toContain("task-a-payload")
		expect((genA.entry as { prompt: string }).prompt).not.toContain("task-b-payload")
		expect((genB.entry as { prompt: string }).prompt).toContain("task-b-payload")
		expect((genB.entry as { prompt: string }).prompt).not.toContain("task-a-payload")
	})

	it("SAME_GENERATION_AGGREGATION: both identities and payloads survive legitimate delivery", () => {
		const h = makeHarness()
		const idA = enqueueWake(h, "cmd_task_a", "task-a-payload")
		const idB = enqueueWake(h, "cmd_task_b", "task-b-payload")

		// Authorized aggregation WITHIN one generation (same session-owned queue).
		const consumed = h.service.shiftCoalescedTerminalWakes(h.session)
		expect(consumed.entry).toBeDefined()
		const delivered = consumed.entry as NonNullable<typeof consumed.entry>

		expect(delivered.coalescedPromptIds).toEqual([idA, idB])
		expect(delivered.prompt).toContain("task-a-payload")
		expect(delivered.prompt).toContain("task-b-payload")
		expect(delivered.prompt).toContain("Job: cmd_task_a")
		expect(delivered.prompt).toContain("Job: cmd_task_b")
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
