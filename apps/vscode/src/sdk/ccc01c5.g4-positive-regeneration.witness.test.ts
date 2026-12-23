/**
 * ACT-CLINEMM-CCC-01-C5 W3 — G4 POSITIVE VOLATILE ENVELOPE REGENERATION and
 * SAME-ENVELOPE CANONICAL MUTATION REFUSAL on the REAL persistence/admission
 * path (FileSessionService -> LocalRuntimeHost -> SdkSessionHistoryLoader).
 */
import { afterEach, describe, expect, it } from "vitest"
import { canonicalSourcePrefixKey } from "../../../../sdk/packages/core/src/session/models/session-compaction"
import { FileSessionService } from "../../../../sdk/packages/core/src/session/services/file-session-service"
import {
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
	typedProjection,
	wireProjectionOfPersisted,
} from "./ccc01c5.witness-harness"
import { SdkSessionHistoryLoader } from "./sdk-session-history-loader"

describe("ACT-CLINEMM-CCC-01-C5 G4-POSITIVE — regeneration and same-envelope refusal", () => {
	const rm = createRootManager("g4p")
	afterEach(() => rm.cleanup())

	it("G4-POSITIVE: regenerated volatile id/ts is adopted; same-envelope canonical mutation is refused with no summary leak", async () => {
		type Row = { name: string; mode: "regenerate" | "content" | "metadata" }
		const rows: Row[] = [
			{ name: "regenerate", mode: "regenerate" },
			{ name: "same-envelope-content", mode: "content" },
			{ name: "same-envelope-metadata", mode: "metadata" },
		]
		const receipts: Msg[] = []
		for (const row of rows) {
			const root = rm.newRoot(row.name)
			const sessionId = `ccc01c5-g4p-${row.name}`
			const base = await installCompactedWithTail({
				root,
				sessionId,
				distinctId: `ccc01c5-g4p-${row.name}-primary`,
				primarySummary: "C5-G4P-PRIMARY-SUMMARY",
				prefixTag: "G4P",
			})
			const persisted = (await base.primary.host.readSessionMessages(sessionId)) as Msg[]
			const sidecarBefore = readSidecar(base.primary.sidecarPath)
			const boundary = sidecarBefore.state.source_message_count
			const originalIds = persisted.map((m) => m.id)
			let mutated: Msg[]
			const freshService = new FileSessionService(root)
			if (row.mode === "regenerate") {
				mutated = persisted.map((m) => {
					const { id: _id, ts: _ts, ...rest } = m
					return rest
				})
			} else if (row.mode === "content") {
				mutated = persisted.map((m, i) =>
					i === 0 ? { ...m, content: [{ type: "text", text: "G4P-MUTATED-CANONICAL-CONTENT" }] } : m,
				)
			} else {
				mutated = persisted.map((m, i) => (i === 1 ? { ...m, metadata: { mutatedDurableField: true } } : m))
			}
			await freshService.persistSessionMessages(sessionId, mutated as never, SYSTEM_PROMPT)
			const transport = makeTransport()
			transport.setResponder(() => okResponse("G4P-SUCCESSOR-ANSWER", 140))
			const fresh = makeHarness({
				sessionsDir: root,
				sessionId,
				distinctId: `ccc01c5-g4p-${row.name}-successor`,
				transport,
				maxInputTokens: 40_000,
				compactionEnabled: true,
				summaryText: "C5-G4P-SUCCESSOR-SUMMARY",
			})
			const loader = new SdkSessionHistoryLoader()
			const reader = { readMessages: (id: string) => fresh.host.readSessionMessages(id) } as never
			const reloaded = (await loader.loadInitialMessages(reader, sessionId)) as unknown as Msg[]
			const diskBefore = (await fresh.host.readSessionMessages(sessionId)) as Msg[]
			const start = await fresh.host.startSession(
				startInputFor(fresh.config, {
					initialMessages: reloaded,
					prompt: `G4P-INSTRUCTION-${row.name}`,
					interactive: true,
				}),
			)
			expect(start.result?.finishReason).toBe("completed")
			expect(transport.getDispatchCount()).toBe(1)
			expect(fresh.summarizerCalls.length).toBe(0)
			const wire = transport.calls[0].messages
			const serialized = JSON.stringify(wire)
			const summaryOccurrences = occurrences(serialized, "C5-G4P-PRIMARY-SUMMARY")
			const sidecarAfter = readSidecar(base.primary.sidecarPath)
			expect(sidecarAfter.bytes).toBe(sidecarBefore.bytes)
			if (row.mode === "regenerate") {
				expect(summaryOccurrences).toBe(1)
				expect(serialized.includes("G4P-USER-0")).toBe(false)
				const tailBefore = diskBefore.slice(boundary)
				expect(typedProjection(wire)).toEqual([
					{ role: "system", content: SYSTEM_PROMPT },
					{ role: "user", content: "C5-G4P-PRIMARY-SUMMARY" },
					...tailBefore.flatMap((m) => wireProjectionOfPersisted(m)),
					{ role: "user", content: `G4P-INSTRUCTION-${row.name}` },
				])
				expect(canonicalPrefixConserved(persisted, diskBefore, persisted.length)).toBe(true)
				expect(canonicalViews(diskBefore, persisted.length)).toEqual(canonicalViews(persisted))
				expect(canonicalSourcePrefixKey(diskBefore.slice(0, boundary) as never)).toBe(
					sidecarBefore.state.source_prefix_hash,
				)
				const diskAfter = (await fresh.host.readSessionMessages(sessionId)) as Msg[]
				expect(typeof diskAfter[0].id).toBe("string")
				expect(typeof diskAfter[0].ts).toBe("number")
				expect(diskAfter[0].id).not.toBe(originalIds[0])
			} else {
				expect(summaryOccurrences).toBe(0)
				expect(serialized.includes("G4P-USER-1")).toBe(true)
				expect(canonicalSourcePrefixKey(diskBefore.slice(0, boundary) as never)).not.toBe(
					sidecarBefore.state.source_prefix_hash,
				)
			}
			const receipt = {
				case: row.name,
				dispatches: transport.getDispatchCount(),
				summaryOccurrences,
				prefixReplayed: serialized.includes("G4P-USER-1"),
				sidecarUnchanged: sidecarAfter.sha256 === sidecarBefore.sha256,
				boundary,
			}
			receipts.push(receipt)
			console.log("G4-POSITIVE row", JSON.stringify(receipt))
		}
		console.log("G4-POSITIVE matrix", JSON.stringify(receipts))
		expect(receipts.length).toBe(rows.length)
	})
})
