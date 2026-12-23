/**
 * ACT-CLINEMM-CCC-01-C4-SUCCESSOR-DISPATCH-AND-CONSERVATION-CLOSURE-01 — W1 (G1 corrected).
 *
 * The C3 G1 witness asserted only summarizer cardinality across the
 * cancel->resume boundary. It never proved that the FRESH successor
 * activation actually DISPATCHED a request, nor what that request contained.
 * This witness closes that gap on the REAL production chain over a disposable
 * disk root:
 *
 *   FileSessionService (real disk codec)
 *     -> LocalRuntimeHost (default real SessionRuntime -> real AgentRuntime)
 *       -> real compaction prepare-turn (real decision / estimator / sidecar
 *          commit; summarizer body = deterministic double)
 *         -> createAgentModelFromConfig -> createGateway({fetch})
 *            -> real @ai-sdk/openai-compatible adapter -> injected fetch
 *   SdkSessionHistoryLoader (real resume loader; applies the accepted C1 guard)
 *
 * SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. Only the external provider transport
 * (injected fetch) and the summarizer body are substituted; neither substitutes
 * admission, projection, preparation, durable commit or serialization.
 */
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LocalRuntimeHost as RuntimeHostUnderTest } from "../../../../sdk/packages/core/src/runtime/host/local-runtime-host"
import { type StartSessionInput, splitCoreSessionConfig } from "../../../../sdk/packages/core/src/runtime/host/runtime-host"
import {
	parseSessionCompactionState,
	projectSessionCompactionState,
	type SessionCompactionState,
} from "../../../../sdk/packages/core/src/session/models/session-compaction"
import { FileSessionService } from "../../../../sdk/packages/core/src/session/services/file-session-service"
import { SdkSessionHistoryLoader } from "./sdk-session-history-loader"

type Msg = Record<string, any>
const BASE_URL = "http://fake.local/v1"
const PROVIDER_ID = "openai-compatible"
const MODEL_ID = "gpt-4o"
const SUMMARY_TEXT = "C4-COMPACTED-SUMMARY-OF-CANONICAL-PREFIX"
const METRICS = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 }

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
function assistantWithToolUses(ids: string[], name = "run_commands"): Msg {
	return {
		role: "assistant",
		content: ids.map((id) => ({ type: "tool_use", id, name, input: { commands: ["pwd"] } })),
		id: `msg_toolcall_${ids.join("_")}`,
		modelInfo: { id: MODEL_ID, provider: PROVIDER_ID },
		metrics: { ...METRICS },
	}
}
function toolResultUser(toolUseId: string, text: string, name?: string): Msg {
	return {
		role: "user",
		content: [{ type: "tool_result", tool_use_id: toolUseId, ...(name ? { name } : {}), content: text }],
		id: `msg_toolresult_${toolUseId}`,
	}
}

// ---------------------------------------------------------------- transport

type TransportCall = {
	index: number
	url: string
	body: Msg
	messages: Msg[]
	signal: AbortSignal | undefined
}

type Responder = (call: TransportCall) => Response | Promise<Response>

function chunk(delta: unknown, finish: string | null = null): string {
	return `data: ${JSON.stringify({
		id: "cmpl-ccc01c4",
		object: "chat.completion.chunk",
		created: 1,
		model: MODEL_ID,
		choices: [{ index: 0, delta, finish_reason: finish }],
	})}\n\n`
}

