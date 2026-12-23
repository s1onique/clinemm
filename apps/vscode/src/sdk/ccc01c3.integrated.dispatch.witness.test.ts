/**
 * ACT-CLINEMM-CCC-01-C3 — G1 INTEGRATED REAL PERSISTENCE -> CANCEL/RESUME -> PROVIDER DISPATCH.
 *
 * Drives the REAL production chain over a disposable disk root:
 *   FileSessionService (real disk codec)
 *     -> LocalRuntimeHost (default real SessionRuntime -> real AgentRuntime)
 *       -> compaction (real createContextCompactionPrepareTurn; summarizer = deterministic double)
 *         -> createAgentModelFromConfig -> createGateway({fetch}) -> real @ai-sdk/openai-compatible adapter
 *           -> injected fetch (external transport edge ONLY)
 *   SdkSessionHistoryLoader (real resume loader; applies the accepted C1 guard)
 *
 * SYNTHETIC_REAL. Only the external provider transport (injected fetch) and the
 * summarizer body (deterministic double) are substituted.
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LocalRuntimeHost as RuntimeHostUnderTest } from "../../../../sdk/packages/core/src/runtime/host/local-runtime-host"
import { type StartSessionInput, splitCoreSessionConfig } from "../../../../sdk/packages/core/src/runtime/host/runtime-host"
import { parseSessionCompactionState } from "../../../../sdk/packages/core/src/session/models/session-compaction"
import { FileSessionService } from "../../../../sdk/packages/core/src/session/services/file-session-service"
import { SdkSessionHistoryLoader } from "./sdk-session-history-loader"

type Msg = Record<string, unknown>
const BASE_URL = "http://fake.local/v1"
const PROVIDER_ID = "openai-compatible"
const MODEL_ID = "gpt-4o"
const METRICS = { inputTokens: 100, outputTokens: 50, cacheReadTokens: 0, cacheWriteTokens: 0 }

function userText(text: string, id: string): Msg {
	return { role: "user", content: text, id }
}
function assistantText(text: string, id: string): Msg {
	return {
		role: "assistant",
		content: text,
		id,
		modelInfo: { id: MODEL_ID, provider: PROVIDER_ID },
		metrics: { ...METRICS },
	}
}
function assistantWithToolUses(ids: string[]): Msg {
	return {
		role: "assistant",
		content: ids.map((id) => ({ type: "tool_use", id, name: "run_commands", input: { commands: ["pwd"] } })),
		id: `msg_toolcall_${ids.join("_")}`,
		modelInfo: { id: MODEL_ID, provider: PROVIDER_ID },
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

function chunk(delta: unknown, finish: string | null = null): string {
	return `data: ${JSON.stringify({
		id: "cmpl-ccc01c3",
		object: "chat.completion.chunk",
		created: 1,
		model: MODEL_ID,
		choices: [{ index: 0, delta, finish_reason: finish }],
	})}\n\n`
}
const TEXT_SSE =
	chunk({ role: "assistant", content: "SYNTHETIC ASSISTANT ANSWER" }) + chunk({}, "stop") + "data: [DONE]\n\n"

type Captured = { url: string; body: Record<string, unknown> }
function makeFetch() {
	const calls: Captured[] = []
	let dispatchCount = 0
	const fetchImpl = (async (input: unknown, init?: RequestInit) => {
		dispatchCount += 1
		const raw = init?.body
		const body = typeof raw === "string" ? (JSON.parse(raw) as Record<string, unknown>) : {}
		const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : String(input)
		calls.push({ url, body })
		return new Response(TEXT_SSE, { headers: { "content-type": "text/event-stream" } })
	}) as unknown as typeof fetch
	return { fetchImpl, calls, getDispatchCount: () => dispatchCount }
}

function bodyText(body: Record<string, unknown>): string {
	const messages = body.messages
	return Array.isArray(messages) ? JSON.stringify(messages) : ""
}

describe("ACT-CLINEMM-CCC-01-C3 G1 — real persistence -> cancel/resume -> provider dispatch", () => {
	let sessionsDir = ""
	const originalHookLogPath = process.env.CLINE_HOOKS_LOG_PATH
	const originalClineDir = process.env.CLINE_DIR
	beforeEach(() => {
		sessionsDir = mkdtempSync(join(tmpdir(), "ccc01c3-g1-"))
		// Disposable roots: redirect the runtime's own hook-log / cline-dir
		// writes into the disposable session root (existing env seams).
		process.env.CLINE_HOOKS_LOG_PATH = join(sessionsDir, "hooks.jsonl")
		process.env.CLINE_DIR = join(sessionsDir, ".cline")
	})
	afterEach(() => {
		if (originalHookLogPath === undefined) delete process.env.CLINE_HOOKS_LOG_PATH
		else process.env.CLINE_HOOKS_LOG_PATH = originalHookLogPath
		if (originalClineDir === undefined) delete process.env.CLINE_DIR
		else process.env.CLINE_DIR = originalClineDir
		rmSync(sessionsDir, { recursive: true, force: true })
	})

	it("G1: the real agent dispatches the compacted projection through the real provider adapter; the accepted C1 guard preserves continuity across cancel->resume", async () => {
		const sessionId = "ccc01c3-g1-session"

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

		const summarizerCalls: Msg[][] = []
		const compact = vi.fn(async (context: { messages: Msg[] }) => {
			summarizerCalls.push([...context.messages])
			return {
				messages: [{ role: "user", content: "COMPACTED SUMMARY OF THE CANONICAL HISTORY" }],
				systemPrompt: "You are a test agent",
			}
		})

		const { fetchImpl, calls, getDispatchCount } = makeFetch()
		const backend = new FileSessionService(sessionsDir)
		const host = new RuntimeHostUnderTest({
			distinctId: "ccc01c3-g1",
			sessionService: backend,
			runtimeBuilder: { build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }) } as never,
		})

		const config = {
			providerId: PROVIDER_ID,
			modelId: MODEL_ID,
			sessionId,
			cwd: "/tmp/project",
			systemPrompt: "You are a test agent",
			mode: "act",
			enableTools: true,
			enableSpawnAgent: true,
			enableAgentTeams: false,
			compaction: { enabled: true, strategy: "basic", compact },
			providerConfig: {
				providerId: PROVIDER_ID,
				modelId: MODEL_ID,
				apiKey: "test-key",
				baseUrl: BASE_URL,
				fetch: fetchImpl,
				maxInputTokens: 400,
				modelInfo: { id: MODEL_ID, maxInputTokens: 400 },
			},
		}
		const split = splitCoreSessionConfig(config as never)
		await host.startSession({ ...split, initialMessages: canonical, interactive: true } as unknown as StartSessionInput)

		await host.runTurn({ sessionId, prompt: "FIRST OPERATOR PROMPT" })

		console.log(
			JSON.stringify({
				dispatchCount: getDispatchCount(),
				summarizerCalls: summarizerCalls.length,
				firstUrl: calls[0]?.url,
				firstBodyHasSummary: bodyText(calls[0]?.body ?? {}).includes("COMPACTED SUMMARY OF THE CANONICAL HISTORY"),
				firstBodyHasFillerPrefix: bodyText(calls[0]?.body ?? {}).includes("instruction 0 "),
				messageRoles: ((calls[0]?.body ?? {}).messages as Msg[] | undefined)?.map((m) => {
					const out: Record<string, unknown> = { role: m.role }
					if (Array.isArray(m.tool_calls)) out.tool_calls = (m.tool_calls as Msg[]).map((t) => ({ id: t.id, name: (t.function as Msg | undefined)?.name }))
					if (m.tool_call_id) out.tool_call_id = m.tool_call_id
					if (typeof m.content === "string") out.contentHead = m.content.slice(0, 60)
					else out.contentShape = Array.isArray(m.content) ? "array" : typeof m.content
					return out
				}),
			}, null, 2),
		)

		expect(getDispatchCount()).toBeGreaterThanOrEqual(1)
		expect(calls[0]?.url.startsWith(BASE_URL)).toBe(true)
		expect(summarizerCalls.length).toBe(1)
		expect(bodyText(calls[0].body)).toContain("COMPACTED SUMMARY OF THE CANONICAL HISTORY")
		expect(bodyText(calls[0].body)).not.toContain("instruction 0 ")

		const sidecarPath = join(sessionsDir, sessionId, `${sessionId}.compaction.json`)
		const sidecar = parseSessionCompactionState(JSON.parse(readFileSync(sidecarPath, "utf8")))
		expect(sidecar).toBeDefined()

		// Cancel, then a FRESH host + the REAL resume loader, then a successor turn.
		await host.abort(sessionId, "ccc01c3 operator cancel").catch(() => {})
		const freshBackend = new FileSessionService(sessionsDir)
		const freshHost = new RuntimeHostUnderTest({
			distinctId: "ccc01c3-g1-successor",
			sessionService: freshBackend,
			runtimeBuilder: { build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }) } as never,
		})
		const loader = new SdkSessionHistoryLoader()
		const reader = { readMessages: (id: string) => freshHost.readSessionMessages(id) } as never
		const reloaded = (await loader.loadInitialMessages(reader, sessionId)) as unknown as Msg[]
		expect(Array.isArray(reloaded)).toBe(true)

		const successorSplit = splitCoreSessionConfig({ ...config, sessionId } as never)
		const before = summarizerCalls.length
		await freshHost.startSession({
			...successorSplit,
			initialMessages: reloaded,
			prompt: "NEW OPERATOR INSTRUCTION AFTER CANCEL",
			interactive: true,
		} as unknown as StartSessionInput)
		await freshHost.runTurn({ sessionId, prompt: "NEW OPERATOR INSTRUCTION AFTER CANCEL" })

		expect(summarizerCalls.length).toBe(before)
	})

	it("G1-WIRE: a valid split parallel tool-result span in the visible history is serialized by the real openai-compatible adapter with correct tool-call association", async () => {
		const sessionId = "ccc01c3-wire-session"
		const { fetchImpl, calls, getDispatchCount } = makeFetch()
		const backend = new FileSessionService(sessionsDir)
		const host = new RuntimeHostUnderTest({
			distinctId: "ccc01c3-wire",
			sessionService: backend,
			runtimeBuilder: { build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }) } as never,
		})

		// Large budget + compaction disabled: no compaction, so the whole visible
		// history (including the split parallel tool-result span) is serialized.
		const history: Msg[] = [
			userText("WIRE-START-INSTRUCTION", "w0"),
			assistantWithToolUses(["call_t1", "call_t2"]),
			toolResultUser("call_t1", "WIRE-RESULT-ONE"),
			toolResultUser("call_t2", "WIRE-RESULT-TWO"),
			assistantText("both tools reported", "w_assist"),
		]
		const config = {
			providerId: PROVIDER_ID,
			modelId: MODEL_ID,
			sessionId,
			cwd: "/tmp/project",
			systemPrompt: "You are a test agent",
			mode: "act",
			enableTools: true,
			enableSpawnAgent: true,
			enableAgentTeams: false,
			compaction: { enabled: false, strategy: "basic" },
			providerConfig: {
				providerId: PROVIDER_ID,
				modelId: MODEL_ID,
				apiKey: "test-key",
				baseUrl: BASE_URL,
				fetch: fetchImpl,
				maxInputTokens: 200000,
				modelInfo: { id: MODEL_ID, maxInputTokens: 200000 },
			},
		}
		const split = splitCoreSessionConfig(config as never)
		await host.startSession({
			...split,
			initialMessages: history,
			interactive: true,
		} as unknown as StartSessionInput)
		await host.runTurn({ sessionId, prompt: "WIRE-ASSOCIATION-MARKER" })

		expect(getDispatchCount()).toBeGreaterThanOrEqual(1)
		const body = calls[calls.length - 1].body
		expect(calls[calls.length - 1].url.startsWith(BASE_URL)).toBe(true)
		const messages = body.messages as Msg[]

		// The assistant turn carries the two parallel tool_calls in order.
		const assistantToolCalls = messages.filter((m) => Array.isArray(m.tool_calls))
		expect(assistantToolCalls.length).toBeGreaterThanOrEqual(1)
		const ids = (assistantToolCalls[0].tool_calls as Msg[]).map((t) => t.id)
		expect(ids).toEqual(["call_t1", "call_t2"])

		// The tool results are role:tool messages associated to the exact ids,
		// in the same order, exactly once each.
		const toolMessages = messages.filter((m) => m.role === "tool")
		expect(toolMessages.map((m) => m.tool_call_id)).toEqual(["call_t1", "call_t2"])
		expect(toolMessages.length).toBe(2)

		// The marker and the original tool results are on the wire.
		const serialized = JSON.stringify(messages)
		expect(serialized).toContain("WIRE-ASSOCIATION-MARKER")
		expect(serialized).toContain("WIRE-RESULT-ONE")
		expect(serialized).toContain("WIRE-RESULT-TWO")

		console.log(
			JSON.stringify({
				wireDispatch: getDispatchCount(),
				assistantToolCallIds: ids,
				toolMessageIds: toolMessages.map((m) => m.tool_call_id),
				hasMarker: true,
			}),
		)
	})
})
