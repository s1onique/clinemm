// ACT-CLINEMM-OPD-02-C1 W2 — EXECUTABLE-LEVEL (compiled-oracle) row diff.
// Compares a MUTANT compiled-oracle row set against the SAME-RUN unmutated
// baseline. A kill requires an actual row/field MISMATCH on the intended row.
import { readFileSync } from "node:fs"

const [baseFile, mutantFile, expectedRowsArg] = process.argv.slice(2)
if (!baseFile || !mutantFile) {
	console.error("usage: rowsdiff.mjs <baseline-rows> <mutant-rows> [expectedRowIdsCsv]")
	process.exit(2)
}

function parse(file) {
	const rows = new Map()
	for (const line of readFileSync(file, "utf8").split("\n")) {
		if (!line.startsWith("ROW\t")) continue
		const parts = line.split("\t")
		const id = parts[1]
		rows.set(id, { canon: parts[2] ?? "", detail: parts[3] ?? "", inputKey: parts[4] ?? "" })
	}
	return rows
}

const base = parse(baseFile)
const mutant = parse(mutantFile)
const differences = []
if (base.size !== mutant.size) {
	differences.push({ id: "<row-count>", field: "rowCount", baseline: String(base.size), mutant: String(mutant.size) })
}
for (const [id, b] of base) {
	const m = mutant.get(id)
	if (m === undefined) {
		differences.push({ id, field: "rowPresent", baseline: "present", mutant: "absent" })
		continue
	}
	for (const field of ["canon", "detail", "inputKey"]) {
		if (b[field] !== m[field]) {
			differences.push({ id, field, baseline: b[field], mutant: m[field] })
		}
	}
}
const intended = (expectedRowsArg ?? "").split(",").filter((s) => s.length > 0)
const intendedTouched = intended.filter((id) => differences.some((d) => d.id === id))
const killed = differences.length > 0 && (intended.length === 0 || intendedTouched.length === intended.length)
console.log(
	JSON.stringify(
		{
			baselineRows: base.size,
			mutantRows: mutant.size,
			differenceCount: differences.length,
			differences,
			intendedRows: intended,
			intendedTouched,
			killed,
		},
		null,
		2,
	),
)
process.exit(killed ? 0 : 1)
