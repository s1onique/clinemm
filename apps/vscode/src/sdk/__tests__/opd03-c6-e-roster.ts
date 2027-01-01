/**
 * ACT-CLINEMM-OPD-03-C6 — FROZEN E01-E26 COMMON ROSTER (amended E21).
 *
 * FROZEN INDEPENDENT OF RESULTS. Every row declares the ID, its frozen
 * subkeys, and the witness that must satisfy it. `witness: null` is an
 * EXPLICIT, HONEST GAP — it means no executed witness for that row exists on
 * the C6 subject yet. No row may be silently dropped, duplicated, reordered
 * or invented.
 *
 * Evidence class per row is recorded so a structural assertion can never be
 * mistaken for a production behavioural witness.
 */

export type RosterStatus = "WITNESS_BOUND" | "NO_WITNESS"

export interface RosterRow {
	readonly id: string
	readonly subkeys: readonly string[]
	/** Witness test file, relative to src/sdk/__tests__, or null when none exists. */
	readonly witness: string | null
	readonly status: RosterStatus
}

/** The frozen ID set, in contract order. */
export const FROZEN_E_IDS = [
	"E01",
	"E02",
	"E03",
	"E04",
	"E05",
	"E06",
	"E07",
	"E08",
	"E09",
	"E10",
	"E11",
	"E12",
	"E13",
	"E14",
	"E15",
	"E16",
	"E17",
	"E18",
	"E19",
	"E20",
	"E21",
	"E22",
	"E23",
	"E24",
	"E25",
	"E26",
] as const

export const E_ROSTER: readonly RosterRow[] = [
	{
		id: "E01",
		subkeys: ["off", "on", "report-retained", "no-resume", "root-not-attested"],
		witness: "opd03-c4-e01.trace-off-on-terminal.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E02",
		subkeys: ["no-report-envelope-once", "no-model-reentry"],
		witness: "opd03-c4-e02.no-report-terminal-envelope.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E03",
		subkeys: ["requested-only-no-credit", "no-invented-resume"],
		witness: "opd03-c4-e03-e15.fail-closed-and-races.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E04",
		subkeys: ["foreign-occurrence", "no-terminal-credit"],
		witness: "opd03-c3-e04e05e17.occurrence-and-failclosed.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E05",
		subkeys: ["prior-epoch", "superseded-run", "ambiguous"],
		witness: "opd03-c3-e04e05e17.occurrence-and-failclosed.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E06",
		subkeys: ["productive-hold-not-terminal"],
		witness: "opd03-c3-e06e16.conservation-of-other-authorities.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E07",
		subkeys: ["pending-drain-no-premature-terminal", "legitimate-release"],
		witness: "opd03-c4-e07.pending-drain-then-release.test.ts",
		status: "WITNESS_BOUND",
	},
	{ id: "E08", subkeys: ["ordinary-success-once"], witness: "opd03-c4-e08.ordinary-success.test.ts", status: "WITNESS_BOUND" },
	{
		id: "E09",
		subkeys: ["not-applicable-lawful-completion"],
		witness: "opd03-c3-e09.not-applicable-completion.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E10",
		subkeys: ["operator-pause-cancel", "legitimate-resume-preserved"],
		witness: "opd03-c3-e10.operator-cancel-actionability.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E11",
		subkeys: ["rendered-header", "rendered-report", "rendered-action-panel", "no-resume-cancel-your-turn"],
		witness: "../../../webview-ui/src/components/chat/chat-view/__tests__/opd03-c3-e11.terminal-surface.test.tsx",
		status: "WITNESS_BOUND",
	},
	{
		id: "E12",
		subkeys: ["stale-direct-resume-rejected-before-launch"],
		witness: "opd03-c3-w2c.host-resume-guard.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E13",
		subkeys: ["history-reopen-same-typed-outcome"],
		witness: "opd03-c3-e13e14.terminal-disposition-restore.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E14",
		subkeys: ["legacy-sufficient", "legacy-insufficient", "legacy-actionable"],
		witness: "opd03-c3-e13e14.terminal-disposition-restore.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E15",
		subkeys: ["duplicate-terminal", "late-stale-terminal", "new-occurrence-works"],
		witness: "opd03-c4-e03-e15.fail-closed-and-races.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E16",
		subkeys: ["provider-error", "stagnation", "stale-qualification-veto", "bcb-hold"],
		witness: "opd03-c3-e06e16.conservation-of-other-authorities.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E17",
		subkeys: ["malformed-decode", "unavailable-kernel", "unknown-variant"],
		witness: "opd03-c3-e04e05e17.occurrence-and-failclosed.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E18",
		subkeys: ["no-success-notification", "no-auto-continuation", "residual-unchanged"],
		witness: "opd03-c4-e18-e22.effects-and-fencing.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E19",
		subkeys: ["retained-owner-receipt", "nonterminal-finalization", "path-c-consumption-order", "no-false-success"],
		witness: "opd03-c4-e19.retained-receipt-path-c.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E20",
		subkeys: ["six-integrity-faults", "no-pause-from-fault", "technical-detail-only"],
		witness: "opd03-c3-e20.integrity-fault-admission.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E21",
		subkeys: [
			"s1-same-event-off",
			"s1a-real-producer-committed-fact",
			"s2-on-identical",
			"s3-deferred-marker-fact",
			"s4-superseded-foreign-owner",
			"s5-adverse-no-credit",
			"s6-zero-unsupported-retries",
		],
		witness: "opd03-c6-e21-deferred-marker-conservation.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E22",
		subkeys: ["persistent-fault", "exhausted-budget", "unknown-job-liveness"],
		witness: "opd03-c4-e18-e22.effects-and-fencing.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E23",
		subkeys: ["retained-result", "unavailable-result", "foreign-job", "pending-independent-drain"],
		witness: "opd03-c4-e23.retained-vs-unavailable.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E24",
		subkeys: [
			"duplicate-event",
			"restart-restore",
			"late-result",
			"cancel-between",
			"old-restorable-vs-fresh-owner",
			"storage-failure",
			"expiry-clock-rollback",
		],
		witness: "opd03-c4-e24.duplicate-recovery-event.test.ts",
		status: "WITNESS_BOUND",
	},
	{
		id: "E25",
		subkeys: ["host-resume-guard", "rendered-activity-status"],
		witness: "../../../webview-ui/src/components/chat/chat-view/__tests__/opd03-c3-e25.activity-status.test.tsx",
		status: "WITNESS_BOUND",
	},
	{
		id: "E26",
		subkeys: ["pause-admission-census", "elm-admission-before-effect", "unsupported-recovery-eliminated"],
		witness: "opd03-c3-e26.pause-admission-census.test.ts",
		status: "WITNESS_BOUND",
	},
]

