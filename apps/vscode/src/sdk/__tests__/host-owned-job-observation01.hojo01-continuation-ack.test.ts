/**
 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — FINAL CLOSURE.
 *
 * THE UNSAFE CONTINUATION ACKNOWLEDGEMENT — RED/GREEN DISCRIMINATOR.
 *
 * The predecessor inferred which terminal facts the completion continuation
 * actually represented by SUBSTRING-MATCHING the rendered prompt:
 *
 *     prompt.includes(`Job: ${fact.jobId}`)
 *
 * and then settled those facts as soon as `sdkHost.send()` ACCEPTED the
 * prompt. Both halves are unsafe:
 *
 *   A  OMITTED FACT. A fact that did not fit the continuation's final budget
 *      was dropped from the prompt, but any OTHER surviving block or any
 *      arbitrary command output that happened to contain the same identity
 *      text still matched — so an UNDELIVERED fact could be settled.
 *
 *   B  FOREIGN IDENTITY IN OUTPUT. Arbitrary command OUTPUT that merely
 *      mentions another job's identity authorized settlement of a fact the
 *      model never received.
 *
 *   C  ABANDONED CONTINUATION DELIVERY. Enqueue ACCEPTANCE is not DISPATCH:
 *      a prompt accepted by the transport may never be dispatched, yet the
 *      facts were settled anyway.
 *
 * THIS DISCRIMINATOR pins the closed contract:
 *
 *   - the continuation's included identities are derived STRUCTURALLY (the
 *     admission step), never by a text search;
 *   - the completion continuation has NO independent settlement boundary —
 *     the incumbent host-owned `beforeModel`/`afterModel` boundary is the
 *     ONLY acknowledgement boundary;
 *   - a continuation that was accepted but never dispatched settles NOTHING;
 *   - the incumbent guarantees survive: unresolved identities stay pending,
 *     containment protection is not erased, continuation provenance is
 *     preserved, output stays bounded, and completion safety is unchanged.
 *
 * It uses the PRODUCTION seams: the real `BackgroundNotifyCoordinator`, the
 * real `composeHostOwnedJobObservationDelivery` composition and the real
 * `buildSdkControllerEnqueueCompletionContinuation` seam.
 */
import { describe, expect, it } from "vitest"
import {
	admitDeliveredTerminalFacts,
	BackgroundNotifyCoordinator,
	formatCompletionContinuationPromptWithFacts,
} from "../background-notify-coordinator"
import { composeHostOwnedJobObservationDelivery } from "../host-owned-job-observation-delivery"
import { buildSdkControllerEnqueueCompletionContinuation } from "../SdkController"

const SESSION = "sess-hojo01-ack"
const TASK = "task-hojo01-ack"

function makeCoordinator(): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: async () => ({ kind: "delivered" as const }),
		now: () => Date.now(),
	})
}

/** Establish the obligation + terminal classification the way production does. */
function seed(coordinator: BackgroundNotifyCoordinator, jobId: string, outputTail?: string): string {
	coordinator.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })
	if (outputTail !== undefined) {
		coordinator.retainNonNotifyTerminalOutput({ jobId, sessionId: SESSION, taskId: TASK, outputTail })
	}
	coordinator.recordTerminalReceipt({
		jobId,
		sessionId: SESSION,
		taskId: TASK,
		terminalState: "exited" as never,
		exitCode: 0,
		reason: undefined,
		isContainmentFailed: false,
	})
	return jobId
}

interface ComposedHooks {
	beforeModel: (context: unknown) => Promise<{ messages?: readonly unknown[] } | undefined>
	afterModel: (context: unknown) => Promise<unknown>
}

function makeHooks(coordinator: BackgroundNotifyCoordinator): ComposedHooks {
	return composeHostOwnedJobObservationDelivery({} as never, {
		coordinator,
		resolveTaskId: () => TASK,
	}) as ComposedHooks
}

const RUN_ID = "run-hojo01-ack"
const attemptIterations = new Map<string, number>()

function attemptIteration(attemptId: string): number {
	const existing = attemptIterations.get(attemptId)
	if (existing !== undefined) return existing
	const next = attemptIterations.size + 1
	attemptIterations.set(attemptId, next)
	return next
}

/** A request boundary; `attemptId` identifies the REQUEST ATTEMPT. */
function boundary(sessionId = SESSION, attemptId = "attempt-1") {
	return {
		snapshot: { sessionId, runId: RUN_ID, iteration: attemptIteration(attemptId) },
		request: { messages: [] as Array<Record<string, unknown>>, attemptId },
	}
}

