/**
 * ACT-CLINEMM-OPD-02-C7 W1a — CONSERVED ROSTER ROUTE + CLAIMED-FIELD INVENTORY.
 *
 * WHAT THIS ADDS
 * --------------
 * The C7 semantic gate (`opd02c7.semantic-oracle.ts`) closes the QD2 field
 * gaps. This module CONSERVES everything the frozen predecessors already
 * carried, through the SAME C7 entry, and records it per family so no
 * denominator can be inflated or silently reduced:
 *
 *   family                 required  what it is
 *   C7-semantic            12        the new exact model-derived rows
 *   C4-additive            25        the frozen 25 C4 additive IDs (verbatim)
 *   C6-length              3         the 3 model length self-consistency rows
 *   C4-strict-readback     19        the 19 strict actual readback obligations
 *   C1C2-baseline-policy   56        the conserved 56-row policy baseline
 *   C1C2-baseline-fields   137       70 diagnosis + 25 detail + 42 input-identity
 *
 * It ALSO emits the CLAIMED-FIELD INVENTORY: for every claimed semantic row,
 * the actual expected source, the actual receiver field and the relation — or
 * an explicit DIAGNOSTIC_ONLY verdict with the reason. A value that is not
 * consumed is never counted as compared.
 *
 * Nothing frozen is edited; every frozen module is IMPORTED.
 */
import { createHash } from "node:crypto"
import {
	EXPECTED_ROW_COUNT,
	admitC2,
	compareRowsC2,
	invokeTrustedInvocation,
	observeDetail as observeDetailC2,
	parseOracleRowsC2,
	postCompareReverify,
} from "./opd02c2.compiled-correspondence.ts"
import { observeDetailStrict, strictDetailQualifies } from "./opd02c4.strict-correspondence.ts"
import {
	ADDITIVE_ROSTER_C6,
	FROZEN_ROSTER_SHA256_C6,
	ROSTER_C6,
	rosterDigestC6,
} from "./opd02c6.frozen-roster.ts"
import { RUNTIME_INTERRUPTION_WRITER } from "../../../apps/vscode/src/shared/pause-reason.ts"

const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex")
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))
const RT = RUNTIME_INTERRUPTION_WRITER

/** The frozen 25 C4 additive IDs, verbatim (the required roster guard). */
export const REQUIRED_ADDITIVE_IDS_C7: readonly string[] = [
	"C4-01-retained-readback-exact-w426",
	"C4-02-readback-not-elided-w426",
	"C4-03-committed-detail-exact-w426",
	"C4-04-committed-occurrence-exact-w426",
	"C4-05-detail-w425-exact",
	"C4-06-detail-w427-exact",
	"C4-07-three-distinct-controlplane-details",
	"C4-08-selected-is-committed",
	"C4-09-selected-seq-is-commit",
	"C4-10-selected-detail-exact",
	"C4-11-selected-occurrence-exact",
	"C4-12-mismatch-fault-typed",
	"C4-13-mismatch-no-borrowed-detail",
	"C4-14-mismatch-no-borrowed-occurrence",
	"C4-15-mismatch-seq-is-selected",
	"C4-16-mismatch-label",
	"C4-17-matched-label-not-generic",
	"C4-18-w416-reconnaissance-label",
	"C4-19-w415-label-distinct",
	"C4-20-w415-detail-distinct",
	"C4-21-overlong-nonmember-elided",
	"C4-22-elided-no-detail",
	"C4-23-boundary-64-survives",
	"C4-24-boundary-65-elides",
	"C4-25-forbidden-key-redacted",
]

/** The 3 model length self-consistency rows the frozen C6 gate emits. */
export const REQUIRED_LENGTH_IDS_C7: readonly string[] = [
	"C6-MODEL-LEN-W425",
	"C6-MODEL-LEN-W426",
	"C6-MODEL-LEN-W427",
]

