/**
 * ACT-CLINEMM-HAA-04-01-C1 — REFUSAL AUTHORITY CONSERVATION.
 *
 * W1 (RED at the actual selected authority) + W4 (GREEN + necessity).
 *
 * THE DEFECT (entry): `MessageBuilder.truncateToolResultContent` calls
 * `projectEligibleAllText`. For a configured 10-code-unit cap and a
 * 100-code-unit ordinary all-text result the helper returns `{kind:"refused"}`
 * (the truthful omission marker cannot fit), but the caller returns the
 * ORIGINAL oversized content for both unchanged and refused. A helper-level
 * refusal is therefore NOT a request-admission refusal: the oversized content
 * enters provider-ready formatting and the provider request is dispatched.
 *
 * THE CONTRACT (narrow): for an ordinary eligible all-text tool_result, in
 * UTF-16 code-unit accounting with effective cap C:
 *   ADMITTED(result) => eligible_projected_text_length(result) <= C
 *   REFUSED(result)  => containing request cannot be dispatched with that result
 *
 * This witness drives the REAL production selected path:
 *   SessionRuntime.createRuntimeHooks().beforeModel (installed hook)
 *     -> prepareMessagesForModelRequest -> prepareProviderMessagesForApi
 *     -> MessageBuilder.buildForApi -> truncateToolResultContent
 *   AgentRuntime.prepareModelRequest runs the installed hook, applies the
 *   existing `AgentBeforeModelResult.stop` admission authority, then dispatches.
 *
 * The MODEL is a non-network synthetic spy (`ScriptedModel`). No provider is
 * contacted, no credentials are used, fixture data never leaves the process.
 * Evidence class: SYNTHETIC_REAL (not LIVE).
 */

import { AgentRuntime } from "@cline/agents";
import type {
	AgentMessage,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRuntimeHooks,
} from "@cline/shared";
import { formatMessagesForAiSdk } from "@cline/shared";
import { afterEach, describe, expect, it } from "vitest";
import { SessionRuntime } from "../../runtime/orchestration/session-runtime-orchestrator";

const MAX_TOOL_RESULT_ENV = "CLINE_MESSAGE_BUILDER_MAX_TOOL_RESULT_CHARS";
const ORIGINAL_ENV = process.env[MAX_TOOL_RESULT_ENV];
afterEach(() => {
	if (ORIGINAL_ENV === undefined) {
		delete process.env[MAX_TOOL_RESULT_ENV];
	} else {
		process.env[MAX_TOOL_RESULT_ENV] = ORIGINAL_ENV;
	}
});

type InstalledBeforeModel = NonNullable<AgentRuntimeHooks["beforeModel"]>;

/**
 * Non-network synthetic provider spy at the ACTUAL invocation boundary.
 * `requests.length` is the real provider dispatch count for this run.
 */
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

/**
 * Pending-tool-call + tool-result conversation in the canonical agent-message
 * shape the provider-request formatter consumes.
 */
function fixtureConversation(output: unknown): AgentMessage[] {
	return [
		{
			id: "msg_assistant",
			role: "assistant",
			createdAt: 1,
			content: [
				{
					type: "tool-call",
					toolCallId: "tool_1",
					toolName: "custom_tool",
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
					toolName: "custom_tool",
					output,
					isError: false,
				},
			],
		} as unknown as AgentMessage,
	];
}

interface ToolResultPart {
	toolCallId?: string;
	output?: { type?: string; value?: unknown };
}

/** Actual provider-ready tool-result occurrences for a dispatched request. */
function dispatchedToolResults(request: AgentModelRequest): ToolResultPart[] {
	const ai = formatMessagesForAiSdk(
		undefined,
		request.messages.map(({ role, content }) => ({ role, content })),
	) as unknown as Array<{ role: string; content: unknown[] }>;
	return ai
		.filter((message) => message.role === "tool")
		.flatMap((message) => message.content)
		.filter(
			(part) =>
				typeof part === "object" &&
				part !== null &&
				(part as { type?: string }).type === "tool-result",
		) as ToolResultPart[];
}

/** Independent count of the model-facing tool-result text length. */
function outputTextLength(part: ToolResultPart): number {
	const value = part.output?.value;
	if (typeof value === "string") return value.length;
	if (Array.isArray(value)) {
		return value.reduce(
			(sum, item) =>
				sum +
				(typeof item === "object" &&
				item !== null &&
				(item as { type?: string }).type === "text"
					? String((item as { text?: string }).text ?? "").length
					: 0),
			0,
		);
	}
	return 0;
}

