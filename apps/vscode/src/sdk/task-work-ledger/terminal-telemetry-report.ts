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

import type {
	ClineTerminalTaskTiming,
	ClineTerminalTelemetryReport,
	ClineTerminalTelemetryRuntimeOutcome,
} from "@shared/ExtensionMessage"
import { snapshotValid } from "./contracts"
import type { TWLSnapshotJson } from "./elm-bridge"
import { admitReceivedTaskTiming, renderTaskTimingFooterLines } from "./terminal-task-timing"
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
/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (ADDENDUM A / W2.2): the
 * snapshot passed the committed-state predicate but the PROJECTION of it failed.
 *
 * This is a distinct failure from an unreadable snapshot, and it is deliberately
 * still `unavailable`: a snapshot the consumer cannot project yields NO
 * accounting facts, so the footer must say so rather than disappear (a lost
 * footer is indistinguishable from a positively disabled TWL) or degrade to
 * zeros. The projection is not repaired here — a projection that cannot state
 * the contract must not state a partial one.
 */
export const TWL_TELEMETRY_REASON_PROJECTION_FAILED = "the ledger snapshot for this session could not be projected"
/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W2/D): TWL is KNOWN to be
 * required for this session, but no binding (and therefore no snapshot) is
 * present. This is a positive "required and absent", NOT a disabled feature.
 */
export const TWL_TELEMETRY_REASON_BINDING_ABSENT = "TWL is required for this session but no live ledger binding exists"
/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W2): the activation
 * authority for this session could not be established at all. It is deliberately
 * NOT collapsed into "off": an unknown authority must never be presented as a
 * known OFF.
 */
export const TWL_TELEMETRY_REASON_AUTHORITY_UNKNOWN = "TWL activation authority for this session is unknown"

/**
 * The explicit statement that an unsuccessful runtime carries INCOMPLETE
 * telemetry (ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 W1/W3).
 *
 * A cancelled or failed run does not resolve the ledger, so the footer must say
 * so on its own line: the counts below describe the ledger AS IT WAS, not a
 * terminal settlement this run achieved. Without this line an operator could
 * read "0 outstanding" from a cancelled run as "the work was finished".
 */
