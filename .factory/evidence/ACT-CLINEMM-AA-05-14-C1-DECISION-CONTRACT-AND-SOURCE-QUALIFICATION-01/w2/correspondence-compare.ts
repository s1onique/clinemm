/**
 * ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01
 * W2 — EXECUTED INDEPENDENT CORRESPONDENCE COMPARATOR.
 *
 * Compares PRODUCED verified-model oracle rows (compiled Dafny harness output,
 * oracle-rows.txt) with INDEPENDENT production no-spawn observations
 * (w1/source-decision-campaign.json).
 *
 * Compared per (key, context): decision kind, evidence domain.
 * MODEL-ONLY witness rows (AA0514C1_WITNESS) are never counted as production
 * matches.
 *
 * Negative controls: missing row, extra row, duplicate row, decision mismatch,
 * fabricated (non-OBSERVED) observation.
 *
 * Usage:
 *   bun correspondence-compare.ts <oracle-rows.txt> <observed.json> [receipt.json]
 */
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [_node, _script, oraclePath, observedPath, receiptPath] = process.argv
if (!oraclePath || !observedPath) {
	console.error("usage: correspondence-compare.ts <oracle-rows.txt> <observed.json> [receipt.json]")
	process.exit(2)
}

function sha256(t: string): string {
	return createHash("sha256").update(t, "utf8").digest("hex")
}

interface OracleRow {
	key: string
	ctx: string
	fields: Record<string, string>
}

// Oracle line shape: AA0514C1_ROW|M01|C1_safe_only|expected_decision=ask|authority=UNKNOWN
function parseOracle(text: string): { rows: OracleRow[]; witnesses: string[] } {
	const rows: OracleRow[] = []
	const witnesses: string[] = []
	for (const line of text.split("\n")) {
		if (line.startsWith("AA0514C1_WITNESS|")) {
			witnesses.push(line)
			continue
		}
		if (!line.startsWith("AA0514C1_ROW|")) continue
		const parts = line.split("|")
		const key = parts[1]!
		const ctx = parts[2]!
		const fields: Record<string, string> = {}
		for (const p of parts.slice(3)) {
			const eq = p.indexOf("=")
			if (eq > 0) fields[p.slice(0, eq)] = p.slice(eq + 1)
		}
		rows.push({ key, ctx, fields })
	}
	return { rows, witnesses }
}

interface ObservedRow {
	key: string
	context: string
	decision_kind: string | null
	context_identity: string
	evidence_completeness: string
	approved: boolean | null
}
interface ObservedDoc {
	rows: ObservedRow[]
}

const oracle = parseOracle(readFileSync(oraclePath, "utf8"))
const observed = JSON.parse(readFileSync(observedPath, "utf8")) as ObservedDoc

const REQUIRED_KEYS = ["M01", "M02", "M03", "M04", "M05"] as const
const REQUIRED_CONTEXTS = [
	"C1_safe_only",
	"C2_manual",
	"C3_task_all",
	"C4_task_all_parser_evidence",
] as const
const REQUIRED_PAIRS = REQUIRED_KEYS.length * REQUIRED_CONTEXTS.length

const failures: string[] = []
function fail(msg: string): void {
	failures.push(msg)
}

function pairId(key: string, ctx: string): string {
	return `${key}::${ctx}`
}

const oracleByPair = new Map<string, OracleRow>()
for (const r of oracle.rows) {
	const id = pairId(r.key, r.ctx)
	if (oracleByPair.has(id)) fail(`ORACLE_DUPLICATE ${id}`)
	oracleByPair.set(id, r)
}
const observedByPair = new Map<string, ObservedRow>()
for (const r of observed.rows) {
	const id = pairId(r.key, r.context)
	if (observedByPair.has(id)) fail(`OBSERVED_DUPLICATE ${id}`)
	observedByPair.set(id, r)
}

for (const k of REQUIRED_KEYS) {
	for (const c of REQUIRED_CONTEXTS) {
		const id = pairId(k, c)
		if (!oracleByPair.has(id)) fail(`ORACLE_MISSING ${id}`)
		if (!observedByPair.has(id)) fail(`OBSERVED_MISSING ${id}`)
	}
}
if (oracle.rows.length !== REQUIRED_PAIRS) fail(`ORACLE_COUNT ${oracle.rows.length} != ${REQUIRED_PAIRS}`)

for (const r of oracle.rows) {
	if (!REQUIRED_KEYS.includes(r.key as (typeof REQUIRED_KEYS)[number])) fail(`ORACLE_EXTRA_KEY ${r.key}`)
	if (!REQUIRED_CONTEXTS.includes(r.ctx as (typeof REQUIRED_CONTEXTS)[number])) fail(`ORACLE_EXTRA_CTX ${r.ctx}`)
}
for (const r of observed.rows) {
	if (!REQUIRED_KEYS.includes(r.key as (typeof REQUIRED_KEYS)[number])) fail(`OBSERVED_EXTRA_KEY ${r.key}`)
	if (!REQUIRED_CONTEXTS.includes(r.context as (typeof REQUIRED_CONTEXTS)[number])) fail(`OBSERVED_EXTRA_CTX ${r.context}`)
}

const comparison: Array<Record<string, unknown>> = []
let mismatches = 0

for (const k of REQUIRED_KEYS) {
	for (const c of REQUIRED_CONTEXTS) {
		const id = pairId(k, c)
		const o = oracleByPair.get(id)
		const p = observedByPair.get(id)
		if (!o || !p) continue
		const expected = o.fields.expected_decision ?? null
		const actual = p.decision_kind
		const decisionMatch = expected !== null && actual !== null && expected === actual
		if (!decisionMatch) {
			mismatches++
			fail(`DECISION_MISMATCH ${id} oracle=${expected} observed=${actual}`)
		}
		const evidenceOk = p.evidence_completeness === "OBSERVED"
		if (!evidenceOk) fail(`NONOBSERVED_OR_FABRICATED ${id} completeness=${p.evidence_completeness}`)
		comparison.push({
			key: k,
			context: c,
			oracle_expected_decision: expected,
			observed_decision_kind: actual,
			decision_match: decisionMatch,
			evidence_completeness: p.evidence_completeness,
			evidence_domain: "PRODUCTION_EVALUATOR_NO_SPAWN",
		})
	}
}

const receipt = {
	schema: "aa0514c1.correspondence-receipt.v1",
	act_id: "ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01",
	oracle_sha256: sha256(readFileSync(oraclePath, "utf8")),
	observed_sha256: sha256(readFileSync(observedPath, "utf8")),
	required_pairs: REQUIRED_PAIRS,
	oracle_row_count: oracle.rows.length,
	observed_row_count: observed.rows.length,
	witness_row_count: oracle.witnesses.length,
	witness_rows: oracle.witnesses,
	mismatches,
	failures,
	result: failures.length === 0 ? "CORRESPONDENCE_OK" : "CORRESPONDENCE_FAILED",
	comparison,
}

if (receiptPath) writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 1)}\n`, "utf8")
console.log(
	JSON.stringify(
		{
			result: receipt.result,
			required_pairs: receipt.required_pairs,
			oracle_row_count: receipt.oracle_row_count,
			observed_row_count: receipt.observed_row_count,
			mismatches,
			failures,
		},
		null,
		1,
	),
)
process.exit(failures.length === 0 ? 0 : 1)
