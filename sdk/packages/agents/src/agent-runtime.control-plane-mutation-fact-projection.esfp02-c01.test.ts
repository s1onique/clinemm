/**
 * ESFP-02-C01 — NEW P0: CROSS-TOOL OUTPUT CONSERVATION.
 *
 * THE DEFECT THIS WITNESS MEASURES
 * -------------------------------
 * The committed runtime applies `stripControlPlaneMutationFact(result.output)`
 * UNCONDITIONALLY to every tool result, at the model-facing boundary
 * (`agent-runtime.ts`, the `executePreparedTool` tool-result projection).
 *
 * That projection was authored for ONE producer: the trusted native
 * mutation tools (`editor`, `apply_patch`), whose result envelope carries
 * the control-plane `mutation` fact. But the strip is applied to EVERY
 * tool result, so an UNRELATED structured tool output that legitimately
 * carries its own `mutation` field loses that field before the model ever
 * sees it.
 *
 * The result is a silent, cross-tool data loss: the model receives a
 * DIFFERENT structured output than the tool actually produced.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   REAL_PRODUCTION_SEAM:
 *     - the REAL `AgentRuntime`;
 *     - the REAL model-facing request assembly (the `AgentModelRequest`
 *       the runtime hands to the model, with its `tool-result` parts);
 *     - the REAL `tool-result` projection the runtime applies.
 *
 *   SYNTHETIC:
 *     - the scripted model (it only decides WHICH round to request);
 *     - the tool executors (they return the output shapes under test).
 *
 * The scripted model is NOT the subject: the subject is the REQUEST the
 * runtime assembled. The witness reads the request the runtime really
 * built, so a defect in the runtime's own projection is observed, not
 * simulated.
 */
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import { toProviderVisibleMessages } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime } from "./index";

// ---------------------------------------------------------------------------
// THE REQUEST-SIDE OBSERVATION
// ---------------------------------------------------------------------------

/**
 * The model-facing `tool-result` output for the given tool call, read from
 * the request the runtime ASSEMBLED.
 *
 * This is the DECISIVE observation: the value the model actually receives.
 */
function toolResultOutput(
	request: AgentModelRequest,
	toolCallId: string,
): unknown {
	for (const message of request.messages) {
		for (const part of message.content) {
			if (part.type !== "tool-result") {
				continue;
			}
			if (part.toolCallId === toolCallId) {
				return part.output;
			}
		}
	}
	return undefined;
}

/** Every `tool-result` output in the request, in order. */
function toolResultOutputs(request: AgentModelRequest): unknown[] {
	const outputs: unknown[] = [];
	for (const message of request.messages) {
		for (const part of message.content) {
			if (part.type === "tool-result") {
				outputs.push(part.output);
			}
		}
	}
	return outputs;
}

/**
 * The WIRE `tool_result` content for the given tool call, read from the
 * provider-visible projection of the request.
 *
 * This is the serialized payload the provider receives: the runtime's
 * internal `tool-result` part projected by `toProviderVisibleMessages`,
 * whose `tool_result.content` is `toPersistedToolResultContent(output)`.
 */
function providerWireToolResultContent(
	messages: readonly unknown[],
	toolCallId: string,
): unknown {
	for (const message of messages as Array<{
		content?: Array<{
			type?: string;
			tool_use_id?: string;
			content?: unknown;
		}>;
	}>) {
		for (const block of message.content ?? []) {
			if (block.type === "tool_result" && block.tool_use_id === toolCallId) {
				return block.content;
			}
		}
	}
	return undefined;
}

// ---------------------------------------------------------------------------
// THE SCRIPTED MODEL
// ---------------------------------------------------------------------------

/**
 * A deterministic scripted model that RECORDS every request it receives.
 *
 * The requests are the evidence: the witness never inspects the runtime's
 * internals, only what the runtime put in front of the model.
 */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];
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
			return (async function* () {})();
		}
		const events = step();
		return (async function* () {
			for await (const event of events) {
				yield event;
			}
		})();
	}
}