interface Driven {
	readonly status: string;
	readonly requests: number;
	readonly dispatched: ToolResultPart[];
}

/**
 * Drive the REAL selected path with cap `cap`, a fixture tool-result `output`,
 * and the installed orchestrator beforeModel hook, then return the ACTUAL
 * dispatch outcome observed at the provider spy.
 */
async function driveSelectedPath(options: {
	cap: number;
	output: unknown;
}): Promise<Driven> {
	process.env[MAX_TOOL_RESULT_ENV] = String(options.cap);
	const session = new SessionRuntime({
		providerId: "anthropic",
		modelId: "claude-3-5-sonnet",
		apiKey: "test-key",
		systemPrompt: "You are a helpful assistant.",
		tools: [],
		// Fixture injects the pending-tool-call + tool-result conversation into
		// the request the installed hook then projects.
		hooks: {
			beforeModel: async () => ({
				messages: fixtureConversation(options.output),
			}),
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
		// Permissive / disabled independent total-request cap: the aggregate
		// token guard cannot hide the per-result admission defect.
		prepareTurn: async () => ({}),
		hooks: { beforeModel: installed.beforeModel },
	});
	const result = await runtime.run("hello");
	return {
		status: result.status,
		requests: model.requests.length,
		dispatched: model.requests.flatMap(dispatchedToolResults),
	};
}

const OVERSIZED_STRING = "w".repeat(100);
const OVERSIZED_SPLIT = [
	{ type: "text" as const, text: "w".repeat(50) },
	{ type: "text" as const, text: "w".repeat(50) },
];
const DEFAULT_SINGLE_LARGE = `${"H".repeat(7_000)}${"Z".repeat(7_000)}`;
const DEFAULT_SPLIT_LARGE = [
	{ type: "text" as const, text: "H".repeat(7_000) },
	{ type: "text" as const, text: "Z".repeat(7_000) },
];

describe("ACT-CLINEMM-HAA-04-01-C1 refusal authority — selected provider path", () => {
	it("cap 10: refuses oversized ordinary all-text result (string) before provider dispatch", async () => {
		const driven = await driveSelectedPath({
			cap: 10,
			output: OVERSIZED_STRING,
		});
		// REFUSED(result) => containing request cannot be dispatched with it.
		expect(driven.dispatched).toHaveLength(0);
		expect(driven.requests).toBe(0);
		expect(driven.status).not.toBe("completed");
	});

	it("cap 10: refuses split ordinary all-text result (total 100) before provider dispatch", async () => {
		const driven = await driveSelectedPath({
			cap: 10,
			output: OVERSIZED_SPLIT,
		});
		// No segmentation bypass: same authority as the string shape.
		expect(driven.dispatched).toHaveLength(0);
		expect(driven.requests).toBe(0);
		expect(driven.status).not.toBe("completed");
	});

	it("cap 8000 positive control: split [7000,7000] admitted, bounded, marked; provider dispatched once", async () => {
		const driven = await driveSelectedPath({
			cap: 8_000,
			output: DEFAULT_SPLIT_LARGE,
		});
		expect(driven.requests).toBe(1);
		expect(driven.dispatched).toHaveLength(1);
		const part = driven.dispatched[0] as ToolResultPart;
		expect(part.toolCallId).toBe("tool_1");
		expect(outputTextLength(part)).toBeLessThanOrEqual(8_000);
		expect(JSON.stringify(part)).toContain("...[truncated");
	});

	it("cap 8000 single-14000 control: admitted, bounded, marked; provider dispatched once", async () => {
		const driven = await driveSelectedPath({
			cap: 8_000,
			output: DEFAULT_SINGLE_LARGE,
		});
		expect(driven.requests).toBe(1);
		expect(driven.dispatched).toHaveLength(1);
		const part = driven.dispatched[0] as ToolResultPart;
		expect(part.toolCallId).toBe("tool_1");
		expect(outputTextLength(part)).toBeLessThanOrEqual(8_000);
		expect(JSON.stringify(part)).toContain("...[truncated");
	});

	it("cap 10 under-limit control: 5-code-unit ordinary result admitted unchanged; provider dispatched once", async () => {
		const driven = await driveSelectedPath({ cap: 10, output: "hello" });
		expect(driven.requests).toBe(1);
		expect(driven.dispatched).toHaveLength(1);
		const part = driven.dispatched[0] as ToolResultPart;
		expect(part.toolCallId).toBe("tool_1");
		expect(outputTextLength(part)).toBe(5);
		expect(JSON.stringify(part)).not.toContain("...[truncated");
	});
});