function textSse(text: string, promptTokens?: number): string {
	const parts = [chunk({ role: "assistant", content: text }), chunk({}, "stop")]
	if (typeof promptTokens === "number") {
		parts.push(
			`data: ${JSON.stringify({
				id: "cmpl-ccc01c4",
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

function makeTransport() {
	const calls: TransportCall[] = []
	let responder: Responder = () =>
		new Response(textSse("SYNTHETIC ASSISTANT ANSWER"), {
			headers: { "content-type": "text/event-stream" },
		})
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

type Transport = ReturnType<typeof makeTransport>

// ------------------------------------------------------------------- logger

type LogEntry = { message: string; meta: Msg | undefined }
function makeLogger() {
	const entries: LogEntry[] = []
	const record = (message: string, meta?: unknown) => {
		entries.push({ message, meta: meta as Msg | undefined })
	}
	const logger = { debug: record, log: record, warn: record, error: record }
	return { logger, entries }
}

// ------------------------------------------------------------------ harness

type Harness = {
	host: RuntimeHostUnderTest
	config: Msg
	transport: Transport
	logs: LogEntry[]
	summarizerCalls: Msg[][]
	sidecarPath: string
	sessionId: string
}

function compactionDiagnostics(logs: LogEntry[]): Msg[] {
	return logs.filter((entry) => entry.message === "Context compaction diagnostics").map((entry) => entry.meta ?? {})
}

function makeHarness(input: {
	sessionsDir: string
	sessionId: string
	distinctId: string
	transport: Transport
	maxInputTokens: number
	compactionEnabled: boolean
}): Harness {
	const backend = new FileSessionService(input.sessionsDir)
	const host = new RuntimeHostUnderTest({
		distinctId: input.distinctId,
		sessionService: backend,
		runtimeBuilder: { build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }) } as never,
	})
	const { logger, entries } = makeLogger()
	const summarizerCalls: Msg[][] = []
	const compact = vi.fn(async (context: { messages: Msg[] }) => {
		summarizerCalls.push([...context.messages])
		return {
			messages: [{ role: "user", content: SUMMARY_TEXT }],
			systemPrompt: "You are a test agent",
		}
	})
	const config: Msg = {
		providerId: PROVIDER_ID,
		modelId: MODEL_ID,
		sessionId: input.sessionId,
		cwd: "/tmp/project",
		systemPrompt: "You are a test agent",
		mode: "act",
		enableTools: true,
		enableSpawnAgent: true,
		enableAgentTeams: false,
		logger,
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
		config,
		transport: input.transport,
		logs: entries,
		summarizerCalls,
		sidecarPath: join(input.sessionsDir, input.sessionId, `${input.sessionId}.compaction.json`),
		sessionId: input.sessionId,
	}
}

function startInputFor(config: Msg, extra: Msg) {
	const split = splitCoreSessionConfig(config as never)
	return { ...split, ...extra } as unknown as StartSessionInput
}

function readSidecar(path: string): { state: SessionCompactionState; bytes: string; sha256: string } {
	const bytes = readFileSync(path, "utf8")
	const state = parseSessionCompactionState(JSON.parse(bytes))
	if (!state) throw new Error("sidecar did not parse as SessionCompactionState")
	return { state, bytes, sha256: createHash("sha256").update(bytes).digest("hex") }
}

function wireTextView(message: Msg): string {
	if (typeof message.content === "string") return message.content
	if (Array.isArray(message.content)) {
		return message.content
			.map((part: Msg) => (typeof part === "string" ? part : typeof part?.text === "string" ? part.text : ""))
			.join("")
	}
	return ""
}

function wireToolCalls(message: Msg): Array<{ id: string; name: string }> {
	const calls = message.tool_calls
	if (!Array.isArray(calls)) return []
	return calls.map((call: Msg) => ({ id: String(call.id), name: String(call.function?.name) }))
}

function occurrences(haystack: string, needle: string): number {
	let count = 0
	let from = 0
	for (;;) {
		const idx = haystack.indexOf(needle, from)
		if (idx === -1) return count
		count += 1
		from = idx + needle.length
	}
}

/** An independent, occurrence-based projection check over the dispatched wire. */
function assertWireContainsInOrder(
	messages: Msg[],
	needles: string[],
	options: { absent?: string[] } = {},
): { wireIndex: number; preview: string } {
	const previewParts: string[] = []
	let cursor = -1
	for (const needle of needles) {
		const indexes: number[] = []
		for (let i = 0; i < messages.length; i += 1) {
			const text = wireTextView(messages[i]) + JSON.stringify(messages[i].tool_calls ?? "")
			if (text.includes(needle)) indexes.push(i)
		}
		expect({ needle, count: indexes.length }).toEqual({ needle, count: 1 })
		expect(indexes[0]).toBeGreaterThan(cursor)
		cursor = indexes[0]
		previewParts.push(`${indexes[0]}:${needle.slice(0, 24)}`)
	}
	for (const absent of options.absent ?? []) {
		const serialized = JSON.stringify(messages)
		expect({ absent, occurrences: occurrences(serialized, absent) }).toEqual({ absent, occurrences: 0 })
	}
	return { wireIndex: cursor, preview: previewParts.join("|") }
}

/** Structural typed projection of a captured wire request. */
function typedProjection(messages: Msg[]): Array<Record<string, unknown>> {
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

/** The wire marker(s) a persisted tail message must contribute to the dispatch. */
function tailMarkers(message: Msg): string[] {
	const content = message.content
	if (typeof content === "string") return [content]
	if (!Array.isArray(content)) return []
	const markers: string[] = []
	for (const part of content as Msg[]) {
		if (part?.type === "tool_result") {
			markers.push(String(part.tool_use_id))
			if (typeof part.content === "string") markers.push(part.content)
		} else if (part?.type === "text" && typeof part.text === "string") {
			markers.push(part.text)
		}
	}
	return markers
}

/**
 * The provider-only normalization of a persisted durable message: the
 * `<user_input mode="...">...</user_input>` display wrapper the durable
 * transcript carries is unwrapped for the provider text part.
 */
function unwrapUserInput(text: string): string {
	const match = /^<user_input[^>]*>([\s\S]*)<\/user_input>$/.exec(text)
	return match ? match[1] : text
}

/** Expected wire projection of ONE persisted canonical tail message. */
function wireProjectionOfPersisted(message: Msg): Array<Record<string, unknown>> {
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

async function waitFor(predicate: () => boolean, label: string): Promise<void> {
	for (let i = 0; i < 2000; i += 1) {
		if (predicate()) return
		await new Promise((resolve) => setTimeout(resolve, 1))
	}
	throw new Error(`timed out waiting for ${label}`)
}

describe("ACT-CLINEMM-CCC-01-C4 G1 — exact first successor dispatch after durable compaction + cancel", () => {
	let sessionsDir = ""
	const originalHookLogPath = process.env.CLINE_HOOKS_LOG_PATH
	const originalClineDir = process.env.CLINE_DIR
	beforeEach(() => {
		sessionsDir = mkdtempSync(join(tmpdir(), "ccc01c4-g1-"))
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

	it("G1: the fresh successor activation dispatches the exact persisted compacted projection", async () => {
		const sessionId = "ccc01c4-g1-session"
		const transport = makeTransport()
		const primary = makeHarness({
			sessionsDir,
			sessionId,
			distinctId: "ccc01c4-g1",
			transport,
			maxInputTokens: 1500,
			compactionEnabled: true,
		})

		// W1a-1: canonical prefix (with a valid split parallel tool pair).
		const filler: Msg[] = []
		for (let i = 0; i < 10; i += 1) {
			filler.push(userText(`PREFIX-USER-${i} ${"x".repeat(400)}`, `u${i}`))
			filler.push(assistantText(`PREFIX-ASSISTANT-${i} ${"y".repeat(400)}`, `a${i}`))
		}
		const canonical: Msg[] = [
			...filler,
			assistantWithToolUses(["call_p1", "call_p2"]),
			toolResultUser("call_p1", "PREFIX-RESULT-ONE " + "z".repeat(300)),
			toolResultUser("call_p2", "PREFIX-RESULT-TWO " + "w".repeat(300)),
			assistantText("PREFIX-AFTER-TOOLS", "a_after_tools"),
		]

		transport.setResponder(
			() =>
				new Response(textSse("SYNTHETIC-ASSISTANT-ANSWER-1", 360), {
					headers: { "content-type": "text/event-stream" },
				}),
		)
		await primary.host.startSession(startInputFor(primary.config, { initialMessages: canonical, interactive: true }))
		const firstTurn = await primary.host.runTurn({ sessionId, prompt: "FIRST-OPERATOR-PROMPT" })
		console.log("G1 firstTurn", JSON.stringify(firstTurn?.finishReason), "dispatches", transport.getDispatchCount())
		expect(firstTurn?.finishReason).toBe("completed")
		expect(transport.getDispatchCount()).toBe(1)
		expect(primary.summarizerCalls.length).toBe(1)

		const installed = readSidecar(primary.sidecarPath)
		console.log(
			"G1 sidecar",
			JSON.stringify({
				version: installed.state.version,
				conversationId: installed.state.conversation_id,
				sourceMessageCount: installed.state.source_message_count,
				sourcePrefixHash: installed.state.source_prefix_hash,
				sourceLastMessageKey: installed.state.source_last_message_key,
				messageCount: installed.state.messages.length,
				sha256: installed.sha256,
				byteLength: installed.bytes.length,
			}),
		)
		expect(installed.state.version).toBe(1)
		expect(installed.state.conversation_id).toBe(sessionId)
		expect(installed.state.source_message_count).toBe(canonical.length + 1) // + first operator prompt
		expect(installed.state.messages.some((m) => typeof m.content === "string" && m.content.includes(SUMMARY_TEXT))).toBe(true)
		console.log("G1 primary decision diagnostics", JSON.stringify(compactionDiagnostics(primary.logs)))

		// W1a-2: a REAL post-compaction tail through actual runtime append/persist.
		transport.setResponder(
			() =>
				new Response(textSse("SYNTHETIC-ASSISTANT-ANSWER-2", 120), {
					headers: { "content-type": "text/event-stream" },
				}),
		)
		const secondTurn = await primary.host.runTurn({ sessionId, prompt: "SECOND-TURN-PROMPT" })
		expect(secondTurn?.finishReason).toBe("completed")
		expect(transport.getDispatchCount()).toBe(2)

		const diskAfterTail = (await primary.host.readSessionMessages(sessionId)) as Msg[]
		console.log(
			"G1 diskAfterTail",
			JSON.stringify(
				diskAfterTail.map((m) => ({
					role: m.role,
					marker: typeof m.content === "string" ? m.content.slice(0, 40) : "array",
					metrics: m.metrics,
				})),
			),
		)
		expect(diskAfterTail.length).toBeGreaterThan(installed.state.source_message_count)

		// W1a-3: an ACTUALLY ACTIVE turn, then production Cancel.
		let hangSignal: AbortSignal | undefined
		transport.setResponder(async (call) => {
			hangSignal = call.signal
			await new Promise<void>((resolve) => {
				if (call.signal?.aborted) return resolve()
				call.signal?.addEventListener("abort", () => resolve(), { once: true })
			})
			throw new DOMException("The operation was aborted.", "AbortError")
		})
		const abortedTurn = primary.host.runTurn({ sessionId, prompt: "THIRD-TURN-ABORTED" })
		await waitFor(() => hangSignal !== undefined, "the third turn to reach the transport")
		expect(hangSignal?.aborted).toBe(false)
		let abortError: unknown
		try {
			await primary.host.abort(sessionId, "operator cancel (G1)")
		} catch (error) {
			abortError = error
		}
		expect(abortError).toBeUndefined()
		expect(hangSignal?.aborted).toBe(true)
		const abortedOutcome = await abortedTurn
		console.log(
			"G1 abortedOutcome",
			JSON.stringify({ finishReason: abortedOutcome?.finishReason, dispatches: transport.getDispatchCount() }),
		)
		expect(transport.getDispatchCount()).toBe(3)
		expect(abortedOutcome?.finishReason).not.toBe("completed")

		// ---------------------------------------------------------------
		// W1a-4: a genuinely fresh host/backend/loader, same stable owner.
		// ---------------------------------------------------------------
		const freshTransport = makeTransport()
		freshTransport.setResponder(
			() =>
				new Response(textSse("SYNTHETIC-ASSISTANT-ANSWER-SUCCESSOR", 140), {
					headers: { "content-type": "text/event-stream" },
				}),
		)
		const fresh = makeHarness({
			sessionsDir,
			sessionId,
			distinctId: "ccc01c4-g1-successor",
			transport: freshTransport,
			maxInputTokens: 1500,
			compactionEnabled: true,
		})
		const loader = new SdkSessionHistoryLoader()
		const reader = { readMessages: (id: string) => fresh.host.readSessionMessages(id) } as never
		const reloaded = (await loader.loadInitialMessages(reader, sessionId)) as unknown as Msg[]
		expect(Array.isArray(reloaded)).toBe(true)
		const freshDiskBefore = (await fresh.host.readSessionMessages(sessionId)) as Msg[]
		expect(reloaded.length).toBe(freshDiskBefore.length)

		// committed canonical history BEFORE the successor (fresh readback)
		const sidecarBefore = readSidecar(fresh.sidecarPath)
		const boundary = sidecarBefore.state.source_message_count
		const committedBefore = freshDiskBefore
		const persistedTail = committedBefore.slice(boundary)
		console.log(
			"G1 committedBefore",
			JSON.stringify({
				total: committedBefore.length,
				boundary,
				tailRoles: persistedTail.map((m) => m.role),
				tailMarkers: persistedTail.map((m) => tailMarkers(m)),
			}),
		)
		expect(persistedTail.length).toBeGreaterThan(0)

		// fresh readback still projects the installed state (projection semantics)
		const projectedAtBoundary = projectSessionCompactionState(sidecarBefore.state, committedBefore as never)
		expect(projectedAtBoundary).toBeDefined()
		expect(sidecarBefore.sha256).toBe(installed.sha256)

		// W1b: snapshot the causal boundary before the successor activation.
		const dispatchBefore = freshTransport.getDispatchCount()
		const summarizerBefore = fresh.summarizerCalls.length
		const sidecarBytesBefore = sidecarBefore.bytes
		const sourceKeyBefore = sidecarBefore.state.source_prefix_hash

		// The production new-instruction continuation route: startSession with the
		// persisted history AND the new instruction (isContinuationStart). It
		// executes exactly one turn; no second runTurn is issued.
		const successorStart = await fresh.host.startSession(
			startInputFor(fresh.config, {
				initialMessages: reloaded,
				prompt: "NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL",
				interactive: true,
			}),
		)
		console.log("G1 successorStart", JSON.stringify({ finishReason: successorStart.result?.finishReason }))

		// The FRESH successor activation dispatched.
		expect(freshTransport.getDispatchCount()).toBe(dispatchBefore + 1)
		const successorCall = freshTransport.calls[dispatchBefore]
		expect(successorCall.index).toBe(dispatchBefore)
		expect(successorCall.url.startsWith(BASE_URL)).toBe(true)

		const wire = successorCall.messages
		const projection = typedProjection(wire)
		console.log("G1 successor typed projection", JSON.stringify(projection, null, 1))
		console.log("G1 successor decision diagnostics", JSON.stringify(compactionDiagnostics(fresh.logs)))

		// EXACT typed successor projection. The expected list is derived from the
		// FRESH persisted tail read back from disk (after the boundary the
		// sidecar records) plus exactly one new instruction. Provider-only
		// normalization is declared: the durable `<user_input mode="...">...`
		// display wrapper is unwrapped for the user text part.
		const expectedProjection: Array<Record<string, unknown>> = [
			{ role: "system", content: "You are a test agent" },
			{ role: "user", content: SUMMARY_TEXT },
			...persistedTail.flatMap((message) => wireProjectionOfPersisted(message)),
			{ role: "user", content: "NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL" },
		]
		expect(projection).toEqual(expectedProjection)
		console.log("G1 exact expected projection matched", JSON.stringify({ wireMessages: projection.length }))

		// no summarized canonical original (including split result ids) replays
		for (const absent of [
			"PREFIX-USER-0",
			"PREFIX-ASSISTANT-0",
			"PREFIX-RESULT-ONE",
			"PREFIX-RESULT-TWO",
			"call_p1",
			"call_p2",
			"FIRST-OPERATOR-PROMPT",
		]) {
			expect({ absent, occurrences: occurrences(JSON.stringify(wire), absent) }).toEqual({ absent, occurrences: 0 })
		}

		// no duplicate new instruction: exactly one occurrence on the wire
		expect(occurrences(JSON.stringify(wire), "NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL")).toBe(1)

		// conservation: sidecar unchanged (bytes, key, owner, boundary), summarizer unchanged
		const sidecarAfter = readSidecar(fresh.sidecarPath)
		expect(sidecarAfter.sha256).toBe(sidecarBefore.sha256)
		expect(sidecarAfter.bytes).toBe(sidecarBytesBefore)
		expect(sidecarAfter.state.source_prefix_hash).toBe(sourceKeyBefore)
		expect(sidecarAfter.state.source_message_count).toBe(boundary)
		expect(sidecarAfter.state.conversation_id).toBe(sessionId)
		expect(fresh.summarizerCalls.length).toBe(summarizerBefore)

		// canonical history conserved except the authorized append (new instruction + response)
		const diskAfterSuccessor = (await fresh.host.readSessionMessages(sessionId)) as Msg[]
		const beforeMarkers = committedBefore.map((m) => JSON.stringify(m.content))
		const afterMarkers = diskAfterSuccessor.map((m) => JSON.stringify(m.content))
		expect(afterMarkers.slice(0, beforeMarkers.length)).toEqual(beforeMarkers)
		console.log(
			"G1 diskAfterSuccessor appended",
			JSON.stringify(
				diskAfterSuccessor.slice(beforeMarkers.length).map((m) => ({
					role: m.role,
					marker: typeof m.content === "string" ? m.content.slice(0, 60) : "array",
				})),
			),
		)

		// P/W/T/D provenance from the REAL decision diagnostics
		const decisionLogs = compactionDiagnostics(fresh.logs)
		const primaryLogs = compactionDiagnostics(primary.logs)
		const summarizeDecision = (d: Msg) => ({
			W: d.requestInputTokens,
			T: d.requestTriggerTokens,
			maxInputTokens: d.maxInputTokens,
			rawMaxInputTokens: d.rawMaxInputTokens,
			P: d.actualPreviousInputTokens,
			underestimateFactor: d.underestimateFactor,
			shouldCompact: d.shouldCompact,
			mode: d.mode,
		})
		console.log(
			"G1 decisions",
			JSON.stringify({
				primary: primaryLogs.map(summarizeDecision),
				successor: decisionLogs.map(summarizeDecision),
			}),
		)
		expect(decisionLogs.length).toBeGreaterThanOrEqual(1)
		expect(decisionLogs.at(-1)?.shouldCompact).toBe(false)
	})

	// ------------------------------------------------------------------
	// W1c — WITNESS SENSITIVITY (bounded, test-only negative controls).
	// Each control shows the corrected witness predicate REJECTS a fixture
	// input that violates it. No production defect is asserted here.
	// ------------------------------------------------------------------
	it("G1-SENSITIVITY: the successor-dispatch and exact-projection predicates reject violated inputs", () => {
		const successorDispatched = (before: number, after: number) => after === before + 1

		// (a) an omitted successor activation cannot satisfy the dispatch predicate
		expect(successorDispatched(1, 1)).toBe(false)
		expect(successorDispatched(0, 0)).toBe(false)
		expect(successorDispatched(1, 2)).toBe(true)

		// (b) the INITIAL request (system + summary with no tail) cannot satisfy
		//     the exact successor projection
		const expectedSuccessorProjection = [
			{ role: "system", content: "You are a test agent" },
			{ role: "user", content: SUMMARY_TEXT },
			{ role: "assistant", content: "SYNTHETIC-ASSISTANT-ANSWER-1" },
			{ role: "user", content: "SECOND-TURN-PROMPT" },
			{ role: "assistant", content: "SYNTHETIC-ASSISTANT-ANSWER-2" },
			{ role: "user", content: "THIRD-TURN-ABORTED" },
			{ role: "user", content: "NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL" },
		]
		const initialRequestProjection = [
			{ role: "system", content: "You are a test agent" },
			{ role: "user", content: SUMMARY_TEXT },
		]
		expect(initialRequestProjection).not.toEqual(expectedSuccessorProjection)

		// (c) removing a required tail occurrence violates the exact projection
		const missingTail = expectedSuccessorProjection.filter((m) => m.content !== "SYNTHETIC-ASSISTANT-ANSWER-2")
		expect(missingTail).not.toEqual(expectedSuccessorProjection)

		// (d) duplicating the new instruction violates the exact projection
		const duplicatedInstruction = [
			...expectedSuccessorProjection.slice(0, -1),
			{ role: "user", content: "NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL" },
			{ role: "user", content: "NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL" },
		]
		expect(duplicatedInstruction).not.toEqual(expectedSuccessorProjection)
		expect(occurrences(JSON.stringify(duplicatedInstruction), "NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL")).toBe(2)

		// (e) changed sidecar bytes violate conservation
		const conserved = (beforeSha: string, afterSha: string, beforeBytes: string, afterBytes: string) =>
			beforeSha === afterSha && beforeBytes === afterBytes
		expect(conserved("sha-a", "sha-a", "bytes", "bytes")).toBe(true)
		expect(conserved("sha-a", "sha-b", "bytes", "bytes")).toBe(false)
		expect(conserved("sha-a", "sha-a", "bytes", "bytes+")).toBe(false)

		// (f) changing ONE observed fixture input (a tail value) is detected:
		//     a real assertion failure is raised by Vitest, not a parse error
		const mutatedExpected = expectedSuccessorProjection.map((m) =>
			m.content === "SECOND-TURN-PROMPT" ? { ...m, content: "SECOND-TURN-PROMPT-MUTATED" } : m,
		)
		let failure: unknown
		try {
			expect(mutatedExpected).toEqual(expectedSuccessorProjection)
		} catch (error) {
			failure = error
		}
		expect(failure).toBeInstanceOf(Error)
		expect(String((failure as Error).message)).toContain("to deeply equal")
		console.log(
			"G1-SENSITIVITY controls",
			JSON.stringify({
				omittedDispatchRejected: true,
				initialRequestRejected: true,
				missingTailRejected: true,
				duplicatedInstructionRejected: true,
				changedSidecarRejected: true,
				mutatedFixtureInputAssertionFailure: true,
			}),
		)
	})

	// ------------------------------------------------------------------
	// W3 — SELECTED WIRE ASSOCIATION (extends the accepted C3 G1-WIRE case).
	// ------------------------------------------------------------------
	it("G1-WIRE: a valid split parallel tool-result span is serialized with exact call-ID-to-result-content mapping", async () => {
		const sessionId = "ccc01c4-wire-session"
		const transport = makeTransport()
		transport.setResponder(
			() =>
				new Response(textSse("WIRE-ASSISTANT-ANSWER", 90), {
					headers: { "content-type": "text/event-stream" },
				}),
		)
		const wireHarness = makeHarness({
			sessionsDir,
			sessionId,
			distinctId: "ccc01c4-wire",
			transport,
			maxInputTokens: 200000,
			compactionEnabled: false,
		})
		const history: Msg[] = [
			userText("WIRE-START-INPUT", "wire_w0"),
			assistantWithToolUses(["call_w1", "call_w2"]),
			toolResultUser("call_w1", "WIRE-RESULT-ONE", "run_commands"),
			toolResultUser("call_w2", "WIRE-RESULT-TWO"),
			assistantText("WIRE-AFTER-TOOLS", "wire_a1"),
		]
		await wireHarness.host.startSession(startInputFor(wireHarness.config, { initialMessages: history, interactive: true }))
		await wireHarness.host.runTurn({ sessionId, prompt: "WIRE-ASSOCIATION-MARKER" })
		expect(transport.getDispatchCount()).toBe(1)
		const wire = transport.calls[0].messages
		console.log("G1-WIRE raw wire", JSON.stringify(wire))

		const assistantCalls = wire.filter((m) => Array.isArray(m.tool_calls))
		expect(assistantCalls.length).toBe(1)
		expect(wireToolCalls(assistantCalls[0])).toEqual([
			{ id: "call_w1", name: "run_commands" },
			{ id: "call_w2", name: "run_commands" },
		])
		const toolMessages = wire.filter((m) => m.role === "tool")
		expect(toolMessages.length).toBe(2)
		expect(toolMessages.map((m) => m.tool_call_id)).toEqual(["call_w1", "call_w2"])
		// EXACT mapping: each tool message carries ITS OWN result payload, once
		for (const [toolId, own, foreign] of [
			["call_w1", "WIRE-RESULT-ONE", "WIRE-RESULT-TWO"],
			["call_w2", "WIRE-RESULT-TWO", "WIRE-RESULT-ONE"],
		]) {
			const message = toolMessages.find((m) => m.tool_call_id === toolId)
			expect(message).toBeDefined()
			const text = wireTextView(message as Msg)
			expect({ toolId, own: occurrences(text, own) }).toEqual({ toolId, own: 1 })
			expect({ toolId, foreign: occurrences(text, foreign) }).toEqual({ toolId, foreign: 0 })
		}
		// order: the tool messages follow the assistant tool_calls and the final
		// marker is last
		const assistantCallIndex = wire.indexOf(assistantCalls[0])
		const toolIndexes = toolMessages.map((m) => wire.indexOf(m))
		expect(toolIndexes[0]).toBeGreaterThan(assistantCallIndex)
		expect(toolIndexes[1]).toBeGreaterThan(toolIndexes[0])
		// NAME NUANCE (observed, declared): the durable history carries a
		// prepopulated `name` on call_w1 only. The selected openai-compatible
		// adapter normalizes BOTH tool messages to `{role, tool_call_id, content}`
		// and does NOT project a `name` field on the wire. This is a
		// provider-only normalization; the durable identity is tool_call_id.
		expect(toolMessages.map((m) => ({ id: m.tool_call_id, name: m.name ?? null }))).toEqual([
			{ id: "call_w1", name: null },
			{ id: "call_w2", name: null },
		])
		const durableResults = history.filter((m) => Array.isArray(m.content) && m.content[0]?.type === "tool_result")
		expect(durableResults.map((m) => ({ id: m.content[0].tool_use_id, name: m.content[0].name ?? null }))).toEqual([
			{ id: "call_w1", name: "run_commands" },
			{ id: "call_w2", name: null },
		])
	})

	// ------------------------------------------------------------------
	// G2 — two successive Cancel->Resume cycles (prompt-free AND
	// new-instruction paths): one committed boundary, exact first successor
	// dispatches, cumulative tail exactly once.
	// ------------------------------------------------------------------
	it("G2: two successive cancel->resume cycles reuse one committed boundary and dispatch the cumulative tail exactly once", async () => {
		const sessionId = "ccc01c4-g2-session"
		const transport = makeTransport()
		const primary = makeHarness({
			sessionsDir,
			sessionId,
			distinctId: "ccc01c4-g2",
			transport,
			maxInputTokens: 1500,
			compactionEnabled: true,
		})
		const canonical: Msg[] = []
		for (let i = 0; i < 10; i += 1) {
			canonical.push(userText(`G2-PREFIX-USER-${i} ${"x".repeat(400)}`, `g2u${i}`))
			canonical.push(assistantText(`G2-PREFIX-ASSISTANT-${i} ${"y".repeat(400)}`, `g2a${i}`))
		}
		canonical.push(
			assistantWithToolUses(["call_g1", "call_g2"]),
			toolResultUser("call_g1", "G2-PREFIX-RESULT-ONE"),
			toolResultUser("call_g2", "G2-PREFIX-RESULT-TWO"),
			assistantText("G2-PREFIX-AFTER-TOOLS", "g2a_after"),
		)
		transport.setResponder(
			() => new Response(textSse("G2-ANSWER-1", 300), { headers: { "content-type": "text/event-stream" } }),
		)
		await primary.host.startSession(startInputFor(primary.config, { initialMessages: canonical, interactive: true }))
		const turn1 = await primary.host.runTurn({ sessionId, prompt: "G2-FIRST-PROMPT" })
		expect(turn1?.finishReason).toBe("completed")
		expect(primary.summarizerCalls.length).toBe(1)
		const installed = readSidecar(primary.sidecarPath)
		const boundary = installed.state.source_message_count
		expect(boundary).toBe(canonical.length + 1)

		transport.setResponder(
			() => new Response(textSse("G2-ANSWER-2", 110), { headers: { "content-type": "text/event-stream" } }),
		)
		await primary.host.runTurn({ sessionId, prompt: "G2-SECOND-PROMPT" })

		let hangSignal: AbortSignal | undefined
		transport.setResponder(async (call) => {
			hangSignal = call.signal
			await new Promise<void>((resolve) => {
				if (call.signal?.aborted) return resolve()
				call.signal?.addEventListener("abort", () => resolve(), { once: true })
			})
			throw new DOMException("The operation was aborted.", "AbortError")
		})
		const cancelled1 = primary.host.runTurn({ sessionId, prompt: "G2-THIRD-ABORTED" })
		await waitFor(() => hangSignal !== undefined, "G2 cancel 1 to reach the transport")
		await primary.host.abort(sessionId, "G2 cancel 1")
		expect(hangSignal?.aborted).toBe(true)
		expect((await cancelled1)?.finishReason).not.toBe("completed")

		// ---- CYCLE 1: PROMPT-FREE read-only resume, then runTurn ----------
		const transport2 = makeTransport()
		transport2.setResponder(
			() => new Response(textSse("G2-SUCCESSOR-ANSWER-1", 130), { headers: { "content-type": "text/event-stream" } }),
		)
		const successor1 = makeHarness({
			sessionsDir,
			sessionId,
			distinctId: "ccc01c4-g2-successor1",
			transport: transport2,
			maxInputTokens: 1500,
			compactionEnabled: true,
		})
		const loader = new SdkSessionHistoryLoader()
		const reader = { readMessages: (id: string) => successor1.host.readSessionMessages(id) } as never
		const reloaded1 = (await loader.loadInitialMessages(reader, sessionId)) as unknown as Msg[]
		const diskBefore1 = (await successor1.host.readSessionMessages(sessionId)) as Msg[]
		const tail1 = diskBefore1.slice(boundary)
		expect(tail1.length).toBeGreaterThan(0)
		const sidecarBefore1 = readSidecar(successor1.sidecarPath)
		expect(sidecarBefore1.sha256).toBe(installed.sha256)

		await successor1.host.startSession(startInputFor(successor1.config, { initialMessages: reloaded1, interactive: true }))
		expect(transport2.getDispatchCount()).toBe(0)

		const cycle1Turn = await successor1.host.runTurn({ sessionId, prompt: "G2-INSTRUCTION-CYCLE-1" })
		expect(cycle1Turn?.finishReason).toBe("completed")
		expect(transport2.getDispatchCount()).toBe(1)
		expect(successor1.summarizerCalls.length).toBe(0)
		const call1 = transport2.calls[0]
		expect(typedProjection(call1.messages)).toEqual([
			{ role: "system", content: "You are a test agent" },
			{ role: "user", content: SUMMARY_TEXT },
			...tail1.flatMap((m) => wireProjectionOfPersisted(m)),
			{ role: "user", content: "G2-INSTRUCTION-CYCLE-1" },
		])
		const sidecarAfter1 = readSidecar(successor1.sidecarPath)
		expect(sidecarAfter1.sha256).toBe(sidecarBefore1.sha256)
		expect(sidecarAfter1.state.source_message_count).toBe(boundary)
		console.log(
			"G2 cycle1",
			JSON.stringify({
				dispatchCount: transport2.getDispatchCount(),
				wireMessages: typedProjection(call1.messages).length,
				tailLen: tail1.length,
			}),
		)

		// ---- cancel 2 (active turn) ---------------------------------------
		let hangSignal2: AbortSignal | undefined
		transport2.setResponder(async (call) => {
			hangSignal2 = call.signal
			await new Promise<void>((resolve) => {
				if (call.signal?.aborted) return resolve()
				call.signal?.addEventListener("abort", () => resolve(), { once: true })
			})
			throw new DOMException("The operation was aborted.", "AbortError")
		})
		const cancelled2 = successor1.host.runTurn({ sessionId, prompt: "G2-FOURTH-ABORTED" })
		await waitFor(() => hangSignal2 !== undefined, "G2 cancel 2 to reach the transport")
		await successor1.host.abort(sessionId, "G2 cancel 2")
		expect(hangSignal2?.aborted).toBe(true)
		expect((await cancelled2)?.finishReason).not.toBe("completed")

		// ---- CYCLE 2: NEW-INSTRUCTION continuation ------------------------
		const transport3 = makeTransport()
		transport3.setResponder(
			() => new Response(textSse("G2-SUCCESSOR-ANSWER-2", 150), { headers: { "content-type": "text/event-stream" } }),
		)
		const successor2 = makeHarness({
			sessionsDir,
			sessionId,
			distinctId: "ccc01c4-g2-successor2",
			transport: transport3,
			maxInputTokens: 1500,
			compactionEnabled: true,
		})
		const reader2 = { readMessages: (id: string) => successor2.host.readSessionMessages(id) } as never
		const reloaded2 = (await loader.loadInitialMessages(reader2, sessionId)) as unknown as Msg[]
		const diskBefore2 = (await successor2.host.readSessionMessages(sessionId)) as Msg[]
		const tail2 = diskBefore2.slice(boundary)
		const sidecarBefore2 = readSidecar(successor2.sidecarPath)
		expect(sidecarBefore2.sha256).toBe(installed.sha256)
		expect(tail2.length).toBeGreaterThan(tail1.length)

		const cycle2Start = await successor2.host.startSession(
			startInputFor(successor2.config, {
				initialMessages: reloaded2,
				prompt: "G2-INSTRUCTION-CYCLE-2",
				interactive: true,
			}),
		)
		expect(cycle2Start.result?.finishReason).toBe("completed")
		expect(transport3.getDispatchCount()).toBe(1)
		expect(successor2.summarizerCalls.length).toBe(0)
		const call2 = transport3.calls[0]
		expect(typedProjection(call2.messages)).toEqual([
			{ role: "system", content: "You are a test agent" },
			{ role: "user", content: SUMMARY_TEXT },
			...tail2.flatMap((m) => wireProjectionOfPersisted(m)),
			{ role: "user", content: "G2-INSTRUCTION-CYCLE-2" },
		])
		// cumulative tail exactly once each (declared provider normalization:
		// the `<user_input>` display wrapper is unwrapped on the wire)
		const serialized2 = JSON.stringify(call2.messages)
		for (const message of tail2) {
			for (const projected of wireProjectionOfPersisted(message)) {
				const marker = String(projected.content ?? "")
				if (marker.length < 8) continue
				expect({ marker, occurrences: occurrences(serialized2, marker) }).toEqual({ marker, occurrences: 1 })
			}
		}
		const sidecarAfter2 = readSidecar(successor2.sidecarPath)
		expect(sidecarAfter2.sha256).toBe(installed.sha256)
		expect(sidecarAfter2.state.source_message_count).toBe(boundary)
		expect(sidecarAfter2.state.source_prefix_hash).toBe(installed.state.source_prefix_hash)
		console.log(
			"G2 cycle2",
			JSON.stringify({
				dispatchCount: transport3.getDispatchCount(),
				wireMessages: typedProjection(call2.messages).length,
				tailLen: tail2.length,
			}),
		)
	})

	// ------------------------------------------------------------------
	// G3 — a valid adopted projection that genuinely exceeds the effective
	// trigger must RE-COMPACT through the production decision, summarizer and
	// durable installation (not a fake callback / disabled guard).
	// ------------------------------------------------------------------
	it("G3: an adopted projection above the effective trigger re-compacts through the real decision and durable install", async () => {
		const sessionId = "ccc01c4-g3-session"
		const transport = makeTransport()
		const primary = makeHarness({
			sessionsDir,
			sessionId,
			distinctId: "ccc01c4-g3",
			transport,
			maxInputTokens: 1500,
			compactionEnabled: true,
		})
		const canonical: Msg[] = []
		for (let i = 0; i < 10; i += 1) {
			canonical.push(userText(`G3-PREFIX-USER-${i} ${"x".repeat(400)}`, `g3u${i}`))
			canonical.push(assistantText(`G3-PREFIX-ASSISTANT-${i} ${"y".repeat(400)}`, `g3a${i}`))
		}
		transport.setResponder(
			() => new Response(textSse("G3-ANSWER-1", 320), { headers: { "content-type": "text/event-stream" } }),
		)
		await primary.host.startSession(startInputFor(primary.config, { initialMessages: canonical, interactive: true }))
		await primary.host.runTurn({ sessionId, prompt: "G3-FIRST-PROMPT" })
		expect(primary.summarizerCalls.length).toBe(1)
		const installed1 = readSidecar(primary.sidecarPath)
		const boundary1 = installed1.state.source_message_count

		// grow the visible tail well past the successor's smaller trigger
		transport.setResponder(
			() =>
				new Response(textSse("G3-LONG-ASSISTANT-ANSWER " + "q".repeat(400), 140), {
					headers: { "content-type": "text/event-stream" },
				}),
		)
		await primary.host.runTurn({ sessionId, prompt: "G3-SECOND-PROMPT" })

		// successor with a SMALL budget: the projected context exceeds T
		const transport2 = makeTransport()
		transport2.setResponder(
			() => new Response(textSse("G3-SUCCESSOR-ANSWER", 160), { headers: { "content-type": "text/event-stream" } }),
		)
		const successor = makeHarness({
			sessionsDir,
			sessionId,
			distinctId: "ccc01c4-g3-successor",
			transport: transport2,
			maxInputTokens: 450,
			compactionEnabled: true,
		})
		const loader = new SdkSessionHistoryLoader()
		const reader = { readMessages: (id: string) => successor.host.readSessionMessages(id) } as never
		const reloaded = (await loader.loadInitialMessages(reader, sessionId)) as unknown as Msg[]
		const diskBefore = (await successor.host.readSessionMessages(sessionId)) as Msg[]

		const successorStart = await successor.host.startSession(
			startInputFor(successor.config, {
				initialMessages: reloaded,
				prompt: "G3-OVER-TRIGGER-INSTRUCTION",
				interactive: true,
			}),
		)
		expect(successorStart.result?.finishReason).toBe("completed")
		expect(transport2.getDispatchCount()).toBe(1)
		const decisions = compactionDiagnostics(successor.logs)
		console.log(
			"G3 successor decisions",
			JSON.stringify(
				decisions.map((d) => ({
					W: d.requestInputTokens,
					T: d.requestTriggerTokens,
					P: d.actualPreviousInputTokens,
					shouldCompact: d.shouldCompact,
					messageCount: d.messageCount,
				})),
			),
		)
		expect(decisions.at(-1)?.shouldCompact).toBe(true)
		expect(successor.summarizerCalls.length).toBe(1)
		const installed2 = readSidecar(successor.sidecarPath)
		console.log(
			"G3 sidecars",
			JSON.stringify({
				boundary1,
				hash1: installed1.sha256,
				boundary2: installed2.state.source_message_count,
				hash2: installed2.sha256,
				changed: installed2.sha256 !== installed1.sha256,
				diskCanonicalCount: diskBefore.length,
			}),
		)
		expect(installed2.sha256).not.toBe(installed1.sha256)
		expect(installed2.state.source_message_count).not.toBe(boundary1)
		const wire = typedProjection(transport2.calls[0].messages)
		console.log("G3 successor wire", JSON.stringify(wire))

		// POST-RE-COMPACTION FRESH READBACK: does the newly installed state still
		// project onto the fresh persisted canonical transcript?
		const diskAfter = (await successor.host.readSessionMessages(sessionId)) as Msg[]
		const projectsOnFreshDisk = projectSessionCompactionState(installed2.state, diskAfter as never)
		const projectsAtItsOwnSource =
			installed2.state.source_message_count <= diskAfter.length
				? projectSessionCompactionState(installed2.state, diskAfter as never)
				: undefined
		console.log(
			"G3 post-recompaction readback",
			JSON.stringify({
				diskAfterCount: diskAfter.length,
				newStateSourceCount: installed2.state.source_message_count,
				newStateProjectsOnFreshDisk: projectsOnFreshDisk !== undefined,
				newStateAtOwnSource: projectsAtItsOwnSource !== undefined,
			}),
		)
	})

	// ------------------------------------------------------------------
	// G4 — missing / malformed / truncated / changed-prefix / foreign-owner
	// state controls exercise the real persistence+admission path. A rejected
	// state is NOT adopted: no unauthorized summary leak.
	// ------------------------------------------------------------------
	async function installCompactedSession(root: string, sessionId: string) {
		const transport = makeTransport()
		transport.setResponder(
			() => new Response(textSse("G4-ANSWER-1", 200), { headers: { "content-type": "text/event-stream" } }),
		)
		const harness = makeHarness({
			sessionsDir: root,
			sessionId,
			distinctId: "ccc01c4-g4",
			transport,
			maxInputTokens: 1500,
			compactionEnabled: true,
		})
		const canonical: Msg[] = []
		for (let i = 0; i < 10; i += 1) {
			canonical.push(userText(`G4-PREFIX-USER-${i} ${"x".repeat(400)}`, `g4u${i}`))
			canonical.push(assistantText(`G4-PREFIX-ASSISTANT-${i} ${"y".repeat(400)}`, `g4a${i}`))
		}
		await harness.host.startSession(startInputFor(harness.config, { initialMessages: canonical, interactive: true }))
		await harness.host.runTurn({ sessionId, prompt: "G4-FIRST-PROMPT" })
		expect(harness.summarizerCalls.length).toBe(1)
		return { harness, canonical, sidecar: readSidecar(harness.sidecarPath) }
	}

	it("G4: missing/malformed/truncated/changed-prefix/foreign state is refused at the real admission path with no summary leak", async () => {
		const controls = ["valid", "missing", "malformed", "truncated", "changed-prefix", "foreign-owner"] as const
		const receipts: Array<Record<string, unknown>> = []
		for (const control of controls) {
			const root = mkdtempSync(join(tmpdir(), `ccc01c4-g4-${control}-`))
			try {
				const sessionId = `ccc01c4-g4-${control}`
				const { harness, canonical } = await installCompactedSession(root, sessionId)
				const reloaded = (await harness.host.readSessionMessages(sessionId)) as Msg[]

				if (control === "missing") rmSync(harness.sidecarPath, { force: true })
				if (control === "malformed") {
					rmSync(harness.sidecarPath, { force: true })
					// write a structurally invalid compaction state
					const fs = await import("node:fs")
					fs.writeFileSync(harness.sidecarPath, JSON.stringify({ version: 1, not: "a state" }))
				}
				if (control === "truncated") {
					const fs = await import("node:fs")
					const raw = fs.readFileSync(harness.sidecarPath, "utf8")
					fs.writeFileSync(harness.sidecarPath, raw.slice(0, Math.floor(raw.length / 2)))
				}
				if (control === "changed-prefix") {
					const state = readSidecar(harness.sidecarPath).state
					state.source_prefix_hash = "sha256:" + "0".repeat(64)
					const fs = await import("node:fs")
					fs.writeFileSync(harness.sidecarPath, JSON.stringify(state))
				}
				if (control === "foreign-owner") {
					const state = readSidecar(harness.sidecarPath).state
					state.conversation_id = "some-other-conversation"
					const fs = await import("node:fs")
					fs.writeFileSync(harness.sidecarPath, JSON.stringify(state))
				}

				// successor with an ample budget: adoption (or refusal) decides
				// whether the summary is present on the dispatched request.
				const transport2 = makeTransport()
				transport2.setResponder(
					() => new Response(textSse("G4-SUCCESSOR-ANSWER", 100), { headers: { "content-type": "text/event-stream" } }),
				)
				const successor = makeHarness({
					sessionsDir: root,
					sessionId,
					distinctId: `ccc01c4-g4-${control}-successor`,
					transport: transport2,
					maxInputTokens: control === "valid" ? 1500 : 40000,
					compactionEnabled: true,
				})
				await successor.host.startSession(
					startInputFor(successor.config, {
						initialMessages: reloaded,
						prompt: `G4-INSTRUCTION-${control}`,
						interactive: true,
					}),
				)
				const serialized = JSON.stringify(transport2.calls[0]?.messages ?? [])
				const summaryOccurrences = occurrences(serialized, SUMMARY_TEXT)
				const prefixReplayed = serialized.includes("G4-PREFIX-USER-0")
				const decisions = compactionDiagnostics(successor.logs)
				receipts.push({
					control,
					dispatches: transport2.getDispatchCount(),
					summaryOccurrences,
					prefixReplayed,
					W: decisions.at(-1)?.requestInputTokens,
					T: decisions.at(-1)?.requestTriggerTokens,
					shouldCompact: decisions.at(-1)?.shouldCompact,
					canonicalCount: canonical.length,
				})
				if (control === "valid") {
					expect(summaryOccurrences).toBe(1)
					expect(prefixReplayed).toBe(false)
				} else {
					// refusal: the malformed/foreign/stale state is NOT adopted
					expect(summaryOccurrences).toBe(0)
				}
			} finally {
				rmSync(root, { recursive: true, force: true })
			}
		}
		console.log("G4 controls", JSON.stringify(receipts))
	})
})