export interface C7FamilyRecord {
	readonly family: string
	readonly required: number
	readonly executed: number
	readonly compared: number
	readonly passed: number
	readonly mismatches: number
	readonly refusals: number
	readonly substitutions: number
}

export type C7ClaimVerdict = "CONSUMED_EXACT" | "CONSUMED_RELATION" | "DIAGNOSTIC_ONLY"

/**
 * THE CLAIMED-FIELD INVENTORY. Every row this C7 route claims to compare is
 * listed with the ACTUAL expected source, the ACTUAL receiver field and the
 * relation, or an explicit DIAGNOSTIC_ONLY verdict with the reason. Nothing is
 * counted as compared unless it is CONSUMED_*.
 */
export interface C7Claim {
	readonly id: string
	readonly expectedSource: string
	readonly receiverField: string
	readonly verdict: C7ClaimVerdict
	readonly reason?: string
}

export const C7_CLAIMED_FIELDS: readonly C7Claim[] = [
	{ id: "C7-01-w415-committed-cause-exact", expectedSource: "C6T_W415_DIAGNOSIS->CAUSE_CODE_BY_MODEL_CAUSE", receiverField: "state.pauseReason.diagnosis.cause", verdict: "CONSUMED_EXACT" },
	{ id: "C7-02-w416-committed-cause-exact", expectedSource: "C6T_W416_DIAGNOSIS->CAUSE_CODE_BY_MODEL_CAUSE", receiverField: "state.pauseReason.diagnosis.cause", verdict: "CONSUMED_EXACT" },
	{ id: "C7-03-w415-committed-detail-exact", expectedSource: "C6T_W415_DETAIL->DETAIL_CODE_BY_MODEL_DETAIL", receiverField: "state.pauseReason.detail.stopReasonCode", verdict: "CONSUMED_EXACT" },
	{ id: "C7-04-w416-committed-detail-exact", expectedSource: "C6T_W416_DETAIL->DETAIL_CODE_BY_MODEL_DETAIL", receiverField: "state.pauseReason.detail.stopReasonCode", verdict: "CONSUMED_EXACT" },
	{ id: "C7-05-w415-selected-label-exact", expectedSource: "C6T_W415_DETAIL->LABEL_BY_MODEL_DETAIL", receiverField: "pauseReasonPresentation(selected).label", verdict: "CONSUMED_EXACT" },
	{ id: "C7-06-w416-selected-label-exact", expectedSource: "C6T_W416_DETAIL->LABEL_BY_MODEL_DETAIL", receiverField: "pauseReasonPresentation(selected).label", verdict: "CONSUMED_EXACT" },
	{ id: "C7-07-w415-presentation-detail-presence", expectedSource: "C6T_W415_DETAIL->PRESENTATION_DETAIL_PRESENCE_BY_MODEL_DETAIL", receiverField: "pauseReasonPresentation(selected).detail presence", verdict: "CONSUMED_RELATION" },
	{ id: "C7-08-w416-presentation-detail-presence", expectedSource: "C6T_W416_DETAIL->PRESENTATION_DETAIL_PRESENCE_BY_MODEL_DETAIL", receiverField: "pauseReasonPresentation(selected).detail presence", verdict: "CONSUMED_RELATION" },
	{ id: "C7-09-matched-publication-cause-exact", expectedSource: "C6T_P5_MATCH->CAUSE_CODE_BY_MODEL_CAUSE", receiverField: "state.pauseReason.diagnosis.cause (operator-interruption writer)", verdict: "CONSUMED_EXACT" },
	{ id: "C7-10-matched-publication-kind-exact", expectedSource: "C6T_P5_MATCH constructor", receiverField: "state.pauseReason.diagnosis.kind", verdict: "CONSUMED_EXACT" },
	{ id: "C7-11-alien-selection-fault-exact", expectedSource: "C6T_P5_MISMATCH->FAULT_CODE_BY_MODEL_FAULT", receiverField: "alienSelection.diagnosis.fault", verdict: "CONSUMED_EXACT" },
	{ id: "C7-12-w415-w416-committed-detail-distinct-additional", expectedSource: "C6T_W415_DETAIL vs C6T_W416_DETAIL", receiverField: "committed detail distinctness", verdict: "CONSUMED_RELATION" },
	{ id: "C7-W01-wrapper-retained-token-exact", expectedSource: "FROZEN_TYPED_STIMULUS_ROSTER:W4-15", receiverField: "buildPauseAuthorityFacts.evidence.stopReason", verdict: "CONSUMED_EXACT" },
	{ id: "C7-W02-wrapper-record-stream-present", expectedSource: "MODEL_EMISSION_BOUNDARY_THREE_EVENTS", receiverField: "getModelBehaviorTraceRecords().length", verdict: "CONSUMED_RELATION" },
	{ id: "C7-W03-publication-source-occurrence-exact", expectedSource: "ACTUAL_EMISSION_BOUNDARY_RUN_ID", receiverField: "committedPublication.sourceOccurrence", verdict: "CONSUMED_EXACT" },
	{ id: "C7-W04-selection-at-own-identity-is-commit", expectedSource: "COMMITTED_PUBLICATION_IDENTITY", receiverField: "selection(committed.seq) identity", verdict: "CONSUMED_RELATION" },
	{ id: "C7-W05-selected-detail-exact", expectedSource: "FROZEN_TYPED_STIMULUS_ROSTER:W4-15", receiverField: "selectedPublication.detail.stopReasonCode", verdict: "CONSUMED_EXACT" },
	{ id: "C7-W06-alien-selection-typed-fault-kind", expectedSource: "C6T_P5_MISMATCH constructor", receiverField: "alienSelection.diagnosis.kind", verdict: "CONSUMED_EXACT" },
	{ id: "C7-W07-alien-selection-no-borrowed-detail", expectedSource: "MODEL_T_C4_5_SelectedCannotBorrow", receiverField: "alienSelection.detail presence", verdict: "CONSUMED_RELATION" },
	{ id: "C7-W08-alien-selection-no-borrowed-occurrence", expectedSource: "MODEL_T_C4_5_SelectedCannotBorrow", receiverField: "alienSelection.sourceOccurrence presence", verdict: "CONSUMED_RELATION" },
	{ id: "C7-W09-model-detail-maps-to-admitted-token", expectedSource: "C6T_W415_DETAIL->DETAIL_CODE_BY_MODEL_DETAIL", receiverField: "committedPublication.detail.stopReasonCode", verdict: "CONSUMED_EXACT" },
	// ── explicitly DIAGNOSTIC_ONLY: reported, NEVER counted as compared.
	{ id: "C6T_P5_MATCH.presence_includes_Caused", expectedSource: "n/a", receiverField: "n/a", verdict: "DIAGNOSTIC_ONLY", reason: "the frozen C6 substring presence test that QD2-C7-B defeated; it is reported for provenance and its verdict is NOT consumed by C7 (C7-09/C7-10 consume the exact constructor instead)" },
	{ id: "C6T_W415_DETAIL.unconsumed_in_C6", expectedSource: "n/a", receiverField: "n/a", verdict: "DIAGNOSTIC_ONLY", reason: "frozen C6 never read C6T_W415_DETAIL as an exact value; it is now consumed by C7-03/C7-05/C7-07/C7-09 and never counted twice" },
]

