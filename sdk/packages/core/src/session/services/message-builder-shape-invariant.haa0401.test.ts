/**
 * ACT-CLINEMM-HAA-04-01 — shape-invariant tool-result text projection.
 *
 * W1 (RED + causal discriminator): the SAME logical all-text tool-result
 * payload must be bounded identically by `MessageBuilder.maxToolResultChars`
 * whether it is delivered as one string/text entry or split across multiple
 * plain text entries. Segmentation must not multiply the per-result budget.
 *
 * The witness drives the REAL production `MessageBuilder.buildForApi`; no
 * provider is called and no fixture data leaves the process.
 */

import type {
	AgentMessage,
	AiSdkFormatterMessage,
	ImageContent,
	Message,
	ToolResultContent,
} from "@cline/shared";
import { formatMessagesForAiSdk } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { SessionRuntime } from "../../runtime/orchestration/session-runtime-orchestrator";
import {
	DEFAULT_MAX_TOOL_RESULT_CHARS,
	MessageBuilder,
} from "./message-builder";
import { ToolResultCache } from "./tool-result-cache";

function conversation(content: ToolResultContent["content"]): Message[] {
	return [
		{
			role: "assistant",
			content: [
				{ type: "tool_use", id: "tool_1", name: "custom_tool", input: {} },
			],
		},
		{
			role: "user",
			content: [
				{
					type: "tool_result",
					tool_use_id: "tool_1",
					name: "custom_tool",
					content,
				},
			],
		},
	];
}

function projectedResult(messages: Message[]): ToolResultContent {
	for (const message of messages) {
		if (!Array.isArray(message.content)) continue;
		for (const block of message.content) {
			if (block.type === "tool_result") return block;
		}
	}
	throw new Error("missing tool_result block");
}

/**
 * Test-side independent count of the model-facing tool-result text length.
 * Deliberately not derived from any implementation-internal counter.
 */
function modelFacingTextLength(block: ToolResultContent): number {
	const content = block.content;
	if (typeof content === "string") return content.length;
	let total = 0;
	for (const entry of content) {
		if (entry.type === "text") total += entry.text.length;
	}
	return total;
}

function modelFacingText(block: ToolResultContent): string {
	const content = block.content;
	if (typeof content === "string") return content;
	return content
		.map((entry) => (entry.type === "text" ? entry.text : ""))
		.join("");
}

const SINGLE_LARGE = "A".repeat(DEFAULT_MAX_TOOL_RESULT_CHARS);
const SPLIT_HEAD = "S".repeat(3_500);
const SPLIT_TAIL = "T".repeat(3_500);
const OVERSIZED_SINGLE = `${"H".repeat(7_000)}${"Z".repeat(7_000)}`;
const OVERSIZED_SPLIT = [
	{ type: "text" as const, text: `${"H".repeat(7_000)}` },
	{ type: "text" as const, text: `${"Z".repeat(7_000)}` },
];

