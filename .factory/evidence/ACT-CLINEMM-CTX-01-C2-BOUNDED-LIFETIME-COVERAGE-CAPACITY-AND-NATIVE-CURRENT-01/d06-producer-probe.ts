/**
 * ACT-CLINEMM-CTX-01-C2 — D06 REAL PRODUCER PATH PROBE.
 *
 * REAL_PRODUCTION_SEAM probe: the ACTUAL `AgentRuntime` request path (with a
 * deterministic FAKE provider model and an ACTUAL configured model declaration)
 * issues the request and emits its usage; the ACTUAL `RuntimeEventAdapter`
 * translates it. It asserts nothing about a fabricated host report — the only
 * question is whether the ORDINARY request producer supplies a denominator.
 *
 * Usage: bun d06-producer-probe.ts <label>
 */

import { RuntimeEventAdapter } from "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/sdk/packages/core/src/runtime/orchestration/runtime-event-adapter"

import { pathToFileURL } from "node:url"

const label = process.argv[2] ?? "unlabelled"
// Optional override so the EXACT C1 preimage producer can be executed: the
// preimage imports siblings RELATIVELY, so the RED run loads a transient copy
// placed beside those siblings and removed immediately afterwards.
const runtimeModulePath =
	process.argv[3] ?? "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/sdk/packages/agents/src/agent-runtime"
const { AgentRuntime } = await import(pathToFileURL(runtimeModulePath).href)

/** A configured model that authoritatively declares BOTH window and budget. */
const MODEL_INFO = {
	id: "MiniMax-M3.1-Flash",
	provider: "minimax",
	contextWindow: 128_000,
	maxInputTokens: 500,
}

const runtime = new AgentRuntime({
	// deterministic FAKE provider model — NOT a live provider
	model: {
		stream: async function* () {
			yield {
				type: "usage",
				usage: {
					inputTokens: 90,
					outputTokens: 8,
					cacheReadTokens: 0,
					cacheWriteTokens: 0,
					requestOccupancy: { state: "single", attemptCount: 1, value: 90 },
				},
			}
			yield { type: "text-delta", text: "ok" }
			yield { type: "finish", reason: "stop" }
		},
	},
	messageModelInfo: MODEL_INFO,
	sessionId: `D06-SESSION-${label}`,
} as never)

await runtime.run("A".repeat(10))
const snapshot = runtime.snapshot()
const usage = snapshot.usage as Record<string, unknown>

const adapter = new RuntimeEventAdapter()
const translated = adapter.translate({ type: "usage-updated", snapshot, usage })
const event = translated[0] as unknown as Record<string, unknown> | undefined

console.log(`# ACT-CLINEMM-CTX-01-C2 d06 producer probe`)
console.log(`label=${label}`)
console.log(`configured.contextWindow=${MODEL_INFO.contextWindow}`)
console.log(`configured.maxInputTokens=${MODEL_INFO.maxInputTokens}`)
console.log(`usage.effectiveCapacity=${String(usage.effectiveCapacity)}`)
console.log(`usage.modelId=${String(usage.modelId)}`)
console.log(`usage.requestOccupancy=${JSON.stringify(usage.requestOccupancy)}`)
console.log(`usage.occurrenceId=${String(usage.occurrenceId)}`)
console.log(`translated.type=${String(event?.type)}`)
console.log(`translated.contextAccounting=${JSON.stringify((event as any)?.contextAccounting ?? null)}`)
console.log(`producerSuppliesDenominator=${usage.effectiveCapacity !== undefined}`)
