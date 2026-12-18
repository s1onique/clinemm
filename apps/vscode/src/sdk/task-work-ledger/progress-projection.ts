/**
 * ACT-CLINEMM-TWL-HEADER-PROGRESS-01 — the PURE TWL task-header progress
 * projection.
 *
 * WHAT THIS IS. One authoritative TWL model in, one immutable progress value
 * out. It is a DERIVED VIEW, never state: no reducer, no machine, no cache,
 * no effect, no timer. The value is ephemeral — recomputed from the
 * authoritative model whenever it is needed, and two calls with the same
 * input return identical output.
 *
 * WHAT THIS IS NOT. It does not decide whether work is settled, whether
 * scope is effective, or whether an obligation counts as disposed. Those
 * semantics live in the Elm kernel (`Domain.verifiedCount`,
 * `Domain.outstandingItems`, `Domain.mandatoryOutstanding`, ...), which is
 * the SOLE engineering-transition authority. This module READS the kernel's
 * own operator projection and reshapes it for display; it never re-derives a
 * count the kernel already published, and it never re-implements a predicate
 * the kernel already owns.
 *
 * Pure. No I/O. No React. No DOM. No clock.
 */

import {
	type TwlMeasurement,
	type TwlProgress,
	type TwlProgressObligations,
	type TwlProgressPhase,
	type TwlProgressQuantum,
	type TwlSettlement,
	twlKnown,
	twlUnavailable,
} from "@shared/twl-progress"
import type { TWLProjectionJson } from "./elm-bridge"

/**
 * The canonical progress types live in `@shared/twl-progress` so the host
 * and the webview speak ONE type. They are re-exported here so the host
 * consumers keep a single import site.
 */
export type { TwlMeasurement, TwlProgress, TwlProgressObligations, TwlProgressPhase, TwlProgressQuantum, TwlSettlement }

/** The bound on the number of rendered anomaly strings. */
export const TWL_PROGRESS_MAX_ANOMALIES = 10

function freezeList(values: readonly string[]): readonly string[] {
	return Object.freeze([...values])
}

/**
 * Read a COUNT the kernel published.
 *
 * A count that is absent, non-numeric, non-finite, fractional or NEGATIVE is
 * NOT a zero: it is an UNAVAILABLE measurement carrying the reason why.
 * This is the single place where the "fabricated numeric default" defect
 * used to live — a missing count used to become `0`, which then rendered as
 * an honest-looking determinate percentage.
 */
function readCount(value: unknown, anomalies: string[], defect: string): TwlMeasurement {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		anomalies.push(defect)
		return twlUnavailable(defect)
	}
	if (!Number.isInteger(value)) {
		anomalies.push(`${defect}:not_an_integer`)
		return twlUnavailable(`${defect}:not_an_integer`)
	}
	if (value < 0) {
		// A negative count is invalid accounting, not a measurement.
		anomalies.push(`${defect}:negative`)
		return twlUnavailable(`${defect}:negative`)
	}
	return twlKnown(value)
}

/** The numeric value of a measurement, or `null` when it is unavailable. */
function valueOf(measurement: TwlMeasurement): number | null {
	return measurement.status === "known" ? measurement.value : null
}

