/**
 * ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 (CORRECTION-01) — P1.
 *
 * ============================================================================
 * WHY THIS WITNESS EXISTS
 * ============================================================================
 *
 * The predecessor W3.12 witness injected the terminal observations DIRECTLY
 * into `PckGenerate` and hand-built the capture record. It therefore proved
 * the ATTEMPT and the WRITER, but not the two intervening PRODUCTION
 * boundaries:
 *
 *   provider terminal response
 *     -> generateSummary                 (usage carries the counters)
 *     -> PCK generation adapter          (production forwarding)
 *     -> runPckAttempt
 *     -> compaction capture construction
 *     -> JSONL writer
 *
 * This witness drives that whole chain over the REAL compaction fixture
 * (`createContextCompactionPrepareTurn` -> the real compaction pipeline ->
 * `runPckAttempt` -> `recordPckPrefixCapture`) with only the HTTP boundary
 * stubbed, and reads the ACTUAL JSONL the production writer produced.
 *
 * ============================================================================
 * THE DEFECT IT ESTABLISHES (RED row)
 * ============================================================================
 *
 * `generateSummary` reports the provider's output/reasoning counters INSIDE
 * `usage`; the PCK attempt reads them as TOP-LEVEL terminal observations. An
 * adapter that forwards the summary object unchanged therefore DROPS both
 * counters, and the capture records them as UNKNOWN although the provider
 * reported them.
 *
 * ============================================================================
 * THE CORRECTION IT QUALIFIES (GREEN rows)
 * ============================================================================
 *
 * The production adapter now runs `forwardPckTerminalObservations(summary)`,
 * the SAME exported mapping this witness runs. So the GREEN rows prove the
 * production code, not a re-implementation.
 *
 * No raw content is captured, no new diagnostic subsystem is introduced and
 * no policy, parser or shared-protocol change is made.
 */

import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type * as LlmsProviders from "@cline/llms";
import type { MessageWithMetadata } from "@cline/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MessageBuilder } from "../../../session/services/message-builder";
import {
	createCompactionStateAwarePrepareTurn,
	createContextCompactionPrepareTurn,
} from "../compaction";
import { generateSummary } from "../summary-generation";
import { forwardPckTerminalObservations } from "./runtime";

const PARENT_SYSTEM_PROMPT = "You are a helpful coding assistant.";
const TOOL_CALL_ID = "call_budget_propagation";

/** The public text a length-terminated checkpoint produced, cut mid-JSON. */
const TRUNCATED_CHECKPOINT_TEXT =
	'{"records": [{"kind": "observation", "assurance": "tool_obs';

const PARENT_TOOLS = [
	{
		name: "run_commands",
		description: "Run shell commands.",
		inputSchema: {
			type: "object",
			properties: {
				commands: { type: "array", items: { type: "string" } },
			},
			required: ["commands"],
		},
	},
];

function chunk(delta: unknown, finish: string | null = null): string {
	return `data: ${JSON.stringify({
		id: "cmpl-1",
		object: "chat.completion.chunk",
		created: 1,
		model: "test-model",
		choices: [{ index: 0, delta, finish_reason: finish }],
	})}\n\n`;
}

/**
 * A terminal response that ends at the OUTPUT BUDGET (`finish_reason:
 * "length"`) and reports the provider's usage explicitly.
 */
function lengthTerminatedSse(
	text: string,
	usage: Record<string, unknown> | undefined,
): string {
	const final = [
		`data: ${JSON.stringify({
			id: "cmpl-1",
			object: "chat.completion.chunk",
			created: 1,
			model: "test-model",
			choices: [{ index: 0, delta: {}, finish_reason: "length" }],
			...(usage ? { usage } : {}),
		})}`,
		"",
	].join("\n\n");
	return `${chunk({ role: "assistant", content: text })}${final}data: [DONE]\n\n`;
}

function stopSse(text: string): string {
	return `${chunk({ role: "assistant", content: text })}${chunk({}, "stop")}data: [DONE]\n\n`;
}

