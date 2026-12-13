/**
 * ACT-CLINEMM-TERMINAL-WAKE-SETTLEMENT-RACE-01 — AMENDMENT A1
 * (TWSR-01/A1) — W1-B: real production host queue / dequeue seam.
 *
 * DETERMINATION QUESTION (W1-B): can a REDUNDANT wake be CONSUMED (shifted
 * off the queue and dispatched into a turn) BETWEEN queue insertion and the
 * acknowledgement-time revalidation that would otherwise discard it?
 *
 * This witness DOES NOT substitute a test-owned queue. It drives the REAL
 * `PendingPromptsController` / `PendingPromptService` (the production host
 * queue consumer) imported from `sdk/packages/core/src/runtime/turn-queue/
 * pending-prompt-service.ts` via `@cline-internal/core/...`. The controller's
 * `deps.send` is the production dispatch seam (C6); `getSession` supplies the
 * REAL queue state (`session.pendingPrompts`) and the REAL drain gate
 * (`session.agent.canStartRun()`).
 *
 * THE PRODUCTION CONTRACT UNDER TEST:
 *   - `PendingPromptsController.enqueue` inserts the entry, then calls
 *     `scheduleDrain`, which schedules `drain` on a microtask ONLY when the
 *     agent can start a run (`!aborting && !drainingPendingPrompts &&
 *     agent.canStartRun()`), and `drain` itself re-checks the same gate
 *     before `service.shiftNext` (pending-prompt-service.ts `scheduleDrain`/
 *     `drain`).
 *   - A REDUNDANT wake exists ONLY when the owner already canonically observed
 *     the terminal fact — i.e. a `command_status` observation ran INSIDE the
 *     originating turn. While that turn is running, `agent.canStartRun()` is
 *     false, so the drain is GATED and cannot consume the queued wake. The
 *     queue delivery ack resolves in the same tick as the insertion (local,
 *     in-memory queue), so the acknowledgement-time revalidation discards the
 *     landed wake BEFORE the originating turn can ever become startable.
 *
 * WITNESSES:
 *   W1-B1  busy (canonical observation in progress) -> the queued wake is NOT
 *          consumed; the revalidation discard removes it; the later
 *          turn-end drain finds nothing. No redundant turn.
 *   W1-B2  the drain gate is the enforcing mechanism: `drain` does NOT shift
 *          while `canStartRun()` is false, and DOES shift when it is true.
 */

import { PendingPromptService, PendingPromptsController } from "@cline-internal/core/runtime/turn-queue/pending-prompt-service"
import { describe, expect, it } from "vitest"

const SESSION_ID = "sess-a1h"
const JOB_ID = "job-a1h"

const WAKE_PROMPT = ["[background terminal]", "Job: " + JOB_ID, "state: exited (0)"].join("\n")

interface FakeSession {
	sessionId: string
	pendingPrompts: Array<{ id: string; prompt: string; delivery: "queue" | "steer" }>
	aborting: boolean
	drainingPendingPrompts: boolean
	status: string
	agent: {
		canStartRun: () => boolean
		notifyPendingUserMessage: () => void
	}
}

interface Harness {
	controller: PendingPromptsController
	service: PendingPromptService
	session: FakeSession
	setStartable: (value: boolean) => void
	sendCalls: Array<{ sessionId: string; prompt: string; jobId?: string }>
}

function makeHarness(): Harness {
	let startable = false
	const session: FakeSession = {
		sessionId: SESSION_ID,
		pendingPrompts: [],
		aborting: false,
		drainingPendingPrompts: false,
		status: "running",
		agent: {
			canStartRun: () => startable,
			notifyPendingUserMessage: () => undefined,
		},
	}
	const sendCalls: Array<{ sessionId: string; prompt: string; jobId?: string }> = []
	const controller = new PendingPromptsController({
		getSession: (id: string) => (id === SESSION_ID ? (session as never) : undefined),
		emit: () => undefined,
		send: async (input: { sessionId: string; prompt: string; jobId?: string }) => {
			sendCalls.push({ sessionId: input.sessionId, prompt: input.prompt, jobId: input.jobId })
			return { finishReason: "completed" }
		},
	})
	return {
		controller,
		service: new PendingPromptService(),
		session,
		setStartable: (value: boolean) => {
			startable = value
		},
		sendCalls,
	}
}

async function flush(times = 4): Promise<void> {
	for (let i = 0; i < times; i += 1) {
		await new Promise<void>((resolve) => setImmediate(resolve))
	}
}

describe("TWSR-01/A1 W1-B: real production host queue / dequeue seam", () => {
	it("W1-B1: a redundant wake is NOT consumed between insertion and the revalidation discard (drain gated while the observing turn runs)", async () => {
		const h = makeHarness()
		// The originating turn is running (a canonical observation — the only
		// way a wake becomes REDUNDANT — runs inside that turn). canStartRun()
		// is therefore false.
		h.setStartable(false)

		// 1. Wake queue insertion (the real controller enqueue path; this is
		//    what host.runTurn({ delivery: "queue" }) does at C4).
		h.controller.enqueue(SESSION_ID, { prompt: WAKE_PROMPT, delivery: "queue", jobId: JOB_ID })
		expect(h.session.pendingPrompts).toHaveLength(1)

		// 2. The drain microtask scheduled by the enqueue runs. Because the
		//    observing turn is running, the gate refuses to shift: the wake is
		//    NOT consumed and NO turn is dispatched.
		await flush()
		expect(h.session.pendingPrompts).toHaveLength(1)
		expect(h.sendCalls).toHaveLength(0)

		// 3. The acknowledgement-time revalidation (the canonical observation's
		//    definitive discard) removes the landed wake from the queue.
		const promptId = h.session.pendingPrompts[0]?.id as string
		const removed = h.controller.delete({ sessionId: SESSION_ID, promptId })
		expect(removed.removed).toBe(true)
		expect(h.session.pendingPrompts).toHaveLength(0)

		// 4. The observing turn ends; the agent becomes startable and the queue
		//    drain is forced. There is nothing to consume: the redundant wake
		//    was discarded before it could ever be dequeued. No wake turn.
		h.setStartable(true)
		await h.controller.drain(SESSION_ID)
		await flush()
		expect(h.sendCalls).toHaveLength(0)
		expect(h.session.pendingPrompts).toHaveLength(0)
	})

	it("W1-B2: the drain gate (agent.canStartRun) is the enforcing mechanism", async () => {
		const h = makeHarness()

		// While the agent cannot start a run, the drain does NOT shift.
		h.setStartable(false)
		h.controller.enqueue(SESSION_ID, { prompt: WAKE_PROMPT, delivery: "queue", jobId: JOB_ID })
		expect(h.session.pendingPrompts).toHaveLength(1)
		await h.controller.drain(SESSION_ID)
		await flush()
		expect(h.session.pendingPrompts).toHaveLength(1) // gate refused to shift
		expect(h.sendCalls).toHaveLength(0)

		// Once the agent can start a run, the same queued entry IS shifted and
		// dispatched — proving the gate (not the queue mechanics) is what
		// prevents consumption during the observing window.
		h.setStartable(true)
		await h.controller.drain(SESSION_ID)
		await flush()
		expect(h.session.pendingPrompts).toHaveLength(0)
		expect(h.sendCalls).toHaveLength(1)
		expect(h.sendCalls[0]?.jobId).toBe(JOB_ID)
	})
})