/**
 * Derive the task-header progress view from the authoritative model.
 *
 * The input is the kernel's own operator projection — the SAME value the
 * host already publishes for the model-facing suffix — so this function
 * adds no new authority and cannot disagree with the ledger.
 *
 * Total: it never throws and never returns a partial view. A malformed
 * input degrades to the honest "unknown" reading (a `null` ratio and a
 * reported anomaly) instead of a fabricated zero.
 *
 * THE ACCOUNTING RULES CARRIED HERE (each one load-bearing):
 *
 *   1. SETTLEMENT IS A DISPOSITION, WITHDRAWAL IS NOT. `settled` counts
 *      host-verified plus model-attested obligations only. A withdrawn
 *      obligation is a truthful terminal outcome but NOT a successful
 *      settlement, so it is reported in its own bucket and is never added
 *      into `settled`.
 *   2. A DECOMPOSED PARENT IS STILL OUTSTANDING. Creating children never
 *      satisfies the parent, so a decomposed container is counted in
 *      `outstanding` (via the kernel's own outstanding count) and its
 *      children are counted separately. The container count is reported as
 *      `decomposed` so a reader can tell "container" from "leaf".
 *   3. UNAVAILABLE IS NOT ZERO. A ratio that cannot be computed (no
 *      obligations at all) is reported as `null`, never as `0`.
 *   4. QUANTUM IS ORTHOGONAL TO PROGRESS. The execution quantum (charged
 *      rounds) is SCHEDULING accounting. It is reported in its own
 *      `quantum` field and is never mixed into the settlement ratio, so a
 *      round charge can never make the bar look more complete.
 *   5. THE INPUT IS NOT MUTATED. The projection reads the authoritative
 *      model and returns a fresh, frozen value; it never writes to the
 *      model, never mutates a collection it was handed, and never retains
 *      anything between calls.
 *   6. SCOPE CONSERVATION. The obligation counts partition the ledger's
 *      items: `settled + withdrawn + outstanding === total`. A count set
 *      that does not conserve is a DEFECT and is reported in `anomalies`
 *      rather than silently repaired — a projection must not fabricate a
 *      balance the model does not have.
 *   7. REVISION COHERENCE. The projection reports the model revision it was
 *      derived from, so a consumer can tell which committed state it is
 *      looking at. It never advances a revision.
 *   8. TASK ISOLATION. The progress value carries the session and task
 *      identity it was derived from, so two concurrent tasks can never be
 *      mistaken for one another.
 */
