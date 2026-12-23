/**
 * ACT-CLINEMM-CCC-01-C3-REAL-AGENT-AND-PROVIDER-WIRE-QUALIFICATION-01 — W0.
 *
 * FAIL-FAST EXECUTABLE PROVIDER ADMISSION PROBE.
 *
 * Smallest decisive witness that the REAL production agent runtime + REAL
 * OpenAI-compatible provider adapter path can be driven with a deterministic
 * local transport injected at the EXISTING fetch seam, and that the ACTUAL
 * serialized outgoing request is observable.
 *
 * REAL (not a double): `createAgentRuntime` (@cline/agents), `createGateway`
 * (@cline/llms), and the `@ai-sdk/openai-compatible` adapter (providerId
 * "openai-compatible" resolves to the openai-compatible family).
 *
 * SUBSTITUTED (external transport edge ONLY): the injected `fetch`. It never
 * leaves the process, records every outgoing request body, and returns a
 * deterministic locally-scripted SSE response.
 *
 * The probe FAILS if the transport is not called, the route is substituted, or
 * the unique fixture marker does not occur in the expected typed message.
 *
 * SYNTHETIC_REAL — synthetic fixture-provider result, never LIVE.
 */
import { createAgentRuntime } from "@cline/agents"
import type { AgentModel, ITelemetryService } from "@cline/shared"
import { describe, expect, it } from "vitest"

const PROVIDER_ID = "openai-compatible"
const MODEL_ID = "gpt-4o"
const BASE_URL = "http://fake.local/v1"
const UNIQUE_MARKER = "CCC01C3-W0-PROVIDER-MARKER-7f3a1c9e"

type CapturedCall = { url: string; body: Record<string, unknown> }

/** Deterministic openai-compatible SSE chunk stream (chat.completion.chunk). */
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
	chunk({ role: "assistant", content: "SYNTHETIC W0 ANSWER" }) + chunk({}, "stop") + "data: [DONE]\n\n"

function makeFetch(responseBody: string) {
	const calls: CapturedCall[] = []
	let dispatchCount = 0
	const fetchImpl = (async (input: unknown, init?: RequestInit) => {
		dispatchCount += 1
		const raw = init?.body
		const body = typeof raw === "string" ? (JSON.parse(raw) as Record<string, unknown>) : {}
		const url =
			typeof input === "string" ? input : input instanceof URL ? input.toString() : String(input)
		calls.push({ url, body })
		return new Response(responseBody, { headers: { "content-type": "text/event-stream" } })
	}) as unknown as typeof fetch
	return { fetchImpl, calls, getDispatchCount: () => dispatchCount }
}

function telemetryMock(): ITelemetryService {
	return {
		capture: () => undefined,
		captureRequired: () => undefined,
		setDistinctId: () => undefined,
		setMetadata: () => undefined,
		updateMetadata: () => undefined,
		setCommonProperties: () => undefined,
		updateCommonProperties: () => undefined,
		isEnabled: () => false,
		recordCounter: () => undefined,
		recordHistogram: () => undefined,
		recordGauge: () => undefined,
		flush: async () => undefined,
		dispose: async () => undefined,
	} as unknown as ITelemetryService
}

async function makeRealModel(fetchImpl: typeof fetch): Promise<AgentModel> {
	const { createGateway } = await import("@cline/llms")
	const gateway = createGateway({
		providerConfigs: [
			{
				providerId: PROVIDER_ID,
				apiKey: "test-key",
				baseUrl: BASE_URL,
				fetch: fetchImpl,
				models: [{ id: MODEL_ID, name: MODEL_ID, capabilities: ["text", "tools"] }],
			},
		],
	})
	return gateway.createAgentModel({ providerId: PROVIDER_ID, modelId: MODEL_ID })
}

/** The typed user text of the captured serialized request, in order. */
function userTexts(body: Record<string, unknown>): string[] {
	const messages = body.messages
	if (!Array.isArray(messages)) return []
	return messages
		.filter(
			(m): m is Record<string, unknown> =>
				typeof m === "object" && m !== null && (m as Record<string, unknown>).role === "user",
		)
		.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)))
}

describe("ACT-CLINEMM-CCC-01-C3 W0 — real agent + openai-compatible provider seam admission", () => {
	it("W0: the real AgentRuntime dispatches an actual serialized openai-compatible request carrying the unique marker", async () => {
		const { fetchImpl, calls, getDispatchCount } = makeFetch(TEXT_SSE)
		const model = await makeRealModel(fetchImpl)
		const runtime = createAgentRuntime({
			model,
			telemetry: telemetryMock(),
		})

		const result = await runtime.run(UNIQUE_MARKER)

		// 1. The transport WAS called through the real path.
		expect(getDispatchCount()).toBeGreaterThanOrEqual(1)
		expect(calls.length).toBeGreaterThanOrEqual(1)

		// 2. The ROUTE was NOT substituted — the request hit the injected base URL.
		const first = calls[0]
		expect(first.url.startsWith(BASE_URL)).toBe(true)

		// 3. The captured body is a real chat-completions request.
		expect(first.body.model).toBe(MODEL_ID)
		expect(Array.isArray(first.body.messages)).toBe(true)

		// 4. The unique fixture marker occurs in the expected TYPED user message.
		const users = userTexts(first.body)
		expect(users.some((t) => t.includes(UNIQUE_MARKER))).toBe(true)

		// 5. The turn actually completed (a truthful runtime result).
		expect(result.messages.length).toBeGreaterThan(0)

		console.log(
			JSON.stringify(
				{
					route: first.url,
					dispatchCount: getDispatchCount(),
					bodyShape: Object.keys(first.body).sort(),
					markerFound: true,
				},
				null,
				2,
			),
		)
	})
})
