// ============================================================================
// ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03C — EAC-03C
//
// Historical completion classification compatibility regression, driven through
// the REAL supported restoration composition
// (`sdkMessagesToDisplayClineMessages` = `sanitizeSdkUserMessagesForDisplay` +
// `sdkMessagesToClineMessages`, the exact pair `SdkTaskHistory.getClineMessages`
// uses).
//
// RED before the repair, on the reduced fixture derived from the hashed DEV-01
// transcript: seven `submit_and_exit` attempts, six of them explicitly held by
// the incumbent task-work-ledger completion barrier, ALL restored as
// authoritative successes (7 authoritative). GREEN after: exactly one
// authoritative (the un-held final attempt).
//
// Every assertion drives production code. Nothing here re-implements the
// classifier.
// ============================================================================

import type { MessageWithMetadata } from "@cline/shared"
import type { ClineMessage } from "@shared/ExtensionMessage"
import { describe, expect, it } from "vitest"
import { sdkMessagesToDisplayClineMessages } from "../sdk-task-history"
import {
	buildDev01RedactedTranscript,
	DEV01_COMPLETION_TOOL_USE_IDS,
	DEV01_FINAL_TURN_COMPLETED,
	type FixtureMessage,
	TWL_HELD_COMPLETION_TEXT,
} from "./fixtures/eac03c.dev01-historical.fx"

/** The production pairing used by `SdkTaskHistory.getClineMessages`. */
const RESTORE_OPTS = { finalTurnCompleted: false as const, cwd: "/repo" }

function render(messages: FixtureMessage[], finalTurnCompleted = DEV01_FINAL_TURN_COMPLETED): ClineMessage[] {
	return sdkMessagesToDisplayClineMessages(messages as MessageWithMetadata[], undefined, {
		...RESTORE_OPTS,
		finalTurnCompleted,
	})
}

function completionRows(rows: ClineMessage[]): ClineMessage[] {
	return rows.filter((m) => m.say === "completion_result")
}

function authoritativeSummaries(rows: ClineMessage[]): string[] {
	return completionRows(rows)
		.filter((m) => m.isAuthoritativelyCompletedResult === true)
		.map((m) => m.text ?? "")
}

// --- small fixture builders for the non-DEV-01 cases -----------------------

let clockSeed = 1
const nextTs = () => clockSeed++

function userTurn(text = '<user_input mode="act">follow-up</user_input>'): FixtureMessage {
	return { role: "user", id: `u-${nextTs()}`, ts: nextTs(), content: [{ type: "text", text }] } as FixtureMessage
}

function completionAttempt(toolUseId: string, summary: string, withResult = true): FixtureMessage[] {
	const out: FixtureMessage[] = [
		{
			role: "assistant",
			id: `a-${toolUseId}`,
			ts: nextTs(),
			content: [{ type: "tool_use", id: toolUseId, name: "submit_and_exit", input: { summary } }],
		} as FixtureMessage,
	]
	if (withResult) {
		out.push({
			role: "user",
			id: `r-${toolUseId}`,
			ts: nextTs(),
			content: [
				{ type: "tool_result", tool_use_id: toolUseId, name: "submit_and_exit", content: "submitted (verified=true)" },
			],
		} as FixtureMessage)
	}
	return out
}

/** The historical held-completion continuation, exactly as the barrier emits it. */
function twlHeld(text: string = TWL_HELD_COMPLETION_TEXT): FixtureMessage {
	return {
		role: "user",
		id: `twl-held-${nextTs()}`,
		ts: nextTs(),
		metadata: { userRunSpan: 0 },
		content: [{ type: "text", text }],
	} as FixtureMessage
}

/** The incumbent metadata-branded held continuation (unchanged behaviour). */
function hostRuntimeControl(): FixtureMessage {
	return {
		role: "user",
		id: `runtime-control-${nextTs()}`,
		ts: nextTs(),
		metadata: { runtimeAuthority: "host_runtime_control", kind: "completion_continuation_control" },
		content: [{ type: "text", text: '<user_input mode="act">observe before re-issuing</user_input>' }],
	} as FixtureMessage
}

