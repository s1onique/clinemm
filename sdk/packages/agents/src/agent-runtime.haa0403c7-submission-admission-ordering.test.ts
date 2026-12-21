/**
 * ACT-CLINEMM-HAA-04-03-C7 — PHYSICAL ATTEMPT ADMISSION vs SUBMISSION
 * OBSERVATION ORDERING witness.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   At the REAL provider-dispatch seam, does an attempt that is DENIED by
 *   `enforcePhysicalAdmission()` still emit a submission-looking observation
 *   (`onProviderRequestSubmitted`) to the trace sink even though the local
 *   adapter (`config.model.stream`) is NEVER invoked?
 *
 * WHAT IS REAL
 * ------------
 *   - the REAL `AgentRuntime` dispatch seam (`openTaskLifecycleStream`);
 *   - the REAL task-scoped `ResourceAdmissionEnvelope` physical-attempt
 *     ceiling and the REAL `ResourceAdmissionError` refusal;
 *   - the REAL trace-sink ingress (`onProviderRequestSubmitted`).
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport (a deterministic scripted model). ZERO paid or
 *   live inference, no credentials, no network. The sink is an OBSERVATION
 *   SPY that records what the runtime actually emitted; it cannot influence
 *   admission or dispatch.
 */
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime } from "./index";

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];
	constructor(
		private readonly steps: Array<
			() => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>
		>,
	) {}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) {
			throw new Error(
				`UNAUTHORIZED DISPATCH: model request #${this.requests.length}`,
			);
		}
		return toAsyncIterable(step());
	}
}

async function* toAsyncIterable(
	events: Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	for await (const event of events) yield event;
}

const retryableFailure = (): AgentModelEvent[] => [
	{
		type: "finish",
		reason: "error",
		error: "503 upstream unavailable",
		errorClass: "unknown",
		errorRetryable: true,
	},
];

const success = (): AgentModelEvent[] => [
	{ type: "text-delta", text: "ok" },
	{ type: "finish", reason: "stop" },
];

interface SubmissionObservation {
	sessionId?: string;
	runId?: string;
	iteration?: number;
	preparationRequestId?: string;
	modelRequestId?: string;
	payload?: Record<string, unknown>;
}

function submissionSpy(): {
	sink: {
		onProviderRequestSubmitted: (o: SubmissionObservation) => void;
		onProviderRequestCompleted: (o: SubmissionObservation) => void;
	};
	submissions: SubmissionObservation[];
} {
	const submissions: SubmissionObservation[] = [];
	return {
		submissions,
		sink: {
			onProviderRequestSubmitted: (o: SubmissionObservation) => {
				submissions.push(o);
			},
			onProviderRequestCompleted: () => {},
		},
	};
}

describe("ACT-CLINEMM-HAA-04-03-C7 — admission denial must not certify a submission", () => {
	it("C7-RED-PHYSICAL-1: a denied physical attempt past the retry ceiling emits NO submission observation", async () => {
		const MAX_PHYSICAL = 2;
		const model = new ScriptedModel(
			Array.from({ length: 40 }, () => retryableFailure),
		);
		const { sink, submissions } = submissionSpy();
		const runtime = new AgentRuntime({
			model,
			maxIterations: 500,
			resourceLimits: { maxPhysicalAttempts: MAX_PHYSICAL },
			sessionId: "SESSION-HAA0403C7-PHYSICAL",
			modelBehaviorTraceSink: sink,
		} as never);

		const result = await runtime.run("go");

		// The physical ceiling still binds the REAL adapter invocations.
		expect(model.requests.length).toBe(MAX_PHYSICAL);
		expect(result.status).toBe("failed");
		const error = result.error as Error | undefined;
		expect(error?.name).toBe("ResourceAdmissionError");
		expect(String(error?.message)).toContain("PHYSICAL_ATTEMPT_LIMIT_EXHAUSTED");

		// Every emitted submission observation must correspond to ONE actual
		// adapter invocation: a denied attempt is not a submission.
		const submissionIds = submissions.map((s) => s.modelRequestId).filter(Boolean);
		expect(new Set(submissionIds).size).toBe(submissions.length);
		expect(submissions.length).toBe(model.requests.length);
	});

	it("C7-CONTROL-PHYSICAL-1: an admitted attempt that fails AFTER invocation is still ONE submission observation", async () => {
		const model = new ScriptedModel([success]);
		const { sink, submissions } = submissionSpy();
		const runtime = new AgentRuntime({
			model,
			maxIterations: 1,
			sessionId: "SESSION-HAA0403C7-PHYSICAL-CONTROL",
			modelBehaviorTraceSink: sink,
		} as never);

		await runtime.run("go");

		expect(model.requests.length).toBe(1);
		expect(submissions.length).toBe(1);
	});

	it("C7-CONTROL-PHYSICAL-2: a NON-retryable provider error observed AFTER invocation stays ONE invocation and ONE submission observation", async () => {
		const model = new ScriptedModel([
			() => [
				{
					type: "finish",
					reason: "error",
					error: "400 bad request",
					errorClass: "auth",
				},
			],
		]);
		const { sink, submissions } = submissionSpy();
		const runtime = new AgentRuntime({
			model,
			maxIterations: 1,
			sessionId: "SESSION-HAA0403C7-PHYSICAL-CONTROL-2",
			modelBehaviorTraceSink: sink,
		} as never);

		const result = await runtime.run("go");

		expect(result.status).toBe("failed");
		expect(model.requests.length).toBe(1);
		expect(submissions.length).toBe(1);
	});
});
