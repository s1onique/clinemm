// ACT-CLINEMM-MPS-04-C3 (I2b2) — the PRODUCTION-SEAM witness for the final
// adapter handoff.
//
// It drives the REAL `AgentRuntime` with a deterministic scripted model, has a
// real tool return the EXACT skill material as its tool result, and asserts the
// provider-SUBMISSION observation (emitted at the real dispatch seam, AFTER the
// provider attempt identity is bound) carries the SHA-256 of the exact
// provider-visible content for that tool_use_id. No reducer, no fixture output.

import { AgentRuntime } from "@cline/agents";
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
	AgentToolContext,
	ModelBehaviorTraceSink,
} from "@cline/shared";
import { resetSdkErrorRateLimiterForTests } from "@cline/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { createShellTool } from "../../tools/definitions";
import { sha256HexUtf8 } from "../skill-exposure-telemetry";

beforeEach(() => {
	resetSdkErrorRateLimiterForTests();
});

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];
	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		>,
	) {}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) {
			throw new Error("No scripted model step available");
		}
		return (async function* () {
			for await (const ev of step(request)) yield ev;
		})();
	}
}

const toolCallStep =
	(toolCallId: string) => (): Iterable<AgentModelEvent> => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName: "run_commands",
			inputText: JSON.stringify({ commands: ["load skill"] }),
		},
		{ type: "finish", reason: "tool-calls" },
	];

const finalTextStep = (): Iterable<AgentModelEvent> => [
	{ type: "text-delta", text: "done" },
	{ type: "finish", reason: "stop" },
];

interface ObservedToolResult {
	readonly toolUseId: string;
	readonly contentDigest: string;
	readonly contentBytes: number;
}

interface SubmissionObservation {
	readonly payload?: {
		readonly providerMessageCount?: number;
		readonly toolResults?: readonly ObservedToolResult[];
		readonly toolResultDigestTruncatedCount?: number;
		readonly toolResultUndigestedCount?: number;
	};
	readonly modelRequestId?: string;
}

async function drive(options: {
	readonly material: string;
	readonly toolCallId: string;
	readonly observe: boolean;
}) {
	const observations: SubmissionObservation[] = [];
	const tool = createShellTool(
		async (_command: string, _cwd: string, _context: AgentToolContext) =>
			options.material,
		{ cwd: process.cwd() },
	) as AgentTool<unknown, unknown>;
	const model = new ScriptedModel([
		toolCallStep(options.toolCallId),
		finalTextStep,
	]);
	const sink: ModelBehaviorTraceSink | undefined = options.observe
		? {
				onProviderSubmission: (observation) => {
					observations.push(observation as unknown as SubmissionObservation);
				},
			}
		: undefined;
	const runtime = new AgentRuntime({
		model,
		tools: [tool],
		modelBehaviorTraceSink: sink,
		toolPolicies: { run_commands: { enabled: true, autoApprove: false } },
		requestToolApproval: async () => ({ approved: true }),
	});
	await runtime.run("probe");
	return { observations, requests: model.requests };
}

const resultsOf = (
	observations: readonly SubmissionObservation[],
): ObservedToolResult[] =>
	observations.flatMap((observation) => [
		...(observation.payload?.toolResults ?? []),
	]);

describe("MPS-04-C3 I2 — provider-submission observation at the real handoff", () => {
	it("observes ONE exact-content digest for the delivered skill material at the real submission seam", async () => {
		const material = "SKILL-MATERIAL::alpha::v1";
		const { observations, requests } = await drive({
			material,
			toolCallId: "call_skill",
			observe: true,
		});

		// The scripted model was called twice: the tool-call round and the final
		// submission that carries the tool result.
		expect(requests.length).toBe(2);
		expect(observations.length).toBe(2);

		// The FINAL submission (the one that actually carries the tool result)
		// must observe the delivered material EXACTLY once for its tool_use_id.
		const carrying = observations.filter((observation) =>
			(observation.payload?.toolResults ?? []).some(
				(result) => result.toolUseId === "call_skill",
			),
		);
		expect(carrying.length).toBe(1);
		const observed = (carrying[0].payload?.toolResults ?? []).filter(
			(result) => result.toolUseId === "call_skill",
		);
		expect(observed.length).toBe(1);
		expect(observed[0].contentBytes).toBe(Buffer.byteLength(material, "utf8"));
		expect(observed[0].contentDigest).toEqual(sha256HexUtf8(material));
		// Nothing was dropped at the handoff.
		expect(carrying[0].payload?.toolResultDigestTruncatedCount ?? 0).toBe(0);
		expect(carrying[0].payload?.toolResultUndigestedCount ?? 0).toBe(0);
	});

	it("a SAME-LENGTH different body produces a DIFFERENT digest — length is never evidence of material", async () => {
		const material = "SKILL-MATERIAL::alpha::v1";
		const rewritten = "SKILL-MATERIAL::alpha::v2"; // same byte length, different content
		expect(Buffer.byteLength(rewritten, "utf8")).toBe(
			Buffer.byteLength(material, "utf8"),
		);

		const first = await drive({
			material,
			toolCallId: "call_a",
			observe: true,
		});
		const second = await drive({
			material: rewritten,
			toolCallId: "call_b",
			observe: true,
		});

		const firstResult = resultsOf(first.observations).find(
			(result) => result.toolUseId === "call_a",
		);
		const secondResult = resultsOf(second.observations).find(
			(result) => result.toolUseId === "call_b",
		);
		expect(firstResult).toBeDefined();
		expect(secondResult).toBeDefined();
		// Equal SIZE, DIFFERENT digest: an exact-digest match is the only valid
		// proof of identical material.
		expect(secondResult?.contentBytes).toBe(firstResult?.contentBytes);
		expect(secondResult?.contentDigest).not.toEqual(firstResult?.contentDigest);
	});

	it("with the observer ABSENT nothing is observed and the provider round trips are unchanged", async () => {
		const material = "SKILL-MATERIAL::alpha::v1";
		const observedRun = await drive({
			material,
			toolCallId: "call_skill",
			observe: true,
		});
		const silentRun = await drive({
			material,
			toolCallId: "call_skill",
			observe: false,
		});

		expect(silentRun.observations).toEqual([]);
		// The same number of provider round trips happened: telemetry neither
		// suppressed nor added a model call.
		expect(silentRun.requests.length).toBe(observedRun.requests.length);
		expect(silentRun.requests.length).toBe(2);
	});
});
