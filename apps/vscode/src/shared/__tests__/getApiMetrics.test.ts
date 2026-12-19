import { describe, it } from "bun:test"
import { strict as assert } from "node:assert"
import type { ClineMessage } from "../ExtensionMessage"
import {
	getApiMetrics,
	getLastApiReqContextInputObservation,
	getLastApiReqContextInputTokens,
	getLastApiReqTotalTokens,
} from "../getApiMetrics"

describe("getApiMetrics", () => {
	it("includes subagent_usage in aggregate totals", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({
					tokensIn: 10,
					tokensOut: 20,
					cacheWrites: 3,
					cacheReads: 1,
					cost: 0.12,
				}),
			},
			{
				ts: 2,
				type: "say",
				say: "subagent_usage",
				text: JSON.stringify({
					source: "subagents",
					tokensIn: 4,
					tokensOut: 8,
					cacheWrites: 2,
					cacheReads: 1,
					cost: 0.05,
				}),
			},
			{
				ts: 3,
				type: "say",
				say: "deleted_api_reqs",
				text: JSON.stringify({
					tokensIn: 6,
					tokensOut: 9,
					cacheWrites: 1,
					cacheReads: 0,
					cost: 0.03,
				}),
			},
		]

		const metrics = getApiMetrics(messages)

		assert.equal(metrics.totalTokensIn, 20)
		assert.equal(metrics.totalTokensOut, 37)
		assert.equal(metrics.totalCacheWrites, 6)
		assert.equal(metrics.totalCacheReads, 2)
		assert.ok(Math.abs(metrics.totalCost - 0.2) < 1e-9)
	})

	it("ignores malformed usage payloads", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "subagent_usage",
				text: "{not-json",
			},
		]

		const metrics = getApiMetrics(messages)
		assert.equal(metrics.totalTokensIn, 0)
		assert.equal(metrics.totalTokensOut, 0)
		assert.equal(metrics.totalCost, 0)
	})
})

