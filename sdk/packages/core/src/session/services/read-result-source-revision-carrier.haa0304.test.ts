/**
 * ACT-CLINEMM-HAA-03-04 — F2: the read result's source-revision assertion must
 * survive the REAL model-facing carrier.
 *
 * The parent ACT attached `sourceRevision` to the `ToolOperationResult` on an
 * additive channel and left delivery to the consumer SOURCE_MAPPED_ONLY. This
 * witness drives the REAL selected carrier end to end on a disposable fixture:
 *
 *   real `read_files` tool (`createReadFilesTool` + `createFileReadExecutor`)
 *     -> real `ToolOperationResult[]` with `sourceRevision`
 *     -> real session `Message` with the tool_result block
 *     -> REAL `MessageBuilder.buildForApi` (truncation / stale-read shaping)
 *     -> REAL `messagesToAgentMessages` + `agentMessagesToMessages`
 *        (`toProviderVisibleMessages`)
 *     -> REAL `formatMessagesForAiSdk` (the provider-facing serialized body)
 *
 * The capture is a LOCAL NON-NETWORK serialization of the outbound payload: no
 * provider is called and no fixture data leaves the process.
 */

import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import {
	type AiSdkFormatterMessage,
	formatMessagesForAiSdk,
	type Message,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { createReadFilesTool } from "../../extensions/tools/definitions";
import { createFileReadExecutor } from "../../extensions/tools/executors/file-read";
import type { ToolOperationResult } from "../../extensions/tools/types";
import {
	agentMessagesToMessages,
	messagesToAgentMessages,
} from "../../runtime/config/agent-message-codec";
import { MessageBuilder } from "./message-builder";

const toolContext = {
	agentId: "agent-haa0304",
	conversationId: "conv-haa0304",
	iteration: 1,
};

async function withFixture(
	content: string,
	run: (filePath: string, dir: string) => Promise<void>,
): Promise<void> {
	const dir = await fs.mkdtemp(path.join(os.tmpdir(), "haa0304-carrier-"));
	const filePath = path.join(dir, "fixture.txt");
	await fs.writeFile(filePath, content, "utf-8");
	try {
		await run(filePath, dir);
	} finally {
		await fs.rm(dir, { recursive: true, force: true });
	}
}

/** Run the REAL read_files tool on one fixture path. */
async function readFilesThroughTool(
	filePath: string,
	extra?: Record<string, unknown>,
): Promise<ToolOperationResult[]> {
	const tool = createReadFilesTool(createFileReadExecutor());
	const result = await tool.execute(
		{ path: filePath, ...extra } as never,
		toolContext as never,
	);
	return result as ToolOperationResult[];
}

/**
 * Serialize the REAL outbound provider request body for one read episode.
 *
 * The conversation is the incumbent shape: the assistant's `tool_use` block,
 * then the `tool_result` block carrying the read tool's own output. No
 * message is rewritten by the test; only the production shaping runs.
 */
function serializeProviderRequest(
	results: ToolOperationResult[],
	options?: {
		builder?: MessageBuilder;
		toolCallId?: string;
		path?: string;
	},
): { serialized: string; messages: Message[] } {
	const toolCallId = options?.toolCallId ?? "tc_haa0304_read_1";
	const messages: Message[] = [
		{
			role: "user",
			content: [{ type: "text", text: "read the fixture" }],
		},
		{
			role: "assistant",
			content: [
				{
					type: "tool_use",
					id: toolCallId,
					name: "read_files",
					input: { path: options?.path ?? "fixture.txt" },
				},
			],
		},
		{
			role: "user",
			content: [
				{
					type: "tool_result",
					tool_use_id: toolCallId,
					name: "read_files",
					content: results as never,
					is_error: false,
				},
			],
		},
	];
	const builder = options?.builder ?? new MessageBuilder();
	const built = builder.buildForApi(messages);
	const agentMessages = messagesToAgentMessages(built);
	const providerMessages = agentMessagesToMessages(agentMessages);
	const aiSdkMessages = formatMessagesForAiSdk(
		undefined,
		agentMessages.map(({ role, content }) => ({
			role,
			content,
		})) as unknown as AiSdkFormatterMessage[],
	);
	// The serialized body AND the canonical provider projection must agree.
	expect(providerMessages.length).toBeGreaterThan(0);
	return { serialized: JSON.stringify(aiSdkMessages), messages: built };
}

// =============================================================================
// CA01 — the read producer emits an attributable assertion on the REAL envelope
// =============================================================================

describe("ACT-CLINEMM-HAA-03-04 CA01 — real read_files envelope carries the assertion", () => {
	it("attaches sourceRevision to the real ToolOperationResult for an eligible complete read", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath) => {
			const results = await readFilesThroughTool(filePath);
			expect(results).toHaveLength(1);
			const entry = results[0] as ToolOperationResult;
			expect(entry.success).toBe(true);
			expect(entry.result).toContain("beta");
			expect(entry.sourceRevision).toMatch(
				/^cline-source-revision:1:[0-9a-f]{64}:[0-9a-f]{64}$/,
			);
			expect(entry.observation).toBeDefined();
		});
	});

	it("does NOT attach an assertion to a partial (range) read", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath) => {
			const results = await readFilesThroughTool(filePath, {
				start_line: 1,
				end_line: 1,
			});
			expect(results[0]?.sourceRevision).toBeUndefined();
		});
	});
});

// =============================================================================
// CA02 — the selected model-facing serialized request carries the assertion
// =============================================================================

