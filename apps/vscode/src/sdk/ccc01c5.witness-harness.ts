/**
 * ACT-CLINEMM-CCC-01-C5-BOUNDARY-AND-WIRE-CONSERVATION-CLOSURE-01.
 *
 * Shared repo-native test harness for the C5 witness suite. It is a minimal
 * extraction of the C4 witness harness (ccc01c4.successor.dispatch.witness.test.ts)
 * plus C5-only ADAPTERS (trace sink capture, explicit summary text, exposed
 * real FileSessionService, canonical-view / authorized-append predicates).
 *
 * SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. Only the external provider transport
 * (injected fetch) and the summarizer body are substituted.
 */
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, vi } from "vitest"
import { LocalRuntimeHost as RuntimeHostUnderTest } from "../../../../sdk/packages/core/src/runtime/host/local-runtime-host"
import { type StartSessionInput, splitCoreSessionConfig } from "../../../../sdk/packages/core/src/runtime/host/runtime-host"
import {
	parseSessionCompactionState,
	type SessionCompactionState,
} from "../../../../sdk/packages/core/src/session/models/session-compaction"
import { FileSessionService } from "../../../../sdk/packages/core/src/session/services/file-session-service"
import { SdkSessionHistoryLoader } from "./sdk-session-history-loader"

export type Msg = Record<string, any>
export const BASE_URL = "http://fake.local/v1"
export const PROVIDER_ID = "openai-compatible"
export const MODEL_ID = "gpt-4o"
export const SYSTEM_PROMPT = "You are a test agent"

export function userText(text: string, id: string): Msg {
	return { role: "user", content: text, id }
}
export function assistantText(text: string, id: string): Msg {
	return {
		role: "assistant",
		content: text,
		id,
		modelInfo: { id: MODEL_ID, provider: PROVIDER_ID },
		metrics: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 },
	}
}
export function assistantWithToolUses(ids: string[], name = "run_commands", id?: string): Msg {
	return {
		role: "assistant",
		content: ids.map((id) => ({ type: "tool_use", id, name, input: { commands: ["pwd"] } })),
		id: id ?? `msg_toolcall_${ids.join("_")}`,
		modelInfo: { id: MODEL_ID, provider: PROVIDER_ID },
		metrics: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 },
	}
}
export function toolResultUser(toolUseId: string, text: string, name?: string): Msg {
	return {
		role: "user",
		content: [{ type: "tool_result", tool_use_id: toolUseId, ...(name ? { name } : {}), content: text }],
		id: `msg_toolresult_${toolUseId}`,
	}
}

// ---------------------------------------------------------------- transport

export type TransportCall = {
	index: number
	url: string
	body: Msg
	messages: Msg[]
	signal: AbortSignal | undefined
}

export type Responder = (call: TransportCall) => Response | Promise<Response>

export function chunk(delta: unknown, finish: string | null = null): string {
	return `data: ${JSON.stringify({
		id: "cmpl-ccc01c5",
		object: "chat.completion.chunk",
		created: 1,
		model: MODEL_ID,
		choices: [{ index: 0, delta, finish_reason: finish }],
	})}\n\n`
}

export function textSse(text: string, promptTokens?: number): string {
	const parts = [chunk({ role: "assistant", content: text }), chunk({}, "stop")]
	if (typeof promptTokens === "number") {
		parts.push(
			`data: ${JSON.stringify({
				id: "cmpl-ccc01c5",
				object: "chat.completion.chunk",
				created: 1,
				model: MODEL_ID,
				choices: [],
				usage: { prompt_tokens: promptTokens, completion_tokens: 7, total_tokens: promptTokens + 7 },
			})}\n\n`,
		)
	}
	parts.push("data: [DONE]\n\n")
	return parts.join("")
}

export function okResponse(text: string, promptTokens?: number): Response {
	return new Response(textSse(text, promptTokens), { headers: { "content-type": "text/event-stream" } })
}

export function makeTransport(timeline?: string[]) {
	const calls: TransportCall[] = []
	let responder: Responder = () => okResponse("SYNTHETIC ASSISTANT ANSWER")
	let dispatchCount = 0
	const fetchImpl = (async (input: unknown, init?: RequestInit) => {
		const raw = init?.body
		const body = typeof raw === "string" ? (JSON.parse(raw) as Msg) : {}
		const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : String(input)
		const call: TransportCall = {
			index: dispatchCount,
			url,
			body,
			messages: Array.isArray(body.messages) ? (body.messages as Msg[]) : [],
			signal: init?.signal ?? undefined,
		}
		dispatchCount += 1
		calls.push(call)
		timeline?.push(`dispatch#${call.index}`)
		return await responder(call)
	}) as unknown as typeof fetch
	return {
		fetchImpl,
		calls,
		getDispatchCount: () => dispatchCount,
		setResponder: (next: Responder) => {
			responder = next
		},
	}
}

