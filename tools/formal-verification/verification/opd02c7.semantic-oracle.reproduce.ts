/**
 * ACT-CLINEMM-OPD-02-C7 W1a — QD2 FALSE-GREEN REPRODUCTION (isolated,
 * NONQUALIFYING Bun control).
 *
 * It drives the FROZEN C6 comparator (opd02c6.compiled-correspondence.ts)
 * UNCHANGED: a fresh compiled oracle gives the baseline, then TWO
 * single-line VALUE mutations of the compiled oracle raw are fed to the same
 * frozen parser and gate, reproducing the C6 false GREEN (28/28).
 *
 * This is the reproduction the C7 successor comparator must kill. Nothing here
 * is a qualification receipt.
 */
import { createHash } from "node:crypto"
import { writeFileSync } from "node:fs"

const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex")

const c6 = await import("./opd02c6.compiled-correspondence.ts")

const exp = c6.buildAndRunCompiledHarness()
console.log(`oracle_artifact_sha256=${exp.artifactSha256}`)
console.log(`oracle_raw_sha256=${exp.rawSha256}`)
console.log(`oracle_rows=${exp.rows.size}`)
console.log(`oracle_parse_failures=${exp.failures.length}`)
for (const f of exp.failures) console.log(`ORACLE_FAILURE ${f}`)

const value = (raw: string, key: string): string | undefined => {
	for (const l of raw.split("\n")) {
		if (l.startsWith(`${key} `)) return l.slice(key.length + 1)
	}
	return undefined
}

/** Mutate EXACTLY one raw line's value; identity/order/schema stay valid. */
const mutate = (raw: string, key: string, from: string, to: string): string => {
	let hits = 0
	const out = raw.split("\n").map((l) => {
		if (!l.startsWith(`${key} `)) return l
		if (l.slice(key.length + 1) !== from) return l
		hits += 1
		return `${key} ${to}`
	})
	if (hits !== 1) throw new Error(`MUTATION_ANCHOR_HITS:${key}:${hits}`)
	return out.join("\n")
}

const gateSummary = (label: string, raw: string): void => {
	const parsed = c6.parseCompiledHarness(raw, exp.artifactSha256)
	const rows = c6.c6AdditiveGate(parsed)
	let bound = 0
	let passed = 0
	const failedIds: string[] = []
	for (const r of rows) {
		if (r.bound) bound += 1
		if (r.bound && r.expected === r.observed) passed += 1
		else failedIds.push(r.id)
	}
	console.log(
		`${label} raw_sha256=${sha256(raw)} parser_failures=${parsed.failures.length} rows=${rows.length} bound=${bound} passed=${passed} failed=${rows.length - passed}`,
	)
	for (const f of parsed.failures) console.log(`${label} PARSER_FAILURE ${f}`)
	for (const id of failedIds) console.log(`${label} FAILED_ROW ${id}`)
}

gateSummary("QD2_C7_BASE", exp.raw)

const w415Detail = value(exp.raw, "C6T_W415_DETAIL")
const w416Detail = value(exp.raw, "C6T_W416_DETAIL")
const p5Match = value(exp.raw, "C6T_P5_MATCH")
const p5Mismatch = value(exp.raw, "C6T_P5_MISMATCH")
console.log(`oracle_C6T_W415_DETAIL=${w415Detail}`)
console.log(`oracle_C6T_W416_DETAIL=${w416Detail}`)
console.log(`oracle_C6T_P5_MATCH=${p5Match}`)
console.log(`oracle_C6T_P5_MISMATCH=${p5Mismatch}`)
if (w415Detail === undefined || w416Detail === undefined || p5Match === undefined) {
	throw new Error("ORACLE_REQUIRED_ROWS_ABSENT")
}

const rawA = mutate(exp.raw, "C6T_W415_DETAIL", w415Detail, w416Detail)
const matchCause = /Caused\(([\w.]+)\)/.exec(p5Match)
if (matchCause === null) throw new Error(`P5_MATCH_NOT_CAUSED:${p5Match}`)
/**
 * The replacement is a VALID alternative model cause tag (the compiled oracle
 * prints fully-qualified tags), so the mutant stays schema-faithful: the false
 * GREEN must be a semantic failure, never a malformed-token failure.
 */
const otherCause =
	matchCause[1] === "Opd02PauseAuthority.PauseCause.OperatorInterruption"
		? "Opd02PauseAuthority.PauseCause.TwlControlPlaneBoundExhausted"
		: "Opd02PauseAuthority.PauseCause.OperatorInterruption"
const p5MatchMutated = p5Match.replace(matchCause[1], otherCause)
const rawB = mutate(exp.raw, "C6T_P5_MATCH", p5Match, p5MatchMutated)

console.log(`QD2_C7_A_mutation=C6T_W415_DETAIL:${w415Detail}->${w416Detail}`)
console.log(`QD2_C7_B_mutation=C6T_P5_MATCH:${p5Match}->${p5MatchMutated}`)
console.log(`QD2_C7_A_changed_bytes=${sha256(rawA) !== sha256(exp.raw)} raw_sha256=${sha256(rawA)}`)
console.log(`QD2_C7_B_changed_bytes=${sha256(rawB) !== sha256(exp.raw)} raw_sha256=${sha256(rawB)}`)
writeFileSync("/tmp/c7-clinemm/w1a/c6-baseline-raw.txt", exp.raw, "utf8")
writeFileSync("/tmp/c7-clinemm/w1a/c6-rawA.txt", rawA, "utf8")
writeFileSync("/tmp/c7-clinemm/w1a/c6-rawB.txt", rawB, "utf8")

gateSummary("QD2_C7_A", rawA)
gateSummary("QD2_C7_B", rawB)
