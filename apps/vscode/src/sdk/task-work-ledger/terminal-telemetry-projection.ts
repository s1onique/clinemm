/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W1) — the PURE terminal telemetry
 * projection.
 *
 * One committed Task Work Ledger snapshot in, one compact summary object out.
 * Nothing else happens here:
 *
 *   - it is READ-ONLY: it never mutates the snapshot it is handed, never writes
 *     durable state, never asks the kernel a question and never advances a
 *     revision. The committed snapshot is the sole input, so the projection can
 *     be recomputed later from that exact snapshot and must produce the same
 *     bytes;
 *   - it is DETERMINISTIC: iteration order never leaks into the result. Every
 *     collection is ordered by an explicit key (item id, round id, anomaly
 *     text), so two identical snapshots always serialize identically;
 *   - it is BOUNDED: the per-item round distribution shows the most expensive
 *     items and aggregates the remainder, and conservation is reported so a
 *     truncated display can never be mistaken for a smaller total.
 *
 * Four accounting rules are load-bearing and are enforced here rather than by
 * the caller:
 *
 *   1. A WITHDRAWN obligation is a truthful terminal disposition, but it is NOT
 *      a successful settlement: `obligations.settled` counts host-VERIFIED plus
 *      model-ATTESTED obligations only, and withdrawals are reported separately.
 *   2. A verification RECEIPT is an observation, not an obligation. Receipts are
 *      counted by verdict in their own namespace; a `verified` receipt never
 *      increments the verified-obligation count on its own.
 *   3. UNAVAILABLE is not ZERO. A ratio that cannot be computed (no charged
 *      rounds at all) is reported as `null`, never as `0`, and a root obligation
 *      that is absent from the snapshot makes the root/non-root split
 *      unavailable instead of silently reporting `0`.
 *   4. Charged rounds are RUNTIME round charges — scheduling accounting. They
 *      are not provider requests, not model adherence and not useful engineering
 *      work; `interpretation` says so on every projection so no consumer has to
 *      remember it.
 *
 * Inconsistent round identities are DETECTED, never hidden: a duplicated
 * identity inside one item, an identity charged to two different items, or an
 * empty identity is reported in `anomalies` while the raw counts stay raw. The
 * projection never repairs an accounting defect it cannot authorize a repair
 * for.
 *
 * Rendering the summary as a human-readable footer is the W2 presentation seam;
 * this module produces the data only.
 */

import {
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	TWL_QUALIFICATION_NONE,
	TWL_QUALIFICATION_STATUS_NOT_REQUIRED,
	TWL_QUALIFICATION_STATUS_SATISFIED,
	TWL_QUALIFICATION_STATUS_UNPROVEN,
	type TWLQualificationStatus,
} from "./contracts"
import type { TWLSnapshotJson } from "./elm-bridge"

/** Hard bound on the rendered per-item round distribution. */
export const TWL_TERMINAL_TELEMETRY_MAX_DISTRIBUTION = 10

/**
 * Hard bound on the number of RENDERED anomaly strings
 * (ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 W1 CORRECTION-01).
 *
 * A hostile or merely defective ledger can carry thousands of distinct
 * inconsistent round identities, and every one of them would otherwise become a
 * rendered line in an operator-facing footer. The bound is on the RENDERED
 * collection only: `anomaliesTotal` always reports how many distinct defects
 * exist and `anomaliesOmitted` how many were withheld, so a truncated list can
 * never be misread as "there were only ten".
 */
export const TWL_TERMINAL_TELEMETRY_MAX_ANOMALIES = 10

/**
 * Hard bound on any MODEL-CONTROLLED string reproduced in a projection
 * (ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 W1 CORRECTION-01).
 *
 * Item ids, session ids, dispositions and terminal reasons all originate in
 * data the model can influence. An unbounded value would let a ledger dictate
 * the size of the rendered footer.
 */
export const TWL_TERMINAL_TELEMETRY_MAX_TEXT = 240

/** The meaning of a charged round, stated once so it travels with the data. */
export const TWL_CHARGED_ROUNDS_INTERPRETATION =
	"charged rounds are runtime round charges (scheduling accounting), not provider requests, model adherence or useful engineering work"

