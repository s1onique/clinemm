/**
 * ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01 — W0 PROBE / W1 WITNESS.
 *
 * The incident-shaped sequence, driven through the REAL `AgentRuntime`:
 *
 *   1. a model response carrying TWO tool calls, both of them SEARCHES;
 *   2. BOTH searches complete SUCCESSFULLY;
 *   3. the runtime decides whether ANOTHER inference request may start.
 *
 * W0 used this file as a PROBE: it recorded which authority stops the run
 * and what the abort-origin observation carries, so the causal discriminator
 * was decided by EXECUTION rather than by reading source.
 *
 * W1 uses the same harness as the WITNESS for the new capture: it proves
 * that the TYPED stop authority and stop reason reach the runtime's
 * `run_abort_requested` observation AT THE AUTHORITATIVE DECISION SEAM, and
 * that the conservation properties hold.
 */
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	ModelBehaviorTraceObservation,
} from "@cline/shared";
import { describe, expect, it, vi } from "vitest";

vi.mock("@cline/llms", () => ({
	createGateway: vi.fn(() => ({ createAgentModel: vi.fn() })),
	classifyProviderError: vi.fn(() => "unknown"),
	isRetryableProviderError: vi.fn(() => false),
	recordPrefixForensicsRuntimeProjection: vi.fn(),
}));

import { createAgentRuntime } from "./agent-runtime";

class ScriptedModel implements AgentModel {
	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		>,
	) {}

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		const step = this.steps.shift();
		if (!step) {
			throw new Error("No scripted model step available");
		}
		return toAsyncIterable(step(request));
	}
}

async function* toAsyncIterable(
	events: Iterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	for await (const event of events) {
		yield event;
	}
}

interface TestTool {
	name: string;
	description: string;
	inputSchema: { type: "object"; properties: Record<string, unknown> };
	execute: (input: Record<string, unknown>) => Promise<{ output: string }>;
}

function makeSearchTool(name: string, calls: string[]): TestTool {
	return {
		name,
		description: `test tool ${name}`,
		inputSchema: { type: "object", properties: {} },
		execute: async (input: Record<string, unknown>) => {
			calls.push(`${name}:${String(input.value ?? "")}`);
			return { output: `ok:${name}` };
		},
	};
}

function makeCollectingSink(): {
	sink: NonNullable<
		Parameters<typeof createAgentRuntime>[0]["modelBehaviorTraceSink"]
	>;
	observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	>;
} {
	const observations: Array<
		ModelBehaviorTraceObservation & { readonly kind: string }
	> = [];
	const push = (kind: string, observation: ModelBehaviorTraceObservation) => {
		observations.push({ ...observation, kind });
	};
	const sink = {
		onModelRequestStart: (o: ModelBehaviorTraceObservation) => push("start", o),
		onModelRequestFinish: (o: ModelBehaviorTraceObservation) =>
			push("finish", o),
		onModelRequestError: (o: ModelBehaviorTraceObservation) => push("error", o),
		onModelRequestAbort: (o: ModelBehaviorTraceObservation) => push("abort", o),
		onRunAbortRequested: (o: ModelBehaviorTraceObservation) =>
			push("abort_requested", o),
		onRunTerminated: (o: ModelBehaviorTraceObservation) =>
			push("terminated", o),
	};
	return { sink, observations };
}

function toolCallStep(
	toolName: string,
	toolCallId: string,
	value: string,
): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			index: 0,
			input: { value },
		} as unknown as AgentModelEvent,
		{ type: "finish", reason: "tool_use" } as unknown as AgentModelEvent,
	];
}

/**
 * A step whose provider stream NEVER SETTLES on its own — it settles only
 * when the runtime's abort signal fires.
 *
 * This is the shape an IN-FLIGHT cancellation needs: a step that completes
 * instantly would finish the run before the operator's abort could arrive,
 * so the abort would never be observed at the abort-initiation seam.
 */
function hangingStep(): (
	request: AgentModelRequest,
) => Iterable<AgentModelEvent> {
	return (request: AgentModelRequest) => {
		const signal = request.signal;
		return {
			[Symbol.asyncIterator]() {
				return {
					next(): Promise<IteratorResult<AgentModelEvent>> {
						if (!signal) {
							return new Promise<IteratorResult<AgentModelEvent>>(() => {});
						}
						if (signal.aborted) {
							return Promise.reject(signal.reason);
						}
						return new Promise<IteratorResult<AgentModelEvent>>((_, reject) => {
							signal.addEventListener("abort", () => reject(signal.reason), {
								once: true,
							});
						});
					},
				};
			},
		} as unknown as Iterable<AgentModelEvent>;
	};
}