/** One round that calls a tool and asks for another round. */
function toolCallStep(
	toolCallId: string,
	toolName: string,
	input: unknown,
): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

/** One round that produces only text and finishes. */
function finishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	];
}

/** A tool that returns a fixed output. */
function fixedOutputTool(name: string, output: unknown): AgentTool {
	return {
		name,
		description: `test tool ${name}`,
		inputSchema: { type: "object" },
		async execute() {
			return output;
		},
	} as unknown as AgentTool;
}

// ---------------------------------------------------------------------------
// THE PRODUCTION SHAPES
// ---------------------------------------------------------------------------

/**
 * The PRODUCTION envelope of the trusted native mutation tools.
 *
 * `createEditorTool` / `createApplyPatchTool` return exactly this shape:
 * `{ query, result, success, mutation? }`, where `mutation` is the
 * control-plane fact.
 */
function trustedMutationEnvelope(): Record<string, unknown> {
	return {
		query: "editor",
		result: "File created successfully at: /tmp/a.ts",
		success: true,
		mutation: {
			contentVersionPre: "aaaa",
			contentVersionPost: "bbbb",
			workspaceChanged: true,
		},
	};
}

/**
 * An UNRELATED structured tool output that legitimately carries its own
 * `mutation` field.
 *
 * This is NOT the control-plane fact: it is a domain field of an
 * unrelated tool's payload, and the model is entitled to see it.
 */
function unrelatedStructuredOutput(): Record<string, unknown> {
	return {
		query: "deploy_service",
		result: "deployment completed",
		success: true,
		mutation: {
			kind: "rollout",
			from: "v1",
			to: "v2",
		},
	};
}

// ---------------------------------------------------------------------------
// THE WITNESSES
// ---------------------------------------------------------------------------