export function deriveTwlProgress(projection: TWLProjectionJson): TwlProgress {
	const anomalies: string[] = []

	const total = readCount(projection.totalCount, anomalies, "total_count_unreadable")
	const verified = readCount(projection.verifiedCount, anomalies, "verified_count_unreadable")
	const attested = readCount(projection.attestedCount, anomalies, "attested_count_unreadable")
	const withdrawn = readCount(projection.withdrawnCount, anomalies, "withdrawn_count_unreadable")
	const outstanding = readCount(projection.outstandingCount, anomalies, "outstanding_count_unreadable")
	const blocked = readCount(projection.blockedCount, anomalies, "blocked_count_unreadable")
	const decomposed = readCount(projection.decomposedCount, anomalies, "decomposed_count_unreadable")

	// The settlement is the sum of the two DISPOSITIONS only. A withdrawal is
	// a truthful terminal outcome but never a settlement, and an unavailable
	// disposition cannot be summed into a settlement.
	const verifiedValue = valueOf(verified)
	const attestedValue = valueOf(attested)
	const settled: TwlMeasurement =
		verifiedValue === null || attestedValue === null
			? twlUnavailable(verifiedValue === null ? "verified_count_unreadable" : "attested_count_unreadable")
			: twlKnown(verifiedValue + attestedValue)

	const totalValue = valueOf(total)
	const settledValue = valueOf(settled)
	const withdrawnValue = valueOf(withdrawn)
	const outstandingValue = valueOf(outstanding)
	const blockedValue = valueOf(blocked)
	const decomposedValue = valueOf(decomposed)

	// Rule 6 — SCOPE CONSERVATION. The buckets are NOT a partition.
	//
	// ACT-CLINEMM-TWLP-01-PRESENTATION-CAUSAL-CAPTURE-01: the kernel's
	// outstanding SCOPE is `Domain.effectivelyOutstanding` — unfinished work
	// OR work whose current settlement no longer applies — while the
	// disposition buckets count COMMITTED STATE only (`verifiedCount`,
	// `attestedCount`, `withdrawnCount`). A settled obligation whose current
	// qualification applicability was withdrawn
	// (`Transition.invalidate_qualification_evidence`) is therefore
	// INTENTIONALLY counted in BOTH buckets: it is settled history and it is
	// still owed. Requiring `settled + withdrawn + outstanding === total`
	// reported that legitimate kernel state as an accounting defect, which
	// made `deriveSettlement` refuse to measure and the task header render
	// `TWL —` beside a live quantum.
	//
	// A kernel that really does not conserve is still a defect and is still
	// REPORTED, never repaired, because a projection may not invent a
	// balance: each bucket is bounded by the ledger size, and every item must
	// be accounted for at least once. The check runs whenever every
	// participating count is READABLE — a missing count must never make the
	// conservation check silently vacuous.
	if (totalValue !== null && settledValue !== null && withdrawnValue !== null && outstandingValue !== null) {
		const dispositions = settledValue + withdrawnValue
		// ACT-CLINEMM-TWLP-01-C1: ONE aggregate diagnostic, however many bounds
		// fail at once. Three separate branches could append the SAME code more
		// than once for a single malformed projection; the readable-count guard
		// and the three feasibility conditions are unchanged.
		if (dispositions > totalValue || outstandingValue > totalValue || dispositions + outstandingValue < totalValue) {
			anomalies.push("obligation_counts_do_not_conserve")
		}
	}
	// Rule 1 — a withdrawal is never a settlement.
	if (totalValue !== null && settledValue !== null && settledValue > totalValue) {
		anomalies.push("settlement_exceeds_total")
	}
	// Rule 2 — a decomposed parent stays outstanding, so the container
	// count can never exceed the outstanding count.
	if (decomposedValue !== null && outstandingValue !== null && decomposedValue > outstandingValue) {
		anomalies.push("decomposed_exceeds_outstanding")
	}
	// A blocked item is outstanding work, never a disposition.
	if (blockedValue !== null && outstandingValue !== null && blockedValue > outstandingValue) {
		anomalies.push("blocked_exceeds_outstanding")
	}

	// THE AUTHORITY. The authority is UNAVAILABLE when the ledger's committed
	// model could not be read at all. A malformed COUNT is an unavailable
	// MEASUREMENT inside an available ledger, so it does not flip the authority
	// — it removes the determinate measurement, which is the honest outcome.
	const authority: TwlProgress["authority"] =
		Number.isFinite(projection.revision) && Number.isFinite(projection.schemaVersion) ? "available" : "unavailable"

	// THE SETTLEMENT MEASUREMENT. A determinate ratio is published ONLY when
	// the accounting is readable, non-negative and conserving. Invalid
	// accounting is NEVER clamped into an apparently valid percentage: a
	// `150%` bar is a fabrication, not a rounding.
	//
	// An UNAVAILABLE AUTHORITY can never publish a known settlement: if the
	// committed model could not be read, there is no measurement to publish —
	// a ratio derived from it would be a fabrication, not an observation.
	const settlement = deriveSettlement({ totalValue, settledValue, anomalies, authority })

	const roundsUsed = readCount(projection.roundsUsed, anomalies, "rounds_used_unreadable")
	const roundLimit = readCount(projection.roundLimit, anomalies, "round_limit_unreadable")
	const roundsUsedValue = valueOf(roundsUsed)
	const roundLimitValue = valueOf(roundLimit)
	if (roundsUsedValue !== null && roundLimitValue !== null && roundsUsedValue > roundLimitValue) {
		anomalies.push("rounds_exceed_limit")
	}
	const roundsRemaining =
		roundsUsedValue !== null && roundLimitValue !== null && roundLimitValue >= roundsUsedValue
			? roundLimitValue - roundsUsedValue
			: null

	const terminal = typeof projection.terminal === "string" && projection.terminal.length > 0 ? projection.terminal : null
	const phase: TwlProgressPhase = terminal !== null ? "terminal" : projection.suspended === true ? "suspended" : "active"

	const mandatoryOutstanding = freezeList(readMandatoryOutstanding(projection, anomalies))

	return Object.freeze({
		sessionId: projection.sessionId,
		taskId: projection.taskId,
		revision: projection.revision,
		schemaVersion: projection.schemaVersion,
		authority,
		phase,
		obligations: Object.freeze({
			total,
			settled,
			verified,
			attested,
			withdrawn,
			outstanding,
			blocked,
			decomposed,
		}),
		settlement,
		quantum: Object.freeze({ roundsUsed, roundLimit, roundsRemaining }),
		currentItem: typeof projection.currentItem === "string" ? projection.currentItem : null,
		currentCheckpoint: typeof projection.currentCheckpoint === "string" ? projection.currentCheckpoint : null,
		terminal,
		mandatoryOutstanding,
		anomalies: freezeList([...new Set(anomalies)].sort().slice(0, TWL_PROGRESS_MAX_ANOMALIES)),
	})
}

