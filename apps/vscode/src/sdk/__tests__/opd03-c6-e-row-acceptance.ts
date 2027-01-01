/**
 * ACT-CLINEMM-OPD-03-C6 — FROZEN EXECUTED PER-ROW ACCEPTANCE RECORD.
 *
 * Each entry records an outcome that was ACTUALLY OBSERVED by running the
 * bound witness individually on the C6 subject (HEAD e14f7ff1c / tree
 * c8622929c). This is a RECORD of observed executions, not a re-execution:
 * the counts below were read from real command output, never guessed.
 *
 * runner: "bun" = cd apps/vscode && bun test <file>
 *         "vitest" = cd apps/vscode/webview-ui && bunx vitest run <file>
 */

export interface ExecutedRow {
	readonly ids: readonly string[]
	readonly witness: string
	readonly runner: "bun" | "vitest"
	readonly passed: number
	readonly failed: number
}

export const EXECUTED_ROWS: readonly ExecutedRow[] = [
	{ ids: ["E01"], witness: "opd03-c4-e01.trace-off-on-terminal.test.ts", runner: "bun", passed: 1, failed: 0 },
	{ ids: ["E02"], witness: "opd03-c4-e02.no-report-terminal-envelope.test.ts", runner: "bun", passed: 1, failed: 0 },
	{ ids: ["E03", "E15"], witness: "opd03-c4-e03-e15.fail-closed-and-races.test.ts", runner: "bun", passed: 2, failed: 0 },
	{
		ids: ["E04", "E05", "E17"],
		witness: "opd03-c3-e04e05e17.occurrence-and-failclosed.test.ts",
		runner: "bun",
		passed: 6,
		failed: 0,
	},
	{
		ids: ["E06", "E16"],
		witness: "opd03-c3-e06e16.conservation-of-other-authorities.test.ts",
		runner: "bun",
		passed: 5,
		failed: 0,
	},
	{ ids: ["E07"], witness: "opd03-c4-e07.pending-drain-then-release.test.ts", runner: "bun", passed: 1, failed: 0 },
	{ ids: ["E08"], witness: "opd03-c4-e08.ordinary-success.test.ts", runner: "bun", passed: 1, failed: 0 },
	{ ids: ["E09"], witness: "opd03-c3-e09.not-applicable-completion.test.ts", runner: "bun", passed: 5, failed: 0 },
	{ ids: ["E10"], witness: "opd03-c3-e10.operator-cancel-actionability.test.ts", runner: "bun", passed: 3, failed: 0 },
	{
		ids: ["E11"],
		witness: "opd03-c3-e11.terminal-surface.test.tsx + opd03-c6-e11.rendered-report.test.tsx",
		runner: "vitest",
		passed: 7,
		failed: 0,
	},
	{ ids: ["E12"], witness: "opd03-c3-w2c.host-resume-guard.test.ts", runner: "bun", passed: 5, failed: 0 },
	{ ids: ["E13", "E14"], witness: "opd03-c3-e13e14.terminal-disposition-restore.test.ts", runner: "bun", passed: 5, failed: 0 },
	{ ids: ["E18", "E22"], witness: "opd03-c4-e18-e22.effects-and-fencing.test.ts", runner: "bun", passed: 2, failed: 0 },
	{ ids: ["E19"], witness: "opd03-c4-e19.retained-receipt-path-c.test.ts", runner: "bun", passed: 1, failed: 0 },
	{ ids: ["E20"], witness: "opd03-c3-e20.integrity-fault-admission.test.ts", runner: "bun", passed: 11, failed: 0 },
	{
		ids: ["E21"],
		witness:
			"opd03-c6-e21-deferred-marker-conservation.test.ts + opd03-c6-e21-producer-adapter-translator.test.ts + opd03-c6-e21-real-producer-applied-stop.test.ts + opd03-c4-e21.transient-availability.test.ts",
		runner: "bun",
		passed: 9,
		failed: 0,
	},
	{ ids: ["E23"], witness: "opd03-c4-e23.retained-vs-unavailable.test.ts", runner: "bun", passed: 1, failed: 0 },
	{ ids: ["E24"], witness: "opd03-c4-e24.duplicate-recovery-event.test.ts", runner: "bun", passed: 1, failed: 0 },
	{ ids: ["E25"], witness: "opd03-c3-e25.activity-status.test.tsx", runner: "vitest", passed: 4, failed: 0 },
	{ ids: ["E26"], witness: "opd03-c3-e26.pause-admission-census.test.ts", runner: "bun", passed: 9, failed: 0 },
]

