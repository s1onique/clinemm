/**
 * ACT-CLINEMM-ALM-02-C3 (W3) — RED reproduction of X01..X04 against the
 * UNMODIFIED C2 evaluator body.
 *
 * The C2 correspondence runner is FROZEN. This script does NOT copy its logic:
 * it reads the committed C2 runner source, extracts the `evaluate`,
 * `hasDuplicateJsonProperty` and `topLevelKeys` function bodies verbatim,
 * strips ONLY TypeScript type annotations (ts.transpileModule) and executes the
 * SAME body in memory.
 *
 * Sensitivity method: the accepted C2 runtime E values (E2/w3/rows-repaired.jsonl)
 * are used as FIXED oracle inputs, so the E comparisons cannot mask a V/structural
 * defect. A case is RED when the unchanged evaluator answers ok=true/exact_match
 * for an input that the C3 contract must reject.
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import ts from "typescript"

const ROOT = process.cwd()
const V = join(ROOT, "tools/formal-verification/verification")
const C2_RUNNER = join(V, "alm02c2.correspondence-run.ts")
const MANIFEST = join(V, "alm02c2.correspondence.manifest.json")
const C2_ROWS = join(
	ROOT,
	".factory/evidence/ACT-CLINEMM-ALM-02-C2-LIVE-DOGFOOD-APPROVAL-FRICTION-RECOVERY-AND-EXECUTABLE-QUALIFICATION-01/w3/rows-repaired.jsonl",
)

function extractFunction(source: string, name: string): string {
	const start = source.indexOf(`function ${name}(`)
	if (start < 0) throw new Error(`function ${name} not found`)
	// These functions are TOP-LEVEL: their closing brace sits at column 0.
	const end = source.indexOf("\n}\n", start)
	if (end < 0) throw new Error(`function ${name} closing brace not found`)
	return source.slice(start, end + 2)
}

const runnerSource = readFileSync(C2_RUNNER, "utf-8")
const runnerSha = createHash("sha256").update(runnerSource).digest("hex")
const manifest = JSON.parse(readFileSync(MANIFEST, "utf-8"))

const combined = [
	extractFunction(runnerSource, "topLevelKeys"),
	extractFunction(runnerSource, "hasDuplicateJsonProperty"),
	extractFunction(runnerSource, "evaluate"),
].join("\n\n")

const js = ts.transpileModule(combined, {
	compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText

// The extracted body referenced `manifest` and the row types; types are erased.
const evaluate = new Function("manifest", `${js}\nreturn evaluate;`)(manifest) as (
	emissions: Array<{ key: string; raw: string }>,
	oracle: Map<string, { key: string; shadow: string; admitted: boolean; cards: number; starts: number }>,
	captureExitCode: number,
	options?: { duplicatePropertyGuard?: boolean },
) => { ok: boolean; cause: string }

interface BaseRow {
	key: string
	cards: number
	starts: number
	delivered: boolean
	decisionKind: string
	learnDisposition: string | null
	operatorActions: number | string
	admissions: number
	prepares: number
	policySha: string
	[key: string]: unknown
}

const baseRows = readFileSync(C2_ROWS, "utf-8")
	.split("\n")
	.filter((l) => l.trim().length > 0)
	.map((l) => JSON.parse(l) as BaseRow)

function oracleFrom(rows: BaseRow[]) {
	const m = new Map<string, { key: string; shadow: string; admitted: boolean; cards: number; starts: number }>()
	for (const r of rows) {
		m.set(r.key, {
			key: r.key,
			shadow: r.decisionKind,
			admitted: r.learnDisposition === "learn_admitted",
			cards: r.cards,
			starts: r.starts,
		})
	}
	return m
}

function emissionsFrom(raws: Array<{ key: string; raw: string }>) {
	return raws
}

const results: Array<{ id: string; ok: boolean; cause: string; expectedRed: string }> = []

// ---- X01: F09.revoked DECLINED, yet starts=1/admissions=1/prepares=1/delivered=true
{
	const rows = baseRows.map((r) =>
		r.key === "F09.revoked" ? { ...r, starts: 1, admissions: 1, prepares: 1, delivered: true } : r,
	)
	const em = rows.map((r) => ({ key: r.key, raw: JSON.stringify(r) }))
	const res = evaluate(em, oracleFrom(rows), 0)
	results.push({ id: "X01_decline_counted_as_consent", ok: res.ok, cause: res.cause, expectedRed: "exact_match" })
}

// ---- X02: F09.revoked with operatorActions as STRING "1" (Number() coercion)
{
	const rows = baseRows.map((r) => (r.key === "F09.revoked" ? { ...r, operatorActions: "1" } : r))
	const em = rows.map((r) => ({ key: r.key, raw: JSON.stringify(r) }))
	const res = evaluate(em, oracleFrom(rows), 0)
	results.push({ id: "X02_operator_actions_string_coercion", ok: res.ok, cause: res.cause, expectedRed: "exact_match" })
}

// ---- X03: F01.semicolon conflicting "cards":1 then escaped-decoded duplicate \u0063ards:0
{
	const rows = baseRows
	const em = rows.map((r) => {
		if (r.key !== "F01.semicolon") return { key: r.key, raw: JSON.stringify(r) }
		const raw = JSON.stringify(r).replace('"cards":', '"cards":1,"\\u0063ards":')
		return { key: r.key, raw }
	})
	const res = evaluate(em, oracleFrom(rows), 0)
	results.push({ id: "X03_escaped_duplicate_decoded_key", ok: res.ok, cause: res.cause, expectedRed: "exact_match" })
}

// ---- X04: extra FOREIGN oracle row beyond the E roster
{
	const rows = baseRows
	const em = rows.map((r) => ({ key: r.key, raw: JSON.stringify(r) }))
	const oracle = oracleFrom(rows)
	oracle.set("ZZZ.foreign", {
		key: "ZZZ.foreign",
		shadow: "ask",
		admitted: false,
		cards: 1,
		starts: 0,
	})
	const res = evaluate(em, oracle, 0)
	results.push({ id: "X04_extra_foreign_oracle_row", ok: res.ok, cause: res.cause, expectedRed: "exact_match" })
}

console.log(
	JSON.stringify(
		{
			subject: "ea25b6f910b600340c798f7cb49fa9cb8453733b",
			c2RunnerPath: "tools/formal-verification/verification/alm02c2.correspondence-run.ts",
			c2RunnerSha256: runnerSha,
			c2RowsPath: C2_ROWS.slice(ROOT.length + 1),
			baseRowCount: baseRows.length,
			results,
		},
		null,
		2,
	),
)

const redCount = results.filter((r) => r.ok === true && r.cause === r.expectedRed).length
if (redCount !== results.length) {
	console.error(`NOT ALL RED: ${redCount}/${results.length}`)
	process.exit(1)
}
console.log(`RED_CONFIRMED ${redCount}/${results.length} against the UNMODIFIED C2 evaluator`)
