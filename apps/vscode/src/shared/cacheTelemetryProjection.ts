/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01) — the HOST-SIDE CACHE TELEMETRY
 * PROJECTION.
 *
 * WHY THIS EXISTS
 * ---------------
 * The incumbent runtime already publishes the DISJOINT cache buckets into the
 * chat message stream:
 *
 *   `apps/vscode/src/sdk/message-translator.ts::normalizeUsageEvent`
 *     → `{ tokensIn, tokensOut, cacheWrites, cacheReads, totalCost }`
 *
 * and the incumbent projection
 * `apps/vscode/src/shared/getApiMetrics.ts::getApiMetrics` already sums them
 * across the stream into `totalTokensIn` / `totalCacheReads` /
 * `totalCacheWrites`, keeping an ABSENT counter as `undefined` rather than
 * zero.
 *
 * What the incumbent does NOT have is a TRUTHFUL cache-read SHARE, because
 * the share needs a DENOMINATOR: the total input tokens. The incumbent's
 * `tokensIn` is the UNCACHED bucket only, so `tokensIn` alone is NOT the
 * denominator — using it would compute the share of the uncached remainder
 * rather than of the whole input, and would report a share that is
 * systematically understated.
 *
 * The denominator IS established: the producer seam's disjoint buckets sum to
 * the provider's INCLUSIVE total input —
 *
 *     totalInput = tokensIn + cacheReads + cacheWrites
 *
 * — which is exactly the AI SDK's `inputTokens.total` contract (Anthropic:
 * `input_tokens + cache_creation_input_tokens + cache_read_input_tokens`;
 * OpenAI-compatible: `prompt_tokens` with `cached_tokens` already included).
 * The incumbent `getLastApiReqContextInputObservation` already relies on that
 * identity for the context-occupancy bar.
 *
 * So this module is the HOST-SIDE PROJECTION that turns the incumbent stream
 * into the cache accounting the header renders. It:
 *
 *   - computes the token-weighted session cache-read share;
 *   - preserves the ABSENCE of a cache counter as ABSENCE (never zero);
 *   - reports the accounting COVERAGE (known / unknown attempts);
 *   - renders the compact Cache section through the shared formatter.
 *
 * It is a PURE projection over the incumbent message stream. It adds no
 * polling loop, no aggregation engine, no provider request, and it never
 * changes what the runtime sends.
 */
import {
	aggregateSessionCacheAccounting,
	computeCacheReadShare,
	formatCompactCacheHeader,
	normalizeCacheAccounting,
	type CacheAccountingAttempt,
	type CanonicalCacheAccounting,
	type CompactCacheHeaderSection,
	type SessionCacheAccounting,
} from "@cline/shared"

import { type ClineMessage } from "./ExtensionMessage"

/**
 * The ONE attempt's observation, as published by the incumbent producer seam.
 *
 * Every counter is OPTIONAL: an absent counter means the provider did not
 * report it, which is UNKNOWN — never zero.
 */
export interface CacheAttemptObservation {
	/** The incumbent `tokensIn` — the UNCACHED input bucket. */
	readonly tokensIn?: number
	/** The incumbent `cacheReads` bucket. */
	readonly cacheReads?: number
	/** The incumbent `cacheWrites` bucket. */
	readonly cacheWrites?: number
	/** The provider-reported output tokens. */
	readonly tokensOut?: number
	/** The provider-reported billed cost. */
	readonly cost?: number
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
	 * provider's INCLUSIVE total input.
	 *
	 * The producer carries the provider's own total because the legacy
	 * disjoint buckets cannot reconstruct it. When it is absent the total is
	 * NOT established — it is never derived from an incomplete bucket set.
	 */
	readonly totalInputTokens?: number
	/**
	 * The attempt's receipt identity.
	 *
	 * When the host can supply it, it is the DUPLICATE-CONSERVATION key: two
	 * observations carrying the same receipt are the SAME usage and must not
	 * be counted twice.
	 */
	readonly receiptId?: string
}

/**
 * The host-side cache telemetry projection.
 */
export interface CacheTelemetryProjection {
	/** The compact Cache section the header renders. */
	readonly section: CompactCacheHeaderSection
	/** The aggregated session cache accounting. */
	readonly session: SessionCacheAccounting
	/** The LAST observed attempt's accounting, when one was observed. */
	readonly lastAttempt?: CanonicalCacheAccounting
	/** The number of attempts the projection read. */
	readonly attemptCount: number
}