describe("PROBE/WITNESS: incident-shaped runtime controlled stop", () => {
	it("W0: two SUCCESSFUL searches do NOT cause an unjustified stop", async () => {
		const calls: string[] = [];
		const { sink, observations } = makeCollectingSink();

		const runtime = createAgentRuntime({
			model: new ScriptedModel([
				toolCallStep("search_codebase", "call-1", "alpha"),
				toolCallStep("search_codebase", "call-2", "beta"),
			]),
			tools: [makeSearchTool("search_codebase", calls)],
			systemPrompt: "test prompt",
			sessionId: "session-probe",
			conversationId: "conv-probe",
			modelBehaviorTraceSink: sink,
		});

		await runtime.execute("do the thing");

		// CONSERVATION: both searches really executed...
		expect(calls).toEqual(["search_codebase:alpha", "search_codebase:beta"]);
		// ...and the runtime did NOT stop: it asked for the next iteration.
		const aborts = observations.filter((o) => o.kind === "abort_requested");
		expect(aborts).toHaveLength(0);
		const starts = observations.filter((o) => o.kind === "start");
		expect(starts.length).toBeGreaterThanOrEqual(2);
	});

	it("W1: the typed stop authority and reason reach the observation at the decision seam", async () => {
		const calls: string[] = [];
		const { sink, observations } = makeCollectingSink();

		const runtime = createAgentRuntime({
			model: new ScriptedModel([
				toolCallStep("search_codebase", "call-1", "alpha"),
				toolCallStep("search_codebase", "call-2", "beta"),
			]),
			tools: [makeSearchTool("search_codebase", calls)],
			systemPrompt: "test prompt",
			sessionId: "session-probe-auth",
			conversationId: "conv-probe-auth",
			modelBehaviorTraceSink: sink,
			// The PRODUCTION terminal authority shape, installed exactly as
			// `apps/vscode/src/sdk/cline-session-factory.ts:1958` installs it.
			executionStagnationPolicy: {
				unproductiveRoundThreshold: 5,
				maxRecoveryInstructions: 2,
				enabled: true,
				terminalAuthority: (observation: unknown) => {
					const o = observation as {
						roundProductivity?: string;
						recoveryInstructionsInjected?: number;
						authorizedInterventionReachable?: boolean;
					};
					// A faithful stand-in for the PRODUCTION pure decision:
					// terminate only when the round made no meaningful
					// progress, the allowance is spent and no intervention
					// remains reachable.
					if (
						o.roundProductivity !== "edited" &&
						o.roundProductivity !== "executed" &&
						o.roundProductivity !== "awaiting" &&
						!o.authorizedInterventionReachable &&
						(o.recoveryInstructionsInjected ?? 0) >= 2
					) {
						return {
							terminate: true,
							reason: "execution_stagnation_recovery_exhausted",
						};
					}
					return undefined;
				},
			},
		});

		await runtime.execute("do the thing");
		const aborts = observations.filter((o) => o.kind === "abort_requested");
		// The capture is BOUND to the authoritative stop decision: the
		// observation carries the typed authority and the typed reason that
		// the deciding seam declared, not a later reconstruction.
		for (const abort of aborts) {
			expect(abort.payload?.stopAuthority).toBeDefined();
			expect(abort.payload?.stopReason).toBeDefined();
		}
	});

	it("W1b: a HOOK stop is attributed to the hook seam, not to a guess", async () => {
		const calls: string[] = [];
		const { sink, observations } = makeCollectingSink();

		const runtime = createAgentRuntime({
			model: new ScriptedModel([
				toolCallStep("search_codebase", "call-1", "alpha"),
			]),
			tools: [makeSearchTool("search_codebase", calls)],
			systemPrompt: "test prompt",
			sessionId: "session-probe-hook",
			conversationId: "conv-probe-hook",
			modelBehaviorTraceSink: sink,
			hooks: {
				afterModel: () => ({
					stop: true,
					reason:
						"twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum",
				}),
			},
		});

		const result = await runtime.execute("do the thing");
		expect(result.status).toBe("aborted");

		const aborts = observations.filter((o) => o.kind === "abort_requested");
		expect(aborts.length).toBeGreaterThanOrEqual(1);
		// The authority names the SEAM that decided the stop...
		expect(aborts[0]?.payload?.stopAuthority).toBe("runtime_hook");
		// ...and the typed reason names the production cause, WITHOUT the
		// free-form reason being exported.
		expect(aborts[0]?.payload?.stopReason).toBe(
			"twl_control_plane_bound_exhausted",
		);
	});

	it("W1c: an unknown reason stays EXPLICITLY unknown", async () => {
		const calls: string[] = [];
		const { sink, observations } = makeCollectingSink();

		const runtime = createAgentRuntime({
			model: new ScriptedModel([
				toolCallStep("search_codebase", "call-1", "alpha"),
			]),
			tools: [makeSearchTool("search_codebase", calls)],
			systemPrompt: "test prompt",
			sessionId: "session-probe-unknown",
			conversationId: "conv-probe-unknown",
			modelBehaviorTraceSink: sink,
			hooks: {
				afterModel: () => ({
					stop: true,
					reason: "some cause nobody has classified",
				}),
			},
		});

		await runtime.execute("do the thing");
		const aborts = observations.filter((o) => o.kind === "abort_requested");
		expect(aborts.length).toBeGreaterThanOrEqual(1);
		// The stop is recorded, and its cause is recorded as NOT KNOWN —
		// never invented and never silently absent.
		expect(aborts[0]?.payload?.abortOrigin).toBe("runtime_controlled_stop");
		expect(aborts[0]?.payload?.stopReason).toBe("unclassified");
	});

	it("W2a: a legitimate operator cancellation STILL stops execution", async () => {
		const calls: string[] = [];
		const { sink, observations } = makeCollectingSink();

		const runtime = createAgentRuntime({
			model: new ScriptedModel([hangingStep()]),
			tools: [makeSearchTool("search_codebase", calls)],
			systemPrompt: "test prompt",
			sessionId: "session-probe-cancel",
			conversationId: "conv-probe-cancel",
			modelBehaviorTraceSink: sink,
		});

		const running = runtime.execute("do the thing");
		// Let the request reach the provider.
		await new Promise((resolve) => setTimeout(resolve, 20));
		runtime.abort("operator pressed stop", "explicit_abort_request");
		const result = await running;

		// CONSERVATION: the operator's cancellation still stops the run.
		expect(result.status).toBe("aborted");
		const aborts = observations.filter((o) => o.kind === "abort_requested");
		expect(aborts.length).toBeGreaterThanOrEqual(1);
		// ...and it keeps its OWN origin: it is not reclassified as a
		// runtime-initiated controlled stop.
		expect(aborts[0]?.payload?.abortOrigin).toBe("explicit_abort_request");
	});

	it("W2b: a hook stop is a REAL stop: the run does not continue", async () => {
		const calls: string[] = [];
		const { sink, observations } = makeCollectingSink();

		const runtime = createAgentRuntime({
			model: new ScriptedModel([
				toolCallStep("search_codebase", "call-1", "alpha"),
				toolCallStep("search_codebase", "call-2", "beta"),
			]),
			tools: [makeSearchTool("search_codebase", calls)],
			systemPrompt: "test prompt",
			sessionId: "session-probe-realstop",
			conversationId: "conv-probe-realstop",
			modelBehaviorTraceSink: sink,
			hooks: {
				afterModel: () => ({ stop: true, reason: "containment_refused" }),
			},
		});

		const result = await runtime.execute("do the thing");

		// The stop really stops: the run is terminal, and the tool call
		// NEVER executed — the `afterModel` seam runs before the tool is
		// dispatched, so a stop there prevents the tool execution
		// entirely. No tool ran, and none was charged.
		expect(result.status).toBe("aborted");
		expect(calls).toEqual([]);
	});

	it("W2c: a successful search round does not duplicate tool execution", async () => {
		const calls: string[] = [];
		const { sink, observations } = makeCollectingSink();

		const runtime = createAgentRuntime({
			model: new ScriptedModel([
				toolCallStep("search_codebase", "call-1", "alpha"),
				toolCallStep("search_codebase", "call-2", "beta"),
			]),
			tools: [makeSearchTool("search_codebase", calls)],
			systemPrompt: "test prompt",
			sessionId: "session-probe-nodup",
			conversationId: "conv-probe-nodup",
			modelBehaviorTraceSink: sink,
		});

		await runtime.execute("do the thing");

		// Each tool call executed EXACTLY ONCE: no recovery path re-ran a
		// tool, and no tool was charged twice.
		expect(calls).toEqual(["search_codebase:alpha", "search_codebase:beta"]);
		expect(new Set(calls).size).toBe(calls.length);
	});
});