/**
 * Read the kernel's own effective scope — the still-mandatory obligations.
 *
 * The identities are the KERNEL's, never re-derived here. An unreadable
 * scope is reported as a defect and read as empty, never invented.
 */
function readMandatoryOutstanding(projection: TWLProjectionJson, anomalies: string[]): readonly string[] {
	if (!Array.isArray(projection.mandatoryOutstanding)) {
		anomalies.push("mandatory_outstanding_unreadable")
		return []
	}
	return projection.mandatoryOutstanding.filter((id): id is string => typeof id === "string")
}

/**
 * The progress value for a ledger whose committed model could NOT be read.
 *
 * This is the UNAVAILABLE AUTHORITY case, and it is deliberately distinct
 * from "TWL is disabled for this task" (which is represented by the ABSENCE
 * of the progress value on the state payload). Here a ledger IS bound, but
 * its authority cannot be read — so the honest outcome is a value that
 * carries NO measurement at all and NO determinate fill, not a zero.
 */
export function unavailableTwlProgress(sessionId: string, taskId: string, reason: string): TwlProgress {
	const unavailable = () => twlUnavailable(reason)
	return Object.freeze({
		sessionId,
		taskId,
		revision: 0,
		schemaVersion: 0,
		authority: "unavailable",
		phase: "active" as TwlProgressPhase,
		obligations: Object.freeze({
			total: unavailable(),
			settled: unavailable(),
			verified: unavailable(),
			attested: unavailable(),
			withdrawn: unavailable(),
			outstanding: unavailable(),
			blocked: unavailable(),
			decomposed: unavailable(),
		}),
		settlement: Object.freeze({ status: "unavailable", reason }) as TwlSettlement,
		quantum: Object.freeze({
			roundsUsed: unavailable(),
			roundLimit: unavailable(),
			roundsRemaining: null,
		}),
		currentItem: null,
		currentCheckpoint: null,
		terminal: null,
		mandatoryOutstanding: freezeList([]),
		anomalies: freezeList([reason]),
	})
}

/**
 * The settlement measurement.
 *
 * `known` requires ALL of: a readable total, a readable settlement, a
 * non-empty ledger, and NO accounting defect. Otherwise the settlement is
 * `unavailable` with the reason, and the renderer must not draw a
 * determinate fill.
 */
function deriveSettlement(input: {
	totalValue: number | null
	settledValue: number | null
	anomalies: string[]
	authority: TwlProgress["authority"]
}): TwlSettlement {
	const { totalValue, settledValue, anomalies, authority } = input
	if (authority !== "available") {
		// The committed model could not be read: there is nothing to measure.
		return { status: "unavailable", reason: "authority_unavailable" }
	}
	if (totalValue === null) {
		return { status: "unavailable", reason: "total_count_unreadable" }
	}
	if (settledValue === null) {
		return { status: "unavailable", reason: "settlement_unreadable" }
	}
	if (totalValue === 0) {
		// 0/0 is not a measurement: there is nothing to be a fraction of.
		return { status: "unavailable", reason: "no_obligations" }
	}
	if (settledValue > totalValue) {
		// Never publish (and never clamp) an over-full settlement.
		return { status: "unavailable", reason: "settlement_exceeds_total" }
	}
	if (anomalies.length > 0) {
		// Invalid accounting must not be published as apparently valid
		// progress.
		return { status: "unavailable", reason: "accounting_defect" }
	}
	const ratio = settledValue / totalValue
	return { status: "known", ratio, percent: Math.round(ratio * 1000) / 10 }
}