/** E19 Path C consumption ORDER, observed in the executed census output. */
export const E19_ORDER = {
	ownedFirstPass: ["finalizing"],
	ownedAfterRelease: ["finalizing", "terminal_non_success"],
	ownedDispatches: 1,
	foreignDispatches: 0,
	foreignRetained: 1,
} as const

/**
 * Subkey arms that are DECLARED in the frozen roster but NOT individually
 * exercised by an executed assertion of their own. Recorded honestly so that
 * file-level green is never read as subkey-level coverage.
 *
 * These three are DISCHARGED ON THE ELIMINATION LANE rather than waived: the
 * coherent BC repair removed the durable recovery budget/attempt machinery, so
 * there is no reachable durable retry effect to fail a write on or expire. Per
 * the contract, where no reachable recovery effect remains the durable
 * storage-failure/expiry arms are discharged by no-dispatch, anti-resurrection,
 * legacy-restore and fresh-owner controls plus model non-admission — never by a
 * fictitious positive write or retry.
 */
export const UNEXERCISED_SUBKEY_ARMS: readonly string[] = [
	"E24:storage-write-failure",
	"E24:expiry-clock-rollback",
	"E26:elm-admission-before-effect",
	// E11:rendered-report WAS an uncovered arm: the E11 terminal-surface witness
	// supplies no report row to its render tree. It is now COVERED by
	// opd03-c6-e11.rendered-report.test.tsx (vitest, 3 pass), which renders the
	// real CompletionOutputRow for a terminal non-success with the real
	// resolveTerminalReportFraming and asserts the retained report text IS
	// rendered, is NOT framed Completed (terminal_non_success is not a
	// COMPLETED_PHASE), and that the same row under phase `completed` DOES get
	// the Completed badge (discrimination control).
]

/** The executed controls that discharge the three arms above. */
export const ELIMINATION_DISCHARGE = [
	{
		arms: ["E24:storage-write-failure", "E24:expiry-clock-rollback"],
		dischargedBy: "opd03-c4-r3-durable-monotone-budget.test.ts",
		controls: [
			"restart cannot renew an allowance because no allowance exists: ZERO durable budget reads or writes across a fresh coordinator",
			"retired durable record (retiredCount > 0) must not globally poison a genuinely FRESH accepted owner",
			"corrupt durable state fails closed and is inert: malformed record neither grants an attempt nor changes the lawful decision (budget key read=0, written=0)",
			"unreadable durable store (reads throw) cannot change the lawful decision: the removed budget is never on the lifecycle path",
		],
		observed: "4 pass / 0 fail",
	},
	{
		arms: ["E26:elm-admission-before-effect"],
		dischargedBy: "the elimination lane + opd03-c3-e26.pause-admission-census.test.ts",
		controls: [
			"each reachable pause writer reaches its OWN specific authority through the REAL compiled pause-authority Elm kernel behind the REAL bridge (never a fault)",
			"the census is CLOSED: an identity outside it is an integrity fault, never an inherited pause authority",
			"no reachable recovery effect remains for which TS could schedule or reserve ahead of Elm",
		],
		observed: "9 pass / 0 fail",
	},
] as const

export function validateAcceptance(
	run: readonly ExecutedRow[],
	frozenIds: readonly string[],
): { readonly ok: boolean; readonly failures: readonly string[] } {
	const failures: string[] = []
	const covered = new Set<string>()
	for (const row of run) {
		if (row.failed !== 0) failures.push(`row-has-failures:${row.ids.join(",")}`)
		if (row.passed <= 0) failures.push(`row-not-executed:${row.ids.join(",")}`)
		if (row.ids.length === 0) failures.push("row-with-no-id")
		for (const id of row.ids) {
			if (covered.has(id)) failures.push(`duplicate-coverage:${id}`)
			covered.add(id)
		}
	}
	for (const id of frozenIds) {
		if (!covered.has(id)) failures.push(`uncovered-id:${id}`)
	}
	for (const id of covered) {
		if (!frozenIds.includes(id)) failures.push(`unknown-id:${id}`)
	}
	return { ok: failures.length === 0, failures }
}
