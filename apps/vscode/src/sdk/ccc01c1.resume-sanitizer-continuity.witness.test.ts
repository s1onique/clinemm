/**
 * ACT-CLINEMM-CCC-01-C1-CANCEL-RESUME-REAL-PERSISTENCE-CONTINUITY-01
 *
 * R1b — REFINED DISK-BACKED WITNESS (the real vscode resume route).
 *
 * The plain disk round trip (R1, in core) was GREEN. The one bounded
 * refinement adds the piece the real operator Cancel -> Resume route applies
 * and R1 omitted: `sanitizeInitialMessagesForSessionStart` in
 * `apps/vscode/src/sdk/sdk-session-history-loader.ts`, which rewrites the
 * loaded transcript BEFORE it is handed to `startSession` as
 * `initialMessages`.
 *
 * DISCRIMINATOR: an assistant turn with two parallel tool_use blocks whose
 * results were persisted as two separate consecutive user messages (the shape
 * the SDK runtime produces: `for (const toolMessage of toolMessages)
 * this.state.messages.push(toolMessage)`). The sanitizer consolidates those
 * two user messages into ONE, so the loaded canonical prefix is NOT the
 * canonical prefix the committed sidecar hashed -> `projectSessionCompactionState`
 * returns undefined -> the successor discards the committed state and
 * re-summarizes the whole canonical history.
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { sanitizeInitialMessagesForSessionStart } from "./initial-message-sanitizer"
import { FileSessionService } from "../../../../sdk/packages/core/src/session/services/file-session-service"
import { LocalRuntimeHost as RuntimeHostUnderTest } from "../../../../sdk/packages/core/src/runtime/host/local-runtime-host"
import {
	type StartSessionInput,
	splitCoreSessionConfig,
} from "../../../../sdk/packages/core/src/runtime/host/runtime-host"
import {
	parseSessionCompactionState,
	type SessionCompactionState,
} from "../../../../sdk/packages/core/src/session/models/session-compaction"
import { withLatestAssistantTurnMetadata } from "../../../../sdk/packages/core/src/services/session-data"

const distinctId = "ccc01c1r-machine-id"

type Msg = Record<string, unknown>

function userText(text: string, id: string): Msg {
	return { role: "user", content: text, id }
}

function assistantText(text: string, id: string): Msg {
	return {
		role: "assistant",
		content: text,
		id,
		modelInfo: { id: "mock-model", provider: "mock-provider" },
		metrics: {
			inputTokens: 100,
			outputTokens: 50,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
		},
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
		metrics: {
			inputTokens: 100,
			outputTokens: 50,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
		},
	}
}

function toolResultUser(toolUseId: string, text: string): Msg {
	return {
		role: "user",
		content: [
			{ type: "tool_result", tool_use_id: toolUseId, content: text },
		],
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

function normalizeStartInput(
	input: Record<string, unknown>,
): StartSessionInput {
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

function makeAgentFactory(input: {
	agentId: string
	conversationId: string
	liveMessages: Msg[]
}) {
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

function prepareTurnContext(input: {
	conversationId: string
	agentId: string
	messages: Msg[]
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
	}
}
type ProductionPrepareTurn = (
	context: Record<string, unknown>,
) => Promise<Record<string, unknown>>

describe("ACT-CLINEMM-CCC-01-C1 R1b — resume sanitizer vs committed sidecar", () => {
	let sessionsDir = ""

	beforeEach(() => {
		sessionsDir = mkdtempSync(join(tmpdir(), "ccc01c1r-sessions-"))
	})

	afterEach(() => {
		rmSync(sessionsDir, { recursive: true, force: true })
	})

	// ACT-CLINEMM-CCC-01-C1 — REPAIRED WITNESS (was RED on the incumbent).
	//
	// Causal predicate (reproduced on unmodified incumbent as `it.fails`):
	//   the vscode resume route sanitizes the loaded transcript before
	//   `startSession`, consolidating an assistant turn's SPLIT parallel
	//   tool_result user messages into ONE message; the committed sidecar's
	//   `source_prefix_hash` covers the un-sanitized canonical prefix, so
	//   `projectSessionCompactionState` returns `undefined`, the successor
	//   discards the committed compaction state and re-summarizes the whole
	//   canonical history.
	//
	// Bounded repair: `sanitizeInitialMessagesForSessionStart` now leaves an
	// already-valid, complete, in-order split tool-result span exactly as
	// persisted, so the canonical prefix identity the sidecar is bound to is
	// conserved across the resume boundary.
	it("R1b: the real resume route preserves a committed sidecar when the transcript carries split parallel tool results", async () => {
		const sessionId = "ccc01c1r-session"
		const initialConversationId = "conv-ccc01c1r-initial"
		const initialAgentId = "agent-ccc01c1r-initial"

		const filler: Msg[] = []
		for (let i = 0; i < 10; i += 1) {
			filler.push(userText(`instruction ${i} ${"x".repeat(400)}`, `u${i}`))
			filler.push(assistantText(`answer ${i} ${"y".repeat(400)}`, `a${i}`))
		}
		const canonical: Msg[] = [
			...filler,
			assistantWithToolUses(["call_p1", "call_p2"]),
			toolResultUser("call_p1", "result one " + "z".repeat(300)),
			toolResultUser("call_p2", "result two " + "w".repeat(300)),
			assistantText("both tools finished", "a_after_tools"),
		]

		const summarizerCalls: Array<{ messages: Msg[] }> = []
		const compact = vi.fn(async (context: { messages: Msg[] }) => {
			summarizerCalls.push({ messages: [...context.messages] })
			return {
				messages: [
					{ role: "user", content: "COMPACTED SUMMARY OF THE CANONICAL HISTORY" },
				],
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
		const prepareTurn = createAgent.mock.calls[0]?.[0]?.prepareTurn as
			| ProductionPrepareTurn
			| undefined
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
		const sidecar = parseSessionCompactionState(
			JSON.parse(readFileSync(sidecarPath, "utf8")),
		) as SessionCompactionState | undefined
		expect(sidecar).toBeDefined()
		expect(sidecar!.source_message_count).toBeGreaterThan(0)

		const tail: Msg[] = [
			userText("POST COMPACTION TAIL USER", "u_tail"),
			assistantText("POST COMPACTION TAIL ASSISTANT", "a_tail"),
		]
		const afterTail = [...canonical, ...tail]
		const persisted = withLatestAssistantTurnMetadata(
			afterTail as never,
			createResult(afterTail) as never,
			[],
		)
		await backend.persistSessionMessages(sessionId, persisted as never, "You are a test agent")

		await manager.abort(sessionId, "ccc01c1r operator cancel").catch(() => {})
		const freshBackend = new FileSessionService(sessionsDir)
		const successorLive: Msg[] = []
		const successorCreateAgent = makeAgentFactory({
			agentId: "agent-ccc01c1r-successor",
			conversationId: "conv-ccc01c1r-successor",
			liveMessages: successorLive,
		})
		const successor = createHost(freshBackend, successorCreateAgent)

		const diskBack = (await successor.readSessionMessages(
			sessionId,
		)) as unknown as Msg[]
		// THE REAL RESUME ROUTE (apps/vscode/src/sdk/sdk-session-history-loader.ts):
		const reloaded = sanitizeInitialMessagesForSessionStart(
			diskBack as never,
		) as unknown as Msg[]

		const operatorInstruction = "NEW OPERATOR INSTRUCTION AFTER CANCEL"
		await successor.startSession(
			normalizeStartInput({
				config: createConfig(sessionId, compact),
				initialMessages: reloaded,
				prompt: operatorInstruction,
				interactive: true,
			}),
		)
		const successorPrepareTurn = successorCreateAgent.mock.calls.at(-1)?.[0]
			?.prepareTurn as ProductionPrepareTurn | undefined
		expect(successorPrepareTurn).toBeDefined()

		const successorMessages: Msg[] = [
			...reloaded,
			userText(operatorInstruction, "u_instruction"),
		]
		await successorPrepareTurn?.(
			prepareTurnContext({
				conversationId: "conv-ccc01c1r-successor",
				agentId: "agent-ccc01c1r-successor",
				messages: successorMessages,
			}),
		)

		// THE LOAD-BEARING ASSERTION: the committed sidecar is reused.
		expect(summarizerCalls.length).toBe(1)
	})
})
