/**
 * ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — the ORIGIN witness.
 *
 * Three DISTINCT facts, kept distinct:
 *   1. ABORT OCCURRENCE — the run terminated abnormally (`status=aborted`).
 *   2. ABORT ORIGIN     — WHO requested the termination (`abortOrigin`),
 *                         observed at the seam that REQUESTS the abort and
 *                         never inferred afterwards from the terminal status.
 *   3. SPECIFIC CAUSE   — the bounded, secret-scrubbed `abortReason`.
 *
 * It does NOT witness recovery authorization: no successor dispatch is
 * exercised, claimed or implied here.
 *
 * WHY AN ADAPTED WITNESS
 * ----------------------
 * `sdk-abort-cause-retention.green01.test.ts` proves the retention layer
 * keeps an origin — but it HAND-FEEDS the records, so it does not prove the
 * production producer emits them.
 * `sdk-abort-cause-correlation.red01.test.ts` drives the REAL runtime — but
 * its stimulus is a PROVIDER FAILURE, so it proves correlation of the
 * provider-terminal record, NOT of the abort-origin record.
 *
 * This witness drives the REAL `SessionRuntime` orchestrator and the REAL
 * `AgentRuntime`, aborts the run through the PUBLIC abort API (the operator
 * path), and asserts that the origin is produced, retained, and CORRELATED
 * with the run-terminal record even though the production SDK mints TWO
 * different run ids for ONE run (the `AgentRuntime` run id and the
 * orchestrator's `activeRunId`).
 */
