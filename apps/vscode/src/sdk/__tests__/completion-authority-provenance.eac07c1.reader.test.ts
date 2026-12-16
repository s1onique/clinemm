/**
 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-01 — IDENTITY-BOUND historical restoration.
 *
 * Drives the REAL restoration path `sdkMessagesToClineMessages` over a synthetic
 * PERSISTED transcript. No coordinator, no provider: the subject is the reader's
 * attribution of the authoritative completion marker.
 *
 * Defects pinned:
 *
 *   F01  Attribution used to be purely POSITIONAL: "a runtime-control between
 *        this tool_result and the next completion tool_use". A durable record
 *        naming proposal A that was written AFTER proposal B therefore revoked
 *        or promoted the wrong proposal. Attribution must consume the proposal's
 *        OWN identity (`completionId` === completion tool-call id).
 *
 *   F04  A hold used to be a permanent tombstone in the durable record: nothing
 *        could express that the SAME proposal was later authorized. `state`
 *        must conserve `PROPOSED → HELD → COMMITTED`.
 */

import type { MessageWithMetadata as SdkMessage } from "@cline/llms"
import { describe, expect, it } from "vitest"
import { sdkMessagesToClineMessages } from "../message-translator"

/** A persisted assistant completion proposal. */
function proposal(toolCallId: string, result: string): SdkMessage {
	return {
		role: "assistant",
		content: [{ type: "tool_use", id: toolCallId, name: "submit_and_exit", input: { result } }],
	} as unknown as SdkMessage
}

/** The matching persisted tool result. */
function toolResult(toolCallId: string): SdkMessage {
	return {
		role: "user",
		content: [{ type: "tool_result", tool_use_id: toolCallId, content: "ok" }],
	} as unknown as SdkMessage
}

/** A host-owned durable completion-authority provenance record. */
function provenance(toolCallId: string, state: "held" | "committed"): SdkMessage {
	return {
		role: "user",
		content: [{ type: "text", text: `[runtime-control] ${toolCallId} ${state}` }],
		metadata: {
			displayOnly: true,
			displayRole: "system",
			runtimeAuthority: "host_runtime_control",
			kind: "completion_authority_provenance",
			completionAuthorityProvenance: {
				sessionId: "s1",
				taskId: "s1",
				completionId: toolCallId,
				episodeEpoch: 1,
				state,
			},
		},
	} as unknown as SdkMessage
}

/** Rows the webview's primary authority path treats as authoritative successes. */
function authoritativeRows(messages: SdkMessage[]) {
	return sdkMessagesToClineMessages(messages).filter(
		(row) => row.say === "completion_result" && row.isAuthoritativelyCompletedResult === true,
	)
}

describe("EAC-07-C1-CONT01 — identity-bound completion restoration", () => {
	it("T04/F01 — a DELAYED provenance record for A does not demote the later committed B", () => {
		const transcript = [
			proposal("A", "report A"),
			toolResult("A"),
			proposal("B", "report B"),
			toolResult("B"),
			// B is committed, and A's hold record arrives AFTER B was written.
			provenance("B", "committed"),
			provenance("A", "held"),
		]

		const rows = authoritativeRows(transcript)
		// Exactly one authoritative report, and it is B's.
		expect(rows).toHaveLength(1)
		expect(rows[0].text).toContain("report B")
	})

	it("T05/F04 — the SAME proposal held then committed is authoritative", () => {
		const transcript = [proposal("A", "report A"), toolResult("A"), provenance("A", "held"), provenance("A", "committed")]

		const rows = authoritativeRows(transcript)
		expect(rows).toHaveLength(1)
		expect(rows[0].text).toContain("report A")
	})

	it("T06/F04 — held A and committed B: only B is authoritative", () => {
		const transcript = [
			proposal("A", "report A"),
			toolResult("A"),
			provenance("A", "held"),
			proposal("B", "report B"),
			toolResult("B"),
			provenance("B", "committed"),
		]

		const rows = authoritativeRows(transcript)
		expect(rows).toHaveLength(1)
		expect(rows[0].text).toContain("report B")
	})

	it("R02-shape — a held attempt plus a committed attempt restores exactly ONE success", () => {
		// The entry behaviour restored TWO (both attempts rendered as successes).
		const transcript = [
			proposal("A", "report A"),
			toolResult("A"),
			provenance("A", "held"),
			proposal("B", "report B"),
			toolResult("B"),
			provenance("B", "committed"),
		]

		expect(authoritativeRows(transcript)).toHaveLength(1)
	})
})
