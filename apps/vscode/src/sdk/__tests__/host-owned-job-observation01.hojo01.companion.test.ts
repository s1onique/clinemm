/**
 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — COMPANION
 * QUALIFICATION (Q2 notification semantics, Q3 conservation, Q5 waiting and
 * safety).
 *
 * COMPOSITION AND SHARED CONTRACT (stated explicitly, per the ACT).
 *
 * The principal witness (`host-owned-job-observation01.hojo01.test.ts`) proves
 * the END-TO-END journey: real AgentRuntime + real `run_commands` + real
 * CommandJobManager + real BackgroundNotifyCoordinator + the production
 * delivery hook, with two real subprocesses.
 *
 * THIS file does not repeat that journey. It exercises the SAME production
 * components — the REAL `BackgroundNotifyCoordinator` (observation capacity,
 * ownership, settlement, receipt retention) and the REAL delivery hook
 * (`createHostOwnedTerminalFactDeliveryHook`) — over the invariants the journey
 * cannot cheaply cover: duplicate events, owner isolation, the
 * explicit-inspection race, running-job waiting, the containment-failure shape
 * and the notification-preference split.
 *
 * Both files share ONE contract: a default (notify-disabled) terminal fact is
 * retained by the host, DELIVERED at a protocol-valid request boundary, and
 * settled exactly once — with the notification preference preserved and
 * containment verdicts never converted into success.
 */

import type { AgentBeforeModelContext } from "@cline/shared"
import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator } from "@/sdk/background-notify-coordinator"
import { createHostOwnedTerminalFactDeliveryHook } from "@/sdk/host-owned-terminal-fact-delivery"

const SESSION = "sess-hojo01-companion"
const TASK = "task-hojo01-companion"
const FOREIGN_SESSION = "sess-hojo01-companion-foreign"

function makeCoordinator(): {
	coordinator: BackgroundNotifyCoordinator
	wakes: Array<{ sessionId: string; prompt: string }>
} {
	const wakes: Array<{ sessionId: string; prompt: string }> = []
	let now = 0
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: async ({ sessionId, prompt }) => {
			wakes.push({ sessionId, prompt })
			return { kind: "delivered" as const }
		},
		// A pending-prompt consumer IS available, which is the production
		// precondition for an immediate notify-enabled wake.
		now: () => ++now,
	})
	return { coordinator, wakes }
}

/**
 * Register a DEFAULT (notify-disabled) obligation exactly as the production
 * tool does at the RUNNING handoff, then record its terminal fact.
 */
function seedDefaultTerminalJob(
	coordinator: BackgroundNotifyCoordinator,
	jobId: string,
	fact: {
		terminalState?: "exited" | "cancelled" | "containment_failed" | "deadline_exceeded"
		exitCode?: number
		outputTail?: string
		isContainmentFailed?: boolean
	} = {},
): void {
	coordinator.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })
	coordinator.recordNonNotifyTerminalFact({
		jobId,
		terminalState: fact.terminalState ?? "exited",
		exitCode: fact.exitCode,
		reason: undefined,
		isContainmentFailed: fact.isContainmentFailed === true,
		outputTail: fact.outputTail,
	})
}

/** A model-request context whose history carries NO job identity at all. */
function requestContext(): AgentBeforeModelContext {
	return {
		request: { messages: [], systemPrompt: "", tools: [] },
		snapshot: { sessionId: SESSION, conversationId: SESSION, iteration: 1 },
	} as unknown as AgentBeforeModelContext
}

function makeDeliveryHook(coordinator: BackgroundNotifyCoordinator) {
	return createHostOwnedTerminalFactDeliveryHook({
		resolveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		getPendingFacts: (owner) => coordinator.pendingNonNotifyTerminalFactsForOwner(owner.sessionId, owner.taskId),
		settleFacts: (input) => coordinator.deliverNonNotifyTerminalFacts(input),
		now: () => 1,
	})
}

/** The text of every message in a delivery projection. */
function projectionText(result: { messages?: readonly unknown[] } | undefined): string {
	return JSON.stringify(result?.messages ?? [])
}

