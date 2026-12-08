/**
 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — Q4 CONTEXT
 * INDEPENDENCE.
 *
 * THE PROPERTY UNDER TEST
 * -----------------------
 * Host observation ownership must survive CONTEXT REPLACEMENT. A background job
 * is launched with a visible RUNNING envelope naming its jobId; incumbent
 * compaction may then DROP that envelope (and its tool result) from the
 * conversation. After that, the model can no longer see any job identity at all
 * — so a repair that resolved ownership from message content would lose the
 * obligation and require the model to rediscover something it cannot even name.
 *
 * The repair resolves the owner from the RUNTIME SNAPSHOT (`snapshot.sessionId`)
 * plus the host's own task identity, and reads the facts from the coordinator's
 * retained obligation set. This witness proves that path is context-independent:
 *
 *   Q4-1  With the launching envelope STILL PRESENT, the next boundary delivers
 *         the facts (baseline).
 *   Q4-2  After the context is REPLACED by a compacted summary that mentions NO
 *         job identity, the same obligation is still delivered — with both
 *         identities, exit codes and retained output — from a request whose
 *         messages contain none of them.
 *   Q4-3  A completely EMPTY (fully replaced) message list still delivers and
 *         settles: ownership is host-side, not transcript-side.
 *   Q4-4  Compaction-shaped loss of the identity does not change the owner: a
 *         session with NO visible identity still settles ONLY its own facts.
 *
 * Real seams only: the production `BackgroundNotifyCoordinator` and the
 * production `composeHostOwnedJobObservationDelivery` composition.
 */
import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator } from "../background-notify-coordinator"
import { composeHostOwnedJobObservationDelivery } from "../host-owned-job-observation-delivery"

const SESSION = "sess-hojo01-q4"
const TASK = "task-hojo01-q4"
const FOREIGN_SESSION = "sess-hojo01-q4-foreign"
const FOREIGN_TASK = "task-hojo01-q4-foreign"

function makeCoordinator(): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: async () => ({ kind: "delivered" as const }),
		now: () => Date.now(),
	})
}

function observe(coordinator: BackgroundNotifyCoordinator, jobId: string, exitCode: number, outputTail: string) {
	coordinator.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })
	coordinator.retainNonNotifyTerminalOutput({ jobId, sessionId: SESSION, taskId: TASK, outputTail })
	coordinator.recordTerminalReceipt({
		jobId,
		sessionId: SESSION,
		taskId: TASK,
		terminalState: "exited",
		exitCode,
		reason: undefined,
		isContainmentFailed: false,
	})
}

function makeHooks(coordinator: BackgroundNotifyCoordinator, taskId: string | undefined = TASK) {
	return composeHostOwnedJobObservationDelivery({} as never, {
		coordinator,
		resolveTaskId: () => taskId,
	}) as {
		beforeModel: (c: unknown) => Promise<{ messages?: readonly unknown[] } | undefined>
		afterModel: (c: unknown) => Promise<unknown>
	}
}

function boundary(messages: Array<Record<string, unknown>>, sessionId = SESSION) {
	return { snapshot: { sessionId }, request: { messages } }
}

function textOf(result: { messages?: readonly unknown[] } | undefined): string {
	const appended = (result?.messages ?? []) as Array<{ content: Array<{ text?: string }> }>
	return appended.flatMap((m) => m.content.map((c) => c.text ?? "")).join("\n")
}

/** The pre-compaction transcript: the RUNNING envelope names the jobId. */
function transcriptWithEnvelope(jobId: string): Array<Record<string, unknown>> {
	return [
		{ id: "m0", role: "user", content: [{ type: "text", text: "run the build and the tests" }], createdAt: 0 },
		{
			id: "m1",
			role: "tool",
			content: [{ type: "tool-result", toolCallId: "call_1", output: JSON.stringify({ status: "running", jobId }) }],
			createdAt: 1,
		},
	]
}

/** The POST-compaction transcript: incumbent compaction kept the meaning and
 * DROPPED the identity — no jobId appears anywhere. */
