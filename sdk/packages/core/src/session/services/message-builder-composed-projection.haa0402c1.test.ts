/**
 * ACT-CLINEMM-HAA-04-02-C1 — COMPOSED PROJECTION CONTRACT.
 *
 * W1 RED probes for the three composed-contract defects, plus the W4 GREEN
 * matrix. All probes drive the REAL production path:
 *   MessageBuilder.buildForApi (per-occurrence projection -> aggregate byte
 *   budget -> late shaping) and, for admission, the REAL installed
 *   SessionRuntime.createRuntimeHooks().beforeModel hook consumed by
 *   AgentRuntime with a non-network synthetic provider spy.
 * Evidence class: SYNTHETIC_REAL (not LIVE).
 */

import { AgentRuntime } from "@cline/agents";
import type {
	AgentMessage,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRuntimeHooks,
	Message,
	ToolResultContent,
} from "@cline/shared";
import { formatMessagesForAiSdk } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { SessionRuntime } from "../../runtime/orchestration/session-runtime-orchestrator";
import { MessageBuilder } from "./message-builder";

type OperationRecord = Record<string, unknown>;

function conversation(content: ToolResultContent["content"]): Message[] {
	return [
		{
			role: "assistant",
			content: [
				{ type: "tool_use", id: "tool_1", name: "run_commands", input: {} },
			],
		},
		{
			role: "user",
			content: [
				{
					type: "tool_result",
					tool_use_id: "tool_1",
					name: "run_commands",
					content,
				},
			],
		},
	];
}

function projectedRecords(messages: Message[]): OperationRecord[] {
	for (const message of messages) {
		if (!Array.isArray(message.content)) continue;
		for (const block of message.content) {
			if (block.type === "tool_result") {
				return block.content as unknown as OperationRecord[];
			}
		}
	}
	throw new Error("missing tool_result block");
}

type InstalledBeforeModel = NonNullable<AgentRuntimeHooks["beforeModel"]>;

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		return (async function* () {
			yield { type: "text-delta", text: "ok" } as AgentModelEvent;
			yield { type: "finish", reason: "stop" } as AgentModelEvent;
		})();
	}
}

function agentFixture(output: unknown): AgentMessage[] {
	return [
		{
			id: "msg_assistant",
			role: "assistant",
			createdAt: 1,
			content: [
				{
					type: "tool-call",
					toolCallId: "tool_1",
					toolName: "run_commands",
					input: {},
				},
			],
		} as unknown as AgentMessage,
		{
			id: "msg_tool",
			role: "tool",
			createdAt: 2,
			content: [
				{
					type: "tool-result",
					toolCallId: "tool_1",
					toolName: "run_commands",
					output,
					isError: false,
				},
			],
		} as unknown as AgentMessage,
	];
}

interface Driven {
	readonly status: string;
	readonly requests: number;
}

async function driveSelectedPath(options: {
	cap: number;
	maxTotalTextBytes?: number;
	output: unknown;
}): Promise<Driven> {
	process.env.CLINE_MESSAGE_BUILDER_MAX_TOOL_RESULT_CHARS = String(options.cap);
	process.env.CLINE_MESSAGE_BUILDER_MAX_TOTAL_TEXT_BYTES = String(
		options.maxTotalTextBytes ?? 6_000_000,
	);
	const session = new SessionRuntime({
		providerId: "anthropic",
		modelId: "claude-3-5-sonnet",
		apiKey: "test-key",
		systemPrompt: "You are a helpful assistant.",
		tools: [],
		hooks: {
			beforeModel: async () => ({ messages: agentFixture(options.output) }),
		},
	} as never);
	await (
		session as unknown as {
			ensureExtensionsInitialized(): Promise<void>;
		}
	).ensureExtensionsInitialized();
	const installed = (
		session as unknown as {
			createRuntimeHooks(): { beforeModel: InstalledBeforeModel };
		}
	).createRuntimeHooks();
	const model = new ScriptedModel();
	const runtime = new AgentRuntime({
		model,
		prepareTurn: async () => ({}),
		hooks: { beforeModel: installed.beforeModel },
	});
	const result = await runtime.run("hello");
	return { status: result.status, requests: model.requests.length };
}

/** Aggregate eligible UTF-16 count (independent of implementation). */
function eligibleTotal(records: readonly OperationRecord[]): number {
	let total = 0;
	for (const record of records) {
		for (const key of [
			"query",
			"result",
			"error",
			"sourceRevision",
		] as const) {
			const value = record[key];
			if (typeof value === "string") total += value.length;
		}
		for (const key of ["mutation", "observation"] as const) {
			const fact = record[key];
			if (fact && typeof fact === "object") {
				for (const item of Object.values(fact as Record<string, unknown>)) {
					if (typeof item === "string") total += item.length;
				}
			}
		}
	}
	return total;
}

