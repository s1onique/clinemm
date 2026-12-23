/**
 * ACT-CLINEMM-CCC-01-C5 W3 — G6: durable acknowledgement observed BEFORE an
 * actual active production Cancel, then a FRESH FileSessionService/host/loader
 * adopts the committed sidecar, regenerates volatile envelopes and dispatches
 * the exact projection WITHOUT rollback or re-summarization below trigger.
 */
import { readFileSync } from "node:fs"
import { afterEach, describe, expect, it } from "vitest"
import { parseSessionCompactionState } from "../../../../sdk/packages/core/src/session/models/session-compaction"
import { FileSessionService } from "../../../../sdk/packages/core/src/session/services/file-session-service"
import {
	assistantText,
	assistantWithToolUses,
	canonicalPrefixConserved,
	createRootManager,
	type Msg,
	makeHarness,
	makeTransport,
	occurrences,
	okResponse,
	readSidecar,
	SYSTEM_PROMPT,
	sha256,
	startInputFor,
	toolResultUser,
	typedProjection,
	userText,
	waitFor,
	wireProjectionOfPersisted,
} from "./ccc01c5.witness-harness"
import { SdkSessionHistoryLoader } from "./sdk-session-history-loader"

describe("ACT-CLINEMM-CCC-01-C5 G6 — cancellation after durable acknowledgement", () => {
	const rm = createRootManager("g6")
	afterEach(() => rm.cleanup())

	it("G6: durable ack precedes active cancel; fresh restore adopts committed bytes with volatile regeneration and no re-summarization", async () => {
		const root = rm.newRoot("durable-ack")
		const sessionId = "ccc01c5-g6-durable-ack"
		const sidecarPath = `${root}/${sessionId}/${sessionId}.compaction.json`
		const timeline: string[] = []
		const trace: Msg[] = []
		const realBackend = new FileSessionService(root)
		const originalPersist = realBackend.persistSessionCompactionState.bind(realBackend)
		const ackEvents: Msg[] = []
		const backend = realBackend as unknown as Msg
		backend.persistSessionCompactionState = async (sid: string, state: Msg) => {
			await originalPersist(sid, state as never)
			const bytes = readFileSync(sidecarPath, "utf8")
			const diskState = parseSessionCompactionState(JSON.parse(bytes))
			const ack = {
				sessionId: sid,
				requestedBoundary: state.source_message_count,
				diskBoundary: diskState?.source_message_count,
				diskPrefixHash: diskState?.source_prefix_hash,
				bytes,
				sha256: sha256(bytes),
				timelineIndex: timeline.length,
			}
			ackEvents.push(ack)
			timeline.push("durable_ack")
		}
		const transport = makeTransport(timeline)
		let ackAtFirstDispatch = 0
		let sidecarShaAtFirstDispatch = ""
		let sidecarAtDispatch = ""
		const primary = makeHarness({
			sessionsDir: root,
			sessionId,
			distinctId: "ccc01c5-g6-primary",
			transport,
			maxInputTokens: 1500,
			compactionEnabled: true,
			summaryText: "C5-G6-PRIMARY-SUMMARY",
			backend: realBackend,
			trace,
			timeline,
		})
		const filler: Msg[] = []
		for (let i = 0; i < 10; i += 1) {
			filler.push(userText(`G6-USER-${i} ${"x".repeat(400)}`, `u${i}`))
			filler.push(assistantText(`G6-ASSISTANT-${i} ${"y".repeat(400)}`, `a${i}`))
		}
		const canonical: Msg[] = [
			...filler,
			assistantWithToolUses(["call_g6p1", "call_g6p2"]),
			toolResultUser("call_g6p1", "G6-RESULT-ONE " + "z".repeat(300)),
			toolResultUser("call_g6p2", "G6-RESULT-TWO " + "w".repeat(300)),
			assistantText("G6-AFTER-TOOLS", "a_after_tools"),
		]
		transport.setResponder((call) => {
			if (call.index === 0) {
				ackAtFirstDispatch = ackEvents.length
				sidecarAtDispatch = readFileSync(sidecarPath, "utf8")
				sidecarShaAtFirstDispatch = sha256(sidecarAtDispatch)
				return okResponse("G6-ANSWER-1", 360)
			}
			return okResponse("G6-ANSWER-1", 360)
		})
		await primary.host.startSession(startInputFor(primary.config, { initialMessages: canonical, interactive: true }))
		const firstTurn = await primary.host.runTurn({ sessionId, prompt: "G6-FIRST-PROMPT" })
		expect(firstTurn?.finishReason).toBe("completed")
		expect(primary.summarizerCalls.length).toBe(1)
		expect(ackEvents.length).toBe(1)
		expect(ackAtFirstDispatch).toBe(1)
		const installed = readSidecar(sidecarPath)
		expect(ackEvents[0].sha256).toBe(installed.sha256)
		expect(sidecarShaAtFirstDispatch).toBe(installed.sha256)
		expect(ackEvents[0].diskBoundary).toBe(ackEvents[0].requestedBoundary)
		expect(ackEvents[0].diskBoundary).toBe(canonical.length + 1)
		const boundary = installed.state.source_message_count
		transport.setResponder(() => okResponse("G6-ANSWER-2", 120))
		const secondTurn = await primary.host.runTurn({ sessionId, prompt: "G6-SECOND-PROMPT" })
		expect(secondTurn?.finishReason).toBe("completed")
		expect(primary.summarizerCalls.length).toBe(1)
		const persistedBeforeCancel = (await primary.host.readSessionMessages(sessionId)) as Msg[]
		expect(readSidecar(sidecarPath).sha256).toBe(installed.sha256)
		let hangSignal: AbortSignal | undefined
		transport.setResponder(
			(call) =>
				new Promise<Response>((_resolve, reject) => {
					hangSignal = call.signal
					if (!call.signal) return
					if (call.signal.aborted) {
						reject(new DOMException("The operation was aborted.", "AbortError"))
						return
					}
					call.signal.addEventListener(
						"abort",
						() => reject(new DOMException("The operation was aborted.", "AbortError")),
						{ once: true },
					)
				}),
		)
		const cancelledTurn = primary.host.runTurn({ sessionId, prompt: "G6-THIRD-ABORTED" })
		await waitFor(() => hangSignal !== undefined && transport.getDispatchCount() === 3, "G6 cancel to reach the transport")
		expect(hangSignal?.aborted).toBe(false)
		timeline.push("cancel-requested")
		let abortError: unknown
		try {
			await primary.host.abort(sessionId, "C5 G6 operator cancel after durable ack")
		} catch (error) {
			abortError = error
		}
		expect(abortError).toBeUndefined()
		expect(hangSignal?.aborted).toBe(true)
		const cancelledOutcome = await cancelledTurn
		expect(cancelledOutcome?.finishReason).not.toBe("completed")
		timeline.push("cancel-settled")
		const ackIndex = timeline.indexOf("durable_ack")
		const cancelReqIndex = timeline.indexOf("cancel-requested")
		const cancelSettledIndex = timeline.indexOf("cancel-settled")
		expect(ackIndex).toBeGreaterThanOrEqual(0)
		expect(ackIndex).toBeLessThan(cancelReqIndex)
		expect(cancelReqIndex).toBeLessThan(cancelSettledIndex)
		const freshBackend = new FileSessionService(root)
		const freshReadBytes = readSidecar(sidecarPath)
		expect(freshReadBytes.bytes).toBe(ackEvents[0].bytes)
		expect(freshReadBytes.sha256).toBe(ackEvents[0].sha256)
		const freshTransport = makeTransport(timeline)
		freshTransport.setResponder(() => okResponse("G6-SUCCESSOR-ANSWER", 140))
		const fresh = makeHarness({
			sessionsDir: root,
			sessionId,
			distinctId: "ccc01c5-g6-successor",
			transport: freshTransport,
			maxInputTokens: 1500,
			compactionEnabled: true,
			summaryText: "C5-G6-SUCCESSOR-SUMMARY",
			backend: freshBackend,
			timeline,
		})
		// Volatile regeneration: strip id/ts from the persisted record through
		// the real FileSessionService codec before the fresh host reads it.
		const diskRaw = (await primary.host.readSessionMessages(sessionId)) as Msg[]
		const stripped = diskRaw.map((m) => {
			const { id: _id, ts: _ts, ...rest } = m
			return rest
		})
		await freshBackend.persistSessionMessages(sessionId, stripped as never, SYSTEM_PROMPT)
		const loader = new SdkSessionHistoryLoader()
		const reader = { readMessages: (id: string) => fresh.host.readSessionMessages(id) } as never
		const reloaded = (await loader.loadInitialMessages(reader, sessionId)) as unknown as Msg[]
		const diskBefore = (await fresh.host.readSessionMessages(sessionId)) as Msg[]
		const start = await fresh.host.startSession(
			startInputFor(fresh.config, {
				initialMessages: reloaded,
				prompt: "G6-INSTRUCTION-AFTER-ACK",
				interactive: true,
			}),
		)
		expect(start.result?.finishReason).toBe("completed")
		expect(fresh.summarizerCalls.length).toBe(0)
		expect(freshTransport.getDispatchCount()).toBe(1)
		const wire = freshTransport.calls[0].messages
		const serialized = JSON.stringify(wire)
		expect(occurrences(serialized, "C5-G6-PRIMARY-SUMMARY")).toBe(1)
		expect(serialized.includes("G6-USER-0")).toBe(false)
		const tailBefore = diskBefore.slice(boundary)
		expect(typedProjection(wire)).toEqual([
			{ role: "system", content: SYSTEM_PROMPT },
			{ role: "user", content: "C5-G6-PRIMARY-SUMMARY" },
			...tailBefore.flatMap((m) => wireProjectionOfPersisted(m)),
			{ role: "user", content: "G6-INSTRUCTION-AFTER-ACK" },
		])
		expect(canonicalPrefixConserved(persistedBeforeCancel, diskBefore, boundary)).toBe(true)
		const diskAfter = (await fresh.host.readSessionMessages(sessionId)) as Msg[]
		expect(diskAfter.length).toBe(diskBefore.length + 3)
		expect(typeof diskAfter[0].id).toBe("string")
		expect(typeof diskAfter[0].ts).toBe("number")
		const sidecarFinal = readSidecar(sidecarPath)
		expect(sidecarFinal.bytes).toBe(ackEvents[0].bytes)
		expect(sidecarFinal.sha256).toBe(ackEvents[0].sha256)
		expect(fresh.summarizerCalls.length).toBe(0)
		const successorDispatchIndex = timeline.findIndex((entry, index) => index > cancelSettledIndex && entry === "dispatch#0")
		expect(successorDispatchIndex).toBeGreaterThan(cancelSettledIndex)
		console.log(
			"G6 receipt",
			JSON.stringify({
				ackSha: ackEvents[0].sha256,
				sidecarAtDispatchSha: sidecarShaAtFirstDispatch,
				sidecarFinalSha: sidecarFinal.sha256,
				boundary,
				ackIndex,
				cancelReqIndex,
				successorDispatchIndex,
				freshSummarizerCalls: fresh.summarizerCalls.length,
				successorDispatches: freshTransport.getDispatchCount(),
				ackAtFirstDispatch,
				prefixConserved: canonicalPrefixConserved(persistedBeforeCancel, diskBefore, boundary),
				persistedTail: diskBefore.length - boundary,
				summaryOccurrences: occurrences(serialized, "C5-G6-PRIMARY-SUMMARY"),
			}),
		)
	})
})
