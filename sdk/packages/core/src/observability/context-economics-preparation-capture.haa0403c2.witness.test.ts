/**
 * ACT-CLINEMM-HAA-04-03-C2 — W1 ACTUAL-ACTIVATION GAP WITNESS (SYNTHETIC_REAL).
 *
 * C1 delivered `context-economics-preparation-capture.ts` with:
 *   - `captureArmed` initialised to `undefined`;
 *   - `observePreparationAttribution` returning immediately unless
 *     `captureArmed === true`;
 *   - the exported `setPreparationAttributionCaptureArmed` with NO production
 *     caller (source-level finding; the runtime never arms it).
 *
 * This witness drives the REAL selected provider path on the UNMODIFIED C1
 * entry — SessionRuntime + AgentRuntime, the installed beforeModel hook, the
 * production `MessageBuilder`, and a non-network scripted provider spy — with
 * a genuine ADMITTED oversized eligible tool result, and observes that the
 * production runtime emits ZERO preparation-attribution records. The capture
 * is never armed by the real runtime, so `readRetainedPreparationAttribution`
 * returns `undefined` and the incident export cannot disclose a series.
 *
 * No provider is contacted, no credentials are used. Evidence class:
 * SYNTHETIC_REAL (never LIVE).
 */
import { AgentRuntime } from "@cline/agents";
import type {
	AgentMessage,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRuntimeHooks,
} from "@cline/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SessionRuntime } from "../runtime/orchestration/session-runtime-orchestrator";
import {
	clearPreparationAttribution,
	getPreparationAttributionRecords,
	isPreparationAttributionCaptureArmed,
	observePreparationAttribution,
	readRetainedPreparationAttribution,
	setPreparationAttributionCaptureArmed,
} from "./context-economics-preparation-capture";

const MAX_TOOL_RESULT_ENV = "CLINE_MESSAGE_BUILDER_MAX_TOOL_RESULT_CHARS";
const ORIGINAL_ENV = process.env[MAX_TOOL_RESULT_ENV];

beforeEach(() => {
	// Production initial state: nothing has armed the capture.
	clearPreparationAttribution();
});

afterEach(() => {
	clearPreparationAttribution();
	if (ORIGINAL_ENV === undefined) {
		delete process.env[MAX_TOOL_RESULT_ENV];
	} else {
		process.env[MAX_TOOL_RESULT_ENV] = ORIGINAL_ENV;
	}
});

type InstalledBeforeModel = NonNullable<AgentRuntimeHooks["beforeModel"]>;

/** Non-network synthetic provider spy at the ACTUAL dispatch boundary. */
class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		return (async function* () {
			yield { type: "text-delta", text: "ok" } as AgentModelEvent;
			yield { type: "finish", reason: "stop" } as AgentModelEvent;
		})();
	}
}

function fixtureConversation(output: unknown): AgentMessage[] {
	return [
		{
			id: "msg_assistant",
			role: "assistant",
			createdAt: 1,
			content: [{ type: "tool-call", toolCallId: "tool_1", toolName: "custom_tool", input: {} }],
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

const ADMITTED_OVERSIZED_SPLIT = [
	{ type: "text" as const, text: "H".repeat(7_000) },
	{ type: "text" as const, text: "Z".repeat(7_000) },
];

async function driveSelectedPath(): Promise<{ requests: number }> {
	process.env[MAX_TOOL_RESULT_ENV] = "8000";
	const session = new SessionRuntime({
		providerId: "anthropic",
		modelId: "claude-3-5-sonnet",
		apiKey: "test-key",
		systemPrompt: "You are a helpful assistant.",
		tools: [],
		hooks: {
			beforeModel: async () => ({ messages: fixtureConversation(ADMITTED_OVERSIZED_SPLIT) }),
		},
	} as never);
	await (
		session as unknown as { ensureExtensionsInitialized(): Promise<void> }
	).ensureExtensionsInitialized();
	const installed = (
		session as unknown as { createRuntimeHooks(): { beforeModel: InstalledBeforeModel } }
	).createRuntimeHooks();
	const model = new ScriptedModel();
	const runtime = new AgentRuntime({
		model,
		prepareTurn: async () => ({}),
		hooks: { beforeModel: installed.beforeModel },
	});
	await runtime.run("hello");
	return { requests: model.requests.length };
}

describe("ACT-CLINEMM-HAA-04-03-C2 W1 — actual activation GAP on unmodified C1", () => {
	it("W1-GAP-1: production initial state is UNARMED and retains nothing", () => {
		expect(isPreparationAttributionCaptureArmed()).toBe(false);
		expect(getPreparationAttributionRecords()).toHaveLength(0);
		expect(readRetainedPreparationAttribution()).toBeUndefined();
	});

	it("W1-GAP-2: real selected path dispatches an admitted oversized tool result but emits ZERO attribution records", async () => {
		const driven = await driveSelectedPath();
		// The real provider dispatch DID happen (admitted, bounded result).
		expect(driven.requests).toBe(1);
		// ... yet the production runtime never armed capture, so nothing observed.
		expect(isPreparationAttributionCaptureArmed()).toBe(false);
		expect(getPreparationAttributionRecords()).toHaveLength(0);
		expect(readRetainedPreparationAttribution()).toBeUndefined();
	});

	it("MECHANICS-ONLY (NOT production activation): the direct setter alone would enable recording", () => {
		// Proves the gate is functional. A unit-mechanics contrast, NOT a claim
		// that the production runtime arms capture — the real runtime above
		// demonstrates it does not.
		setPreparationAttributionCaptureArmed(true);
		expect(isPreparationAttributionCaptureArmed()).toBe(true);
		observePreparationAttribution({
			context: {
				sessionId: "s1",
				taskId: "t1",
				preparationRequestId: "prep_1",
				modelId: "m",
				providerId: "p",
			},
			originalBytes: 14000,
			projectedBytes: 8000,
			compositeEdge: false,
			observedAt: 1,
		});
		const records = getPreparationAttributionRecords();
		expect(records).toHaveLength(1);
		expect(records[0]?.stageNet).toBe(6000);
		clearPreparationAttribution();
	});
});
