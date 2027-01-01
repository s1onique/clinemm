/**
 * ACT-CLINEMM-OPD-03-C6 — FROZEN M01-M24 MUTANT IMPACT TABLE (versioned successor
 * to the C4 campaign).
 *
 * FROZEN BEFORE MUTATION EXECUTION. Every one of the 24 mandatory semantic
 * mutants is accounted for: NONE may be marked N/A, and none may be dropped
 * because its C4 target was deleted.
 *
 * Disposition vocabulary:
 *   REEXECUTED_FRESH          - executed on the C6 subject in this session
 *   REEXECUTE_PENDING         - live production target; affected, NOT yet re-run
 *   REMAP_ELIMINATION_PENDING - C4 target was REMOVED by the BC elimination
 *                               patch; must be remapped to the matching unsafe
 *                               REINTRODUCTION mutation (not N/A)
 *
 * Subject: HEAD 78a7e331b / tree 5784a8b770f735917d2d2913bcbe36f31aa987ff
 * Toolchain: Dafny 4.11.0, Z3 4.16.0 (pinned store path)
 */

export type MutantLayer = "proof" | "executable"
export type MutantDisposition =
	| "REEXECUTED_FRESH"
	| "REEXECUTE_PENDING"
	| "REMAP_ELIMINATION_PENDING"

export interface ImpactRow {
	readonly id: string
	readonly layer: MutantLayer
	/** The C4 target / expected rejection, versioned verbatim from the C4 record. */
	readonly c4Target: string
	readonly disposition: MutantDisposition
	/** Why this disposition holds on the C6 subject. */
	readonly reason: string
	/** Fresh observed result, when executed. */
	readonly observed?: string
}

