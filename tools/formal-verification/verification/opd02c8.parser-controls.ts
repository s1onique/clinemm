/**
 * ACT-CLINEMM-OPD-02-C8 W1 — PARSER-LEVEL GAP CONTROLS.
 *
 * Closes the remaining clauses of the W1 acceptance condition that the five
 * earlier corpora did not exercise, all against the REAL frozen C2 policy
 * parser (`parseOracleRowsC2`) and the REAL admission (`admitC2`):
 *
 *  A  OUT-OF-ORDER rows: swapping two frozen row ids must be refused
 *     (ORACLE_IDS_NOT_EXACT_ORDER), never silently re-sorted.
 *  B  MALFORMED row: dropping a tab field / an empty field must be refused
 *     (ORACLE_MALFORMED_ROW_LINE / ORACLE_EMPTY_FIELD).
 *  C  RAW-VS-PARSED COHERENT REHASH: a row whose detail is changed AND whose
 *     raw is re-hashed coherently (matching recomputed artifact digest) must
 *     still be refused by admission — a coherent rehash cannot bless drift.
 *
 * Isolated, NONQUALIFYING control. Issues no receipt.
 */
import { createHash } from "node:crypto"
import { admitC2, invokeTrustedInvocation, parseOracleRowsC2 } from "./opd02c2.compiled-correspondence.ts"

let failures = 0
let controls = 0
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))
const ok = (cond: boolean, label: string, detail: string): void => {
	controls += 1
	if (!cond) {
		failures += 1
		console.error(`C8_PARSER_FAIL ${label} ${detail}`)
		return
	}
	line(`c8_parser_control PASS ${label} ${detail}`)
}

const inv = invokeTrustedInvocation()
const admission = admitC2(inv)
ok(admission.length === 0, "baseline_admission_clean", `failures=${admission.length}`)
const raw = inv.rawStdout
const base = parseOracleRowsC2(raw)
if (!base.ok) {
	console.error(`C8_PARSER_FAIL base_parse ${base.reason}`)
	process.exit(1)
}
ok(base.rows.length === 56, "baseline_parse_56", `rows=${base.rows.length}`)

/** Swap two ROW lines (first and second) in the real raw. */
function swapTwoRowLines(src: string): string {
	const lines = src.split("\n")
	const idx: number[] = []
	for (let i = 0; i < lines.length; i += 1) if (lines[i]!.startsWith("ROW\t")) idx.push(i)
	if (idx.length < 2) throw new Error("ROW_LINES_ABSENT")
	const a = idx[0]!
	const b = idx[1]!
	const tmp = lines[a]!
	lines[a] = lines[b]!
	lines[b] = tmp
	return lines.join("\n")
}

/** Drop the last tab-separated field from the FIRST row line. */
function dropLastField(src: string): string {
	const lines = src.split("\n")
	for (let i = 0; i < lines.length; i += 1) {
		const l = lines[i]!
		if (!l.startsWith("ROW\t")) continue
		const parts = l.slice(4).split("\t")
		parts.pop()
		lines[i] = `ROW\t${parts.join("\t")}`
		return lines.join("\n")
	}
	throw new Error("ROW_LINE_ABSENT")
}

// ── A. OUT-OF-ORDER rows must be REFUSED (never silently re-sorted) ────────
const swapped = swapTwoRowLines(raw)
const swappedParse = parseOracleRowsC2(swapped)
ok(
	!swappedParse.ok && swappedParse.reason === "ORACLE_IDS_NOT_EXACT_ORDER",
	"A_out_of_order_rows_refused",
	`ok=${swappedParse.ok}${swappedParse.ok ? "" : ` reason=${swappedParse.reason}`}`,
)

// ── B. MALFORMED row must be REFUSED ───────────────────────────────────────
const malformed = dropLastField(raw)
const malformedParse = parseOracleRowsC2(malformed)
ok(
	!malformedParse.ok,
	"B_malformed_row_refused",
	`ok=${malformedParse.ok}${malformedParse.ok ? "" : ` reason=${malformedParse.reason}`}`,
)

// ── C. RAW-VS-PARSED COHERENT REHASH cannot bless drift ────────────────────
// Mutate ONE detail value to another member of the closed detail vocabulary so
// the mutated raw is still PARSE-VALID (same protocol as the comparator
// corpus), then re-hash the raw COHERENTLY and present a caller-supplied view.
function rehashOneDetail(src: string): { raw: string; sha: string } {
	const lines = src.split("\n")
	for (let i = 0; i < lines.length; i += 1) {
		const l = lines[i]!
		if (!l.startsWith("ROW\t")) continue
		const parts = l.slice(4).split("\t")
		if (parts.length !== 4) continue
		const [id, diagnosis, detail, inputKey] = parts as [string, string, string, string]
		const nextDetail = detail === "stagnation_recovery" ? "stagnation_reconnaissance" : "stagnation_recovery"
		const mutated = `ROW\t${id}\t${diagnosis}\t${nextDetail}\t${inputKey}`
		if (mutated === l) continue
		lines[i] = mutated
		const out = lines.join("\n")
		return { raw: out, sha: createHash("sha256").update(out).digest("hex") }
	}
	throw new Error("NO_DETAIL_ROW_MUTABLE")
}
const rehashed = rehashOneDetail(raw)
const rehashedParse = parseOracleRowsC2(rehashed.raw)
ok(rehashedParse.ok, "C_rehashed_raw_is_parse_valid", `ok=${rehashedParse.ok}`)
ok(rehashed.sha !== inv.receipt.artifactSha256, "C_rehashed_sha_is_coherent_and_distinct", `sha=${rehashed.sha}`)
const forgedInvocation = {
	...inv,
	rawStdout: rehashed.raw,
	rows: rehashedParse.ok ? rehashedParse.rows : base.rows,
	receipt: { ...inv.receipt, artifactSha256: rehashed.sha },
} as never
const forgedAdmission = admitC2(forgedInvocation)
ok(
	forgedAdmission.some((f) => f.startsWith("INVOCATION_CAPABILITY_ABSENT") || f.includes("DIGEST_DRIFT")),
	"C_coherent_rehash_cannot_mint_capability",
	`failures=${forgedAdmission.length} first=${forgedAdmission[0] ?? "none"}`,
)

line(`c8_parser_controls_total=${controls}`)
line(`c8_parser_controls_failures=${failures}`)
line(`c8_parser_controls_all_pass=${failures === 0}`)
if (failures > 0) process.exit(1)