/**
 * The usage-bearing message kinds the incumbent projection reads.
 *
 * These are the SAME kinds `getApiMetrics` reads, so the cache projection
 * cannot disagree with the incumbent metrics about which requests exist.
 */
const USAGE_MESSAGE_KINDS = new Set([
	"api_req_started",
	"deleted_api_reqs",
	"subagent_usage",
])

/**
 * Reads ONE usage observation out of a message, or undefined when the message
 * carries none.
 *
 * A malformed payload is skipped rather than coerced: the incumbent tolerates
 * malformed rows everywhere else, and a cache projection that threw would take
 * the whole chat view down.
 */
function readUsageObservation(message: ClineMessage): CacheAttemptObservation | undefined {
	if (message.type !== "say" || !message.text) {
		return undefined
	}
	// The `say` discriminator is a bounded union on the message type; the
	// membership test narrows it to the usage-bearing kinds.
	const say = message.say as string | undefined
	if (say === undefined || !USAGE_MESSAGE_KINDS.has(say)) {
		return undefined
	}
	try {
		const parsed = JSON.parse(message.text) as {
			tokensIn?: unknown
			tokensOut?: unknown
			cacheWrites?: unknown
			cacheReads?: unknown
			cost?: unknown
			totalInputTokens?: unknown
		}
		const observation: CacheAttemptObservation = {
			tokensIn: typeof parsed.tokensIn === "number" ? parsed.tokensIn : undefined,
			tokensOut: typeof parsed.tokensOut === "number" ? parsed.tokensOut : undefined,
			cacheWrites: typeof parsed.cacheWrites === "number" ? parsed.cacheWrites : undefined,
			cacheReads: typeof parsed.cacheReads === "number" ? parsed.cacheReads : undefined,
			cost: typeof parsed.cost === "number" ? parsed.cost : undefined,
			// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
			// producer's INCLUSIVE total, read verbatim. It is never
			// synthesized from the disjoint buckets.
			totalInputTokens:
				typeof parsed.totalInputTokens === "number" ? parsed.totalInputTokens : undefined,
		}
		const carriesAnyCounter =
			observation.tokensIn !== undefined ||
			observation.tokensOut !== undefined ||
			observation.cacheReads !== undefined ||
			observation.cacheWrites !== undefined ||
			observation.totalInputTokens !== undefined
		return carriesAnyCounter ? observation : undefined
	} catch {
		// Ignore JSON parse errors, exactly as the incumbent projection does.
		return undefined
	}
}

/**
 * Establishes the canonical accounting for ONE incumbent usage observation.
 *
 * The producer seam publishes DISJOINT buckets, so the contract is DISJOINT:
 * `totalInput = tokensIn + cacheReads + cacheWrites`.
 *
 * The UNKNOWN cases are preserved: an observation with no `cacheReads` field
 * carries an UNKNOWN cache-read count, not a zero.
 */
export function projectCacheAttempt(
	observation: CacheAttemptObservation,
): CanonicalCacheAccounting {
	// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
	// INCLUSIVE TOTAL IS THE PRODUCER'S OWN FIGURE.
	//
	// The producer carries the provider's inclusive total, because the legacy
	// disjoint buckets cannot reconstruct it: with the cache-write counter
	// absent, `tokensIn` is a FABRICATED zero and summing it with the cache
	// reads yields the cache reads alone — a total that is not the provider's.
	//
	// The total is therefore taken from the producer's own figure. When it is
	// absent, the total is NOT established: it is never reconstructed from an
	// incomplete bucket set, and the share stays unavailable rather than
	// being computed against a fabricated denominator.
	const totalInputTokens = observation.totalInputTokens

	return normalizeCacheAccounting({
		semantics: totalInputTokens !== undefined ? "INCLUSIVE" : "DISJOINT",
		counters: {
			totalInputTokens,
			// An ABSENT cache counter stays ABSENT: the accounting decides
			// whether it can be established, not this projection.
			cacheReadInputTokens: observation.cacheReads,
			cacheWriteInputTokens: observation.cacheWrites,
			// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
			// producer's own uncached bucket is reported ONLY when it is a
			// genuine measurement. The legacy `tokensIn` is zero whenever the
			// uncached remainder could not be derived, so it is NEVER used as
			// the reported uncached bucket — that would publish a fabricated
			// zero as an observed uncached count.
			//
			// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): the
			// ordinary uncached quantity is left UNKNOWN here and derived by
			// the canonical accounting. Under the INCLUSIVE contract it is
			// `total - cacheRead - cacheWrite`, which the accounting derives
			// ONLY when the cache-write count is KNOWN. With an unreported
			// cache-write count the ordinary uncached bucket stays UNKNOWN
			// and only the NON-READ remainder is published.
			reportedUncachedInputTokens: undefined,
			outputTokens: observation.tokensOut,
			providerReportedCost: observation.cost,
		},
	})
}