export type Transport = ReturnType<typeof makeTransport>

// ------------------------------------------------------------------- logger

export type LogEntry = { message: string; meta: Msg | undefined }
export function makeLogger() {
	const entries: LogEntry[] = []
	const record = (message: string, meta?: unknown) => {
		entries.push({ message, meta: meta as Msg | undefined })
	}
	const logger = { debug: record, log: record, warn: record, error: record }
	return { logger, entries }
}

export function compactionDiagnostics(logs: LogEntry[]): Msg[] {
	return logs.filter((entry) => entry.message === "Context compaction diagnostics").map((entry) => entry.meta ?? {})
}

// ------------------------------------------------------------------ harness

export type Harness = {
	host: RuntimeHostUnderTest
	backend: FileSessionService
	config: Msg
	transport: Transport
	logs: LogEntry[]
	trace: Msg[]
	timeline: string[]
	summarizerCalls: Msg[][]
	sidecarPath: string
	sessionId: string
}

export function makeHarness(input: {
	sessionsDir: string
	sessionId: string
	distinctId: string
	transport: Transport
	maxInputTokens: number
	compactionEnabled: boolean
	summaryText?: string
	backend?: FileSessionService
	trace?: Msg[]
	timeline?: string[]
}): Harness {
	const backend = input.backend ?? new FileSessionService(input.sessionsDir)
	const host = new RuntimeHostUnderTest({
		distinctId: input.distinctId,
		sessionService: backend,
		runtimeBuilder: { build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }) } as never,
	})
	const { logger, entries } = makeLogger()
	const trace = input.trace ?? []
	const timeline = input.timeline ?? []
	const summarizerCalls: Msg[][] = []
	const summaryText = input.summaryText ?? "C5-COMPACTED-SUMMARY-OF-CANONICAL-PREFIX"
	const compact = vi.fn(async (context: { messages: Msg[] }) => {
		summarizerCalls.push([...context.messages])
		timeline.push(`summarizer#${summarizerCalls.length}`)
		return {
			messages: [{ role: "user", content: summaryText }],
			systemPrompt: SYSTEM_PROMPT,
		}
	})
	const config: Msg = {
		providerId: PROVIDER_ID,
		modelId: MODEL_ID,
		sessionId: input.sessionId,
		cwd: "/tmp/project",
		systemPrompt: SYSTEM_PROMPT,
		mode: "act",
		enableTools: true,
		enableSpawnAgent: true,
		enableAgentTeams: false,
		logger,
		modelBehaviorTraceSink: {
			isTraceEnabled: () => true,
			onCompactionDiagnostics: (observation: Msg) => trace.push({ channel: "diagnostics", ...observation }),
			onCompactionCompleted: (observation: Msg) => trace.push({ channel: "completed", ...observation }),
		},
		compaction: {
			enabled: input.compactionEnabled,
			strategy: "basic",
			compact,
		},
		providerConfig: {
			providerId: PROVIDER_ID,
			modelId: MODEL_ID,
			apiKey: "test-key",
			baseUrl: BASE_URL,
			fetch: input.transport.fetchImpl,
			maxInputTokens: input.maxInputTokens,
			modelInfo: { id: MODEL_ID, maxInputTokens: input.maxInputTokens },
		},
	}
	return {
		host,
		backend,
		config,
		transport: input.transport,
		logs: entries,
		trace,
		timeline,
		summarizerCalls,
		sidecarPath: join(input.sessionsDir, input.sessionId, `${input.sessionId}.compaction.json`),
		sessionId: input.sessionId,
	}
}

export function startInputFor(config: Msg, extra: Msg) {
	const split = splitCoreSessionConfig(config as never)
	return { ...split, ...extra } as unknown as StartSessionInput
}

export function sha256(text: string): string {
	return createHash("sha256").update(text).digest("hex")
}

export function readSidecar(path: string): { state: SessionCompactionState; bytes: string; sha256: string } {
	const bytes = readFileSync(path, "utf8")
	const state = parseSessionCompactionState(JSON.parse(bytes))
	if (!state) throw new Error("sidecar did not parse as SessionCompactionState")
	return { state, bytes, sha256: sha256(bytes) }
}

export function wireTextView(message: Msg): string {
	if (typeof message.content === "string") return message.content
	if (Array.isArray(message.content)) {
		return message.content
			.map((part: Msg) => (typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""))
			.join("")
	}
	return ""
}

export function wireToolCalls(message: Msg): Array<{ id: string; name: string }> {
	const calls = message.tool_calls
	if (!Array.isArray(calls)) return []
	return calls.map((call: Msg) => ({ id: String(call.id), name: String(call.function?.name) }))
}