describe("HOJO-01 Q2 — notification semantics are preserved", () => {
	it("a default (notify-disabled) terminal fact does NOT interrupt, and its fact arrives at a later boundary", () => {
		const { coordinator, wakes } = makeCoordinator()
		try {
			seedDefaultTerminalJob(coordinator, "job-quiet", { exitCode: 0 })

			// NO wake was requested for the notify-disabled job.
			expect(wakes).toEqual([])
			// ... but the observation obligation IS outstanding.
			expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)

			// The fact is incorporated at a SUBSEQUENT legitimate boundary.
			const delivered = makeDeliveryHook(coordinator)(requestContext())
			const text = projectionText(delivered)
			expect(text).toContain("job-quiet")
			expect(text).toContain("terminalState=exited")
			expect(text).toContain("exitCode=0")
			// Still no wake: delivery never interrupts.
			expect(wakes).toEqual([])
			// Settled by the host, not by a model-originated status call.
			expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
		} finally {
			coordinator.dispose()
		}
	})

	it("notify-enabled behaviour remains functional: the incumbent wake is still enqueued", async () => {
		const { coordinator, wakes } = makeCoordinator()
		try {
			coordinator.registerMarker({ jobId: "job-loud", sessionId: SESSION, taskId: TASK })
			// `consumeTerminal` is asynchronous: the policy decision is delegated
			// to the incumbent kernel, so the wake is dispatched after the await.
			await coordinator.consumeTerminal({
				jobId: "job-loud",
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
				outputTail: undefined,
			})
			await new Promise((resolve) => setImmediate(resolve))
			await new Promise((resolve) => setImmediate(resolve))
			expect(wakes.length).toBe(1)
			expect(wakes[0]?.sessionId).toBe(SESSION)

			// The notify path is NOT also delivered through the non-notify hook.
			expect(makeDeliveryHook(coordinator)(requestContext())).toBeUndefined()
		} finally {
			coordinator.dispose()
		}
	})

	describe("HOJO-01 Q3 — conservation, ownership and the explicit-inspection race", () => {
		it("batches MULTIPLE terminal facts into ONE delivery message", () => {
			const { coordinator } = makeCoordinator()
			try {
				seedDefaultTerminalJob(coordinator, "job-a", { exitCode: 0 })
				seedDefaultTerminalJob(coordinator, "job-b", { exitCode: 7, outputTail: "BOOM" })
				expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(2)

				const delivered = makeDeliveryHook(coordinator)(requestContext())
				// Exactly ONE appended message carrying BOTH identities.
				expect(delivered?.messages?.length).toBe(1)
				const text = projectionText(delivered)
				expect(text).toContain("job-a")
				expect(text).toContain("job-b")
				expect(text).toContain("BOOM")
				expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
			} finally {
				coordinator.dispose()
			}
		})

		it("a DUPLICATE terminal event does not create a second obligation or double-count capacity", () => {
			const { coordinator } = makeCoordinator()
			try {
				seedDefaultTerminalJob(coordinator, "job-dup", { exitCode: 0 })
				coordinator.recordNonNotifyTerminalFact({
					jobId: "job-dup",
					terminalState: "exited",
					exitCode: 0,
					reason: undefined,
					isContainmentFailed: false,
					outputTail: undefined,
				})
				expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)

				const hook = makeDeliveryHook(coordinator)
				hook(requestContext())
				expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
				// A LATE duplicate terminal event after settlement cannot resurrect it.
				expect(
					coordinator.recordNonNotifyTerminalFact({
						jobId: "job-dup",
						terminalState: "exited",
						exitCode: 0,
						reason: undefined,
						isContainmentFailed: false,
						outputTail: undefined,
					}).kind,
				).toBe("no_obligation")
				expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
			} finally {
				coordinator.dispose()
			}
		})

		it("an explicit command_status-style consume RACING automatic delivery settles exactly once", () => {
			const { coordinator } = makeCoordinator()
			try {
				seedDefaultTerminalJob(coordinator, "job-race", { exitCode: 3 })
				// The model's explicit inspection wins the race (Path C).
				coordinator.consumeNonNotifyTerminalObservation({ jobId: "job-race", sessionId: SESSION, taskId: TASK })
				expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)

				// Automatic delivery then finds nothing to deliver.
				expect(makeDeliveryHook(coordinator)(requestContext())).toBeUndefined()
				expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
				// A second explicit consume is also a no-op.
				coordinator.consumeNonNotifyTerminalObservation({ jobId: "job-race", sessionId: SESSION, taskId: TASK })
				expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
			} finally {
				coordinator.dispose()
			}
		})

		it("owner isolation: a FOREIGN owner can neither read nor settle another owner's facts", () => {
			const { coordinator } = makeCoordinator()
			try {
				seedDefaultTerminalJob(coordinator, "job-owned", { exitCode: 0 })

				expect(coordinator.pendingNonNotifyTerminalFactsForOwner(FOREIGN_SESSION, TASK)).toEqual([])
				expect(
					coordinator.deliverNonNotifyTerminalFacts({
						sessionId: FOREIGN_SESSION,
						taskId: TASK,
						jobIds: ["job-owned"],
					}),
				).toEqual([])
				// The true owner's obligation is untouched.
				expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
			} finally {
				coordinator.dispose()
			}
		})
	})
})

describe("HOJO-01 Q5 — waiting, containment and non-actionable state", () => {
	it("a RUNNING job (obligation established, no terminal fact) is NOT delivered and does not modify the request", () => {
		const { coordinator } = makeCoordinator()
		try {
			coordinator.recordNonNotifyTerminalObservation({ jobId: "job-running", sessionId: SESSION, taskId: TASK })
			expect(coordinator.pendingNonNotifyTerminalFactsForOwner(SESSION, TASK)).toEqual([])
			// The obligation still holds the barrier (the job is running).
			expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
			// No request modification: repeated inference over unchanged,
			// non-actionable observation state is IMPOSSIBLE.
			const hook = makeDeliveryHook(coordinator)
			expect(hook(requestContext())).toBeUndefined()
			expect(hook(requestContext())).toBeUndefined()
			expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
		} finally {
			coordinator.dispose()
		}
	})

	it("a containment failure is DELIVERED with its verdict and is never turned into a success", () => {
		const { coordinator } = makeCoordinator()
		try {
			seedDefaultTerminalJob(coordinator, "job-contained", {
				terminalState: "containment_failed",
				exitCode: undefined,
				isContainmentFailed: true,
			})
			const delivered = makeDeliveryHook(coordinator)(requestContext())
			const text = projectionText(delivered)
			expect(text).toContain("job-contained")
			expect(text).toContain("terminalState=containment_failed")
			expect(text).toContain("containmentFailed=true")
			// No exit code is invented for a containment failure.
			expect(text).not.toContain("exitCode=0")
		} finally {
			coordinator.dispose()
		}
	})

	it("an operator cancellation is delivered as a cancellation, not as success", () => {
		const { coordinator } = makeCoordinator()
		try {
			seedDefaultTerminalJob(coordinator, "job-cancelled", { terminalState: "cancelled", exitCode: undefined })
			const text = projectionText(makeDeliveryHook(coordinator)(requestContext()))
			expect(text).toContain("terminalState=cancelled")
			expect(text).not.toContain("exitCode=0")
		} finally {
			coordinator.dispose()
		}
	})
})
