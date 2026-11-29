/**
 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 — W4 capture qualification.
 *
 * ============================================================================
 * WHAT IS QUALIFIED
 * ============================================================================
 *
 * The PCK prefix capture's PUBLICATION PATH:
 *
 *   1. an ARMED capture is published under the SHARED data-directory
 *      resolver, so it lands where the operator reads it,
 *   2. a FAILED LOGICAL attempt — one that failed BEFORE any physical
 *      dispatch — is published and is DISTINGUISHABLE from a physical
 *      dispatch,
 *   3. NO physical attempt identity, provider usage, route execution or
 *      request duration is FABRICATED for a failed logical attempt,
 *   4. the capture remains DEFAULT-OFF,
 *   5. the capture carries METADATA ONLY — never conversation content.
 *
 * ============================================================================
 * THE NOVEMBER 29 FINDING
 * ============================================================================
 *
 * The Nov 29 attempt produced NO capture. TWO independent causes were
 * established, and NEITHER is the protocol defect:
 *
 *   a) ARMING — the capture was not armed (`CLINEMM_PCK_PREFIX_CAPTURE`
 *      unset), so the default-off contract suppressed it. This is the
 *      authorized behaviour, not a defect.
 *
 *   b) DIRECTORY RESOLUTION — the capture HARDCODED `~/.cline/data`, so
 *      even an ARMED capture on a host whose extension data directory is
 *      elsewhere (the dogfood profile binds `CLINE_DATA_DIR` to the
 *      extension's global storage) would be written to a directory the
 *      operator does not read. The capture now resolves its directory
 *      through the SHARED resolver, exactly like the sibling captures.
 *
 * The capture failure and the protocol failure therefore have DIFFERENT
 * root causes, and neither is assumed to explain the other.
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

const PARENT_SYSTEM_PROMPT = "You are a helpful coding assistant.";
const INTERLEAVED_TOOL_CALL_ID = "call_275c678f58f1463fbde26052";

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

function sseText(text: string): string {
	return (
		chunk({
			role: "assistant",
			content: text,
		}) +
		chunk({}, "stop") +
		"data: [DONE]\n\n"
	);
}

const VALID_CHECKPOINT_JSON = JSON.stringify({
	records: [
		{
			kind: "observation",
			assurance: "tool_observed",
			status: "active",
			atom: "OPERATION_INVOKED",
			evidenceRefs: [INTERLEAVED_TOOL_CALL_ID],
		},
	],
});

/**
 * The canonical history in the OBSERVED SPECIMEN SHAPE.
 */
function interleavedUserTextHistory(): MessageWithMetadata[] {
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
					id: INTERLEAVED_TOOL_CALL_ID,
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
					tool_use_id: INTERLEAVED_TOOL_CALL_ID,
					name: "run_commands",
					content: [{ type: "text", text: "build completed" }],
				},
			],
		} as unknown as MessageWithMetadata,
		{
			role: "user",
			id: "msg_system_notice",
			content:
				"[SYSTEM] Execution has stalled: the last 5 consecutive execution rounds produced no productive step.",
		} as unknown as MessageWithMetadata,
	];
}

interface CaptureRunResult {
	readonly physicalProviderRequests: number;
	readonly transportErrors: readonly string[];
	readonly installed: boolean;
}

let capturedHttpRequests: { body: Record<string, unknown> }[] = [];
let physicalProviderRequests = 0;
let transportErrors: string[] = [];
let previousCapture: string | undefined;
let previousClosed: string | undefined;
let previousPrefix: string | undefined;
let previousDataDir: string | undefined;

beforeEach(() => {
	capturedHttpRequests = [];
	physicalProviderRequests = 0;
	transportErrors = [];
	previousCapture = process.env.CLINEMM_PCK_PREFIX_CAPTURE;
	previousClosed = process.env.CLINEMM_PCK_CLOSED_ENABLED;
	previousPrefix = process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED;
	previousDataDir = process.env.CLINE_DATA_DIR;
});

afterEach(() => {
	if (previousCapture === undefined) {
		delete process.env.CLINEMM_PCK_PREFIX_CAPTURE;
	} else {
		process.env.CLINEMM_PCK_PREFIX_CAPTURE = previousCapture;
	}
	if (previousClosed === undefined) {
		delete process.env.CLINEMM_PCK_CLOSED_ENABLED;
	} else {
		process.env.CLINEMM_PCK_CLOSED_ENABLED = previousClosed;
	}
	if (previousPrefix === undefined) {
		delete process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED;
	} else {
		process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED = previousPrefix;
	}
	if (previousDataDir === undefined) {
		delete process.env.CLINE_DATA_DIR;
	} else {
		process.env.CLINE_DATA_DIR = previousDataDir;
	}
});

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