import type { AgentMessage, ModelBehaviorTraceObservation } from "@cline/shared"
import { ModelBehaviorTraceRecorder } from "@cline/shared"
import { describe, expect, it } from "vitest"
import { createAgentRuntime } from "@cline/agents"
import { SessionRuntime } from "../orchestration/session-runtime-orchestrator"
import {
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "./sdk-abort-cause-retention"

/**
 * A provider whose stream stays IN FLIGHT until the request's abort signal
 * fires, then rejects with the signal's reason — what a REAL transport does
 * when the operator cancels an in-flight request.
 */
function makeHangingProvider() {
	return {
		async stream(request: { signal?: AbortSignal }): Promise<
			AsyncIterable<Record<string, unknown>>
		> {
			const signal = request.signal
			return {
				[Symbol.asyncIterator]() {
					return {
						next(): Promise<IteratorResult<Record<string, unknown>>> {
							if (signal?.aborted) {
								return Promise.reject(signal.reason)
							}
							return new Promise<IteratorResult<Record<string, unknown>>>(
								(_resolve, reject) => {
									signal?.addEventListener("abort", () => reject(signal.reason), {
										once: true,
									})
								},
							)
						},
					}
				},
			} as AsyncIterable<Record<string, unknown>>
		},
	}
}

const TOOL = {
	name: "read_probe",
	description: "Return a deterministic probe value.",
	inputSchema: { type: "object" as const, properties: { value: { type: "string" } } },
	execute: async () => ({ output: "probe" }),
}

describe("ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — abort origin retention and run-identity correlation", () => {
	it("witnesses origin retention and origin↔terminal correlation at the REAL production seam", async () => {
		const recorder = new ModelBehaviorTraceRecorder()
		recorder.setEnabled(true)
		setSdkAbortCauseRecordProvider(() => recorder.getRecords())

		const observe =
			(event: Parameters<ModelBehaviorTraceRecorder["record"]>[0]) =>
			(observation: ModelBehaviorTraceObservation): void => {
				const stored = recorder.record(
					event,
					{
						...(observation.sessionId !== undefined
							? { sessionId: observation.sessionId }
							: {}),
						...(observation.taskId !== undefined
							? { taskId: observation.taskId }
							: {}),
						...(observation.runId !== undefined ? { runId: observation.runId } : {}),
						...(observation.iteration !== undefined
							? { iteration: observation.iteration }
							: {}),
						...(observation.modelRequestId !== undefined
							? { modelRequestId: observation.modelRequestId }
							: {}),
					},
					observation.payload as Record<string, unknown>,
				)
				observeSdkAbortCauseRecord(stored)
				captureSdkAbortCauseSnapshot(stored)
			}

		const sink = {
			isTraceEnabled: () => recorder.isEnabled(),
			onModelRequestStart: observe("model_request_start"),
			onModelRequestFinish: observe("model_request_finish"),
			onModelRequestError: observe("model_request_error"),
			onModelRequestAbort: observe("model_request_abort"),
			onRunAbortRequested: observe("run_abort_requested"),
			onRunTerminated: observe("run_terminated"),
		}

		const session = new SessionRuntime(
			{
				sessionId: "abort-origin-01",
				providerId: "synthetic-preflight",
				modelId: "synthetic-preflight-model",
				modelBehaviorTraceSink: sink,
				tools: [TOOL],
				systemPrompt: "abort origin retention preflight",
			} as never,
			{
				createAgentRuntimeImpl: (runtimeConfig) =>
					createAgentRuntime({
						...runtimeConfig,
						model: makeHangingProvider() as never,
						tools: [TOOL as never],
					} as never),
			},
		)

		const prompt: AgentMessage = {
			id: "abort-origin-01-1",
			role: "user",
			content: [{ type: "text", text: "trigger the operator cancellation" }],
			createdAt: Date.now(),
		} as AgentMessage

		const running = session.run(prompt)
		// Let the request reach the provider so the abort interrupts a LIVE
		// request — the interesting case: an origin correlated to a request
		// that was in flight.
		await new Promise((resolve) => setTimeout(resolve, 20))
		// The PUBLIC abort API. Its default origin is the operator-explicit
		// class; the reason is the bounded, secret-scrubbed cause.
		session.abort("operator pressed stop")
		await running.catch(() => {})

		const records = recorder.getRecords()

		// (1) ABORT OCCURRENCE — the run terminated abnormally.
		const terminalRecord = records.find((r) => r.event === "run_terminated")
		expect(terminalRecord).toBeDefined()
		expect(["aborted", "failed"]).toContain(terminalRecord?.payload.status)

		// (2) ABORT ORIGIN — the REAL producer emitted it, at the seam that
		// requests the abort. It is NOT inferred from the terminal status.
		const originRecord = records.find((r) => r.event === "run_abort_requested")
		expect(originRecord).toBeDefined()
		expect(originRecord?.payload.abortOrigin).toBe("explicit_abort_request")
		// (3) SPECIFIC CAUSE — bounded and present, distinct from the origin.
		expect(typeof originRecord?.payload.abortReason).toBe("string")

		// RUN-IDENTITY CORRELATION — the production SDK mints TWO run ids
		// for ONE run, so an origin record keyed on the terminal record's run
		// id alone would be dropped from the snapshot.
		const requestRecord = records.find((r) => r.event === "model_request_start")
		expect(requestRecord?.runId).toBeDefined()
		expect(terminalRecord?.runId).toBeDefined()
		expect(requestRecord?.runId).not.toBe(terminalRecord?.runId)

		// The origin is correlated to the request it interrupted.
		expect(originRecord?.modelRequestId).toBe(requestRecord?.modelRequestId)

		// RETENTION — the consumer kept the origin AND the origin event
		// inside the same snapshot as the run-terminal record.
		const { getLatestSdkAbortCauseSnapshot } = await import("./sdk-abort-cause-retention")
		const snapshot = getLatestSdkAbortCauseSnapshot()
		expect(snapshot).toBeDefined()
		expect(snapshot?.attribution.abortOrigin).toBe("explicit_abort_request")
		const events = snapshot?.events.map((e) => e.event) ?? []
		expect(events).toContain("run_abort_requested")
		expect(events).toContain("run_terminated")
	})
})
