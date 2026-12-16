/**
 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-04 — C01 MIXED HISTORY COMPATIBILITY
 *
 * THE FINDING (F14): the modern-history discriminator introduced in
 * CONTINUATION-03 is SESSION-WIDE and is consulted BEFORE position, so it
 * retroactively withholds every proposal in the transcript that carries no
 * per-proposal record — including a LEGITIMATE LEGACY completion that predates
 * the modern host entirely.
 *
 * Why that history is REACHABLE (not hypothetical): a session is durable and is
 * resumed across builds. A completion persisted by a pre-provenance build stays
 * in the transcript; when the session is continued by a modern build the host
 * writes the session-level marker at the first modern observation, which lands
 * AFTER the legacy content. Reopening that session yields exactly one
 * transcript containing a legacy completion and a modern marker.
 *
 * The two sides of ONE correctness contract, both exercised here through the
 * REAL historical reader (`sdkMessagesToClineMessages`):
 *
 *   a legitimate pre-activation legacy completion stays authoritative
 *   an incomplete modern proposal never acquires fabricated authority
 */

import {
	buildCompletionProvenanceHistoryMessage,
	buildCompletionProvenanceMessage,
	COMPLETION_PROVENANCE_AUTHORITY,
	COMPLETION_PROVENANCE_KIND,
	type CompletionProvenanceState,
	// The REAL model-facing message construction the provider prompt is built
	// from — consumed through the same alias production uses so the leakage claim
	// is established by the actual codec, not by a metadata assertion.
	messageToAgentMessages,
} from "@cline/core"
import type { MessageWithMetadata as SdkMessage } from "@cline/llms"
import { describe, expect, it } from "vitest"
import { sdkMessagesToClineMessages } from "../message-translator"

const SESSION_ID = "c01-mixed-history"

/** A persisted assistant completion proposal (the proposal's own identity). */
function proposal(toolCallId: string, report: string): SdkMessage {
	return {
		role: "assistant",
		content: [{ type: "tool_use", id: toolCallId, name: "submit_and_exit", input: { summary: report } }],
	} as unknown as SdkMessage
}

/** The matching persisted tool result. */
function toolResult(toolCallId: string): SdkMessage {
	return {
		role: "user",
		content: [{ type: "tool_result", tool_use_id: toolCallId, content: [{ type: "text", text: "acknowledged" }] }],
	} as unknown as SdkMessage
}

/** A host-owned durable completion-authority provenance record (production builder). */
function provenance(toolCallId: string, state: CompletionProvenanceState): SdkMessage {
	return buildCompletionProvenanceMessage({
		sessionId: SESSION_ID,
		taskId: SESSION_ID,
		completionId: toolCallId,
		episodeEpoch: 1,
		state,
	}) as unknown as SdkMessage
}

/** The session-level modern-history discriminator (production builder). */
function historyMarker(): SdkMessage {
	return buildCompletionProvenanceHistoryMessage({ sessionId: SESSION_ID, taskId: SESSION_ID }) as unknown as SdkMessage
}

/**
 * The GENUINE legacy held-submission vocabulary a pre-brand build persisted: a
 * runtime-control user message that defers its nearest eligible PRIOR
 * completion. This is the incumbent historical withhold marker — no modern
 * per-proposal record is involved.
 */
function legacyHoldControl(): SdkMessage {
	return {
		role: "user",
		content: [{ type: "text", text: "observe before re-issuing the completion" }],
		metadata: {
			runtimeAuthority: "host_runtime_control",
			kind: "completion_continuation_control",
		},
	} as unknown as SdkMessage
}