describe("getLastApiReqTotalTokens", () => {
	it("uses only the latest api_req_started payload", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "subagent_usage",
				text: JSON.stringify({
					source: "subagents",
					tokensIn: 100,
					tokensOut: 200,
				}),
			},
			{
				ts: 2,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({
					tokensIn: 11,
					tokensOut: 7,
					cacheWrites: 2,
					cacheReads: 3,
				}),
			},
		]

		const total = getLastApiReqTotalTokens(messages)
		assert.equal(total, 23)
	})

	it("keeps the last request's genuine total when a compaction divider postdates it (no ratio transfer across scales)", () => {
		// Strategy-D: the compaction counters are on the SDK estimator scale
		// (chars/4-class), not the provider-reported request scale. Multiplying
		// the genuine prior provider observation by `tokensAfter/tokensBefore`
		// synthesized a wrong-scale value. The repair makes the consumer
		// return the genuine prior observation unchanged, and let the next
		// request's real usage supersede it. See
		// ACT-CLINEMM-COMPACTION-TOKEN-RESCALING-CONSUMER-REPAIR01 §
		// "Frozen RED for the post-fix regression oracle" and the function
		// doc-comment in getApiMetrics.ts for the full rationale.
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 90_000, tokensOut: 5_000, cacheReads: 5_000 }),
			},
			{
				ts: 2,
				type: "say",
				say: "compaction",
				text: JSON.stringify({ status: "completed", mode: "manual", tokensBefore: 200_000, tokensAfter: 50_000 }),
			},
		]

		const total = getLastApiReqTotalTokens(messages)
		// Genuine prior total: 90_000 + 5_000 + 0 + 5_000 = 100_000.
		// Pre-repair (buggy HEAD): 25_000 (the wrong-scale ratio
		// was applied). Post-repair: 100_000 (truthful).
		assert.equal(total, 100_000)
	})

	it("does not compound multiple compactions into the last request total (post-repair behavior)", () => {
		// Strategy-D: the consumer returns the genuine prior provider
		// observation unchanged, regardless of how many compaction
		// dividers postdate it. Compaction ratios are not transferred
		// across scales; there is nothing to "compound".
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 100_000 }),
			},
			{
				ts: 2,
				type: "say",
				say: "compaction",
				text: JSON.stringify({ status: "completed", mode: "manual", tokensBefore: 200_000, tokensAfter: 100_000 }),
			},
			{
				ts: 3,
				type: "say",
				say: "compaction",
				text: JSON.stringify({ status: "completed", mode: "manual", tokensBefore: 100_000, tokensAfter: 50_000 }),
			},
		]

		const total = getLastApiReqTotalTokens(messages)
		// Genuine prior total: 100_000. Pre-repair (buggy HEAD): 25_000
		// ((100k → 50% → 50%) of 100k, compounded twice). Post-repair:
		// 100_000 (no transfer, no compounding).
		assert.equal(total, 100_000)
	})

	it("does not grow the request total when a compaction made the estimated context larger (post-repair: stale but truthful)", () => {
		// Compacting a tiny conversation can produce a summary bigger than
		// the original messages, so the post-compaction divisor ratio can
		// exceed 1. Pre-repair: the header would multiply by 1.3,
		// yielding 6_500 (a synthesized larger value). Post-repair: the
		// consumer returns the genuine pre-compaction value unchanged.
		// The header now displays a stale pre-compaction value until the
		// next request's real usage lands; that is truthful (not
		// synthesized), and the next request supersedes it (G3).
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 4_000, tokensOut: 1_000 }),
			},
			{
				ts: 2,
				type: "say",
				say: "compaction",
				text: JSON.stringify({ status: "completed", mode: "manual", tokensBefore: 1_000, tokensAfter: 1_300 }),
			},
		]

		const total = getLastApiReqTotalTokens(messages)
		// Genuine prior total: 4_000 + 1_000 + 0 + 0 = 5_000.
		// Pre-repair (buggy HEAD): 6_500 (4_000 * 1.3 + 1_000 * 1.3,
		// etc., i.e. 5_000 * 1.3 = 6_500). Post-repair: 5_000.
		assert.equal(total, 5_000)
	})

	it("leaves the request total unscaled when a completed compaction lacks token counters", () => {
		// The coordinator's fallback divider carries only message counts.
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 40_000, tokensOut: 2_000 }),
			},
			{
				ts: 2,
				type: "say",
				say: "compaction",
				text: JSON.stringify({ status: "completed", mode: "manual", messagesBefore: 40, messagesAfter: 6 }),
			},
		]

		const total = getLastApiReqTotalTokens(messages)
		assert.equal(total, 42_000)
	})

	it("returns 0 when a compaction completed but no request preceded it", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "compaction",
				text: JSON.stringify({ status: "completed", mode: "manual", tokensBefore: 95_000, tokensAfter: 30_000 }),
			},
		]

		const total = getLastApiReqTotalTokens(messages)
		assert.equal(total, 0)
	})

	it("ignores compaction rows without a usable compacted size", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 11, tokensOut: 7, cacheWrites: 2, cacheReads: 3 }),
			},
			{
				ts: 2,
				type: "say",
				say: "compaction",
				text: JSON.stringify({ status: "started", mode: "auto" }),
			},
			{
				ts: 3,
				type: "say",
				say: "compaction",
				text: JSON.stringify({ status: "failed", mode: "auto" }),
			},
		]

		const total = getLastApiReqTotalTokens(messages)
		assert.equal(total, 23)
	})

	it("prefers a request newer than the last compaction", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "compaction",
				text: JSON.stringify({ status: "completed", mode: "auto", tokensBefore: 95_000, tokensAfter: 30_000 }),
			},
			{
				ts: 2,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 31_000, tokensOut: 1_000 }),
			},
		]

		const total = getLastApiReqTotalTokens(messages)
		assert.equal(total, 32_000)
	})
})