function isDetailRequiredC7(row: (typeof ROSTER_C6)[number]): boolean {
	if (row.writerId !== RT || row.evidence.state !== "unique") return false
	const ev = row.evidence as {
		terminalStatus?: string
		terminalOutcome?: string
		abortOrigin?: string
		stopAuthority?: string
		stopReason?: string
	}
	return (
		ev.terminalStatus === "aborted" &&
		ev.terminalOutcome === "applied" &&
		ev.abortOrigin === "runtime_controlled_stop" &&
		typeof ev.stopAuthority === "string" &&
		typeof ev.stopReason === "string"
	)
}

export interface C7ConservedResult {
	readonly families: readonly C7FamilyRecord[]
	readonly failures: readonly string[]
}

/** The conserved 19 strict readback obligations, routed through C7. */
export function c7StrictGate(): C7FamilyRecord & { readonly failures: readonly string[] } {
	const failures: string[] = []
	const digest = rosterDigestC6()
	line(`c7_strict_roster_digest=${digest}`)
	line(`c7_strict_frozen_roster_digest=${FROZEN_ROSTER_SHA256_C6}`)
	if (digest !== FROZEN_ROSTER_SHA256_C6) {
		failures.push(`ROSTER_DIGEST_MISMATCH:${digest}!=${FROZEN_ROSTER_SHA256_C6}`)
	}
	line(`c7_roster_rows=${ROSTER_C6.length} c7_additive_rows=${ADDITIVE_ROSTER_C6.length}`)

	let required = 0
	let observed = 0
	let refused = 0
	let substituted = 0
	for (const row of ROSTER_C6) {
		if (!isDetailRequiredC7(row)) continue
		required += 1
		const strict = observeDetailStrict(row as never)
		const verdict = strictDetailQualifies(strict)
		if (strict.status !== "OBSERVED") {
			refused += 1
			failures.push(`STRICT_DETAIL_REFUSED:${row.id}:${strict.refusal ?? "UNNAMED"}`)
		} else if (!verdict.ok) {
			refused += 1
			failures.push(`STRICT_DETAIL_NOT_QUALIFYING:${row.id}:${verdict.reason}`)
		} else {
			observed += 1
		}
		const incumbent = observeDetailC2(row as never)
		if (incumbent.source.startsWith("CLASSIFIER_PROJECTION:")) {
			substituted += 1
			failures.push(
				`INCUMBENT_SUBSTITUTED_CLASSIFIER_FOR_REQUIRED_DETAIL:${row.id}:${incumbent.source}`,
			)
		}
	}
	if (required !== 19) failures.push(`STRICT_REQUIRED:${required}!=19`)
	if (observed !== 19) failures.push(`STRICT_OBSERVED:${observed}!=19`)
	if (refused !== 0) failures.push(`STRICT_REFUSED:${refused}!=0`)
	if (substituted !== 0) failures.push(`STRICT_SUBSTITUTED:${substituted}!=0`)
	line(`c7_strict required=${required} observed=${observed} refused=${refused} substituted=${substituted}`)
	return {
		family: "C4-strict-readback",
		required,
		executed: required,
		compared: required,
		passed: observed,
		mismatches: required - observed,
		refusals: refused,
		substitutions: substituted,
		failures,
	}
}

