/**
 * ACT-CLINEMM-CCC-01-C5 W1 — G7 EXACT REAL THRESHOLD BOUNDARY.
 *
 * Drives the REAL production estimator + compaction prepare-turn decision and
 * durable install. Effective trigger T = rawMaxInputTokens * 0.9 (P=0 /
 * underestimateFactor 1 on a fresh run), decision shouldCompact = W >= T.
 * With integer admitted budget 1500 the real trigger is exactly 1350. One
 * real-seam probe measures the prospective W; the fixture instruction length
 * is then padded in 3-character steps to attain W = T-1, T, T+1
 * (estimateTokens = ceil(chars/3), so +3 chars == +1 token). Every row
 * validates the ACTUAL observed P/W/T/D.
 */
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { projectSessionCompactionState } from "../../../../sdk/packages/core/src/session/models/session-compaction"
import { FileSessionService } from "../../../../sdk/packages/core/src/session/services/file-session-service"
import {
	compactionDiagnostics,
	createRootManager,
	installCompactedWithTail,
	type Msg,
	makeSuccessor,
	okResponse,
	readSidecar,
	SYSTEM_PROMPT,
	startInputFor,
	typedProjection,
	wireProjectionOfPersisted,
} from "./ccc01c5.witness-harness"

describe("ACT-CLINEMM-CCC-01-C5 G7 — exact real threshold boundary", () => {
	const rm = createRootManager("g7")
	afterEach(() => rm.cleanup())

	it("G7: real decision and durable install at W=T-1, W=T and W=T+1", async () => {
		const budget = 1500
		const T = 1350
		const baseInstruction = "C5-G7-INSTRUCTION"

		// ---- ONE focused boundary probe on the real seam ----------------
		const probeRoot = rm.newRoot("probe")
		const probeSessionId = "ccc01c5-g7-probe"
		await installCompactedWithTail({
			root: probeRoot,
			sessionId: probeSessionId,
			distinctId: "ccc01c5-g7-probe-primary",
			primarySummary: "C5-G7-PRIMARY-SUMMARY",
			prefixTag: "G7",
		})
		const probe = await makeSuccessor({
			root: probeRoot,
			sessionId: probeSessionId,
			distinctId: "ccc01c5-g7-probe-successor",
			maxInputTokens: 1_000_000,
			summaryText: "C5-G7-PROBE-SUMMARY",
		})
		probe.transport.setResponder(() => okResponse("C5-G7-PROBE-ANSWER", 140))
		const probeStart = await probe.successor.host.startSession(
			startInputFor(probe.successor.config, {
				initialMessages: probe.reloaded,
				prompt: baseInstruction,
				interactive: true,
			}),
		)
		expect(probeStart.result?.finishReason).toBe("completed")
		const probeDecision = compactionDiagnostics(probe.successor.logs).at(-1) as Msg
		expect(probeDecision.shouldCompact).toBe(false)
		expect(probeDecision.actualPreviousInputTokens).toBe(0)
		const W0 = probeDecision.requestInputTokens as number
		expect(Number.isInteger(W0)).toBe(true)
		console.log(
			"G7 probe",
			JSON.stringify({
				W0,
				T_probe: probeDecision.requestTriggerTokens,
				budget: 1_000_000,
				P_probe: probeDecision.actualPreviousInputTokens,
			}),
		)

		const rows = [
			{ name: "G7-", delta: -1, targetW: T - 1, expectCompact: false },
			{ name: "G7=", delta: 0, targetW: T, expectCompact: true },
			{ name: "G7+", delta: 1, targetW: T + 1, expectCompact: true },
		]
		const table: Msg[] = []
		for (const row of rows) {
			const padChars = (row.targetW - W0) * 3
			expect(padChars).toBeGreaterThanOrEqual(0)
			const instruction = baseInstruction + "a".repeat(padChars)
			const tag = row.name.replace("+", "plus").replace("=", "eq").replace("-", "minus")
			const root = rm.newRoot(tag)
			const sessionId = `ccc01c5-g7-${tag}`
			await installCompactedWithTail({
				root,
				sessionId,
				distinctId: `ccc01c5-${tag}-primary`,
				primarySummary: "C5-G7-PRIMARY-SUMMARY",
				prefixTag: "G7",
			})
			const sidecarPath = join(root, sessionId, `${sessionId}.compaction.json`)
			const sidecarBefore = readSidecar(sidecarPath)
			const trace: Msg[] = []
			const timeline: string[] = []
			const succ = await makeSuccessor({
				root,
				sessionId,
				distinctId: `ccc01c5-${tag}-successor`,
				maxInputTokens: budget,
				summaryText: "C5-G7-SUCCESSOR-SUMMARY",
				trace,
				timeline,
			})
			let sidecarAtDispatch: { sha256: string; bytes: string; boundary: number } | undefined
			succ.transport.setResponder(() => {
				const now = readSidecar(succ.successor.sidecarPath)
				sidecarAtDispatch = {
					sha256: now.sha256,
					bytes: now.bytes,
					boundary: now.state.source_message_count,
				}
				return okResponse("C5-G7-SUCCESSOR-ANSWER", 140)
			})
			const start = await succ.successor.host.startSession(
				startInputFor(succ.successor.config, {
					initialMessages: succ.reloaded,
					prompt: instruction,
					interactive: true,
				}),
			)
			expect(start.result?.finishReason).toBe("completed")
			expect(succ.transport.getDispatchCount()).toBe(1)
			const decision = compactionDiagnostics(succ.successor.logs).at(-1) as Msg
			const traceDecision = trace.filter((t) => t.channel === "diagnostics").at(-1) as Msg | undefined
			expect(decision.actualPreviousInputTokens).toBe(0)
			expect(decision.underestimateFactor).toBe(1)
			expect(decision.maxInputTokens).toBe(budget)
			expect(decision.rawMaxInputTokens).toBe(budget)
			expect(decision.requestTriggerTokens).toBe(T)
			expect(decision.requestInputTokens).toBe(row.targetW)
			expect(decision.shouldCompact).toBe(row.expectCompact)
			expect(decision.mode).toBe("auto")
			expect(decision.strategy).toBe("basic")
			expect(succ.successor.summarizerCalls.length).toBe(row.expectCompact ? 1 : 0)
			const sidecarAfter = readSidecar(succ.successor.sidecarPath)
			const boundaryBefore = sidecarBefore.state.source_message_count
			const tailBefore = succ.diskBefore.slice(boundaryBefore)
			expect(tailBefore.length).toBeGreaterThan(0)
			const wire = typedProjection(succ.transport.calls[0].messages)

			if (!row.expectCompact) {
				// G7-: W=T-1 -> no fresh compaction, valid state retained.
				expect(sidecarAfter.bytes).toBe(sidecarBefore.bytes)
				expect(sidecarAfter.sha256).toBe(sidecarBefore.sha256)
				expect(sidecarAfter.state.source_message_count).toBe(boundaryBefore)
				expect(sidecarAtDispatch?.sha256).toBe(sidecarBefore.sha256)
				expect(sidecarAtDispatch?.bytes).toBe(sidecarBefore.bytes)
				expect(wire).toEqual([
					{ role: "system", content: SYSTEM_PROMPT },
					{ role: "user", content: "C5-G7-PRIMARY-SUMMARY" },
					...tailBefore.flatMap((m) => wireProjectionOfPersisted(m)),
					{ role: "user", content: instruction },
				])
				expect(timeline.includes("summarizer#1")).toBe(false)
				expect(timeline).toEqual(["dispatch#0"])
			} else {
				// G7= / G7+: inclusive threshold -> necessary compaction, real
				// summarizer, durable replacement, fresh readback.
				expect(sidecarAfter.sha256).not.toBe(sidecarBefore.sha256)
				expect(sidecarAfter.state.source_message_count).toBeGreaterThan(boundaryBefore)
				expect(sidecarAfter.state.messages.some((m) => JSON.stringify(m).includes("C5-G7-SUCCESSOR-SUMMARY"))).toBe(true)
				expect(sidecarAtDispatch?.sha256).toBe(sidecarAfter.sha256)
				expect(sidecarAtDispatch?.bytes).toBe(sidecarAfter.bytes)
				expect(sidecarAtDispatch?.boundary).toBe(sidecarAfter.state.source_message_count)
				expect(wire).toEqual([
					{ role: "system", content: SYSTEM_PROMPT },
					{ role: "user", content: "C5-G7-SUCCESSOR-SUMMARY" },
				])
				expect(timeline).toEqual(["summarizer#1", "dispatch#0"])
				const freshBackend = new FileSessionService(root)
				const freshState = await freshBackend.readSessionCompactionState(sessionId)
				expect(freshState).toEqual(sidecarAfter.state)
				const diskAfter = (await succ.successor.host.readSessionMessages(sessionId)) as Msg[]
				expect(projectSessionCompactionState(freshState!, diskAfter as never)).toBeDefined()
			}
			const rowReceipt = {
				case: row.name,
				relation: row.delta,
				budget,
				P: decision.actualPreviousInputTokens,
				W: decision.requestInputTokens,
				T: decision.requestTriggerTokens,
				D: decision.shouldCompact,
				mode: decision.mode,
				underestimateFactor: decision.underestimateFactor,
				maxInputTokens: decision.maxInputTokens,
				rawMaxInputTokens: decision.rawMaxInputTokens,
				decisionId: traceDecision?.payload?.decisionId ?? null,
				decisionOrdinal: traceDecision?.payload?.decisionOrdinal ?? null,
				iteration: traceDecision?.iteration ?? null,
				preparationRequestId: traceDecision?.preparationRequestId ?? null,
				summary: decision.shouldCompact ? "C5-G7-SUCCESSOR-SUMMARY" : "C5-G7-PRIMARY-SUMMARY",
				dispatches: succ.transport.getDispatchCount(),
				summarizerCalls: succ.successor.summarizerCalls.length,
				sidecarBeforeSha256: sidecarBefore.sha256,
				sidecarAfterSha256: sidecarAfter.sha256,
				sidecarBoundaryBefore: boundaryBefore,
				sidecarBoundaryAfter: sidecarAfter.state.source_message_count,
				sidecarAtDispatchSha256: sidecarAtDispatch?.sha256 ?? null,
				timeline,
			}
			table.push(rowReceipt)
			console.log("G7 case", JSON.stringify(rowReceipt))
		}
		expect(table.map((r) => [r.case, r.W, r.T, r.D])).toEqual([
			["G7-", 1349, 1350, false],
			["G7=", 1350, 1350, true],
			["G7+", 1351, 1350, true],
		])
		console.log("G7 measured boundary table", JSON.stringify(table))
	})
})
