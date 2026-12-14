// ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03 (EAC-03)
//
// W1 actual-persistence round-trip witness.
//
// The EAC-02A predecessor witness (execution-authority-convergence02a...)
// built the restoration transcript by hand and set `h.transcript` directly.
// The standing evidence correction is that this is NOT the durable storage.
//
// This witness closes that gap WITHOUT hand-building the serialized payload:
// it drives the REAL production durable writer (`buildMessagesFilePayload`,
// the exact serializer `SessionManifestStore.persistSessionMessages` calls)
// over a transcript, stringifies to the on-disk `messages.json` byte form,
// parses it back, and feeds the parsed messages to the REAL production
// restoration translator (`sdkMessagesToClineMessages`).
//
// If RED reproduces here it is a defect at the ACTUAL persistence boundary,
// not an artifact of a synthetic transcript.

// REAL production durable serialization (what SessionManifestStore writes to
// messages.json), consumed through the supported `@cline/core` package boundary
// instead of a deep `sdk/packages/core/src/...` source import — the source edge
// pulled the SDK implementation graph into this project's rootDir (166× TS6059).
import { buildMessagesFilePayload } from "@cline/core"
import { describe, expect, it } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
// REAL production restoration translator.
import { sdkMessagesToClineMessages } from "../message-translator"

interface ClineMessage {
	ts: number
	type: "say" | "ask"
	say?: string
	ask?: string
	text?: string
	partial?: boolean
	isAuthoritativelyCompletedResult?: boolean
}

interface TranscriptBlock {
	type: string
	[key: string]: unknown
}

interface TranscriptMessage {
	role: "user" | "assistant"
	content: TranscriptBlock[]
	metadata?: { runtimeAuthority?: string; kind?: string }
}

const isFinalizedCompletion = (m: ClineMessage): boolean => m.say === "completion_result" && m.partial !== true
const isSuccessCard = (m: ClineMessage): boolean => isFinalizedCompletion(m) && m.isAuthoritativelyCompletedResult === true

const CONTEXT = {
	agent: "lead" as const,
	sessionId: "sess-eac03-rt",
	origin: { source: "user", mode: "act", sessionId: "sess-eac03-rt" },
}

/** One persisted completion attempt: assistant tool_use + user tool_result. */
function completionAttempt(toolUseId: string, summary: string): TranscriptMessage[] {
	return [
		{ role: "assistant", content: [{ type: "tool_use", id: toolUseId, name: "submit_and_exit", input: { summary } }] },
		{
			role: "user",
			content: [{ type: "tool_result", tool_use_id: toolUseId, content: [{ type: "text", text: "acknowledged" }] }],
		},
	]
}

/** The incumbent held runtime-control user message (the only classification input restoration reads). */
function runtimeControl(): TranscriptMessage {
	return {
		role: "user",
		content: [{ type: "text", text: "continue: observe before re-issuing completion" }],
		metadata: { runtimeAuthority: "host_runtime_control", kind: "completion_continuation_control" },
	}
}

const base = (): TranscriptMessage[] => [{ role: "user", content: [{ type: "text", text: "drive the task to completion" }] }]

/** Serialize with the REAL writer, then read back with the REAL translator on identical bytes. */
function roundTrip(transcript: TranscriptMessage[]): { rows: ClineMessage[]; bytes: string } {
	const payload = buildMessagesFilePayload({
		updatedAt: "2026-12-14T00:00:00.000Z",
		context: CONTEXT,
		messages: transcript as never,
	})
	const bytes = `${JSON.stringify(payload, null, 2)}\n`
	const parsed = JSON.parse(bytes) as { messages: TranscriptMessage[] }
	const rows = sdkMessagesToClineMessages(parsed.messages as never, new MessageIdMinter()) as unknown as ClineMessage[]
	return { rows, bytes }
}

describe("EAC-03 W1 persistence round-trip (real writer + real reader)", () => {
	it("R01-RT: one attempt round-trips to exactly one authorized success", () => {
		const { rows } = roundTrip([...base(), ...completionAttempt("call-1", "done")])
		expect(rows.filter(isSuccessCard)).toHaveLength(1)
	})

	it("R02-RT (RED): two attempts with no held marker between them restore TWO success cards after real serialization", () => {
		// Pinned INCORRECT outcome — proves the defect reaches the ACTUAL durable
		// boundary (writer + reader on identical bytes), not a hand-built transcript.
		const { rows } = roundTrip([...base(), ...completionAttempt("call-1", "done"), ...completionAttempt("call-2", "done")])
		expect(rows.filter(isSuccessCard)).toHaveLength(2)
	})

	it("R02-D-RT: the real held runtime-control marker survives serialization and collapses hydrated success to one", () => {
		const { rows } = roundTrip([
			...base(),
			...completionAttempt("call-1", "done"),
			runtimeControl(),
			...completionAttempt("call-2", "done"),
		])
		expect(rows.filter(isSuccessCard)).toHaveLength(1)
	})

	it("the runtime-control metadata is preserved verbatim on the wire", () => {
		const { bytes } = roundTrip([...base(), runtimeControl()])
		const parsed = JSON.parse(bytes) as { messages: TranscriptMessage[] }
		const marker = parsed.messages.find((m) => m.metadata?.kind === "completion_continuation_control")
		expect(marker, "runtime-control metadata must survive the JSON round-trip").toBeTruthy()
		expect(marker?.metadata?.runtimeAuthority).toBe("host_runtime_control")
	})
})
