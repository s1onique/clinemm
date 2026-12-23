/**
 * ACT-CLINEMM-CCC-01-C1-CANCEL-RESUME-REAL-PERSISTENCE-CONTINUITY-01
 *
 * W1 — DISK-BACKED RED WITNESS (Case R1).
 *
 * The CCC-01 witnesses use an in-memory array of persisted compaction states
 * and a stable mock conversation identity, so they never exercise the
 * physical storage boundary. This witness exercises the REAL production seam
 * over a REAL disposable filesystem:
 *
 *   - real `FileSessionService` (disk-backed messages + manifest + sidecar),
 *   - real `LocalRuntimeHost`,
 *   - the real compaction prepare-turn captured from the agent configuration
 *     the host installed (the summarizer is a deterministic double),
 *   - the real persistence writer (`withLatestAssistantTurnMetadata` ->
 *     `persistSessionMessages` -> `normalizeStoredMessagesForPersistence`),
 *   - a FRESH backend + host over the same directory (the real
 *     cancel -> restore -> prepare boundary),
 *   - a genuinely DISTINCT successor conversation identity.
 *
 * SYNTHETIC_REAL: the provider/summarizer is a deterministic double; the
 * host, the store, the codec and the compaction prepare-turn are REAL.
 */

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MessageWithMetadata } from "@cline/llms";
import type { AgentResult } from "@cline/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withLatestAssistantTurnMetadata } from "../../services/session-data";
import {
	parseSessionCompactionState,
	type SessionCompactionState,
} from "../../session/models/session-compaction";
import { FileSessionService } from "../../session/services/file-session-service";
import type { CoreSessionConfig } from "../../types/config";
import { LocalRuntimeHost as RuntimeHostUnderTest } from "./local-runtime-host";
import { type StartSessionInput, splitCoreSessionConfig } from "./runtime-host";

const distinctId = "ccc01c1-machine-id";

function createConfig(overrides: Partial<CoreSessionConfig> = {}): CoreSessionConfig {
	return {
		providerId: "mock-provider",
		modelId: "mock-model",
		cwd: "/tmp/project",
		systemPrompt: "You are a test agent",
		mode: "act",
		enableTools: true,
		enableSpawnAgent: true,
		enableAgentTeams: false,
		...overrides,
	};
}

function normalizeStartInput(
	input: Omit<StartSessionInput, "config" | "localRuntime"> & {
		config: CoreSessionConfig;
	},
): StartSessionInput {
	const split = splitCoreSessionConfig(input.config);
	return { ...input, ...split };
}

function createResult(overrides: Partial<AgentResult> = {}): AgentResult {
	return {
		text: "ok",
		iterations: 1,
		finishReason: "completed",
		usage: { inputTokens: 1, outputTokens: 2, totalCost: 0 },
		messages: [],
		toolCalls: [],
		durationMs: 1,
		model: { id: "mock-model", provider: "mock-provider" },
		startedAt: new Date("2026-01-01T00:00:00.000Z"),
		endedAt: new Date("2026-01-01T00:00:01.000Z"),
		...overrides,
	};
}

const MODEL_INFO = { id: "mock-model", provider: "mock-provider" };
const METRICS = {
	inputTokens: 100,
	outputTokens: 50,
	cacheReadTokens: 0,
	cacheWriteTokens: 0,
};

/** Agent-shaped assistant message: the runtime stamps metrics + modelInfo. */
function assistantMessage(text: string, index: number): MessageWithMetadata {
	return {
		role: "assistant",
		content: text,
		id: `msg_assistant_${index}`,
		modelInfo: { ...MODEL_INFO },
		metrics: { ...METRICS },
	} as MessageWithMetadata;
}

function userMessage(text: string, index: number): MessageWithMetadata {
	return {
		role: "user",
		content: text,
		id: `msg_user_${index}`,
	} as MessageWithMetadata;
}

function buildPrepareTurnContext(input: {
	sessionId: string;
	conversationId: string;
	agentId: string;
	messages: MessageWithMetadata[];
}): Record<string, unknown> {
	return {
		agentId: input.agentId,
		conversationId: input.conversationId,
		parentAgentId: null,
		iteration: 1,
		messages: input.messages,
		apiMessages: input.messages,
		abortSignal: new AbortController().signal,
		systemPrompt: "You are a test agent",
		tools: [],
		model: {
			id: "mock-model",
			provider: "mock-provider",
			info: { id: "mock-model", maxInputTokens: 400 },
		},
		emitStatusNotice: () => {},
	};
}

