/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W1 CORRECTION-02 / W2 / W3) — the
 * CONSUMER-BOUNDARY authority and the operator-facing footer.
 *
 * `terminal-telemetry-projection.ts` is a pure data transform: it will project
 * whatever value it is handed, because its job is to state accounting semantics
 * for degenerate inputs too (that is what its witnesses exercise). That is
 * correct for a pure function and WRONG for a consumer, because a consumer that
 * projects a snapshot it never validated turns a MISSING accounting field into a
 * FABRICATED ZERO metric — "0 outstanding obligations" instead of "unknown".
 *
 * So validation happens HERE, at the boundary where a committed snapshot becomes
 * something an operator reads, and it reuses the host's existing committed-
 * snapshot predicate (`snapshotValid` in `./contracts`) rather than introducing a
 * second, drifting schema. There is exactly one notion of "this snapshot is
 * committed ledger state", and it is the one the coordinator itself uses to adopt
 * durable state.
 *
 * Three outcomes, and the difference between them is load-bearing:
 *
 *   - `available`   — a validated committed snapshot; project and render it.
 *   - `unavailable` — TWL was required but no authoritative snapshot exists (or
 *                     the one present fails validation). The footer SAYS SO. It
 *                     never degrades to zeros.
 *   - `disabled`    — TWL is positively not in use for this session. No footer is
 *                     attached at all: absence of the feature is not telemetry.
 *
 * W3: an `unavailable` footer exists precisely so an unsuccessful or
 * un-attributable outcome can still carry honest telemetry. The footer always
 * states the LEDGER status separately from the RUNTIME outcome, because a
 * cancelled runtime can leave a perfectly non-terminal ledger snapshot and the
 * operator must not read "cancelled" as a ledger disposition.
 */

import type { ClineTerminalTelemetryReport } from "@shared/ExtensionMessage"
import { snapshotValid } from "./contracts"
import type { TWLSnapshotJson } from "./elm-bridge"
import {
	boundTelemetryText,
	projectTerminalTelemetry,
	TWL_CHARGED_ROUNDS_INTERPRETATION,
	type TWLTerminalTelemetry,
} from "./terminal-telemetry-projection"

/** The stable heading of the host-generated footer. */
export const TWL_TERMINAL_TELEMETRY_FOOTER_HEADING = "Ledger telemetry"

/** Why no telemetry could be attached. Rendered verbatim; never a zero. */
export const TWL_TELEMETRY_REASON_SNAPSHOT_MISSING = "no committed ledger snapshot for this session"
export const TWL_TELEMETRY_REASON_SNAPSHOT_INVALID = "the ledger snapshot for this session is not valid committed ledger state"
export const TWL_TELEMETRY_REASON_SNAPSHOT_UNREADABLE = "the ledger snapshot for this session could not be read"

/** What the consumer boundary decided about telemetry for one closing report. */
export type TWLTerminalTelemetryAvailability =
	| { readonly kind: "available"; readonly projection: TWLTerminalTelemetry }
	| { readonly kind: "unavailable"; readonly reason: string }
	| { readonly kind: "disabled" }

export interface TWLTerminalTelemetryRequest {
	/** The EFFECTIVE policy answer for this session, not the raw env switch. */
	readonly enabled: boolean
	/**
	 * The committed snapshot the completion was authorized against, or a nullish
	 * value when there is none. A value that cannot be validated is treated
	 * exactly like an absent one — but with a distinct, honest reason.
	 */
	readonly snapshot: TWLSnapshotJson | null | undefined
}

/**
 * Decide what telemetry may be attached, and validate the snapshot before any
 * number reaches an operator.
 *
 * `snapshotValid` is the authority. A snapshot that fails it is NOT projected:
 * the alternative would be to publish the projection's degenerate readings (zero
 * totals, `null` splits) as if they were measurements of a healthy ledger.
 */
export function resolveTerminalTelemetryAvailability(request: TWLTerminalTelemetryRequest): TWLTerminalTelemetryAvailability {
	if (!request.enabled) {
		// Positively disabled: silence, not an empty footer.
		return { kind: "disabled" }
	}
	const snapshot = request.snapshot
	if (snapshot === null || snapshot === undefined || typeof snapshot !== "object") {
		return { kind: "unavailable", reason: TWL_TELEMETRY_REASON_SNAPSHOT_MISSING }
	}
	let valid = false
	try {
		valid = snapshotValid(snapshot)
	} catch {
		// A predicate that throws has not established validity. Fail closed.
		valid = false
	}
	if (!valid) {
		return { kind: "unavailable", reason: TWL_TELEMETRY_REASON_SNAPSHOT_INVALID }
	}
	return { kind: "available", projection: projectTerminalTelemetry(snapshot) }
}

/**
 * Resolve availability from a provider that may itself fail.
 *
 * Kept separate so the CALLER can pass a throwing snapshot accessor (a store read
 * that can raise on a malformed sidecar) without that failure ever reaching the
 * task's outcome. W3: telemetry must never change the underlying outcome.
 */