describe("getLastApiReqContextInputTokens", () => {
	it("returns tokensIn + cacheReads + cacheWrites from the last api_req_started payload", () => {
		// ACT-CLINEMM-CONTEXT-ACCOUNTING-TRUTH01 (CORRECTION01): the UI's
		// context-occupancy projection must read the provider-normalized
		// context-input token count (the AI SDK `inputTokens.total` contract:
		// `tokensIn + cacheReads + cacheWrites`) — i.e. the actual prompt size
		// that competed for the model's window on the last request. Output
		// tokens are deliberately excluded (they describe the previous
		// response, not the current request's input occupancy).
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "subagent_usage",
				text: JSON.stringify({
					source: "subagents",
					tokensIn: 100,
					tokensOut: 200,
				}),
			},
			{
				ts: 2,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({
					tokensIn: 11,
					tokensOut: 7,
					cacheWrites: 2,
					cacheReads: 3,
				}),
			},
		]

		// 11 + 2 + 3 = 16
		assert.equal(getLastApiReqContextInputTokens(messages), 16)
	})

	it("OpenAI-compatible inclusive cache accounting: tokensIn already contains the cached subset", () => {
		// Provider #11037 / OpenAI-compatible semantic: the upstream
		// `prompt_tokens` (which becomes `tokensIn` after
		// `normalizeUsageEvent`) already includes the cached tokens as the
		// *uncached* portion: the AI SDK OpenAI-compat adapter emits
		// `noCache = prompt_tokens - cached_tokens`. The fork's producer seam
		// therefore produces disjoint buckets whose sum equals the original
		// inclusive `prompt_tokens`. The helper sums them back to recover
		// that inclusive total — the size of the prompt that competed for
		// the model's window.
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({
					// noCache = prompt_tokens - cached_tokens = 297402 - 148167 = 149235
					tokensIn: 149_235,
					tokensOut: 8_000,
					cacheWrites: 0,
					cacheReads: 148_167,
				}),
			},
		]

		// Inclusive prompt size = 149_235 + 0 + 148_167 = 297_402.
		// This is NOT a double-count: after `normalizeUsageEvent`, the
		// three buckets are disjoint and the sum is the original
		// `prompt_tokens` (== AI SDK `inputTokens.total`).
		assert.equal(getLastApiReqContextInputTokens(messages), 297_402)
		assert.equal(getLastApiReqTotalTokens(messages), 305_402)
	})

	it("Anthropic-native exclusive cache accounting: tokensIn excludes the cached subset", () => {
		// Anthropic prompt caching semantic: `input_tokens` (which becomes
		// `tokensIn` after `normalizeUsageEvent`) contains only the uncached
		// input. `cache_read_input_tokens` and `cache_creation_input_tokens`
		// are reported separately. The helper therefore sums all three
		// disjoint buckets to recover the actual context-input size that
		// competed for the window.
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({
					tokensIn: 50,
					tokensOut: 30,
					cacheWrites: 0,
					cacheReads: 100_000,
				}),
			},
		]

		// 50 + 0 + 100_000 = 100_050 (Anthropic's documented total).
		assert.equal(getLastApiReqContextInputTokens(messages), 100_050)
	})

	it("Anthropic cache creation: cacheWrites contribute to context-input size", () => {
		// `cache_creation_input_tokens` adds to context input on creation.
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({
					tokensIn: 200,
					tokensOut: 50,
					cacheWrites: 12_500,
					cacheReads: 0,
				}),
			},
		]

		// 200 + 12_500 + 0 = 12_700
		assert.equal(getLastApiReqContextInputTokens(messages), 12_700)
	})

	it("tokensOut never contributes to context-input occupancy", () => {
		// Output tokens describe the previous response. They must never
		// inflate the numerator regardless of size.
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({
					tokensIn: 10,
					tokensOut: 500_000,
					cacheWrites: 0,
					cacheReads: 0,
				}),
			},
		]

		assert.equal(getLastApiReqContextInputTokens(messages), 10)
		assert.equal(getLastApiReqTotalTokens(messages), 500_010)
	})

	it("keeps the context-input total at the genuine prior observation when a compaction divider postdates it (Strategy-D: no ratio transfer across scales)", () => {
		// Strategy-D mirror of `getLastApiReqTotalTokens`: the consumer must
		// not synthesize a wrong-scale rescaled context-input value. The
		// prior genuine `tokensIn + cacheReads + cacheWrites` is returned
		// unchanged, regardless of any compaction ratio. See the function
		// doc-comment in getApiMetrics.ts and the repair ACT § G2 (regression
		// oracle). The disjoint-bucket semantics are preserved (G5).
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 90_000, tokensOut: 5_000, cacheReads: 5_000 }),
			},
			{
				ts: 2,
				type: "say",
				say: "compaction",
				text: JSON.stringify({ status: "completed", mode: "manual", tokensBefore: 200_000, tokensAfter: 50_000 }),
			},
		]

		// Genuine context-input total: 90_000 + 0 + 5_000 = 95_000.
		// Pre-repair (buggy HEAD): 23_750 (95_000 * 0.25, wrong-scale
		// synthesis). Post-repair: 95_000.
		assert.equal(getLastApiReqContextInputTokens(messages), 95_000)
	})

	// R0-A — LIVE-SYMPTOM FORENSIC WITNESS (re-purposed post-repair)
	//
	// ACT-CLINEMM-COMPACTION-TOKEN-ACCOUNTING-TRUTH-RECON01 §6 R0-A
	// (factory causal reviewer 2026-09-02, recon step 1; superseded by
	// R0' on 2026-09-02 — see ACT §6 R0' / R0' note).
	//
	// Pre-repair, R0-A asserted that the buggy HEAD consumer at the
	// LIVE-symptom input produced the fabricated header value (~7.1k)
	// matching the observed header:
	//
	//   lastRequestInput = 167_100
	//   tokensBefore     = 680_100
	//   tokensAfter      = 28_900
	//
	//   buggy output = ceil(167_100 * (28_900 / 680_100))
	//                = ceil(7_100.7)
	//                = 7_101
	//
	// That arithmetic binding is preserved here as a WITNESS
	// (PRODUCTION_FORMULA_BIND), but the assertion now inverts the
	// invariant: post-repair the consumer must NOT synthesize the
	// fabricated wrong-scale value. The genuine prior provider
	// observation (167_100, plus any cache buckets) is returned
	// unchanged, regardless of subsequent compaction dividers.
	//
	// R0-A no longer demonstrates the LIVE-symptom; instead, it now
	// witnesses that the consumer's post-repair output on those exact
	// numbers is NOT the projected synthesized value. This is the same
	// G2 invariant with the original LIVE numbers, kept for forensic
	// continuity with the recon.
	//
	// R0-B and R0-C from commit 2916fb9fd were HALT_RED_NOT_REPRODUCED
	// by the factory causal reviewer (2026-09-02). The "permitted
	// values" list asserted by R0-B was not an independently established
	// production invariant. The doc-comment-vs-behavior claim of R0-C
	// is contradicted by the doc comment's own text ("rescaled by any
	// completed compactions"). Both tests removed.
	//
	// R0' — COMPACTION INPUT IDENTITY — was the load-bearing next
	// discriminator (see ACT §6 R0'); see also
	// ACT-CLINEMM-COMPACTION-TOKEN-RESCALING-CONSUMER-REPAIR01 §
	// "Frozen RED for the post-fix regression oracle" which is now the
	// authoritative repair oracle (G2 above; same invariant).
	it("[R0-A] consumer does not synthesize the LIVE-symptom wrong-scale value (~7.1k) post-repair", () => {
		// PRODUCTION_FORMULA_BIND / POST-REPAIR NOT_FABRICATED.
		// The genuine prior provider observation must be returned
		// unchanged; the rescaling that previously matched the LIVE
		// header (~7.1k) is removed.
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 167_100, tokensOut: 8_000, cacheReads: 0, cacheWrites: 0 }),
			},
			{
				ts: 2,
				type: "say",
				say: "compaction",
				text: JSON.stringify({
					status: "completed",
					mode: "auto",
					tokensBefore: 680_100,
					tokensAfter: 28_900,
				}),
			},
		]

		// Genuine context-input total: 167_100 + 0 + 0 = 167_100.
		// Pre-repair (buggy HEAD): 7_101 (the LIVE-observed fabricated
		// value). Post-repair: 167_100 (genuine prior observation).
		// Forensic note: the rescaling that previously matched the
		// LIVE symptom has been REMOVED; the consumer no longer
		// produces 7_101 in this configuration. The LIVE-symptom
		// header itself, observed in production, WAS this projected
		// value; the post-repair header on the same input returns
		// 167_100 instead (stale pre-compaction value, not synthesized).
		assert.equal(getLastApiReqContextInputTokens(messages), 167_100)
	})

	it("returns 0 when no api_req_started message exists", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "compaction",
				text: JSON.stringify({ status: "completed", mode: "manual", tokensBefore: 95_000, tokensAfter: 30_000 }),
			},
		]

		assert.equal(getLastApiReqContextInputTokens(messages), 0)
	})

	it("distinguishes an observed zero input count from no provider observation", () => {
		const zeroUsage: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 0, tokensOut: 10, cacheReads: 0, cacheWrites: 0 }),
			},
		]
		const noUsage: ClineMessage[] = []

		assert.equal(getLastApiReqContextInputTokens(zeroUsage), 0)
		assert.equal(getLastApiReqContextInputTokens(noUsage), 0)
		assert.deepEqual(getLastApiReqContextInputObservation(zeroUsage), { value: 0 })
		assert.equal(getLastApiReqContextInputObservation(noUsage), undefined)
	})

	it("returns 0 when the api_req_started payload has no tokensIn", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensOut: 500 }),
			},
		]

		assert.equal(getLastApiReqContextInputTokens(messages), 0)
	})

	it("ignores malformed api_req_started payloads", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: "{not-json",
			},
		]

		assert.equal(getLastApiReqContextInputTokens(messages), 0)
	})

	// G2 — CONSUMER-SEAM REPAIR ORACLE
	//   ACT-CLINEMM-COMPACTION-TOKEN-RESCALING-CONSUMER-REPAIR01 §
	//   "Frozen RED for the post-fix regression oracle".
	//
	// Honest shape (per factory causal reviewer 2026-09-02):
	//   Given an incompatible baseline (compaction telemetry
	//   tokensBefore/tokensAfter is on the SDK estimator scale,
	//   a different scale from the provider-reported usage that
	//   drives previousProviderInput), getApiMetrics must NOT
	//   manufacture a synthesized post-compaction request-input
	//   value:
	//
	//     fabricated = previousProviderInput * tokensAfter/tokensBefore
	//
	//   At buggy HEAD, this assertion FAILS because the consumer
	//   currently synthesizes exactly that value.
	//
	//   After Strategy-D repair, this assertion PASSES — the
	//   consumer returns the truthful (genuine, unchanged) prior
	//   provider observation rather than fabricating a rescaled
	//   value on the wrong scale.
	//
	// G2 deliberately does NOT pre-judge the post-repair value
	// (it does not assert a specific number); it only asserts
	// that the consumer does not synthesize a wrong-scale value.
	it("[G2] does not synthesize a post-compaction request-input value by multiplying prior provider observation by the compaction H-space ratio", () => {
		const previousProviderInput = 100_000
		const previousRequest = {
			ts: 1,
			type: "say" as const,
			say: "api_req_started" as const,
			text: JSON.stringify({ tokensIn: previousProviderInput }),
		}
		const compactionDivider = {
			ts: 2,
			type: "say" as const,
			say: "compaction" as const,
			text: JSON.stringify({
				status: "completed",
				mode: "manual",
				tokensBefore: 1_000_000,
				tokensAfter: 1_000,
			}),
		}

		const messages: ClineMessage[] = [previousRequest, compactionDivider]

		const fabricated = Math.ceil((previousProviderInput * 1_000) / 1_000_000)
		const actual = getLastApiReqContextInputTokens(messages)

		// Genuine unchanged value (100_000) differs from fabricated
		// (100); the two outcomes are not the same — the repair
		// choice matters, so G2 is not a tautology.
		assert.notEqual(previousProviderInput, fabricated)
		// The repair oracle itself: the consumer must NOT
		// synthesize the wrong-scale fabricated value.
		assert.notEqual(actual, fabricated)
	})

	// G3 — GENUINE TRUTH RESTORATION
	//   When a NEW api_req_started arrives AFTER the compaction
	//   divider, the consumer must use the new provider observation
	//   as the genuine post-compaction truth. No retroactive ratio
	//   is applied to the new observation. Strategy D walks the
	//   messages from the end and returns the first api_req_started
	//   payload's disjoint-bucket sum.
	it("[G3] uses the post-compaction api_req_started observation as ground truth (no retroactive ratio)", () => {
		const preCompactRequest = {
			ts: 1,
			type: "say" as const,
			say: "api_req_started" as const,
			text: JSON.stringify({ tokensIn: 90_000 }),
		}
		const compactionDivider = {
			ts: 2,
			type: "say" as const,
			say: "compaction" as const,
			text: JSON.stringify({
				status: "completed",
				mode: "manual",
				tokensBefore: 1_000_000,
				tokensAfter: 1_000,
			}),
		}
		const postCompactRequest = {
			ts: 3,
			type: "say" as const,
			say: "api_req_started" as const,
			text: JSON.stringify({ tokensIn: 123_456 }),
		}

		const messages: ClineMessage[] = [preCompactRequest, compactionDivider, postCompactRequest]
		assert.equal(getLastApiReqContextInputTokens(messages), 123_456)
	})

	// G4 — POSITIVE COMPATIBILITY
	//   When no compaction has occurred at all, the consumer returns
	//   the genuine prior provider observation, unchanged. This is
	//   the "truncation-doesn't-engage regime" — there's no ratio
	//   to apply and no fabrication to suppress.
	it("[G4] returns the genuine prior provider observation when no compaction has occurred", () => {
		const request = {
			ts: 1,
			type: "say" as const,
			say: "api_req_started" as const,
			text: JSON.stringify({ tokensIn: 90_000, cacheReads: 5_000 }),
		}
		assert.equal(getLastApiReqContextInputTokens([request]), 95_000)
	})

	// G5 — PRESENTATION CONSERVATION
	//   The shared input contract (`tokensIn + cacheReads +
	//   cacheWrites`) is preserved by Strategy D — it modifies
	//   only the ratio-removal decision, not the disjoint-bucket
	//   semantics. cacheReads and cacheWrites continue to flow
	//   through the sum.
	it("[G5] preserves disjoint cacheReads/cacheWrites contribution (presentation conservation)", () => {
		const request = {
			ts: 1,
			type: "say" as const,
			say: "api_req_started" as const,
			text: JSON.stringify({ tokensIn: 80_000, cacheReads: 12_000, cacheWrites: 8_000 }),
		}
		// 80_000 + 12_000 + 8_000 = 100_000 — the disjoint-bucket
		// semantic total is preserved (no ratio, no rescale; just
		// the disjoint sum).
		assert.equal(getLastApiReqContextInputTokens([request]), 100_000)
	})
})