function compactedTranscript(): Array<Record<string, unknown>> {
	return [
		{
			id: "summary",
			role: "user",
			content: [{ type: "text", text: "[compacted context] The user asked for a build and a test run." }],
			createdAt: 0,
		},
	]
}

describe("HOJO01-Q4 — context independence", () => {
	it("Q4-1/Q4-2: delivery survives incumbent context replacement that drops every job identity", async () => {
		const coordinator = makeCoordinator()
		const jobSuccess = "job_q4_success"
		const jobFailure = "job_q4_failure"
		observe(coordinator, jobSuccess, 0, "Q4_SUCCESS_OUTPUT")
		observe(coordinator, jobFailure, 6, "Q4_FAILURE_OUTPUT")

		// Q4-1 BASELINE: the launching envelope is still visible.
		const hooks1 = makeHooks(coordinator)
		const preCompactRequest = transcriptWithEnvelope(jobSuccess)
		const baseline = await hooks1.beforeModel(boundary(preCompactRequest))
		expect(textOf(baseline)).toContain(jobSuccess)
		await hooks1.afterModel(boundary(preCompactRequest))
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)

		// A SECOND pair of jobs, then COMPACTION drops every identity.
		const jobA = "job_q4_compacted_a"
		const jobB = "job_q4_compacted_b"
		observe(coordinator, jobA, 0, "Q4_COMPACTED_A_OUTPUT")
		observe(coordinator, jobB, 7, "Q4_COMPACTED_B_OUTPUT")

		const compacted = compactedTranscript()
		const compactedText = JSON.stringify(compacted)
		// Precondition: the model can no longer see ANY job identity.
		expect(compactedText).not.toContain(jobA)
		expect(compactedText).not.toContain(jobB)

		// Q4-2: the SAME obligations are still delivered, with full evidence.
		const hooks2 = makeHooks(coordinator)
		const afterCompaction = await hooks2.beforeModel(boundary(compacted))
		const delivered = textOf(afterCompaction)
		expect(delivered).toContain(jobA)
		expect(delivered).toContain(jobB)
		expect(delivered).toContain("ExitCode: 7")
		expect(delivered).toContain("Q4_COMPACTED_A_OUTPUT")
		expect(delivered).toContain("Q4_COMPACTED_B_OUTPUT")

		// Settlement still happens post-dispatch.
		await hooks2.afterModel(boundary(compacted))
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
	})

	it("Q4-3: a completely replaced (empty) message list still delivers and settles", async () => {
		const coordinator = makeCoordinator()
		const jobId = "job_q4_empty_context"
		observe(coordinator, jobId, 2, "Q4_EMPTY_OUTPUT")

		const hooks = makeHooks(coordinator)
		const result = await hooks.beforeModel(boundary([]))
		const delivered = textOf(result)
		expect(delivered).toContain(jobId)
		expect(delivered).toContain("ExitCode: 2")
		expect(delivered).toContain("Q4_EMPTY_OUTPUT")

		await hooks.afterModel(boundary([]))
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
	})

	it("Q4-4: identity loss does not change the owner — a session still settles ONLY its own facts", () => {
		const coordinator = makeCoordinator()
		const mine = "job_q4_owner_mine"
		const theirs = "job_q4_owner_theirs"
		observe(coordinator, mine, 0, "Q4_MINE_OUTPUT")
		coordinator.recordNonNotifyTerminalObservation({ jobId: theirs, sessionId: FOREIGN_SESSION, taskId: FOREIGN_TASK })
		coordinator.recordTerminalReceipt({
			jobId: theirs,
			sessionId: FOREIGN_SESSION,
			taskId: FOREIGN_TASK,
			terminalState: "exited",
			exitCode: 1,
			reason: undefined,
			isContainmentFailed: false,
		})

		// With NO identity visible in the transcript, the claim is still scoped to
		// the runtime session's owner triple.
		const claimed = coordinator.claimPendingNonNotifyDeliveriesForOwner(SESSION, TASK)
		expect(claimed.map((fact) => fact.jobId)).toStrictEqual([mine])
		expect(coordinator.unconsumedTerminalCountForOwner(FOREIGN_SESSION, FOREIGN_TASK)).toBe(1)
	})
})
