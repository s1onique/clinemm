/**
 * ACT-CLINEMM-CCC-01-C5 W2 — G1 CANONICAL CONSERVATION ASSERTION COMPLETION.
 *
 * Strengthens the accepted C4 G1 witness: preserves REAL active cancellation,
 * fresh backend/loader, one successor dispatch, exact typed projection,
 * unchanged committed sidecar and summarizer cardinality, and ADDS ordered
 * occurrence-sensitive canonical prefix conservation, exact authorized-append
 * assertion, fresh readback, and bounded test-only sensitivity controls.
 */
import { afterEach, describe, expect, it } from "vitest"
import { canonicalSourcePrefixKey } from "../../../../sdk/packages/core/src/session/models/session-compaction"
import {
	assistantText,
	assistantWithToolUses,
	authorizedAppendMatches,
	canonicalPrefixConserved,
	canonicalView,
	canonicalViews,
	compactionDiagnostics,
	createRootManager,
	type Msg,
	makeHarness,
	makeTransport,
	occurrences,
	okResponse,
	readSidecar,
	SYSTEM_PROMPT,
	startInputFor,
	toolResultUser,
	typedProjection,
	userText,
	waitFor,
	wireProjectionOfPersisted,
} from "./ccc01c5.witness-harness"
import { SdkSessionHistoryLoader } from "./sdk-session-history-loader"

function buildCanonical(prefixTag: string): Msg[] {
	const filler: Msg[] = []
	for (let i = 0; i < 10; i += 1) {
		filler.push(userText(`${prefixTag}-PREFIX-USER-${i} ${"x".repeat(400)}`, `u${i}`))
		filler.push(assistantText(`${prefixTag}-PREFIX-ASSISTANT-${i} ${"y".repeat(400)}`, `a${i}`))
	}
	return [
		...filler,
		assistantWithToolUses(["call_p1", "call_p2"]),
		toolResultUser("call_p1", `${prefixTag}-PREFIX-RESULT-ONE ` + "z".repeat(300)),
		toolResultUser("call_p2", `${prefixTag}-PREFIX-RESULT-TWO ` + "w".repeat(300)),
		assistantText(`${prefixTag}-PREFIX-AFTER-TOOLS`, "a_after_tools"),
	]
}

/**
 * Expected authorized append of the production new-instruction continuation
 * (`startSession` with prompt + interactive true):
 *   1. the production-admitted completion-authority provenance display marker
 *      (displayOnly, host-owned runtime control) emitted by the fresh host;
 *   2. the new operator instruction (durable <user_input mode="act"> wrapper);
 *   3. the scripted provider response (durable metrics from the scripted
 *      prompt_tokens usage; modelInfo from the selected model).
 * This is an INDEPENDENT expected durable shape, never the observed suffix.
 */
function expectedSuccessorAppend(sessionId: string, instruction: string, answer: string, promptTokens: number): Msg[] {
	return [
		{
			role: "user",
			content: [
				{
					type: "text",
					text: "[runtime-control: completion_authority_provenance_history] completion-authority provenance is host-owned for this session",
				},
			],
			metadata: {
				displayOnly: true,
				displayRole: "system",
				runtimeAuthority: "host_runtime_control",
				kind: "completion_authority_provenance_history",
				completionAuthorityProvenanceHistory: { sessionId, taskId: sessionId },
			},
		},
		{
			role: "user",
			content: [{ type: "text", text: `<user_input mode="act">${instruction}</user_input>` }],
		},
		{
			role: "assistant",
			content: [{ type: "text", text: answer }],
			modelInfo: { id: "gpt-4o", provider: "openai-compatible" },
			metrics: { inputTokens: promptTokens, outputTokens: 7, cacheReadTokens: 0, cacheWriteTokens: 0 },
		},
	]
}

