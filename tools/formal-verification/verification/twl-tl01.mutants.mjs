// ACT-CLINEMM-TWL-TL01 — SEMANTIC MUTATION CAMPAIGN for the bounded F01-F07 model.
// Clean baseline first, then every TL01-M mutation on an ISOLATED disposable copy.
// A mutant counts as KILLED only when `dafny verify` rejects it with a SEMANTIC
// error (postcondition/assertion); parse, type, import or toolchain failures
// are NOT kills.
//
// Run: bun tools/formal-verification/verification/twl-tl01.mutants.mjs

import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const MODEL =
	"tools/formal-verification/verification/twl-tl01.terminal-liveness-and-qualification-admission.dfy"
const source = readFileSync(MODEL, "utf8")

const MUTANTS = [
	{
		id: "TL01-M01",
		property: "F01",
		fault: "fresh required without a lawful route admitted (admission decision itself)",
		find: "  if o == Fresh && r == Required && !RouteEstablishable(r, f)",
		replace: "  if false && o == Fresh && r == Required && !RouteEstablishable(r, f)",
	},
	{
		id: "TL01-M02",
		property: "F01",
		fault: "mandatory requirement dropped across the admission decision",
		find: "function RequirementAfter(r: Requirement, a: Admission): Requirement { r }",
		replace: "function RequirementAfter(r: Requirement, a: Admission): Requirement { NotRequired }",
	},
	{
		id: "TL01-M03",
		property: "F03",
		fault: "executor registration alone establishes the route",
		find: "function RouteEstablishable(r: Requirement, f: RouteFacts): bool {\n  f.executorPresent && f.workspaceAuthorized &&\n    ((r == Required && f.demonstrationAuthorized) || f.localContractAuthorized)\n}",
		replace: "function RouteEstablishable(r: Requirement, f: RouteFacts): bool {\n  f.executorPresent\n}",
	},
	{
		id: "TL01-M04",
		property: "F03",
		fault: "denied dispatch counted as admissible with no independent host route",
		find: "  case OFail => Observed(Recovery(ra, false, ra))",
		replace: "  case OFail => Observed(Recovery(true, false, true))",
	},
	{
		id: "TL01-M05",
		property: "F03",
		fault: "stale/foreign result treated as current repair evidence",
		find: "  case OStale => Observed(Recovery(ra, false, ra))",
		replace: "  case OStale => Observed(Recovery(false, false, true))",
	},
	{
		id: "TL01-M06",
		property: "F02",
		fault: "attestation substitutes for trusted executable PASS",
		find: "predicate PositiveObservation(o: Observ) { o == OPass }",
		replace:
			"predicate PositiveObservation(o: Observ) { o == OPass || o == OAttested }",
	},
	{
		id: "TL01-M07",
		property: "F02",
		fault: "stale/wrong-subject/untrusted PASS authorizes qualified success",
		find: "predicate PositiveObservation(o: Observ) { o == OPass }",
		replace:
			"predicate PositiveObservation(o: Observ) { o == OPass || o == OStale || o == OWrongSubject || o == OUntrusted }",
	},
	{
		id: "TL01-M08",
		property: "F03/F04",
		fault: "unknown/incomplete recovery observed as known impossible",
		find: '  else if w.recoveryUnknown then Continue("qualification_recovery_unknown")',
		replace: "  else if w.recoveryUnknown then Terminate(DeadEndReason)",
	},
	{
		id: "TL01-M09",
		property: "F04",
		fault: "ignore actually eligible authorized producer (stop anyway)",
		find: '    if r.producerAvailable then Continue("qualification_producer_available")',
		replace: "    if r.producerAvailable then Terminate(DeadEndReason)",
	},
	{
		id: "TL01-M10",
		property: "F04",
		fault: "ignore actual pending verification (stop anyway)",
		find: '    else if r.verificationPending then Continue("qualification_verification_pending")',
		replace: "    else if r.verificationPending then Terminate(DeadEndReason)",
	},
	{
		id: "TL01-M11",
		property: "F04/F07",
		fault: "requested-only stop used as current applied terminal authority",
		find: "function StopIsApplied(a: StopAuthority): bool { a == AppliedCurrent }",
		replace:
			"function StopIsApplied(a: StopAuthority): bool { a == AppliedCurrent || a == RequestedOnly }",
	},
	{
		id: "TL01-M12",
		property: "F05",
		fault: "known TL01 dead end returns HOLD instead of unsuccessful stop",
		find: "    else Terminate(DeadEndReason)",
		replace: '    else Continue("qualification_hold")',
	},
	{
		id: "TL01-M13",
		property: "F05/F06",
		fault: "unchanged known dead end permits internal self-loop",
		find: "    if Decide(w).Terminate? then StopIssued else AtCompletionRejection",
		replace: "    AtCompletionRejection",
	},
	{
		id: "TL01-M14",
		property: "F06",
		fault: "counterfeit progress/reset rank without a transition",
		find: "  case StopIssued => 1",
		replace: "  case StopIssued => 2",
	},
	{
		id: "TL01-M15",
		property: "F02/F07",
		fault: "unsuccessful stop publishes success",
		find: "  case Terminate(_) => UnsuccessfulStop",
		replace: "  case Terminate(_) => QualifiedSuccess",
	},
	{
		id: "TL01-M16",
		property: "F07",
		fault: "suppress lawful current qualified success",
		find: "  if w.observ == OPass then Incumbent",
		replace: "  if w.observ == OPass then Terminate(DeadEndReason)",
	},
]

