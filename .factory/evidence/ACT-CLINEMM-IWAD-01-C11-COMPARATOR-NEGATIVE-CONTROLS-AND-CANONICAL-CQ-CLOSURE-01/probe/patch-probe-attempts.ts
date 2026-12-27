// ACT-CLINEMM-IWAD-01-C11 — one-shot patch: add the C11 (C10-2)
// `hostAllocationAttempts` field to the SYNTHETIC probe corpus fixtures
// (comparator-only probe fixtures, NOT runtime evidence).
import { readFileSync, writeFileSync } from "node:fs"

const PROBE =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/.factory/evidence/ACT-CLINEMM-IWAD-01-C11-COMPARATOR-NEGATIVE-CONTROLS-AND-CANONICAL-CQ-CLOSURE-01/probe"
const ATTEMPTS: Record<string, number> = {
	"R-F4A-P1": 1,
	"R-F4A-P2": 1,
	"R-F4C-bind": 1,
	"R-F4D-owned": 0,
	"R-N1": 0,
	"R-N2": 0,
}
for (const file of ["corpus-baseline.json", "corpus-empty-declared-roster.json"]) {
	const path = `${PROBE}/${file}`
	const doc = JSON.parse(readFileSync(path, "utf8")) as {
		rows: Array<Record<string, unknown>>
	}
	for (const row of doc.rows) {
		const id = row.rowId as string
		if (!(id in ATTEMPTS)) throw new Error(`unknown probe row ${id}`)
		row.hostAllocationAttempts = ATTEMPTS[id]
	}
	writeFileSync(path, `${JSON.stringify(doc, null, 2)}\n`, "utf8")
	console.log(`patched ${file} rows=${doc.rows.length}`)
}
