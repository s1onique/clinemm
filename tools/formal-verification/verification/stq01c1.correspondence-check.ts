// ACT-CLINEMM-STQ-01-C1 — EXECUTED COMPILED-ORACLE CORRESPONDENCE COMPARATOR.
//
// Compares the compiled Dafny oracle rows (stq01c1.oracle-harness.dfy built to
// JS via `dafny build --target:js` and executed with node) against the REAL
// production helper `decideStaleTerminalQualification()` imported from
// apps/vscode/src/sdk/task-work-ledger/completion-hold-dead-end.ts.
//
// It sweeps ALL 54 unique domain tuples (2 x 3 x 3 x 3), derives the row keys
// and denominator from the ACTUAL oracle output (never a copied static table),
// and compares BOTH the tagged decision AND the terminating reason.
//
// It fails closed on: missing rows, duplicate rows, extra rows, a domain
// denominator other than 54, a partition-count mismatch, and any decision/reason
// mismatch. A NEGATIVE CONTROL perturbs one oracle row and requires the
// comparator to detect it (a comparator that cannot detect a wrong claim is
// rejected).
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
//
// Usage:
//   STQ01C1_ORACLE_ROWS=<file> bun stq01c1.correspondence-check.ts <oracle-rows.txt> [--receipt <out.json>]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { decideStaleTerminalQualification } from "../../../apps/vscode/src/sdk/task-work-ledger/completion-hold-dead-end"

function optArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) return undefined
	return process.argv[i + 1]
}
function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

// The INDEPENDENT closed domain (defined here, not derived from the oracle).
const SV_VALUES = ["false", "true"] as const
const T_VALUES = ["terminal_completed", "not_terminal_completed", "unknown"] as const
const R_VALUES = ["available", "unavailable", "unknown"] as const
const D_VALUES = ["none", "pending", "unknown"] as const
const EXPECTED_DENOMINATOR = 54

type OracleRow = {
	readonly key: string
	readonly sv: "false" | "true"
	readonly t: (typeof T_VALUES)[number]
	readonly r: (typeof R_VALUES)[number]
	readonly d: (typeof D_VALUES)[number]
	readonly decision: string
	readonly reason: string
}

function parseOracle(text: string): { rows: OracleRow[]; beginCount: number; endCount: number; total: number | null } {
	const rows: OracleRow[] = []
	let beginCount = 0
	let endCount = 0
	let total: number | null = null
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (line === "STQ01C1_ROWS_BEGIN") {
			beginCount += 1
			continue
		}
		if (line === "STQ01C1_ROWS_END") {
			endCount += 1
			continue
		}
		if (line.startsWith("STQ01C1_TOTAL=")) {
			total = Number(line.slice("STQ01C1_TOTAL=".length))
			continue
		}
		if (!line.startsWith("STQ01C1|")) continue
		const parts = line.split("|")
		if (parts.length !== 4) throw new Error(`malformed row (expected 4 fields): ${line}`)
		const keyBody = parts[1]!
		const kv: Record<string, string> = {}
		for (const seg of keyBody.split(";")) {
			const eq = seg.indexOf("=")
			if (eq < 0) throw new Error(`malformed key segment '${seg}' in: ${line}`)
			kv[seg.slice(0, eq)] = seg.slice(eq + 1)
		}
		const decisionField = parts[2]!
		const reasonField = parts[3]!
		if (!decisionField.startsWith("decision=")) throw new Error(`missing decision field: ${line}`)
		if (!reasonField.startsWith("reason=")) throw new Error(`missing reason field: ${line}`)
		const sv = kv.sv
		const t = kv.t
		const r = kv.r
		const d = kv.d
		if (sv === undefined || t === undefined || r === undefined || d === undefined) {
			throw new Error(`key is missing a component: ${line}`)
		}
		if (!(SV_VALUES as readonly string[]).includes(sv)) throw new Error(`invalid sv '${sv}': ${line}`)
		if (!(T_VALUES as readonly string[]).includes(t)) throw new Error(`invalid t '${t}': ${line}`)
		if (!(R_VALUES as readonly string[]).includes(r)) throw new Error(`invalid r '${r}': ${line}`)
		if (!(D_VALUES as readonly string[]).includes(d)) throw new Error(`invalid d '${d}': ${line}`)
		rows.push({
			key: keyBody,
			sv: sv as OracleRow["sv"],
			t: t as OracleRow["t"],
			r: r as OracleRow["r"],
			d: d as OracleRow["d"],
			decision: decisionField.slice("decision=".length),
			reason: reasonField.slice("reason=".length),
		})
	}
	return { rows, beginCount, endCount, total }
}

// The expected complete partition (independent of any observed document).
const EXPECTED_PARTITION: Record<string, number> = {
	incumbent: 27,
	incumbent_hold: 25,
	defer_to_drain: 1,
	terminate: 1,
}

// The mapped production input for one tuple.
function productionInput(sv: "false" | "true", t: OracleRow["t"], r: OracleRow["r"], d: OracleRow["d"]) {
	return {
		staleVeto: sv === "true",
		terminality: t,
		recovery: r,
		drain: d,
	}
}

// The production tagged decision as the same (decisionTag, reason) pair the
// oracle prints. The reason is the terminating reason for `terminate` and "" for
// every other decision (matching the oracle harness serialisation).
function productionDecision(row: Pick<OracleRow, "sv" | "t" | "r" | "d">): { decision: string; reason: string } {
	const dc = decideStaleTerminalQualification(productionInput(row.sv, row.t, row.r, row.d))
	if (dc.kind === "terminate") return { decision: "terminate", reason: dc.reason }
	return { decision: dc.kind, reason: "" }
}

