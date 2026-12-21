/**
 * ACT-CLINEMM-HAA-04-02 — STRUCTURED TOOL-RESULT AGGREGATE ADMISSION.
 *
 * W0 frozen eligible domain: one tool_result occurrence whose content is an
 * ordered array of `ToolOperationResult`-shaped records (the shape emitted by
 * the built-in `run_commands` / text `read_files` producers). Each record
 * carries `query: string`, `result: string`, `success: boolean` and the
 * optional recognized keys `error: string`, `duration: number`,
 * `mutation`, `observation`, `sourceRevision: string`.
 *
 * ACCOUNTING (UTF-16 code units, NOT tokens and NOT serialized JSON bytes):
 *   protected (never rewritten, always retained, counted): query, sourceRevision
 *   mutable   (shaped under the aggregate cap, counted):   result, error
 * The ONE cap `maxToolResultChars` applies to the AGGREGATE of every in-scope
 * model-facing string value of the occurrence — not to each record and not to
 * each leaf.
 *
 * W1 RED: the incumbent structured path (`truncateNestedStrings`) truncates
 * each nested leaf INDEPENDENTLY at the cap, so two operation records with
 * 1,500-code-unit payloads under a 500-code-unit cap project ~1,000 code units
 * and escape the aggregate bound.
 *
 * The witness drives the REAL production path:
 *   SessionRuntime.createRuntimeHooks().beforeModel (installed hook)
 *     -> prepareMessagesForModelRequest -> MessageBuilder.buildForApi
 *   AgentRuntime.prepareModelRequest runs the installed hook, applies the
 *   existing `AgentBeforeModelResult.stop` admission authority, then dispatches.
 * The model is a non-network synthetic spy. Evidence class: SYNTHETIC_REAL.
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
import { afterEach, describe, expect, it } from "vitest";
import { SessionRuntime } from "../../runtime/orchestration/session-runtime-orchestrator";
import { MessageBuilder } from "./message-builder";

const MAX_TOOL_RESULT_ENV = "CLINE_MESSAGE_BUILDER_MAX_TOOL_RESULT_CHARS";
const ORIGINAL_ENV = process.env[MAX_TOOL_RESULT_ENV];
afterEach(() => {
	if (ORIGINAL_ENV === undefined) {
		delete process.env[MAX_TOOL_RESULT_ENV];
	} else {
		process.env[MAX_TOOL_RESULT_ENV] = ORIGINAL_ENV;
	}
});

type OperationRecord = Record<string, unknown>;

/** Frozen protected textual fields: immutable, always retained, counted. */
const PROTECTED_TEXT_KEYS = ["query", "sourceRevision"] as const;
/** Frozen mutable payload slots: shaped under the aggregate cap, counted. */
const MUTABLE_TEXT_KEYS = ["result", "error"] as const;

/**
 * Test-side INDEPENDENT count of the in-scope model-facing string values.
 * Deliberately not derived from any implementation-internal counter.
 */
function eligibleTextLength(records: readonly OperationRecord[]): number {
	let total = 0;
	for (const record of records) {
		for (const key of [...PROTECTED_TEXT_KEYS, ...MUTABLE_TEXT_KEYS]) {
			const value = record[key];
			if (typeof value === "string") {
				total += value.length;
			}
		}
	}
	return total;
}