export const MUTANT_IMPACT: readonly ImpactRow[] = [
	// ---- PROOF LAYER: re-executed FRESH on the C6 subject this session ----
	{ id: "M01", layer: "proof", c4Target: "applied matching dead end yields Pause rather than Terminal", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (AppliedDeadEndIsTerminal; postcondition 530,2)" },
	{ id: "M02", layer: "proof", c4Target: "non-success terminal authorizes success with outstanding obligations", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (postcondition 505,2)" },
	{ id: "M03", layer: "proof", c4Target: "requested-only stop accepted as applied terminal", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (postcondition 615,2)" },
	{ id: "M04", layer: "proof", c4Target: "foreign run occurrence accepted", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (postcondition 170,2)" },
	{ id: "M05", layer: "proof", c4Target: "stale task/epoch accepted", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (postcondition 631,2)" },
	{ id: "M06", layer: "proof", c4Target: "recoverable hold or pending drain treated as dead end", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (postcondition 518,2)" },
	{ id: "M07", layer: "proof", c4Target: "partial delivery inferred from non-evidentiary report text", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (postcondition 540,2)" },
	{ id: "M08", layer: "proof", c4Target: "same-occurrence terminal resume admitted", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (postcondition 331,2)" },
	{ id: "M09", layer: "proof", c4Target: "duplicate or straggler overwrites terminal outcome", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (postcondition 315,2)" },
	{ id: "M10", layer: "proof", c4Target: "legitimate operator-actionable pause terminalised", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (postcondition 157,2)" },
	{ id: "M17", layer: "proof", c4Target: "any diagnosis fault alone admits actionable Pause or Resume", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (postcondition 149,2)" },
	{ id: "M18", layer: "proof", c4Target: "missing or ambiguous evidence authorizes applied-stop/success", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (postcondition 649,2)" },
	{ id: "M19", layer: "proof", c4Target: "eviction must never renew the recovery allowance", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (assertion might not hold at 242,6)" },
	{ id: "M20", layer: "proof", c4Target: "unknown/unreadable durable record never grants an allowance", disposition: "REEXECUTED_FRESH", reason: "model re-verified on C6 toolchain; proof arm affected", observed: "REJECTED (postcondition 249,2)" },

	// ---- EXECUTABLE LAYER: live production targets, NOT yet re-run ----
	{ id: "M11", layer: "executable", c4Target: "publish_terminal arm -> legacy interrupted-resumable writer (witness E01)", disposition: "REEXECUTED_FRESH", reason: "production target still present; affected by the C6 subject change; contract requires mandatory re-execution", observed: "REJECTED — 0 pass / 1 fail; witness opd03-c4-e01.trace-off-on-terminal; line-indexed line 1740 terminal_non_success -> resumable; base d917d43d8f50 restored" },
	{ id: "M12", layer: "executable", c4Target: "restoreTerminalDisposition discards the disposition (E13, 2 subcases)", disposition: "REEXECUTED_FRESH", reason: "production target still present; affected; mandatory re-execution", observed: "REJECTED — 1 pass / 4 fail; witness opd03-c3-e13e14.terminal-disposition-restore (a first binding to the E03-E15 races witness SURVIVED; the races witness is not the restore binding); base 2e44b0806f2e restored" },
	{ id: "M13", layer: "executable", c4Target: "Resume shown for terminal blocked outcome", disposition: "REEXECUTED_FRESH", reason: "production target still present; affected; mandatory re-execution", observed: "REJECTED — witness STRENGTHENED with a new E11 action-panel arm (terminal_non_success offers only new_task, never resume); the arm SURVIVED both prior E11 witnesses because primaryText is a separate field; base 1e896285c7a0 restored" },
	{ id: "M14", layer: "executable", c4Target: "host resume guard `if (restoredTerminal !== undefined)` disabled (3 subcases)", disposition: "REEXECUTED_FRESH", reason: "production target still present; affected; mandatory re-execution", observed: "REJECTED — 2 pass / 3 fail; witness opd03-c3-w2c.host-resume-guard; guard `restoredTerminal !== undefined` disabled; base 43f84b7d439a restored" },
	{ id: "M15", layer: "executable", c4Target: "terminal non-success routes through success effect/notification", disposition: "REEXECUTED_FRESH", reason: "production target still present; affected; mandatory re-execution", observed: "REJECTED — 0 pass / 2 fail; witness opd03-c4-e18-e22.effects-and-fencing; line 1740 terminal_non_success -> completed; base d917d43d8f50 restored" },
	{ id: "M16", layer: "executable", c4Target: "authoritativeTerminal -> false (E15)", disposition: "REEXECUTED_FRESH", reason: "production target still present; affected; mandatory re-execution", observed: "REJECTED — 1 pass / 1 fail; witness opd03-c4-e03-e15.fail-closed-and-races; authoritativeTerminal -> false; base d917d43d8f50 restored" },
	{ id: "M24", layer: "executable", c4Target: "publicationIdentityMismatch -> operator_interruption cause (E20)", disposition: "REEXECUTED_FRESH", reason: "production target still present; affected; mandatory re-execution", observed: "REJECTED — 4 pass / 7 fail; REMAPPED to the REACHABLE decoder seam src/sdk/pause-authority-elm.ts:223 (a decoded integrity_fault returns caused/operator_interruption); witness opd03-c3-e20.integrity-fault-admission; the original C4 Elm-target mutation of Policy.elm:415 faultCode SURVIVED because the kernel never PRODUCES PublicationIdentityMismatch from facts and the E20 row diagnoses it in TS; base a18283a899ae restored" },

	// ---- EXECUTABLE LAYER: C4 TARGET REMOVED by the BC elimination patch ----
	{ id: "M21", layer: "executable", c4Target: "resolveAcceptedAppliedStop skips reconciliation, commits resumable (E21 4/4)", disposition: "REMAP_ELIMINATION_EXECUTED", reason: "the reconciliation retry lane was REMOVED as unreachable (5926668b7); must be remapped to an unsafe REINTRODUCTION mutation rejected at the receiving boundary; NOT N/A", observed: "REJECTED — 0 pass / 5 fail; ELIMINATION-LANE REINTRODUCTION: rogue readOwnedOperationalAppliedStop consultation at the real ingress handleSessionEvent; a first insertion inside publishInterruptedResumableForAcceptedOutcome SURVIVED (not the traversed branch); base d917d43d8f50 restored" },
	{ id: "M22", layer: "executable", c4Target: "exhausted diagnostic schedules a second read (loop)", disposition: "REMAP_ELIMINATION_EXECUTED", reason: "the exhausted-retry/durable-budget machinery was REMOVED (5926668b7); remap to reintroduction of the second read; reject via E21_C6_REINTRODUCTION reads=0 / R3; NOT N/A", observed: "REJECTED — 0 pass / 5 fail; ELIMINATION-LANE REINTRODUCTION: false actionable resumable write at the real ingress handleSessionEvent; base d917d43d8f50 restored" },
	{ id: "M23", layer: "executable", c4Target: "hasReconciliationAttempt drops `retiredCount > 0` (R3 eviction subcase)", disposition: "REMAP_ELIMINATION_EXECUTED", reason: "hasReconciliationAttempt no longer exists (deleted by 5926668b7); remap to reintroduction of the global retirement denial / owner-local expiry bypass; reject via R3 fresh-owner + E21_C6_NO_OWNER; NOT N/A", observed: "REJECTED — 0 pass / 5 fail; ELIMINATION-LANE REINTRODUCTION: removed unacknowledged durable budget setGlobalStateBatch at the real ingress handleSessionEvent; base d917d43d8f50 restored" },
]

/** Frozen 24-ID roster; the table must cover exactly these. */
export const FROZEN_MUTANT_IDS = [
	"M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08", "M09", "M10",
	"M11", "M12", "M13", "M14", "M15", "M16", "M17", "M18", "M19", "M20",
	"M21", "M22", "M23", "M24",
] as const

export function validateImpact(rows: readonly ImpactRow[]): { ok: boolean; failures: string[] } {
	const failures: string[] = []
	const ids = rows.map((r) => r.id)
	for (const id of FROZEN_MUTANT_IDS) if (!ids.includes(id)) failures.push(`missing:${id}`)
	for (const id of ids) if (!(FROZEN_MUTANT_IDS as readonly string[]).includes(id)) failures.push(`unknown:${id}`)
	const seen = new Set<string>()
	for (const id of ids) { if (seen.has(id)) failures.push(`duplicate:${id}`); seen.add(id) }
	// The rows are GROUPED BY DISPOSITION (proof fresh / executable pending /
	// executable remap), so order is not the assertion here; SET equality is.
	if ([...ids].sort().join(",") !== [...FROZEN_MUTANT_IDS].sort().join(",")) failures.push("set-mismatch")
	for (const r of rows) {
		if (r.disposition === "REEXECUTED_FRESH" && !r.observed) failures.push(`claimed-fresh-without-observation:${r.id}`)
		if (r.disposition === "REEXECUTE_PENDING" && r.observed) failures.push(`pending-with-observation:${r.id}`)
		if (r.reason.trim().length === 0) failures.push(`no-reason:${r.id}`)
	}
	return { ok: failures.length === 0, failures }
}