/** Additional C6-specific witness files that also bind rows on this subject. */
export const C6_ADDITIONAL_WITNESSES: readonly string[] = [
	"opd03-c6-e21-deferred-marker-conservation.test.ts",
	"opd03-c6-e21-producer-adapter-translator.test.ts",
	"opd03-c4-e21.transient-availability.test.ts",
	// Closes E11's rendered-report subkey arm: renders the REAL
	// CompletionOutputRow for a terminal non-success with the REAL
	// resolveTerminalReportFraming, so the retained report is proven RENDERED
	// (and not framed Completed). Executed via vitest in webview-ui.
	"../../../webview-ui/src/components/chat/chat-view/__tests__/opd03-c6-e11.rendered-report.test.tsx",
]

/**
 * STRICT roster validation. Rejects (never repairs) a roster that is missing an
 * ID, duplicates an ID, carries an unknown/extra ID, is out of frozen order, or
 * whose bound witness file does not exist on disk.
 */
export function validateRoster(
	rows: readonly RosterRow[],
	exists: (witness: string) => boolean,
): { readonly ok: boolean; readonly failures: readonly string[] } {
	const failures: string[] = []
	const ids = rows.map((r) => r.id)

	for (const id of FROZEN_E_IDS) {
		if (!ids.includes(id)) failures.push(`missing:${id}`)
	}
	for (const id of ids) {
		if (!(FROZEN_E_IDS as readonly string[]).includes(id)) failures.push(`unknown:${id}`)
	}
	const seen = new Set<string>()
	for (const id of ids) {
		if (seen.has(id)) failures.push(`duplicate:${id}`)
		seen.add(id)
	}
	if (ids.join(",") !== FROZEN_E_IDS.join(",")) failures.push("order-or-set-mismatch")

	for (const row of rows) {
		if (row.witness !== null && !exists(row.witness)) failures.push(`missing-witness-file:${row.id}:${row.witness}`)
		if (row.status === "WITNESS_BOUND" && row.witness === null) failures.push(`status-contradiction:${row.id}`)
		if (row.status === "NO_WITNESS" && row.witness !== null) failures.push(`status-contradiction:${row.id}`)
		if (row.subkeys.length === 0) failures.push(`no-subkeys:${row.id}`)
	}

	return { ok: failures.length === 0, failures }
}
