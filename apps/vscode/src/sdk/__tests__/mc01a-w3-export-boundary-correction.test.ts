/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-01A (MC-01A) — W3.
 *
 * THE BOUNDED CORRECTION WITNESS.
 *
 * THE DEFECT UNDER TEST
 * ---------------------
 * The canonical incident collector projected the model-behavior trace with
 * a SEVEN-key numeric allowlist. Every operational fact the recorder
 * actually held — the request sizes, the token accounting, the durations,
 * the edit classification, the compaction deltas and the correlation
 * identities — was DISCARDED at the export boundary.
 *
 * The witness drives the REAL production seams:
 *
 *   `recordModelBehaviorTrace`  (the real producer API)
 *     -> `collectEvidenceInventory` (the real canonical ZIP collector)
 *
 * so it can never pass by bypassing the boundary under test.
 *
 * THE THREE WITNESSES
 * -------------------
 * 1. GREEN — the operational metadata survives the export boundary.
 * 2. CONSERVATION — an adversarial, secret-bearing payload loses every
 *    carrier while the legitimate facts survive.
 * 3. MISSING-VALUE SEMANTICS — an absent fact stays ABSENT, never zero.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import { projectMbtRecord } from "@/sdk/incident-evidence-mbt-facts"
import {
	_resetModelBehaviorTrace,
	recordModelBehaviorTrace,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION = "session-mc01a-w3"
const TASK = "task-mc01a-w3"

const exportedRecords = (): Record<string, unknown>[] => {
	const entry = collectEvidenceInventory({ taskId: TASK, sessionId: SESSION }).entries.find(
		(e) => e.sourceId === "model_behavior_trace",
	)
	return (entry?.records ?? []) as Record<string, unknown>[]
}

const exportedPayload = (event: string): Record<string, unknown> => {
	const record = exportedRecords().find((r) => r.event === event)
	return (record?.payload ?? {}) as Record<string, unknown>
}

beforeEach(() => {
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(true)
})

afterEach(() => {
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(false)
})

describe("MC-01A W3 — the export boundary preserves the operational metadata", () => {
	it("GREEN — the request accounting survives the export boundary", () => {
		recordModelBehaviorTrace("model_request_start", {
			sessionId: SESSION,
			runId: "run_w3",
			iteration: 7,
			payload: {
				messageCount: 12,
				toolSchemaCount: 23,
				systemPromptChars: 4096,
				requestJsonChars: 123_288,
				visibleTextChars: 2446,
				estimatedTextTokens: 41_096,
				toolResultCount: 3,
				toolResultChars: 512,
				requestedThinking: "off",
				reasoningEffortAdvertised: false,
			},
		})
		recordModelBehaviorTrace("model_request_finish", {
			sessionId: SESSION,
			runId: "run_w3",
			iteration: 7,
			payload: {
				inputTokens: 287_618,
				outputTokens: 135,
				cacheReadTokens: 286_208,
				cacheWriteTokens: 0,
				toolCallCount: 3,
				invalidToolCallCount: 0,
				requestDurationMs: 4211,
				finishReason: "tool-calls",
				reasoningContentPresent: false,
				reasoningContentBytes: 0,
			},
		})

		const start = exportedPayload("model_request_start")
		expect(start.messageCount).toBe(12)
		expect(start.toolSchemaCount).toBe(23)
		expect(start.systemPromptChars).toBe(4096)
		expect(start.requestJsonChars).toBe(123_288)
		expect(start.estimatedTextTokens).toBe(41_096)
		expect(start.requestedThinking).toBe("off")
		expect(start.reasoningEffortAdvertised).toBe(false)

		const finish = exportedPayload("model_request_finish")
		expect(finish.inputTokens).toBe(287_618)
		expect(finish.outputTokens).toBe(135)
		expect(finish.cacheReadTokens).toBe(286_208)
		expect(finish.cacheWriteTokens).toBe(0)
		expect(finish.toolCallCount).toBe(3)
		expect(finish.requestDurationMs).toBe(4211)
		expect(finish.finishReason).toBe("tool-calls")
		expect(finish.reasoningContentPresent).toBe(false)
	})

	it("GREEN — the tool and edit classification survives the export boundary", () => {
		recordModelBehaviorTrace("tool_start", {
			sessionId: SESSION,
			runId: "run_w3",
			payload: {
				toolName: "editor",
				toolCallId: "call-8bc4f70d-71e1-4967-8c2e-4",
				origin: "model_requested",
				argumentFingerprint: "7bb85c50854668940b117145f03789",
			},
		})
		recordModelBehaviorTrace("tool_finish", {
			sessionId: SESSION,
			runId: "run_w3",
			payload: {
				toolName: "editor",
				toolCallId: "call-8bc4f70d-71e1-4967-8c2e-4",
				origin: "model_requested",
				outcome: "success",
				durationMs: 812,
				outputSizeChars: 2048,
				executionInvoked: true,
			},
		})
		recordModelBehaviorTrace("edit_attempt", {
			sessionId: SESSION,
			runId: "run_w3",
			payload: {
				toolName: "editor",
				toolCallId: "call-8bc4f70d-71e1-4967-8c2e-4",
				operation: "replace",
				approvalOutcome: "approved",
				fileIdentity: "db37499e556eed1b6addad61099e70",
				targetCount: 2,
				requestedChars: 128,
				executionInvoked: false,
			},
		})
		recordModelBehaviorTrace("edit_failure", {
			sessionId: SESSION,
			runId: "run_w3",
			payload: {
				toolName: "editor",
				toolCallId: "call_function_uhmuxw7ox5b7_1",
				failureCategory: "text_not_found",
				mutatedFileCount: 0,
				unmutatedFileCount: 1,
				requestedFileCount: 1,
			},
		})

		const start = exportedPayload("tool_start")
		// The tool NAME is never exported; the closed category is.
		expect(start.toolName).toBeUndefined()
		expect(start.toolCategory).toBe("other")
		expect(start.toolCallId).toBe("call-8bc4f70d-71e1-4967-8c2e-4")
		expect(start.origin).toBe("model_requested")
		expect(start.argumentFingerprint).toBe("7bb85c50854668940b117145f03789")

		const finish = exportedPayload("tool_finish")
		expect(finish.outcome).toBe("success")
		expect(finish.durationMs).toBe(812)
		expect(finish.outputSizeChars).toBe(2048)
		expect(finish.executionInvoked).toBe(true)

		const attempt = exportedPayload("edit_attempt")
		expect(attempt.operation).toBe("replace")
		expect(attempt.approvalOutcome).toBe("approved")
		expect(attempt.fileIdentity).toBe("db37499e556eed1b6addad61099e70")
		expect(attempt.targetCount).toBe(2)
		expect(attempt.requestedChars).toBe(128)

		const failure = exportedPayload("edit_failure")
		expect(failure.failureCategory).toBe("text_not_found")
		expect(failure.mutatedFileCount).toBe(0)
		expect(failure.unmutatedFileCount).toBe(1)
	})

	it("GREEN — the compaction boundary survives the export boundary", () => {
		recordModelBehaviorTrace("compaction_completed", {
			sessionId: SESSION,
			runId: "run_w3",
			payload: {
				inputBudgetSource: "userCeiling",
				maxInputTokens: 200_000,
				userContextCeiling: 200_000,
				messagesBefore: 40,
				messagesAfter: 12,
				tokensBefore: 180_000,
				tokensAfter: 90_000,
				tokensSaved: 90_000,
				mode: "auto",
				strategy: "agentic",
			},
		})

		const compaction = exportedPayload("compaction_completed")
		expect(compaction.inputBudgetSource).toBe("userCeiling")
		expect(compaction.messagesBefore).toBe(40)
		expect(compaction.messagesAfter).toBe(12)
		expect(compaction.tokensBefore).toBe(180_000)
		expect(compaction.tokensAfter).toBe(90_000)
		expect(compaction.tokensSaved).toBe(90_000)
		expect(compaction.mode).toBe("auto")
		expect(compaction.strategy).toBe("agentic")
	})
})

describe("MC-01A W3 — privacy conservation at the export boundary", () => {
	it("CONSERVATION — an adversarial secret-bearing payload loses every carrier", () => {
		const SECRET = "sk-live-DO-NOT-EXPORT-9f3a2b"
		recordModelBehaviorTrace("tool_start", {
			sessionId: SESSION,
			runId: "run_w3",
			payload: {
				// The legitimate facts.
				toolName: "editor",
				toolCallId: "call-8bc4f70d-71e1-4967-8c2e-4",
				origin: "model_requested",
				// The adversarial carriers.
				apiKey: SECRET,
				authorization: SECRET,
				password: SECRET,
				command: `curl -H 'Authorization: ${SECRET}' https://api.example.com`,
				prompt: `the user's private prompt ${SECRET}`,
				text: SECRET,
				path: "/Users/someone/.ssh/id_rsa",
				stdout: SECRET,
				// A free-form string under a KEY that LOOKS legitimate but
				// is not on any allowlist: it must be dropped.
				note: SECRET,
				// A closed-vocabulary key carrying an OUT-OF-SET value.
				outcome: SECRET,
				// A structure.
				fileMutations: [{ fileIdentity: SECRET }],
				toolNames: [SECRET],
			},
		})

		const exported = exportedPayload("tool_start")
		const serialized = JSON.stringify(exported)

		// Not one carrier survives.
		expect(serialized).not.toContain(SECRET)
		expect(serialized).not.toContain("sk-live")
		expect(serialized).not.toContain("Authorization")
		expect(serialized).not.toContain("id_rsa")
		expect(exported.apiKey).toBeUndefined()
		expect(exported.authorization).toBeUndefined()
		expect(exported.password).toBeUndefined()
		expect(exported.command).toBeUndefined()
		expect(exported.prompt).toBeUndefined()
		expect(exported.text).toBeUndefined()
		expect(exported.path).toBeUndefined()
		expect(exported.stdout).toBeUndefined()
		expect(exported.note).toBeUndefined()
		expect(exported.fileMutations).toBeUndefined()
		expect(exported.toolNames).toBeUndefined()
		// An out-of-set value of a closed-vocabulary key is DROPPED, not
		// carried and not redacted.
		expect(exported.outcome).toBeUndefined()
		// The legitimate facts survive.
		expect(exported.toolCategory).toBe("other")
		expect(exported.toolCallId).toBe("call-8bc4f70d-71e1-4967-8c2e-4")
		expect(exported.origin).toBe("model_requested")
	})

	it("CONSERVATION — a free-form tool name never reaches the export", () => {
		const HOSTILE_NAME = "mcp__server__sk-live-DO-NOT-EXPORT-9f3a2b"
		recordModelBehaviorTrace("tool_start", {
			sessionId: SESSION,
			runId: "run_w3",
			payload: { toolName: HOSTILE_NAME },
		})

		const exported = exportedPayload("tool_start")
		expect(JSON.stringify(exported)).not.toContain("sk-live")
		expect(exported.toolName).toBeUndefined()
		// The closed category is still present.
		expect(typeof exported.toolCategory).toBe("string")
	})

	it("MISSING — an absent fact stays ABSENT and is never zeroed", () => {
		recordModelBehaviorTrace("model_request_finish", {
			sessionId: SESSION,
			runId: "run_w3",
			payload: { inputTokens: 100 },
		})

		const exported = exportedPayload("model_request_finish")
		expect(exported.inputTokens).toBe(100)
		// NOT present, and NOT zero.
		expect("outputTokens" in exported).toBe(false)
		expect("cacheReadTokens" in exported).toBe(false)
		expect(exported.outputTokens).toBeUndefined()
	})
})

describe("MC-01A W2 — the projection boundary's carrier rules", () => {
	it("INHERITED — an inherited property is rejected, not read", () => {
		// A record whose PROTOTYPE carries an identity and a secret.
		const prototype = {
			modelRequestId: "model_request_fffffffffffffffffffffff",
			providerId: "inherited-provider",
			secret: "sk-live-INHERITED-DO-NOT-EXPORT",
		}
		const hostile = Object.create(prototype) as Record<string, unknown>
		hostile.seq = 1
		hostile.event = "model_request_start"
		hostile.evidenceBoundary = "observed"
		hostile.sessionId = SESSION
		hostile.payload = { messageCount: 1 }

		const projected = projectMbtRecord(hostile)

		// The INHERITED identity is not read: it is not an own property.
		expect(projected.modelRequestId).toBeUndefined()
		expect(projected.providerId).toBeUndefined()
		// The own facts survive.
		expect(projected.seq).toBe(1)
		expect(projected.event).toBe("model_request_start")
		expect(projected.sessionId).toBe(SESSION)
		// And no inherited secret reaches the export.
		expect(JSON.stringify(projected)).not.toContain("sk-live")
		expect(JSON.stringify(projected)).not.toContain("INHERITED")
	})

	it("ACCESSOR — an accessor property is refused, never invoked", () => {
		let invoked = false
		const hostile: Record<string, unknown> = {
			seq: 2,
			event: "model_request_start",
			evidenceBoundary: "observed",
			sessionId: SESSION,
		}
		Object.defineProperty(hostile, "modelRequestId", {
			get: () => {
				invoked = true
				return "model_request_getter"
			},
			enumerable: true,
			configurable: true,
		})

		const projected = projectMbtRecord(hostile)
		expect(invoked).toBe(false)
		expect(projected.modelRequestId).toBeUndefined()
	})
	it("SCALAR TYPES — each field keeps its own producer scalar type", () => {
		recordModelBehaviorTrace("model_request_start", {
			sessionId: SESSION,
			runId: "run_w3",
			iteration: 7,
			payload: {
				messageCount: 12,
				thinkingEnabled: true,
				requestedThinking: "off",
			},
		})

		const record = exportedRecords().find((r) => r.event === "model_request_start")
		const payload = record?.payload as Record<string, unknown>
		// A count is a NUMBER, a flag is a BOOLEAN, a closed-vocabulary
		// fact is a STRING. None of them is coerced into another.
		expect(typeof payload.messageCount).toBe("number")
		expect(typeof payload.thinkingEnabled).toBe("boolean")
		expect(typeof payload.requestedThinking).toBe("string")
		// The iteration counter stays a NUMBER at the record level.
		expect(typeof record?.iteration).toBe("number")
		expect(record?.iteration).toBe(7)
	})

	it("PRODUCER VOCABULARY — the effective-model-config identities keep their own names", () => {
		recordModelBehaviorTrace("effective_model_config", {
			sessionId: SESSION,
			runId: "run_w3",
			payload: {
				selectedProviderId: "minimax",
				selectedModelId: "MiniMax-M3",
				runtimeProviderId: "minimax",
				runtimeModelId: "MiniMax-M3",
				providerConfirmedModelId: "UNAVAILABLE_FROM_TRACE",
				extensionVersion: "4.1.16-5a1c485cb",
				extensionBundleSha256: "40d305b29e2dcd6f040a7b18a3609b75dd8d803337a2d0a1d9f8bbb9c8990cad",
			},
		})

		const payload = exportedPayload("effective_model_config")
		// The SDK's own distinction between the SELECTED, the RESOLVED and
		// the SERVER-CONFIRMED identity is preserved, not flattened.
		expect(payload.selectedProviderId).toBe("minimax")
		expect(payload.selectedModelId).toBe("MiniMax-M3")
		expect(payload.runtimeProviderId).toBe("minimax")
		expect(payload.runtimeModelId).toBe("MiniMax-M3")
		expect(payload.providerConfirmedModelId).toBe("UNAVAILABLE_FROM_TRACE")
		// The build identity is preserved: it binds an observation to the
		// artifact that produced it.
		expect(payload.extensionVersion).toBe("4.1.16-5a1c485cb")
		expect(payload.extensionBundleSha256).toBe("40d305b29e2dcd6f040a7b18a3609b75dd8d803337a2d0a1d9f8bbb9c8990cad")
	})

	it("REASONING TOKENS — a provider-reported reasoning count is preserved", () => {
		recordModelBehaviorTrace("model_request_finish", {
			sessionId: SESSION,
			runId: "run_w3",
			payload: {
				inputTokens: 287_618,
				outputTokens: 135,
				providerReportedReasoningTokens: 8_191,
				reasoningContentPresent: true,
				reasoningContentBytes: 40_000,
			},
		})

		const payload = exportedPayload("model_request_finish")
		// The PROVIDER-REPORTED reasoning token count survives: it is a
		// numeric fact of the observed execution.
		expect(payload.providerReportedReasoningTokens).toBe(8_191)
		expect(payload.reasoningContentPresent).toBe(true)
		// Only the BYTE COUNT of the reasoning content is ever carried —
		// never the reasoning text itself.
		expect(payload.reasoningContentBytes).toBe(40_000)
		expect(payload.reasoningText).toBeUndefined()
		expect(payload.reasoning).toBeUndefined()
	})

	it("COMPACTION AND RETRY — the observed facts survive", () => {
		recordModelBehaviorTrace("compaction_completed", {
			sessionId: SESSION,
			runId: "run_w3",
			payload: {
				messagesBefore: 40,
				messagesAfter: 12,
				tokensBefore: 180_000,
				tokensAfter: 90_000,
				tokensSaved: 90_000,
				shouldCompact: true,
				usedFallbackBudget: false,
				inputBudgetSource: "userCeiling",
				strategy: "agentic",
			},
		})
		recordModelBehaviorTrace("model_wire_reasoning", {
			sessionId: SESSION,
			runId: "run_w3",
			payload: { attempt: 2, httpMethod: "POST", wireThinkingMode: "disabled" },
		})

		const compaction = exportedPayload("compaction_completed")
		expect(compaction.messagesBefore).toBe(40)
		expect(compaction.messagesAfter).toBe(12)
		expect(compaction.tokensBefore).toBe(180_000)
		expect(compaction.tokensAfter).toBe(90_000)
		expect(compaction.tokensSaved).toBe(90_000)
		expect(compaction.shouldCompact).toBe(true)
		expect(compaction.usedFallbackBudget).toBe(false)
		expect(compaction.inputBudgetSource).toBe("userCeiling")
		expect(compaction.strategy).toBe("agentic")

		// The RETRY fact: the wire attempt counter.
		const wire = exportedPayload("model_wire_reasoning")
		expect(wire.attempt).toBe(2)
		expect(wire.httpMethod).toBe("POST")
		expect(wire.wireThinkingMode).toBe("disabled")
	})
})