// ============================================================================
// ACT-CLINEMM-VTK-CA-01 — VTK-CA-01 canonical token-accounting witnesses
// ============================================================================
//
// The live defect: for the OpenAI-compatible inclusive profile the producer
// (`message-translator.ts::normalizeUsageEvent`, CE-01-C02) publishes
// `{ tokensIn: 0 (fabricated, because cacheWrites is unreported),
//    cacheReads: 6965, totalInputTokens: 46769 }`.
// The old consumer ignored `totalInputTokens` and summed the disjoint buckets
// `0 + 6965 + 0 = 6965` => "7.0k Prv". The provider's inclusive total is the
// logical prompt occupancy; the cached subset is NEVER added to it.
//
// The tuple (46,769 total / 6,965 read / 39,804 non-read) is a SYNTHETIC_REAL
// fixture: it reproduces the shape the real producer emits, traversing the real
// production selector. It is not a captured provider receipt.
describe("VTK-CA-01 context-occupancy token accounting", () => {
	const apiReq = (payload: Record<string, unknown>): ClineMessage => ({
		ts: 1,
		type: "say",
		say: "api_req_started",
		text: JSON.stringify(payload),
	})

	it("T01: valid inclusive total + read => logical input is the inclusive total", () => {
		const messages = [apiReq({ tokensIn: 0, cacheReads: 6_965, totalInputTokens: 46_769 })]
		assert.equal(getLastApiReqContextInputTokens(messages), 46_769)
		assert.deepEqual(getLastApiReqContextInputObservation(messages), { value: 46_769 })
	})

	it("T02: cache-read variations leave the logical input unchanged (cache independence)", () => {
		for (const cacheReads of [0, 6_965, 23_384, 46_769]) {
			const messages = [apiReq({ tokensIn: 0, cacheReads, totalInputTokens: 46_769 })]
			assert.equal(getLastApiReqContextInputTokens(messages), 46_769)
		}
	})

	it("T03: occupancy follows the designated invocation's total (read fixed)", () => {
		for (const totalInputTokens of [40_266, 43_921, 46_769]) {
			const messages = [apiReq({ tokensIn: 0, cacheReads: 6_965, totalInputTokens })]
			assert.equal(getLastApiReqContextInputTokens(messages), totalInputTokens)
		}
	})

	it("T06: absent optional cache detail preserves a known total", () => {
		const messages = [apiReq({ totalInputTokens: 46_769 })]
		assert.equal(getLastApiReqContextInputTokens(messages), 46_769)
	})

	it("T07: malformed total is not promoted to an exact occupancy (no optimistic headroom)", () => {
		// Negative, non-finite, non-integral and unsafe-integer totals are all
		// rejected; the derived bucket sum is NOT substituted.
		for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY, 46_769.5, Number.MAX_SAFE_INTEGER + 1]) {
			const messages = [apiReq({ tokensIn: 100, cacheReads: 6_965, totalInputTokens: bad })]
			assert.equal(getLastApiReqContextInputObservation(messages), undefined)
		}
	})

	it("T09: the last (designated) invocation supersedes an earlier one", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 0, cacheReads: 6_965, totalInputTokens: 43_921 }),
			},
			{
				ts: 2,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 0, cacheReads: 6_965, totalInputTokens: 46_769 }),
			},
		]
		assert.equal(getLastApiReqContextInputTokens(messages), 46_769)
	})

	it("T12: cumulative cache read across requests does not become the occupancy", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 0, cacheReads: 6_965, totalInputTokens: 40_266 }),
			},
			{
				ts: 2,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 0, cacheReads: 6_965, totalInputTokens: 43_921 }),
			},
			{
				ts: 3,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 0, cacheReads: 6_965, totalInputTokens: 46_769 }),
			},
		]
		// Occupancy is invocation-scoped: 46,769, never 3 * 6,965 = 20,895.
		assert.equal(getLastApiReqContextInputTokens(messages), 46_769)
	})

	it("T13: a compaction divider does not force monotonic occupancy (prior observation retained)", () => {
		const messages: ClineMessage[] = [
			{
				ts: 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({ tokensIn: 0, cacheReads: 6_965, totalInputTokens: 46_769 }),
			},
			{
				ts: 2,
				type: "say",
				say: "compaction",
				text: JSON.stringify({ status: "completed", mode: "manual", tokensBefore: 95_000, tokensAfter: 30_000 }),
			},
		]
		assert.equal(getLastApiReqContextInputTokens(messages), 46_769)
	})

	it("legacy disjoint path (no inclusive total) is preserved unchanged", () => {
		// No totalInputTokens carried: the disjoint-bucket reconstruction is
		// retained for back-compatibility.
		const messages = [apiReq({ tokensIn: 39_804, cacheReads: 6_965, cacheWrites: 0 })]
		assert.equal(getLastApiReqContextInputTokens(messages), 46_769)
	})

	it("inclusive total is never double-added with the cache read", () => {
		const messages = [apiReq({ tokensIn: 39_804, cacheReads: 6_965, totalInputTokens: 46_769 })]
		// NOT 46_769 + 6_965 = 53_734.
		assert.equal(getLastApiReqContextInputTokens(messages), 46_769)
	})
})