function deliveredText(result: { messages?: readonly unknown[] } | undefined): string {
	const messages = (result?.messages ?? []) as Array<{ content: Array<{ text?: string }> }>
	return messages.flatMap((message) => message.content.map((block) => block.text ?? "")).join("\n")
}

describe("HOJO01-ACK — A: an OMITTED fact is never acknowledged", () => {
	it("reports only the structurally admitted identities, never a text match", () => {
		// A fact's rendered block is bounded (the output tail is capped at
		// 1024 chars), so a fact is omitted only when the AGGREGATE exceeds
		// the continuation's delivery budget. Build enough facts to overflow
		// it: the LAST fact is the one that does not fit.
		const facts = Array.from({ length: 40 }, (_unused, index) => ({
			jobId: `job_${String(index).padStart(2, "0")}`,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
			outputTail: `output for job_${String(index).padStart(2, "0")} `.repeat(40),
		}))
		const omittedJobId = facts[facts.length - 1]?.jobId as string

		const { prompt, includedJobIds } = formatCompletionContinuationPromptWithFacts({
			heldJobIds: facts.map((fact) => fact.jobId),
			sessionId: SESSION,
			taskId: TASK,
			deliveredTerminalFacts: facts,
		})

		// The budget is genuinely exercised: some facts fit, some do not.
		expect(includedJobIds.length, "the real continuation budget must be exercised").toBeGreaterThan(0)
		expect(includedJobIds.length).toBeLessThan(facts.length)
		// The omitted fact is NOT acknowledged...
		expect(includedJobIds).not.toContain(omittedJobId)
		// ...and its own block is genuinely absent from the rendered message:
		// the predecessor's substring test would have decided this by TEXT
		// SEARCH, so the structural rule must agree with the rendering.
		expect(prompt).not.toContain(`Job: ${omittedJobId}`)
	})

	it("does not acknowledge a fact whose identity only appears in another fact's OUTPUT", () => {
		// The FIRST fact's OUTPUT mentions the second job's identity, so the
		// predecessor's `prompt.includes("Job: job_absent")` matched the
		// ARBITRARY OUTPUT.
		const facts = [
			{
				jobId: "job_visible",
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
				outputTail: "the build log mentions Job: job_absent somewhere in it",
			},
		]

		const { prompt, includedJobIds } = formatCompletionContinuationPromptWithFacts({
			heldJobIds: ["job_visible", "job_absent"],
			sessionId: SESSION,
			taskId: TASK,
			deliveredTerminalFacts: facts,
		})

		// The foreign identity IS present in the rendered text...
		expect(prompt).toContain("Job: job_absent")
		// ...but only the ADMITTED identity is acknowledged. The absent fact
		// was never a delivered fact, so it can never be acknowledged.
		expect(includedJobIds).toStrictEqual(["job_visible"])
		expect(includedJobIds).not.toContain("job_absent")
	})

	it("never acknowledges a fact that the admission step refused", () => {
		// Enough facts to overflow the budget: the last ones are refused.
		const facts = Array.from({ length: 40 }, (_unused, index) => ({
			jobId: `job_${String(index).padStart(2, "0")}`,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
			outputTail: `output for job_${String(index).padStart(2, "0")} `.repeat(40),
		}))
		const admitted = admitDeliveredTerminalFacts(facts)
		expect(admitted.includedJobIds.length).toBeLessThan(facts.length)

		const { includedJobIds } = formatCompletionContinuationPromptWithFacts({
			heldJobIds: facts.map((fact) => fact.jobId),
			sessionId: SESSION,
			taskId: TASK,
			deliveredTerminalFacts: facts,
		})
		// The formatter's included identities ARE the admitted identities.
		expect(includedJobIds).toStrictEqual(admitted.includedJobIds)
	})
})