export function occurrences(haystack: string, needle: string): number {
	let count = 0
	let from = 0
	for (;;) {
		const idx = haystack.indexOf(needle, from)
		if (idx === -1) return count
		count += 1
		from = idx + needle.length
	}
}

/** Structural typed projection of a captured wire request. */
export function typedProjection(messages: Msg[]): Array<Record<string, unknown>> {
	return messages.map((message) => {
		const out: Record<string, unknown> = { role: message.role }
		const text = wireTextView(message)
		if (text.length > 0) out.content = text
		if (Array.isArray(message.tool_calls)) out.tool_calls = wireToolCalls(message)
		if (typeof message.tool_call_id === "string") out.tool_call_id = message.tool_call_id
		if (typeof message.name === "string") out.name = message.name
		return out
	})
}

/**
 * The provider-only normalization of a persisted durable message: the
 * `<user_input mode="...">...</user_input>` display wrapper the durable
 * transcript carries is unwrapped for the provider text part.
 */
export function unwrapUserInput(text: string): string {
	const match = /^<user_input[^>]*>([\s\S]*)<\/user_input>$/.exec(text)
	return match ? match[1] : text
}

/** Expected wire projection of ONE persisted canonical tail message. */
export function wireProjectionOfPersisted(message: Msg): Array<Record<string, unknown>> {
	const content = message.content
	if (typeof content === "string") return [{ role: message.role, content: unwrapUserInput(content) }]
	if (!Array.isArray(content)) return []
	const out: Array<Record<string, unknown>> = []
	const textParts: string[] = []
	for (const part of content as Msg[]) {
		if (part?.type === "tool_result") {
			if (textParts.length > 0) {
				out.push({ role: message.role, content: textParts.join("") })
				textParts.length = 0
			}
			out.push({
				role: "tool",
				tool_call_id: String(part.tool_use_id),
				content: String(part.content ?? ""),
			})
		} else if (part?.type === "text" && typeof part.text === "string") {
			textParts.push(unwrapUserInput(part.text))
		}
	}
	if (textParts.length > 0) out.push({ role: message.role, content: textParts.join("") })
	return out
}

// ------------------------------------------- canonical conservation helpers

/**
 * INDEPENDENT canonical view of a persisted message.
 *
 * Mirrors what the durable record contains (role, content and durable
 * metadata/model/metrics identity) while deliberately EXCLUDING the volatile
 * transport envelope (`id`, `ts`) that the message codec regenerates on a
 * restore round-trip (C2 correspondence). Occurrence order and cardinality
 * are never collapsed.
 */
export function canonicalView(message: Msg): Record<string, unknown> {
	return {
		role: message.role ?? null,
		content: message.content ?? null,
		agent: message.agent ?? null,
		sessionId: message.sessionId ?? null,
		metadata: message.metadata ?? null,
		modelInfo: message.modelInfo ?? null,
		metrics: message.metrics ?? null,
	}
}

export function canonicalViews(messages: Msg[], count?: number): Array<Record<string, unknown>> {
	return messages.slice(0, count ?? messages.length).map(canonicalView)
}

/** Ordered, occurrence-sensitive canonical prefix conservation predicate. */
export function canonicalPrefixConserved(before: Msg[], after: Msg[], count = before.length): boolean {
	if (count > before.length || count > after.length) return false
	return JSON.stringify(canonicalViews(before, count)) === JSON.stringify(canonicalViews(after, count))
}

/**
 * Exact authorized-append predicate: unchanged ordered canonical prefix,
 * exact expected appended canonical messages (role, content, durable fields),
 * and exact expected occurrence counts in the appended region.
 */
export function authorizedAppendMatches(
	before: Msg[],
	after: Msg[],
	expectedAppend: Msg[],
	expectedOccurrences: Record<string, number>,
): boolean {
	if (after.length !== before.length + expectedAppend.length) return false
	if (!canonicalPrefixConserved(before, after, before.length)) return false
	const appendedViews = canonicalViews(after.slice(before.length))
	if (JSON.stringify(appendedViews) !== JSON.stringify(expectedAppend.map(canonicalView))) return false
	const serialized = JSON.stringify(appendedViews)
	for (const [needle, expected] of Object.entries(expectedOccurrences)) {
		if (occurrences(serialized, needle) !== expected) return false
	}
	return true
}

export async function waitFor(predicate: () => boolean, label: string): Promise<void> {
	for (let i = 0; i < 4000; i += 1) {
		if (predicate()) return
		await new Promise((resolve) => setTimeout(resolve, 1))
	}
	throw new Error(`timed out waiting for ${label}`)
}