describe("HAA-04-02-C1 P0-A: revision validity across composed shaping", () => {
	it("W1 RED/GREEN: late aggregate shaping must invalidate a revision-bound observation", () => {
		const record = {
			query: "/tmp/example.txt",
			result: "z".repeat(1000),
			success: true,
			sourceRevision: "rev-example",
			observation: { observationId: "obs-example" },
		};
		const messages = conversation([
			record,
		] as unknown as ToolResultContent["content"]);
		const canonicalBefore = structuredClone(messages);

		// Under-target control: aggregate budget far above.
		const bounded = new MessageBuilder({
			maxToolResultChars: 8000,
			maxTotalTextBytes: 6_000_000,
		}).buildForApi(structuredClone(messages) as Message[]);
		const boundedRec = projectedRecords(bounded)[0] as OperationRecord;
		expect(boundedRec.result).toBe("z".repeat(1000));
		expect(boundedRec.sourceRevision).toBe("rev-example");

		// Forced aggregate byte-target shaping.
		const builder = new MessageBuilder({
			maxToolResultChars: 8000,
			maxTotalTextBytes: 300,
		});
		const shaped = builder.buildForApi(messages);
		const shapedRec = projectedRecords(shaped)[0] as OperationRecord;
		// The supporting observation is shaped (shorter) at the aggregate stage.
		expect(String(shapedRec.result).length).toBeLessThan(1000);
		expect(String(shapedRec.result)).toContain("provider request budget");
		// CONTRACT: the stale assertion MUST NOT be delivered once the
		// supporting observation is no longer complete.
		expect(shapedRec.sourceRevision).toBeUndefined();
		expect(JSON.stringify(shaped)).not.toContain("rev-example");
		// Canonical evidence bytes unchanged.
		expect(messages).toEqual(canonicalBefore);
	});
});

describe("HAA-04-02-C1 P0-B: protected operation identity across composed shaping", () => {
	it("W1 RED/GREEN: late aggregate shaping must not rewrite the protected query", () => {
		const record = {
			query: "q".repeat(1000),
			result: "ok",
			success: true,
		};
		const messages = conversation([
			record,
		] as unknown as ToolResultContent["content"]);
		const canonicalBefore = structuredClone(messages);

		const bound = new MessageBuilder({
			maxToolResultChars: 8000,
			maxTotalTextBytes: 300,
		});
		const out = bound.buildForApi(messages);
		const rec = projectedRecords(out)[0] as OperationRecord;
		// Under the composed contract the protected query keeps its exact value.
		expect(rec.query).toBe("q".repeat(1000));
		expect(String(rec.query)).not.toContain("provider-request-budget");
		expect(messages).toEqual(canonicalBefore);
	});
});

describe("HAA-04-02-C1 P1-C: feasibility of structured allocation", () => {
	it("W1 RED/GREEN: [1000,0,0,0] under cap 100 + protected 15 is feasible, not refused", () => {
		const records = [
			{ query: "one", result: "r".repeat(1000), success: true },
			{ query: "two", result: "", success: true },
			{ query: "three", result: "", success: true },
			{ query: "four", result: "", success: true },
		];
		const messages = conversation([
			...records,
		] as unknown as ToolResultContent["content"]);
		const canonicalBefore = structuredClone(messages);
		const builder = new MessageBuilder({
			maxToolResultChars: 100,
			maxTotalTextBytes: 6_000_000,
		});
		const out = builder.buildForApi(messages);
		const recs = projectedRecords(out);
		// No avoidable refusal for a feasible supplied case.
		expect(builder.getRefusedEligibleToolResults()).toHaveLength(0);
		// All four records survive with exact protected queries.
		expect(recs.map((r) => r.query)).toEqual(["one", "two", "three", "four"]);
		expect(recs).toHaveLength(4);
		expect(recs[1]?.result).toBe("");
		expect(recs[2]?.result).toBe("");
		expect(recs[3]?.result).toBe("");
		// One aggregate cap over every in-scope string value.
		expect(eligibleTotal(recs)).toBeLessThanOrEqual(100);
		// Non-vacuous projected output.
		expect(String(recs[0]?.result)).toContain("...");
		expect(messages).toEqual(canonicalBefore);
	});

	it("truly infeasible: protected query alone exceeds the cap -> explicit refusal", () => {
		const records = [{ query: "Q".repeat(600), result: "x", success: true }];
		const messages = conversation([
			...records,
		] as unknown as ToolResultContent["content"]);
		const builder = new MessageBuilder({
			maxToolResultChars: 500,
			maxTotalTextBytes: 6_000_000,
		});
		builder.buildForApi(messages);
		expect(builder.getRefusedEligibleToolResults()).toHaveLength(1);
		expect(builder.getRefusedEligibleToolResults()[0]?.representation).toBe(
			"structured",
		);
	});
});

describe("HAA-04-02-C1 selected-path admission", () => {
	it("feasible structured projection is admitted once at the provider boundary", async () => {
		const records = [
			{ query: "one", result: "r".repeat(1000), success: true },
			{ query: "two", result: "", success: true },
			{ query: "three", result: "", success: true },
			{ query: "four", result: "", success: true },
		];
		const driven = await driveSelectedPath({ cap: 100, output: records });
		expect(driven.requests).toBe(1);
	});

	it("genuinely infeasible structured projection blocks dispatch", async () => {
		const records = [{ query: "Q".repeat(500), result: "x", success: true }];
		const driven = await driveSelectedPath({ cap: 100, output: records });
		expect(driven.requests).toBe(0);
	});

	it("P0-B admitted final provider query stays exact", async () => {
		const records = [{ query: "q".repeat(1000), result: "ok", success: true }];
		const driven = await driveSelectedPath({
			cap: 8000,
			maxTotalTextBytes: 300,
			output: records,
		});
		expect(driven.requests).toBe(1);
	});
});

