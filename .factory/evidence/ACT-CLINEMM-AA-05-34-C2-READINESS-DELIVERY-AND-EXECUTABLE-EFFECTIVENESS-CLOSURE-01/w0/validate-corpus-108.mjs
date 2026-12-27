/**
 * ACT-CLINEMM-AA-05-34-C2 W0: custody validation of the frozen 108-row
 * workload ledger. READ-ONLY over the admitted bytes. Prints a bounded
 * structured admission report; exits non-zero on any mismatch.
 */
import * as fs from "node:fs"
import * as crypto from "node:crypto"

const C2_ROOT = new URL("../", import.meta.url).pathname
const COPY = `${C2_ROOT}w0/frozen-AA05-34-workload-ledger-108.json`
const PREFIX =
	`${C2_ROOT}../ACT-CLINEMM-AA-05-33-MPS02-CUSTODY-PREREQUISITE-AND-TEST-EXECUTION-FIVE-OCCURRENCE-CORPUS-01/w0/workload-ledger.json`

const EXPECT = {
	sha256: "bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad",
	size: 196249,
	prefixSha256: "ab9b04c2fc7496bf7b35df8c9c5d2455e675a20cafe594cb00b84a696437347d",
	rows: 108,
	prefixRows: 103,
}

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex")

const raw = fs.readFileSync(COPY)
const report = {
	path: "w0/frozen-AA05-34-workload-ledger-108.json",
	size: raw.length,
	sha256: sha256(raw),
	expected: EXPECT,
	mismatches: [],
}

if (report.size !== EXPECT.size) report.mismatches.push(`size ${report.size} != ${EXPECT.size}`)
if (report.sha256 !== EXPECT.sha256) report.mismatches.push(`sha256 ${report.sha256} != ${EXPECT.sha256}`)

// Parse WITHOUT reserialising: the copy on disk is the only artifact.
const text = raw.toString("utf8")
const doc = JSON.parse(text)
const rows = doc.occurrences
if (!Array.isArray(rows)) {
	report.mismatches.push("no row array found")
	console.log(JSON.stringify(report, null, 2))
	process.exit(1)
}
report.rowCount = rows.length
if (rows.length !== EXPECT.rows) report.mismatches.push(`rows ${rows.length} != ${EXPECT.rows}`)

// Identities: each row must carry a unique occurrence key.
const keyOf = (r) =>
	r.occurrence_id ?? r.occurrenceId ?? r.id ?? r.key ?? (r.cohort && r.index ? `${r.cohort}${r.index}` : undefined)
const keys = rows.map(keyOf)
const uniq = new Set(keys)
report.uniqueKeys = uniq.size
if (uniq.size !== rows.length) report.mismatches.push(`unique keys ${uniq.size} != ${rows.length}`)
if (keys.some((k) => typeof k !== "string")) report.mismatches.push("non-string row key present")

// Y01..Y05 exactly once each.
const yKeys = keys.filter((k) => typeof k === "string" && /^Y0[1-5]$/.test(k))
report.yOccurrences = yKeys.slice().sort()
for (const y of ["Y01", "Y02", "Y03", "Y04", "Y05"]) {
	const n = keys.filter((k) => k === y).length
	if (n !== 1) report.mismatches.push(`${y} occurrences ${n} != 1`)
}

// per_cohort.Y = 5, sum of per_cohort = 108
const perCohort = doc.denominators?.per_cohort ?? doc.per_cohort ?? doc.perCohort
report.per_cohort = perCohort ?? null
if (perCohort && typeof perCohort === "object") {
	if (perCohort.Y !== 5) report.mismatches.push(`per_cohort.Y ${perCohort.Y} != 5`)
	const sum = Object.values(perCohort).reduce((a, b) => a + (typeof b === "number" ? b : NaN), 0)
	report.per_cohort_sum = sum
	if (sum !== EXPECT.rows) report.mismatches.push(`per_cohort sum ${sum} != ${EXPECT.rows}`)
} else {
	report.mismatches.push("per_cohort absent")
}

// Frozen 103-row prefix: byte-equality of the semantic objects INCLUDING
// field order (compare JSON text of each row with insertion order preserved).
if (fs.existsSync(PREFIX)) {
	const prefixRaw = fs.readFileSync(PREFIX)
	report.prefix = {
		path: PREFIX.split("/.factory/")[1],
		size: prefixRaw.length,
		sha256: sha256(prefixRaw),
	}
	if (report.prefix.sha256 !== EXPECT.prefixSha256) {
		report.mismatches.push(`prefix sha256 ${report.prefix.sha256} != ${EXPECT.prefixSha256}`)
	}
	const pd = JSON.parse(prefixRaw.toString("utf8"))
	const prows = pd.occurrences
	report.prefixRows = prows.length
	if (prows.length !== EXPECT.prefixRows) report.mismatches.push(`prefix rows ${prows.length} != ${EXPECT.prefixRows}`)
	let differing = 0
	for (let i = 0; i < prows.length; i++) {
		if (JSON.stringify(prows[i]) !== JSON.stringify(rows[i])) differing++
	}
	report.prefixSemanticDiffs = differing
	if (differing !== 0) report.mismatches.push(`prefix semantic/field-order diffs ${differing} != 0`)
} else {
	report.mismatches.push("prefix ledger absent")
}

report.admitted = report.mismatches.length === 0
console.log(JSON.stringify(report, null, 2))
process.exit(report.admitted ? 0 : 1)
