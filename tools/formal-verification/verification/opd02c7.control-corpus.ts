/**
 * ACT-CLINEMM-OPD-02-C7 W1b — MAPPED CONTROL CORPUS over the SHARED admission /
 * comparator logic.
 *
 * It EXECUTES the two predecessor control drivers (37 inherited C4 arms and 24
 * C6 arms) as real child processes, so every arm drives the SAME shared logic
 * the C7 route uses (the frozen admitC2 admission, the frozen parser and the
 * frozen C6 additive gate imported unchanged), then executes the C7 semantic
 * arms in-process and reports the mapped corpus with intended vs actual
 * outcome.
 *
 * HONEST CLASSIFICATION: the QD3 env-refusal arms and the C7-CTL-1/2 arms are
 * NOT re-run here; they are recorded in their own executed evidence files and
 * are referenced by ID rather than double-counted.
 */
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

const REPO_ROOT = join(import.meta.dir, "..", "..", "..")
const V = join(REPO_ROOT, "tools/formal-verification/verification")
const BUN = process.env.OPD02C7_BUN ?? "/Volumes/UserData/Users/chistyakov/.bun/bin/bun"
const SCRATCH = "/tmp/c7-clinemm/corpus"
const failures: string[] = []
const line = (...p: unknown[]): void => console.log(p.map((x) => String(x)).join(" "))

// ── 1. THE 37 INHERITED C4 ARMS, EXECUTED ──────────────────────────────────
const c4Out = join(SCRATCH, "c4-controls.json")
const c4 = spawnSync(BUN, [join(V, "opd02c4.compiled-correspondence.controls.ts"), "--out", c4Out], {
	cwd: REPO_ROOT,
	encoding: "utf8",
	timeout: 1200000,
	maxBuffer: 64 * 1024 * 1024,
})
const c4Summary = (c4.stdout ?? "").split("\n").filter((l) => l.startsWith("CONTROLS"))
line(`c4_driver_exit=${c4.status} ${c4Summary.join(" ")}`)
if (c4.status !== 0) failures.push(`C4_DRIVER_EXIT:${c4.status}`)
let c4Total = 0
let c4Satisfied = 0
if (existsSync(c4Out)) {
	const parsed = JSON.parse(readFileSync(c4Out, "utf8")) as {
		controls: readonly { id: string; expectation: string; satisfied: boolean; dispatch: number }[]
	}
	c4Total = parsed.controls.length
	c4Satisfied = parsed.controls.filter((c) => c.satisfied).length
	for (const c of parsed.controls) {
		line(`CORPUS_C4 id=${c.id} expectation=${c.expectation} dispatch=${c.dispatch} satisfied=${c.satisfied}`)
		if (!c.satisfied) failures.push(`C4_ARM_FAILED:${c.id}`)
	}
} else {
	failures.push("C4_CONTROLS_JSON_ABSENT")
}

// ── 2. THE 24 C6 ARMS, EXECUTED ────────────────────────────────────────────
const c6 = spawnSync(BUN, [join(V, "opd02c6.controls.ts")], {
	cwd: REPO_ROOT,
	encoding: "utf8",
	timeout: 1800000,
	maxBuffer: 64 * 1024 * 1024,
})
const c6Raw = `${c6.stdout ?? ""}${c6.stderr ?? ""}`
const armRe = /^control=(\S+)[\s\S]*?verdict=(PASS|FAIL)$/gm
let c6Total = 0
let c6Passed = 0
for (const m of c6Raw.matchAll(armRe)) {
	const id = m[1] as string
	const verdict = m[2] as string
	c6Total += 1
	if (verdict === "PASS") c6Passed += 1
	else failures.push(`C6_ARM_FAILED:${id}`)
	line(`CORPUS_C6 id=${id} verdict=${verdict}`)
}
line(`c6_driver_exit=${c6.status} c6_arms_parsed=${c6Total} passed=${c6Passed}`)
if (c6.status !== 0) failures.push(`C6_DRIVER_EXIT:${c6.status}`)

// ── 3. THE C7 SEMANTIC ARMS, EXECUTED IN-PROCESS ───────────────────────────
const c6mod = await import("./opd02c6.compiled-correspondence.ts")
const c7 = await import("./opd02c7.semantic-oracle.ts")
const exp = c6mod.buildAndRunCompiledHarness()
line(`c7_oracle_raw_sha=${exp.rawSha256}`)

const value = (raw: string, key: string): string | undefined => {
	for (const l of raw.split("\n")) if (l.startsWith(`${key} `)) return l.slice(key.length + 1)
	return undefined
}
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
const w415 = value(exp.raw, "C6T_W415_DETAIL")
const w416 = value(exp.raw, "C6T_W416_DETAIL")
const p5 = value(exp.raw, "C6T_P5_MATCH")
if (w415 === undefined || w416 === undefined || p5 === undefined) throw new Error("ORACLE_ROWS_ABSENT")
const mm = /Caused\(([\w.]+)\)/.exec(p5)
if (mm === null) throw new Error("P5_MATCH_NOT_CAUSED")
const rawA = mutate(exp.raw, "C6T_W415_DETAIL", w415, w416)
const rawB = mutate(
	exp.raw,
	"C6T_P5_MATCH",
	p5,
	p5.replace(mm[1] as string, "Opd02PauseAuthority.PauseCause.TwlControlPlaneBoundExhausted"),
)
const arms: readonly (readonly [string, string, string, boolean])[] = [
	["QD2-C7-BASE", exp.raw, "ADMITTED_GREEN_12_OF_12", true],
	["QD2-C7-A", rawA, "SEMANTIC_REJECT_AT_C7-03", false],
	["QD2-C7-B", rawB, "SEMANTIC_REJECT_AT_C7-09", false],
]
let c7Arms = 0
let c7Matched = 0
let semanticRejects = 0
for (const [id, raw, intended, expectAllPass] of arms) {
	const parsed = c6mod.parseCompiledHarness(raw, exp.artifactSha256)
	const rows = c7.c7SemanticGate(parsed)
	let passed = 0
	for (const r of rows) if (r.bound && r.expected === r.observed) passed += 1
	const allPass = passed === rows.length
	const matched = allPass === expectAllPass
	c7Arms += 1
	if (matched) c7Matched += 1
	else failures.push(`C7_ARM_FAILED:${id}`)
	if (!allPass) semanticRejects += 1
	line(`CORPUS_C7 id=${id} intended=${intended} rows=${rows.length} passed=${passed} all_pass=${allPass} matched=${matched}`)
}

line(
	`CORPUS_TOTAL c4_total=${c4Total} c4_satisfied=${c4Satisfied} c6_arms=${c6Total} c6_passed=${c6Passed} c7_arms=${c7Arms} c7_matched=${c7Matched} semantic_rejects=${semanticRejects} structural_refusals_reported_by_predecessor_drivers=${c4Total - c4Satisfied === 0 ? "see_c4_refusals" : "c4_failed"}`,
)
for (const f of failures) console.error(`CORPUS_FAILURE ${f}`)
line(`CORPUS_FAILURES=${failures.length}`)
line(`CORPUS_ALL_PASS=${failures.length === 0}`)
if (failures.length > 0) process.exit(1)
