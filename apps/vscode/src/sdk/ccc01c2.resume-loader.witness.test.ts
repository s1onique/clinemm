/**
 * ACT-CLINEMM-CCC-01-C2-INTEGRATED-CONTINUITY-QUALIFICATION-CLOSURE-01
 *
 * C2-R — REAL LOADER-INTEGRATED CONTINUITY WITNESS (bounded successor to R1b).
 *
 * R1b called `sanitizeInitialMessagesForSessionStart` DIRECTLY. This witness
 * drives the REAL resume-route loader, `SdkSessionHistoryLoader.loadInitialMessages`,
 * end to end over a real disposable disk root:
 *
 *   SdkSessionHistoryLoader.loadInitialMessages            (REAL)
 *     -> readCurrentMessages -> LocalRuntimeHost.readSessionMessages (REAL)
 *     -> sanitizeInitialMessagesForSessionStart             (REAL, C1 guard)
 *     -> LocalRuntimeHost.startSession                      (REAL)
 *     -> compaction prepareTurn                             (REAL)
 *     -> projectSessionCompactionState                      (REAL)
 *
 * and asserts the EXACT ORDERED PROJECTION of the successor preparation, that the
 * committed sidecar bytes are UNCHANGED for a below-trigger resume, that the
 * canonical transcript is unchanged except for the authorized append, and that
 * summarization happens exactly once.
 *
 * HONEST LIMITS (recorded in the ACT evidence):
 *   - the agent is a deterministic double whose `prepareProviderMessagesForApi`
 *     is the IDENTITY, so this witness does NOT observe a real provider-adapter
 *     dispatch and does NOT establish E1/G1 completely;
 *   - the summarizer is a deterministic double (SYNTHETIC_REAL, never LIVE).
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LocalRuntimeHost as RuntimeHostUnderTest } from "../../../../sdk/packages/core/src/runtime/host/local-runtime-host"
import { type StartSessionInput, splitCoreSessionConfig } from "../../../../sdk/packages/core/src/runtime/host/runtime-host"
import { withLatestAssistantTurnMetadata } from "../../../../sdk/packages/core/src/services/session-data"
import {
	parseSessionCompactionState,
	type SessionCompactionState,
} from "../../../../sdk/packages/core/src/session/models/session-compaction"
import { FileSessionService } from "../../../../sdk/packages/core/src/session/services/file-session-service"
import { SdkSessionHistoryLoader } from "./sdk-session-history-loader"

const distinctId = "ccc01c2r-machine-id"

type Msg = Record<string, unknown>

const METRICS = {
	inputTokens: 100,
	outputTokens: 50,
	cacheReadTokens: 0,
	cacheWriteTokens: 0,
}

function userText(text: string, id: string): Msg {
	return { role: "user", content: text, id }
}

function assistantText(text: string, id: string): Msg {
	return {
		role: "assistant",
		content: text,
		id,
		modelInfo: { id: "mock-model", provider: "mock-provider" },
		metrics: { ...METRICS },
	}
}

function assistantWithToolUses(ids: string[]): Msg {
	return {
		role: "assistant",
		content: ids.map((id) => ({
			type: "tool_use",
			id,
			name: "run_commands",
			input: { commands: ["pwd"] },
		})),
		id: `msg_toolcall_${ids.join("_")}`,
		modelInfo: { id: "mock-model", provider: "mock-provider" },
		metrics: { ...METRICS },
	}
}

function toolResultUser(toolUseId: string, text: string): Msg {
	return {
		role: "user",
		content: [{ type: "tool_result", tool_use_id: toolUseId, content: text }],
		id: `msg_toolresult_${toolUseId}`,
	}
}

function createConfig(sessionId: string, compact: unknown): Record<string, unknown> {
	return {
		providerId: "mock-provider",
		modelId: "mock-model",
		sessionId,
		cwd: "/tmp/project",
		systemPrompt: "You are a test agent",
		mode: "act",
		enableTools: true,
		enableSpawnAgent: true,
		enableAgentTeams: false,
		compaction: { enabled: true, strategy: "basic", compact },
		providerConfig: {
			maxInputTokens: 400,
			modelInfo: { id: "mock-model", maxInputTokens: 400 },
		},
	}
}

function normalizeStartInput(input: Record<string, unknown>): StartSessionInput {
	const split = splitCoreSessionConfig(input.config as never)
	return { ...input, ...split } as StartSessionInput
}

function createResult(messages: Msg[]): Record<string, unknown> {
	return {
		text: "ok",
		iterations: 1,
		finishReason: "completed",
		usage: { inputTokens: 1000, outputTokens: 200, totalCost: 0 },
		messages,
		toolCalls: [],
		durationMs: 1,
		model: { id: "mock-model", provider: "mock-provider" },
		startedAt: new Date("2026-01-01T00:00:00.000Z"),
		endedAt: new Date("2026-01-01T00:00:01.000Z"),
	}
}

function makeAgentFactory(input: { agentId: string; conversationId: string; liveMessages: Msg[] }) {
	return vi.fn((_config: Record<string, unknown>) => ({
		run: vi.fn().mockResolvedValue(createResult([])),
		continue: vi.fn().mockResolvedValue(createResult([])),
		abort: vi.fn(),
		subscribeEvents: vi.fn().mockReturnValue(() => {}),
		canStartRun: vi.fn().mockReturnValue(true),
		getAgentId: vi.fn().mockReturnValue(input.agentId),
		getConversationId: vi.fn().mockReturnValue(input.conversationId),
		restore: vi.fn(),
		shutdown: vi.fn().mockResolvedValue(undefined),
		getMessages: vi.fn(() => input.liveMessages),
		messages: input.liveMessages,
		prepareProviderMessagesForApi: vi.fn(async (messages: Msg[]) => messages),
	}))
}

function createHost(backend: FileSessionService, createAgent: unknown) {
	return new RuntimeHostUnderTest({
		distinctId,
		sessionService: backend,
		runtimeBuilder: {
			build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }),
		} as never,
		createAgent: createAgent as never,
	})
}

function prepareTurnContext(input: { conversationId: string; agentId: string; messages: Msg[] }): Record<string, unknown> {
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
	}
}

type ProductionPrepareTurn = (context: Record<string, unknown>) => Promise<Record<string, unknown>>

const textOf = (m: Msg): string => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))

describe("ACT-CLINEMM-CCC-01-C2 — real loader-integrated continuity", () => {
	let sessionsDir = ""

	beforeEach(() => {
		sessionsDir = mkdtempSync(join(tmpdir(), "ccc01c2r-sessions-"))
	})

	afterEach(() => {
		rmSync(sessionsDir, { recursive: true, force: true })
	})

	it("C2-R: the real resume loader + host reuse the committed sidecar and project summary + exact ordered tail", async () => {
		const sessionId = "ccc01c2r-session"
		const initialConversationId = "conv-ccc01c2r-initial"
		const initialAgentId = "agent-ccc01c2r-initial"

		const canonical: Msg[] = [
			userText("INSTRUCTION ONE", "u0"),
			assistantText("ANSWER ONE", "a0"),
			assistantWithToolUses(["call_p1", "call_p2"]),
			toolResultUser("call_p1", "result one"),
			toolResultUser("call_p2", "result two"),
			assistantText("both tools finished", "a_after_tools"),
		]

		const summarizerCalls: Array<{ messages: Msg[] }> = []
		const compact = vi.fn(async (context: { messages: Msg[] }) => {
			summarizerCalls.push({ messages: [...context.messages] })
			return {
				messages: [{ role: "user", content: "COMPACTED SUMMARY OF THE CANONICAL HISTORY" }],
				systemPrompt: "You are a test agent",
			}
		})

		const backend = new FileSessionService(sessionsDir)
		const liveMessages: Msg[] = [...canonical]
		const createAgent = makeAgentFactory({
			agentId: initialAgentId,
			conversationId: initialConversationId,
			liveMessages,
		})
		const manager = createHost(backend, createAgent)

		await manager.startSession(
			normalizeStartInput({
				config: createConfig(sessionId, compact),
				initialMessages: canonical,
				interactive: true,
			}),
		)
		const prepareTurn = createAgent.mock.calls[0]?.[0]?.prepareTurn as ProductionPrepareTurn | undefined
		expect(prepareTurn).toBeDefined()

		await prepareTurn?.(
			prepareTurnContext({
				conversationId: initialConversationId,
				agentId: initialAgentId,
				messages: canonical,
			}),
		)
		expect(summarizerCalls.length).toBe(1)

		const sidecarPath = join(sessionsDir, sessionId, `${sessionId}.compaction.json`)
		const sidecarBytesBefore = readFileSync(sidecarPath, "utf8")
		const sidecar = parseSessionCompactionState(JSON.parse(sidecarBytesBefore)) as SessionCompactionState | undefined
		expect(sidecar).toBeDefined()
		expect(sidecar!.source_message_count).toBeGreaterThan(0)

		const tail: Msg[] = [
			userText("POST COMPACTION TAIL USER", "u_tail"),
			assistantText("POST COMPACTION TAIL ASSISTANT", "a_tail"),
		]
		const afterTail = [...canonical, ...tail]
		const persisted = withLatestAssistantTurnMetadata(afterTail as never, createResult(afterTail) as never, [])
		await backend.persistSessionMessages(sessionId, persisted as never, "You are a test agent")

		await manager.abort(sessionId, "ccc01c2r operator cancel").catch(() => {})
		const freshBackend = new FileSessionService(sessionsDir)
		const successorLive: Msg[] = []
		const successorCreateAgent = makeAgentFactory({
			agentId: "agent-ccc01c2r-successor",
			conversationId: "conv-ccc01c2r-successor",
			liveMessages: successorLive,
		})
		const successor = createHost(freshBackend, successorCreateAgent)

		// THE REAL RESUME-ROUTE LOADER (not a direct sanitizer call).
		const loader = new SdkSessionHistoryLoader()
		const reader = {
			readMessages: (id: string) => successor.readSessionMessages(id),
		} as never
		const reloaded = (await loader.loadInitialMessages(reader, sessionId)) as unknown as Msg[]
		expect(Array.isArray(reloaded)).toBe(true)

		// The valid split parallel tool-result span was conserved by the loader:
		// the canonical message COUNT is unchanged (no consolidation).
		const diskBack = (await successor.readSessionMessages(sessionId)) as unknown as Msg[]
		expect(reloaded.length).toBe(diskBack.length)
		expect(reloaded.map(textOf)).toEqual(diskBack.map(textOf))

		const operatorInstruction = "NEW OPERATOR INSTRUCTION AFTER CANCEL"
		await successor.startSession(
			normalizeStartInput({
				config: createConfig(sessionId, compact),
				initialMessages: reloaded,
				prompt: operatorInstruction,
				interactive: true,
			}),
		)
		const successorPrepareTurn = successorCreateAgent.mock.calls.at(-1)?.[0]?.prepareTurn as ProductionPrepareTurn | undefined
		expect(successorPrepareTurn).toBeDefined()

		const successorMessages: Msg[] = [...reloaded, userText(operatorInstruction, "u_instruction")]
		const projected = (await successorPrepareTurn?.(
			prepareTurnContext({
				conversationId: "conv-ccc01c2r-successor",
				agentId: "agent-ccc01c2r-successor",
				messages: successorMessages,
			}),
		)) as { messages?: Msg[] } | undefined
		const projectedMessages = projected?.messages ?? []

		// 1. No additional summarization across the cancel -> resume boundary.
		expect(summarizerCalls.length).toBe(1)

		// 2. EXACT ORDERED PROJECTION: summary, then the exact ordered tail
		//    (persisted tail + the authorized instruction), once each.
		expect(projectedMessages.map(textOf)).toEqual([
			"COMPACTED SUMMARY OF THE CANONICAL HISTORY",
			"POST COMPACTION TAIL USER",
			"POST COMPACTION TAIL ASSISTANT",
			operatorInstruction,
		])

		// 3. The committed sidecar bytes are UNCHANGED by a below-trigger resume.
		expect(readFileSync(sidecarPath, "utf8")).toBe(sidecarBytesBefore)

		// 4. The reloaded canonical transcript is EXACTLY bound to the committed
		//    sidecar: the canonical prefix key over the sidecar's own source
		//    boundary equals the stored source_prefix_hash.
		const sessionCompaction = await import("../../../../sdk/packages/core/src/session/models/session-compaction")
		const canonicalMessages = sessionCompaction.canonicalSourceMessages(reloaded as never)
		const boundPrefixKey = sessionCompaction.canonicalSourcePrefixKey(
			canonicalMessages.slice(0, sidecar!.source_message_count) as never,
		)
		expect(boundPrefixKey).toBe(sidecar!.source_prefix_hash)

		// 5. The sidecar is session-scoped: another session has none.
		expect(await freshBackend.readSessionCompactionState("ccc01c2r-session-foreign")).toBeUndefined()
	})
})
