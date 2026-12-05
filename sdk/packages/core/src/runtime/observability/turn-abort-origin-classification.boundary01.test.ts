/**
 * ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — the BOUNDARY-CLASSIFICATION
 * witness (P1).
 *
 * WHAT IT WITNESSES
 * -----------------
 * That the turn-ownership boundary can CLASSIFY an abort by its ORIGIN, from
 * the already-retained fact, and that the classification is driven by the
 * ORIGIN ALONE.
 *
 * It drives the REAL `SessionRuntime` orchestrator and the REAL
 * `AgentRuntime` (no hand-fed records), aborts through the PUBLIC abort API
 * — the operator path — and reads the REAL retained snapshot.
 *
 * The two origins differ while the OBSERVED terminal status is the SAME:
 * that is the discriminator. If the classification were derived from the
 * terminal status, the two cases would be indistinguishable.
 *
 * The four facts stay DISTINCT and only the first three are in scope:
 *   1. OCCURRENCE — the run terminated abnormally.
 *   2. ORIGIN     — WHO requested the termination.
 *   3. CAUSE      — the bounded `abortReason`.
 *   4. RECOVERY AUTHORIZATION — NOT decided here. Nothing in this file
 *      authorizes a successor dispatch.
 */

import { createAgentRuntime } from "@cline/agents";
import type {
	AgentMessage,
	ModelBehaviorTraceObservation,
} from "@cline/shared";
import { ModelBehaviorTraceRecorder } from "@cline/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { SessionRuntime } from "../orchestration/session-runtime-orchestrator";
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	getSdkAbortCauseSnapshots,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "./sdk-abort-cause-retention";
import {
	classifyAbortOrigin,
	classifyRetainedAbortOriginForSession,
	classifySnapshotAbortOrigin,
} from "./turn-abort-origin-classification";

/**
 * A provider whose stream stays IN FLIGHT until the request's abort signal
 * fires — what a REAL transport does when the operator cancels an in-flight
 * request.
 */
function makeHangingProvider() {
	return {
		async stream(request: {
			signal?: AbortSignal;
		}): Promise<AsyncIterable<Record<string, unknown>>> {
			const signal = request.signal;
			return {
				[Symbol.asyncIterator]() {
					return {
						next(): Promise<IteratorResult<Record<string, unknown>>> {
							if (signal?.aborted) {
								return Promise.reject(signal.reason);
							}
							return new Promise<IteratorResult<Record<string, unknown>>>(
								(_resolve, reject) => {
									signal?.addEventListener(
										"abort",
										() => reject(signal.reason),
										{
											once: true,
										},
									);
								},
							);
						},
					};
				},
			} as AsyncIterable<Record<string, unknown>>;
		},
	};
}

const TOOL = {
	name: "read_probe",
	description: "Return a deterministic probe value.",
	inputSchema: {
		type: "object" as const,
		properties: { value: { type: "string" } },
	},
	execute: async () => ({ output: "probe" }),
};

interface AbortedRun {
	readonly sessionId: string;
	readonly terminalStatus: string | undefined;
	readonly abortOrigin: string | undefined;
	readonly abortReason: string | undefined;
}

/**
 * Run ONE aborted turn through the REAL runtime and read the REAL retained
 * evidence back.
 */