describe("ACT-CLINEMM-HAA-04-01 shape-invariant tool-result text projection", () => {
	it("bounds one oversized all-text result identically whether single-entry or split", () => {
		const cap = DEFAULT_MAX_TOOL_RESULT_CHARS;

		const singleMessages = conversation(OVERSIZED_SINGLE);
		const splitMessages = conversation(OVERSIZED_SPLIT);
		const originalSingle = structuredClone(singleMessages);
		const originalSplit = structuredClone(splitMessages);

		const builder = new MessageBuilder();
		const singleBlock = projectedResult(builder.buildForApi(singleMessages));
		const splitBlock = projectedResult(
			new MessageBuilder().buildForApi(splitMessages),
		);

		// Single-entry incumbent behavior: bounded and visibly marked.
		expect(modelFacingTextLength(singleBlock)).toBeLessThanOrEqual(cap);
		expect(modelFacingText(singleBlock)).toContain("...[truncated");

		// Discriminator: the same logical 14,000 chars split across two entries
		// must not escape the SAME per-result character budget.
		expect(modelFacingTextLength(splitBlock)).toBeLessThanOrEqual(cap);
		expect(modelFacingText(splitBlock)).toContain("...[truncated");

		// Both shapes retain head and tail sentinels of the logical payload.
		for (const block of [singleBlock, splitBlock]) {
			const text = modelFacingText(block);
			expect(text.startsWith("H")).toBe(true);
			expect(text.endsWith("Z")).toBe(true);
			expect(text).not.toContain(`${"H".repeat(7_000)}${"Z".repeat(7_000)}`);
		}

		// Canonical conversation is untouched.
		expect(singleMessages).toEqual(originalSingle);
		expect(splitMessages).toEqual(originalSplit);
	});

	it("leaves small single and multi-entry all-text results unchanged", () => {
		const cap = DEFAULT_MAX_TOOL_RESULT_CHARS;
		const smallSingleText = "s".repeat(cap - 1);
		const smallSingle = conversation(smallSingleText);
		const smallMulti = conversation([
			{ type: "text", text: SPLIT_HEAD },
			{ type: "text", text: SPLIT_TAIL },
		]);
		const originalMulti = structuredClone(smallMulti);

		const singleBlock = projectedResult(
			new MessageBuilder().buildForApi(smallSingle),
		);
		const multiBlock = projectedResult(
			new MessageBuilder().buildForApi(smallMulti),
		);

		expect(singleBlock.content).toBe(smallSingleText);
		expect(multiBlock.content).toEqual([
			{ type: "text", text: SPLIT_HEAD },
			{ type: "text", text: SPLIT_TAIL },
		]);
		expect(modelFacingText(multiBlock)).not.toContain("...[truncated");
		expect(smallMulti).toEqual(originalMulti);
	});

	it("treats exactly-at-cap string and multi-entry payloads as unchanged", () => {
		const cap = DEFAULT_MAX_TOOL_RESULT_CHARS;
		const exactString = "e".repeat(cap);
		const exactBlocks = [
			{ type: "text" as const, text: "x".repeat(3_000) },
			{ type: "text" as const, text: "y".repeat(cap - 3_000) },
		];
		const stringBlock = projectedResult(
			new MessageBuilder().buildForApi(conversation(exactString)),
		);
		const blockResult = projectedResult(
			new MessageBuilder().buildForApi(conversation(exactBlocks)),
		);
		expect(stringBlock.content).toBe(exactString);
		expect(modelFacingTextLength(stringBlock)).toBe(cap);
		expect(blockResult.content).toEqual(exactBlocks);
		expect(modelFacingTextLength(blockResult)).toBe(cap);
		expect(modelFacingText(blockResult)).not.toContain("...[truncated");
	});

	it("does not let many small entries multiply the budget", () => {
		const cap = 500;
		const entries = Array.from({ length: 50 }, (_, index) => ({
			type: "text" as const,
			text: String.fromCharCode(65 + (index % 26)).repeat(200),
		}));
		const messages = conversation(entries);
		const original = structuredClone(messages);
		const block = projectedResult(
			new MessageBuilder({ maxToolResultChars: cap }).buildForApi(messages),
		);
		const text = modelFacingText(block);
		expect(modelFacingTextLength(block)).toBeLessThanOrEqual(cap);
		expect(text).toContain("...[truncated");
		const markerMatch = /\n\n\.\.\.\[truncated (\d+) chars\]\.\.\.\n\n/.exec(
			text,
		);
		expect(markerMatch).not.toBeNull();
		const omitted = Number(markerMatch?.[1]);
		const markerLength = markerMatch?.[0].length ?? 0;
		const retainedSource = text.length - markerLength;
		expect(omitted + retainedSource).toBe(entries.length * 200);
		expect(messages).toEqual(original);
	});

	it("honors a configured custom cap with UTF-16 non-ASCII and surrogate safety", () => {
		const cap = 120;
		const emoji = "\u{1F600}";
		const payload = `${emoji}${"é".repeat(80)}${emoji}${"z".repeat(80)}${emoji}`;
		expect(payload.length).toBeGreaterThan(cap);
		const messages = conversation([
			{ type: "text", text: payload.slice(0, payload.length - 3) },
			{ type: "text", text: payload.slice(payload.length - 3) },
		]);
		const block = projectedResult(
			new MessageBuilder({ maxToolResultChars: cap }).buildForApi(messages),
		);
		const text = modelFacingText(block);
		expect(text.length).toBeLessThanOrEqual(cap);
		expect(text).toContain("...[truncated");
		for (let index = 0; index < text.length; index++) {
			const code = text.charCodeAt(index);
			if (code >= 0xd800 && code <= 0xdbff) {
				expect(index + 1 < text.length).toBe(true);
				const next = text.charCodeAt(index + 1);
				expect(next >= 0xdc00 && next <= 0xdfff).toBe(true);
			}
			if (code >= 0xdc00 && code <= 0xdfff) {
				expect(index > 0).toBe(true);
				const previous = text.charCodeAt(index - 1);
				expect(previous >= 0xd800 && previous <= 0xdbff).toBe(true);
			}
		}
		expect(text.length).not.toBe(Buffer.byteLength(text, "utf8"));
	});

	it("handles the marker digit boundary and a tiny-cap explicit refusal truthfully", () => {
		const cap = 200;
		const text = "q".repeat(1_500);
		const block = projectedResult(
			new MessageBuilder({ maxToolResultChars: cap }).buildForApi(
				conversation(text),
			),
		);
		const projected = modelFacingText(block);
		expect(projected.length).toBeLessThanOrEqual(cap);
		const match = /\n\n\.\.\.\[truncated (\d+) chars\]\.\.\.\n\n/.exec(projected);
		expect(match).not.toBeNull();
		const omitted = Number(match?.[1]);
		const markerLength = match?.[0].length ?? 0;
		expect(omitted + (projected.length - markerLength)).toBe(text.length);

		const tinyCap = 10;
		const tinyOriginal = "w".repeat(100);
		const tinyBlock = projectedResult(
			new MessageBuilder({ maxToolResultChars: tinyCap }).buildForApi(
				conversation(tinyOriginal),
			),
		);
		expect(tinyBlock.content).toBe(tinyOriginal);
		expect(tinyBlock.content).not.toContain("...[truncated");
	});

	it("preserves pairing, ordering, ids and error status across multiple results in one turn", () => {
		const cap = 1_000;
		const messages: Message[] = [
			{
				role: "assistant",
				content: [
					{ type: "tool_use", id: "tool_a", name: "custom_tool", input: {} },
					{ type: "tool_use", id: "tool_b", name: "custom_tool", input: {} },
				],
			},
			{
				role: "user",
				content: [
					{
						type: "tool_result",
						tool_use_id: "tool_a",
						name: "custom_tool",
						content: [
							{ type: "text", text: "A".repeat(800) },
							{ type: "text", text: "B".repeat(800) },
						],
						is_error: true,
					},
					{
						type: "tool_result",
						tool_use_id: "tool_b",
						name: "custom_tool",
						content: "small",
					},
				],
			},
		];
		const original = structuredClone(messages);
		const result = new MessageBuilder({ maxToolResultChars: cap }).buildForApi(
			messages,
		);
		const content = result[1]?.content;
		expect(Array.isArray(content)).toBe(true);
		const blocks = content as ToolResultContent[];
		expect(blocks.map((block) => block.tool_use_id)).toEqual([
			"tool_a",
			"tool_b",
		]);
		expect(blocks[0]?.is_error).toBe(true);
		const first = blocks[0] as ToolResultContent;
		expect(modelFacingTextLength(first)).toBeLessThanOrEqual(cap);
		expect(modelFacingText(first)).toContain("...[truncated");
		expect(blocks[1]?.content).toBe("small");
		expect(messages).toEqual(original);
	});

	it("does not fabricate a cache URI for a non-cacheable tool and keeps canonical bytes", () => {
		const payload = `${"U".repeat(7_000)}${"V".repeat(7_000)}`;
		const messages = conversation([
			{ type: "text", text: payload.slice(0, 7_000) },
			{ type: "text", text: payload.slice(7_000) },
		]);
		const original = structuredClone(messages);
		const block = projectedResult(new MessageBuilder().buildForApi(messages));
		const serialized = JSON.stringify(block);
		expect(serialized).not.toContain("cline://cache/");
		expect(serialized).not.toContain("Only read_files can access");
		expect(messages).toEqual(original);
	});

	it("bounds a cacheable recovery branch with a distinct recovery-notice budget", () => {
		const cache = new ToolResultCache("session-haa0401");
		const full = `${"P".repeat(5_000)}${"Q".repeat(5_000)}`;
		const uri = cache.store("tool_1", full);
		expect(uri).toBeDefined();
		const messages = conversation(full);
		const original = structuredClone(messages);
		const builder = new MessageBuilder({
			maxToolResultChars: 500,
			getToolResultRecovery: (result) =>
				result.tool_use_id === "tool_1"
					? { uri: cache.uriFor(result.tool_use_id) }
					: undefined,
		});
		const block = projectedResult(builder.buildForApi(messages));
		const entries = block.content as Array<{ type: string; text?: string }>;
		expect(Array.isArray(entries)).toBe(true);
		expect(entries.some((entry) => entry.text?.includes(uri as string))).toBe(
			true,
		);
		expect(JSON.stringify(block)).toContain("...[truncated");
		expect(messages).toEqual(original);
		expect(cache.read(uri as string)).toBe(full);
	});

	it("keeps already-shaped marker-like literal text unchanged below cap", () => {
		const literal = "literal ...[truncated 42 chars]... text";
		const messages = conversation([{ type: "text", text: literal }]);
		const block = projectedResult(new MessageBuilder().buildForApi(messages));
		expect(block.content).toEqual([{ type: "text", text: literal }]);
		expect(JSON.stringify(block)).not.toContain("truncated 42 chars]...\\n\\n");
	});

	it("leaves structured, file, mixed-media and metadata-bearing entries unflattened (HAA-04-02 gap)", () => {
		const image: ImageContent = {
			type: "image",
			data: "aGVsbG8=",
			mediaType: "image/png",
		};
		const structured = [
			{ query: "run", result: "x".repeat(1_500), success: true },
		];
		const messages = conversation(
			structured as unknown as ToolResultContent["content"],
		);
		const block = projectedResult(
			new MessageBuilder({ maxToolResultChars: 500 }).buildForApi(messages),
		);
		const entries = block.content as unknown as Array<Record<string, unknown>>;
		expect(Array.isArray(entries)).toBe(true);
		expect(entries[0]?.query).toBe("run");
		expect(entries[0]?.success).toBe(true);

		// CLOSED BY ACT-CLINEMM-HAA-04-02: two structured operation records
		// each bounded per leaf used to escape the per-result cap (aggregate
		// ~1,000 code units). The eligible structured occurrence is now bounded
		// ONCE as a whole: the aggregate of its in-scope string values — query
		// and the shaped payloads — stays within the ONE cap, both ordered
		// distinct records survive, and no record is flattened or dropped.
		const twoStructured = conversation([
			{ query: "one", result: "x".repeat(1_500), success: true },
			{ query: "two", result: "y".repeat(1_500), success: true },
		] as unknown as ToolResultContent["content"]);
		const twoBlock = projectedResult(
			new MessageBuilder({ maxToolResultChars: 500 }).buildForApi(
				twoStructured,
			),
		);
		const twoEntries = twoBlock.content as unknown as Array<
			Record<string, unknown>
		>;
		const totalNested = twoEntries.reduce(
			(sum, entry) =>
				sum +
				String(entry.query ?? "").length +
				String(entry.result ?? "").length,
			0,
		);
		expect(totalNested).toBeLessThanOrEqual(500);
		expect(twoEntries).toHaveLength(2);
		expect(twoEntries[0]?.query).toBe("one");
		expect(twoEntries[1]?.query).toBe("two");
		expect(twoEntries[0]?.success).toBe(true);
		expect(twoEntries[1]?.success).toBe(true);

		const mixed = conversation([
			{ type: "text", text: "m".repeat(1_500) },
			image,
		]);
		const mixedBlock = projectedResult(
			new MessageBuilder({ maxToolResultChars: 500 }).buildForApi(mixed),
		);
		const mixedEntries = mixedBlock.content as Array<{
			type?: string;
			text?: string;
		}>;
		expect(mixedEntries.some((entry) => entry.type === "image")).toBe(true);
		expect(mixedEntries[0]?.type).toBe("text");
		expect((mixedEntries[0]?.text ?? "").length).toBeLessThanOrEqual(500);

		const metadataEntry = {
			type: "text" as const,
			text: "meta".repeat(800),
			cacheControl: { type: "ephemeral" },
		};
		const metadataBlock = projectedResult(
			new MessageBuilder({ maxToolResultChars: 500 }).buildForApi(
				conversation([metadataEntry]),
			),
		);
		const metadataEntries =
			metadataBlock.content as unknown as Array<Record<string, unknown>>;
		expect(metadataEntries[0]?.cacheControl).toEqual({ type: "ephemeral" });
		expect(String(metadataEntries[0]?.text ?? "").length).toBeLessThanOrEqual(
			500,
		);
	});

	it("produces one bounded tool-result occurrence through the real installed provider-ready hook", async () => {
		const session = new SessionRuntime({
			providerId: "anthropic",
			modelId: "claude-3-5-sonnet",
			apiKey: "test-key",
			systemPrompt: "You are a helpful assistant.",
			tools: [],
		} as never);
		await (
			session as unknown as { ensureExtensionsInitialized(): Promise<void> }
		).ensureExtensionsInitialized();
		const hooks = (
			session as unknown as {
				createRuntimeHooks(): {
					beforeModel?: (context: {
						snapshot: unknown;
						request: {
							systemPrompt: string;
							messages: AgentMessage[];
							tools: unknown[];
						};
					}) => Promise<{ messages?: AgentMessage[] } | undefined>;
				};
			}
		).createRuntimeHooks();

		const makeRequest = (output: unknown): AgentMessage[] => [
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
		const snapshot = {
			agentId: "agent_haa0401",
			runId: "run_haa0401",
			status: "running" as const,
			iteration: 0,
			messages: [] as readonly AgentMessage[],
			pendingToolCalls: [] as readonly string[],
			usage: {
				inputTokens: 0,
				outputTokens: 0,
				cacheReadTokens: 0,
				cacheWriteTokens: 0,
				totalCost: 0,
			},
		};
		const singleRequest = makeRequest(OVERSIZED_SINGLE);
		const splitRequest = makeRequest(OVERSIZED_SPLIT);
		const canonicalSingle = structuredClone(singleRequest);
		const canonicalSplit = structuredClone(splitRequest);
		const singleResult = await hooks.beforeModel?.({
			snapshot,
			request: { systemPrompt: "system", messages: singleRequest, tools: [] },
		});
		const splitResult = await hooks.beforeModel?.({
			snapshot,
			request: { systemPrompt: "system", messages: splitRequest, tools: [] },
		});

		const serialize = (messages: AgentMessage[]) =>
			formatMessagesForAiSdk(
				undefined,
				messages.map(({ role, content }) => ({ role, content })),
			) as unknown as Array<{ role: string; content: unknown[] }>;
		const toolParts = (ai: Array<{ role: string; content: unknown[] }>) =>
			ai
				.filter((message) => message.role === "tool")
				.flatMap((message) => message.content)
				.filter(
					(part) =>
						typeof part === "object" &&
						part !== null &&
						(part as { type?: string }).type === "tool-result",
				) as Array<{
				toolCallId?: string;
				output?: { type?: string; value?: unknown };
			}>;
		const outputTextLength = (part: {
			output?: { type?: string; value?: unknown };
		}): number => {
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
		};

		const singleParts = toolParts(serialize(singleResult?.messages ?? []));
		const splitParts = toolParts(serialize(splitResult?.messages ?? []));
		expect(singleParts).toHaveLength(1);
		expect(splitParts).toHaveLength(1);
		expect(singleParts[0]?.toolCallId).toBe("tool_1");
		expect(splitParts[0]?.toolCallId).toBe("tool_1");
		expect(outputTextLength(singleParts[0] as never)).toBeLessThanOrEqual(
			DEFAULT_MAX_TOOL_RESULT_CHARS,
		);
		expect(outputTextLength(splitParts[0] as never)).toBeLessThanOrEqual(
			DEFAULT_MAX_TOOL_RESULT_CHARS,
		);
		expect(JSON.stringify(splitParts[0])).toContain("...[truncated");
		// Canonical evidence remains intact and correlation id preserved.
		expect(singleRequest).toEqual(canonicalSingle);
		expect(splitRequest).toEqual(canonicalSplit);
	});
});
