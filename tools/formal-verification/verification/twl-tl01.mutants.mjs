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
		fault: "required config without a lawful route admitted for engineering rounds",
		find: "  else ObserveBranch(w.observ, w.route)",
		replace: "  else ObserveBranch(w.observ, true)",
	},
	{
		id: "TL01-M02",
		property: "F01",
		fault: "mandatory requirement dropped when route absent",
		find: "  if w.requirement != Required then NoRecovery",
		replace: "  if w.requirement != Required || !w.route then NoRecovery",
	},
	{
		id: "TL01-M03",
		property: "F03",
		fault: "executor registration alone declares producer reachable",
		find: "  else ObserveBranch(w.observ, w.route)",
		replace: "  else ObserveBranch(w.observ, w.executorRegistered)",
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

const dir = mkdtempSync(join(tmpdir(), "twl-tl01-mutants-"))
const rows = []

const basePath = join(dir, "baseline.dfy")
writeFileSync(basePath, source, "utf8")
const base = verify(basePath)
const baseClass = classify(base.out)
rows.push(`BASELINE|${baseClass.verdict === "survived" ? "clean" : baseClass.verdict}|${baseClass.why}`)

let allKilled = baseClass.verdict === "survived"
for (const m of MUTANTS) {
	const hits = source.split(m.find).length - 1
	if (hits !== 1) {
		rows.push(`${m.id}|invalid|${m.property}|${m.fault}|mutation-site-count=${hits}`)
		allKilled = false
		continue
	}
	const path = join(dir, `${m.id}.dfy`)
	writeFileSync(path, source.replace(m.find, m.replace), "utf8")
	const klass = classify(verify(path).out)
	if (klass.verdict !== "killed") allKilled = false
	rows.push(`${m.id}|${klass.verdict}|${m.property}|${m.fault}|${klass.why}`)
}

for (const row of rows) console.log(row)
console.log(`SUMMARY|baseline=${baseClass.verdict}|mutants=${MUTANTS.length}|all_killed=${allKilled}`)
process.exit(allKilled ? 0 : 1)