export function createRootManager(prefix: string) {
	const roots: string[] = []
	const originalHookLogPath = process.env.CLINE_HOOKS_LOG_PATH
	const originalClineDir = process.env.CLINE_DIR
	const envRoot = mkdtempSync(join(tmpdir(), `ccc01c5-${prefix}-env-`))
	roots.push(envRoot)
	process.env.CLINE_HOOKS_LOG_PATH = join(envRoot, "hooks.jsonl")
	process.env.CLINE_DIR = join(envRoot, ".cline")
	return {
		newRoot(tag: string): string {
			const root = mkdtempSync(join(tmpdir(), `ccc01c5-${prefix}-${tag}-`))
			roots.push(root)
			return root
		},
		cleanup(): void {
			if (originalHookLogPath === undefined) delete process.env.CLINE_HOOKS_LOG_PATH
			else process.env.CLINE_HOOKS_LOG_PATH = originalHookLogPath
			if (originalClineDir === undefined) delete process.env.CLINE_DIR
			else process.env.CLINE_DIR = originalClineDir
			while (roots.length > 0) {
				rmSync(roots.pop() as string, { recursive: true, force: true })
			}
		},
	}
}

export async function makeSuccessor(input: {
	root: string
	sessionId: string
	distinctId: string
	maxInputTokens: number
	summaryText: string
	compactionEnabled?: boolean
	trace?: Msg[]
	timeline?: string[]
	backend?: FileSessionService
}) {
	const transport = makeTransport(input.timeline)
	const successor = makeHarness({
		sessionsDir: input.root,
		sessionId: input.sessionId,
		distinctId: input.distinctId,
		transport,
		maxInputTokens: input.maxInputTokens,
		compactionEnabled: input.compactionEnabled ?? true,
		summaryText: input.summaryText,
		backend: input.backend,
		trace: input.trace,
		timeline: input.timeline,
	})
	const loader = new SdkSessionHistoryLoader()
	const reader = { readMessages: (id: string) => successor.host.readSessionMessages(id) } as never
	const reloaded = (await loader.loadInitialMessages(reader, input.sessionId)) as unknown as Msg[]
	const diskBefore = (await successor.host.readSessionMessages(input.sessionId)) as Msg[]
	return { successor, transport, reloaded, diskBefore }
}

export type InstalledBase = {
	installed: { state: SessionCompactionState; bytes: string; sha256: string }
	canonical: Msg[]
	primary: Harness
}

/** Installs a real committed sidecar over a canonical prefix that contains
 * a valid split parallel tool pair, then appends a deterministic tail
 * through the REAL runtime turn append path. */
export async function installCompactedWithTail(input: {
	root: string
	sessionId: string
	distinctId: string
	primarySummary: string
	maxInputTokens?: number
	prefixTag: string
	answer2?: string
	backend?: FileSessionService
	trace?: Msg[]
	timeline?: string[]
}): Promise<InstalledBase> {
	const transport = makeTransport(input.timeline)
	const primary = makeHarness({
		sessionsDir: input.root,
		sessionId: input.sessionId,
		distinctId: input.distinctId,
		transport,
		maxInputTokens: input.maxInputTokens ?? 1500,
		compactionEnabled: true,
		summaryText: input.primarySummary,
		backend: input.backend,
		trace: input.trace,
		timeline: input.timeline,
	})
	const filler: Msg[] = []
	for (let i = 0; i < 10; i += 1) {
		filler.push(userText(`${input.prefixTag}-USER-${i} ${"x".repeat(400)}`, `u${i}`))
		filler.push(assistantText(`${input.prefixTag}-ASSISTANT-${i} ${"y".repeat(400)}`, `a${i}`))
	}
	const canonical: Msg[] = [
		...filler,
		assistantWithToolUses(["call_p1", "call_p2"]),
		toolResultUser("call_p1", `${input.prefixTag}-RESULT-ONE ` + "z".repeat(300)),
		toolResultUser("call_p2", `${input.prefixTag}-RESULT-TWO ` + "w".repeat(300)),
		assistantText(`${input.prefixTag}-AFTER-TOOLS`, "a_after_tools"),
	]
	transport.setResponder(() => okResponse(`${input.prefixTag}-ANSWER-1`, 360))
	await primary.host.startSession(startInputFor(primary.config, { initialMessages: canonical, interactive: true }))
	const firstTurn = await primary.host.runTurn({ sessionId: input.sessionId, prompt: `${input.prefixTag}-FIRST-PROMPT` })
	expect(firstTurn?.finishReason).toBe("completed")
	expect(primary.summarizerCalls.length).toBe(1)
	const installed = readSidecar(primary.sidecarPath)
	expect(installed.state.source_message_count).toBe(canonical.length + 1)
	transport.setResponder(() => okResponse(input.answer2 ?? `${input.prefixTag}-ANSWER-2`, 120))
	const secondTurn = await primary.host.runTurn({ sessionId: input.sessionId, prompt: `${input.prefixTag}-SECOND-PROMPT` })
	expect(secondTurn?.finishReason).toBe("completed")
	return { installed, canonical, primary }
}