const TWL_INCOMPLETE_TELEMETRY_STATEMENT: Record<ClineTerminalTelemetryRuntimeOutcome, string | null> = {
	completed: null,
	aborted:
		"incomplete telemetry — the run was CANCELLED; the counts below are the ledger state this run reached and are NOT a terminal settlement",
	failed: "incomplete telemetry — the run FAILED; the counts below are the ledger state this run reached and are NOT a terminal settlement",
}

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
	// ADDENDUM A / W2.2: validity does NOT imply projectability. A v2 payload that
	// predates a field the projection states (e.g. `completionPolicy`) is valid
	// committed state that the projection cannot render. Letting that exception
	// escape would lose the footer entirely and, on the publication path, could
	// change the task's outcome — so the boundary converts it into the honest
	// `unavailable` answer instead. Nothing is fabricated and nothing is repaired.
	try {
		return { kind: "available", projection: projectTerminalTelemetry(snapshot) }
	} catch {
		return { kind: "unavailable", reason: TWL_TELEMETRY_REASON_PROJECTION_FAILED }
	}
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
export function renderTerminalTelemetryFooter(
	projection: TWLTerminalTelemetry,
	runtimeOutcome: ClineTerminalTelemetryRuntimeOutcome = "completed",
	taskTiming?: ClineTerminalTaskTiming,
): string {
	const lines: string[] = []
	lines.push(`---`)
	lines.push(`**${TWL_TERMINAL_TELEMETRY_FOOTER_HEADING}** (host-generated — not part of the model's report)`)
	const incomplete = TWL_INCOMPLETE_TELEMETRY_STATEMENT[runtimeOutcome]
	if (incomplete !== null) {
		// Stated FIRST, before any number, so the counts cannot be read as a
		// settlement this run achieved.
		lines.push(`- runtime outcome: \`${runtimeOutcome}\` — ${incomplete}`)
	}
	const disposition =
		projection.terminal.disposition === null
			? " (ledger not terminal)"
			: `, disposition \`${projection.terminal.disposition}\``
	lines.push(
		`- ledger revision ${projection.ledgerRevision} (schema v${projection.schemaVersion}), status \`${projection.terminal.statusKind}\`${disposition}`,
	)
	lines.push(`- completion policy \`${projection.completionPolicy}\``)
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	// (EQI-02): the QUALIFICATION dimension is stated separately from the
	// disposition, so "the work ended" can never be read as "the work was
	// QUALIFIED". It is host-computed from the durable authority and is
	// independent of the model's self-reported verdict.
	if (projection.qualification.executableQualificationRequired) {
		lines.push(
			`- executable qualification: REQUIRED (\`${projection.qualification.required}\`) — status \`${projection.qualification.status}\`` +
				` — qualified success ${projection.qualification.qualifiedSuccessAuthorized ? "authorized" : "NOT authorized"}`,
		)
	}
	if (projection.terminal.reason !== null) {
		// Bounded terminal reason, only when the ledger actually carries one.
		lines.push(`- ledger terminal reason: \`${projection.terminal.reason}\``)
	}
	lines.push(
		`- obligations: ${projection.obligations.total} total — ${projection.obligations.settled} settled (${projection.obligations.verified} verified, ${projection.obligations.attested} attested), ${projection.obligations.withdrawn} withdrawn, ${projection.obligations.outstanding} outstanding (${projection.obligations.blocked} blocked)`,
	)
	const split =
		projection.chargedRounds.root === null || projection.chargedRounds.nonRoot === null
			? "root/non-root split unavailable"
			: `${projection.chargedRounds.root} root / ${projection.chargedRounds.nonRoot} non-root`
	const rootShare =
		projection.chargedRounds.rootPercent === null
			? "root share unavailable"
			: `${projection.chargedRounds.rootPercent}% root share`
	lines.push(`- ${plural(projection.chargedRounds.total, "charged round", "charged rounds")} — ${split}, ${rootShare}`)
	lines.push(
		`- ${projection.zeroRoundSettledObligations} settled ${projection.zeroRoundSettledObligations === 1 ? "obligation" : "obligations"} charged no round`,
	)
	lines.push(`- ${plural(projection.yields, "recorded yield", "recorded yields")}`)
	// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: the COMMITTED allocation
	// boundaries. They are stated SEPARATELY from the recorded yields, because
	// a committed expiry is NOT an explicit yield: rendering them in one
	// bucket would recreate exactly the confusion this ACT removes.
	//
	// UNAVAILABLE IS NOT ZERO: a ledger whose durable state predates the
	// counters has an UNKNOWN allocation history, and the footer says so
	// instead of rendering a fabricated "0 expiries".
	if (projection.allocation.coverage === "unavailable") {
		lines.push(
			"- allocation boundaries: unavailable — this ledger's committed state predates allocation-boundary accounting, so its expiry and renewal history is UNKNOWN (not zero)",
		)
	} else {
		const coverage =
			projection.allocation.coverage === "partial"
				? " (counted from the ledger's restore onward; earlier history is unknown)"
				: ""
		lines.push(
			`- allocation boundaries: ${plural(projection.allocation.expiries ?? 0, "committed quantum expiry", "committed quantum expiries")}, ` +
				`${plural(projection.allocation.renewals ?? 0, "committed same-item renewal", "committed same-item renewals")}${coverage}`,
		)
	}
	// Receipts are OBSERVATIONS, counted by verdict in their own namespace so a
	// receipt count can never be mistaken for an obligation count.
	lines.push(
		`- verification receipts: ${projection.receiptsByVerdict.total} total — ${projection.receiptsByVerdict.verified} verified, ${projection.receiptsByVerdict.unverified} unverified, ${projection.receiptsByVerdict.unavailable} unavailable, ${projection.receiptsByVerdict.unknown} unknown (observations, separate from obligations)`,
	)
	const distribution = projection.roundDistribution
	if (distribution.entries.length > 0) {
		// The entries are actually RENDERED — the statement below only claims what
		// is really shown (W3: never say a distribution is shown when it is not).
		//
		// ADDENDUM A / W2.4: every entry is rendered inside ONE inline-code span.
		// This is the LITERAL rendering context: a ledger-controlled item id cannot
		// become a live GFM autolink, Markdown emphasis, an image or a link, because
		// a code span's content is not parsed. `sanitizeTelemetryText` already
		// rewrites the backtick, so the span cannot be closed from inside, and the
		// remaining escapes it introduces are the only visible consequence — a
		// hostile identifier shows its escaped form rather than becoming interactive.
		// A literal context is preferred over teaching the escaping layer to defeat
		// every Markdown construct one at a time.
		const shown = distribution.entries
			.map((entry) => `\`${entry.itemId} [${entry.state}] ${entry.chargedRounds}\``)
			.join("; ")
		lines.push(`- round distribution (most expensive first): ${shown}`)
	}
	if (distribution.aggregatedItemCount > 0) {
		lines.push(
			`- ${plural(distribution.aggregatedItemCount, "further obligation", "further obligations")} with charged rounds are NOT listed above; together they account for ${plural(distribution.aggregatedChargedRounds, "round", "rounds")} (of ${distribution.totalItems} obligations in all)`,
		)
	}
	if (projection.anomaliesTotal > 0) {
		const shown = projection.anomalies.map((anomaly) => `\`${anomaly}\``).join(", ")
		lines.push(`- accounting defects: ${projection.anomaliesTotal} (${projection.anomaliesOmitted} not shown): ${shown}`)
	}
	lines.push(`- note: ${TWL_CHARGED_ROUNDS_INTERPRETATION}`)
	// ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01: the TASK-timing block is
	// an ADDITIVE observation projected from ONE immutable capture. It is kept
	// separate from the Ledger accounting above and its unavailability never
	// suppresses or alters a single Ledger line.
	if (taskTiming !== undefined) {
		for (const line of renderTaskTimingFooterLines(taskTiming)) lines.push(line)
	}
	return lines.join("\n")
}