/**
 * Projects the incumbent chat message stream into the cache telemetry the
 * header renders.
 *
 * This is the HOST-SIDE projection the webview consumes. It reads the SAME
 * message kinds the incumbent `getApiMetrics` reads, so the cache numbers and
 * the token numbers in the header cannot drift apart.
 */
export function projectCacheTelemetry(messages: ClineMessage[]): CacheTelemetryProjection {
	const attempts: CacheAccountingAttempt[] = []
	let lastAttempt: CanonicalCacheAccounting | undefined

	for (const message of messages) {
		const observation = readUsageObservation(message)
		if (observation === undefined) {
			continue
		}
		const accounting = projectCacheAttempt(observation)
		lastAttempt = accounting
		attempts.push({ receiptId: observation.receiptId, accounting })
	}

	const session = aggregateSessionCacheAccounting(attempts)
	const section = formatCompactCacheHeader(session, lastAttempt)

	return {
		section,
		session,
		lastAttempt,
		attemptCount: attempts.length,
	}
}

/**
 * The last observed attempt's cache-read share, when it was established.
 *
 * The session aggregate and the last attempt are SEPARATE facts: a session
 * whose early turns were uncached can end on a fully cached turn, and a
 * session whose last turn was uncached can still carry a high session share.
 */
export function lastAttemptCacheReadShare(
	projection: CacheTelemetryProjection,
): number | undefined {
	if (!projection.lastAttempt) {
		return undefined
	}
	return computeCacheReadShare(projection.lastAttempt).share
}

/**
 * Formats the EXPANDED cache disclosure for the header's tooltip.
 *
 * This is the incumbent disclosure mechanism (the `title` attribute on the
 * same chip), so no additional full-size dashboard and no persistent chart is
 * introduced.
 *
 * The disclosure states the session share, the LAST ATTEMPT's share, the
 * token buckets, the accounting COVERAGE and the cost provenance — and it
 * states the UNAVAILABLE buckets as unavailable rather than omitting them,
 * so a reader can tell "not reported" from "zero".
 */
export function formatCacheDisclosure(projection: CacheTelemetryProjection): string {
	const { session, section } = projection
	const lines: string[] = []

	if (section.share !== undefined) {
		lines.push(`Session cache-read share: ${(section.share * 100).toFixed(1)}%`)
	} else {
		lines.push("Session cache-read share: unavailable")
	}

	const lastShare = lastAttemptCacheReadShare(projection)
	lines.push(
		lastShare !== undefined
			? `Last request cache-read share: ${(lastShare * 100).toFixed(1)}%`
			: "Last request cache-read share: unavailable",
	)

	lines.push(`Total input tokens: ${formatTokenCount(session.totalInputTokens)}`)
	lines.push(`Cache-read tokens: ${formatTokenCount(session.totalCacheReadInputTokens)}`)
	lines.push(`Ordinary uncached tokens: ${formatTokenCount(session.totalOrdinaryUncachedInputTokens)}`)
	lines.push(`Non-read tokens: ${formatTokenCount(session.totalNonReadInputTokens)}`)
	lines.push(`Cache-write tokens: ${formatTokenCount(session.totalCacheWriteInputTokens)}`)

	lines.push(
		`Accounting coverage: ${session.attemptsWithKnownCacheAccounting} of ${
			session.attemptsWithKnownCacheAccounting + session.attemptsWithoutKnownCacheAccounting
		} requests reported cache accounting${
			session.coverage === "PARTIAL" ? " (partial — the aggregate excludes the unaccounted requests)" : ""
		}`,
	)
	lines.push(`Cost provenance: ${session.availability === "AVAILABLE" ? "see task cost" : "unavailable"}`)

	return lines.join("\n")
}

/**
 * Formats a token count for the disclosure text.
 *
 * An UNKNOWN count renders as an em dash, never as a zero.
 */
function formatTokenCount(value: number | undefined): string {
	if (value === undefined || !Number.isFinite(value)) {
		return "—"
	}
	return value.toLocaleString("en-US")
}

