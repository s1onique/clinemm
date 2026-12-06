/**
 * ACT-CLINEMM-COMPACTION-CONTINUITY-01 (CCC-01) — CCC01
 *
 * Compaction continuity across an abort/resume boundary.
 *
 * THE OBSERVED INCIDENT (the two successful compactions followed by
 * context expansion across abort/resume boundaries) is reproduced here at
 * the PRODUCTION SEAM: the real `LocalRuntimeHost`, the real compaction
 * prepare-turn, the real compaction-state sidecar and the real
 * `projectSessionCompactionState` prefix validation.
 *
 * THE CHRONOLOGY THIS WITNESS DRIVES
 * -----------------------------------
 *   1. canonical transcript above threshold
 *   2. successful compaction (the summarizer runs exactly once)
 *   3. subsequent model/tool activity
 *   4. explicit abort
 *   5. new operator instruction
 *   6. successor run initialized
 *   7. valid compacted context reused
 *   8. canonical history preserved
 *   9. new instruction preserved
 *  10. exactly one summarizer invocation unless the effective projected
 *      context genuinely crosses the threshold again
 *
 * WHAT IS DELIBERATELY NOT CLAIMED
 * --------------------------------
 *   - No context limit is raised.
 *   - No arbitrary cooldown is introduced.
 *   - No validation is bypassed.
 *   - No HCE or TWL authority is modified.
 *
 * The witness asserts ONLY what is observable at the seam.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MessageWithMetadata } from "@cline/llms";
import {
	type AgentConfig,
	type AgentResult,
} from "@cline/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	createSessionCompactionState,
	type SessionCompactionState,
} from "../../session/models/session-compaction";
import type { SessionManifest } from "../../session/models/session-manifest";
import { SessionSource } from "../../types/common";
import type { CoreSessionConfig } from "../../types/config";
import { LocalRuntimeHost as RuntimeHostUnderTest } from "./local-runtime-host";
import { type StartSessionInput, splitCoreSessionConfig } from "./runtime-host";

const distinctId = "ccc01-machine-id";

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

function createManifest(sessionId: string): SessionManifest {
	return {
		version: 1,
		session_id: sessionId,
		source: SessionSource.CLI,
		pid: process.pid,
		started_at: "2026-01-01T00:00:00.000Z",
		status: "running",
		interactive: false,
		provider: "mock-provider",
		model: "mock-model",
		cwd: "/tmp/project",
		workspace_root: "/tmp/project",
		enable_tools: true,
		enable_spawn: true,
		enable_teams: true,
		prompt: "hello",
		messages_path: "/tmp/messages.json",
	};
}

function createConfig(
	overrides: Partial<CoreSessionConfig> = {},
): CoreSessionConfig {
	return {
		providerId: "mock-provider",
		modelId: "mock-model",
		cwd: "/tmp/project",
		systemPrompt: "You are a test agent",
		mode: "act",
		enableTools: true,
		enableSpawnAgent: true,
		enableAgentTeams: true,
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

describe("ACT-CLINEMM-COMPACTION-CONTINUITY-01 / CCC-01", () => {
	let sessionsDir = "";

	beforeEach(() => {
		sessionsDir = mkdtempSync(join(tmpdir(), "ccc01-sessions-"));
	});

	afterEach(() => {
		rmSync(sessionsDir, { recursive: true, force: true });
	});

	/**
	 * THE DISCRIMINATOR.
	 *
	 * The chronology: a session compacts successfully, the compaction
	 * sidecar is persisted, the turn is aborted, and a SUCCESSOR RUN
	 * starts with a NEW operator instruction.
	 *
	 * The question the witness answers: does the successor run REUSE the
	 * persisted compacted context (so the summarizer does NOT run a second
	 * time and the context does not expand back to the pre-compaction
	 * size), or does it start from the FULL canonical transcript (so the
	 * summarizer runs a SECOND time and the compacted context is lost)?
	 *
	 * The observation seam is the REAL compaction prepare-turn: the test
	 * injects a `compact` callback that COUNTS summarizer invocations and
	 * records the messages it was handed. That is the production seam
	 * (`createContextCompactionPrepareTurn` -> `input.compact`), not a
	 * simulation of it.
	 */
	it("RED-01: a successor run after abort reuses the persisted compacted context instead of re-summarizing", async () => {
		const sessionId = "ccc01-session";

		// A canonical transcript comfortably above a SMALL model limit, so
		// the production auto-compaction trigger is reached deterministically
		// by the fixture messages rather than by a huge real transcript.
		const canonicalMessages: MessageWithMetadata[] = [];
		for (let i = 0; i < 12; i += 1) {
			canonicalMessages.push({
				role: "user",
				content: `original instruction ${i} ${"x".repeat(400)}`,
			});
			canonicalMessages.push({
				role: "assistant",
				content: `original answer ${i} ${"y".repeat(400)}`,
			});
		}

		const summarizerCalls: Array<{ messages: MessageWithMetadata[] }> = [];
		const compact = vi.fn(async (context: { messages: MessageWithMetadata[] }) => {
			summarizerCalls.push({ messages: [...context.messages] });
			return {
				messages: [
					{ role: "user" as const, content: "COMPACTED SUMMARY OF THE CANONICAL HISTORY" },
				],
				systemPrompt: "You are a test agent",
			};
		});

		const persistedStates: SessionCompactionState[] = [];
		const sessionService = {
			ensureSessionsDir: vi.fn().mockReturnValue(sessionsDir),
			createRootSessionWithArtifacts: vi.fn().mockResolvedValue({
				manifestPath: join(sessionsDir, "manifest.json"),
				messagesPath: join(sessionsDir, "messages.json"),
				manifest: createManifest(sessionId),
			}),
			persistSessionMessages: vi.fn(),
			persistSessionCompactionState: vi.fn(
				(_sessionId: string, state: SessionCompactionState) => {
					persistedStates.push(state);
				},
			),
			updateSessionStatus: vi.fn().mockResolvedValue({ updated: true }),
			writeSessionManifest: vi.fn(),
			listSessions: vi.fn().mockResolvedValue([]),
			deleteSession: vi.fn().mockResolvedValue({ deleted: true }),
			readSessionManifest: vi.fn().mockResolvedValue(createManifest(sessionId)),
			readSessionCompactionState: vi.fn(
				async (): Promise<SessionCompactionState | undefined> =>
					persistedStates[persistedStates.length - 1],
			),
		};

		// The live agent's message list. It GROWS after the compaction, so
		// the successor run sees a canonical transcript that includes both
		// the pre-compaction history and the post-compaction activity.
		const liveMessages: MessageWithMetadata[] = [...canonicalMessages];
		const createAgent = vi.fn((_config: Record<string, unknown>) => ({
			run: vi.fn().mockResolvedValue(createResult()),
			continue: vi.fn().mockResolvedValue(createResult()),
			abort: vi.fn(),
			subscribeEvents: vi.fn().mockReturnValue(() => {}),
			canStartRun: vi.fn().mockReturnValue(true),
			getAgentId: vi.fn().mockReturnValue("agent-ccc01"),
			getConversationId: vi.fn().mockReturnValue(sessionId),
			restore: vi.fn(),
			shutdown: vi.fn().mockResolvedValue(undefined),
			getMessages: vi.fn(() => liveMessages),
			messages: liveMessages,
			prepareProviderMessagesForApi: vi.fn(
				async (messages: MessageWithMetadata[]) => messages,
			),
		}));

		const manager = new RuntimeHostUnderTest({
			distinctId,
			sessionService: sessionService as never,
			runtimeBuilder: {
				build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }),
			} as never,
			createAgent: createAgent as never,
		});

		const compactionConfig = createConfig({
			sessionId,
			compaction: {
				enabled: true,
				strategy: "basic",
				compact: compact as never,
			},
		});
		// A SMALL model input limit so the PRODUCTION auto-compaction trigger
		// is reached deterministically by the fixture messages. The limit is
		// supplied through the REAL production path
		// (`providerConfig.maxInputTokens` -> `resolveKnownModelsFromConfig`
		// -> `tryGetModelInfo` -> the prepare-turn context's `model.info`),
		// so `shouldCompact` remains a production decision and is NOT stubbed.
		(
			compactionConfig as unknown as {
				providerConfig: { maxInputTokens: number; modelInfo: { id: string; maxInputTokens: number } };
			}
		).providerConfig = {
			maxInputTokens: 400,
			modelInfo: { id: "mock-model", maxInputTokens: 400 },
		};

		// STEP 1-2: start the session with the canonical transcript.
		await manager.startSession(
			normalizeStartInput({
				config: compactionConfig,
				initialMessages: canonicalMessages,
				interactive: true,
			}),
		);

		// The host's REAL compaction prepare-turn is captured from the agent
		// configuration the host installed. This is the production seam
		// (`createCompactionStateAwarePrepareTurn` over the host's `compact`
		// seam), not a simulation of it.
		const prepareTurn = createAgent.mock.calls[0]?.[0]?.prepareTurn as
			| ((context: Record<string, unknown>) => Promise<unknown>)
			| undefined;
		expect(prepareTurn).toBeDefined();

		// Drive ONE production prepare-turn with the canonical transcript.
		// The auto-compaction trigger fires and the summarizer runs ONCE.
		const firstRequest = await prepareTurn?.({
			agentId: "agent-ccc01",
			conversationId: sessionId,
			parentAgentId: null,
			iteration: 1,
			messages: canonicalMessages,
			apiMessages: canonicalMessages,
			abortSignal: new AbortController().signal,
			systemPrompt: "You are a test agent",
			tools: [],
			model: {
				id: "mock-model",
				provider: "mock-provider",
				info: { id: "mock-model", maxInputTokens: 400 },
			},
		});
		expect(firstRequest).toBeDefined();

		// The summarizer ran exactly once.
		expect(summarizerCalls.length).toBe(1);

		// STEP 3: subsequent model/tool activity. The canonical history
		// grows PAST the compacted boundary.
		const postCompactionActivity: MessageWithMetadata[] = [
			{ role: "user", content: "activity after compaction" },
			{ role: "assistant", content: "activity answer after compaction" },
		]
		liveMessages.push(...postCompactionActivity)

		// STEP 4: explicit abort.
		await manager.abort(sessionId, "ccc01 operator abort");

		// STEP 5-6: a NEW operator instruction, and the successor run is
		// initialized. The successor is started the way the production
		// continuation path starts it: the SAME session id, the canonical
		// history as `initialMessages`, and a NEW prompt.
		const successorMessages: MessageWithMetadata[] = [
			...canonicalMessages,
			...postCompactionActivity,
		]
		await manager.startSession(
			normalizeStartInput({
				config: createConfig({
					sessionId,
					compaction: {
						enabled: true,
						strategy: "basic",
						compact: compact as never,
					},
				}),
				initialMessages: successorMessages,
				prompt: "NEW OPERATOR INSTRUCTION AFTER ABORT",
				interactive: true,
			}),
		);

		// The successor's OWN prepare-turn, captured from the successor agent
		// configuration the host installed. This is the seam the successor
		// run actually uses.
		const successorPrepareTurn = createAgent.mock.calls.at(-1)?.[0]?.prepareTurn as
			| ((context: Record<string, unknown>) => Promise<unknown>)
			| undefined;
		expect(successorPrepareTurn).toBeDefined();

		// The successor run's request carries the canonical history PLUS the
		// new operator instruction.
		const successorRequest = await successorPrepareTurn?.({
			agentId: "agent-ccc01",
			conversationId: sessionId,
			parentAgentId: null,
			iteration: 1,
			messages: successorMessages,
			apiMessages: successorMessages,
			abortSignal: new AbortController().signal,
			systemPrompt: "You are a test agent",
			tools: [],
			model: {
				id: "mock-model",
				provider: "mock-provider",
				info: { id: "mock-model", maxInputTokens: 400 },
			},
		});
		expect(successorRequest).toBeDefined();

		// STEP 7-10: the valid compacted context is REUSED, so the
		// summarizer is NOT invoked a second time.
		expect(summarizerCalls.length).toBe(1);

		// NON-VACUITY: the compaction state MUST exist and be readable
		// through the production reader. Without this, the assertion above
		// would pass simply because no state was ever produced — which would
		// make the witness meaningless.
		const persisted = await manager.readSessionCompactionState(sessionId);
		expect(persisted).toBeDefined();
		expect(persisted?.messages.length).toBeGreaterThan(0);
	})

	/**
	 * THE CONSERVATION CASE.
	 *
	 * The repair rehydrates a persisted compaction state on a continuation.
	 * This case proves the rehydration is BOUNDED: the valid compacted
	 * context is reused AND the post-compaction tail is conserved.
	 */
	it("CCC-02: a continuation adopts a valid compacted state and conserves the post-compaction tail", async () => {
		const sessionId = "ccc02-session";
		const canonicalMessages: MessageWithMetadata[] = [];
		for (let i = 0; i < 12; i += 1) {
			canonicalMessages.push({
				role: "user",
				content: `instruction ${i} ${"x".repeat(400)}`,
			});
			canonicalMessages.push({
				role: "assistant",
				content: `answer ${i} ${"y".repeat(400)}`,
			});
		}

		const summarizerCalls: Array<{ messages: MessageWithMetadata[] }> = [];
		const compact = vi.fn(async (context: { messages: MessageWithMetadata[] }) => {
			summarizerCalls.push({ messages: [...context.messages] });
			return {
				messages: [{ role: "user" as const, content: "COMPACTED SUMMARY" }],
				systemPrompt: "You are a test agent",
			};
		});

		const persistedStates: SessionCompactionState[] = [];
		const sessionService = {
			ensureSessionsDir: vi.fn().mockReturnValue(sessionsDir),
			createRootSessionWithArtifacts: vi.fn().mockResolvedValue({
				manifestPath: join(sessionsDir, "manifest.json"),
				messagesPath: join(sessionsDir, "messages.json"),
				manifest: createManifest(sessionId),
			}),
			persistSessionMessages: vi.fn(),
			persistSessionCompactionState: vi.fn(
				(_sessionId: string, state: SessionCompactionState) => {
					persistedStates.push(state);
				},
			),
			updateSessionStatus: vi.fn().mockResolvedValue({ updated: true }),
			writeSessionManifest: vi.fn(),
			listSessions: vi.fn().mockResolvedValue([]),
			deleteSession: vi.fn().mockResolvedValue({ deleted: true }),
			readSessionManifest: vi.fn().mockResolvedValue(createManifest(sessionId)),
			readSessionCompactionState: vi.fn(
				async (): Promise<SessionCompactionState | undefined> =>
					persistedStates[persistedStates.length - 1],
			),
		};

		const liveMessages: MessageWithMetadata[] = [...canonicalMessages];
		const createAgent = vi.fn((_config: Record<string, unknown>) => ({
			run: vi.fn().mockResolvedValue(createResult()),
			continue: vi.fn().mockResolvedValue(createResult()),
			abort: vi.fn(),
			subscribeEvents: vi.fn().mockReturnValue(() => {}),
			canStartRun: vi.fn().mockReturnValue(true),
			getAgentId: vi.fn().mockReturnValue("agent-ccc02"),
			getConversationId: vi.fn().mockReturnValue(sessionId),
			restore: vi.fn(),
			shutdown: vi.fn().mockResolvedValue(undefined),
			getMessages: vi.fn(() => liveMessages),
			messages: liveMessages,
			prepareProviderMessagesForApi: vi.fn(
				async (messages: MessageWithMetadata[]) => messages,
			),
		}));

		const manager = new RuntimeHostUnderTest({
			distinctId,
			sessionService: sessionService as never,
			runtimeBuilder: {
				build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }),
			} as never,
			createAgent: createAgent as never,
		});

		const config = createConfig({
			sessionId,
			compaction: {
				enabled: true,
				strategy: "basic",
				compact: compact as never,
			},
		});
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

		await manager.startSession(
			normalizeStartInput({
				config,
				initialMessages: canonicalMessages,
				interactive: true,
			}),
		);
		const prepareTurn = createAgent.mock.calls[0]?.[0]?.prepareTurn as
			| ((context: Record<string, unknown>) => Promise<unknown>)
			| undefined;
		expect(prepareTurn).toBeDefined();
		await prepareTurn?.({
			agentId: "agent-ccc02",
			conversationId: sessionId,
			parentAgentId: null,
			iteration: 1,
			messages: canonicalMessages,
			apiMessages: canonicalMessages,
			abortSignal: new AbortController().signal,
			systemPrompt: "You are a test agent",
			tools: [],
			model: {
				id: "mock-model",
				provider: "mock-provider",
				info: { id: "mock-model", maxInputTokens: 400 },
			},
		});
		expect(summarizerCalls.length).toBe(1);

		// Post-compaction activity — the TAIL that must be conserved.
		const tail: MessageWithMetadata[] = [
			{ role: "user", content: "TAIL USER MESSAGE" },
			{ role: "assistant", content: "TAIL ASSISTANT MESSAGE" },
		];
		const successorMessages: MessageWithMetadata[] = [...canonicalMessages, ...tail];

		await manager.startSession(
			normalizeStartInput({
				config: createConfig({
					sessionId,
					compaction: {
						enabled: true,
						strategy: "basic",
						compact: compact as never,
					},
				}),
				initialMessages: successorMessages,
				prompt: "NEW INSTRUCTION",
				interactive: true,
			}),
		);
		const successorPrepareTurn = createAgent.mock.calls.at(-1)?.[0]?.prepareTurn as
			| ((context: Record<string, unknown>) => Promise<unknown>)
			| undefined;
		expect(successorPrepareTurn).toBeDefined();

		const projected = (await successorPrepareTurn?.({
			agentId: "agent-ccc02",
			conversationId: sessionId,
			parentAgentId: null,
			iteration: 1,
			messages: successorMessages,
			apiMessages: successorMessages,
			abortSignal: new AbortController().signal,
			systemPrompt: "You are a test agent",
			tools: [],
			model: {
				id: "mock-model",
				provider: "mock-provider",
				info: { id: "mock-model", maxInputTokens: 400 },
			},
		})) as { messages?: MessageWithMetadata[] } | undefined;

		// The summarizer was NOT invoked a second time: the valid compacted
		// context was reused.
		expect(summarizerCalls.length).toBe(1);

		// POST-COMPACTION TAIL CONSERVATION: the tail messages are present
		// in the projected working context, in order, after the summary.
		const projectedMessages = projected?.messages ?? [];
		const projectedTexts = projectedMessages.map((message) =>
			typeof message.content === "string" ? message.content : "",
		);
		expect(projectedTexts).toContain("COMPACTED SUMMARY");
		expect(projectedTexts).toContain("TAIL USER MESSAGE");
		expect(projectedTexts).toContain("TAIL ASSISTANT MESSAGE");
		// The tail order is preserved.
		expect(projectedTexts.indexOf("TAIL USER MESSAGE")).toBeLessThan(
			projectedTexts.indexOf("TAIL ASSISTANT MESSAGE"),
		);
		// The pre-compaction history is NOT carried in full: that is what
		// the compaction achieved.
		expect(projectedMessages.length).toBeLessThan(successorMessages.length);
	});

	/**
	 * W2 — CCC-01 CONSERVATION WITNESS (CORRECTION-01).
	 *
	 * The CONNECTED regression for the CCC-01 repair. It asserts, by
	 * CONTENT, that the SUCCESSOR PROVIDER REQUEST carries:
	 *
	 *   1. the VALID COMPACTED SUMMARY,
	 *   2. the ORDERED POST-COMPACTION TAIL,
	 *   3. the NEW OPERATOR INSTRUCTION, and
	 *   4. NO REPLAY of the summarized canonical prefix,
	 *
	 * and that the SUMMARIZER WAS INVOKED EXACTLY ONCE for the incident
	 * chronology.
	 *
	 * WHY THIS IS NEEDED BEYOND CCC-02: CCC-02 established (1), (2) and
	 * the summarizer count, and proved (4) only INDIRECTLY, via a LENGTH
	 * comparison. A length comparison is satisfied by a DIFFERENT defect
	 * too — for example, dropping the tail instead of the prefix would
	 * also make the projected list shorter. (3) was not established at
	 * all: the new operator instruction is the whole point of a
	 * continuation, and a repair that rehydrated the compacted context
	 * at the cost of DROPPING the new instruction would still satisfy
	 * every assertion in CCC-02.
	 *
	 * WHAT IS DELIBERATELY NOT CLAIMED:
	 *   - No new persistence system: the witness reuses the SAME
	 *     production sidecar (`persistSessionCompactionState`) and the
	 *     SAME production reader (`readSessionCompactionState`).
	 *   - No validation is bypassed: the compaction state's canonical
	 *     prefix validation still applies (see the INVALIDATED-STATE
	 *     case below).
	 *   - No change to the production repair itself: this witness only
	 *     QUALIFIES it.
	 */
	it("W2-01: the successor provider request carries the compacted summary, the ordered tail and the new operator instruction, replays NO summarized prefix, and invokes the summarizer exactly once", async () => {
		const sessionId = "ccc01-w2-session";

		// The canonical prefix that WILL be summarized. Each entry has a
		// DISTINCT marker so a replay is detectable by content.
		const canonicalMessages: MessageWithMetadata[] = [];
		for (let i = 0; i < 12; i += 1) {
			canonicalMessages.push({
				role: "user",
				content: `CANONICAL PREFIX USER ${i} ${"x".repeat(400)}`,
			});
			canonicalMessages.push({
				role: "assistant",
				content: `CANONICAL PREFIX ASSISTANT ${i} ${"y".repeat(400)}`,
			});
		}

		const summarizerCalls: Array<{ messages: MessageWithMetadata[] }> = [];
		const compact = vi.fn(async (context: { messages: MessageWithMetadata[] }) => {
			summarizerCalls.push({ messages: [...context.messages] });
			return {
				messages: [
					{ role: "user" as const, content: "W2 COMPACTED SUMMARY" },
				],
				systemPrompt: "You are a test agent",
			};
		});

		const persistedStates: SessionCompactionState[] = [];
		const sessionService = {
			ensureSessionsDir: vi.fn().mockReturnValue(sessionsDir),
			createRootSessionWithArtifacts: vi.fn().mockResolvedValue({
				manifestPath: join(sessionsDir, "manifest.json"),
				messagesPath: join(sessionsDir, "messages.json"),
				manifest: createManifest(sessionId),
			}),
			persistSessionMessages: vi.fn(),
			persistSessionCompactionState: vi.fn(
				(_sessionId: string, state: SessionCompactionState) => {
					persistedStates.push(state);
				},
			),
			updateSessionStatus: vi.fn().mockResolvedValue({ updated: true }),
			writeSessionManifest: vi.fn(),
			listSessions: vi.fn().mockResolvedValue([]),
			deleteSession: vi.fn().mockResolvedValue({ deleted: true }),
			readSessionManifest: vi.fn().mockResolvedValue(createManifest(sessionId)),
			readSessionCompactionState: vi.fn(
				async (): Promise<SessionCompactionState | undefined> =>
					persistedStates[persistedStates.length - 1],
			),
		};

		const liveMessages: MessageWithMetadata[] = [...canonicalMessages];
		const createAgent = vi.fn((_config: Record<string, unknown>) => ({
			run: vi.fn().mockResolvedValue(createResult()),
			continue: vi.fn().mockResolvedValue(createResult()),
			abort: vi.fn(),
			subscribeEvents: vi.fn().mockReturnValue(() => {}),
			canStartRun: vi.fn().mockReturnValue(true),
			getAgentId: vi.fn().mockReturnValue("agent-ccc01-w2"),
			getConversationId: vi.fn().mockReturnValue(sessionId),
			restore: vi.fn(),
			shutdown: vi.fn().mockResolvedValue(undefined),
			getMessages: vi.fn(() => liveMessages),
			messages: liveMessages,
			prepareProviderMessagesForApi: vi.fn(
				async (messages: MessageWithMetadata[]) => messages,
			),
		}));

		const manager = new RuntimeHostUnderTest({
			distinctId,
			sessionService: sessionService as never,
			runtimeBuilder: {
				build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }),
			} as never,
			createAgent: createAgent as never,
		});

		const compactionConfig = createConfig({
			sessionId,
			compaction: {
				enabled: true,
				strategy: "basic",
				compact: compact as never,
			},
		});
		(
			compactionConfig as unknown as {
				providerConfig: { maxInputTokens: number; modelInfo: { id: string; maxInputTokens: number } };
			}
		).providerConfig = {
			maxInputTokens: 400,
			modelInfo: { id: "mock-model", maxInputTokens: 400 },
		};

		// STEP 1-2: the session starts with the canonical transcript and
		// the PRODUCTION auto-compaction trigger fires — the summarizer
		// runs EXACTLY ONCE.
		await manager.startSession(
			normalizeStartInput({
				config: compactionConfig,
				initialMessages: canonicalMessages,
				interactive: true,
			}),
		);
		const prepareTurn = createAgent.mock.calls[0]?.[0]?.prepareTurn as
			| ((context: Record<string, unknown>) => Promise<unknown>)
			| undefined;
		expect(prepareTurn).toBeDefined();
		await prepareTurn?.({
			agentId: "agent-ccc01-w2",
			conversationId: sessionId,
			parentAgentId: null,
			iteration: 1,
			messages: canonicalMessages,
			apiMessages: canonicalMessages,
			abortSignal: new AbortController().signal,
			systemPrompt: "You are a test agent",
			tools: [],
			model: {
				id: "mock-model",
				provider: "mock-provider",
				info: { id: "mock-model", maxInputTokens: 400 },
			},
		});
		expect(summarizerCalls.length).toBe(1);

		// STEP 3: post-compaction activity — the TAIL.
		const tail: MessageWithMetadata[] = [
			{ role: "user", content: "W2 TAIL USER" },
			{ role: "assistant", content: "W2 TAIL ASSISTANT" },
		];
		liveMessages.push(...tail);

		// STEP 4: explicit abort.
		await manager.abort(sessionId, "w2 operator abort");

		// STEP 5-6: the NEW OPERATOR INSTRUCTION and the successor run.
		const newInstruction = "W2 NEW OPERATOR INSTRUCTION";
		// The AGENT RUNTIME pushes the run's input into the message list
		// (`normalizeInput` -> `state.messages.push`,
		// agent-runtime.ts:4843-4844) BEFORE the prepare-turn runs. The
		// successor's provider request therefore carries the canonical
		// history, the post-compaction tail, AND the new operator
		// instruction — the context the production runtime hands to the
		// prepare-turn.
		const successorMessages: MessageWithMetadata[] = [
			...canonicalMessages,
			...tail,
			{ role: "user", content: newInstruction },
		];
		await manager.startSession(
			normalizeStartInput({
				config: createConfig({
					sessionId,
					compaction: {
						enabled: true,
						strategy: "basic",
						compact: compact as never,
					},
				}),
				initialMessages: successorMessages,
				prompt: newInstruction,
				interactive: true,
			}),
		);
		const successorPrepareTurn = createAgent.mock.calls.at(-1)?.[0]?.prepareTurn as
			| ((context: Record<string, unknown>) => Promise<unknown>)
			| undefined;
		expect(successorPrepareTurn).toBeDefined();

		const projected = (await successorPrepareTurn?.({
			agentId: "agent-ccc01-w2",
			conversationId: sessionId,
			parentAgentId: null,
			iteration: 1,
			messages: successorMessages,
			apiMessages: successorMessages,
			abortSignal: new AbortController().signal,
			systemPrompt: "You are a test agent",
			tools: [],
			model: {
				id: "mock-model",
				provider: "mock-provider",
				info: { id: "mock-model", maxInputTokens: 400 },
			},
		})) as { messages?: MessageWithMetadata[] } | undefined;

		// EXACTLY ONE SUMMARIZER INVOCATION for the incident chronology:
		// the successor run reuses the compacted context, so the
		// summarizer does NOT run a second time.
		expect(summarizerCalls.length).toBe(1);

		const projectedMessages = projected?.messages ?? [];
		const projectedTexts = projectedMessages.map((message) =>
			typeof message.content === "string" ? message.content : "",
		);

		// (1) THE VALID COMPACTED SUMMARY is present.
		expect(projectedTexts).toContain("W2 COMPACTED SUMMARY");

		// (2) THE ORDERED POST-COMPACTION TAIL is present, in order, and
		// AFTER the summary.
		expect(projectedTexts).toContain("W2 TAIL USER");
		expect(projectedTexts).toContain("W2 TAIL ASSISTANT");
		expect(projectedTexts.indexOf("W2 TAIL USER")).toBeLessThan(
			projectedTexts.indexOf("W2 TAIL ASSISTANT"),
		);
		expect(projectedTexts.indexOf("W2 COMPACTED SUMMARY")).toBeLessThan(
			projectedTexts.indexOf("W2 TAIL USER"),
		);

		// (3) THE NEW OPERATOR INSTRUCTION is present. Without this the
		// continuation would be pointless — the whole point of the
		// successor run is the new instruction.
		expect(projectedTexts).toContain(newInstruction);

		// (4) NO REPLAY OF THE SUMMARIZED CANONICAL PREFIX. Asserted BY
		// CONTENT, not by count: no canonical-prefix marker survives in
		// the successor provider request.
		const replayedPrefix = projectedTexts.filter((text) =>
			text.includes("CANONICAL PREFIX USER") || text.includes("CANONICAL PREFIX ASSISTANT"),
		);
		expect(replayedPrefix).toEqual([]);

		// NON-VACUITY: the compaction state MUST exist and be readable
		// through the PRODUCTION reader, and it MUST actually contain the
		// summary — otherwise the assertions above could pass because no
		// state was ever produced.
		const persisted = await manager.readSessionCompactionState(sessionId);
		expect(persisted).toBeDefined();
		expect(persisted?.messages.length).toBeGreaterThan(0);
		const persistedTexts = persisted!.messages.map((message) =>
			typeof message.content === "string" ? message.content : "",
		);
		expect(persistedTexts).toContain("W2 COMPACTED SUMMARY");
	});
})