/** The conserved 56-row / 137-comparison C1/C2 policy baseline, routed via C7. */
export function c7ConservedBaseline(): C7FamilyRecord & { readonly failures: readonly string[] } {
	const failures: string[] = []
	const inv = invokeTrustedInvocation()
	line(`c7_baseline_subject_head=${inv.receipt.subjectHead} c7_baseline_subject_tree=${inv.receipt.subjectTree}`)
	line(`c7_baseline_model_sha256=${inv.receipt.modelSha256}`)
	line(`c7_baseline_artifact_sha256=${inv.receipt.artifactSha256} c7_baseline_roster_count=${inv.receipt.rosterCount}`)
	const admissionFailures = admitC2(inv)
	line(`c7_baseline_admission_failures=${admissionFailures.length}`)
	for (const f of admissionFailures) failures.push(`BASELINE_ADMISSION:${f}`)

	const parsed = parseOracleRowsC2(inv.rawStdout)
	if (!parsed.ok) {
		failures.push(`BASELINE_ORACLE_PARSE:${parsed.reason}`)
		return {
			family: "C1C2-baseline-policy",
			required: EXPECTED_ROW_COUNT,
			executed: 0,
			compared: 0,
			passed: 0,
			mismatches: EXPECTED_ROW_COUNT,
			refusals: 1,
			substitutions: 0,
			failures,
		}
	}
	const comparison = compareRowsC2(parsed.rows)
	const t = comparison.total as unknown as Record<string, number>
	const fieldsCompared =
		(t.diagnosisFieldsCompared ?? 0) + (t.detailFieldsCompared ?? 0) + (t.inputKeyFieldsCompared ?? 0)
	const fieldsPassed =
		(t.diagnosisFieldsPassed ?? 0) + (t.detailFieldsPassed ?? 0) + (t.inputKeyFieldsPassed ?? 0)
	line(
		`C7_BASELINE_TOTAL rows required=${t.required} executed=${t.executed} compared=${t.compared} passed=${t.passed} diag=${t.diagnosisFieldsPassed}/${t.diagnosisFieldsCompared} detail=${t.detailFieldsPassed}/${t.detailFieldsCompared} inputKey=${t.inputKeyFieldsPassed}/${t.inputKeyFieldsCompared} mismatches=${comparison.mismatches.length}`,
	)
	line(`C7_BASELINE_FIELDS compared=${fieldsCompared} passed=${fieldsPassed}`)
	for (const m of comparison.mismatches) failures.push(`BASELINE_MISMATCH:${m.id}:${m.field}`)
	for (const r of comparison.refusalReasons ?? []) failures.push(`BASELINE_COMPARE_REFUSAL:${r}`)
	if (t.required !== EXPECTED_ROW_COUNT) failures.push(`BASELINE_REQUIRED:${t.required}!=${EXPECTED_ROW_COUNT}`)
	if (t.compared !== t.required) failures.push(`BASELINE_COMPARED:${t.compared}!=${t.required}`)
	if (t.passed !== t.required) failures.push(`BASELINE_PASSED:${t.passed}!=${t.required}`)
	if (fieldsCompared !== 137) failures.push(`BASELINE_FIELDS:${fieldsCompared}!=137`)
	const post = postCompareReverify(inv)
	line(`c7_baseline_post_compare_failures=${post.length}`)
	for (const p of post) failures.push(`BASELINE_POST:${p}`)
	return {
		family: "C1C2-baseline-policy",
		required: EXPECTED_ROW_COUNT,
		executed: t.executed ?? 0,
		compared: t.compared ?? 0,
		passed: t.passed ?? 0,
		mismatches: comparison.mismatches.length,
		refusals: (comparison.refusalReasons ?? []).length,
		substitutions: 0,
		failures,
	}
}