async function runAbortedTurn(
	sessionId: string,
	origin: "explicit_abort_request" | "runtime_controlled_stop",
): Promise<AbortedRun> {
	const recorder = new ModelBehaviorTraceRecorder();
	recorder.setEnabled(true);
	setSdkAbortCauseRecordProvider(() => recorder.getRecords());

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
					...(observation.runId !== undefined
						? { runId: observation.runId }
						: {}),
					...(observation.iteration !== undefined
						? { iteration: observation.iteration }
						: {}),
					...(observation.modelRequestId !== undefined
						? { modelRequestId: observation.modelRequestId }
						: {}),
				},
				observation.payload as Record<string, unknown>,
			);
			observeSdkAbortCauseRecord(stored);
			captureSdkAbortCauseSnapshot(stored);
		};

	const sink = {
		isTraceEnabled: () => recorder.isEnabled(),
		onModelRequestStart: observe("model_request_start"),
		onModelRequestFinish: observe("model_request_finish"),
		onModelRequestError: observe("model_request_error"),
		onModelRequestAbort: observe("model_request_abort"),
		onRunAbortRequested: observe("run_abort_requested"),
		onRunTerminated: observe("run_terminated"),
	};

	const session = new SessionRuntime(
		{
			sessionId,
			providerId: "synthetic-preflight",
			modelId: "synthetic-preflight-model",
			modelBehaviorTraceSink: sink,
			tools: [TOOL],
			systemPrompt: "abort origin classification preflight",
		} as never,
		{
			createAgentRuntimeImpl: (runtimeConfig) =>
				createAgentRuntime({
					...runtimeConfig,
					model: makeHangingProvider() as never,
					tools: [TOOL as never],
				} as never),
		},
	);

	const prompt: AgentMessage = {
		id: `${sessionId}-1`,
		role: "user",
		content: [{ type: "text", text: "abort this run" }],
		createdAt: Date.now(),
	} as AgentMessage;

	const running = session.run(prompt);
	await new Promise((resolve) => setTimeout(resolve, 20));
	// The PUBLIC abort API. The origin is the production parameter the
	// orchestrator forwards to the runtime's abort-initiation seam.
	session.abort("probe abort reason", origin);
	await running.catch(() => {});

	const records = recorder.getRecords();
	const terminal = records.find((r) => r.event === "run_terminated");
	const originRecord = records.find((r) => r.event === "run_abort_requested");
	return {
		sessionId,
		terminalStatus:
			typeof terminal?.payload.status === "string"
				? terminal.payload.status
				: undefined,
		abortOrigin:
			typeof originRecord?.payload.abortOrigin === "string"
				? originRecord.payload.abortOrigin
				: undefined,
		abortReason:
			typeof originRecord?.payload.abortReason === "string"
				? originRecord.payload.abortReason
				: undefined,
	};
}

beforeEach(() => {
	_resetSdkAbortCauseRetention();
});

describe("ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — boundary classification (P1)", () => {
	it("classifies an operator abort and a runtime-initiated abort differently, from the retained origin alone", async () => {
		const operator = await runAbortedTurn(
			"session-op-abort",
			"explicit_abort_request",
		);
		const runtime = await runAbortedTurn(
			"session-rt-abort",
			"runtime_controlled_stop",
		);

		// (1) OCCURRENCE — both runs terminated abnormally, and the COARSE
		// terminal fact is IDENTICAL for the two origins. That is the
		// discriminator: the status alone cannot tell the two apart, so a
		// classification derived from it would be worthless.
		expect(["aborted", "failed"]).toContain(operator.terminalStatus);
		expect(["aborted", "failed"]).toContain(runtime.terminalStatus);
		expect(operator.terminalStatus).toBe(runtime.terminalStatus);

		// (2) ORIGIN — the REAL producer declared WHO requested the abort.
		expect(operator.abortOrigin).toBe("explicit_abort_request");
		expect(runtime.abortOrigin).toBe("runtime_controlled_stop");
		// (3) CAUSE — the bounded reason travels with the origin.
		expect(typeof operator.abortReason).toBe("string");

		// The retained snapshot carries the origin, and the classification
		// reads it from there.
		const operatorClass = classifyRetainedAbortOriginForSession(
			operator.sessionId,
			getSdkAbortCauseSnapshots(),
		);
		const runtimeClass = classifyRetainedAbortOriginForSession(
			runtime.sessionId,
			getSdkAbortCauseSnapshots(),
		);
		expect(operatorClass).toBe("operator_explicit_abort");
		expect(runtimeClass).toBe("runtime_internal_abort");
		expect(operatorClass).not.toBe(runtimeClass);

		// The snapshot-level classification agrees with the session-level one.
		const operatorSnapshot = getSdkAbortCauseSnapshots().find(
			(s) => s.identity.sessionId === operator.sessionId,
		);
		expect(classifySnapshotAbortOrigin(operatorSnapshot)).toBe(
			"operator_explicit_abort",
		);
	});

	it("does NOT classify from the terminal status: an absent origin stays unknown", () => {
		// A run that ended `aborted` is NOT thereby an operator cancel.
		expect(classifyAbortOrigin(undefined)).toBe("unknown");
		expect(classifyAbortOrigin("not_a_declared_origin")).toBe("unknown");
		// The closed vocabulary is honoured exactly.
		expect(classifyAbortOrigin("explicit_abort_request")).toBe(
			"operator_explicit_abort",
		);
		expect(classifyAbortOrigin("runtime_controlled_stop")).toBe(
			"runtime_internal_abort",
		);
		expect(classifyAbortOrigin("loop_detector_escalation")).toBe(
			"runtime_internal_abort",
		);
		expect(classifyAbortOrigin("session_disposal")).toBe(
			"runtime_internal_abort",
		);
		expect(classifyAbortOrigin("provider_exception")).toBe(
			"runtime_internal_abort",
		);
		expect(classifyAbortOrigin("unknown")).toBe("unknown");
	});
});