describe("ESFP-02-C01 — cross-tool output conservation at the model-facing boundary", () => {
	it("R1 RED: an UNRELATED tool's legitimate `mutation` field survives to the model request", async () => {
		// THE ROUND SEQUENCE: the unrelated tool runs in round 1, and
		// round 2 is the request that carries its result to the model.
		//
		// The SECOND request is the decisive one: it is the request the
		// model actually receives, and it is the first request that
		// contains the tool's output.
		const model = new ScriptedModel([
			toolCallStep("t1", "deploy_service", { service: "api" }),
			finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [
				fixedOutputTool("deploy_service", unrelatedStructuredOutput()),
			],
		});

		await runtime.run("Deploy the service.");

		// The model DID receive a request carrying the tool result.
		expect(model.requests.length).toBeGreaterThanOrEqual(2);
		const secondRequest = model.requests[1];

		const output = toolResultOutput(secondRequest, "t1");
		expect(output).toBeDefined();

		// THE ASSERTION: the unrelated tool's legitimate `mutation`
		// field is CONSERVED through the model-facing boundary.
		const record = output as Record<string, unknown>;
		expect(record.mutation).toEqual({
			kind: "rollout",
			from: "v1",
			to: "v2",
		});

		// And the rest of the structured output is EXACTLY conserved.
		expect(record).toEqual(unrelatedStructuredOutput());
	});

	it("R2: the TRUSTED mutation producer's control-plane fact does NOT reach the model request", async () => {
		// THE TRUSTED PRODUCER. The `editor` tool's envelope carries the
		// control-plane fact, and the fact must be removed from the
		// model-facing output — but ONLY that fact.
		const model = new ScriptedModel([
			toolCallStep("t1", "editor", { path: "/tmp/a.ts", new_text: "x" }),
			finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [fixedOutputTool("editor", trustedMutationEnvelope())],
		});

		await runtime.run("Create the file.");

		const secondRequest = model.requests[1];
		const output = toolResultOutput(secondRequest, "t1") as Record<
			string,
			unknown
		>;

		// The control-plane fact is NOT model-facing.
		expect(output.mutation).toBeUndefined();

		// The model-facing content of the envelope is conserved.
		expect(output.result).toBe("File created successfully at: /tmp/a.ts");
		expect(output.query).toBe("editor");
		expect(output.success).toBe(true);
	});

	it("R3: a STRING tool output is conserved exactly", async () => {
		const model = new ScriptedModel([
			toolCallStep("t1", "echo_tool", { text: "hello" }),
			finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [fixedOutputTool("echo_tool", "plain string output")],
		});

		await runtime.run("Echo.");

		const output = toolResultOutput(model.requests[1], "t1");
		expect(output).toBe("plain string output");
	});

	it("R4: an ARRAY-shaped unrelated output is conserved exactly", async () => {
		const entries = [
			{ query: "one", result: "ok", success: true },
			{ query: "two", result: "ok", success: true },
		];
		const model = new ScriptedModel([
			toolCallStep("t1", "batch_tool", {}),
			finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [fixedOutputTool("batch_tool", entries)],
		});

		await runtime.run("Batch.");

		const output = toolResultOutput(model.requests[1], "t1");
		expect(output).toEqual(entries);
	});

	it("R5: a MISSING fact is conserved (no `mutation` field at all)", async () => {
		const model = new ScriptedModel([
			toolCallStep("t1", "plain_tool", {}),
			finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [
				fixedOutputTool("plain_tool", {
					query: "plain_tool",
					result: "fine",
					success: true,
				}),
			],
		});

		await runtime.run("Plain.");

		const output = toolResultOutput(model.requests[1], "t1") as Record<
			string,
			unknown
		>;
		expect(output).toEqual({
			query: "plain_tool",
			result: "fine",
			success: true,
		});
		expect("mutation" in output).toBe(false);
	});

	it("R6: a MALFORMED fact on an UNRELATED tool is conserved (not silently dropped)", async () => {
		// A malformed `mutation` on an unrelated tool is still an
		// unrelated tool's data. The boundary must not touch it.
		const malformed = {
			query: "odd_tool",
			result: "done",
			success: true,
			mutation: "not-even-an-object",
		};
		const model = new ScriptedModel([
			toolCallStep("t1", "odd_tool", {}),
			finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [fixedOutputTool("odd_tool", malformed)],
		});

		await runtime.run("Odd.");

		const output = toolResultOutput(model.requests[1], "t1");
		expect(output).toEqual(malformed);
	});

	it("R7: the request the model receives carries the tool result AT ALL", async () => {
		// A control on the witness itself: if the runtime stopped
		// delivering tool results, R1 would vacuously pass on `undefined`.
		// The control proves the request really carries a tool result.
		const model = new ScriptedModel([
			toolCallStep("t1", "plain_tool", {}),
			finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [fixedOutputTool("plain_tool", { ok: true })],
		});

		await runtime.run("Plain.");

		const outputs = toolResultOutputs(model.requests[1]);
		expect(outputs.length).toBe(1);
		expect(outputs[0]).toBeDefined();
	});

	it("R8: the TRUSTED `apply_patch` producer's fact is ALSO removed", async () => {
		// The second trusted producer. Both native mutation tools own the
		// control-plane fact, so BOTH must have it removed.
		const model = new ScriptedModel([
			toolCallStep("t1", "apply_patch", { input: "patch" }),
			finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [
				fixedOutputTool("apply_patch", {
					query: "apply_patch",
					result: "applied",
					success: true,
					mutation: {
						contentVersionPre: "aaaa",
						contentVersionPost: "bbbb",
						workspaceChanged: true,
					},
				}),
			],
		});

		await runtime.run("Apply the patch.");

		const output = toolResultOutput(model.requests[1], "t1") as Record<
			string,
			unknown
		>;
		expect(output.mutation).toBeUndefined();
		expect(output.result).toBe("applied");
		expect(output.success).toBe(true);
	});

	it("R9: a MALFORMED fact on the TRUSTED producer is STILL removed (no malformed-fact leak)", async () => {
		// The trusted producer's envelope is the runtime's OWN control-plane
		// envelope, so its `mutation` field is removed whatever its shape:
		// a malformed value must not leak into the model request either.
		const model = new ScriptedModel([
			toolCallStep("t1", "editor", { path: "/tmp/a.ts", new_text: "x" }),
			finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [
				fixedOutputTool("editor", {
					query: "editor",
					result: "ok",
					success: true,
					mutation: "not-even-an-object",
				}),
			],
		});

		await runtime.run("Edit.");

		const output = toolResultOutput(model.requests[1], "t1") as Record<
			string,
			unknown
		>;
		expect(output.mutation).toBeUndefined();
		expect("mutation" in output).toBe(false);
		expect(output.result).toBe("ok");
	});

	it("R10: the TRUSTED producer's envelope survives the strip EXACTLY otherwise", async () => {
		// The strip removes ONLY the control-plane fact. Every other field
		// of the trusted envelope is conserved, including fields that
		// resemble control-plane data.
		const envelope = {
			query: "editor",
			result: "File created successfully at: /tmp/a.ts",
			success: true,
			duration: 12,
			mutation: { workspaceChanged: true },
		};
		const model = new ScriptedModel([
			toolCallStep("t1", "editor", { path: "/tmp/a.ts", new_text: "x" }),
			finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [fixedOutputTool("editor", envelope)],
		});

		await runtime.run("Edit.");

		const output = toolResultOutput(model.requests[1], "t1");
		expect(output).toEqual({
			query: "editor",
			result: "File created successfully at: /tmp/a.ts",
			success: true,
			duration: 12,
		});
	});

	it("R11: the PROVIDER-VISIBLE request carries the unrelated `mutation` field, and not the trusted fact", async () => {
		// THE PROVIDER-REQUEST OBSERVATION.
		//
		// The `AgentModelRequest.messages` the runtime hands to the model
		// are still the runtime's internal message shape. The value the
		// PROVIDER actually receives is the provider-visible projection of
		// those messages (`toProviderVisibleMessages`), whose `tool_result`
		// content is `toPersistedToolResultContent(part.output)`.
		//
		// This witness therefore projects the REAL request the runtime
		// assembled through the REAL provider-visible projection, and
		// observes the resulting wire `tool_result` content. That is the
		// decisive provider-request observation: it is the serialized
		// payload, not an intermediate value.
		const unrelated = unrelatedStructuredOutput();
		const model = new ScriptedModel([
			toolCallStep("t1", "deploy_service", { service: "api" }),
			finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [fixedOutputTool("deploy_service", unrelated)],
		});

		await runtime.run("Deploy the service.");

		const providerMessages = toProviderVisibleMessages(
			model.requests[1].messages,
		);
		const wireContent = providerWireToolResultContent(providerMessages, "t1");

		// THE WIRE PAYLOAD carries the unrelated producer's `mutation`.
		expect(wireContent).toBeDefined();
		const wireRecord = JSON.parse(wireContent as string) as Record<
			string,
			unknown
		>;
		expect(wireRecord.mutation).toEqual({
			kind: "rollout",
			from: "v1",
			to: "v2",
		});
		// And the whole structured output survives the wire serialization.
		expect(wireRecord).toEqual(unrelated);
	});

	it("R12: the PROVIDER-VISIBLE request does NOT carry the trusted producer's control-plane fact", async () => {
		// The SAME provider-request observation for the TRUSTED producer.
		// The control-plane fact must not survive into the wire payload.
		const model = new ScriptedModel([
			toolCallStep("t1", "editor", { path: "/tmp/a.ts", new_text: "x" }),
			finishStep(),
		]);

		const runtime = new AgentRuntime({
			model,
			tools: [fixedOutputTool("editor", trustedMutationEnvelope())],
		});

		await runtime.run("Create the file.");

		const providerMessages = toProviderVisibleMessages(
			model.requests[1].messages,
		);
		const wireContent = providerWireToolResultContent(providerMessages, "t1");

		expect(wireContent).toBeDefined();
		const wireRecord = JSON.parse(wireContent as string) as Record<
			string,
			unknown
		>;
		expect(wireRecord.mutation).toBeUndefined();
		expect("mutation" in wireRecord).toBe(false);
		expect(wireRecord.result).toBe("File created successfully at: /tmp/a.ts");
	});
});