/** The additive + length family from the frozen C6 gate, with roster guards. */
export function c7AdditiveFamily(rows: readonly { id: string; bound: boolean; expected: string; observed: string }[]): C7FamilyRecord & { readonly failures: readonly string[] } {
	const failures: string[] = []
	const additive = rows.filter((r) => r.id.startsWith("C4-"))
	const lengths = rows.filter((r) => r.id.startsWith("C6-MODEL-LEN-"))
	const missing = REQUIRED_ADDITIVE_IDS_C7.filter((id) => !additive.some((r) => r.id === id))
	const extra = additive.map((r) => r.id).filter((id) => !REQUIRED_ADDITIVE_IDS_C7.includes(id))
	const missingLen = REQUIRED_LENGTH_IDS_C7.filter((id) => !lengths.some((r) => r.id === id))
	for (const id of missing) failures.push(`ADDITIVE_MISSING:${id}`)
	for (const id of extra) failures.push(`ADDITIVE_EXTRA:${id}`)
	for (const id of missingLen) failures.push(`LENGTH_MISSING:${id}`)
	const passedAdd = additive.filter((r) => r.bound && r.expected === r.observed).length
	const passedLen = lengths.filter((r) => r.bound && r.expected === r.observed).length
	for (const r of additive) {
		if (!r.bound) failures.push(`ROW_PENDING:${r.id}`)
		else if (r.expected !== r.observed) failures.push(`C6_ROW:${r.id}:expected=${r.expected}:observed=${r.observed}`)
	}
	for (const r of lengths) {
		if (!r.bound) failures.push(`ROW_PENDING:${r.id}`)
		else if (r.expected !== r.observed) failures.push(`C6_LEN_ROW:${r.id}:expected=${r.expected}:observed=${r.observed}`)
	}
	return {
		family: "C4-additive+C6-length",
		required: REQUIRED_ADDITIVE_IDS_C7.length + REQUIRED_LENGTH_IDS_C7.length,
		executed: additive.length + lengths.length,
		compared: additive.length + lengths.length,
		passed: passedAdd + passedLen,
		mismatches: additive.length + lengths.length - passedAdd - passedLen,
		refusals: 0,
		substitutions: 0,
		failures,
	}
}