function history(): MessageWithMetadata[] {
	return [
		{
			role: "user",
			id: "msg_task",
			content: "Inspect the deployment configuration and report findings.",
		} as unknown as MessageWithMetadata,
		{
			role: "assistant",
			id: "msg_call",
			content: [
				{
					type: "tool_use",
					id: TOOL_CALL_ID,
					name: "run_commands",
					input: { commands: ["kc.sh build"] },
				},
			],
		} as unknown as MessageWithMetadata,
		{
			role: "user",
			id: "msg_result",
			content: [
				{
					type: "tool_result",
					tool_use_id: TOOL_CALL_ID,
					name: "run_commands",
					content: [{ type: "text", text: "build completed" }],
				},
			],
		} as unknown as MessageWithMetadata,
	];
}

const CAPTURE_FILE = join("pck-prefix-capture", "pck-prefix-capture.jsonl");

function readCaptureRecords(dataDir: string): Record<string, unknown>[] {
	const file = join(dataDir, CAPTURE_FILE);
	if (!existsSync(file)) {
		return [];
	}
	return readFileSync(file, "utf8")
		.split("\n")
		.filter((line) => line.trim().length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>);
}

let previousEnv: Record<string, string | undefined> = {};

beforeEach(() => {
	previousEnv = {
		CLINEMM_PCK_PREFIX_CAPTURE: process.env.CLINEMM_PCK_PREFIX_CAPTURE,
		CLINEMM_PCK_CLOSED_ENABLED: process.env.CLINEMM_PCK_CLOSED_ENABLED,
		CLINEMM_PCK_PREFIX_PRESERVING_ENABLED:
			process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED,
		CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	};
});

afterEach(() => {
	for (const [key, value] of Object.entries(previousEnv)) {
		if (value === undefined) {
			delete process.env[key];
		} else {
			process.env[key] = value;
		}
	}
});

/**
 * Drive the REAL production compaction/PCK composition with only the HTTP
 * boundary stubbed, then return the ACTUAL capture records it wrote.
 *
 * `adapter` selects which generation adapter the checkpoint seam runs:
 *
 *   "raw"        the summary forwarded UNCHANGED — the adapter that DROPS the
 *                counters (the RED control),
 *   "forwarded"  the PRODUCTION adapter's `forwardPckTerminalObservations`
 *                mapping (the GREEN treatment).
 */
async function runComposition(options: {
	readonly pckResponse: string;
	readonly dataDir: string;
	readonly adapter: "raw" | "forwarded";
}): Promise<{ records: Record<string, unknown>[]; errors: string[] }> {
	process.env.CLINEMM_PCK_CLOSED_ENABLED = "1";
	process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED = "1";
	process.env.CLINEMM_PCK_PREFIX_CAPTURE = "1";
	process.env.CLINE_DATA_DIR = options.dataDir;
	const errors: string[] = [];
	const fetchStub = (async (url: unknown, init: unknown) => {
		const requestInit = init as { body?: string } | undefined;
		const body = JSON.parse(requestInit?.body ?? "{}") as Record<
			string,
			unknown
		>;
		const isPckRequest = JSON.stringify(body).includes(
			"WORKING-KNOWLEDGE CHECKPOINT",
		);
		void url;
		return new Response(
			isPckRequest ? options.pckResponse : stopSse("## Goal\ninspect"),
			{
				status: 200,
				headers: { "content-type": "text/event-stream" },
			},
		);
	}) as unknown as typeof fetch;

	const providerConfig = {
		providerId: "openai-compatible",
		modelId: "test-model",
		apiKey: "test-key",
		baseUrl: "http://endpoint.invalid/v1",
		maxOutputTokens: 4096,
		thinking: false,
		fetch: fetchStub,
	} as unknown as LlmsProviders.ProviderConfig;

	const providerId = "openai-compatible";
	const modelId = "test-model";
	const innerModel = {
		id: modelId,
		provider: providerId,
		info: { id: modelId, maxInputTokens: 16_000 },
	} as unknown as Parameters<
		NonNullable<
			Parameters<typeof createCompactionStateAwarePrepareTurn>[0]["compact"]
		>
	>[0]["model"];
	const outerModel = {
		id: modelId,
		provider: providerId,
		info: { id: modelId, maxInputTokens: 128_000 },
	} as unknown as Parameters<
		NonNullable<
			Parameters<typeof createCompactionStateAwarePrepareTurn>[0]["compact"]
		>
	>[0]["model"];
	const messages = history();
	const parentProjection = new MessageBuilder().buildForApi(
		messages as unknown as Parameters<MessageBuilder["buildForApi"]>[0],
	);
	const inner = createContextCompactionPrepareTurn(
		{
			providerId,
			modelId,
			providerConfig: providerConfig as never,
			compaction: {
				enabled: true,
				strategy: "agentic",
				preserveRecentTokens: 1,
			},
			logger: undefined,
		},
		{ mode: "manual" },
	);
	const prepareTurn = createCompactionStateAwarePrepareTurn({
		compact: (context) =>
			inner?.({ ...context, model: innerModel }) ?? Promise.resolve(undefined),
		getState: () => undefined,
		prepareApiMessages: async (msgs) => msgs,
		saveState: () => undefined,
		knowledgeCheckpoint: {
			generate: async ({ systemPrompt, request, signal, messages, tools }) => {
				try {
					const summary = await generateSummary({
						providerConfig: providerConfig as never,
						systemPrompt,
						request,
						...(messages ? { messages } : {}),
						...(tools ? { tools: tools as never } : {}),
						signal,
					});
					return options.adapter === "forwarded"
						? forwardPckTerminalObservations(summary)
						: summary;
				} catch (error) {
					errors.push(String(error));
					throw error;
				}
			},
			decisionId: () => "decision-propagation-1",
			deadlineMs: () => 30_000,
		},
	});
	await prepareTurn({
		agentId: "agent-1",
		conversationId: "conv-1",
		parentAgentId: null,
		iteration: 1,
		abortSignal: new AbortController().signal,
		systemPrompt: PARENT_SYSTEM_PROMPT,
		tools: PARENT_TOOLS,
		messages,
		apiMessages: parentProjection as unknown as MessageWithMetadata[],
		model: outerModel,
	});
	return { records: readCaptureRecords(options.dataDir), errors };
}

