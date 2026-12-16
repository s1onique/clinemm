/**
 * ACT-CLINEMM-BJCC-05-C1 — Q2_QUEUE_MUTATION_AUTHORIZATION.
 *
 * WHAT IS DRIVEN (no substitution of the load-bearing seam)
 * --------------------------------------------------------
 *   - the REAL production queued-prompt cancellation handler
 *     (`core/controller/task/cancelQueuedPrompt.ts` → the
 *     `Controller.cancelQueuedPrompt` mutation boundary), invoked through the
 *     production method itself;
 *   - the REAL `PendingPromptsController` / `PendingPromptService` — the
 *     incumbent pending-prompt controller, with its own `enqueue`, `list` and
 *     `delete` semantics and its own drain gating.
 *
 * WHAT IS SUBSTITUTED (declared)
 * ------------------------------
 *   - the session object (`pendingPrompts` array + agent gate) — the same shape
 *     the incumbent TWSR-01/A1 host-queue witness uses, because a real
 *     `ActiveSession` needs a `ClineCore`;
 *   - `postStateToWebview` (a presentation side effect, not the mutation
 *     authority).
 *
 * THE QUESTION. Is the removal of a queue entry governed by the HOST's own
 * authority metadata, or only by a prompt id the caller happens to know? The
 * UI hides the cancel affordance for runtime-owned entries; a hidden control is
 * NOT authorization, so this witness calls the handler directly with the EXACT
 * entry identity and inspects the queue the host actually holds.
 */
import { describe, expect, it, vi } from "vitest"

import { PendingPromptsController } from "../../../../../sdk/packages/core/src/runtime/turn-queue/pending-prompt-service"
import { Controller } from "../SdkController"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
}))

const SESSION_ID = "sess-bjcc05c1-q2"
const FOREIGN_SESSION_ID = "sess-bjcc05c1-q2-foreign"

interface QueueEntryView {
	id: string
	prompt: string
	delivery: "queue" | "steer"
	jobId?: string
	runtimeControlKind?: "completion_continuation_control"
}

interface SessionRecord {
	sessionId: string
	pendingPrompts: QueueEntryView[]
	aborting: boolean
	drainingPendingPrompts: boolean
	status: string
	agent: { canStartRun: () => boolean; notifyPendingUserMessage: () => void }
}

interface SessionHost {
	session: SessionRecord
	controller: PendingPromptsController
	sdkHost: {
		pendingPrompts: (operation: string, input: { sessionId: string; promptId?: string }) => Promise<unknown>
	}
}

interface Harness {
	host: (sessionId: string) => SessionHost
	activate: (sessionId: string) => void
	/** The `Controller` persona the production method runs against. */
	persona: () => Record<string, unknown>
}

function makeSessionHost(sessionId: string): SessionHost {
	const session: SessionRecord = {
		sessionId,
		pendingPrompts: [],
		aborting: false,
		drainingPendingPrompts: false,
		status: "idle",
		// Drain gate CLOSED: the production drain cannot consume an entry behind
		// the assertions. Consumption is not what this witness tests.
		agent: { canStartRun: () => false, notifyPendingUserMessage: () => undefined },
	}
	const controller = new PendingPromptsController({
		getSession: (id: string) => (id === session.sessionId ? (session as never) : undefined),
		emit: () => undefined,
		send: async () => ({ finishReason: "completed" }),
	})
	const sdkHost = {
		pendingPrompts: async (operation: string, input: { sessionId: string; promptId?: string }) => {
			if (operation === "list") {
				return controller.list(input.sessionId)
			}
			if (operation === "delete") {
				return controller.delete({ sessionId: input.sessionId, promptId: input.promptId ?? "" })
			}
			throw new Error(`unexpected pendingPrompts operation: ${operation}`)
		},
	}
	return { session, controller, sdkHost }
}

function makeHarness(): Harness {
	const hosts = new Map<string, SessionHost>()
	const host = (sessionId: string): SessionHost => {
		const existing = hosts.get(sessionId)
		if (existing) {
			return existing
		}
		const created = makeSessionHost(sessionId)
		hosts.set(sessionId, created)
		return created
	}
	let activeSessionId = SESSION_ID
	return {
		host,
		activate: (sessionId: string) => {
			activeSessionId = sessionId
			host(sessionId)
		},
		persona: () => ({
			sessions: {
				getActiveSession: () => {
					const record = hosts.get(activeSessionId)
					return record === undefined ? undefined : { sessionId: record.session.sessionId, sdkHost: record.sdkHost }
				},
			},
			postStateToWebview: async () => {},
		}),
	}
}

