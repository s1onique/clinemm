/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The TOKEN ACCOUNTING of one observed request.
 *
 * ## The rules
 *
 * 1. A token count is ADMITTED only when it is a finite, non-negative
 *    integer. A rejected value is PRESERVED in
 *    `invalidMeasurements` and is never coerced into a usable number.
 * 2. The accounting SEMANTICS are never inferred from the mere
 *    presence of a usage object: they come from the observation's
 *    declared semantics, which the production capture establishes.
 * 3. The UNCACHED input count is derived only when the derivation's
 *    own inputs are present. A missing cache measurement leaves it
 *    ABSENT — it is never a zero and never a subtraction of zero.
 * 4. The REUSE RATIO is derived only when the cache measurement is
 *    present AND the denominator is known.
 */

import type {
	InvalidMeasurement,
	PhysicalRequestObservation,
	TokenAccounting,
	TokenAccountingScope,
	TokenAccountingSemantics,
} from "./types";

/**
 * Validate ONE captured token count.
 *
 * A count is admitted only when it is a finite, non-negative integer.
 */
export function validateTokenCount(
	field: string,
	value: number | undefined,
): { readonly admitted?: number; readonly invalid?: InvalidMeasurement } {
	if (value === undefined) {
		return {};
	}
	if (!Number.isFinite(value)) {
		return {
			invalid: {
				field,
				value,
				reason: "the captured value is not a finite number",
			},
		};
	}
	if (!Number.isSafeInteger(value)) {
		return {
			invalid: {
				field,
				value,
				reason: "the captured value is not a safe integer token count",
			},
		};
	}
	if (value < 0) {
		return {
			invalid: {
				field,
				value,
				reason: "the captured value is negative",
			},
		};
	}
	return { admitted: value };
}

/**
 * Derive the token accounting of ONE request.
 *
 * ## The refusal rules
 *
 * The reuse ratio is derived ONLY when BOTH of these hold:
 *
 *   - the accounting semantics are known, so the denominator is
 *     unambiguous; and
 *   - the cache-read measurement is present.
 *
 * The uncached input count is derived ONLY when the inputs its own
 * derivation needs are present. Under the established
 * `input-includes-cache` semantics the production formula subtracts
 * BOTH cached counters, so a missing cache-write measurement leaves
 * the uncached count ABSENT rather than overstated.
 */
export function deriveTokenAccounting(
	request: PhysicalRequestObservation,
): TokenAccounting {
	const semantics: TokenAccountingSemantics =
		request.accountingSemantics ?? "unavailable";
	const scope: TokenAccountingScope = request.usageScope ?? "unknown";

	const input = validateTokenCount("inputTokens", request.inputTokens);
	const cacheRead = validateTokenCount(
		"cacheReadTokens",
		request.cacheReadTokens,
	);
	const cacheWrite = validateTokenCount(
		"cacheWriteTokens",
		request.cacheWriteTokens,
	);
	const invalidMeasurements: InvalidMeasurement[] = [
		...(input.invalid !== undefined ? [input.invalid] : []),
		...(cacheRead.invalid !== undefined ? [cacheRead.invalid] : []),
		...(cacheWrite.invalid !== undefined ? [cacheWrite.invalid] : []),
	];
	const raw = {
		...(cacheRead.admitted !== undefined
			? { cacheReadTokens: cacheRead.admitted }
			: {}),
		...(cacheWrite.admitted !== undefined
			? { cacheWriteTokens: cacheWrite.admitted }
			: {}),
	};

	if (semantics === "unavailable" || input.admitted === undefined) {
		// The RAW values survive. The derived ones do not exist.
		return {
			...raw,
			accountingSemantics: semantics,
			scope,
			...(invalidMeasurements.length > 0 ? { invalidMeasurements } : {}),
		};
	}

	const reportedInput = input.admitted;

	// The NORMALIZED total input count.
	//
	// Under `input-includes-cache` the provider's reported input ALREADY
	// includes the cached tokens, so the inclusive total is exact on its own.
	//
	// Under `input-excludes-cache` the reported input count IS the uncached
	// (disjoint) remainder, so the inclusive total is `uncached + cacheRead +
	// cacheWrite`. BOTH cache components must have been ADMITTED: a missing
	// (unreported) or invalid cache component is UNKNOWN, never a zero. This
	// module's own rule 3 forbids coercing an absent measurement into a zero,
	// and ACT-CLINEMM-HAA-04-03 (E4) forbids an incomplete raw measurement
	// from appearing as an exact total. When either component is unknown the
	// total is therefore ABSENT — the raw admitted values survive unchanged.
	let totalInputTokens: number | undefined;
	if (semantics === "input-includes-cache") {
		totalInputTokens = reportedInput;
	} else if (
		cacheRead.admitted !== undefined &&
		cacheWrite.admitted !== undefined
	) {
		// The disjoint exclusive total is a SUM of three admitted counts. A sum
		// that leaves the safe-integer range is NOT an exact total: it is
		// refused (absent) rather than silently rounded.
		const sum =
			reportedInput + cacheRead.admitted + cacheWrite.admitted;
		if (Number.isSafeInteger(sum)) {
			totalInputTokens = sum;
		}
	}

	// The UNCACHED input count.
	//
	// Under `input-includes-cache` the established production formula
	// subtracts BOTH cached counters, so BOTH measurements are required.
	// Under `input-excludes-cache` the reported input count IS the
	// uncached part.
	// A cache-read count LARGER than the total input contradicts the
	// accounting itself. The derived quantities are refused rather than
	// reported, and the RAW values survive.
	const contradictory =
		totalInputTokens !== undefined &&
		cacheRead.admitted !== undefined &&
		cacheRead.admitted > totalInputTokens;

	let uncachedInputTokens: number | undefined;
	if (!contradictory) {
		if (semantics === "input-excludes-cache") {
			uncachedInputTokens = reportedInput;
		} else if (
			totalInputTokens !== undefined &&
			cacheRead.admitted !== undefined &&
			cacheWrite.admitted !== undefined
		) {
			const candidate =
				totalInputTokens - cacheRead.admitted - cacheWrite.admitted;
			if (candidate >= 0) {
				uncachedInputTokens = candidate;
			}
		}
	}

	// The reuse ratio needs a KNOWN, non-zero denominator. When the total
	// failed to derive (a missing/invalid component) the ratio is ABSENT.
	const cacheReuseRatio =
		!contradictory &&
		totalInputTokens !== undefined &&
		totalInputTokens > 0 &&
		cacheRead.admitted !== undefined
			? cacheRead.admitted / totalInputTokens
			: undefined;

	return {
		...(totalInputTokens !== undefined ? { totalInputTokens } : {}),
		...raw,
		...(uncachedInputTokens !== undefined ? { uncachedInputTokens } : {}),
		...(cacheReuseRatio !== undefined ? { cacheReuseRatio } : {}),
		accountingSemantics: semantics,
		scope,
		...(invalidMeasurements.length > 0 ? { invalidMeasurements } : {}),
	};
}