describe("ACT-CLINEMM-CCC-01-C5 G1-CANONICAL — canonical prefix and exact append conservation", () => {
	const rm = createRootManager("g1")
	afterEach(() => rm.cleanup())

	it("G1-CANONICAL: prior canonical occurrences and exact authorized append survive cancel->resume", async () => {
		const root = rm.newRoot("canon")
		const sessionId = "ccc01c5-g1canon-session"
		const transport = makeTransport()
		const primary = makeHarness({
			sessionsDir: root,
			sessionId,
			distinctId: "ccc01c5-g1canon-primary",
			transport,
			maxInputTokens: 1500,
			compactionEnabled: true,
			summaryText: "C5-G1-PRIMARY-SUMMARY",
		})
		const canonical = buildCanonical("G1C")
		transport.setResponder(() => okResponse("G1C-ANSWER-1", 360))
		await primary.host.startSession(startInputFor(primary.config, { initialMessages: canonical, interactive: true }))
		expect((await primary.host.runTurn({ sessionId, prompt: "G1C-FIRST-PROMPT" }))?.finishReason).toBe("completed")
		const installed = readSidecar(primary.sidecarPath)
		const boundary = installed.state.source_message_count
		expect(boundary).toBe(canonical.length + 1)
		expect(primary.summarizerCalls.length).toBe(1)

		transport.setResponder(() => okResponse("G1C-ANSWER-2", 120))
		expect((await primary.host.runTurn({ sessionId, prompt: "G1C-SECOND-PROMPT" }))?.finishReason).toBe("completed")

		// ACTIVE turn, production Cancel.
		let hangSignal: AbortSignal | undefined
		transport.setResponder(async (call) => {
			hangSignal = call.signal
			await new Promise<void>((resolve) => {
				if (call.signal?.aborted) return resolve()
				call.signal?.addEventListener("abort", () => resolve(), { once: true })
			})
			throw new DOMException("The operation was aborted.", "AbortError")
		})
		const abortedTurn = primary.host.runTurn({ sessionId, prompt: "G1C-THIRD-TURN-ABORTED" })
		await waitFor(() => hangSignal !== undefined, "G1C cancel to reach the transport")
		expect(hangSignal?.aborted).toBe(false)
		let abortError: unknown
		try {
			await primary.host.abort(sessionId, "G1C operator cancel")
		} catch (error) {
			abortError = error
		}
		expect(abortError).toBeUndefined()
		expect(hangSignal?.aborted).toBe(true)
		expect((await abortedTurn)?.finishReason).not.toBe("completed")
		expect(transport.getDispatchCount()).toBe(3)

		// Fresh backend/host/loader, same stable owner.
		const freshTransport = makeTransport()
		freshTransport.setResponder(() => okResponse("G1C-SUCCESSOR-ANSWER", 140))
		const fresh = makeHarness({
			sessionsDir: root,
			sessionId,
			distinctId: "ccc01c5-g1canon-successor",
			transport: freshTransport,
			maxInputTokens: 1500,
			compactionEnabled: true,
			summaryText: "C5-G1-SUCCESSOR-SUMMARY",
		})
		const loader = new SdkSessionHistoryLoader()
		const reader = { readMessages: (id: string) => fresh.host.readSessionMessages(id) } as never
		const reloaded = (await loader.loadInitialMessages(reader, sessionId)) as unknown as Msg[]
		expect(Array.isArray(reloaded)).toBe(true)
		const committedBefore = (await fresh.host.readSessionMessages(sessionId)) as Msg[]
		expect(reloaded.length).toBe(committedBefore.length)

		const sidecarBefore = readSidecar(fresh.sidecarPath)
		expect(sidecarBefore.sha256).toBe(installed.sha256)
		const boundaryBefore = sidecarBefore.state.source_message_count
		const prefixKeyBefore = canonicalSourcePrefixKey(committedBefore.slice(0, boundaryBefore) as never)
		expect(prefixKeyBefore).toBe(sidecarBefore.state.source_prefix_hash)
		const persistedTail = committedBefore.slice(boundaryBefore)
		expect(persistedTail.length).toBeGreaterThan(0)

		const dispatchBefore = freshTransport.getDispatchCount()
		const summarizerBefore = fresh.summarizerCalls.length
		const successorStart = await fresh.host.startSession(
			startInputFor(fresh.config, {
				initialMessages: reloaded,
				prompt: "G1C-NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL",
				interactive: true,
			}),
		)
		expect(successorStart.result?.finishReason).toBe("completed")
		expect(freshTransport.getDispatchCount()).toBe(dispatchBefore + 1)
		const successorCall = freshTransport.calls[dispatchBefore]
		expect(typedProjection(successorCall.messages)).toEqual([
			{ role: "system", content: SYSTEM_PROMPT },
			{ role: "user", content: "C5-G1-PRIMARY-SUMMARY" },
			...persistedTail.flatMap((message) => wireProjectionOfPersisted(message)),
			{ role: "user", content: "G1C-NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL" },
		])
		expect(fresh.summarizerCalls.length).toBe(summarizerBefore)

		// ---- STRENGTHENED CANONICAL CONSERVATION -------------------------
		const diskAfterSuccessor = (await fresh.host.readSessionMessages(sessionId)) as Msg[]
		const sidecarAfter = readSidecar(fresh.sidecarPath)
		expect(sidecarAfter.bytes).toBe(sidecarBefore.bytes)
		expect(sidecarAfter.sha256).toBe(sidecarBefore.sha256)
		expect(sidecarAfter.state.source_prefix_hash).toBe(sidecarBefore.state.source_prefix_hash)
		expect(sidecarAfter.state.source_message_count).toBe(boundaryBefore)
		expect(sidecarAfter.state.conversation_id).toBe(sessionId)
		const prefixKeyAfter = canonicalSourcePrefixKey(diskAfterSuccessor.slice(0, boundaryBefore) as never)
		expect(prefixKeyAfter).toBe(prefixKeyBefore)
		expect(canonicalPrefixConserved(committedBefore, diskAfterSuccessor, committedBefore.length)).toBe(true)
		expect(canonicalViews(diskAfterSuccessor, committedBefore.length)).toEqual(canonicalViews(committedBefore))
		const appended = diskAfterSuccessor.slice(committedBefore.length)
		const expectedAppend = expectedSuccessorAppend(
			sessionId,
			"G1C-NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL",
			"G1C-SUCCESSOR-ANSWER",
			140,
		)
		expect(appended.length).toBe(expectedAppend.length)
		expect(canonicalViews(appended)).toEqual(expectedAppend.map(canonicalView))
		expect(
			authorizedAppendMatches(committedBefore, diskAfterSuccessor, expectedAppend, {
				"G1C-NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL": 1,
				"G1C-SUCCESSOR-ANSWER": 1,
				"[runtime-control: completion_authority_provenance_history]": 1,
			}),
		).toBe(true)
		expect(appended.map((m) => m.role)).toEqual(["user", "user", "assistant"])
		expect(occurrences(JSON.stringify(diskAfterSuccessor), "G1C-NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL")).toBe(1)
		expect(occurrences(JSON.stringify(diskAfterSuccessor), "G1C-SUCCESSOR-ANSWER")).toBe(1)
		const decision = compactionDiagnostics(fresh.logs).at(-1) as Msg
		console.log(
			"G1-CANONICAL readback",
			JSON.stringify({
				P: decision.actualPreviousInputTokens,
				W: decision.requestInputTokens,
				T: decision.requestTriggerTokens,
				D: decision.shouldCompact,
				sidecarSha256: sidecarAfter.sha256,
				boundary: sidecarAfter.state.source_message_count,
				owner: sidecarAfter.state.conversation_id,
				prefixHash: sidecarAfter.state.source_prefix_hash,
				prefixKeyBefore,
				prefixKeyAfter,
				totalBefore: committedBefore.length,
				totalAfter: diskAfterSuccessor.length,
				appendedCount: appended.length,
				appendedRoles: appended.map((m) => m.role),
				instructionOccurrences: occurrences(JSON.stringify(appended), "G1C-NEW-OPERATOR-INSTRUCTION-AFTER-CANCEL"),
				answerOccurrences: occurrences(JSON.stringify(appended), "G1C-SUCCESSOR-ANSWER"),
				displayMarkerOccurrences: occurrences(JSON.stringify(appended), "completion_authority_provenance_history"),
				summarizerCalls: fresh.summarizerCalls.length,
				dispatches: freshTransport.getDispatchCount(),
			}),
		)
	})

	// ------------------------------------------------------------------
	// BOUNDED TEST-ONLY SENSITIVITY CONTROLS for the strengthened
	// canonical / authorized-append predicates. No production mutation.
	// ------------------------------------------------------------------
	it("G1-CANONICAL-SENSITIVITY: violated canonical/appended shapes are rejected; volatile envelope regeneration is accepted", () => {
		const prefix: Msg[] = [
			{ role: "user", content: "SENS-PREFIX-USER", id: "p1", ts: 1 },
			{
				role: "assistant",
				content: "SENS-PREFIX-ASSISTANT",
				id: "p2",
				ts: 2,
				modelInfo: { id: "gpt-4o", provider: "openai-compatible" },
				metrics: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 },
			},
		]
		const append: Msg[] = [
			{
				role: "assistant",
				content: "SENS-ANSWER",
				id: "a1",
				ts: 3,
				modelInfo: { id: "gpt-4o", provider: "openai-compatible" },
				metrics: { inputTokens: 9, outputTokens: 7, cacheReadTokens: 0, cacheWriteTokens: 0 },
			},
			{ role: "user", content: "SENS-INSTRUCTION", id: "u1", ts: 4 },
		]
		const after = [...prefix, ...append]
		const expected = [
			{
				role: "assistant",
				content: "SENS-ANSWER",
				modelInfo: { id: "gpt-4o", provider: "openai-compatible" },
				metrics: { inputTokens: 9, outputTokens: 7, cacheReadTokens: 0, cacheWriteTokens: 0 },
			},
			{ role: "user", content: "SENS-INSTRUCTION" },
		]
		const occ = { "SENS-ANSWER": 1, "SENS-INSTRUCTION": 1 }
		expect(authorizedAppendMatches(prefix, after, expected, occ)).toBe(true)
		// valid volatile envelope regeneration: changed id/ts still accepted
		const regenerated = after.map((m, i) => ({ ...m, id: `regenerated-${i}`, ts: 100 + i }))
		expect(authorizedAppendMatches(prefix, regenerated, expected, occ)).toBe(true)
		expect(canonicalPrefixConserved(prefix, regenerated, prefix.length)).toBe(true)
		// same-ID changed canonical role is rejected
		const changedRole = after.map((m, i) => (i === 0 ? { ...m, role: "assistant" } : m))
		expect(authorizedAppendMatches(prefix, changedRole, expected, occ)).toBe(false)
		// same-ID changed canonical content/value is rejected
		const changedValue = after.map((m, i) => (i === 0 ? { ...m, content: "SENS-PREFIX-USER-MUTATED" } : m))
		expect(authorizedAppendMatches(prefix, changedValue, expected, occ)).toBe(false)
		// same-ID changed durable metadata field is rejected
		const changedDurable = after.map((m, i) => (i === 0 ? { ...m, metadata: { provenance: "mutated" } } : m))
		expect(authorizedAppendMatches(prefix, changedDurable, expected, occ)).toBe(false)
		// changed appended durable metrics is rejected
		const changedAppendMetric = after.map((m, i) =>
			i === prefix.length
				? { ...m, metrics: { inputTokens: 99, outputTokens: 7, cacheReadTokens: 0, cacheWriteTokens: 0 } }
				: m,
		)
		expect(authorizedAppendMatches(prefix, changedAppendMetric, expected, occ)).toBe(false)
		// duplicate authorized append is rejected
		const duplicateAppend = [...after, append[1]]
		expect(authorizedAppendMatches(prefix, duplicateAppend, expected, occ)).toBe(false)
		expect(occurrences(JSON.stringify(duplicateAppend.slice(prefix.length)), "SENS-INSTRUCTION")).toBe(2)
		// missing authorized append is rejected
		expect(authorizedAppendMatches(prefix, after.slice(0, -1), expected, occ)).toBe(false)
		// equal-content distinct occurrences preserve cardinality: a duplicate
		// occurrence inserted in the prefix is a different canonical sequence
		const equalInserted = [...prefix, prefix[0], ...append]
		expect(canonicalPrefixConserved(prefix, equalInserted, prefix.length + 1)).toBe(false)
		// display marker ordering/occurrence expected in appended region
		const marker = { role: "user", content: "SENS-MARKER", metadata: { displayOnly: true } }
		const withMarker = [...prefix, marker, ...append]
		expect(authorizedAppendMatches(prefix, withMarker, [marker, ...expected], { ...occ, "SENS-MARKER": 1 })).toBe(true)
		console.log(
			"G1-CANONICAL-SENSITIVITY controls",
			JSON.stringify({
				validVolatileRegenerationAccepted: true,
				changedRoleRejected: true,
				changedValueRejected: true,
				changedDurableRejected: true,
				changedAppendMetricRejected: true,
				duplicateAppendRejected: true,
				missingAppendRejected: true,
				insertedEqualOccurrenceRejected: true,
			}),
		)
	})
})