/**
 * Assert the CLAIMED-FIELD INVENTORY against the rows actually emitted: a
 * claim whose id is not emitted is a FAILURE (an unearned claim), and an
 * emitted row with no claim is also a FAILURE (an uncounted comparison).
 */
export function c7InventoryGuard(emittedIds: readonly string[]): readonly string[] {
	const failures: string[] = []
	const claimed = C7_CLAIMED_FIELDS.filter((c) => c.verdict !== "DIAGNOSTIC_ONLY").map((c) => c.id)
	const diagnostic = C7_CLAIMED_FIELDS.filter((c) => c.verdict === "DIAGNOSTIC_ONLY").map((c) => c.id)
	for (const id of claimed) if (!emittedIds.includes(id)) failures.push(`CLAIM_NOT_EMITTED:${id}`)
	for (const id of emittedIds) {
		if (!claimed.includes(id)) failures.push(`EMITTED_ROW_UNCLAIMED:${id}`)
	}
	for (const id of diagnostic) {
		if (emittedIds.includes(id)) failures.push(`DIAGNOSTIC_ROW_COUNTED_AS_COMPARED:${id}`)
	}
	const comparedClaims = C7_CLAIMED_FIELDS.filter((c) => c.verdict !== "DIAGNOSTIC_ONLY")
	line(
		`C7_INVENTORY claims=${C7_CLAIMED_FIELDS.length} consumed_exact=${comparedClaims.filter((c) => c.verdict === "CONSUMED_EXACT").length} consumed_relation=${comparedClaims.filter((c) => c.verdict === "CONSUMED_RELATION").length} diagnostic_only=${diagnostic.length}`,
	)
	return failures
}

export function reportFamilies(families: readonly C7FamilyRecord[]): readonly string[] {
	const failures: string[] = []
	for (const f of families) {
		line(
			`C7_FAMILY name=${f.family} required=${f.required} executed=${f.executed} compared=${f.compared} passed=${f.passed} mismatches=${f.mismatches} refusals=${f.refusals} substitutions=${f.substitutions}`,
		)
		if (f.required !== f.compared) failures.push(`FAMILY_COMPARED:${f.family}:${f.compared}!=${f.required}`)
		if (f.passed !== f.required) failures.push(`FAMILY_PASSED:${f.family}:${f.passed}!=${f.required}`)
		if (f.mismatches !== 0) failures.push(`FAMILY_MISMATCHES:${f.family}:${f.mismatches}`)
		if (f.refusals !== 0) failures.push(`FAMILY_REFUSALS:${f.family}:${f.refusals}`)
		if (f.substitutions !== 0) failures.push(`FAMILY_SUBSTITUTIONS:${f.family}:${f.substitutions}`)
	}
	return failures
}

export { sha256 }