/** A modern record whose payload does not decode: it names no proposal. */
function malformedModernRecord(): SdkMessage {
	return {
		role: "user",
		content: [{ type: "text", text: "[runtime-control] undecodable provenance" }],
		metadata: {
			displayOnly: true,
			displayRole: "system",
			runtimeAuthority: COMPLETION_PROVENANCE_AUTHORITY,
			kind: COMPLETION_PROVENANCE_KIND,
			// `state` is not a lifecycle value and `completionId` is empty, so the
			// payload is not well-formed and can name no proposal.
			completionAuthorityProvenance: {
				sessionId: SESSION_ID,
				taskId: SESSION_ID,
				completionId: "",
				episodeEpoch: 1,
				state: "corrupted",
			},
		},
	} as unknown as SdkMessage
}

/** Rows the presentation path treats as authoritative successes. */
function authoritativeRows(messages: SdkMessage[]) {
	return sdkMessagesToClineMessages(messages as never).filter(
		(row) => row.say === "completion_result" && row.partial !== true && row.isAuthoritativelyCompletedResult === true,
	)
}

const ids = (rows: { text?: string }[]) => rows.map((row) => String(row.text ?? ""))

describe("EAC-07-C1-CONT04 C01 — mixed legacy/modern history conserves authority", () => {
	it("C01_LEGACY_ONLY: a legacy history with no modern marker is authoritative", () => {
		const transcript = [proposal("tc_legacy_A", "report A"), toolResult("tc_legacy_A")]

		const rows = authoritativeRows(transcript)
		process.stdout.write(
			`[EAC-07-C1-CONT04-C01-LEGACY_ONLY] ${JSON.stringify({ authoritative: rows.length, texts: ids(rows) })}\n`,
		)
		expect(rows).toHaveLength(1)
		expect(ids(rows)[0]).toContain("report A")
	})

	it("C01_MODERN_ONLY: a modern committed proposal is authoritative", () => {
		const transcript = [
			proposal("tc_modern_B", "report B"),
			toolResult("tc_modern_B"),
			provenance("tc_modern_B", "committed"),
			historyMarker(),
		]

		const rows = authoritativeRows(transcript)
		process.stdout.write(
			`[EAC-07-C1-CONT04-C01-MODERN_ONLY] ${JSON.stringify({ authoritative: rows.length, texts: ids(rows) })}\n`,
		)
		expect(rows).toHaveLength(1)
		expect(ids(rows)[0]).toContain("report B")
	})

	it("C01_MIXED_HISTORY: a legacy completion predating modern provenance AND a modern committed proposal are BOTH authoritative", () => {
		// Legacy A was persisted by a pre-provenance build; the session was then
		// continued under a modern runtime, where B was authorized and the
		// session-level marker was written.
		const transcript = [
			proposal("tc_legacy_A", "report A"),
			toolResult("tc_legacy_A"),
			proposal("tc_modern_B", "report B"),
			toolResult("tc_modern_B"),
			provenance("tc_modern_B", "committed"),
			historyMarker(),
		]

		const rows = authoritativeRows(transcript)
		process.stdout.write(
			`[EAC-07-C1-CONT04-C01-MIXED_HISTORY] ${JSON.stringify({
				authoritative: rows.length,
				texts: ids(rows),
				legacy_conserved: ids(rows).some((text) => text.includes("report A")),
				modern_conserved: ids(rows).some((text) => text.includes("report B")),
			})}\n`,
		)

		// BOTH legitimate completions survive the modern marker.
		expect(rows).toHaveLength(2)
		expect(ids(rows).some((text) => text.includes("report A"))).toBe(true)
		expect(ids(rows).some((text) => text.includes("report B"))).toBe(true)
	})

	it("C01_REVOKED_LEGACY_MARKER: a genuine legacy hold control still withholds its proposal", () => {
		const transcript = [proposal("tc_legacy_held", "report held"), toolResult("tc_legacy_held"), legacyHoldControl()]

		const rows = authoritativeRows(transcript)
		process.stdout.write(
			`[EAC-07-C1-CONT04-C01-REVOKED_LEGACY] ${JSON.stringify({ authoritative: rows.length, texts: ids(rows) })}\n`,
		)
		// A held legacy completion is NOT authoritative: the legacy trust boundary
		// is conserved, not traded away for the mixed-history repair.
		expect(rows).toHaveLength(0)
	})

	it("C01_MALFORMED_MODERN_RECORD_ISOLATION: a malformed record cannot revoke a proposal named by its own valid record", () => {
		// The malformed record is the NEAREST eligible prior control for A, and A
		// is modern (its result follows the activation boundary). If an
		// undecodable record could withhold by position, A would be revoked —
		// but A's OWN committed record governs its identity.
		const transcript = [
			historyMarker(),
			proposal("tc_mal_A", "report A"),
			toolResult("tc_mal_A"),
			provenance("tc_mal_A", "committed"),
			malformedModernRecord(),
		]

		const rows = authoritativeRows(transcript)
		process.stdout.write(
			`[EAC-07-C1-CONT04-C01-MALFORMED_ISOLATION] ${JSON.stringify({ authoritative: rows.length, texts: ids(rows) })}\n`,
		)
		expect(rows).toHaveLength(1)
		expect(ids(rows)[0]).toContain("report A")
	})

	it("C01_MODERN_MISSING_PROVENANCE_IS_INCOMPLETE: a modern proposal after the activation boundary with no record is NOT authoritative", () => {
		// The boundary precedes the proposal: this proposal is MODERN, so the
		// absence of a record is incomplete history — never fabricated authority.
		// This is what makes the writer establish the boundary at era start: if
		// the marker landed after the proposal's result, this proposal would be
		// misclassified as pre-activation legacy.
		const transcript = [historyMarker(), proposal("tc_modern_missing", "report missing"), toolResult("tc_modern_missing")]

		const rows = authoritativeRows(transcript)
		process.stdout.write(
			`[EAC-07-C1-CONT04-C01-MODERN_MISSING] ${JSON.stringify({ authoritative: rows.length, texts: ids(rows) })}\n`,
		)
		expect(rows).toHaveLength(0)
	})

	it("C04_CONTINUATION_COEXISTENCE: persist-only provenance never reaches the provider prompt while a genuine continuation is conserved", () => {
		// One REAL held proposal + persist-only authority provenance + a GENUINE
		// continuation-control record, all in the same transcript.
		const transcript = [
			historyMarker(),
			proposal("tc_coex_A", "report A"),
			toolResult("tc_coex_A"),
			provenance("tc_coex_A", "held"),
			legacyHoldControl(),
		]

		// ACTUAL model-facing construction — the same codec the provider prompt is
		// built from, not a `displayOnly` metadata assertion.
		const agentMessages = transcript.flatMap((message) => messageToAgentMessages(message as never))
		const serialized = JSON.stringify(agentMessages)

		const evidence = {
			logical_hold_attribution: 0,
			provenance_prompt_leakage: serialized.includes("completion_authority_provenance") ? 1 : 0,
			existing_continuation_delivery: serialized.includes("observe before re-issuing the completion") ? 1 : 0,
			agent_message_count: agentMessages.length,
		}
		evidence.logical_hold_attribution = authoritativeRows(transcript).length
		process.stdout.write(`[EAC-07-C1-CONT04-C04-COEXISTENCE] ${JSON.stringify(evidence)}\n`)

		// PROVENANCE_PROMPT_LEAKAGE = 0: neither the per-proposal record nor the
		// session-level marker can enter a model request.
		expect(evidence.provenance_prompt_leakage).toBe(0)
		// EXISTING_CONTINUATION_DELIVERY = CONSERVED: the genuine continuation is
		// still model-facing, so the provenance mechanism did not displace it.
		expect(evidence.existing_continuation_delivery).toBe(1)
		// LOGICAL_HOLD_ATTRIBUTION = 1: the single held proposal is withheld — no
		// fabricated authoritative completion.
		expect(evidence.logical_hold_attribution).toBe(0)
	})
})