function conversation(
	content: ToolResultContent["content"],
): Message[] {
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

function projectedResult(messages: Message[]): ToolResultContent {
	for (const message of messages) {
		if (!Array.isArray(message.content)) continue;
		for (const block of message.content) {
			if (block.type === "tool_result") return block;
		}
	}
	throw new Error("missing tool_result block");
}

function projectedRecords(messages: Message[]): OperationRecord[] {
	const block = projectedResult(messages);
	return block.content as unknown as OperationRecord[];
}

type InstalledBeforeModel = NonNullable<AgentRuntimeHooks["beforeModel"]>;

/** Non-network synthetic provider spy at the ACTUAL invocation boundary. */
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

/**
 * The structured operation records the MODEL actually receives, read from the
 * FINAL provider-ready representation (not from a standalone formatter call).
 */
function providerRecords(part: ToolResultPart): OperationRecord[] {
	const value = part.output?.value;
	if (Array.isArray(value)) {
		return value as OperationRecord[];
	}
	return [];
}

interface Driven {
	readonly status: string;
	readonly requests: number;
	readonly dispatched: ToolResultPart[];
}

/**
 * Drive the REAL selected path with cap `cap`, a structured tool-result
 * `output`, and the installed orchestrator beforeModel hook.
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
		hooks: {
			beforeModel: async () => ({
				messages: agentFixture(options.output),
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
		// Permissive independent total-request cap: the aggregate token guard
		// cannot hide the per-occurrence aggregate defect.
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

const CAP = 500;
const PAYLOAD = 1_500;

/** Two distinct operations, two 1,500-code-unit payloads, one occurrence. */
function twoOperationRecords(): OperationRecord[] {
	return [
		{ query: "one", result: "x".repeat(PAYLOAD), success: true },
		{ query: "two", result: "y".repeat(PAYLOAD), success: true },
	];
}

describe("ACT-CLINEMM-HAA-04-02 structured tool-result aggregate admission", () => {
	it("W1 RED: two operation records with 1,500-char payloads satisfy ONE 500-char aggregate cap", () => {
		const records = twoOperationRecords();
		const messages = conversation(
			records as unknown as ToolResultContent["content"],
		);
		const canonicalBefore = structuredClone(messages);

		const projected = projectedRecords(
			new MessageBuilder({ maxToolResultChars: CAP }).buildForApi(messages),
		);

		// CAUSAL DISCRIMINATOR: per-leaf truncation keeps both records but lets
		// the aggregate eligible text escape the ONE per-occurrence cap.
		const aggregate = eligibleTextLength(projected);
		expect(aggregate).toBeLessThanOrEqual(CAP);

		// Semantic conservation: both ordered distinct occurrences survive.
		expect(projected).toHaveLength(2);
		expect(projected[0]?.query).toBe("one");
		expect(projected[1]?.query).toBe("two");
		expect(projected[0]?.success).toBe(true);
		expect(projected[1]?.success).toBe(true);

		// Canonical conversation bytes are conserved.
		expect(messages).toEqual(canonicalBefore);
	});

	it("W1 positive control: single under-cap record is unchanged and admitted once", async () => {
		const records = [{ query: "one", result: "small", success: true }];
		const messages = conversation(
			records as unknown as ToolResultContent["content"],
		);
		const projected = projectedRecords(
			new MessageBuilder({ maxToolResultChars: CAP }).buildForApi(messages),
		);
		expect(projected).toEqual(records);
		expect(eligibleTextLength(projected)).toBeLessThanOrEqual(CAP);

		const driven = await driveSelectedPath({ cap: CAP, output: records });
		expect(driven.requests).toBe(1);
		expect(driven.dispatched).toHaveLength(1);
		const part = driven.dispatched[0] as ToolResultPart;
		expect(part.toolCallId).toBe("tool_1");
		expect(providerRecords(part)).toEqual(records);
	});

	it("W1 positive control: two small records are unchanged, ordered and admitted once", async () => {
		const records = [
			{ query: "one", result: "a".repeat(20), success: true },
			{ query: "two", result: "b".repeat(20), success: false, error: "boom" },
		];
		const driven = await driveSelectedPath({ cap: CAP, output: records });
		expect(driven.requests).toBe(1);
		expect(driven.dispatched).toHaveLength(1);
		const part = driven.dispatched[0] as ToolResultPart;
		const received = providerRecords(part);
		expect(received).toEqual(records);
		expect(eligibleTextLength(received)).toBeLessThanOrEqual(CAP);
	});

	it("many small records and two IDENTICAL queries: no cap multiplication, no dedup, no identity loss", () => {
		const records = Array.from({ length: 40 }, (_, index) => ({
			query: index < 2 ? "same" : `q${index}`,
			result: "rrr",
			success: true,
		}));
		const projected = projectedRecords(
			new MessageBuilder({ maxToolResultChars: CAP }).buildForApi(
				conversation(records as unknown as ToolResultContent["content"]),
			),
		);
		// Under the ONE aggregate cap: exact records, no marker, no shaping.
		expect(projected).toEqual(records);
		// Cardinality, order and duplicate identity all survive.
		expect(projected).toHaveLength(records.length);
		expect(projected.map((entry) => entry.query)).toEqual(
			records.map((entry) => entry.query),
		);
		expect(projected[0]?.query).toBe(projected[1]?.query);
		// ONE aggregate cap, not one per record and not one per leaf.
		expect(eligibleTextLength(projected)).toBeLessThanOrEqual(CAP);
	});

	it("many over-cap records with an infeasible marker floor: explicit refusal, canonical bytes kept", () => {
		// 40 records × 30-code-unit payloads need 40 truthful markers inside a
		// mutable budget of 374: no marker can fit, so the occurrence is
		// REFUSED rather than silently mangled, dropped or passed through.
		const records = Array.from({ length: 40 }, (_, index) => ({
			query: `q${index}`,
			result: "r".repeat(30),
			success: true,
		}));
		const messages = conversation(
			records as unknown as ToolResultContent["content"],
		);
		const canonicalBefore = structuredClone(messages);
		const builder = new MessageBuilder({ maxToolResultChars: CAP });
		const block = projectedResult(builder.buildForApi(messages));
		// No record is erased, flattened or lied about: canonical content kept.
		expect(block.content as unknown as OperationRecord[]).toEqual(records);
		expect(messages).toEqual(canonicalBefore);
		expect(builder.getRefusedEligibleToolResults()).toHaveLength(1);
		expect(builder.getRefusedEligibleToolResults()[0]?.representation).toBe(
			"structured",
		);
	});

	it("mixed success/failure with error slots: statuses, protected fields and per-slot accounting", () => {
		const records = [
			{ query: "ok-1", result: "a".repeat(900), success: true },
			{
				query: "bad-1",
				result: "",
				success: false,
				error: "e".repeat(900),
			},
		];
		const projected = projectedRecords(
			new MessageBuilder({ maxToolResultChars: CAP }).buildForApi(
				conversation(records as unknown as ToolResultContent["content"]),
			),
		);
		expect(projected).toHaveLength(2);
		expect(projected[0]?.success).toBe(true);
		expect(projected[1]?.success).toBe(false);
		expect(projected[0]?.query).toBe("ok-1");
		expect(projected[1]?.query).toBe("bad-1");
		// Omission is not tool failure: the empty result stays a string.
		expect(typeof projected[1]?.result).toBe("string");
		expect(eligibleTextLength(projected)).toBeLessThanOrEqual(CAP);
		// Both shaped slots carry the truthful omission marker.
		expect(String(projected[0]?.result)).toContain("...[truncated");
		expect(String(projected[1]?.error)).toContain("...[truncated");
	});

	it("protected query alone exceeding the cap: explicit refusal, no dispatch, canonical bytes kept", async () => {
		const records = [
			{
				query: "Q".repeat(600),
				result: "payload",
				success: true,
			},
		];
		const messages = conversation(
			records as unknown as ToolResultContent["content"],
		);
		const canonicalBefore = structuredClone(messages);
		const builder = new MessageBuilder({ maxToolResultChars: CAP });
		const block = projectedResult(builder.buildForApi(messages));
		// The oversized protected query is NEVER rewritten or truncated.
		expect((block.content as unknown as OperationRecord[])[0]?.query).toBe(
			"Q".repeat(600),
		);
		expect(builder.getRefusedEligibleToolResults()).toHaveLength(1);
		expect(builder.getRefusedEligibleToolResults()[0]?.representation).toBe(
			"structured",
		);
		expect(messages).toEqual(canonicalBefore);

		const driven = await driveSelectedPath({ cap: CAP, output: records });
		expect(driven.requests).toBe(0);
		expect(driven.dispatched).toHaveLength(0);
		expect(driven.status).not.toBe("completed");
	});

	it("sourceRevision: retained for an unchanged observation, dropped for a shaped one", () => {
		const records = [
			{
				query: "read_files",
				result: "short unchanged observation",
				success: true,
				observation: { observationId: "obs-1" },
				sourceRevision: "rev-keep",
			},
			{
				query: "read_files",
				result: "z".repeat(1_500),
				success: true,
				observation: { observationId: "obs-2" },
				sourceRevision: "rev-drop",
			},
		];
		const projected = projectedRecords(
			new MessageBuilder({ maxToolResultChars: CAP }).buildForApi(
				conversation(records as unknown as ToolResultContent["content"]),
			),
		);
		expect(projected).toHaveLength(2);
		// The unchanged record keeps its exact observation assertion and fact.
		expect(projected[0]?.sourceRevision).toBe("rev-keep");
		expect(projected[0]?.observation).toEqual({ observationId: "obs-1" });
		// The shaped record loses ONLY the assertion — the fact and identity stay.
		expect(projected[1]?.sourceRevision).toBeUndefined();
		expect(projected[1]?.observation).toEqual({ observationId: "obs-2" });
		expect(projected[1]?.query).toBe("read_files");
		expect(projected[1]?.success).toBe(true);
		// No minted or rewritten revision; aggregate still within ONE cap.
		expect(JSON.stringify(projected)).not.toContain("rev-drop");
		expect(eligibleTextLength(projected)).toBeLessThanOrEqual(CAP);
	});

	it("mixed admitted+refused preparation: no dispatch; the SAME hook admits a later clean build", async () => {
		const admitted = [
			{ query: "one", result: "small", success: true },
			{ query: "two", result: "tiny", success: true },
		];
		const refused = [{ query: "Q".repeat(600), result: "x", success: true }];
		// Mutable fixture: the SAME session/hook is driven twice. The first
		// build contains one refused eligible occurrence (plus admitted ones),
		// the second contains only admitted records.
		let current = refused;
		process.env[MAX_TOOL_RESULT_ENV] = String(CAP);
		const session = new SessionRuntime({
			providerId: "anthropic",
			modelId: "claude-3-5-sonnet",
			apiKey: "test-key",
			systemPrompt: "You are a helpful assistant.",
			tools: [],
			hooks: {
				beforeModel: async () => ({ messages: agentFixture(current) }),
			},
		} as never);
		await (
			session as unknown as { ensureExtensionsInitialized(): Promise<void> }
		).ensureExtensionsInitialized();
		const installed = (
			session as unknown as {
				createRuntimeHooks(): { beforeModel: InstalledBeforeModel };
			}
		).createRuntimeHooks();

		const mixedModel = new ScriptedModel();
		const mixedRuntime = new AgentRuntime({
			model: mixedModel,
			prepareTurn: async () => ({}),
			hooks: { beforeModel: installed.beforeModel },
		});
		await mixedRuntime.run("hello");
		expect(mixedModel.requests.length).toBe(0);
		expect(mixedModel.requests.flatMap(dispatchedToolResults)).toHaveLength(0);

		// A refusal record is preparation-local: the same hook on a later
		// independent admitted build must dispatch exactly once.
		current = admitted;
		const cleanModel = new ScriptedModel();
		const cleanRuntime = new AgentRuntime({
			model: cleanModel,
			prepareTurn: async () => ({}),
			hooks: { beforeModel: installed.beforeModel },
		});
		await cleanRuntime.run("hello");
		expect(cleanModel.requests.length).toBe(1);
		expect(cleanModel.requests.flatMap(dispatchedToolResults)).toHaveLength(1);
	});
});
