// ACT-CLINEMM-IWAD-01-C6 — comparator INTEGRITY / CORRUPTION CONTROLS.
//
// Runs the strict correspondence comparator on DELIBERATELY CORRUPTED oracle
// outputs and REQUIRES it to FAIL (exit 1) for each. Each control mutates a
// SEMANTIC value (never merely a hash): changed classifier bool, changed
// candidate count, changed candidate identity, missing row, duplicate row,
// foreign row. The unperturbed baseline must remain GREEN.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

function arg(name: string): string {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) throw new Error(`missing --${name}`)
	return process.argv[i + 1]!
}

const CORPUS = arg("corpus")
const ORACLE = arg("oracle")
const RECEIPT = arg("receipt")
const COMPARATOR = arg("comparator")

const baseText = readFileSync(ORACLE, "utf8")
const tmp = mkdtempSync(join(tmpdir(), "iwad01c6-ctrl-"))

interface Control {
	id: string
	mutate: (text: string) => string
}
const controls: Control[] = [
	{
		id: "CTRL-bool-flip",
		mutate: (t) => t.replace("|id=R1|genuine=true|", "|id=R1|genuine=false|"),
	},
	{
		id: "CTRL-candidate-count",
		mutate: (t) => t.replace("|id=R2|genuine=true|sel=ambiguous|eligible=3", "|id=R2|genuine=true|sel=ambiguous|eligible=2"),
	},
	{
		id: "CTRL-candidate-id",
		mutate: (t) => t.replace("|id=R1|genuine=true|sel=unique|item=root", "|id=R1|genuine=true|sel=unique|item=spec-a"),
	},
	{
		id: "CTRL-missing-row",
		mutate: (t) => t.replace("IWAD01C6|id=R5|genuine=false|sel=unique|item=root\n", ""),
	},
	{
		id: "CTRL-duplicate-row",
		mutate: (t) =>
			t.replace(
				"IWAD01C6|id=R3|genuine=false|sel=unique|item=root",
				"IWAD01C6|id=R3|genuine=false|sel=unique|item=root\nIWAD01C6|id=R3|genuine=false|sel=unique|item=root",
			),
	},
	{
		id: "CTRL-foreign-row",
		mutate: (t) => t.replace("IWAD01C6_ORACLE_ROWS_END", "IWAD01C6|id=R99|genuine=false|sel=unique|item=root\nIWAD01C6_ORACLE_ROWS_END"),
	},
]

const results: Array<{ id: string; exit: number; expected: number; detected: boolean }> = []
for (const c of controls) {
	const mutated = c.mutate(baseText)
	if (mutated === baseText) throw new Error(`control ${c.id} produced NO change (pattern missing)`)
	const path = join(tmp, `${c.id}.txt`)
	writeFileSync(path, mutated, "utf8")
	const r = spawnSync(
		process.execPath,
		[COMPARATOR, "--corpus", CORPUS, "--oracle", path, "--receipt", join(tmp, `${c.id}.receipt.json`)],
		{ encoding: "utf8" },
	)
	const exit = r.status ?? -1
	results.push({ id: c.id, exit, expected: 1, detected: exit === 1 })
}
// baseline must be GREEN
const baseline = spawnSync(
	process.execPath,
	[COMPARATOR, "--corpus", CORPUS, "--oracle", ORACLE, "--receipt", join(tmp, "baseline.receipt.json")],
	{ encoding: "utf8" },
)
const baselineGreen = baseline.status === 0

const allDetected = results.every((r) => r.detected)
const verdict = allDetected && baselineGreen ? "PASS" : "FAIL"
const receipt = { schema: "iwad01c6.comparator-controls.v1", verdict, baselineGreen, controls: results }
writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`, "utf8")
console.log(JSON.stringify({ verdict, baselineGreen, controls: results }))
process.exit(verdict === "PASS" ? 0 : 1)