/** Render the honest footer for a TWL-required-but-unavailable outcome. */
export function renderUnavailableTerminalTelemetryFooter(
	reason: string,
	runtimeOutcome: ClineTerminalTelemetryRuntimeOutcome = "completed",
	taskTiming?: ClineTerminalTaskTiming,
): string {
	const bounded = boundTelemetryText(reason)
	const lines = [`---`, `**${TWL_TERMINAL_TELEMETRY_FOOTER_HEADING}** (host-generated — not part of the model's report)`]
	const incomplete = TWL_INCOMPLETE_TELEMETRY_STATEMENT[runtimeOutcome]
	if (incomplete !== null) {
		lines.push(`- runtime outcome: \`${runtimeOutcome}\` — ${incomplete}`)
	}
	lines.push(`- unavailable: ${bounded}`)
	lines.push(`- no counts are reported, because no committed ledger snapshot could be established; this is NOT zero`)
	// ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01: independently authenticated
	// task timing may accompany an unavailable LEDGER — the two availability
	// claims stay separate and are never conflated.
	if (taskTiming !== undefined) {
		for (const line of renderTaskTimingFooterLines(taskTiming)) lines.push(line)
	}
	return lines.join("\n")
}

/**
 * Build the metadata attached to the closing report.
 *
 * Returns `undefined` for a positively disabled TWL: no footer, no field.
 */
export function buildTerminalTelemetryReport(
	availability: TWLTerminalTelemetryAvailability,
	runtimeOutcome: ClineTerminalTelemetryRuntimeOutcome = "completed",
	taskTiming?: ClineTerminalTaskTiming,
): ClineTerminalTelemetryReport | undefined {
	if (availability.kind === "disabled") return undefined
	// ACT-…-C2 (F05/R3): a RECEIVED timing is re-admitted here too, so the report
	// metadata and the rendered Markdown are built from the SAME checked values.
	// Malformed numbers can neither reach an operator nor throw during rendering,
	// and a bad timing NEVER suppresses the independently valid Ledger report.
	const admittedTiming = taskTiming === undefined ? undefined : admitReceivedTaskTiming(taskTiming)
	if (availability.kind === "unavailable") {
		return {
			markdown: renderUnavailableTerminalTelemetryFooter(availability.reason, runtimeOutcome, admittedTiming),
			runtimeOutcome,
			availability: "unavailable",
			ledgerRevision: null,
			sessionId: null,
			successfulCompletion: null,
			counts: null,
			...(admittedTiming !== undefined ? { taskTiming: admittedTiming } : {}),
		}
	}
	const projection = availability.projection
	return {
		markdown: renderTerminalTelemetryFooter(projection, runtimeOutcome, admittedTiming),
		runtimeOutcome,
		availability: "available",
		ledgerRevision: projection.ledgerRevision,
		sessionId: projection.sessionId,
		successfulCompletion: projection.terminal.successfulCompletion,
		...(admittedTiming !== undefined ? { taskTiming: admittedTiming } : {}),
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
		// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: the COMMITTED allocation
		// boundaries are published as their own field, in their own namespace.
		// They are deliberately NOT folded into `counts`: a consumer that
		// reads `counts.yields` as a boundary count is exactly the confusion
		// this ACT exists to remove.
		allocation: {
			expiries: projection.allocation.expiries,
			renewals: projection.allocation.renewals,
			coverage: projection.allocation.coverage,
		},
	}
}