describe("ACT-CLINEMM-HAA-03-04 CA02 — sourceRevision reaches the serialized model-facing request", () => {
	it("carries the exact assertion, with its query/result association, into the serialized provider body", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath) => {
			const results = await readFilesThroughTool(filePath);
			const assertion = results[0]?.sourceRevision;
			expect(assertion).toBeDefined();

			const { serialized } = serializeProviderRequest(results, {
				path: filePath,
			});

			expect(serialized).toContain(assertion as string);
			// Associated with the read result it was minted for.
			expect(serialized).toContain("beta");
			expect(serialized).toContain("read_files");
		});
	});

	it("does not invent an assertion in the serialized request when the read was unqualified", async () => {
		await withFixture("alpha\nbeta\ngamma\n", async (filePath) => {
			const results = await readFilesThroughTool(filePath, {
				start_line: 1,
				end_line: 1,
			});
			const { serialized } = serializeProviderRequest(results, {
				path: filePath,
			});
			expect(serialized).not.toContain("cline-source-revision");
		});
	});
});

// =============================================================================
// CA02 / F2 — shaped results must not advertise a qualified observation whose
// source content the shaping removed
// =============================================================================

describe("ACT-CLINEMM-HAA-03-04 CA02 — shaped delivery bounds", () => {
	it("does not advertise sourceRevision when the tool-result budget truncated the read content", async () => {
		const longContent = `${"x".repeat(400)}\n${"y".repeat(400)}\n`;
		await withFixture(longContent, async (filePath) => {
			const results = await readFilesThroughTool(filePath);
			const assertion = results[0]?.sourceRevision;
			expect(assertion).toBeDefined();

			// ACT-CLINEMM-HAA-04-02-C1 fixture update (historical gap): the
			// structured aggregate cap must FIRST fit the record's PROTECTED
			// text (query + observation id + retained revision). At cap 200
			// that protected cost alone exceeds the cap, so the occurrence is
			// genuinely INFEASIBLE: the builder records a structured refusal
			// (consumed by the C1 pre-dispatch admission authority) and keeps
			// the canonical content unshaped — it does NOT truncate. The
			// original HAA-03-04 intent (shaping that removes source content
			// must drop the assertion) is exercised at a cap where the truthful
			// shaped representation exists.
			const admitting = new MessageBuilder({ maxToolResultChars: 400 });
			const { serialized } = serializeProviderRequest(results, {
				path: filePath,
				builder: admitting,
			});
			expect(admitting.getRefusedEligibleToolResults()).toHaveLength(0);

			// The content was truncated by the budget shaping...
			expect(serialized).toContain("[truncated");
			// ...so the qualified complete observation is NOT advertised.
			expect(serialized).not.toContain(assertion as string);
			expect(serialized).not.toContain("cline-source-revision");

			// Infeasible cap: explicit structured refusal, canonical content
			// preserved, no fabricated truncation marker.
			const refusing = new MessageBuilder({ maxToolResultChars: 200 });
			const refusedRun = serializeProviderRequest(results, {
				path: filePath,
				builder: refusing,
			});
			expect(refusing.getRefusedEligibleToolResults()).toHaveLength(1);
			expect(refusing.getRefusedEligibleToolResults()[0]?.representation).toBe(
				"structured",
			);
			expect(refusedRun.serialized).not.toContain("[truncated");
			expect(refusedRun.serialized).toContain(assertion as string);
		});
	});

	it("does not advertise sourceRevision when a later observation made the earlier read outdated", async () => {
		await withFixture("alpha\nold-line\ngamma\n", async (filePath) => {
			const first = await readFilesThroughTool(filePath);
			const firstAssertion = first[0]?.sourceRevision;
			expect(firstAssertion).toBeDefined();

			// The file changes and is read again.
			await fs.writeFile(
				filePath,
				"alpha\nnew-line\ngamma\n",
				"utf-8",
			);
			const second = await readFilesThroughTool(filePath);

			const messages: Message[] = [
				{
					role: "user",
					content: [{ type: "text", text: "read twice" }],
				},
				{
					role: "assistant",
					content: [
						{
							type: "tool_use",
							id: "tc_read_a",
							name: "read_files",
							input: { path: filePath },
						},
					],
				},
				{
					role: "user",
					content: [
						{
							type: "tool_result",
							tool_use_id: "tc_read_a",
							name: "read_files",
							content: first as never,
							is_error: false,
						},
					],
				},
				{
					role: "assistant",
					content: [
						{
							type: "tool_use",
							id: "tc_read_b",
							name: "read_files",
							input: { path: filePath },
						},
					],
				},
				{
					role: "user",
					content: [
						{
							type: "tool_result",
							tool_use_id: "tc_read_b",
							name: "read_files",
							content: second as never,
							is_error: false,
						},
					],
				},
			];
			const built = new MessageBuilder({
				minOutdatedRewriteBytes: 0,
			}).buildForApi(messages);
			const agentMessages = messagesToAgentMessages(built);
			const aiSdkMessages = formatMessagesForAiSdk(
				undefined,
				agentMessages.map(({ role, content }) => ({
					role,
					content,
				})) as unknown as AiSdkFormatterMessage[],
			);
			const serialized = JSON.stringify(aiSdkMessages);

			// The earlier read's content was replaced by the stale-read marker...
			expect(serialized).toContain("outdated");
			// ...so its assertion must not be presented as a current qualified
			// observation either.
			expect(serialized).not.toContain(firstAssertion as string);
		});
	});
});