function withSmallBudget(config: CoreSessionConfig): CoreSessionConfig {
	(
		config as unknown as {
			providerConfig: {
				maxInputTokens: number;
				modelInfo: { id: string; maxInputTokens: number };
			};
		}
	).providerConfig = {
		maxInputTokens: 400,
		modelInfo: { id: "mock-model", maxInputTokens: 400 },
	};
	return config;
}

function makeAgentFactory(input: {
	agentId: string;
	conversationId: string;
	liveMessages: MessageWithMetadata[];
}) {
	return vi.fn((_config: Record<string, unknown>) => ({
		run: vi.fn().mockResolvedValue(createResult()),
		continue: vi.fn().mockResolvedValue(createResult()),
		abort: vi.fn(),
		subscribeEvents: vi.fn().mockReturnValue(() => {}),
		canStartRun: vi.fn().mockReturnValue(true),
		getAgentId: vi.fn().mockReturnValue(input.agentId),
		getConversationId: vi.fn().mockReturnValue(input.conversationId),
		restore: vi.fn(),
		shutdown: vi.fn().mockResolvedValue(undefined),
		getMessages: vi.fn(() => input.liveMessages),
		messages: input.liveMessages,
		prepareProviderMessagesForApi: vi.fn(
			async (messages: MessageWithMetadata[]) => messages,
		),
	}));
}

function createHost(backend: FileSessionService, createAgent: unknown) {
	return new RuntimeHostUnderTest({
		distinctId,
		sessionService: backend,
		runtimeBuilder: {
			build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }),
		} as never,
		createAgent: createAgent as never,
	});
}

type ProductionPrepareTurn = (
	context: Record<string, unknown>,
) => Promise<Record<string, unknown>>;

