/**
 * ACT-CLINEMM-CCC-01-C5 W3 — G4 equal-value distinct-occurrence nuance through
 * the REAL codec, persistence and compaction admission path.
 */
import { afterEach, describe, expect, it } from "vitest"
import { canonicalSourcePrefixKey } from "../../../../sdk/packages/core/src/session/models/session-compaction"
import { FileSessionService } from "../../../../sdk/packages/core/src/session/services/file-session-service"
import {
	assistantText,
	canonicalPrefixConserved,
	canonicalView,
	canonicalViews,
	createRootManager,
	type Msg,
	makeHarness,
	makeTransport,
	occurrences,
	okResponse,
	readSidecar,
	SYSTEM_PROMPT,
	startInputFor,
	typedProjection,
	userText,
	wireProjectionOfPersisted,
} from "./ccc01c5.witness-harness"
import { SdkSessionHistoryLoader } from "./sdk-session-history-loader"

const EQ = "G4E-EQUAL-USER-VALUE"
const EQ_TAIL = "G4E-EQUAL-TAIL-VALUE"

async function installEqualPrefix(root: string, sessionId: string, distinctId: string) {
	const transport = makeTransport()
	const primary = makeHarness({
		sessionsDir: root,
		sessionId,
		distinctId,
		transport,
		maxInputTokens: 1500,
		compactionEnabled: true,
		summaryText: "C5-G4E-PRIMARY-SUMMARY",
	})
	const filler: Msg[] = []
	for (let i = 0; i < 10; i += 1) {
		filler.push(userText(`G4E-USER-${i} ${"x".repeat(400)}`, `u${i}`))
		filler.push(assistantText(`G4E-ASSISTANT-${i} ${"y".repeat(400)}`, `a${i}`))
	}
	const canonical: Msg[] = [...filler, userText(EQ, "eq1"), userText(EQ, "eq2"), assistantText("G4E-EQUAL-AFTER", "ea1")]
	transport.setResponder(() => okResponse("G4E-ANSWER-1", 360))
	await primary.host.startSession(startInputFor(primary.config, { initialMessages: canonical, interactive: true }))
	const turn = await primary.host.runTurn({ sessionId, prompt: "G4E-FIRST-PROMPT" })
	expect(turn?.finishReason).toBe("completed")
	expect(primary.summarizerCalls.length).toBe(1)
	const installed = readSidecar(primary.sidecarPath)
	return { primary, installed }
}

async function runFresh(root: string, sessionId: string, distinctId: string, name: string) {
	const transport = makeTransport()
	transport.setResponder(() => okResponse("G4E-SUCCESSOR-ANSWER", 140))
	const fresh = makeHarness({
		sessionsDir: root,
		sessionId,
		distinctId,
		transport,
		maxInputTokens: 40_000,
		compactionEnabled: true,
		summaryText: "C5-G4E-SUCCESSOR-SUMMARY",
	})
	const loader = new SdkSessionHistoryLoader()
	const reader = { readMessages: (id: string) => fresh.host.readSessionMessages(id) } as never
	const reloaded = (await loader.loadInitialMessages(reader, sessionId)) as unknown as Msg[]
	const diskBefore = (await fresh.host.readSessionMessages(sessionId)) as Msg[]
	const start = await fresh.host.startSession(
		startInputFor(fresh.config, {
			initialMessages: reloaded,
			prompt: `G4E-INSTRUCTION-${name}`,
			interactive: true,
		}),
	)
	expect(start.result?.finishReason).toBe("completed")
	expect(transport.getDispatchCount()).toBe(1)
	return { fresh, transport, diskBefore, diskAfter: (await fresh.host.readSessionMessages(sessionId)) as Msg[] }
}