export function resolveTerminalTelemetryAvailabilitySafely(
	enabled: boolean,
	read: () => TWLSnapshotJson | null | undefined,
): TWLTerminalTelemetryAvailability {
	if (!enabled) return { kind: "disabled" }
	let snapshot: TWLSnapshotJson | null | undefined
	try {
		snapshot = read()
	} catch {
		return { kind: "unavailable", reason: TWL_TELEMETRY_REASON_SNAPSHOT_UNREADABLE }
	}
	return resolveTerminalTelemetryAvailability({ enabled: true, snapshot })
}

function plural(count: number, singular: string, pluralForm: string): string {
	return `${count} ${count === 1 ? singular : pluralForm}`
}

/**
 * Render the operator-facing footer as Markdown.
 *
 * The footer is COMPACT and DECLARATIVE: it states the ledger's own revision and
 * disposition and the conserved counts, and it repeats the interpretation of a
 * charged round so the number cannot be silently misread as engineering work.
 * Every model-controlled value it reproduces is already escaped and bounded by
 * the projection.
 */
export function renderTerminalTelemetryFooter(projection: TWLTerminalTelemetry): string {
	const lines: string[] = []
	lines.push(`---`)
	lines.push(`**${TWL_TERMINAL_TELEMETRY_FOOTER_HEADING}** (host-generated — not part of the model's report)`)
	const disposition =
		projection.terminal.disposition === null
			? " (ledger not terminal)"
			: `, disposition \`${projection.terminal.disposition}\``
	lines.push(
		`- ledger revision ${projection.ledgerRevision} (schema v${projection.schemaVersion}), status \`${projection.terminal.statusKind}\`${disposition}`,
	)
	lines.push(
		`- obligations: ${projection.obligations.total} total — ${projection.obligations.settled} settled (${projection.obligations.verified} verified, ${projection.obligations.attested} attested), ${projection.obligations.withdrawn} withdrawn, ${projection.obligations.outstanding} outstanding (${projection.obligations.blocked} blocked)`,
	)
	const rootShare =
		projection.chargedRounds.rootPercent === null
			? "root share unavailable"
			: `${projection.chargedRounds.rootPercent}% on the root obligation`
	lines.push(`- ${plural(projection.chargedRounds.total, "charged round", "charged rounds")} — ${rootShare}`)
	lines.push(
		`- ${plural(projection.yields, "recorded yield", "recorded yields")}, ${plural(projection.receiptsByVerdict.total, "verification receipt", "verification receipts")}`,
	)
	if (projection.roundDistribution.aggregatedItemCount > 0) {
		lines.push(
			`- round distribution: showing the ${projection.roundDistribution.displayed} most expensive of ${projection.roundDistribution.totalItems} obligations; ${projection.roundDistribution.aggregatedItemCount} more account for ${plural(projection.roundDistribution.aggregatedChargedRounds, "round", "rounds")}`,
		)
	}
	if (projection.anomaliesTotal > 0) {
		const shown = projection.anomalies.map((anomaly) => `\`${anomaly}\``).join(", ")
		lines.push(`- accounting defects: ${projection.anomaliesTotal} (${projection.anomaliesOmitted} not shown): ${shown}`)
	}
	lines.push(`- note: ${TWL_CHARGED_ROUNDS_INTERPRETATION}`)
	return lines.join("\n")
}

/** Render the honest footer for a TWL-required-but-unavailable outcome. */
export function renderUnavailableTerminalTelemetryFooter(reason: string): string {
	const bounded = boundTelemetryText(reason)
	return [
		`---`,
		`**${TWL_TERMINAL_TELEMETRY_FOOTER_HEADING}** (host-generated — not part of the model's report)`,
		`- unavailable: ${bounded}`,
		`- no counts are reported, because no committed ledger snapshot could be established; this is NOT zero`,
	].join("\n")
}

/**
 * Build the metadata attached to the closing report.
 *
 * Returns `undefined` for a positively disabled TWL: no footer, no field.
 */
export function buildTerminalTelemetryReport(
	availability: TWLTerminalTelemetryAvailability,
): ClineTerminalTelemetryReport | undefined {
	if (availability.kind === "disabled") return undefined
	if (availability.kind === "unavailable") {
		return {
			markdown: renderUnavailableTerminalTelemetryFooter(availability.reason),
			availability: "unavailable",
			ledgerRevision: null,
			sessionId: null,
			successfulCompletion: null,
			counts: null,
		}
	}
	const projection = availability.projection
	return {
		markdown: renderTerminalTelemetryFooter(projection),
		availability: "available",
		ledgerRevision: projection.ledgerRevision,
		sessionId: projection.sessionId,
		successfulCompletion: projection.terminal.successfulCompletion,
		counts: {
			obligationsTotal: projection.obligations.total,
			settled: projection.obligations.settled,
			verified: projection.obligations.verified,
			attested: projection.obligations.attested,
			withdrawn: projection.obligations.withdrawn,
			outstanding: projection.obligations.outstanding,
			blocked: projection.obligations.blocked,
			chargedRounds: projection.chargedRounds.total,
			anomaliesTotal: projection.anomaliesTotal,
		},
	}
}