/** Whether a persisted message is the TWL held-completion continuation. */
function isHeldContinuation(message: FixtureMessage): boolean {
	if (message.role !== "user") return false
	const content = message.content
	if (Array.isArray(content)) {
		if (content.some((b) => (b as { type?: string }).type === "tool_result")) return false
		const text = content
			.map((b) => ((b as { type?: string }).type === "text" ? String((b as { text?: string }).text ?? "") : ""))
			.join(" ")
		return text.replace(/\s+/g, " ").trim().startsWith("[TASK WORK LEDGER] Completion is HELD")
	}
	return false
}

function countAttempts(messages: FixtureMessage[]): number {
	return messages.filter((m) =>
		Array.isArray(m.content)
			? m.content.some(
					(b) => (b as { type?: string }).type === "tool_use" && (b as { name?: string }).name === "submit_and_exit",
				)
			: false,
	).length
}

describe("EAC-03C historical completion classification compatibility", () => {
	// ---------------------------------------------------------------------
	// Fixture fidelity — the reduced fixture preserves the historical shape.
	// ---------------------------------------------------------------------
	it("W5.1 reduced DEV-01 fixture preserves 7 attempts / 6 held continuations / 2 recovery controls", () => {
		const messages = buildDev01RedactedTranscript()
		expect(countAttempts(messages)).toBe(7)
		expect(messages.filter(isHeldContinuation)).toHaveLength(6)
		expect(
			messages.filter(
				(m) =>
					(m.metadata as { runtimeAuthority?: string } | undefined)?.runtimeAuthority ===
					"execution_stagnation_recovery",
			),
		).toHaveLength(2)
		expect(DEV01_COMPLETION_TOOL_USE_IDS).toHaveLength(7)
	})

	// ---------------------------------------------------------------------
	// Case 3 (core): historically established held-completion semantics.
	// ---------------------------------------------------------------------
	it("W5.2 DEV-01: only the un-held final attempt is authoritative (repeated unauthorized attempts suppressed)", () => {
		const rows = render(buildDev01RedactedTranscript())
		expect(completionRows(rows)).toHaveLength(7)
		expect(authoritativeSummaries(rows)).toEqual(["summary-attempt-7"])
	})

	it("W5.3 single-variable discriminator: without the held continuations all 7 remain authoritative", () => {
		const rows = render(buildDev01RedactedTranscript({ omitTwlHeldContinuations: true }))
		expect(authoritativeSummaries(rows)).toHaveLength(7)
	})

	it("W5.4 recovery-control semantics: execution_stagnation_recovery alone is NOT a completion negation", () => {
		// With the TWL holds removed the two recovery controls remain in place.
		// They must not suppress anything: they are run-continuation
		// instructions, not held-completion markers.
		const withRecoveryOnly = render(buildDev01RedactedTranscript({ omitTwlHeldContinuations: true }))
		expect(authoritativeSummaries(withRecoveryOnly)).toHaveLength(7)
	})

	// ---------------------------------------------------------------------
	// Case 1: ordinary historical successful completion is conserved.
	// ---------------------------------------------------------------------
	it("W5.5 ordinary historical successful completion is conserved", () => {
		const rows = render([userTurn("# task"), ...completionAttempt("call_single", "only-summary")])
		expect(authoritativeSummaries(rows)).toEqual(["only-summary"])
	})

	// ---------------------------------------------------------------------
	// Case 2: the incumbent metadata-branded marker still works.
	// ---------------------------------------------------------------------
	it("W5.6 existing completion-continuation marker is conserved", () => {
		const rows = render([
			userTurn("# task"),
			...completionAttempt("call_branded_1", "branded-held"),
			hostRuntimeControl(),
			...completionAttempt("call_branded_2", "branded-committed"),
		])
		expect(authoritativeSummaries(rows)).toEqual(["branded-committed"])
	})

	// ---------------------------------------------------------------------
	// Case 4: repeated unauthorized attempts produce no false authority.
	// ---------------------------------------------------------------------
	it("W5.7 repeated held attempts produce no authoritative success", () => {
		const messages: FixtureMessage[] = [userTurn("# task")]
		for (let i = 0; i < 5; i++) {
			messages.push(...completionAttempt(`call_held_${i}`, `held-${i}`), twlHeld())
		}
		const rows = render(messages)
		expect(completionRows(rows)).toHaveLength(5)
		expect(authoritativeSummaries(rows)).toEqual([])
	})
	// ---------------------------------------------------------------------
	// Case 5: multiple legitimate completion episodes are conserved.
	// ---------------------------------------------------------------------
	it("W5.8 multiple legitimate completion episodes are conserved", () => {
		const rows = render([
			userTurn("# task"),
			...completionAttempt("call_ep1", "episode-1"),
			userTurn("follow-up between episodes"),
			...completionAttempt("call_ep2", "episode-2"),
		])
		expect(authoritativeSummaries(rows)).toEqual(["episode-1", "episode-2"])
	})

	// ---------------------------------------------------------------------
	// Case 6: identical summary text keeps independent attempt classification.
	// ---------------------------------------------------------------------
	it("W5.9 identical completion summary text keeps independent attempt classification", () => {
		const rows = render([
			userTurn("# task"),
			...completionAttempt("call_same_1", "identical-summary"),
			twlHeld(),
			...completionAttempt("call_same_2", "identical-summary"),
		])
		const completion = completionRows(rows)
		// Two rows, same text, DIFFERENT classification: the hold binds by
		// attempt identity/position, never by summary text.
		expect(completion).toHaveLength(2)
		expect(completion.map((m) => m.isAuthoritativelyCompletedResult === true)).toEqual([false, true])
	})

	// ---------------------------------------------------------------------
	// Case 7: a cancelled session with a prior legitimate success.
	// ---------------------------------------------------------------------
	it("W5.10 cancelled session with a prior legitimate success conserves that success", () => {
		// `finalTurnCompleted:false` is exactly what `status:"cancelled"`
		// produces in `SdkTaskHistory.getClineMessages`.
		const rows = render(
			[
				userTurn("# task"),
				...completionAttempt("call_cancel_ok", "legitimate-success"),
				userTurn("operator follow-up"),
				...completionAttempt("call_cancel_held", "held-after"),
				twlHeld(),
			],
			false,
		)
		expect(authoritativeSummaries(rows)).toEqual(["legitimate-success"])
	})

	// ---------------------------------------------------------------------
	// Case 8: unknown / incomplete historical outcome gets no authority.
	// ---------------------------------------------------------------------
	it("W5.11 no last-attempt-wins: a held final attempt stays non-authoritative", () => {
		const rows = render([
			userTurn("# task"),
			...completionAttempt("call_final_1", "held-earlier"),
			twlHeld(),
			...completionAttempt("call_final_2", "held-final"),
			twlHeld(),
		])
		expect(authoritativeSummaries(rows)).toEqual([])
	})

	it("W5.12 conservation: authoritative rows are exactly the un-held attempts", () => {
		const fixtures = [buildDev01RedactedTranscript(), buildDev01RedactedTranscript({ omitTwlHeldContinuations: true })]
		for (const fixture of fixtures) {
			const rows = render(fixture)
			const authoritative = authoritativeSummaries(rows)
			const held = fixture.filter(isHeldContinuation).length
			// The repair can only REMOVE authority relative to the attempts it
			// sees; it never invents an authoritative row beyond them.
			expect(authoritative.length).toBeLessThanOrEqual(countAttempts(fixture))
			expect(authoritative.length).toBe(countAttempts(fixture) - held)
		}
	})
	// ---------------------------------------------------------------------
	// Case 9: an unrelated recovery control suppresses nothing.
	// ---------------------------------------------------------------------
	it("W5.13 unrelated recovery controls and near-miss text do not suppress a completion", () => {
		const rows = render([
			userTurn("# task"),
			...completionAttempt("call_unrelated", "unrelated-control"),
			// The SIBLING TWL refusal form: a ledger evaluation failure, NOT a
			// held submission.
			{
				role: "user",
				id: "twl-cannot-authorize",
				ts: nextTs(),
				metadata: { userRunSpan: 0 },
				content: [
					{
						type: "text",
						text: "[TASK WORK LEDGER] Completion cannot be authorized: the ledger could not be evaluated. Resolve the outstanding work.",
					},
				],
			} as FixtureMessage,
			// A DIFFERENT runtime-control authority.
			{
				role: "user",
				id: "other-runtime-control",
				ts: nextTs(),
				metadata: { runtimeAuthority: "max_tokens_recovery", userRunSpan: 0 },
				content: [{ type: "text", text: "[SYSTEM] output limit reached; continue." }],
			} as FixtureMessage,
			// A near miss: the prefix is mentioned, not carried at the start.
			{
				role: "user",
				id: "near-miss",
				ts: nextTs(),
				metadata: { userRunSpan: 0 },
				content: [{ type: "text", text: "A stale banner once read [TASK WORK LEDGER] Completion is HELD." }],
			} as FixtureMessage,
		])
		expect(authoritativeSummaries(rows)).toEqual(["unrelated-control"])
	})

	// ---------------------------------------------------------------------
	// Case 10: stale / unrelated attempt identity cannot affect the class.
	// ---------------------------------------------------------------------
	it("W5.14 a later episode's hold cannot affect an earlier committed completion", () => {
		const rows = render([
			userTurn("# task"),
			...completionAttempt("call_old_episode", "earlier-committed"),
			userTurn("second episode"),
			...completionAttempt("call_new_episode", "later-held"),
			twlHeld(),
		])
		expect(authoritativeSummaries(rows)).toEqual(["earlier-committed"])
	})

	it("W5.15 a hold with no resolvable attempt identity affects no classification", () => {
		// The hold is present but no completion tool_result precedes it in its
		// interval, so it cannot bind to any attempt.
		const rows = render([twlHeld(), userTurn("# task"), ...completionAttempt("call_after_orphan_hold", "after-orphan-hold")])
		expect(authoritativeSummaries(rows)).toEqual(["after-orphan-hold"])
	})

	// =====================================================================
	// EAC-03C-C1 — adversarial production-reader witnesses.
	//
	// The historical held-completion vocabulary is producer-owned TEXT. It must
	// never be strong enough to misclassify a legitimate user message, and it
	// must never revoke an authoritative outcome across an unrelated episode.
	// Every witness drives `sdkMessagesToDisplayClineMessages` (the real
	// restoration composition), not a local re-implementation.
	// =====================================================================

	/** A genuine user message: no runtime provenance metadata at all. */
	function genuineUserMessage(text: string): FixtureMessage {
		return {
			role: "user",
			id: `genuine-user-${nextTs()}`,
			ts: nextTs(),
			content: [{ type: "text", text }],
		} as FixtureMessage
	}

	it("W6.1 a genuine user message carrying the exact prefix cannot revoke a prior completion", () => {
		// The user types (or quotes) the producer's own words. No runtime
		// provenance is present, so this carries no completion authority.
		const rows = render([
			userTurn("# task"),
			...completionAttempt("call_legit_prefix", "legit-success"),
			genuineUserMessage(TWL_HELD_COMPLETION_TEXT),
		])
		expect(authoritativeSummaries(rows)).toEqual(["legit-success"])
	})

	it("W6.2 the same text through the supported <user_input> envelope is still genuine user input", () => {
		// Real user prompts travel wrapped in the supported envelope; the
		// display reader strips it. After stripping, a text-only classifier
		// would see producer-shaped text. The envelope is user-input
		// provenance and must survive that normalization.
		const rows = render([
			userTurn("# task"),
			...completionAttempt("call_legit_envelope", "legit-success"),
			genuineUserMessage(`<user_input mode="act">${TWL_HELD_COMPLETION_TEXT}</user_input>`),
		])
		expect(authoritativeSummaries(rows)).toEqual(["legit-success"])
	})

	it("W6.3 the historical runtime-generated held continuation still suppresses its own attempt", () => {
		// Conservation of the DEV-01 repair: the observed historical shape is
		// `role:"user"` + `metadata:{userRunSpan:0}` + the producer's text.
		const rows = render([userTurn("# task"), ...completionAttempt("call_hist_held", "hist-held"), twlHeld()])
		expect(completionRows(rows)).toHaveLength(1)
		expect(authoritativeSummaries(rows)).toEqual([])
		// ...and the producer's second observed form, `HELD (<effect>). ...`,
		// binds the same way.
		const secondForm = render([
			userTurn("# task"),
			...completionAttempt("call_hist_held_2", "hist-held-2"),
			twlHeld("[TASK WORK LEDGER] Completion is HELD (admission_refused). The durable ledger still owes work: x."),
		])
		expect(authoritativeSummaries(secondForm)).toEqual([])
	})

	it("W6.4 an invalid suffix immediately after HELD is a near-miss, not a producer form", () => {
		const suffixes = ["HELDUP: not a producer form", "HELDING pending", "HELD_MORE"]
		for (const suffix of suffixes) {
			const rows = render([
				userTurn("# task"),
				...completionAttempt(`call_near_miss_${suffix.length}`, "near-miss-committed"),
				twlHeld(`[TASK WORK LEDGER] Completion is ${suffix}`),
			])
			expect(authoritativeSummaries(rows)).toEqual(["near-miss-committed"])
		}
	})

	it("W6.5 an unrelated later episode's held-looking text cannot revoke an earlier completion", () => {
		// Episode 2 opens with a genuine user turn and contains held-shaped
		// text, but no completion attempt of its own. There is nothing for the
		// hold to defer, so it must not reach back into episode 1.
		const rows = render([
			userTurn("# task"),
			...completionAttempt("call_ep1_committed", "episode-1-committed"),
			userTurn("second episode"),
			twlHeld(),
		])
		expect(authoritativeSummaries(rows)).toEqual(["episode-1-committed"])
	})

	it("W6.6 a tool-result carrier containing the exact prefix is not a completion control", () => {
		const rows = render([
			userTurn("# task"),
			...completionAttempt("call_tool_carrier", "tool-carrier-committed"),
			{
				role: "user",
				id: "tool-result-carrier",
				ts: nextTs(),
				content: [
					{
						type: "tool_result",
						tool_use_id: "read_files",
						name: "read_files",
						content: [{ type: "text", text: TWL_HELD_COMPLETION_TEXT }],
					},
				],
			} as FixtureMessage,
		])
		expect(authoritativeSummaries(rows)).toEqual(["tool-carrier-committed"])
	})

	it("W6.7 the sibling 'Completion cannot be authorized' refusal is not a held-submission marker", () => {
		// Recorded as UNQUALIFIED by this ACT: a ledger evaluation failure is a
		// different producer form and must not negate a completion.
		const rows = render([
			userTurn("# task"),
			...completionAttempt("call_sibling_refusal", "sibling-committed"),
			{
				role: "user",
				id: "twl-cannot-authorize-producer",
				ts: nextTs(),
				metadata: { userRunSpan: 0 },
				content: [
					{
						type: "text",
						text: "[TASK WORK LEDGER] Completion cannot be authorized: the ledger could not be evaluated (x). Continue the outstanding work.",
					},
				],
			} as FixtureMessage,
		])
		expect(authoritativeSummaries(rows)).toEqual(["sibling-committed"])
	})

	it("W6.8 DEV-01 conservation survives the narrowing: 7 completion rows, 1 authoritative", () => {
		const rows = render(buildDev01RedactedTranscript())
		expect(completionRows(rows)).toHaveLength(7)
		expect(authoritativeSummaries(rows)).toEqual(["summary-attempt-7"])
	})
})