describe("ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 (CORRECTION-01) — P1 propagation", () => {
	const USAGE = {
		prompt_tokens: 87_244,
		completion_tokens: 1_024,
		total_tokens: 88_268,
		prompt_tokens_details: { cached_tokens: 77_364 },
	};
	const TRUNCATED_BYTES = Buffer.byteLength(TRUNCATED_CHECKPOINT_TEXT, "utf8");

	it("P1.1 RED: an UNFORWARDED adapter drops the reported counters at the boundary", async () => {
		// The provider reported 1 024 output tokens. The adapter that hands
		// the summary through unchanged loses the counter, so the ACTUAL
		// production capture can only record it as UNKNOWN.
		const dataDir = mkdtempSync(join(tmpdir(), "pck-propagation-red-"));
		try {
			const { records, errors } = await runComposition({
				pckResponse: lengthTerminatedSse(TRUNCATED_CHECKPOINT_TEXT, USAGE),
				dataDir,
				adapter: "raw",
			});
			expect(errors).toEqual([]);
			expect(records).toHaveLength(1);
			const record = records[0];
			// The terminal reason and the measured text size DO cross this
			// boundary — they are top-level on the summary.
			expect(record.normalizedFinishReason).toBe("max-tokens");
			expect(record.publicTextByteSize).toBe(TRUNCATED_BYTES);
			// The provider-reported counters DO NOT.
			expect(record.outputTokens).toBeUndefined();
			expect(record.reasoningTokenCount).toBeUndefined();
		} finally {
			rmSync(dataDir, { recursive: true, force: true });
		}
	});

	it("P1.2 GREEN: the PRODUCTION forwarding conserves the reported counters into the actual capture", async () => {
		const dataDir = mkdtempSync(join(tmpdir(), "pck-propagation-green-"));
		try {
			const { records, errors } = await runComposition({
				pckResponse: lengthTerminatedSse(TRUNCATED_CHECKPOINT_TEXT, USAGE),
				dataDir,
				adapter: "forwarded",
			});
			expect(errors).toEqual([]);
			expect(records).toHaveLength(1);
			const record = records[0];
			// The JSONL the PRODUCTION writer produced carries:
			//   - the NORMALIZED finish reason,
			//   - the provider-reported OUTPUT tokens,
			//   - the MEASURED public-text byte size.
			expect(record.normalizedFinishReason).toBe("max-tokens");
			expect(record.outputTokens).toBe(1_024);
			expect(record.publicTextByteSize).toBe(TRUNCATED_BYTES);
			// The usage path is unbroken as well.
			expect(record.inputTokens).toBe(87_244);
			expect(record.cacheReadTokens).toBe(77_364);
			// The provider reported NO reasoning breakdown for this response,
			// and the EXISTING provider adapter reports the reasoning counter
			// as 0. That zero is the adapter's REPORTED value, forwarded
			// verbatim — not a zero fabricated by this code. Distinguishing a
			// reported 0 from an unreported counter is NOT possible at this
			// seam (see P1.4); closing that gap would be a shared-adapter
			// change this correction does not make.
			expect(record.reasoningTokenCount).toBe(0);
			// The extraction outcome is decided by the PARSER, independently of
			// the length termination.
			expect(record.extractionOutcome).toBe("failed");
			expect(record.failureReason).toBe("invalid_json");
			expect(record.committedRecordCount).toBe(0);
			// A physical dispatch really happened, so the request identity and
			// duration are present.
			expect(typeof record.pckPhysicalAttemptId).toBe("string");
			expect(record.durationMs).toBeTypeOf("number");
		} finally {
			rmSync(dataDir, { recursive: true, force: true });
		}
	});

	it("P1.3: a REPORTED reasoning count is conserved through the same chain", async () => {
		const dataDir = mkdtempSync(join(tmpdir(), "pck-propagation-reasoning-"));
		try {
			const { records, errors } = await runComposition({
				pckResponse: lengthTerminatedSse(TRUNCATED_CHECKPOINT_TEXT, {
					...USAGE,
					completion_tokens_details: { reasoning_tokens: 37 },
				}),
				dataDir,
				adapter: "forwarded",
			});
			expect(errors).toEqual([]);
			const record = records[0];
			// The EXISTING provider adapter SPLITS the reported completion
			// total into the visible (text) remainder and the reasoning
			// breakdown: 1 024 reported completion tokens = 987 visible +
			// 37 reasoning. That split is the adapter's own normalization and
			// is NOT changed here; what this row establishes is that BOTH
			// components cross the PCK adapter boundary intact.
			expect(record.outputTokens).toBe(987);
			expect(record.reasoningTokenCount).toBe(37);
			expect(record.normalizedFinishReason).toBe("max-tokens");
		} finally {
			rmSync(dataDir, { recursive: true, force: true });
		}
	});

	it("P1.4: a response with NO provider usage report reaches the capture as the adapter's reported zeros", async () => {
		const dataDir = mkdtempSync(join(tmpdir(), "pck-propagation-nousage-"));
		try {
			const { records, errors } = await runComposition({
				pckResponse: lengthTerminatedSse(TRUNCATED_CHECKPOINT_TEXT, undefined),
				dataDir,
				adapter: "forwarded",
			});
			expect(errors).toEqual([]);
			const record = records[0];
			// The terminal reason and the measured text size do NOT depend on
			// a usage report, so they remain fully observable.
			expect(record.normalizedFinishReason).toBe("max-tokens");
			expect(record.publicTextByteSize).toBe(TRUNCATED_BYTES);
			// The counters arrive exactly as the EXISTING provider adapter
			// reports them when the provider reported no usage: the OUTPUT
			// counter arrives as the adapter's 0, while the REASONING counter
			// stays ABSENT. This correction neither invents nor suppresses
			// either value — it forwards what the adapter reported.
			//
			// THE RETAINED LIMITATION: because the adapter can report an
			// output 0 for a request whose usage the provider never sent, a
			// zero here is not positive evidence that the request consumed
			// zero tokens. Separating "reported 0" from "not reported" would
			// require a shared provider-adapter change, which this ACT does
			// not make; the reasoning-token consumption of the live specimen
			// therefore remains UNKNOWN.
			expect(record.outputTokens).toBe(0);
			expect(record.reasoningTokenCount).toBeUndefined();
		} finally {
			rmSync(dataDir, { recursive: true, force: true });
		}
	});
});