function verify(file) {
	const r = spawnSync("dafny", ["verify", file], { encoding: "utf8" })
	const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`
	return { status: r.status ?? -1, out }
}

function classify(out) {
	const tail = out.replace(/\s+/g, " ").trim().slice(-200)
	if (/\d+ parse errors detected/.test(out)) return { verdict: "invalid", why: `parse: ${tail}` }
	if (/\d+ resolution\/type errors detected/.test(out)) return { verdict: "invalid", why: `resolution: ${tail}` }
	const summary = /Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(out)
	const errors = summary ? Number(summary[2]) : null
	if (errors === null) return { verdict: "invalid", why: `no-summary: ${tail}` }
	if (errors > 0) {
		const line = /(Error:[^\n]*)/.exec(out)
		return { verdict: "killed", why: line ? line[1].slice(0, 110) : "semantic-error" }
	}
	return { verdict: "survived", why: `0 errors (${summary[0].trim()})` }
}

// ---------------------------------------------------------------------------
// INTENDED-OBLIGATION ATTRIBUTION
// ---------------------------------------------------------------------------
// "Some semantic error" is NOT a kill. The ACT requires the verification to
// genuinely fail at the OBLIGATION the fault was designed to reach, so the
// diagnostic line numbers are mapped back to the lemma family they belong to.
const LEMMA_LINES = (() => {
	const lines = source.split("\n")
	const at = []
	for (let i = 0; i < lines.length; i += 1) {
		const m = /^lemma\s+([A-Za-z0-9_]+)/.exec(lines[i])
		if (m) at.push({ name: m[1], line: i + 1 })
	}
	return at
})()

/** The family (F01..F07) or witness name the given source line belongs to. */
function familyOf(line) {
	let name = null
	for (const entry of LEMMA_LINES) {
		if (entry.line <= line) name = entry.name
		else break
	}
	if (name === null) return null
	// ACT-CLINEMM-TWL-TL01-C2 (W2): the extended model names its admission-domain
	// lemmas `F01C2_*` / `F03C2_*` / `F05C2_*` so they cannot collide with the
	// incumbent `F01_*`..`F07_*` obligations. Attribution must reduce BOTH forms
	// to the same family; otherwise a genuine C2 kill reads as misattributed.
	const m = /^([A-Z][0-9]{2})(?:C2)?_/.exec(name)
	return m ? m[1] : name
}

/** The families whose obligations the verifier ACTUALLY reported as failing. */
function failingFamilies(out) {
	const set = new Set()
	const re = /\((?:(\d+),\d+)\): (?:Error|Related location)/g
	let m
	while ((m = re.exec(out)) !== null) {
		const f = familyOf(Number(m[1]))
		if (f !== null) set.add(f)
	}
	return [...set].sort()
}

/** The derived aggregation the composed campaign consumes. */
function summarise(baselineVerdict, verdicts) {
	return {
		declared: verdicts.length,
		all_killed: baselineVerdict === "survived" && verdicts.every((v) => v === "killed"),
	}
}

const dir = mkdtempSync(join(tmpdir(), "twl-tl01-mutants-"))
const rows = []

const basePath = join(dir, "baseline.dfy")
writeFileSync(basePath, source, "utf8")
const base = verify(basePath)
const baseClass = classify(base.out)
rows.push(`BASELINE|${baseClass.verdict === "survived" ? "clean" : baseClass.verdict}|${baseClass.why}`)

let allKilled = baseClass.verdict === "survived"
const verdicts = []
for (const m of MUTANTS) {
	const hits = source.split(m.find).length - 1
	if (hits !== 1) {
		rows.push(`${m.id}|invalid|${m.property}|${m.fault}|mutation-site-count=${hits}`)
		verdicts.push("invalid")
		allKilled = false
		continue
	}
	const path = join(dir, `${m.id}.dfy`)
	writeFileSync(path, source.replace(m.find, m.replace), "utf8")
	const run = verify(path)
	const klass = classify(run.out)
	// ACT-CLINEMM-TWL-TL01 (W2): KILLED BY THE INTENDED OBLIGATION.
	//
	// "Some semantic error" is not this ACT's kill. The verifier must fail at
	// the OBLIGATION the fault was designed to reach — the family the mutant
	// declares. A kill whose failing lemma belongs to a different family is
	// MISATTRIBUTED and does NOT count; for the liveness mutants this is what
	// distinguishes a genuine ranking/bounded-progress failure from an
	// incidental safety assertion.
	let verdict = klass.verdict
	let why = klass.why
	let families = []
	if (verdict === "killed") {
		const intended = m.property.split("/")
		families = failingFamilies(run.out)
		if (!intended.some((f) => families.includes(f))) {
			verdict = "misattributed"
			why = `declared ${intended.join("/")} not among failing ${families.join(",") || "none"}`
		} else {
			why = `${klass.why} | failing=${families.join(",")}`
		}
	}
	if (verdict !== "killed") allKilled = false
	verdicts.push(verdict)
	rows.push(`${m.id}|${verdict}|${m.property}|${m.fault}|${why}`)
}

// ---------------------------------------------------------------------------
// NEGATIVE CONTROLS — the classifier must REJECT every non-qualifying outcome.
// None of these is a semantic kill and none may raise the kill count.
// ---------------------------------------------------------------------------
const controls = []
const control = (id, expected, actual, detail) =>
	controls.push({ id, expected, actual, ok: expected === actual, detail })

// NC01 — deliberately INVALID SYNTAX must classify `invalid`, never `killed`.
{
	const p = join(dir, "nc01-syntax.dfy")
	writeFileSync(p, `${source}\nlemma Broken( {\n`, "utf8")
	control("NC01-invalid-syntax", "invalid", classify(verify(p).out).verdict, "deliberate parse error")
}
// NC02 — deliberately RESOLUTION/TYPE error must classify `invalid`.
{
	const p = join(dir, "nc02-type.dfy")
	writeFileSync(p, `${source}\nfunction BadType(x: int): bool { x }\n`, "utf8")
	control("NC02-resolution-type", "invalid", classify(verify(p).out).verdict, "deliberate type error")
}
// NC03 — a SURVIVING / no-op mutation verifies clean and is NOT a kill.
{
	const find = "function Observe(w: World): RecoveryObservation {"
	const p = join(dir, "nc03-noop.dfy")
	writeFileSync(p, source.replace(find, "function Observe(w: World):  RecoveryObservation {"), "utf8")
	control("NC03-surviving-noop", "survived", classify(verify(p).out).verdict, "whitespace-only mutation")
}
// NC04 — a TIMEOUT / SPAWN FAILURE (missing input ⇒ no verifier summary) must
// classify `invalid`, not `killed`.
control(
	"NC04-spawn-failure",
	"invalid",
	classify(verify(join(dir, "nc04-absent.dfy")).out).verdict,
	"missing input file",
)
// NC05 — WRONG PROPERTY: a semantic fault whose failing lemma is NOT the
// declared family must be MISATTRIBUTED, never a kill.
{
	const m12 = MUTANTS.find((m) => m.id === "TL01-M12")
	const p = join(dir, "nc05-wrong-property.dfy")
	writeFileSync(p, source.replace(m12.find, m12.replace), "utf8")
	const run = verify(p)
	const failing = failingFamilies(run.out)
	const declaredElsewhere = "F07"
	const attributed = classify(run.out).verdict === "killed" && failing.includes(declaredElsewhere)
	control(
		"NC05-wrong-property",
		"misattributed",
		attributed ? "killed" : "misattributed",
		`declared ${declaredElsewhere}, actually failing ${failing.join(",")}`,
	)
}
// NC06 — OMITTED / EXTRA / DUPLICATE mutant in the roster is a defect, not a
// pass: the roster must be exactly the 16 declared ids, once each, and every
// one of them must have produced a row.
{
	const ids = MUTANTS.map((m) => m.id)
	const unique = new Set(ids).size === ids.length
	const complete =
		ids.length === 16 && ids.every((id, i) => id === `TL01-M${String(i + 1).padStart(2, "0")}`)
	const rowCount = rows.filter((r) => r.startsWith("TL01-M")).length
	control(
		"NC06-roster-integrity",
		"ok",
		unique && complete && rowCount === MUTANTS.length ? "ok" : "defect",
		`declared=${MUTANTS.length} rows=${rowCount} unique=${unique}`,
	)
}
// NC07 — a FALSE SUMMARY without raw evidence: the derived aggregation must
// refuse an all-killed claim over rows that contain a non-kill.
{
	const bad = [...verdicts.slice(0, 15), "invalid"]
	control(
		"NC07-false-summary",
		"false",
		String(summarise(baseClass.verdict, bad).all_killed),
		`rows=${bad.length} with one invalid`,
	)
}
// NC08 — an UNRESTORED / dirty baseline fails the campaign.
control(
	"NC08-dirty-baseline",
	"false",
	String(summarise("invalid", verdicts).all_killed),
	"baseline not clean",
)

const controlsOk = controls.every((c) => c.ok)
for (const row of rows) console.log(row)
for (const c of controls) {
	console.log(`CONTROL|${c.id}|expected=${c.expected}|actual=${c.actual}|ok=${c.ok}|${c.detail}`)
}
console.log(
	`CONTROLS|required=${controls.length}|passed=${controls.filter((c) => c.ok).length}|ok=${controlsOk}`,
)
console.log(
	`SUMMARY|baseline=${baseClass.verdict === "survived" ? "clean" : baseClass.verdict}|mutants=${MUTANTS.length}|all_killed=${allKilled}`,
)
process.exit(allKilled && controlsOk ? 0 : 1)