// ============================================================================
// ACT-CLINEMM-VTK-CA-01-C1 — numeric-domain correspondence (P05 / C02–C04)
// ============================================================================
//
// The parent repair (VTK-CA-01) made the INCLUSIVE total authoritative. This
// block closes the NUMERIC-DOMAIN correspondence gap: the runtime legacy path
// (no inclusive total carried) must admit exactly the exact-safe-integer
// domain the formal model admits (`ValidTokenCount`), and must REFUSE a
// malformed present component rather than hiding it behind a validated sum.
//
// Model symbols bound: `LegacyDisjointSum` / `OptionalBucketValid` and the
// P05_Legacy* lemmas in `tools/formal-verification/verification/
// vtk_ca.token-accounting.dfy`. These are SYNTHETIC_REAL witnesses: they
// traverse the real production selector with fixture shapes; they are not
// captured provider receipts.
describe("VTK-CA-01-C1 legacy numeric-domain correspondence (P05)", () => {
	const apiReq = (payload: Record<string, unknown>): ClineMessage => ({
		ts: 1,
		type: "say",
		say: "api_req_started",
		text: JSON.stringify(payload),
	})

	it("C02a: a fractional legacy total is refused, never an exact occupancy", () => {
		// RED before the C1 repair: returned { value: 1.5 }.
		assert.equal(getLastApiReqContextInputObservation([apiReq({ tokensIn: 1.5 })]), undefined)
		assert.equal(getLastApiReqContextInputObservation([apiReq({ tokensIn: 10, cacheReads: 1.5 })]), undefined)
	})

	it("C02b: an unsafe-integer legacy total is refused", () => {
		// RED before the C1 repair: returned { value: 9007199254740992 }.
		const unsafe = Number.MAX_SAFE_INTEGER + 1
		assert.equal(getLastApiReqContextInputObservation([apiReq({ tokensIn: unsafe })]), undefined)
		// 2^53 is exactly the first unsafe integer.
		assert.equal(Number.isSafeInteger(unsafe), false)
	})

	it("C02c: a negative legacy component is refused (cancellation cannot hide it)", () => {
		// RED before the C1 repair: tokensIn -5 + cacheReads 10 => { value: 5 };
		// tokensIn -6965 + cacheReads 6965 => { value: 0 }.
		assert.equal(getLastApiReqContextInputObservation([apiReq({ tokensIn: -5, cacheReads: 10 })]), undefined)
		assert.equal(getLastApiReqContextInputObservation([apiReq({ tokensIn: -6_965, cacheReads: 6_965 })]), undefined)
	})

	it("C02d: an unsafe legacy component is refused", () => {
		// RED before the C1 repair: returned 9007199254741002 (unsafe).
		const unsafe = Number.MAX_SAFE_INTEGER + 1
		assert.equal(getLastApiReqContextInputObservation([apiReq({ tokensIn: 10, cacheReads: unsafe })]), undefined)
	})

	it("C02e: a malformed OPTIONAL bucket is refused (not coerced to zero)", () => {
		// A malformed PRESENT optional bucket is NOT an absent optional bucket.
		for (const bad of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, "9", null]) {
			assert.equal(getLastApiReqContextInputObservation([apiReq({ tokensIn: 100, cacheReads: bad })]), undefined)
			assert.equal(getLastApiReqContextInputObservation([apiReq({ tokensIn: 100, cacheWrites: bad })]), undefined)
		}
	})

	it("C02f: a legacy sum that overflows the exact domain is refused", () => {
		// RED before the C1 repair: MAX_SAFE + 1 via two buckets => unsafe 9007199254740992.
		assert.equal(
			getLastApiReqContextInputObservation([apiReq({ tokensIn: Number.MAX_SAFE_INTEGER, cacheReads: 1 })]),
			undefined,
		)
	})

	it("C03a: valid legacy records and boundary values are preserved", () => {
		// Known zero and normal valid counts.
		assert.deepEqual(getLastApiReqContextInputObservation([apiReq({ tokensIn: 0, cacheReads: 0, cacheWrites: 0 })]), {
			value: 0,
		})
		assert.deepEqual(getLastApiReqContextInputObservation([apiReq({ tokensIn: 10, cacheReads: 20, cacheWrites: 30 })]), {
			value: 60,
		})
		// The MAX_SAFE boundary is admitted exactly.
		assert.deepEqual(getLastApiReqContextInputObservation([apiReq({ tokensIn: Number.MAX_SAFE_INTEGER })]), {
			value: Number.MAX_SAFE_INTEGER,
		})
	})

	it("C03b: a valid legacy no-cache record keeps working (absent optional = zero)", () => {
		// P05_LegacyAbsentOptionalIsZero: an absent optional cache bucket with a
		// valid required bucket stays an exact observation of that bucket.
		assert.deepEqual(getLastApiReqContextInputObservation([apiReq({ tokensIn: 39_804 })]), { value: 39_804 })
		// An explicitly-present zero optional bucket is equivalent to absence.
		assert.deepEqual(getLastApiReqContextInputObservation([apiReq({ tokensIn: 39_804, cacheReads: 0 })]), {
			value: 39_804,
		})
		// The incident disjoint tuple is preserved: 39_804 + 6_965 + 0 = 46_769.
		assert.deepEqual(
			getLastApiReqContextInputObservation([apiReq({ tokensIn: 39_804, cacheReads: 6_965, cacheWrites: 0 })]),
			{ value: 46_769 },
		)
	})

	it("C04a: an absent required legacy bucket is UNKNOWN (no observation), not zero", () => {
		// P05_LegacyMissingRequiredIsUnknown.
		assert.equal(getLastApiReqContextInputObservation([apiReq({ cacheReads: 6_965, cacheWrites: 0 })]), undefined)
		assert.equal(getLastApiReqContextInputObservation([apiReq({})]), undefined)
	})

	it("C04b: a malformed present bucket is distinct from an absent optional bucket", () => {
		// Absent optional => zero default (valid); present-but-malformed => refused.
		assert.deepEqual(getLastApiReqContextInputObservation([apiReq({ tokensIn: 42 })]), { value: 42 })
		assert.equal(getLastApiReqContextInputObservation([apiReq({ tokensIn: 42, cacheReads: 1.5 })]), undefined)
	})
})