const TWL_ITEM_STATE_VERIFIED = "verified"
const TWL_ITEM_STATE_ATTESTED = "attested"
const TWL_ITEM_STATE_WITHDRAWN = "withdrawn"
const TWL_ITEM_STATE_BLOCKED = "blocked"
const TWL_STATUS_TERMINAL = "terminal"
const TWL_DISPOSITION_COMPLETED = "completed"
const TWL_ROOT_ITEM_ID = "root"

/** One displayed entry of the bounded per-item round distribution. */
export interface TWLTerminalTelemetryDistributionEntry {
	readonly itemId: string
	readonly state: string
	readonly chargedRounds: number
}

/** The bounded per-item round distribution plus its conservation arithmetic. */
export interface TWLTerminalTelemetryDistribution {
	/** Most expensive items first, then by item id. Never longer than the bound. */
	readonly entries: readonly TWLTerminalTelemetryDistributionEntry[]
	/** How many entries are displayed (== `entries.length`). */
	readonly displayed: number
	/** How many items with charged rounds did NOT fit in the display. */
	readonly aggregatedItemCount: number
	/** The charged rounds those aggregated items account for. */
	readonly aggregatedChargedRounds: number
	/** The number of items in the ledger at all (including items with no rounds). */
	readonly totalItems: number
}

/**
 * ACT-CLINEMM-TEL-03 — one item's ALLOCATION accounting.
 *
 * This is the PER-ITEM view of the same committed counters the aggregate
 * allocation carries. It is produced by the canonical projection (never by
 * a consumer), so a consumer can never aggregate the counters a second
 * time and disagree with the ledger.
 */
export interface TWLTerminalTelemetryAllocationItem {
	readonly itemId: string
	readonly state: string
	/** The committed rounds charged to this item. */
	readonly chargedRounds: number
	/**
	 * The COMMITTED quantum expirations of this item, or `null` when the
	 * counter is UNKNOWN (a ledger that does not track allocation
	 * boundaries). `null` is never rendered as zero.
	 */
	readonly expiries: number | null
	/** The COMMITTED same-item renewals, or `null` when unknown. */
	readonly renewals: number | null
	/** The EXPLICIT yields of this item (a different namespace from expiries). */
	readonly yields: number
}

/**
 * The bounded per-item allocation breakdown.
 *
 * The omission is REPORTED, never silent: `omittedItemCount` says how many
 * items did not fit, so a truncated list can never be read as a complete
 * ledger.
 */
export interface TWLTerminalTelemetryAllocationBreakdown {
	/** The displayed items, most allocation activity first. */
	readonly items: readonly TWLTerminalTelemetryAllocationItem[]
	/** How many items were displayed (== `items.length`). */
	readonly displayed: number
	/** How many items did NOT fit in the display. */
	readonly omittedItemCount: number
	/** How many items the ledger holds in all. */
	readonly totalItems: number
}

/**
 * Verification receipts by verdict — a SEPARATE namespace from obligations.
 *
 * `unknown` exists so a verdict this host does not recognize is reported rather
 * than dropped, and `total` is the raw receipt count, so
 * `verified + unverified + unavailable + unknown === total` always holds.
 */
export interface TWLTerminalTelemetryReceipts {
	readonly verified: number
	readonly unverified: number
	readonly unavailable: number
	readonly unknown: number
	readonly total: number
}

export interface TWLTerminalTelemetryObligations {
	/** Every item in the ledger, whatever its state. */
	readonly total: number
	/** Successfully disposed obligations: host-verified plus model-attested. */
	readonly settled: number
	/** Dispositions established by a correlated HOST observation. */
	readonly verified: number
	/** Dispositions established by an evidence-backed MODEL attestation. */
	readonly attested: number
	/** Explicitly withdrawn scope: terminal, but never a successful settlement. */
	readonly withdrawn: number
	/** Still-mandatory work (anything not dispositioned). */
	readonly outstanding: number
	/** Outstanding work whose state is `blocked`. */
	readonly blocked: number
}