describe("ACT-CLINEMM-CCC-01-C1 — W1 disk-backed cancel→resume continuity", () => {
	let sessionsDir = "";

	beforeEach(() => {
		sessionsDir = mkdtempSync(join(tmpdir(), "ccc01c1-sessions-"));
	});

	afterEach(() => {
		rmSync(sessionsDir, { recursive: true, force: true });
	});

	it("R1: a committed sidecar survives a real disk round trip and the successor reuses it without re-summarizing", async () => {
		const sessionId = "ccc01c1-r1-session";
		const initialConversationId = "conv-ccc01c1-initial";
		const initialAgentId = "agent-ccc01c1-initial";

		const canonical: MessageWithMetadata[] = [];
		for (let i = 0; i < 12; i += 1) {
			canonical.push(userMessage(`instruction ${i} ${"x".repeat(400)}`, i));
			canonical.push(assistantMessage(`answer ${i} ${"y".repeat(400)}`, i));
		}

		const summarizerCalls: Array<{ messages: MessageWithMetadata[] }> = [];
		const compact = vi.fn(
			async (context: { messages: MessageWithMetadata[] }) => {
				summarizerCalls.push({ messages: [...context.messages] });
				return {
					messages: [
						{
							role: "user" as const,
							content: "COMPACTED SUMMARY OF THE CANONICAL HISTORY",
						},
					],
					systemPrompt: "You are a test agent",
				};
			},
		);

		const backend = new FileSessionService(sessionsDir);
		const liveMessages: MessageWithMetadata[] = [...canonical];
		const createAgent = makeAgentFactory({
			agentId: initialAgentId,
			conversationId: initialConversationId,
			liveMessages,
		});
		const manager = createHost(backend, createAgent);

		const config = withSmallBudget(
			createConfig({
				sessionId,
				compaction: { enabled: true, strategy: "basic", compact: compact as never },
			}),
		);

		// ── STEP 1: start with the canonical history ───────────────────
		await manager.startSession(
			normalizeStartInput({
				config,
				initialMessages: canonical,
				interactive: true,
			}),
		);

		const prepareTurn = createAgent.mock.calls[0]?.[0]?.prepareTurn as
			| ProductionPrepareTurn
			| undefined;
		expect(prepareTurn).toBeDefined();

		// ── STEP 2: the real auto-compaction runs ONCE ─────────────────
		await prepareTurn?.(
			buildPrepareTurnContext({
				sessionId,
				conversationId: initialConversationId,
				agentId: initialAgentId,
				messages: canonical,
			}),
		);
		expect(summarizerCalls.length).toBe(1);

		// ── STEP 3: the sidecar is ON DISK and parses ──────────────────
		const sidecarPath = join(sessionsDir, sessionId, `${sessionId}.compaction.json`);
		const rawSidecar = readFileSync(sidecarPath, "utf8");
		const sidecar = parseSessionCompactionState(
			JSON.parse(rawSidecar),
		) as SessionCompactionState | undefined;
		expect(sidecar).toBeDefined();
		expect(sidecar!.source_message_count).toBeGreaterThan(0);
		expect(sidecar!.source_prefix_hash).toBeTruthy();

		// ── STEP 4: post-compaction tail, persisted via the REAL writer ─
		const tail: MessageWithMetadata[] = [
			userMessage("POST COMPACTION TAIL USER", 100),
			assistantMessage("POST COMPACTION TAIL ASSISTANT", 100),
		];
		const afterTail = [...canonical, ...tail];
		const result = createResult({
			messages: afterTail as never,
			usage: { inputTokens: 1000, outputTokens: 200, totalCost: 0 },
		});
		const persisted = withLatestAssistantTurnMetadata(afterTail as never, result, []);
		await backend.persistSessionMessages(sessionId, persisted, "You are a test agent");

		// ── STEP 5: Cancel, then a FRESH backend + host over same dir ──
		await manager.abort(sessionId, "ccc01c1 operator cancel").catch(() => {});
		const freshBackend = new FileSessionService(sessionsDir);
		const successorLive: MessageWithMetadata[] = [];
		const successorCreateAgent = makeAgentFactory({
			agentId: "agent-ccc01c1-successor",
			conversationId: "conv-ccc01c1-successor",
			liveMessages: successorLive,
		});
		const successor = createHost(freshBackend, successorCreateAgent);

		const reloaded = await successor.readSessionMessages(sessionId);
		expect(reloaded.length).toBeGreaterThanOrEqual(afterTail.length);

		const readbackSidecar = await freshBackend.readSessionCompactionState(sessionId);
		expect(readbackSidecar).toBeDefined();

		// ── STEP 6: the production continuation start ──────────────────
		const operatorInstruction = "NEW OPERATOR INSTRUCTION AFTER CANCEL";
		await successor.startSession(
			normalizeStartInput({
				config: withSmallBudget(
					createConfig({
						sessionId,
						compaction: {
							enabled: true,
							strategy: "basic",
							compact: compact as never,
						},
					}),
				),
				initialMessages: reloaded,
				prompt: operatorInstruction,
				interactive: true,
			}),
		);

		const successorPrepareTurn = successorCreateAgent.mock.calls.at(-1)?.[0]
			?.prepareTurn as ProductionPrepareTurn | undefined;
		expect(successorPrepareTurn).toBeDefined();

		// ── STEP 7: the first successor preparation ────────────────────
		const successorMessages: MessageWithMetadata[] = [
			...reloaded,
			userMessage(operatorInstruction, 999),
		];
		const projectedRequest = (await successorPrepareTurn?.(
			buildPrepareTurnContext({
				sessionId,
				conversationId: "conv-ccc01c1-successor",
				agentId: "agent-ccc01c1-successor",
				messages: successorMessages,
			}),
		)) as { messages?: MessageWithMetadata[] } | undefined;

		// THE LOAD-BEARING ASSERTION: the valid committed sidecar was
		// reused, so the summarizer did NOT run a second time.
		expect(summarizerCalls.length).toBe(1);

		const texts = (projectedRequest?.messages ?? [])
			.map((m) => (typeof m.content === "string" ? m.content : ""))
			.filter(Boolean);
		expect(
			texts.some((t) => t.includes("COMPACTED SUMMARY OF THE CANONICAL HISTORY")),
		).toBe(true);
		expect(texts.some((t) => t.includes("POST COMPACTION TAIL ASSISTANT"))).toBe(
			true,
		);
	});
});
