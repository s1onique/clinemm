/**
 * ACT-CLINEMM-CCC-01-C5 W3 — visible-tail split tool-result wire variants on
 * an ADOPTED compaction state: real serializer/adapter, exact tool_call_id
 * association, per-result value/order/occurrence, durable prefix conservation.
 */
import { afterEach, describe, expect, it } from "vitest"
import { canonicalSourcePrefixKey } from "../../../../sdk/packages/core/src/session/models/session-compaction"
import { FileSessionService } from "../../../../sdk/packages/core/src/session/services/file-session-service"
import {
	assistantText,
	assistantWithToolUses,
	canonicalPrefixConserved,
	canonicalViews,
	createRootManager,
	installCompactedWithTail,
	type Msg,
	makeHarness,
	makeTransport,
	occurrences,
	okResponse,
	readSidecar,
	SYSTEM_PROMPT,
	startInputFor,
	toolResultUser,
	wireToolCalls,
} from "./ccc01c5.witness-harness"
import { SdkSessionHistoryLoader } from "./sdk-session-history-loader"

describe("ACT-CLINEMM-CCC-01-C5 WIRE — visible-tail split results on adopted state", () => {
	const rm = createRootManager("wv")
	afterEach(() => rm.cleanup())

	it("WIRE-VARIANTS: split tool results with/without prepopulated name survive real serialization and durable readback", async () => {
		type Row = { name: string; name1: boolean; name2: boolean }
		const rows: Row[] = [
			{ name: "mixed-name", name1: true, name2: false },
			{ name: "both-name", name1: true, name2: true },
			{ name: "no-name", name1: false, name2: false },
		]
		const receipts: Msg[] = []
		for (const row of rows) {
			const root = rm.newRoot(row.name)
			const sessionId = `ccc01c5-wv-${row.name}`
			const tag = "WV"
			const base = await installCompactedWithTail({
				root,
				sessionId,
				distinctId: `ccc01c5-wv-${row.name}-primary`,
				primarySummary: "C5-WV-PRIMARY-SUMMARY",
				prefixTag: tag,
			})
			const installed = readSidecar(base.primary.sidecarPath)
			const boundary = installed.state.source_message_count
			const persisted = (await base.primary.host.readSessionMessages(sessionId)) as Msg[]
			const call1 = `wv_call_${row.name}_1`
			const call2 = `wv_call_${row.name}_2`
			const m1 = `WV-${row.name}-RESULT-ONE`
			const m2 = `WV-${row.name}-RESULT-TWO`
			const tail: Msg[] = [
				assistantWithToolUses([call1, call2], "run_commands"),
				toolResultUser(call1, m1, row.name1 ? "run_commands" : undefined),
				toolResultUser(call2, m2, row.name2 ? "run_commands" : undefined),
				assistantText(`WV-${row.name}-AFTER-TOOLS`, "a_visible_after"),
			]
			const service = new FileSessionService(root)
			await service.persistSessionMessages(sessionId, [...persisted, ...tail] as never, SYSTEM_PROMPT)
			const transport = makeTransport()
			transport.setResponder(() => okResponse("WV-SUCCESSOR-ANSWER", 100))
			const fresh = makeHarness({
				sessionsDir: root,
				sessionId,
				distinctId: `ccc01c5-wv-${row.name}-successor`,
				transport,
				maxInputTokens: 40_000,
				compactionEnabled: true,
				summaryText: "C5-WV-SUCCESSOR-SUMMARY",
			})
			const loader = new SdkSessionHistoryLoader()
			const reader = { readMessages: (id: string) => fresh.host.readSessionMessages(id) } as never
			const reloaded = (await loader.loadInitialMessages(reader, sessionId)) as unknown as Msg[]
			const diskBefore = (await fresh.host.readSessionMessages(sessionId)) as Msg[]
			const start = await fresh.host.startSession(
				startInputFor(fresh.config, {
					initialMessages: reloaded,
					prompt: `WV-INSTRUCTION-${row.name}`,
					interactive: true,
				}),
			)
			expect(start.result?.finishReason).toBe("completed")
			expect(transport.getDispatchCount()).toBe(1)
			expect(fresh.summarizerCalls.length).toBe(0)
			const wire = transport.calls[0].messages
			const serialized = JSON.stringify(wire)
			const summaryOccurrences = occurrences(serialized, "C5-WV-PRIMARY-SUMMARY")
			expect(summaryOccurrences).toBe(1)
			expect(serialized.includes("WV-USER-0")).toBe(false)
			const toolMessages = wire.filter((m) => m.role === "tool")
			expect(toolMessages.length).toBe(2)
			expect(toolMessages.map((m) => m.tool_call_id)).toEqual([call1, call2])
			for (let i = 0; i < 2; i += 1) {
				const own = i === 0 ? m1 : m2
				const other = i === 0 ? m2 : m1
				const content = JSON.stringify(toolMessages[i].content)
				expect(content).toContain(own)
				expect(content.includes(other)).toBe(false)
				expect(occurrences(serialized, own)).toBe(1)
			}
			const callAssistants = wire.filter((m) => Array.isArray(m.tool_calls) && m.tool_calls.length > 0)
			expect(callAssistants.length).toBe(1)
			expect(wireToolCalls(callAssistants[0])).toEqual([
				{ id: call1, name: "run_commands" },
				{ id: call2, name: "run_commands" },
			])
			const callIdx = wire.indexOf(callAssistants[0])
			const toolIdx1 = wire.indexOf(toolMessages[0])
			const toolIdx2 = wire.indexOf(toolMessages[1])
			const afterIdx = wire.findIndex((m) => JSON.stringify(m).includes(`WV-${row.name}-AFTER-TOOLS`))
			expect(callIdx).toBeLessThan(toolIdx1)
			expect(toolIdx1).toBeLessThan(toolIdx2)
			expect(toolIdx2).toBeLessThan(afterIdx)
			expect(wire[wire.length - 1]?.role).toBe("user")
			expect(JSON.stringify(wire[wire.length - 1])).toContain(`WV-INSTRUCTION-${row.name}`)
			expect(toolMessages.every((m) => !("name" in m) || m.name === null || m.name === undefined)).toBe(true)
			const sidecarAfter = readSidecar(base.primary.sidecarPath)
			expect(sidecarAfter.bytes).toBe(installed.bytes)
			expect(canonicalPrefixConserved(persisted, diskBefore, persisted.length)).toBe(true)
			expect(canonicalViews(diskBefore, persisted.length)).toEqual(canonicalViews(persisted))
			expect(canonicalSourcePrefixKey(diskBefore.slice(0, boundary) as never)).toBe(installed.state.source_prefix_hash)
			const durableTail = diskBefore.slice(persisted.length)
			const d1 = durableTail.find((m) => JSON.stringify(m).includes(m1))
			const d2 = durableTail.find((m) => JSON.stringify(m).includes(m2))
			expect(d1 !== undefined && d2 !== undefined).toBe(true)
			const durableName1 = occurrences(JSON.stringify(d1?.content ?? d1), "run_commands") > 0
			const durableName2 = occurrences(JSON.stringify(d2?.content ?? d2), "run_commands") > 0
			expect(durableName1).toBe(row.name1)
			expect(durableName2).toBe(row.name2)
			const diskAfter = (await fresh.host.readSessionMessages(sessionId)) as Msg[]
			expect(diskAfter.length).toBe(diskBefore.length + 3)
			expect(canonicalPrefixConserved(persisted, diskAfter, persisted.length)).toBe(true)
			const durableTailAfter = diskAfter.slice(persisted.length, diskBefore.length)
			expect(durableTailAfter.map((m) => JSON.stringify(m).includes(m1))).toEqual([false, true, false, false])
			expect(durableTailAfter.map((m) => JSON.stringify(m).includes(m2))).toEqual([false, false, true, false])
			const receipt = {
				case: row.name,
				toolCallIds: toolMessages.map((m) => m.tool_call_id),
				wireToolNames: toolMessages.map((m) => m.name ?? null),
				durableName1,
				durableName2,
				occurrences: [occurrences(serialized, m1), occurrences(serialized, m2)],
				summaryOccurrences,
				dispatches: transport.getDispatchCount(),
				prefixConserved: canonicalPrefixConserved(persisted, diskBefore, persisted.length),
				sidecarUnchanged: sidecarAfter.bytes === installed.bytes,
				boundary,
				diskBefore: diskBefore.length,
				diskAfter: diskAfter.length,
			}
			receipts.push(receipt)
			console.log("WIRE row", JSON.stringify(receipt))
		}
		console.log("WIRE matrix", JSON.stringify(receipts))
		expect(receipts.length).toBe(rows.length)
	})
})