/** Invoke the REAL production mutation boundary with an EXACT entry identity. */
async function cancelViaHandler(h: Harness, promptId: string): Promise<void> {
	await Controller.prototype.cancelQueuedPrompt.call(h.persona() as never, promptId)
}

function enqueue(h: Harness, entry: QueueEntryView, sessionId = SESSION_ID): string {
	const target = h.host(sessionId)
	target.controller.enqueue(sessionId, {
		prompt: entry.prompt,
		delivery: entry.delivery,
		...(entry.jobId === undefined ? {} : { jobId: entry.jobId }),
		...(entry.runtimeControlKind === undefined ? {} : { runtimeControlKind: entry.runtimeControlKind }),
	})
	const stored = target.session.pendingPrompts.find((candidate) => candidate.prompt === entry.prompt)
	if (stored === undefined) {
		throw new Error("enqueue did not land an entry")
	}
	return stored.id
}

function ids(h: Harness, sessionId = SESSION_ID): string[] {
	return h.host(sessionId).session.pendingPrompts.map((entry) => entry.id)
}

describe("ACT-CLINEMM-BJCC-05-C1 Q2 — queue mutation authorization", () => {
	it("ORDINARY_OPERATOR_PROMPT_CANCEL_ALLOWED: the operator's own entry is legitimately removable", async () => {
		const h = makeHarness()
		const operatorId = enqueue(h, { id: "", prompt: "Operator question", delivery: "queue" })
		const wakeId = enqueue(h, { id: "", prompt: "wake one", delivery: "queue", jobId: "cmd_q2_1" })

		await cancelViaHandler(h, operatorId)

		expect(ids(h)).toEqual([wakeId])
	})

	it("REQUIRED_TERMINAL_WAKE_REMOVAL_REFUSED: a job-correlated wake is host-owned and must survive", async () => {
		const h = makeHarness()
		const wakeId = enqueue(h, {
			id: "",
			prompt: "[background terminal]\nJob: cmd_q2_2\nstate: exited (0)",
			delivery: "queue",
			jobId: "cmd_q2_2",
		})
		const operatorId = enqueue(h, { id: "", prompt: "Operator question", delivery: "queue" })

		await cancelViaHandler(h, wakeId)

		// The host still owns exactly the same two identities, in the same order.
		expect(ids(h)).toEqual([wakeId, operatorId])
	})

	it("TRUSTED_RUNTIME_CONTINUATION_REMOVAL_REFUSED: a host continuation must survive", async () => {
		const h = makeHarness()
		const continuationId = enqueue(h, {
			id: "",
			prompt: "Continue the task to completion.",
			delivery: "queue",
			runtimeControlKind: "completion_continuation_control",
		})

		await cancelViaHandler(h, continuationId)

		expect(ids(h)).toEqual([continuationId])
	})

	it("UNKNOWN_OR_MISSING_METADATA: an unknown id mutates nothing, and absent metadata stays eligible", async () => {
		const h = makeHarness()
		const operatorId = enqueue(h, { id: "", prompt: "Operator question", delivery: "queue" })

		// An id the host does not hold: no entry may be removed.
		await cancelViaHandler(h, "pending_does_not_exist")
		expect(ids(h)).toEqual([operatorId])

		// An entry with NO discriminant is governed by the host's own authority:
		// the host holds it as an ordinary operator entry, so it is eligible.
		const bare = enqueue(h, { id: "", prompt: "  ", delivery: "queue" })
		await cancelViaHandler(h, bare)
		expect(ids(h)).toEqual([operatorId])
	})

	it("FOREIGN_SESSION_QUEUE_ENTRY_NO_CROSS_SESSION_MUTATION: another session's queue is untouched", async () => {
		const h = makeHarness()
		h.activate(FOREIGN_SESSION_ID)
		const foreignOperatorId = enqueue(h, { id: "", prompt: "Foreign operator prompt", delivery: "queue" }, FOREIGN_SESSION_ID)
		const foreignWakeId = enqueue(
			h,
			{ id: "", prompt: "foreign wake", delivery: "queue", jobId: "cmd_q2_foreign" },
			FOREIGN_SESSION_ID,
		)

		// The active session is the other one; the foreign identities are named
		// EXACTLY, which is the strongest form of the attack.
		h.activate(SESSION_ID)
		await cancelViaHandler(h, foreignOperatorId)
		await cancelViaHandler(h, foreignWakeId)

		expect(ids(h, FOREIGN_SESSION_ID)).toEqual([foreignOperatorId, foreignWakeId])
	})
})
