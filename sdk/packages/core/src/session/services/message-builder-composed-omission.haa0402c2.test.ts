/**
 * ACT-CLINEMM-HAA-04-02-C2 — COMPOSED OMISSION CONSERVATION.
 *
 * Discriminating rows for the P0 silent-omission defect: the late aggregate
 * byte-budget stage must never present a nonempty original structured payload
 * slot as an empty/unmarked value. All probes drive the REAL production path:
 *   MessageBuilder.buildForApi (per-occurrence projection -> aggregate byte
 *   budget -> late origin-aware shaping) and, for admission, the REAL installed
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
import { describe, expect, it } from "vitest";
import { SessionRuntime } from "../../runtime/orchestration/session-runtime-orchestrator";
import { MessageBuilder } from "./message-builder";

type OperationRecord = Record<string, unknown>;

const BUDGET_MARKER =
	/\.\.\.\[truncated (\d+) chars to fit provider request budget\]\.\.\./;

function budgetMarker(omitted: number): string {
	return `\n\n...[truncated ${omitted} chars to fit provider request budget]...\n\n`;
}

function conversation(content: unknown): Message[] {
	return [
		{
			role: "assistant",
			content: [
				{
					type: "tool_use",
					id: "tool_1",
					name: "read_files",
					input: { files: [{ path: "/tmp/example.txt" }] },
				},
			],
		},
		{
			role: "user",
			content: [
				{
					type: "tool_result",
					tool_use_id: "tool_1",
					name: "read_files",
					content: content as ToolResultContent["content"],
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

function hasLoneSurrogate(text: string): boolean {
	for (let index = 0; index < text.length; index += 1) {
		const code = text.charCodeAt(index);
		if (code >= 0xd800 && code <= 0xdbff) {
			const next = text.charCodeAt(index + 1);
			if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
			index += 1;
		} else if (code >= 0xdc00 && code <= 0xdfff) {
			return true;
		}
	}
	return false;
}

/** Independent origin-partition verification of one shaped slot. */
function assertTruthfulProjection(
	origin: string,
	text: string,
): { omitted: number; retained: number } {
	const match = BUDGET_MARKER.exec(text);
	expect(match, "shaped slot must carry a budget marker").not.toBeNull();
	const omitted = Number(match?.[1]);
	const marker = budgetMarker(omitted);
	const markerPos = text.indexOf(marker);
	expect(markerPos).toBeGreaterThanOrEqual(0);
	// Exactly one generated marker.
	expect(text.indexOf(marker, markerPos + marker.length)).toBe(-1);
	const prefix = text.slice(0, markerPos);
	const suffix = text.slice(markerPos + marker.length);
	const retained = prefix.length + suffix.length;
	// Origin partition: retained + omitted === original length.
	expect(retained + omitted).toBe(origin.length);
	// Retained head/tail are ordered, disjoint, exact ORIGIN slices.
	expect(prefix).toBe(origin.slice(0, prefix.length));
	expect(suffix).toBe(
		suffix.length === 0 ? "" : origin.slice(origin.length - suffix.length),
	);
	// Generated marker units are NOT counted as retained original units.
	expect(text.length).toBe(retained + marker.length);
	// Surrogate pairs preserved for well-formed input.
	expect(hasLoneSurrogate(text)).toBe(false);
	return { omitted, retained };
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
					toolName: "read_files",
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
					toolName: "read_files",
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

describe("HAA-04-02-C2 P0: five-row late aggregate byte-target conservation", () => {
	it("W2 GREEN: infeasible byte target retains the valid projection, never a silent empty", () => {
		const original = {
			query: "/tmp/example.txt",
			result: "z".repeat(1000),
			success: true,
			sourceRevision: "rev-example",
			observation: { observationId: "obs-example" },
		};
		const rows = [
			{ maxTotalTextBytes: 6_000_000, expectShaped: false, expectRev: true },
			{ maxTotalTextBytes: 300, expectShaped: true, expectRev: false },
			{ maxTotalTextBytes: 100, expectShaped: false, expectRev: true },
			{ maxTotalTextBytes: 30, expectShaped: false, expectRev: true },
			{ maxTotalTextBytes: 10, expectShaped: false, expectRev: true },
		];
		for (const row of rows) {
			const messages = conversation([structuredClone(original)]);
			const canonicalBefore = structuredClone(messages);
			const builder = new MessageBuilder({
				maxToolResultChars: 8000,
				maxTotalTextBytes: row.maxTotalTextBytes,
			});
			const out = builder.buildForApi(structuredClone(messages) as Message[]);
			const rec = projectedRecords(out)[0] as OperationRecord;
			const result = rec.result as string;
			// NEVER a silent empty.
			expect(result.length).toBeGreaterThan(0);
			if (row.expectShaped) {
				// Feasible late shape: truthful origin partition with exact marker.
				assertTruthfulProjection(original.result, result);
				expect(result.length).toBeLessThan(original.result.length);
			} else {
				// Best-effort shortfall: valid prior projection retained verbatim.
				expect(result).toBe(original.result);
			}
			// sourceRevision conservative: kept iff supporting payload unchanged.
			if (row.expectRev) {
				expect(rec.sourceRevision).toBe("rev-example");
			} else {
				expect(rec.sourceRevision).toBeUndefined();
				expect(JSON.stringify(out)).not.toContain("rev-example");
			}
			// Protected identity untouched; canonical bytes unchanged.
			expect(rec.query).toBe("/tmp/example.txt");
			expect(rec.success).toBe(true);
			expect(rec.observation).toEqual({ observationId: "obs-example" });
			expect(builder.getRefusedEligibleToolResults()).toHaveLength(0);
			expect(messages).toEqual(canonicalBefore);
		}
	});
});

describe("HAA-04-02-C2 P1: successive shaping conserves original omission", () => {
	it("stage-1 per-result cap THEN stage-2 byte budget: marker counts ORIGINAL units", () => {
		const origin = "A".repeat(10000);
		const messages = conversation([
			{ query: "q", result: origin, success: true, sourceRevision: "rev" },
		]);
		const builder = new MessageBuilder({
			maxToolResultChars: 8000,
			maxTotalTextBytes: 500,
		});
		const out = builder.buildForApi(messages);
		const rec = projectedRecords(out)[0] as OperationRecord;
		const shaped = rec.result as string;
		// Reproduced against the TRUE origin (10000), not the stage-1 output.
		const { omitted, retained } = assertTruthfulProjection(origin, shaped);
		expect(retained).toBe(origin.length - omitted);
		// The stage-2 marker must NOT report a count derived from the stage-1
		// marker text (the historical "7562" defect).
		expect(omitted).toBeGreaterThan(8000);
		// Only ONE budget marker, and no stale stage-1 default marker survives.
		expect(shaped).not.toContain("...[truncated 2");
		// Revision dropped because the supporting payload was reshaped.
		expect(rec.sourceRevision).toBeUndefined();
	});
});

describe("HAA-04-02-C2 P2: controls and variants", () => {
	it("genuinely empty original slot stays empty with no spurious marker", () => {
		const messages = conversation([{ query: "q", result: "", success: true }]);
		const builder = new MessageBuilder({
			maxToolResultChars: 8000,
			maxTotalTextBytes: 300,
		});
		const out = builder.buildForApi(messages);
		const rec = projectedRecords(out)[0] as OperationRecord;
		expect(rec.result).toBe("");
	});

	it("empty success slot stays empty while sibling error slot is truthfully shaped", () => {
		const origin = "E".repeat(1000);
		const messages = conversation([
			{ query: "q", result: "", error: origin, success: false },
		]);
		const builder = new MessageBuilder({
			maxToolResultChars: 8000,
			maxTotalTextBytes: 300,
		});
		const out = builder.buildForApi(messages);
		const rec = projectedRecords(out)[0] as OperationRecord;
		expect(rec.result).toBe("");
		assertTruthfulProjection(origin, rec.error as string);
	});

	it("surrogate-pair payload keeps valid UTF-16 under origin-aware shaping", () => {
		const origin = "😀".repeat(500);
		const messages = conversation([{ query: "q", result: origin, success: true }]);
		const builder = new MessageBuilder({
			maxToolResultChars: 8000,
			maxTotalTextBytes: 300,
		});
		const out = builder.buildForApi(messages);
		const rec = projectedRecords(out)[0] as OperationRecord;
		assertTruthfulProjection(origin, rec.result as string);
	});

	it("literal marker-like payload is never parsed as generated metadata", () => {
		const literal = "...[truncated 5 chars to fit provider request budget]...";
		const messages = conversation([{ query: "q", result: literal, success: true }]);
		const builder = new MessageBuilder({
			maxToolResultChars: 8000,
			maxTotalTextBytes: 100,
		});
		const out = builder.buildForApi(messages);
		const rec = projectedRecords(out)[0] as OperationRecord;
		expect(rec.result).toBe(literal);
	});
});

describe("HAA-04-02-C2 P3: selected-path admission", () => {
	it("infeasible soft byte target still admits the valid retained projection once", async () => {
		const records = [
			{
				query: "/tmp/example.txt",
				result: "z".repeat(1000),
				success: true,
				sourceRevision: "rev-example",
				observation: { observationId: "obs-example" },
			},
		];
		const driven = await driveSelectedPath({
			cap: 8000,
			maxTotalTextBytes: 100,
			output: records,
		});
		expect(driven.requests).toBe(1);
	});
});
