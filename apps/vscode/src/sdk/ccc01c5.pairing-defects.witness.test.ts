/**
 * ACT-CLINEMM-CCC-01-C5 W3 — genuine pairing defects (missing / duplicate /
 * out-of-order) at the real SdkSessionHistoryLoader sanitizer -> real
 * provider adapter path, distinguishing repaired valid wire from rejected
 * invalid input.
 */
import { afterEach, describe, expect, it } from "vitest"
import { FileSessionService } from "../../../../sdk/packages/core/src/session/services/file-session-service"
import {
	assistantText,
	assistantWithToolUses,
	createRootManager,
	type Msg,
	makeHarness,
	makeTransport,
	occurrences,
	okResponse,
	SYSTEM_PROMPT,
	startInputFor,
	toolResultUser,
	userText,
} from "./ccc01c5.witness-harness"
import { SdkSessionHistoryLoader } from "./sdk-session-history-loader"

async function seedSession(root: string, sessionId: string) {
	const transport = makeTransport()
	transport.setResponder(() => okResponse("DEFECT-SEED-ANSWER", 80))
	const seed = makeHarness({
		sessionsDir: root,
		sessionId,
		distinctId: `ccc01c5-defect-${sessionId}-seed`,
		transport,
		maxInputTokens: 40_000,
		compactionEnabled: true,
		summaryText: "C5-DEFECT-SEED-SUMMARY",
	})
	await seed.host.startSession(
		startInputFor(seed.config, { initialMessages: [userText("DEFECT-SEED", "seed0")], interactive: true }),
	)
	const turn = await seed.host.runTurn({ sessionId, prompt: "DEFECT-SEED-PROMPT" })
	expect(turn?.finishReason).toBe("completed")
	return seed
}

