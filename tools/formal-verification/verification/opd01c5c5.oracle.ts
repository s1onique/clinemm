/**
 * ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01 —
 * INDEPENDENT SUCCESSOR ORACLE.
 *
 * WHY THIS FILE EXISTS. The successor correspondence must compare rows computed
 * from the VERIFIED MODEL against rows independently OBSERVED at the real
 * production seam. This module is the model side: it re-derives the successor
 * model's P1/P2/P5/P6 semantics in plain TS (dist-free, no production import) so
 * the driver never copies a production value as an expectation.
 *
 * It is DELIBERATELY independent of `apps/vscode/src/sdk/terminal-occurrence-attribution.ts`
 * and of the coordinator: it mirrors `opd01c5c5.source-admission-successor.dfy`
 * (`ClassifyLegacyReason`, `Attribution`, `Compose`, `SuccessorVerdict`).
 */

/** The frozen successor row ids (exact set; no missing/extra/duplicate). */
export const OPD_C5C5_EXPECTED_ROW_IDS: readonly string[] = [
	"P1-S1",
	"P1-S2",
	"P2-S3",
	"P5-A1",
	"P5-A2",
	"P5-A3",
	"P5-A4",
	"P5-A5",
	"P5-E1",
	"P5-E2",
	"P5-R1",
	"P5-R2",
	"P5-R3",
	"P5-R4",
	"P5-R5",
	"P5-R6",
	"P5-R7",
	"P5-R8",
	"P6-C1",
	"P6-C2",
	"P6-C3",
]

/** The frozen comparator perturbation controls (each MUST be rejected). */
export const OPD_C5C5_CONTROL_IDS: readonly string[] = [
	"C1_IDENTITY_MISMATCH",
	"C2_STALE_BINDING",
	"C3_AUTHORISATION_MISLABELLED",
	"C4_FABRICATED_ADMISSION",
	"C5_FALSE_COMPLETION",
	"C6_MISSING_ROW",
	"C7_DUPLICATE_ROW",
	"C8_EXTRA_ROW",
]

const RECOGNIZED_LEGACY_REASONS: readonly string[] = [
	"completed",
	"max_iterations",
	"aborted",
	"mistake_limit",
	"error",
]

/**
 * Model `ClassifyLegacyReason`: absent/non-string -> UNKNOWN; a string outside
 * the recognised closed vocabulary -> REASON_REDACTED; otherwise its own class.
 */
export function oracleClassifyLegacyReasonClass(raw: unknown): string {
	if (typeof raw !== "string") return "UNKNOWN"
	return RECOGNIZED_LEGACY_REASONS.includes(raw) ? raw : "REASON_REDACTED"
}

/** Model `IdentityOf` for the terminal event kind (`done` vs everything else). */
export function oracleTerminalEventKind(event: unknown): string {
	const type = (event as { type?: unknown } | undefined)?.type
	return type === "done" ? "done" : "UNKNOWN"
}

/**
 * Model `Attribution(observed, matches)`: an ABSENT occurrence is never
 * attributed; only a UNIQUE exact-occurrence match binds; zero and ambiguous
 * matches both stay explicitly UNBOUND.
 */
export function oracleAttribution(
	occurrencePresent: boolean,
	matches: number,
): { readonly origin: string; readonly linkage: string } {
	if (!occurrencePresent) return { origin: "UNKNOWN", linkage: "UNBOUND" }
	if (matches === 1) return { origin: "RUNTIME_TERMINAL_RECORD", linkage: "BOUND_EXACT_OCCURRENCE" }
	return { origin: "UNKNOWN", linkage: "UNBOUND" }
}

/**
 * Model `Compose`: a non-empty uniformly-PASS roster composes to PASS; an empty
 * roster is Unavailable; otherwise the worst non-PASS outcome wins.
 */
export function oracleCompose(outcomes: readonly string[]): string {
	if (outcomes.length === 0) return "Unavailable"
	if (outcomes.every((o) => o === "Pass")) return "Pass"
	if (outcomes.some((o) => o === "Fail")) return "Fail"
	if (outcomes.some((o) => o === "Interrupted")) return "Interrupted"
	if (outcomes.some((o) => o === "Partial")) return "Partial"
	return "Unavailable"
}

/** Model `SuccessorVerdict`: evidence AND authority AND the bound receipt. */
export function oracleSuccessorVerdict(input: {
	readonly evidenceComplete: boolean
	readonly authority: boolean
	readonly digestMatches: boolean
	readonly scopeCovered: boolean
}): boolean {
	return input.evidenceComplete && input.authority && input.digestMatches && input.scopeCovered
}