describe("HOJO01-ACK — B/C: the continuation has NO independent settlement boundary", () => {
	/** The production continuation seam, with a transport that ACCEPTS the prompt. */
	function makeEnqueue(coordinator: BackgroundNotifyCoordinator, sent: Array<{ sessionId?: string; prompt?: string }>) {
		return buildSdkControllerEnqueueCompletionContinuation({
			getActiveSession: () =>
				({
					sessionId: SESSION,
					sdkHost: {
						// The transport ACCEPTS the prompt (enqueue succeeds)...
						send: async (input: unknown) => {
							sent.push(input as { sessionId?: string; prompt?: string })
						},
					},
				}) as never,
			liveTools: () => ["command_status", "submit_and_exit"],
			claimDeliveredTerminalFacts: (sessionId, taskId, heldJobIds) => {
				const held = new Set(heldJobIds)
				return admitDeliveredTerminalFacts(
					coordinator.pendingNonNotifyDeliveriesForOwner(sessionId, taskId).filter((fact) => held.has(fact.jobId)),
				).admitted
			},
			logger: { warn: () => undefined },
		})
	}

	it("settles NOTHING when the continuation was accepted but never dispatched", async () => {
		const coordinator = makeCoordinator()
		const jobId = seed(coordinator, "job_abandoned", "output")

		const sent: Array<{ sessionId?: string; prompt?: string }> = []
		const enqueue = makeEnqueue(coordinator, sent)

		const result = await enqueue({ sessionId: SESSION, taskId: TASK, heldJobIds: [jobId] })

		// The prompt WAS accepted by the transport...
		expect(result.kind).toBe("delivered")
		expect(sent).toHaveLength(1)
		// ...but it was NEVER dispatched, so NOTHING may be acknowledged.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toContain(jobId)
	})

	it("acknowledges ONLY through the incumbent host-owned afterModel boundary", async () => {
		const coordinator = makeCoordinator()
		const jobId = seed(coordinator, "job_dispatched", "output")

		const sent: Array<{ sessionId?: string; prompt?: string }> = []
		const enqueue = makeEnqueue(coordinator, sent)

		await enqueue({ sessionId: SESSION, taskId: TASK, heldJobIds: [jobId] })

		// The continuation carried the fact, but the continuation itself
		// acknowledged nothing.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)

		// The INCUMBENT host-owned boundary acknowledges it — and only after
		// the request was actually dispatched (`afterModel`).
		const hooks = makeHooks(coordinator)
		const context = boundary(SESSION, "attempt-dispatched")
		const text = deliveredText(await hooks.beforeModel(context))
		expect(text).toContain(jobId)
		await hooks.afterModel(context)
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
	})
})

describe("HOJO01-ACK — the incumbent guarantees survive the closure", () => {
	it("preserves unresolved identities, containment protection and bounded output", async () => {
		const coordinator = makeCoordinator()
		const contained = seed(coordinator, "job_contained")
		// The CONTAINMENT GUARD is backed by the terminal DISPOSITION (the
		// authoritative record of why a terminal fact is not recoverable),
		// not by the receipt alone.
		coordinator.recordTerminalDisposition({
			kind: "containment_failed",
			jobId: contained,
			sessionId: SESSION,
			taskId: TASK,
			containmentFailed: "substrate_unknown",
			pgid: undefined,
			recordedAtMs: Date.now(),
		})
		coordinator.recordTerminalReceipt({
			jobId: contained,
			sessionId: SESSION,
			taskId: TASK,
			terminalState: "exited" as never,
			exitCode: 1,
			reason: "containment failed",
			isContainmentFailed: true,
		})
		const ordinary = seed(coordinator, "job_ordinary")

		const hooks = makeHooks(coordinator)
		const context = boundary(SESSION, "attempt-guarantees")
		const text = deliveredText(await hooks.beforeModel(context))

		// BOUNDED OUTPUT: the delivery stays inside its byte cap.
		expect(Buffer.byteLength(text, "utf8")).toBeLessThanOrEqual(8_192)
		// CONTINUATION PROVENANCE: the host-authored prefix is present.
		expect(text).toContain("Host observation: background commands you started without a completion notification")
		await hooks.afterModel(context)

		// CONTAINMENT PROTECTION: the contained identity is acknowledged but
		// its guard is NOT erased, so completion stays refused.
		expect(coordinator.irrecoverableObservationJobIdsForOwner(SESSION, TASK)).toContain(contained)
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toContain(contained)
		// The ordinary identity was released.
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).not.toContain(ordinary)
	})

	it("an unrelated later afterModel cannot acknowledge an earlier delivery", async () => {
		const coordinator = makeCoordinator()
		seed(coordinator, "job_unrelated")

		const hooks = makeHooks(coordinator)
		const first = boundary(SESSION, "attempt-first")
		deliveredText(await hooks.beforeModel(first))
		// A DIFFERENT attempt acknowledges: it must not settle the first.
		await hooks.afterModel(boundary(SESSION, "attempt-second"))
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
		// The matching attempt acknowledges it.
		await hooks.afterModel(first)
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
	})
})