describe("ACT-CLINEMM-CCC-01-C5 PAIRING — real sanitizer -> adapter defect controls", () => {
	const rm = createRootManager("def")
	afterEach(() => rm.cleanup())

	it("PAIRING: missing, duplicate and out-of-order defects are repaired to valid association at the real adapter", async () => {
		type Row = {
			name: "missing" | "duplicate" | "out-of-order"
			history: Msg[]
			expectedIds: string[]
			markers: Array<{ text: string; count: number }>
		}
		const rows: Row[] = [
			{
				name: "missing",
				history: [
					userText("DEFECT-MISSING-SEED", "dm0"),
					assistantWithToolUses(["defect_m1", "defect_m2"]),
					toolResultUser("defect_m1", "DEFECT-M1-OWN"),
					assistantText("DEFECT-MISSING-END", "dm_end"),
				],
				expectedIds: ["defect_m1", "defect_m2"],
				markers: [{ text: "DEFECT-M1-OWN", count: 1 }],
			},
			{
				name: "duplicate",
				history: [
					userText("DEFECT-DUP-SEED", "dd0"),
					assistantWithToolUses(["defect_d1", "defect_d2"]),
					toolResultUser("defect_d1", "DEFECT-D1-FIRST"),
					toolResultUser("defect_d1", "DEFECT-D1-DUPLICATE"),
					toolResultUser("defect_d2", "DEFECT-D2-OWN"),
					assistantText("DEFECT-DUP-END", "dd_end"),
				],
				expectedIds: ["defect_d1", "defect_d2"],
				markers: [
					{ text: "DEFECT-D1-FIRST", count: 1 },
					{ text: "DEFECT-D1-DUPLICATE", count: 0 },
					{ text: "DEFECT-D2-OWN", count: 1 },
				],
			},
			{
				name: "out-of-order",
				history: [
					userText("DEFECT-OOO-SEED", "do0"),
					assistantWithToolUses(["defect_o1", "defect_o2"]),
					toolResultUser("defect_o2", "DEFECT-O2-OWN"),
					toolResultUser("defect_o1", "DEFECT-O1-OWN"),
					assistantText("DEFECT-OOO-END", "do_end"),
				],
				expectedIds: ["defect_o1", "defect_o2"],
				markers: [
					{ text: "DEFECT-O2-OWN", count: 1 },
					{ text: "DEFECT-O1-OWN", count: 1 },
				],
			},
		]
		const receipts: Msg[] = []
		for (const row of rows) {
			const root = rm.newRoot(row.name)
			const sessionId = `ccc01c5-defect-${row.name}`
			await seedSession(root, sessionId)
			const service = new FileSessionService(root)
			await service.persistSessionMessages(sessionId, row.history as never, SYSTEM_PROMPT)
			const transport = makeTransport()
			transport.setResponder(() => okResponse(`DEFECT-ANSWER-${row.name}`, 90))
			const fresh = makeHarness({
				sessionsDir: root,
				sessionId,
				distinctId: `ccc01c5-defect-${row.name}-successor`,
				transport,
				maxInputTokens: 40_000,
				compactionEnabled: true,
				summaryText: "C5-DEFECT-SUCCESSOR-SUMMARY",
			})
			const loader = new SdkSessionHistoryLoader()
			const reader = { readMessages: (id: string) => fresh.host.readSessionMessages(id) } as never
			const reloaded = (await loader.loadInitialMessages(reader, sessionId)) as unknown as Msg[]
			const start = await fresh.host.startSession(
				startInputFor(fresh.config, {
					initialMessages: reloaded,
					prompt: `DEFECT-INSTRUCTION-${row.name}`,
					interactive: true,
				}),
			)
			expect(start.result?.finishReason).toBe("completed")
			expect(transport.getDispatchCount()).toBe(1)
			expect(fresh.summarizerCalls.length).toBe(0)
			const wire = transport.calls[0].messages
			const serialized = JSON.stringify(wire)
			const toolMessages = wire.filter((m) => m.role === "tool")
			expect(toolMessages.map((m) => m.tool_call_id)).toEqual(row.expectedIds)
			expect(toolMessages.length).toBe(row.expectedIds.length)
			for (const marker of row.markers) {
				expect(occurrences(serialized, marker.text)).toBe(marker.count)
			}
			if (row.name === "missing") {
				const m1 = toolMessages.find((m) => m.tool_call_id === "defect_m1")
				const m2 = toolMessages.find((m) => m.tool_call_id === "defect_m2")
				expect(JSON.stringify(m1?.content)).toContain("DEFECT-M1-OWN")
				expect(JSON.stringify(m2?.content).includes("DEFECT-M1-OWN")).toBe(false)
				expect(m2?.content).toBeTruthy()
			}
			if (row.name === "duplicate") {
				const d1 = toolMessages.find((m) => m.tool_call_id === "defect_d1")
				const d2 = toolMessages.find((m) => m.tool_call_id === "defect_d2")
				expect(JSON.stringify(d1?.content)).toContain("DEFECT-D1-FIRST")
				expect(JSON.stringify(d1?.content).includes("DEFECT-D1-DUPLICATE")).toBe(false)
				expect(JSON.stringify(d2?.content)).toContain("DEFECT-D2-OWN")
			}
			if (row.name === "out-of-order") {
				const o1 = toolMessages.find((m) => m.tool_call_id === "defect_o1")
				const o2 = toolMessages.find((m) => m.tool_call_id === "defect_o2")
				expect(JSON.stringify(o1?.content)).toContain("DEFECT-O1-OWN")
				expect(JSON.stringify(o2?.content)).toContain("DEFECT-O2-OWN")
			}
			const receipt = {
				case: row.name,
				contract: "REPAIRED_VALID_WIRE_PROVIDER_REQUEST_OCCURRED",
				dispatches: transport.getDispatchCount(),
				providerRequestOccurred: transport.getDispatchCount() === 1,
				toolCallIds: toolMessages.map((m) => m.tool_call_id),
				toolContents: toolMessages.map((m) => wireTextOf(m)),
				markerCounts: row.markers.map((m) => occurrences(serialized, m.text)),
				summarizerCalls: fresh.summarizerCalls.length,
			}
			receipts.push(receipt)
			console.log("PAIRING row", JSON.stringify(receipt))
		}
		console.log("PAIRING matrix", JSON.stringify(receipts))
		expect(receipts.length).toBe(rows.length)
	})
})

function wireTextOf(message: Msg): string {
	const content = message?.content
	return typeof content === "string" ? content : JSON.stringify(content ?? "")
}