export interface TWLTerminalTelemetryRounds {
	/** Raw count of recorded round-charge identities across every item. */
	readonly total: number
	/** Rounds charged to the root obligation, or `null` when there is no root. */
	readonly root: number | null
	/** Rounds charged to every non-root obligation, or `null` with no root. */
	readonly nonRoot: number | null
	/** Root-attributed share, or `null` when it cannot be computed. */
	readonly rootPercent: number | null
}

export interface TWLTerminalTelemetryTerminal {
	readonly statusKind: string
	readonly disposition: string | null
	readonly reason: string | null
	/** True only for the kernel's own `terminal` + `completed` disposition. */
	readonly successfulCompletion: boolean
}

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
 * (EQI-02): the AUTHORITATIVE QUALIFICATION dimension of the terminal result.
 *
 * It is DELIBERATELY SEPARATE from `terminal.disposition` and from
 * `terminal.successfulCompletion`:
 *
 *   - `disposition` is the lifecycle/disposition outcome ("the work ended");
 *   - `successfulCompletion` says the kernel applied its `completed`
 *     disposition;
 *   - `qualification` says whether the task's EXECUTABLE qualification
 *     requirement — an independently authorized proposition — was ESTABLISHED.
 *
 * So an operator can distinguish:
 *
 *   TASK_COMPLETED=YES
 *   EXECUTABLE_QUALIFICATION_REQUIRED=YES
 *   EXECUTABLE_QUALIFICATION_SATISFIED=NO
 *
 * This is computed from the HOST-OWNED durable authority, never from the
 * model's prose: a final response that claims `PASS` cannot change it.
 */
export interface TWLTerminalTelemetryQualification {
	/** The host-owned task-level requirement carried by the durable snapshot. */
	readonly required: string
	/** Whether executable qualification is required for this task at all. */
	readonly executableQualificationRequired: boolean
	/** The authoritative qualification status: not_required | unproven | satisfied. */
	readonly status: TWLQualificationStatus
	/**
	 * Whether a QUALIFIED success may be reported. It is false whenever the
	 * requirement is required and unproven, so a settled-but-unqualified task
	 * can never be read as a qualified success.
	 */
	readonly qualifiedSuccessAuthorized: boolean
}

/** The compact, deterministic summary of one committed snapshot. */
export interface TWLTerminalTelemetry {
	readonly sessionId: string
	readonly taskId: string
	readonly ledgerRevision: number
	readonly schemaVersion: number
	readonly terminal: TWLTerminalTelemetryTerminal
	/**
	 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	 * (EQI-02): the authoritative qualification dimension of the result.
	 */
	readonly qualification: TWLTerminalTelemetryQualification
	readonly completionPolicy: string
	readonly obligations: TWLTerminalTelemetryObligations
	readonly chargedRounds: TWLTerminalTelemetryRounds
	/** Settled (verified or attested) obligations that charged no round at all. */
	readonly zeroRoundSettledObligations: number
	/** Total recorded quantum yields across every item. */
	readonly yields: number
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — the allocation-boundary
	 * accounting: committed expiries and committed same-item renewals.
	 */
	readonly allocation: TWLTerminalTelemetryAllocation
	/**
	 * ACT-CLINEMM-TEL-03 — the PER-ITEM allocation breakdown.
	 *
	 * It is produced HERE, from the same committed counters the aggregate
	 * carries, so a consumer never re-aggregates them.
	 */
	readonly allocationBreakdown: TWLTerminalTelemetryAllocationBreakdown
	readonly receiptsByVerdict: TWLTerminalTelemetryReceipts
	readonly roundDistribution: TWLTerminalTelemetryDistribution
	/** Deterministic, sorted, BOUNDED accounting defects actually rendered. */
	readonly anomalies: readonly string[]
	/** How many DISTINCT accounting defects exist, whatever was rendered. */
	readonly anomaliesTotal: number
	/** How many distinct defects did not fit in `anomalies`. */
	readonly anomaliesOmitted: number
	readonly interpretation: string
}

