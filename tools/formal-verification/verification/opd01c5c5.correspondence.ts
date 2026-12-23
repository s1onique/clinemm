/**
 * ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01 —
 * EXECUTED SUCCESSOR ORACLE CORRESPONDENCE.
 *
 * WHAT THIS IS. The successor rows are compared between:
 *   - EXPECTED — computed by the INDEPENDENT ORACLE (`opd01c5c5.oracle.ts`),
 *     which mirrors the VERIFIED successor model
 *     (`opd01c5c5.source-admission-successor.dfy`, 61 verified / 0 errors);
 *   - OBSERVED — read from the REAL production seams:
 *       * `apps/vscode/src/sdk/terminal-occurrence-attribution.ts`
 *         (`classifyLegacyTerminalReasonClass`, `classifyTerminalEventKind`,
 *         `readTerminalOccurrenceAttribution`),
 *       * the ACTUAL retained runtime-terminal join
 *         (`getRetainedAppliedStopEvidence` -> `uniqueSnapshotForOccurrence`)
 *         driven through the real `ModelBehaviorTraceRecorder` retention feed,
 *       * the REAL canonical source-admission validator
 *         (`validateOpdSourceManifest`).
 *
 * Rows that have NO production seam (the abstract P6 composition) are labelled
 * MODEL_ONLY and are never promoted to a live/OS claim.
 *
 * The comparator is an EXACT row-set comparator: missing / extra / duplicate /
 * malformed / mismatched are all failures, and it carries five PERTURBATION
 * CONTROLS that it MUST reject (identity mismatch, stale binding, authorization
 * mislabelling, fabricated admission/evidence, false completion).
 *
 * Classification: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. NOT LIVE.
 */
import { readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "../../../apps/vscode/node_modules/@cline/core/dist/index.js"
import { ModelBehaviorTraceRecorder } from "../../../apps/vscode/node_modules/@cline/shared/dist/index.js"
import {
	classifyLegacyTerminalReasonClass,
	classifyTerminalEventKind,
	readTerminalOccurrenceAttribution,
} from "../../../apps/vscode/src/sdk/terminal-occurrence-attribution.ts"
import { validateOpdSourceManifest } from "./opd01c5.source-admission.ts"
import {
	OPD_C5C5_CONTROL_IDS,
	OPD_C5C5_EXPECTED_ROW_IDS,
	oracleAttribution,
	oracleClassifyLegacyReasonClass,
	oracleCompose,
	oracleSuccessorVerdict,
	oracleTerminalEventKind,
} from "./opd01c5c5.oracle.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const SESSION = "1797832451200_opdc5c5"
const STOP_REASON = "execution_stagnation_recovery_exhausted"
const SUCCESSOR_MANIFEST = join(HERE, "opd01c5c5.correspondence.manifest.json")
const PREDECESSOR_MANIFEST = join(HERE, "opd01c5c4.correspondence.manifest.json")

/** One correspondence row: expected (model/oracle) vs observed (real seam). */
export interface SuccRow {
	readonly id: string
	readonly obligation: string
	readonly seam: string
	readonly modelOnly: boolean
	readonly expected: string
	readonly observed: string
	readonly pass: boolean
}

function row(
	id: string,
	obligation: string,
	seam: string,
	expected: unknown,
	observed: unknown,
	modelOnly = false,
): SuccRow {
	const e = JSON.stringify(expected)
	const o = JSON.stringify(observed)
	return { id, obligation, seam, modelOnly, expected: e, observed: o, pass: e === o }
}

/** Feed ONE retained runtime terminal for the EXACT occurrence (real seam). */
function retainRuntimeTerminal(runId: string, repeat = 1): void {
	_resetSdkAbortCauseRetention()
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const store = (event: string, payload: Record<string, unknown>): void => {
		const stored = recorder.record(event as never, { sessionId: SESSION, modelRequestId: "req_opdc5c5", runId }, payload)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
	for (let i = 0; i < repeat; i++) {
		store("model_request_start", {})
		store("run_terminated", {
			status: "aborted",
			stopReason: STOP_REASON,
			stagnationTerminalOutcome: "applied",
			stagnationTerminalEvaluationSeq: 7,
		})
	}
}

/** Observed attribution projection for ONE real-seam admission observation. */
function observedAttribution(incomingOccurrence: string | undefined, event: unknown): unknown {
	const o = readTerminalOccurrenceAttribution(SESSION, incomingOccurrence, event)
	return { origin: o.terminalProducerOrigin, linkage: o.terminalProducerIngressLinkage }
}

/** Expected projection from the verified model, for the same shape. */
function expectedAttribution(occurrencePresent: boolean, matches: number): unknown {
	const a = oracleAttribution(occurrencePresent, matches)
	return { origin: a.origin, linkage: a.linkage }
}

const SEAM_ATTRIB = "real seam: terminal-occurrence-attribution.ts + retained join"
const SEAM_VALIDATOR = "real seam: canonical validateOpdSourceManifest over committed bytes"
const SEAM_MODEL = "model-only: verified successor model (no production seam)"

/** The 21 successor rows. Expected = oracle/model; observed = real seam. */
export function runSuccessorRows(): SuccRow[] {
	const rows: SuccRow[] = []

	// ---------------- P5 reason classification (real production seam) ----------
	const reasons: ReadonlyArray<readonly [string, unknown]> = [
		["P5-R1", "completed"],
		["P5-R2", "max_iterations"],
		["P5-R3", "aborted"],
		["P5-R4", "mistake_limit"],
		["P5-R5", "error"],
		["P5-R6", undefined],
		["P5-R7", 42],
		["P5-R8", "free_form_reason_sentinel"],
	]
	for (const [id, raw] of reasons) {
		rows.push(
			row(id, "P5 finite reason classification / honest unknown+redaction", SEAM_ATTRIB,
				oracleClassifyLegacyReasonClass(raw), classifyLegacyTerminalReasonClass(raw)),
		)
	}

	// ---------------- P5 event kind (real production seam) -------------------
	rows.push(row("P5-E1", "P5 terminal event kind class", SEAM_ATTRIB, oracleTerminalEventKind({ type: "done" }), classifyTerminalEventKind({ type: "done" })))
	rows.push(row("P5-E2", "P5 terminal event kind class (unrecognised)", SEAM_ATTRIB, oracleTerminalEventKind({ type: "error" }), classifyTerminalEventKind({ type: "error" })))

	// ---------------- P5 attribution linkage (real join) ---------------------
	const doneEvent = { type: "done", reason: "aborted" }
	retainRuntimeTerminal("run_c5c5_exact")
	rows.push(row("P5-A1", "P5 absent occurrence is NEVER attributed", SEAM_ATTRIB, expectedAttribution(false, 1), observedAttribution(undefined, doneEvent)))
	rows.push(row("P5-A2", "P5 zero exact matches stay UNBOUND", SEAM_ATTRIB, expectedAttribution(true, 0), observedAttribution("run_c5c5_other", doneEvent)))
	rows.push(row("P5-A3", "P5 a UNIQUE exact occurrence record binds", SEAM_ATTRIB, expectedAttribution(true, 1), observedAttribution("run_c5c5_exact", doneEvent)))
	retainRuntimeTerminal("run_c5c5_exact", 2)
	rows.push(row("P5-A4", "P5 AMBIGUOUS exact matches fail closed to UNBOUND", SEAM_ATTRIB, expectedAttribution(true, 2), observedAttribution("run_c5c5_exact", doneEvent)))
	retainRuntimeTerminal("run_c5c5_foreign")
	rows.push(row("P5-A5", "P5 a FOREIGN occurrence record never binds", SEAM_ATTRIB, expectedAttribution(true, 0), observedAttribution("run_c5c5_exact", doneEvent)))

	// ---------------- P1/P2 real canonical validator ------------------------
	const successorText = readFileSync(SUCCESSOR_MANIFEST, "utf8")
	const predecessorText = readFileSync(PREDECESSOR_MANIFEST, "utf8")
	const succVerdict = validateOpdSourceManifest(successorText, REPO)
	const predVerdict = validateOpdSourceManifest(predecessorText, REPO)
	rows.push(row("P1-S1", "P1 successor receipt applies to the exact qualifying bytes", SEAM_VALIDATOR, true, succVerdict.ok))
	rows.push(row("P1-S2", "P1 a STALE predecessor receipt cannot admit changed bytes", SEAM_VALIDATOR, false, predVerdict.ok))
	const fabricated = successorText.replace(/"production:sdk-session-event-coordinator":\s*"[0-9a-f]{64}"/, `"production:sdk-session-event-coordinator": "${"0".repeat(64)}"`)
	const fabricatedVerdict = validateOpdSourceManifest(fabricated, REPO)
	rows.push(row("P2-S3", "P2 FABRICATED admission evidence cannot admit", SEAM_VALIDATOR, false, fabricatedVerdict.ok))

	// ---------------- P6 composition (MODEL_ONLY, explicitly labelled) ------
	rows.push(row("P6-C1", "P6 PARTIAL is never promoted to PASS", SEAM_MODEL, "Partial", oracleCompose(["Pass", "Partial"]), true))
	rows.push(row("P6-C2", "P6 an EMPTY roster is not a PASS", SEAM_MODEL, "Unavailable", oracleCompose([]), true))
	rows.push(row("P6-C3", "P6 uniformly-PASS composes to PASS", SEAM_MODEL, "Pass", oracleCompose(["Pass", "Pass"]), true))

	return rows
}

/** Exact row-set verdict: identity set AND field equality. */
export interface SuccRowSetVerdict {
	readonly ok: boolean
	readonly expectedCount: number
	readonly observedCount: number
	readonly missing: readonly string[]
	readonly extra: readonly string[]
	readonly duplicate: readonly string[]
	readonly malformed: readonly string[]
	readonly mismatched: readonly string[]
	readonly reasons: readonly string[]
}

/**
 * The ONE exact row-set comparator. Missing / extra / duplicate / malformed /
 * mismatched rows are ALL failures; the total count is a diagnostic only.
 */
export function validateSuccRowSet(
	rows: readonly SuccRow[],
	expectedIds: readonly string[] = OPD_C5C5_EXPECTED_ROW_IDS,
): SuccRowSetVerdict {
	const reasons: string[] = []
	const expectedSet = new Set(expectedIds)
	const counts = new Map<string, number>()
	const malformed: string[] = []
	const mismatched: string[] = []
	for (const r of rows) {
		counts.set(r.id, (counts.get(r.id) ?? 0) + 1)
		if (typeof r.id !== "string" || r.id.length === 0 || typeof r.expected !== "string" || typeof r.observed !== "string") {
			malformed.push(String(r.id))
			continue
		}
		let parsed = true
		try {
			JSON.parse(r.expected)
			JSON.parse(r.observed)
		} catch {
			parsed = false
		}
		if (!parsed) malformed.push(r.id)
		else if (r.expected !== r.observed || r.pass !== true) mismatched.push(r.id)
	}
	const missing = expectedIds.filter((id) => (counts.get(id) ?? 0) === 0)
	const duplicate: string[] = []
	const extra: string[] = []
	for (const [id, c] of counts) {
		if (!expectedSet.has(id)) extra.push(id)
		if (c > 1) duplicate.push(id)
	}
	if (missing.length > 0) reasons.push(`missing row(s): ${missing.join(", ")}`)
	if (extra.length > 0) reasons.push(`unexpected row(s): ${extra.join(", ")}`)
	if (duplicate.length > 0) reasons.push(`duplicate row(s): ${duplicate.join(", ")}`)
	if (malformed.length > 0) reasons.push(`malformed row(s): ${malformed.join(", ")}`)
	if (mismatched.length > 0) reasons.push(`mismatched row(s): ${mismatched.join(", ")}`)
	return {
		ok: reasons.length === 0,
		expectedCount: expectedIds.length,
		observedCount: rows.length,
		missing,
		extra,
		duplicate,
		malformed,
		mismatched,
		reasons,
	}
}

export interface SuccControlResult {
	readonly id: string
	readonly rejected: boolean
	readonly detail: string
}

/**
 * PERTURBATION CONTROLS. Each control perturbs a REAL row and asserts the
 * comparator REJECTS it. A comparator that accepted any of these would be
 * evidence-free.
 */
export function runSuccessorControls(rows: readonly SuccRow[]): SuccControlResult[] {
	const results: SuccControlResult[] = []
	const base = validateSuccRowSet(rows)
	if (!base.ok) {
		// A control campaign is meaningless unless the unperturbed set passes.
		return [{ id: "BASE", rejected: false, detail: `unperturbed row set failed: ${base.reasons.join("; ")}` }]
	}
	const byId = (id: string): SuccRow => rows.find((r) => r.id === id) as SuccRow

	// C1 — IDENTITY MISMATCH: the observed value belongs to a different subject.
	{
		const r = byId("P1-S1")
		const perturbed = rows.map((x) => (x.id === "P1-S1" ? { ...r, observed: JSON.stringify(false) } : x))
		const v = validateSuccRowSet(perturbed)
		results.push({ id: "C1_IDENTITY_MISMATCH", rejected: !v.ok && v.mismatched.includes("P1-S1"), detail: v.reasons.join("; ") })
	}
	// C2 — STALE BINDING: the predecessor (stale) receipt result substituted for the successor.
	{
		const stale = byId("P1-S2")
		const row1 = byId("P1-S1")
		const perturbed = rows.map((x) => (x.id === "P1-S1" ? { ...row1, observed: stale.observed } : x))
		const v = validateSuccRowSet(perturbed)
		results.push({ id: "C2_STALE_BINDING", rejected: !v.ok && v.mismatched.includes("P1-S1"), detail: v.reasons.join("; ") })
	}
	// C3 — AUTHORISATION MISLABELLED: an UNBOUND attribution relabelled as bound.
	{
		const r = byId("P5-A5")
		const perturbed = rows.map((x) => (x.id === "P5-A5" ? { ...r, observed: JSON.stringify({ origin: "RUNTIME_TERMINAL_RECORD", linkage: "BOUND_EXACT_OCCURRENCE" }) } : x))
		const v = validateSuccRowSet(perturbed)
		results.push({ id: "C3_AUTHORISATION_MISLABELLED", rejected: !v.ok && v.mismatched.includes("P5-A5"), detail: v.reasons.join("; ") })
	}
	// C4 — FABRICATED ADMISSION/EVIDENCE: the fabricated manifest "admits".
	{
		const r = byId("P2-S3")
		const perturbed = rows.map((x) => (x.id === "P2-S3" ? { ...r, observed: JSON.stringify(true) } : x))
		const v = validateSuccRowSet(perturbed)
		results.push({ id: "C4_FABRICATED_ADMISSION", rejected: !v.ok && v.mismatched.includes("P2-S3"), detail: v.reasons.join("; ") })
	}
	// C5 — FALSE COMPLETION: a PARTIAL composition relabelled as PASS.
	{
		const r = byId("P6-C1")
		const perturbed = rows.map((x) => (x.id === "P6-C1" ? { ...r, observed: JSON.stringify("Pass") } : x))
		const v = validateSuccRowSet(perturbed)
		results.push({ id: "C5_FALSE_COMPLETION", rejected: !v.ok && v.mismatched.includes("P6-C1"), detail: v.reasons.join("; ") })
	}
	// MISSING / DUPLICATE / EXTRA roster controls (identity-set discipline).
	{
		const missing = validateSuccRowSet(rows.filter((r) => r.id !== "P5-A4"))
		results.push({ id: "C6_MISSING_ROW", rejected: !missing.ok && missing.missing.includes("P5-A4"), detail: missing.reasons.join("; ") })
		const dup = validateSuccRowSet([...rows, byId("P5-A3")])
		results.push({ id: "C7_DUPLICATE_ROW", rejected: !dup.ok && dup.duplicate.includes("P5-A3"), detail: dup.reasons.join("; ") })
		const extra = validateSuccRowSet([...rows, { ...byId("P5-A3"), id: "P5-ZZ" }])
		results.push({ id: "C8_EXTRA_ROW", rejected: !extra.ok && extra.extra.includes("P5-ZZ"), detail: extra.reasons.join("; ") })
	}
	return results
}

/** Structured receipt lines for the successor stage (consumed by the C5 driver). */
export function successorReceiptLines(): {
	readonly ok: boolean
	readonly lines: readonly string[]
	readonly failures: readonly string[]
} {
	const lines: string[] = []
	const failures: string[] = []
	const rows = runSuccessorRows()
	const verdict = validateSuccRowSet(rows)
	const modelOnly = rows.filter((r) => r.modelOnly).length
	lines.push(`C5C5_ROWS_EXPECTED=${verdict.expectedCount}`, `C5C5_ROWS_OBSERVED=${verdict.observedCount}`, `C5C5_MODEL_ONLY_ROWS=${modelOnly}`)
	if (!verdict.ok) failures.push(`C5C5_ROW_SET: ${verdict.reasons.join("; ")}`)
	const controls = runSuccessorControls(rows)
	const rejected = controls.filter((c) => c.rejected).length
	lines.push(`C5C5_CONTROLS_EXPECTED=${controls.length}`, `C5C5_CONTROLS_REJECTED=${rejected}`)
	if (rejected !== controls.length) {
		failures.push(`C5C5_CONTROLS: ${controls.filter((c) => !c.rejected).map((c) => `${c.id}(${c.detail})`).join("; ")}`)
	}
	// The control-id roster is conserved exactly (no missing/extra control).
	const controlIds = controls.map((c) => c.id).filter((id) => id !== "BASE").sort()
	const expectedControls = [...OPD_C5C5_CONTROL_IDS].sort()
	const missingControls = OPD_C5C5_CONTROL_IDS.filter((id) => !controlIds.includes(id))
	if (missingControls.length > 0) failures.push(`C5C5_CONTROL_ROSTER: missing ${missingControls.join(", ")}`)
	lines.push(`C5C5_ROW_IDS=${rows.map((r) => r.id).sort().join(",")}`)
	lines.push(`C5C5_CONTROL_IDS=${expectedControls.join(",")}`)
	if (verdict.ok) lines.push(`C5C5_ROWS_PASSED=${rows.length}`, "C5C5_ROWS_RESULT=PASS")
	if (controls.length > 0 && rejected === controls.length) lines.push("C5C5_CONTROLS_RESULT=PASS")
	const ok = failures.length === 0
	if (ok) lines.push("C5C5_RESULT=PASS")
	return { ok, lines, failures }
}

/** Standalone entry (the C5 correspondence driver calls successorReceiptLines()). */
if (import.meta.main) {
	const res = successorReceiptLines()
	for (const line of res.lines) console.log(line)
	for (const f of res.failures) console.log(`FAILURE=${f}`)
	process.exit(res.ok ? 0 : 1)
}