describe("HOJO01-ACK — §3 truthful evidence retention", () => {
	it("states the truncation when the producer reported the output as already incomplete", () => {
		const facts = [
			{
				jobId: "job_truncated",
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
				outputTail: "partial output",
				// The job manager dropped content from EITHER stream.
				outputTruncated: true,
			},
		]
		const { prompt } = formatCompletionContinuationPromptWithFacts({
			heldJobIds: ["job_truncated"],
			sessionId: SESSION,
			taskId: TASK,
			deliveredTerminalFacts: facts,
		})
		// The message states the truncation TRUTHFULLY — it never presents a
		// partial tail as if it were the whole output.
		expect(prompt).toContain("the job's output was already incomplete")
	})

	it("does not claim truncation when the retained output was complete", () => {
		const facts = [
			{
				jobId: "job_complete",
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
				outputTail: "complete output",
				outputTruncated: false,
			},
		]
		const { prompt } = formatCompletionContinuationPromptWithFacts({
			heldJobIds: ["job_complete"],
			sessionId: SESSION,
			taskId: TASK,
			deliveredTerminalFacts: facts,
		})
		expect(prompt).toContain("complete output")
		expect(prompt).not.toContain("truncated")
	})

	it("carries the producer's truncation flag from the retention seam to the delivered fact", async () => {
		const coordinator = makeCoordinator()
		const jobId = "job_retained"
		coordinator.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })
		coordinator.recordTerminalReceipt({
			jobId,
			sessionId: SESSION,
			taskId: TASK,
			terminalState: "exited" as never,
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		// The retention seam records the tail AND the producer's truncation
		// report.
		coordinator.retainNonNotifyTerminalOutput({
			jobId,
			sessionId: SESSION,
			taskId: TASK,
			outputTail: "partial output",
			outputTruncated: true,
		})

		const pending = coordinator.pendingNonNotifyDeliveriesForOwner(SESSION, TASK)
		expect(pending).toHaveLength(1)
		// The truncation marker travelled WITH the fact.
		expect(pending[0]?.outputTruncated).toBe(true)
		expect(pending[0]?.outputTail).toBe("partial output")

		// The delivery states the truncation.
		const hooks = makeHooks(coordinator)
		const text = deliveredText(await hooks.beforeModel(boundary(SESSION, "attempt-truncated")))
		expect(text).toContain("the job's output was already incomplete")
	})
})

describe("HOJO01-ACK — §2 immutable delivery ownership", () => {
	/** A hooks bag whose task owner can CHANGE between claim and acknowledgement. */
	function makeMutableOwnerHooks(coordinator: BackgroundNotifyCoordinator, owner: { taskId: string | undefined }) {
		return composeHostOwnedJobObservationDelivery({} as never, {
			coordinator,
			// The host's ACTIVE task — mutable host state.
			resolveTaskId: () => owner.taskId,
		}) as ComposedHooks
	}

	it("settles against the owner captured at claim time, not the owner at acknowledgement time", async () => {
		const coordinator = makeCoordinator()
		const jobId = seed(coordinator, "job_owner")

		const owner = { taskId: TASK }
		const hooks = makeMutableOwnerHooks(coordinator, owner)
		const context = boundary(SESSION, "attempt-owner")

		// The claim is authored for TASK...
		deliveredText(await hooks.beforeModel(context))
		// ...and the host's active task CHANGES before the request is dispatched.
		owner.taskId = "task-somebody-else"

		await hooks.afterModel(context)

		// The acknowledgement settles against the CLAIMED owner, so the
		// original owner's obligation is released exactly once.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
		// The other owner was never touched: no credit was released against
		// an owner that never held the obligation.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, "task-somebody-else")).toBe(0)
		expect(jobId).toBeTruthy()
	})

	it("a foreign owner's facts are never settled by another owner's acknowledgement", async () => {
		const coordinator = makeCoordinator()
		// A fact owned by a DIFFERENT task.
		coordinator.recordNonNotifyTerminalObservation({ jobId: "job_foreign", sessionId: SESSION, taskId: "task-foreign" })
		coordinator.recordTerminalReceipt({
			jobId: "job_foreign",
			sessionId: SESSION,
			taskId: "task-foreign",
			terminalState: "exited" as never,
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})

		const hooks = makeMutableOwnerHooks(coordinator, { taskId: TASK })
		const context = boundary(SESSION, "attempt-foreign")
		// The delivery for TASK does not carry the foreign owner's fact.
		const text = deliveredText(await hooks.beforeModel(context))
		expect(text).not.toContain("job_foreign")
		await hooks.afterModel(context)

		// The foreign owner's obligation is untouched.
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, "task-foreign")).toContain("job_foreign")
	})
})
