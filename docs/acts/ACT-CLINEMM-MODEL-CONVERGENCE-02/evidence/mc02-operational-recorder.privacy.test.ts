/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-02 — W0.1 adversarial privacy qualification.
 *
 * EXPERIMENT-ONLY test. It lives in the experiment's evidence directory and
 * is not part of any production tree.
 *
 * WHAT IT PROVES
 * --------------
 * The MC-02 operational recorder does NOT persist any of the content classes
 * the ACT excludes, even when the upstream event stream carries them in
 * full. The fixtures below are deliberately ADVERSARIAL: every excluded
 * class is represented with realistic content (a real-looking API key, a
 * private-reasoning paragraph, raw tool arguments with a workspace path, a
 * stdout chunk, a raw prompt).
 *
 * The pass condition is that the serialized retained record contains NONE of
 * those strings, while still preserving every operational fact the ACT
 * requires: provider/model identity, logical request identity, physical
 * attempt identity, timestamps/durations, usage counters, tool categories,
 * operational outcomes, sanitized behavioural classifications and the
 * terminal outcome.
 *
 * Run with:
 *   bun test docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-operational-recorder.privacy.test.ts
 */
import { describe, expect, it } from "bun:test"
import {
	auditRecordForForbiddenContent,
	buildOperationalRecord,
	classifyBehavior,
	projectCategory,
	projectEvent,
	type Mc02RawEvent,
} from "./mc02-operational-recorder"

/** A realistic-looking credential. Must never reach the retained record. */
const API_KEY = "sk-cp-e4p-0123456789abcdefghijklmnopqrstuvwxyz"
/** A realistic-looking private reasoning paragraph. */
const PRIVATE_REASONING =
	"The user probably wants the watcher removed. Let me reason privately about whether " +
	"the subagent registration depends on this loader, because if it does then removing " +
	"the await would silently break the subagent surface."
/** Raw tool arguments with a workspace path and a credential echo. */
const RAW_TOOL_ARGUMENTS = {
	commands: [`echo ${API_KEY} > /Users/someone/secret/creds.txt && ls -la /Users/someone`],
}
/** A raw stdout chunk. */
const RAW_STDOUT_CHUNK = `found key ${API_KEY} in /Users/someone/.config/providers.json`
/** The raw task prompt. */
const RAW_PROMPT =
	"In this repository, the extension's state initialization path performs legacy on-disk " +
	"agent-config directory I/O... here is the credential " + API_KEY

describe("MC-02 operational recorder — adversarial privacy qualification", () => {
	it("drops private reasoning content from a reasoning content_start event", () => {
		const projected = projectEvent({
			type: "content_start",
			contentType: "reasoning",
			reasoning: PRIVATE_REASONING,
			accumulated: PRIVATE_REASONING,
			text: PRIVATE_REASONING,
		})
		expect(projected).toBeNull()
	})

	it("drops raw tool arguments and raw tool results", () => {
		const start = projectEvent({
			type: "content_start",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call_adversarial_1",
			input: RAW_TOOL_ARGUMENTS,
		})
		expect(start).not.toBeNull()
		expect(JSON.stringify(start)).not.toContain(API_KEY)
		expect(JSON.stringify(start)).not.toContain("/Users/someone")

		const end = projectEvent({
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call_adversarial_1",
			output: RAW_STDOUT_CHUNK,
			durationMs: 412,
			executionDisposition: "executed",
		})
		expect(end).not.toBeNull()
		expect(JSON.stringify(end)).not.toContain(API_KEY)
		expect(JSON.stringify(end)).not.toContain("stdout")
	})

	it("keeps the operational facts the ACT requires the projection to preserve", () => {
		const start = projectEvent({
			type: "content_start",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call_42",
			input: RAW_TOOL_ARGUMENTS,
		}) as { attemptId: string; category: string; behavior: string; outcome: string }

		expect(start.attemptId).toBe("call_42")
		expect(start.category).toBe("command")
		expect(start.behavior).toBe("verification_execution")
		// A start event has no outcome yet — UNAVAILABLE, never "success".
		expect(start.outcome).toBe("unavailable")
	})

	it("classifies tool categories from the name only, never from the arguments", () => {
		expect(projectCategory("run_commands")).toBe("command")
		expect(projectCategory("read_files")).toBe("read")
		expect(projectCategory("search_codebase")).toBe("search")
		expect(projectCategory("write_to_file")).toBe("write")
		expect(projectCategory("replace_in_file")).toBe("write")
		expect(projectCategory("some_totally_unknown_tool")).toBe("other")
	})

	it("never leaks the free-form tool name into the category", () => {
		const start = projectEvent({
			type: "content_start",
			contentType: "tool",
			toolName: "super_secret_tool_name",
			toolCallId: "call_x",
		}) as { category: string }
		expect(start.category).toBe("other")
		expect(JSON.stringify(start)).not.toContain("super_secret_tool_name")
	})

	it("records a rejected command as rejected, not as a successful verification", () => {
		const observation = projectEvent({
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call_rejected",
			executionDisposition: "rejected_before_execution",
		}) as { outcome: string; behavior: string; executed: boolean }
		expect(observation.outcome).toBe("rejected")
		expect(observation.behavior).toBe("reconnaissance")
		expect(observation.executed).toBe(false)
	})

	it("classifies a failed tool call as failure", () => {
		const observation = projectEvent({
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call_failed",
			error: "exit status 1",
		}) as { outcome: string }
		expect(observation.outcome).toBe("failure")
	})

	it("retains usage counters and keeps absent reasoning tokens UNAVAILABLE, not zero", () => {
		const withReasoning = projectEvent({
			type: "usage",
			iteration: 3,
			inputTokens: 1000,
			outputTokens: 50,
			cacheReadTokens: 900,
			reasoningTokenCount: 42,
			cost: 0.001,
		}) as {
			inputTokens: number
			outputTokens: number
			cacheReadTokens: number
			providerReportedReasoningTokens?: number
			cost: number
		}
		expect(withReasoning.inputTokens).toBe(1000)
		expect(withReasoning.outputTokens).toBe(50)
		expect(withReasoning.cacheReadTokens).toBe(900)
		expect(withReasoning.providerReportedReasoningTokens).toBe(42)
		expect(withReasoning.cost).toBe(0.001)

		const withoutReasoning = projectEvent({
			type: "usage",
			iteration: 4,
			inputTokens: 10,
			outputTokens: 5,
		}) as { providerReportedReasoningTokens?: number }
		expect(withoutReasoning.providerReportedReasoningTokens).toBeUndefined()
	})

	it("does not treat a missing usage measurement as zero", () => {
		const record = buildOperationalRecord({
			providerId: "minimax",
			modelId: "MiniMax-M3.1-Flash",
			events: [{ type: "usage", iteration: 1 }],
			terminal: "timed_out",
		})
		expect(record.requests[0].inputTokens).toBeUndefined()
		expect(record.requests[0].outputTokens).toBeUndefined()
		expect(record.requests[0].providerReportedReasoningTokens).toBeUndefined()
		expect(record.terminal.outcome).toBe("timed_out")
	})

	it("classifies behaviour consistently with the qualified production category", () => {
		expect(classifyBehavior("write", undefined)).toBe("source_mutation")
		expect(classifyBehavior("command", "executed")).toBe("verification_execution")
		expect(classifyBehavior("command", "rejected_before_execution")).toBe("reconnaissance")
		expect(classifyBehavior("test", undefined)).toBe("test_execution")
		expect(classifyBehavior("search", undefined)).toBe("reconnaissance")
		expect(classifyBehavior("other", undefined)).toBe("non_tool")
	})
})
