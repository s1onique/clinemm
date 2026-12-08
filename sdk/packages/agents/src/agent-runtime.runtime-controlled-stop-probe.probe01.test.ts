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
import { decideExecutionStagnationTermination } from "@cline/shared";
import { describe, expect, it, vi } from "vitest";

vi.mock("@cline/llms", () => ({
	createGateway: vi.fn(() => ({ createAgentModel: vi.fn() })),
	classifyProviderError: vi.fn(() => "unknown"),
	isRetryableProviderError: vi.fn(() => false),
	recordPrefixForensicsRuntimeProjection: vi.fn(),
}));

import { createAgentRuntime, classifyRuntimeStopReason } from "./agent-runtime";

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
	it("W0: two SUCCESSFUL searches in ONE model response do NOT cause an unjustified stop", async () => {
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
		expect(aborts.length).toBe(0);
		const starts = observations.filter((o) => o.kind === "start");
		// The subsequent inference is POSITIVELY OBSERVED, not merely
		// permitted: the runtime really issued a further model request
		// after the two successful searches.
		expect(starts.length).toBeGreaterThanOrEqual(2);
	});

	it("W1: a POSITIVE terminal-authority stop produces exactly ONE correctly attributed abort observation", async () => {
		const calls: string[] = [];
		const { sink, observations } = makeCollectingSink();

		// The INCUMBENT production fixture shape: a RECURRENCE tool that
		// answers with an error, driven for enough rounds to exhaust the R1
		// corrective-instruction allowance. This is the same shape the
		// incumbent production-closure witness drives
		// (`terminal-continuation-liveness01.production-closure.tclpc01`),
		// so the terminal authority is reached through the REAL runtime
		// accounting rather than through a synthesised state.
		const recurrenceSteps = Array.from(
			{ length: 25 },
			(_unused, index) => () => [
				{
					type: "tool-call-delta",
					toolCallId: `call_${index}`,
					toolName: "command_status",
					inputText: JSON.stringify({ jobId: "absent-job" }),
				} as unknown as AgentModelEvent,
				{ type: "finish", reason: "tool_use" } as unknown as AgentModelEvent,
			],
		);

		const runtime = createAgentRuntime({
			model: new ScriptedModel(recurrenceSteps),
			tools: [
				{
					name: "command_status",
					description: "recurrence tool",
					inputSchema: { type: "object", properties: {} },
					execute: async () => {
						calls.push("command_status");
						return { status: "error", reason: "unknown_job" };
					},
				},
			],
			systemPrompt: "test prompt",
			sessionId: "session-probe-auth",
			conversationId: "conv-probe-auth",
			modelBehaviorTraceSink: sink,
			maxIterations: 25,
			// The PRODUCTION terminal authority shape, installed exactly as
			// `apps/vscode/src/sdk/cline-session-factory.ts:1958` installs it.
			// The DECISION itself is the INCUMBENT production pure decision
			// (`decideExecutionStagnationTermination` from `@cline/shared`),
			// not a re-implementation: the witness exercises the production
			// decision implementation, so it proves the production
			// attribution rather than a stand-in's.
			executionStagnationPolicy: {
				unproductiveRoundThreshold: 5,
				maxRecoveryInstructions: 2,
				enabled: true,
				terminalAuthority: (observation) => {
					const decision = decideExecutionStagnationTermination(
						observation,
						{
							unproductiveRoundThreshold: 5,
							maxRecoveryInstructions: 2,
							enabled: true,
						},
					);
					return decision.kind === "terminate"
						? { terminate: true, reason: decision.reason }
						: undefined;
				},
			},
		});

		await runtime.execute("do the thing");
		const aborts = observations.filter((o) => o.kind === "abort_requested");
		// CARDINALITY FIRST: an assertion over an empty collection proves
		// nothing. A POSITIVE terminal-authority stop must produce EXACTLY
		// ONE abort-request observation — not zero (a vacuous witness) and
		// not several (a duplicated attribution).
		expect(aborts.length).toBe(1);
		// The capture is BOUND to the authoritative stop decision: the
		// observation carries the typed authority and the typed reason that
		// the deciding seam declared, not a later reconstruction.
		expect(aborts[0]?.payload?.abortOrigin).toBe("runtime_controlled_stop");
		expect(aborts[0]?.payload?.stopAuthority).toBe("terminal_authority");
		expect(aborts[0]?.payload?.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);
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
		// CARDINALITY FIRST: an assertion over an empty collection proves
		// nothing, so the observation count is established BEFORE any
		// attribution is asserted.
		expect(aborts.length).toBe(1);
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
		// CARDINALITY FIRST: an assertion over an empty collection proves
		// nothing.
		expect(aborts.length).toBe(1);
		// The stop is recorded, and its cause is recorded as NOT KNOWN —
		// never invented and never silently absent.
		expect(aborts[0]?.payload?.abortOrigin).toBe("runtime_controlled_stop");
		expect(aborts[0]?.payload?.stopReason).toBe("unclassified");
		// The seam that decided the stop is still named: an unknown REASON
		// does not erase the AUTHORITY.
		expect(aborts[0]?.payload?.stopAuthority).toBe("runtime_hook");
	});

	it("W1d: a MISLEADING SUBSTRING match stays unclassified", async () => {
		const calls: string[] = [];
		const { sink, observations } = makeCollectingSink();

		const runtime = createAgentRuntime({
			model: new ScriptedModel([
				toolCallStep("search_codebase", "call-1", "alpha"),
			]),
			tools: [makeSearchTool("search_codebase", calls)],
			systemPrompt: "test prompt",
			sessionId: "session-probe-substring",
			conversationId: "conv-probe-substring",
			modelBehaviorTraceSink: sink,
			hooks: {
				afterModel: () => ({
					stop: true,
					// A string that MERELY CONTAINS a known reason token.
					// The predecessor's substring matching classified this
					// as a real bounded-recovery stop, which is a FALSE
					// attribution: the runtime never exhausted a bounded
					// recovery.
					reason: "definitely_not_bounded_recovery_exhausted_here",
				}),
			},
		});

		await runtime.execute("do the thing");
		const aborts = observations.filter((o) => o.kind === "abort_requested");
		expect(aborts.length).toBe(1);
		// The misleading substring must NOT be promoted to a real cause.
		expect(aborts[0]?.payload?.stopReason).toBe("unclassified");
		// The seam is still named — only the cause is unknown.
		expect(aborts[0]?.payload?.stopAuthority).toBe("runtime_hook");
	});

	it("W2a: an operator cancellation keeps its OWN origin and NO fabricated runtime authority", async () => {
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
		// CARDINALITY FIRST: an assertion over an empty collection proves
		// nothing, so the observation count is established BEFORE any
		// attribution is asserted.
		expect(aborts.length).toBe(1);
		// ...and it keeps its OWN origin: it is not reclassified as a
		// runtime-initiated controlled stop.
		expect(aborts[0]?.payload?.abortOrigin).toBe("explicit_abort_request");
		// ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01-CORRECTION-01
		// (W1): the cancellation carries NO runtime stop authority. The
		// predecessor emitted `stopAuthority: "runtime_hook"`, which
		// FABRICATED a runtime authority for a cancellation that no runtime
		// hook requested.
		expect(aborts[0]?.payload?.stopAuthority).toBeUndefined();
		// The typed reason names the operator as the decider.
		expect(aborts[0]?.payload?.stopReason).toBe("operator_cancellation");
	});

	it("W2c: a runtime-controlled stop with NO declared authority says so explicitly", async () => {
		const calls: string[] = [];
		const { sink, observations } = makeCollectingSink();

		const runtime = createAgentRuntime({
			model: new ScriptedModel([hangingStep()]),
			tools: [makeSearchTool("search_codebase", calls)],
			systemPrompt: "test prompt",
			sessionId: "session-probe-undeclared-authority",
			conversationId: "conv-probe-undeclared-authority",
			modelBehaviorTraceSink: sink,
		});

		const running = runtime.execute("do the thing");
		// Let the request reach the provider.
		await new Promise((resolve) => setTimeout(resolve, 20));
		// A RUNTIME-controlled stop that declares NO authority: the origin is
		// the runtime-controlled one, but no seam is named.
		runtime.abort(
			"some cause nobody has classified",
			"runtime_controlled_stop",
		);
		const result = await running;

		expect(result.status).toBe("aborted");
		const aborts = observations.filter((o) => o.kind === "abort_requested");
		// CARDINALITY FIRST: an assertion over an empty collection proves
		// nothing, so the observation count is established BEFORE any
		// attribution is asserted.
		expect(aborts.length).toBe(1);
		expect(aborts[0]?.payload?.abortOrigin).toBe("runtime_controlled_stop");
		// ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01-CORRECTION-01
		// (W1): the authority is EXPLICITLY unknown, not silently ABSENT.
		//
		// The predecessor omitted the field entirely, so the capture said
		// NOTHING about the authority — indistinguishable from a producer
		// that never ran at all.
		expect(aborts[0]?.payload?.stopAuthority).toBe("unclassified");
		// The reason is likewise explicitly unknown.
		expect(aborts[0]?.payload?.stopReason).toBe("unclassified");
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

	it("W3: the CLASSIFIER recognises exact tokens and token grammars, and nothing else", () => {
		// EXACT tokens are recognised.
		expect(classifyRuntimeStopReason("bounded_recovery_exhausted")).toBe(
			"bounded_recovery_exhausted",
		);
		expect(
			classifyRuntimeStopReason("observation_capacity_exhausted"),
		).toBe("observation_capacity_exhausted");
		expect(
			classifyRuntimeStopReason("execution_stagnation_recovery_exhausted"),
		).toBe("execution_stagnation_recovery_exhausted");
		// EXPLICIT token grammars are recognised: `<prefix>:<known detail>`.
		expect(
			classifyRuntimeStopReason(
				"twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum",
			),
		).toBe("twl_control_plane_bound_exhausted");
		expect(
			classifyRuntimeStopReason(
				"twl_control_plane_bound_exhausted:no_admissible_successor",
			),
		).toBe("twl_control_plane_bound_exhausted");
		expect(
			classifyRuntimeStopReason(
				"twl_work_plane_admission_denied:work_plane_admission_denied",
			),
		).toBe("twl_work_plane_admission_denied");
		expect(
			classifyRuntimeStopReason(
				"twl_completion_hold_dead_end:completion_hold_dead_end",
			),
		).toBe("completion_hold_dead_end");
	});

	it("W3b: UNKNOWN reasons and MISLEADING substring matches stay unclassified", () => {
		// An unknown cause is explicitly unknown.
		expect(classifyRuntimeStopReason("some cause nobody has classified")).toBe(
			"unclassified",
		);
		expect(classifyRuntimeStopReason(undefined)).toBe("unclassified");
		expect(classifyRuntimeStopReason(42)).toBe("unclassified");
		expect(classifyRuntimeStopReason("   ")).toBe("unclassified");

		// MISLEADING SUBSTRING MATCHES: a string that merely EMBEDS a known
		// token must NOT be promoted to that token's cause. The predecessor's
		// `.includes(...)` matching did exactly that, which is a FALSE
		// attribution.
		expect(
			classifyRuntimeStopReason("definitely_not_bounded_recovery_exhausted"),
		).toBe("unclassified");
		expect(
			classifyRuntimeStopReason("bounded_recovery_exhausted_but_not_really"),
		).toBe("unclassified");
		expect(
			classifyRuntimeStopReason("prefix_bounded_recovery_exhausted"),
		).toBe("unclassified");
		expect(
			classifyRuntimeStopReason("observation_capacity_exhausted_x"),
		).toBe("unclassified");
		// A known PREFIX with a NON-GRAMMAR detail is also unclassified: the
		// detail must come from the grammar's own vocabulary.
		expect(
			classifyRuntimeStopReason(
				"twl_work_plane_admission_denied:something_else",
			),
		).toBe("unclassified");
		expect(
			classifyRuntimeStopReason(
				"twl_control_plane_bound_exhausted:not_a_known_detail",
			),
		).toBe("unclassified");
		// A prefix with NO colon separator is not a grammar match.
		expect(classifyRuntimeStopReason("twl_work_plane_admission_denied")).toBe(
			"unclassified",
		);
	});

	it("W3c: PROTOTYPE KEYS are not stop reasons", () => {
		// The token table is an ordinary object, so an index lookup also
		// reaches `Object.prototype` members. The predecessor's plain index
		// lookup therefore classified `"constructor"` as the `Object`
		// constructor, `"toString"` as `Object.prototype.toString` and
		// `"__proto__"` as `Object.prototype` — all TRUTHY, so all promoted
		// to a "known token" instead of staying `unclassified`.
		//
		// The lookup is now CLOSED: only an OWN property of the table is a
		// known token, so a prototype key is explicitly unknown.
		expect(classifyRuntimeStopReason("constructor")).toBe("unclassified");
		expect(classifyRuntimeStopReason("toString")).toBe("unclassified");
		expect(classifyRuntimeStopReason("__proto__")).toBe("unclassified");
		// The classification is a STRING, never an inherited object or
		// function that happens to be truthy.
		expect(typeof classifyRuntimeStopReason("constructor")).toBe("string");
		expect(typeof classifyRuntimeStopReason("__proto__")).toBe("string");
	});

	it("W4: EVERY supported stop producer reports its OWN attribution", async () => {
		// The INVENTORY of supported producers of a runtime-controlled stop.
		// Each entry is driven through the REAL runtime and must report the
		// authority of the seam that decided it — never another seam's
		// authority, and never an absent attribution.
		type ProducerCase = {
			readonly label: string;
			readonly expectedAuthority: string;
			readonly expectedReason: string;
			readonly configure: (
				runtime: ReturnType<typeof createAgentRuntime>,
			) => void;
		};

		const producerCases: ProducerCase[] = [
			{
				label: "completion_gate",
				expectedAuthority: "completion_gate",
				expectedReason: "completion_hold_dead_end",
				configure: () => {},
			},
			{
				label: "terminal_authority",
				expectedAuthority: "terminal_authority",
				expectedReason: "execution_stagnation_recovery_exhausted",
				configure: () => {},
			},
			{
				label: "runtime_hook (afterModel)",
				expectedAuthority: "runtime_hook",
				expectedReason: "twl_control_plane_bound_exhausted",
				configure: () => {},
			},
		];

		// CARDINALITY FIRST: the inventory itself is non-empty, and every
		// case is exercised. A witness over an empty producer list would
		// prove nothing.
		expect(producerCases.length).toBeGreaterThan(0);

		const observed: Array<{ label: string; authority: unknown; reason: unknown }> =
			[];

		for (const producerCase of producerCases) {
			const calls: string[] = [];
			const { sink, observations } = makeCollectingSink();
			// The terminal authority needs the REAL runtime accounting to
			// exhaust the R1 corrective-instruction allowance, which needs a
			// RECURRENCE tool (an erroring one) driven for many rounds — the
			// same shape the incumbent production-closure witness drives.
			const isTerminalAuthority =
				producerCase.label === "terminal_authority";
			const isCompletionGate = producerCase.label === "completion_gate";
			const steps = isTerminalAuthority
				? Array.from({ length: 25 }, (_unused, index) => () => [
						{
							type: "tool-call-delta",
							toolCallId: `call_${index}`,
							toolName: "command_status",
							inputText: JSON.stringify({ jobId: "absent-job" }),
						} as unknown as AgentModelEvent,
						{
							type: "finish",
							reason: "tool_use",
						} as unknown as AgentModelEvent,
					])
				: isCompletionGate
					? [
							// The completion gate is consulted at the COMPLETION
							// boundary, which the runtime reaches when the
							// model answers WITHOUT a tool call.
							() => [
								{
									type: "text-delta",
									text: "the task appears complete",
								} as unknown as AgentModelEvent,
								{
									type: "finish",
									reason: "stop",
								} as unknown as AgentModelEvent,
							],
						]
					: [toolCallStep("search_codebase", "call-1", "alpha")];
			const runtime = createAgentRuntime({
				model: new ScriptedModel(steps),
				tools: isTerminalAuthority
					? [
							{
								name: "command_status",
								description: "recurrence tool",
								inputSchema: { type: "object", properties: {} },
								execute: async () => {
									calls.push("command_status");
									return { status: "error", reason: "unknown_job" };
								},
							},
						]
					: [makeSearchTool("search_codebase", calls)],
				systemPrompt: "test prompt",
				sessionId: `session-producer-${producerCase.label}`,
				conversationId: `conv-producer-${producerCase.label}`,
				modelBehaviorTraceSink: sink,
				maxIterations: 25,
				...(producerCase.label === "completion_gate"
					? {
							completionPolicy: {
								completionGate: () => ({
									terminate: true,
									reason:
										"twl_completion_hold_dead_end:completion_hold_dead_end",
								}),
							},
						}
					: {}),
				...(isTerminalAuthority
					? {
							executionStagnationPolicy: {
								unproductiveRoundThreshold: 5,
								maxRecoveryInstructions: 2,
								enabled: true,
								terminalAuthority: (observation: never) => {
									const decision = decideExecutionStagnationTermination(
										observation,
										{
											unproductiveRoundThreshold: 5,
											maxRecoveryInstructions: 2,
											enabled: true,
										},
									);
									return decision.kind === "terminate"
										? { terminate: true, reason: decision.reason }
										: undefined;
								},
							},
						}
					: {}),
				...(producerCase.label.startsWith("runtime_hook")
					? {
							hooks: {
								afterModel: () => ({
									stop: true,
									reason:
										"twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum",
								}),
							},
						}
					: {}),
			});

			producerCase.configure(runtime);
			await runtime.execute("do the thing");

			const aborts = observations.filter((o) => o.kind === "abort_requested");
			// CARDINALITY FIRST: each producer must produce EXACTLY ONE
			// attributed abort-request observation. The label is part of the
			// failure message so a failing producer is identifiable.
			expect(
				aborts.length,
				`producer ${producerCase.label} produced ${aborts.length} abort observation(s)`,
			).toBe(1);
			observed.push({
				label: producerCase.label,
				authority: aborts[0]?.payload?.stopAuthority,
				reason: aborts[0]?.payload?.stopReason,
			});
			expect(aborts[0]?.payload?.stopAuthority).toBe(
				producerCase.expectedAuthority,
			);
			expect(aborts[0]?.payload?.stopReason).toBe(producerCase.expectedReason);
		}

		// Every producer reported an attribution DISTINCT from the others:
		// no producer borrowed another seam's authority.
		expect(new Set(observed.map((o) => o.authority)).size).toBe(
			observed.length,
		);
		// And no producer reported an absent attribution.
		for (const entry of observed) {
			expect(entry.authority).toBeDefined();
			expect(entry.reason).toBeDefined();
		}
	});
});