/**
 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — the allocation-boundary
 * accounting, projected from the COMMITTED ledger state.
 *
 * Three rules are load-bearing:
 *
 *   1. A COMMITTED expiry is counted exactly once, and an EXPLICIT yield is
 *      not an expiry: the two counters are separate namespaces. `yields` and
 *      `allocation.expiries` never stand for each other.
 *   2. A same-item RENEWAL is counted only when the item's own previous
 *      allocation ended in an expiry. An allocation of a DIFFERENT item is
 *      never a renewal, so a renewal is distinguishable from an unrelated
 *      allocation.
 *   3. UNAVAILABLE IS NOT ZERO. A ledger whose durable state predates the
 *      counters reports `coverage: "unavailable"` with `null` counts: its
 *      allocation history is UNKNOWN, and an unknown history is never
 *      rendered as "no expiries". A ledger restored from a pre-ACT snapshot
 *      reports `coverage: "partial"`: the counters are exact from the restore
 *      onward, and the earlier history is unknown.
 */
export interface TWLTerminalTelemetryAllocation {
	/** COMMITTED quantum expirations, or `null` when the coverage is unknown. */
	readonly expiries: number | null
	/** COMMITTED same-item renewals after an expiry, or `null` when unknown. */
	readonly renewals: number | null
	/**
	 * `tracked`   — the counters are complete from the ledger's initialization.
	 * `partial`   — the counters are exact from a restore onward; the earlier
	 *               history is unknown.
	 * `unavailable` — the ledger does not maintain the counters at all.
	 */
	readonly coverage: "tracked" | "partial" | "unavailable"
}

export interface TWLTerminalTelemetryOptions {
	/**
	 * How many per-item distribution entries may be displayed. Clamped to
	 * `[1, TWL_TERMINAL_TELEMETRY_MAX_DISTRIBUTION]` so a caller cannot make the
	 * projection unbounded.
	 */
	readonly maxDistributionEntries?: number
	/**
	 * How many anomaly strings may be displayed. Clamped to
	 * `[1, TWL_TERMINAL_TELEMETRY_MAX_ANOMALIES]` for the same reason. The
	 * withheld remainder is never lost: `anomaliesTotal` / `anomaliesOmitted`
	 * report it.
	 */
	readonly maxAnomalies?: number
}

/**
 * Neutralise an untrusted presentation value
 * (ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 W1 CORRECTION-01).
 *
 * Every string in a projection that did not originate in this module is
 * model-controlled. The footer is rendered into an operator-facing report, so a
 * value must not be able to
 *
 *   - introduce a new line (and therefore a fake footer/header line),
 *   - close out of an inline-code span (backtick),
 *   - open an HTML tag or a Markdown table cell (`<`, `>`, `|`),
 *   - form an INTERACTIVE Markdown link or image (`[` / `]` — `![x](y)` and
 *     `[x](y)` both die without brackets), or
 *   - smuggle a raw control character into the UI.
 *
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W3/N): brackets are
 * escaped because the footer renders some model-controlled values OUTSIDE an
 * inline-code span (the per-item round distribution), where a rendered link
 * would be clickable. The real Markdown consumer must never interpret ledger
 * data as report structure.
 *
 * Escaping is intentionally NARROW and reversible: only the characters listed
 * above are rewritten. Underscores, colons and commas are left alone because
 * they are the ordinary structural vocabulary of a telemetry key
 * (`duplicate_round_identity:<item>:<round>`), and rewriting them would make
 * the projection unrecognisable to a reader diffing it against the snapshot.
 */