/**
 * Drive the REAL production composition with an INJECTED fetch.
 */
async function runComposition(options: {
	readonly pckResponse: string;
	readonly captureEnabled: boolean;
	readonly dataDir: string;
	readonly history: MessageWithMetadata[];
	/**
	 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01) — W3.
	 *
	 * When TRUE, the PCK request fails DETERMINISTICALLY and LOCALLY,
	 * BEFORE any physical PCK dispatch. The failure is raised by the
	 * composition's own boundary, so the recording transport is never
	 * reached for the PCK request.
	 */
	readonly pckPreDispatchFailure?: boolean;
}): Promise<CaptureRunResult> {
	process.env.CLINEMM_PCK_CLOSED_ENABLED = "1";
	process.env.CLINEMM_PCK_PREFIX_PRESERVING_ENABLED = "1";
	if (options.captureEnabled) {
		process.env.CLINEMM_PCK_PREFIX_CAPTURE = "1";
	} else {
		delete process.env.CLINEMM_PCK_PREFIX_CAPTURE;
	}
	// ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 — W4: the capture
	// directory is resolved through the SHARED resolver.
	process.env.CLINE_DATA_DIR = options.dataDir;
	const fetchStub = (async (_url: unknown, init: unknown) => {
		physicalProviderRequests += 1;
		const requestInit = init as { body?: string } | undefined;
		const body = JSON.parse(requestInit?.body ?? "{}") as Record<
			string,
			unknown
		>;
		capturedHttpRequests.push({ body });
		const isPckRequest = JSON.stringify(body).includes(
			"WORKING-KNOWLEDGE CHECKPOINT",
		);
		return new Response(
			isPckRequest ? options.pckResponse : sseText("## Goal\ninspect"),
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
	const messages = options.history;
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
				// ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01)
				// — W3: the DETERMINISTIC LOCAL FAILURE, before any
				// physical PCK dispatch.
				if (options.pckPreDispatchFailure) {
					throw new Error(
						"deterministic local failure before physical PCK dispatch",
					);
				}
				try {
					return await generateSummary({
						providerConfig: providerConfig as never,
						systemPrompt,
						request,
						...(messages ? { messages } : {}),
						...(tools ? { tools: tools as never } : {}),
						signal,
					});
				} catch (error) {
					transportErrors.push(String(error));
					throw error;
				}
			},
			decisionId: () => "decision-w4-1",
			deadlineMs: () => 30_000,
		},
	});
	const result = await prepareTurn({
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
	return {
		physicalProviderRequests,
		transportErrors,
		installed: JSON.stringify(result?.messages ?? []).includes(
			"Working knowledge checkpoint",
		),
	};
}

describe("ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 — W4 CAPTURE", () => {
	it("W4.1: an ARMED capture is published under the SHARED data-directory resolver", async () => {
		const dataDir = mkdtempSync(join(tmpdir(), "pck-capture-w4-"));
		try {
			const result = await runComposition({
				pckResponse: sseText(VALID_CHECKPOINT_JSON),
				captureEnabled: true,
				dataDir,
				history: interleavedUserTextHistory(),
			});
			expect(result.transportErrors).toEqual([]);
			const records = readCaptureRecords(dataDir);
			expect(records.length).toBeGreaterThan(0);
			// The capture is in the resolver's directory, NOT in a hardcoded
			// `~/.cline/data`.
			expect(existsSync(join(dataDir, CAPTURE_FILE))).toBe(true);
		} finally {
			rmSync(dataDir, { recursive: true, force: true });
		}
	});

	it("W4.2: the capture remains DEFAULT-OFF — nothing is written when it is not armed", async () => {
		const dataDir = mkdtempSync(join(tmpdir(), "pck-capture-w4-"));
		try {
			await runComposition({
				pckResponse: sseText(VALID_CHECKPOINT_JSON),
				captureEnabled: false,
				dataDir,
				history: interleavedUserTextHistory(),
			});
			expect(readCaptureRecords(dataDir)).toEqual([]);
			expect(existsSync(join(dataDir, "pck-prefix-capture"))).toBe(false);
		} finally {
			rmSync(dataDir, { recursive: true, force: true });
		}
	});

	it("W4.3: the capture carries METADATA ONLY — never conversation content", async () => {
		const dataDir = mkdtempSync(join(tmpdir(), "pck-capture-w4-"));
		try {
			await runComposition({
				pckResponse: sseText(VALID_CHECKPOINT_JSON),
				captureEnabled: true,
				dataDir,
				history: interleavedUserTextHistory(),
			});
			const records = readCaptureRecords(dataDir);
			const serialized = JSON.stringify(records);
			// The CONVERSATION content is absent: the interposed notice text,
			// the tool output and the task text are all absent.
			expect(serialized).not.toContain("Execution has stalled");
			expect(serialized).not.toContain("build completed");
			expect(serialized).not.toContain("Inspect the deployment configuration");
			// The IDENTITIES are present.
			expect(serialized).toContain("decision-w4-1");
		} finally {
			rmSync(dataDir, { recursive: true, force: true });
		}
	});

	it("W4.4: a SUCCESSFUL attempt records the PHYSICAL attempt identity and the route", async () => {
		const dataDir = mkdtempSync(join(tmpdir(), "pck-capture-w4-"));
		try {
			await runComposition({
				pckResponse: sseText(VALID_CHECKPOINT_JSON),
				captureEnabled: true,
				dataDir,
				history: interleavedUserTextHistory(),
			});
			const records = readCaptureRecords(dataDir);
			const record = records[records.length - 1];
			expect(record.extractionOutcome).toBe("accepted");
			expect(record.route).toBe("b_prime");
			expect(record.purpose).toBe("pck");
			// The PHYSICAL attempt identity is present: a physical dispatch
			// really happened.
			expect(typeof record.pckPhysicalAttemptId).toBe("string");
		} finally {
			rmSync(dataDir, { recursive: true, force: true });
		}
	});

	it("W3.1: a FAILED LOGICAL attempt is published and fabricates NO physical identity, usage or duration", async () => {
		// ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01) — W3.
		//
		// The capture is EXPLICITLY ENABLED, the attempt fails
		// DETERMINISTICALLY and LOCALLY before any physical PCK dispatch,
		// and the ordinary compaction is allowed to complete.
		//
		// The capture must PUBLISH a terminal logical-attempt record, and
		// that record must NOT fabricate a physical attempt identity, a
		// provider usage figure or a physical request duration.
		const dataDir = mkdtempSync(join(tmpdir(), "pck-capture-w3-"));
		try {
			const result = await runComposition({
				pckResponse: sseText(VALID_CHECKPOINT_JSON),
				captureEnabled: true,
				dataDir,
				history: interleavedUserTextHistory(),
				pckPreDispatchFailure: true,
			});
			// The ordinary compaction COMPLETED: the failure of the
			// auxiliary checkpoint did not abort the compaction. The
			// attempt boundary absorbs the failure (it is a LOGICAL
			// attempt failure, not a compaction failure), so no
			// transport error escapes the auxiliary request.
			expect(result.transportErrors).toEqual([]);
			// ZERO physical PCK dispatches: the recording transport was
			// never reached for the PCK request.
			const pckRequests = capturedHttpRequests.filter((request) =>
				JSON.stringify(request.body).includes("WORKING-KNOWLEDGE CHECKPOINT"),
			);
			expect(pckRequests.length).toBe(0);
			// A TERMINAL logical-attempt capture IS published.
			const records = readCaptureRecords(dataDir);
			expect(records.length).toBe(1);
			const record = records[0];
			// The outcome is the FAILED one, not a success.
			expect(record.extractionOutcome).toBe("failed");
			expect(record.failureReason).toBe("provider_failure");
			// NO physical attempt identity is fabricated.
			expect(record.pckPhysicalAttemptId).toBeUndefined();
			// NO provider usage is fabricated.
			expect(record.inputTokens).toBeUndefined();
			expect(record.cacheReadTokens).toBeUndefined();
			// NO physical request duration is fabricated.
			expect(record.durationMs).toBeUndefined();
			// NO physical attempt cardinality is fabricated.
			expect(record.physicalAttemptCount).toBeUndefined();
			// The LOGICAL identity IS present: the attempt happened.
			expect(typeof record.pckLogicalRequestId).toBe("string");
			expect(record.pckLogicalRequestId).toContain("decision-w4-1");
			// The gate admitted nothing, so nothing was projected and
			// nothing was committed.
			expect(record.gateAdmittedRecordCount).toBe(0);
			expect(record.projectedRecordCount).toBe(0);
			expect(record.committedRecordCount).toBe(0);
		} finally {
			rmSync(dataDir, { recursive: true, force: true });
		}
	});
});