describe("ACT-CLINEMM-CCC-01-C5 G4-EQUAL — equal-value ordered occurrences", () => {
	const rm = createRootManager("g4e")
	afterEach(() => rm.cleanup())

	it("G4-EQUAL: equal canonical values preserve order/cardinality; reorder/cardinality change and visible equal tail are honoured", async () => {
		type Row = { name: string; mode: "swap-equal" | "reorder-unequal" | "remove-one" | "equal-tail" }
		const rows: Row[] = [
			{ name: "swap-equal", mode: "swap-equal" },
			{ name: "reorder-unequal", mode: "reorder-unequal" },
			{ name: "remove-one", mode: "remove-one" },
			{ name: "equal-tail", mode: "equal-tail" },
		]
		const receipts: Msg[] = []
		for (const row of rows) {
			const root = rm.newRoot(row.name)
			const sessionId = `ccc01c5-g4e-${row.name}`
			const { primary, installed } = await installEqualPrefix(root, sessionId, `ccc01c5-g4e-${row.name}-primary`)
			const boundary = installed.state.source_message_count
			const persisted = (await primary.host.readSessionMessages(sessionId)) as Msg[]
			const keyOf = (msgs: Msg[]) => canonicalSourcePrefixKey(msgs.slice(0, boundary) as never)
			const countEq = (msgs: Msg[], marker: string) =>
				msgs.filter((m) => JSON.stringify(m.content ?? "").includes(marker)).length
			expect(keyOf(persisted)).toBe(installed.state.source_prefix_hash)
			expect(canonicalViews(persisted.slice(20, 22))).toEqual([canonicalView(persisted[20]), canonicalView(persisted[21])])
			expect(countEq(persisted, EQ)).toBe(2)
			const service = new FileSessionService(root)
			const serializedPersisted = JSON.stringify(persisted)
			let expectedKeyRelation: "equal" | "changed" = "equal"
			let expectedSummary = 1
			let expectedEqCount = 2
			let mutated: Msg[]
			if (row.mode === "swap-equal") {
				mutated = persisted.map((m) => ({ ...m }))
				const tmp = mutated[20]
				mutated[20] = mutated[21]
				mutated[21] = tmp
			} else if (row.mode === "reorder-unequal") {
				mutated = persisted.map((m) => ({ ...m }))
				const tmp = mutated[0]
				mutated[0] = mutated[1]
				mutated[1] = tmp
				expectedKeyRelation = "changed"
				expectedSummary = 0
			} else if (row.mode === "remove-one") {
				mutated = persisted.filter((_, i) => i !== 21)
				expectedKeyRelation = "changed"
				expectedSummary = 0
				expectedEqCount = 1
			} else {
				mutated = [...persisted, userText(EQ_TAIL, "et1"), userText(EQ_TAIL, "et2")]
			}
			await service.persistSessionMessages(sessionId, mutated as never, SYSTEM_PROMPT)
			if (row.mode !== "equal-tail") {
				expect(keyOf(mutated) === installed.state.source_prefix_hash).toBe(expectedKeyRelation === "equal")
			}
			const r = await runFresh(root, sessionId, `ccc01c5-g4e-${row.name}-successor`, row.name)
			const wire = r.transport.calls[0].messages
			const serializedWire = JSON.stringify(wire)
			const summaryOccurrences = occurrences(serializedWire, "C5-G4E-PRIMARY-SUMMARY")
			const prefixReplayed = serializedWire.includes("G4E-USER-1")
			const sidecarAfter = readSidecar(primary.sidecarPath)
			expect(sidecarAfter.bytes).toBe(installed.bytes)
			if (row.mode === "equal-tail") {
				expect(summaryOccurrences).toBe(1)
				expect(prefixReplayed).toBe(false)
				expect(occurrences(serializedWire, EQ_TAIL)).toBe(2)
				expect(canonicalViews(r.diskBefore, persisted.length)).toEqual(canonicalViews(persisted))
				expect(canonicalPrefixConserved(persisted, r.diskBefore, persisted.length)).toBe(true)
				const tailBefore = r.diskBefore.slice(boundary)
				expect(typedProjection(wire)).toEqual([
					{ role: "system", content: SYSTEM_PROMPT },
					{ role: "user", content: "C5-G4E-PRIMARY-SUMMARY" },
					...tailBefore.flatMap((m) => wireProjectionOfPersisted(m)),
					{ role: "user", content: `G4E-INSTRUCTION-${row.name}` },
				])
				const projectedEq = wire.filter((m) => JSON.stringify(m).includes(EQ_TAIL))
				expect(projectedEq.length).toBe(2)
			} else {
				expect(summaryOccurrences).toBe(expectedSummary)
				expect(prefixReplayed).toBe(expectedSummary === 0)
				expect(countEq(r.diskBefore, EQ)).toBe(expectedEqCount)
				if (expectedSummary === 1) {
					expect(canonicalPrefixConserved(persisted, r.diskBefore, persisted.length)).toBe(true)
				}
			}
			const receipt = {
				case: row.mode,
				dispatches: r.transport.getDispatchCount(),
				summaryOccurrences,
				prefixReplayed,
				equalPrefixOccurrences: countEq(r.diskBefore, EQ),
				equalTailOccurrences: occurrences(serializedWire, EQ_TAIL),
				sidecarUnchanged: sidecarAfter.bytes === installed.bytes,
				persistedBytes: serializedPersisted.length,
			}
			receipts.push(receipt)
			console.log("G4-EQUAL row", JSON.stringify(receipt))
		}
		console.log("G4-EQUAL matrix", JSON.stringify(receipts))
		expect(receipts.length).toBe(rows.length)
	})
})