interface ComparisonResult {
	readonly ok: boolean
	readonly denominator: number
	readonly error?: string
	readonly rows?: Array<{
		readonly key: string
		readonly oracleDecision: string
		readonly productionDecision: string
		readonly reasonMatch: boolean
		readonly match: boolean
	}>
	readonly oraclePartition?: Record<string, number>
	readonly productionPartition?: Record<string, number>
	readonly mismatches?: number
	readonly missingKeys?: string[]
	readonly duplicateKeys?: string[]
	readonly extraKeys?: string[]
}

function compare(oracleText: string, perturbation?: { readonly key: string; readonly decision: string }): ComparisonResult {
	let parsed: ReturnType<typeof parseOracle>
	try {
		parsed = parseOracle(oracleText)
	} catch (error) {
		return { ok: false, denominator: 0, error: error instanceof Error ? error.message : String(error) }
	}
	if (parsed.beginCount !== 1 || parsed.endCount !== 1) {
		return { ok: false, denominator: 0, error: `oracle begin/end markers invalid (${parsed.beginCount}/${parsed.endCount})` }
	}
	if (parsed.total === null) return { ok: false, denominator: 0, error: "oracle did not print a STQ01C1_TOTAL line" }
	if (parsed.total !== EXPECTED_DENOMINATOR) {
		return { ok: false, denominator: parsed.rows.length, error: `oracle TOTAL=${parsed.total} != ${EXPECTED_DENOMINATOR}` }
	}

	const expectedKeys = new Set<string>()
	for (const sv of SV_VALUES) {
		for (const t of T_VALUES) {
			for (const r of R_VALUES) {
				for (const d of D_VALUES) {
					expectedKeys.add(`sv=${sv};t=${t};r=${r};d=${d}`)
				}
			}
		}
	}

	const byKey = new Map<string, OracleRow>()
	const duplicateKeys: string[] = []
	const extraKeys: string[] = []
	for (const row of parsed.rows) {
		if (byKey.has(row.key)) duplicateKeys.push(row.key)
		else byKey.set(row.key, row)
		if (!expectedKeys.has(row.key)) extraKeys.push(row.key)
	}
	const missingKeys = [...expectedKeys].filter((k) => !byKey.has(k))

	const rows: NonNullable<ComparisonResult["rows"]> = []
	const oraclePartition: Record<string, number> = {}
	const productionPartition: Record<string, number> = {}
	let mismatches = 0

	for (const key of expectedKeys) {
		const row = byKey.get(key)
		if (!row) continue
		const oracleDecision = perturbation && perturbation.key === key ? perturbation.decision : row.decision
		const oracleReason = oracleDecision === row.decision ? row.reason : ""
		const prod = productionDecision(row)
		const decisionMatch = oracleDecision === prod.decision
		const reasonMatch = oracleReason === prod.reason
		const match = decisionMatch && reasonMatch
		if (!match) mismatches += 1
		oraclePartition[oracleDecision] = (oraclePartition[oracleDecision] ?? 0) + 1
		productionPartition[prod.decision] = (productionPartition[prod.decision] ?? 0) + 1
		rows.push({ key, oracleDecision, productionDecision: prod.decision, reasonMatch, match })
	}

	const partitionOk = Object.entries(EXPECTED_PARTITION).every(
		([k, n]) => oraclePartition[k] === n && productionPartition[k] === n,
	)
	const denominatorOk = parsed.rows.length === EXPECTED_DENOMINATOR
	const structuralOk =
		missingKeys.length === 0 && duplicateKeys.length === 0 && extraKeys.length === 0 && denominatorOk && partitionOk

	const ok = mismatches === 0 && structuralOk
	return {
		ok,
		denominator: rows.length,
		error: ok
			? undefined
			: `mismatches=${mismatches} missing=${missingKeys.length} duplicate=${duplicateKeys.length} extra=${extraKeys.length} partitionOk=${partitionOk} denominator=${parsed.rows.length}`,
		rows,
		oraclePartition,
		productionPartition,
		mismatches,
		missingKeys,
		duplicateKeys,
		extraKeys,
	}
}

function main(): void {
	const oraclePath = process.argv[2]
	if (!oraclePath || oraclePath.startsWith("--")) {
		console.error("usage: stq01c1.correspondence-check.ts <oracle-rows.txt> [--receipt <out.json>]")
		process.exit(2)
	}
	const receiptPath = optArg("receipt")
	const oracleText = readFileSync(oraclePath, "utf8")
	const oracleSha = sha256(oracleText)

	const result = compare(oracleText)

	// NEGATIVE CONTROL: perturb the SOLE terminate row's decision and require the
	// comparator to detect it.
	const terminateKey = "sv=true;t=terminal_completed;r=unavailable;d=none"
	const negativeControl = compare(oracleText, { key: terminateKey, decision: "incumbent_hold" })
	const negativeControlDetected = negativeControl.ok === false && (negativeControl.mismatches ?? 0) >= 1

	const summary = {
		comparator: "stq01c1.correspondence-check.ts",
		oraclePath,
		oracleSha256: oracleSha,
		denominator: result.denominator,
		expectedDenominator: EXPECTED_DENOMINATOR,
		mismatches: result.mismatches ?? null,
		missingKeys: result.missingKeys ?? [],
		duplicateKeys: result.duplicateKeys ?? [],
		extraKeys: result.extraKeys ?? [],
		oraclePartition: result.oraclePartition ?? {},
		productionPartition: result.productionPartition ?? {},
		error: result.error ?? null,
		negativeControlDetected,
		ok: result.ok && negativeControlDetected,
	}
	if (receiptPath) writeFileSync(receiptPath, `${JSON.stringify({ summary, rows: result.rows ?? [] }, null, 2)}\n`)

	console.log(JSON.stringify(summary))
	if (!summary.ok) {
		process.exit(1)
	}
}

main()
