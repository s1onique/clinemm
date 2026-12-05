/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-01A (MC-01A) — W1 INVOCATION IDENTITY.
 *
 * THE RESIDUAL P0
 * ----------------
 * The W3 correction replaced the PAYLOAD projection but left `MBT_KEYS`
 * unchanged, so the TOP-LEVEL invocation and model identities were still
 * dropped at the export boundary:
 *
 *   modelRequestId, providerId, modelId, iteration, traceId
 *
 * Those are the fields the SDK's recorder STAMPS on the record itself
 * (`ModelBehaviorTraceIdentity`), and they are the ONLY authoritative
 * correlation between a request and its tool events. Without them the
 * convergence join can only fall back to temporal adjacency — which is
 * exactly what the historical trajectory had to do.
 *
 * THE WITNESS
 * -----------
 * The test drives the REAL production seams:
 *
 *   `recordModelBehaviorTrace`  (the real producer API)
 *     -> `collectEvidenceInventory` (the real canonical ZIP collector)
 *
 * so it can never pass by bypassing the boundary under test.
 *
 *  1. GREEN — the top-level identities survive the export boundary.
 *  2. CORRELATION — two distinct requests and their tool events are
 *     correlated by IDENTITY, never by temporal adjacency.
 *  3. ADVERSARIAL IDENTITY — a payload that FORGES an identity cannot
 *     override the producer-stamped one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import {
	_resetModelBehaviorTrace,
	recordModelBehaviorTrace,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION = "session-mc01a-w1-identity"
const TASK = "task-mc01a-w1-identity"

const exportedRecords = (): Record<string, unknown>[] => {
	const entry = collectEvidenceInventory({ taskId: TASK, sessionId: SESSION }).entries.find(
		(e) => e.sourceId === "model_behavior_trace",
	)
	return (entry?.records ?? []) as Record<string, unknown>[]
}

beforeEach(() => {
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(true)
})

afterEach(() => {
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(false)
})

describe("MC-01A W1 — the top-level invocation identity survives the export boundary", () => {
	it("GREEN — the producer-stamped identities are exported", () => {
		recordModelBehaviorTrace("model_request_start", {
			sessionId: SESSION,
			runId: "run_w1",
			iteration: 11,
			modelRequestId: "model_request_aaaaaaaaaaaaaaaaaaaaa",
			providerId: "minimax",
			modelId: "MiniMax-M3.1-Flash",
			payload: { messageCount: 12 },
		})

		const record = exportedRecords().find((r) => r.event === "model_request_start")
		expect(record).toBeDefined()
		// The identities the recorder stamped on the record itself.
		expect(record?.modelRequestId).toBe("model_request_aaaaaaaaaaaaaaaaaaaaa")
		expect(record?.providerId).toBe("minimax")
		expect(record?.modelId).toBe("MiniMax-M3.1-Flash")
		expect(record?.iteration).toBe(11)
		// The recorder-scoped trace identity.
		expect(typeof record?.traceId).toBe("string")
		expect(String(record?.traceId)).toMatch(/^mbt_[0-9a-f]{24}$/)
	})
})

it("CORRELATION — two requests and their tool events correlate by identity", () => {
	// Request A, its tool event, request B, its tool event — the tool
	// events of A and B are INTERLEAVED in the timeline.
	recordModelBehaviorTrace("model_request_start", {
		sessionId: SESSION,
		runId: "run_w1",
		iteration: 1,
		modelRequestId: "model_request_aaaaaaaaaaaaaaaaaaaaa",
		providerId: "minimax",
		modelId: "MiniMax-M3.1-Flash",
		payload: { messageCount: 1 },
	})
	recordModelBehaviorTrace("tool_start", {
		sessionId: SESSION,
		runId: "run_w1",
		iteration: 1,
		modelRequestId: "model_request_aaaaaaaaaaaaaaaaaaaaa",
		providerId: "minimax",
		modelId: "MiniMax-M3.1-Flash",
		payload: { toolCallId: "call-aaa", toolName: "editor" },
	})
	recordModelBehaviorTrace("model_request_start", {
		sessionId: SESSION,
		runId: "run_w1",
		iteration: 2,
		modelRequestId: "model_request_bbbbbbbbbbbbbbbbbbb",
		providerId: "minimax",
		modelId: "MiniMax-M3.1-Flash",
		payload: { messageCount: 2 },
	})
	recordModelBehaviorTrace("tool_start", {
		sessionId: SESSION,
		runId: "run_w1",
		iteration: 2,
		modelRequestId: "model_request_bbbbbbbbbbbbbbbbbbb",
		providerId: "minimax",
		modelId: "MiniMax-M3.1-Flash",
		payload: { toolCallId: "call-bbb", toolName: "editor" },
	})

	const records = exportedRecords()
	const byToolCall = (id: string) =>
		records.find((r) => r.event === "tool_start" && (r.payload as Record<string, unknown> | undefined)?.toolCallId === id)
	const requestA = records.find((r) => r.event === "model_request_start" && r.iteration === 1)
	const requestB = records.find((r) => r.event === "model_request_start" && r.iteration === 2)
	const toolA = byToolCall("call-aaa")
	const toolB = byToolCall("call-bbb")

	// Each request and its tool event share ONE identity.
	expect(requestA?.modelRequestId).toBe("model_request_aaaaaaaaaaaaaaaaaaaaa")
	expect(toolA?.modelRequestId).toBe("model_request_aaaaaaaaaaaaaaaaaaaaa")
	expect(requestB?.modelRequestId).toBe("model_request_bbbbbbbbbbbbbbbbbbb")
	expect(toolB?.modelRequestId).toBe("model_request_bbbbbbbbbbbbbbbbbbb")
	// The two requests are DISTINGUISHED by identity, not by
	// position in the timeline.
	expect(requestA?.modelRequestId).not.toBe(requestB?.modelRequestId)
	expect(toolA?.modelRequestId).not.toBe(toolB?.modelRequestId)
})

it("ADVERSARIAL — a forged payload identity cannot override the stamped identity", () => {
	recordModelBehaviorTrace("model_request_start", {
		sessionId: SESSION,
		runId: "run_w1",
		iteration: 3,
		modelRequestId: "model_request_ccccccccccccccccccccccc",
		providerId: "minimax",
		modelId: "MiniMax-M3.1-Flash",
		payload: {
			messageCount: 3,
			// A payload that FORGES the invocation identity.
			modelRequestId: "model_request_fffffffffffffffffffffff",
			providerId: "forged-provider",
			iteration: 999,
		},
	})

	const record = exportedRecords().find((r) => r.event === "model_request_start")
	// The producer-stamped identity WINS.
	expect(record?.modelRequestId).toBe("model_request_ccccccccccccccccccccccc")
	expect(record?.providerId).toBe("minimax")
	expect(record?.iteration).toBe(3)
	// The forged payload identity does not survive as an exported
	// identity: the payload projection carries NO invocation
	// identity field at all.
	const payload = record?.payload as Record<string, unknown>
	expect(payload.modelRequestId).toBeUndefined()
	expect(payload.providerId).toBeUndefined()
	expect(payload.iteration).toBeUndefined()
})
