#!/usr/bin/env bun
// ACT-CLINEMM-VTK-10-02 — L1 census comparison driver.
//
// Compares an observed census run log (stdout of the executable census in
// vtk10.elm-obligation-eligibility.census.dfy) with the FROZEN expectation
// table (vtk10.elm-obligation-eligibility.census.expected.tsv).
//
// Usage: bun vtk10.elm-obligation-eligibility.census-check.ts \
//          --expected <expected.tsv> --observed <observed.log>

import { readFileSync } from "node:fs"

const args = process.argv.slice(2)
function arg(name: string): string {
	const i = args.indexOf(name)
	if (i < 0 || i + 1 >= args.length) {
		console.error(`missing ${name}`)
		process.exit(2)
	}
	return args[i + 1]
}

const expectedPath = arg("--expected")
const observedPath = arg("--observed")
const statusArgIdx = args.indexOf("--status")
const requiredStatus = statusArgIdx >= 0 && statusArgIdx + 1 < args.length ? args[statusArgIdx + 1] : "MATCH"

type Row = { id: string; refusal: string; eligible: string; unresolved: string }

let expectedCount = -1
const expected: Row[] = []
for (const raw of readFileSync(expectedPath, "utf8").split("\n")) {
	const line = raw.trimEnd()
	if (line === "" || line.startsWith("#")) continue
	if (line.startsWith("COUNT\t")) {
		expectedCount = Number(line.split("\t")[1])
		continue
	}
	const parts = line.split("|")
	if (parts.length !== 4) {
		console.error(`malformed expected row: ${line}`)
		process.exit(2)
	}
	expected.push({ id: parts[0], refusal: parts[1], eligible: parts[2], unresolved: parts[3] })
}

let observedTotal = -1
let observedMismatches = -1
const observed: { row: Row; status: string }[] = []
for (const raw of readFileSync(observedPath, "utf8").split("\n")) {
	const line = raw.trim()
	if (line === "") continue
	if (line.startsWith("CENSUS_TOTAL=")) {
		observedTotal = Number(line.slice("CENSUS_TOTAL=".length))
		continue
	}
	if (line.startsWith("L2_TOTAL=")) {
		observedTotal = Number(line.slice("L2_TOTAL=".length))
		continue
	}
	if (line.startsWith("CENSUS_MISMATCHES=")) {
		observedMismatches = Number(line.slice("CENSUS_MISMATCHES=".length))
		continue
	}
	if (line.startsWith("Dafny ") || !line.includes("|")) continue
	const parts = line.split("|")
	if (parts.length !== 5) {
		console.error(`malformed observed row: ${line}`)
		process.exit(2)
	}
	observed.push({
		row: { id: parts[0], refusal: parts[1], eligible: parts[2], unresolved: parts[3] },
		status: parts[4],
	})
}

const problems: string[] = []
if (expectedCount < 0) problems.push("expected table has no COUNT line")
if (expected.length !== expectedCount) {
	problems.push(`expected rows ${expected.length} != declared COUNT ${expectedCount}`)
}
if (observedTotal !== expectedCount) {
	problems.push(`observed CENSUS_TOTAL ${observedTotal} != expected COUNT ${expectedCount}`)
}
if (observedMismatches !== -1 && observedMismatches !== 0) {
	problems.push(`observed CENSUS_MISMATCHES ${observedMismatches} != 0`)
}
if (observed.length !== expected.length) {
	problems.push(`observed rows ${observed.length} != expected rows ${expected.length}`)
}

const n = Math.min(observed.length, expected.length)
for (let i = 0; i < n; i++) {
	const e = expected[i]
	const o = observed[i].row
	if (o.id !== e.id) {
		problems.push(`row ${i}: id ${o.id} != expected ${e.id}`)
		continue
	}
	if (o.refusal !== e.refusal) problems.push(`${e.id}: refusal ${o.refusal} != ${e.refusal}`)
	if (o.eligible !== e.eligible) problems.push(`${e.id}: eligible ${o.eligible} != ${e.eligible}`)
	if (o.unresolved !== e.unresolved) problems.push(`${e.id}: unresolved [${o.unresolved}] != [${e.unresolved}]`)
	if (observed[i].status !== requiredStatus) problems.push(`${e.id}: status ${observed[i].status} != ${requiredStatus}`)
}

const expectedIds = new Set(expected.map((r) => r.id))
const observedIds = new Set(observed.map((o) => o.row.id))
for (const id of observedIds) if (!expectedIds.has(id)) problems.push(`unexpected observed id ${id}`)
for (const id of expectedIds) if (!observedIds.has(id)) problems.push(`missing observed id ${id}`)

console.log(`L1_EXPECTED=${expectedCount}`)
console.log(`L1_OBSERVED=${observed.length}`)
console.log(`L1_EXPECTED_IDS_DISTINCT=${expectedIds.size}`)
console.log(`L1_OBSERVED_IDS_DISTINCT=${observedIds.size}`)
console.log(`L1_PROBLEMS=${problems.length}`)
for (const p of problems.slice(0, 50)) console.log(`L1_PROBLEM ${p}`)
console.log(problems.length === 0 ? "L1_CENSUS=PASS" : "L1_CENSUS=FAIL")
process.exit(problems.length === 0 ? 0 : 1)