export function sanitizeTelemetryText(value: string): string {
	return (
		value
			// Backslash first, so the escapes this function introduces are the
			// only single backslashes left in the result.
			.replace(/\\/g, "\\\\")
			// biome-ignore lint/suspicious/noControlCharactersInRegex: escaping control characters IS the purpose here
			.replace(/[\u0000-\u001f\u007f]/g, (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`)
			.replace(/`/g, "&#96;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/\|/g, "&vert;")
			// W3/N: brackets would otherwise let ledger data render as a live
			// Markdown link/image in the distribution line (which is NOT inside an
			// inline-code span).
			.replace(/\[/g, "&#91;")
			.replace(/\]/g, "&#93;")
	)
}

/**
 * Escape AND bound an untrusted presentation value.
 *
 * Truncation happens AFTER escaping so the bound is a bound on rendered bytes,
 * and an escaped sequence can never be cut in half into a dangling `\u`.
 */
export function boundTelemetryText(value: string, limit: number = TWL_TERMINAL_TELEMETRY_MAX_TEXT): string {
	const escaped = sanitizeTelemetryText(value)
	if (escaped.length <= limit) return escaped
	return `${escaped.slice(0, Math.max(0, limit - 3))}...`
}

/** Escape and bound a value that may legitimately be absent. */
function boundOptionalTelemetryText(value: string | null | undefined, limit?: number): string | null {
	if (typeof value !== "string") return null
	return boundTelemetryText(value, limit)
}

function boundedEntryLimit(requested: number | undefined): number {
	if (requested === undefined || !Number.isFinite(requested)) return TWL_TERMINAL_TELEMETRY_MAX_DISTRIBUTION
	const floor = Math.floor(requested)
	if (floor < 1) return 1
	if (floor > TWL_TERMINAL_TELEMETRY_MAX_DISTRIBUTION) return TWL_TERMINAL_TELEMETRY_MAX_DISTRIBUTION
	return floor
}

function boundedAnomalyLimit(requested: number | undefined): number {
	if (requested === undefined || !Number.isFinite(requested)) return TWL_TERMINAL_TELEMETRY_MAX_ANOMALIES
	const floor = Math.floor(requested)
	if (floor < 1) return 1
	if (floor > TWL_TERMINAL_TELEMETRY_MAX_ANOMALIES) return TWL_TERMINAL_TELEMETRY_MAX_ANOMALIES
	return floor
}

function roundIdsOf(item: { readonly chargedRoundIds?: readonly string[] }): readonly string[] {
	return Array.isArray(item.chargedRoundIds) ? item.chargedRoundIds : []
}

function roundPercent(part: number, whole: number): number | null {
	if (whole <= 0) return null
	return Math.round((part / whole) * 1000) / 10
}

/**
 * Project one committed snapshot.
 *
 * The function reads the snapshot and nothing else. It allocates no state that
 * survives the call and performs no I/O.
 */
export function projectTerminalTelemetry(
	snapshot: TWLSnapshotJson,
	options: TWLTerminalTelemetryOptions = {},
): TWLTerminalTelemetry {
	const anomalies: string[] = []
	const items = Array.isArray(snapshot.items) ? snapshot.items : []
	if (!Array.isArray(snapshot.items)) {
		anomalies.push("snapshot_items_unreadable")
	}

	let verified = 0
	let attested = 0
	let withdrawn = 0
	let blocked = 0
	let outstanding = 0
	let zeroRoundSettledObligations = 0
	let yields = 0
	let totalChargedRounds = 0
	let committedExpiries = 0
	let committedRenewals = 0

	const receipts = { verified: 0, unverified: 0, unavailable: 0, unknown: 0, total: 0 }
	const chargedByItem = new Map<string, number>()
	// roundId -> owning item ids, in first-seen order; sorted before reporting.
	const roundOwners = new Map<string, string[]>()

	for (const item of items) {
		const charged = roundIdsOf(item)
		chargedByItem.set(item.itemId, charged.length)
		totalChargedRounds += charged.length

		const ownRoundIds = new Set<string>()
		for (const roundId of charged) {
			if (typeof roundId !== "string" || roundId.trim().length === 0) {
				anomalies.push(`empty_round_identity:${item.itemId}`)
				continue
			}
			if (ownRoundIds.has(roundId)) {
				anomalies.push(`duplicate_round_identity:${item.itemId}:${roundId}`)
			}
			ownRoundIds.add(roundId)
			const owners = roundOwners.get(roundId)
			if (owners === undefined) {
				roundOwners.set(roundId, [item.itemId])
			} else if (!owners.includes(item.itemId)) {
				owners.push(item.itemId)
			}
		}

		const itemReceipts = Array.isArray(item.receipts) ? item.receipts : []
		for (const receipt of itemReceipts) {
			receipts.total += 1
			switch (receipt.verdict) {
				case "verified":
					receipts.verified += 1
					break
				case "unverified":
					receipts.unverified += 1
					break
				case "unavailable":
					receipts.unavailable += 1
					break
				default:
					receipts.unknown += 1
					break
			}
		}

		if (typeof item.yieldCount === "number" && Number.isFinite(item.yieldCount) && item.yieldCount > 0) {
			yields += item.yieldCount
		}

		// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: the allocation-boundary
		// counters are CANONICAL committed state, so they are summed exactly
		// like `yieldCount` is. They are never derived from the charged rounds:
		// a renewal is not a round and an expiry is not a yield.
		if (typeof item.expiryCount === "number" && Number.isFinite(item.expiryCount) && item.expiryCount > 0) {
			committedExpiries += item.expiryCount
		}
		if (typeof item.renewalCount === "number" && Number.isFinite(item.renewalCount) && item.renewalCount > 0) {
			committedRenewals += item.renewalCount
		}

		switch (item.state) {
			case TWL_ITEM_STATE_VERIFIED:
				verified += 1
				if (charged.length === 0) zeroRoundSettledObligations += 1
				break
			case TWL_ITEM_STATE_ATTESTED:
				attested += 1
				if (charged.length === 0) zeroRoundSettledObligations += 1
				break
			case TWL_ITEM_STATE_WITHDRAWN:
				// Terminal, but NOT a settlement: reported in its own counter.
				withdrawn += 1
				break
			default:
				outstanding += 1
				if (item.state === TWL_ITEM_STATE_BLOCKED) blocked += 1
				break
		}
	}

	for (const roundId of [...roundOwners.keys()].sort()) {
		const owners = roundOwners.get(roundId) ?? []
		if (owners.length > 1) {
			anomalies.push(`round_identity_shared_across_items:${roundId}:${[...owners].sort().join(",")}`)
		}
	}

	// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01: the coverage discriminator.
	//
	// `allocationTracking` says the ledger maintains the allocation-boundary
	// counters; `allocationHistoryComplete` says the counters are COMPLETE
	// from the ledger's initialization. A snapshot written before this ACT
	// carries neither field, so it decodes as untracked and its allocation
	// history is UNKNOWN — never rendered as "no expiries".
	const allocationCoverage: TWLTerminalTelemetryAllocation["coverage"] =
		snapshot.allocationTracking !== true ? "unavailable" : snapshot.allocationHistoryComplete === true ? "tracked" : "partial"
	const allocation: TWLTerminalTelemetryAllocation = {
		expiries: allocationCoverage === "unavailable" ? null : committedExpiries,
		renewals: allocationCoverage === "unavailable" ? null : committedRenewals,
		coverage: allocationCoverage,
	}

	// ACT-CLINEMM-TEL-03: the PER-ITEM allocation breakdown.
	//
	// It is computed HERE, from the SAME committed per-item counters the
	// aggregate above sums, so a consumer never re-aggregates them and can
	// never disagree with the ledger.
	//
	// The counters are UNKNOWN (never zero) when the coverage says the
	// ledger does not track them: `allocationCoverage === "unavailable"`
	// means the history is unknown, and an unknown history is never
	// rendered as "no expiries".
	//
	// The ordering is deterministic: most allocation activity first
	// (charged rounds, then expiries, then renewals), then the item id.
	const allocationItems: TWLTerminalTelemetryAllocationItem[] = items.map((item) => ({
		itemId: boundTelemetryText(item.itemId),
		state: boundTelemetryText(item.state),
		chargedRounds: chargedByItem.get(item.itemId) ?? 0,
		expiries:
			allocationCoverage === "unavailable"
				? null
				: typeof item.expiryCount === "number" && Number.isFinite(item.expiryCount)
					? item.expiryCount
					: 0,
		renewals:
			allocationCoverage === "unavailable"
				? null
				: typeof item.renewalCount === "number" && Number.isFinite(item.renewalCount)
					? item.renewalCount
					: 0,
		yields: typeof item.yieldCount === "number" && Number.isFinite(item.yieldCount) ? item.yieldCount : 0,
	}))
	allocationItems.sort((left, right) => {
		const byRounds = right.chargedRounds - left.chargedRounds
		if (byRounds !== 0) return byRounds
		const byExpiries = (right.expiries ?? 0) - (left.expiries ?? 0)
		if (byExpiries !== 0) return byExpiries
		const byRenewals = (right.renewals ?? 0) - (left.renewals ?? 0)
		if (byRenewals !== 0) return byRenewals
		return left.itemId < right.itemId ? -1 : left.itemId > right.itemId ? 1 : 0
	})
	const allocationItemLimit = boundedEntryLimit(options.maxDistributionEntries)
	const allocationItemsShown = allocationItems.slice(0, allocationItemLimit)
	const allocationBreakdown: TWLTerminalTelemetryAllocationBreakdown = {
		items: allocationItemsShown,
		displayed: allocationItemsShown.length,
		omittedItemCount: allocationItems.length - allocationItemsShown.length,
		totalItems: items.length,
	}

	const rootItem = items.find((item) => item.itemId === TWL_ROOT_ITEM_ID)
	if (rootItem === undefined) {
		// No root obligation means the root/non-root split cannot be stated.
		// Reporting `0` would fabricate an accounting fact.
		anomalies.push(`root_obligation_missing:${TWL_ROOT_ITEM_ID}`)
	}

	const rootRounds = rootItem === undefined ? null : roundIdsOf(rootItem).length
	const nonRootRounds = rootRounds === null ? null : totalChargedRounds - rootRounds

	const settled = verified + attested
	const rawDisposition = typeof snapshot.status?.disposition === "string" ? snapshot.status.disposition : null
	const statusReason = typeof snapshot.status?.reason === "string" ? snapshot.status.reason : null
	const terminalReason = typeof snapshot.terminalReason === "string" ? snapshot.terminalReason : null
	// `successfulCompletion` is an ACCOUNTING decision, so it is taken from the
	// RAW disposition. Only the rendered value is escaped/bounded.
	const successfulCompletion = snapshot.status?.kind === TWL_STATUS_TERMINAL && rawDisposition === TWL_DISPOSITION_COMPLETED

	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	// (EQI-02): the AUTHORITATIVE qualification dimension.
	//
	// It is read from the HOST-OWNED durable authority, never from the model's
	// prose. An ABSENT field means a historical LEGACY session, which is not
	// required and therefore not required to be satisfied.
	const qualificationRequirement =
		typeof snapshot.qualificationRequirement === "string" ? snapshot.qualificationRequirement : TWL_QUALIFICATION_NONE
	const executableQualificationRequired = qualificationRequirement === TWL_QUALIFICATION_EXECUTABLE_REQUIRED
	// ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01 (LQAI-01, W4):
	// THE STATUS IS THE KERNEL'S DECISION, MIRRORED — not a hard-coded constant.
	//
	// This projection used to report `unproven` for EVERY qualification-required
	// task, because no trusted producer existed when it was written. A trusted
	// local producer now exists, so continuing to hard-code `unproven` would
	// report a genuine, kernel-recorded pass as unproven and would keep
	// `qualifiedSuccessAuthorized` permanently false.
	//
	// The rule mirrors `Domain.elm` `qualificationStatusFor` EXACTLY: the
	// decision reads CURRENT AUTHORITY (`qualificationAuthority`), never the
	// historical record, so a persisted or restored record alone cannot
	// establish a satisfied requirement.
	const projectedAuthority =
		typeof snapshot.qualificationAuthority === "object" && snapshot.qualificationAuthority !== null
			? (snapshot.qualificationAuthority as { readonly outcome?: unknown })
			: null
	const authorityOutcome = typeof projectedAuthority?.outcome === "string" ? projectedAuthority.outcome : null
	const qualificationStatus: TWLQualificationStatus = !executableQualificationRequired
		? TWL_QUALIFICATION_STATUS_NOT_REQUIRED
		: authorityOutcome === "pass"
			? TWL_QUALIFICATION_STATUS_SATISFIED
			: TWL_QUALIFICATION_STATUS_UNPROVEN
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	// (EQI-02): a QUALIFIED success requires the `satisfied` status. No trusted
	// executable evidence producer exists yet (EQI-03), so today this is false
	// for every task that requires executable qualification, and true only for
	// a task that does not require it at all.
	const qualifiedSuccessAuthorized: boolean =
		executableQualificationRequired && qualificationStatus === (TWL_QUALIFICATION_STATUS_SATISFIED as TWLQualificationStatus)
	const qualification: TWLTerminalTelemetryQualification = {
		required: boundTelemetryText(qualificationRequirement),
		executableQualificationRequired,
		status: qualificationStatus,
		qualifiedSuccessAuthorized,
	}

	// BOUNDED anomaly collection: the distinct defects are deduplicated by their
	// RAW structured identity and sorted first (so the bound is deterministic),
	// then cut and ONLY THEN escaped/bounded for presentation.
	//
	// ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W3/M): deduplicating
	// AFTER escaping would be wrong — two genuinely DIFFERENT defects whose
	// identity strings collide once truncated to the same prefix would be merged
	// into one, and `anomaliesTotal` would then under-report the defects that
	// actually exist. `anomaliesTotal` counts the RAW distinct identities;
	// escaping/bounding applies to the rendered slice only.
	const distinctAnomalies = [...new Set(anomalies)].sort()
	const anomalyLimit = boundedAnomalyLimit(options.maxAnomalies)
	const renderedAnomalies = distinctAnomalies.slice(0, anomalyLimit).map((anomaly) => boundTelemetryText(anomaly))

	// BOUNDED per-item distribution: most expensive first, item id as the
	// determinism tie-break, and the remainder aggregated so the display can
	// never be read as a smaller total.
	const entryLimit = boundedEntryLimit(options.maxDistributionEntries)
	const withRounds = items
		.filter((item) => (chargedByItem.get(item.itemId) ?? 0) > 0)
		.sort((left, right) => {
			const byRounds = (chargedByItem.get(right.itemId) ?? 0) - (chargedByItem.get(left.itemId) ?? 0)
			if (byRounds !== 0) return byRounds
			return left.itemId < right.itemId ? -1 : left.itemId > right.itemId ? 1 : 0
		})
	const displayed = withRounds.slice(0, entryLimit).map((item) => ({
		itemId: boundTelemetryText(item.itemId),
		state: boundTelemetryText(item.state),
		chargedRounds: chargedByItem.get(item.itemId) ?? 0,
	}))
	const aggregated = withRounds.slice(entryLimit)
	const aggregatedChargedRounds = aggregated.reduce((sum, item) => sum + (chargedByItem.get(item.itemId) ?? 0), 0)

	return {
		sessionId: boundTelemetryText(snapshot.sessionId),
		taskId: boundTelemetryText(snapshot.taskId),
		ledgerRevision: snapshot.revision,
		schemaVersion: snapshot.schemaVersion,
		terminal: {
			statusKind: boundTelemetryText(snapshot.status?.kind ?? "unknown"),
			disposition: boundOptionalTelemetryText(rawDisposition),
			reason: boundOptionalTelemetryText(statusReason ?? terminalReason),
			successfulCompletion,
		},
		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
		// (EQI-02): the qualification dimension travels with the terminal
		// result, so the operator can distinguish "the work ended" from "the
		// work was QUALIFIED".
		qualification,
		completionPolicy: boundTelemetryText(snapshot.completionPolicy),
		obligations: {
			total: items.length,
			settled,
			verified,
			attested,
			withdrawn,
			outstanding,
			blocked,
		},
		chargedRounds: {
			total: totalChargedRounds,
			root: rootRounds,
			nonRoot: nonRootRounds,
			rootPercent: rootRounds === null ? null : roundPercent(rootRounds, totalChargedRounds),
		},
		zeroRoundSettledObligations,
		yields,
		allocation,
		allocationBreakdown,
		receiptsByVerdict: receipts,
		roundDistribution: {
			entries: displayed,
			displayed: displayed.length,
			aggregatedItemCount: aggregated.length,
			aggregatedChargedRounds,
			totalItems: items.length,
		},
		anomalies: renderedAnomalies,
		anomaliesTotal: distinctAnomalies.length,
		anomaliesOmitted: distinctAnomalies.length - renderedAnomalies.length,
		interpretation: TWL_CHARGED_ROUNDS_INTERPRETATION,
	}
}