// ============================================================================
// ACT-CLINEMM-VTK-CA-01-C1 — invocation/freshness authority (P06 / P09 / C05)
// ============================================================================
//
// Consumer semantics established by source inspection: the ONLY production
// consumer of the observation is a display projection. ChatView.tsx:149 reads
// `getLastApiReqContextInputObservation(modifiedMessages)?.value` into
// `lastApiReqContextInputTokens`, consumed by `ContextWindow.tsx:`
// `selectContextUsageAuthority({ providerInputTokens })` ("Provider-reported
// input for the last reported request" / "Prv"), and by the TaskHeader
// tooltip. It is NOT read by compaction, HEP, budget or admission: those use
// independent authorities (sdk-compaction-coordinator / hep-compaction-shadow).
//
// Therefore a legitimate previous-ELIGIBLE-observation projection is correct
// and is preserved; the selector must never substitute a stale observation
// for a *current* exact fact, and must never invent a value from an in-flight
// request that has reported no usage.
describe("VTK-CA-01-C1 invocation/freshness authority (P06/P09)", () => {
	const apiReq = (ts: number, payload: Record<string, unknown>): ClineMessage => ({
		ts,
		type: "say",
		say: "api_req_started",
		text: JSON.stringify(payload),
	})

	it("C05a: an earlier valid observation is returned as the previous-eligible observation when the latest total is malformed", () => {
		const messages = [apiReq(1, { totalInputTokens: 40_266 }), apiReq(2, { totalInputTokens: -1 })]
		// The earlier observation is the previous-ELIGIBLE observation; it is
		// returned as-is (never fabricated from the malformed one).
		assert.deepEqual(getLastApiReqContextInputObservation(messages), { value: 40_266 })
	})

	it("C05b: an earlier valid observation is returned when the latest payload carries no usage at all (in-flight)", () => {
		// An `api_req_started` with no usage carries no observation.
		const messages = [apiReq(1, { totalInputTokens: 40_266 }), apiReq(2, { request: "GET /x" })]
		assert.deepEqual(getLastApiReqContextInputObservation(messages), { value: 40_266 })
	})

	it("C05c: an in-flight latest with no finalized observation never invents a latest exact fact", () => {
		const messages = [apiReq(1, { request: "GET /x" })]
		assert.equal(getLastApiReqContextInputObservation(messages), undefined)
	})

	it("C05d: the latest valid observation supersedes the earlier one (no monotonicity assumption)", () => {
		// Post-compaction new request with a smaller total supersedes the prior.
		const messages = [apiReq(1, { totalInputTokens: 46_769 }), apiReq(2, { totalInputTokens: 30_000 })]
		assert.deepEqual(getLastApiReqContextInputObservation(messages), { value: 30_000 })
	})

	it("C05e: a model/provider switch with a different total follows the latest eligible observation", () => {
		const messages = [
			apiReq(1, { tokensIn: 0, cacheReads: 6_965, totalInputTokens: 46_769 }),
			apiReq(2, { tokensIn: 12_000, cacheReads: 0, totalInputTokens: 12_000 }),
		]
		assert.deepEqual(getLastApiReqContextInputObservation(messages), { value: 12_000 })
	})
})
