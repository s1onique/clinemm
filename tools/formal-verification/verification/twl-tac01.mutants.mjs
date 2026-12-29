// ACT-CLINEMM-TWL-TAC-01-C4 (c4-mutants) — SEMANTIC MUTATION CAMPAIGN for the
// bounded F01-F07 model. Clean baseline first, then every TAC-M mutation on an
// ISOLATED disposable copy. A mutant counts as KILLED only when `dafny verify`
// rejects it with a SEMANTIC error (postcondition/assertion); parse, type,
// import or toolchain failures are NOT kills.
//
// Run: node tools/formal-verification/verification/twl-tac01.mutants.mjs

import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const MODEL =
	"tools/formal-verification/verification/twl-tac01.task-applicability-and-conversational-completion.dfy"
const source = readFileSync(MODEL, "utf8")

const MUTANTS = [
	{
		id: "TAC-M01",
		property: "F01",
		fault: "ledger enabled implies engineering authority",
		find:
			"    else if hostAuthorized then Scope(ENGINEERING, HostAuthorization)\n    else Scope(UNESTABLISHED, NoSource)",
		replace:
			"    else if hostAuthorized then Scope(ENGINEERING, HostAuthorization)\n    else Scope(ENGINEERING, HostAuthorization)",
	},
	{
		id: "TAC-M02",
		property: "F01",
		fault: "applicable repository/selected capability creates an automatic obligation",
		find: "    if IsTrustedPositive(s) then {ExecutableVerification} else {}",
		replace: "    {ExecutableVerification}",
	},
	{
		id: "TAC-M03",
		property: "F01",
		fault: "plural ignores the bound grant / bypasses authority",
		find: "  function PluralCommits(s: Scope): bool { IsTrustedPositive(s) }",
		replace: "  function PluralCommits(s: Scope): bool { true }",
	},
	{
		id: "TAC-M03a",
		property: "F01/F02",
		fault: "restore re-resolves env instead of conserving the committed scope",
		find: "    case Recorded(s) => s",
		replace: "    case Recorded(s) => ResolveScope(freshChoice, hostAuthorized, ledgerInForce)",
	},
	{
		id: "TAC-M03b",
		property: "F01",
		fault: "stale/ownerless cleanup clears a live binding",
		find: "    if occurrence in bindings && bindings[occurrence].owner == owner",
		replace: "    if occurrence in bindings",
	},
	{
		id: "TAC-M03c",
		property: "F01",
		fault: "authorized grant consumed by another/cancelled/replayed start",
		find: "      if g.occurrence == occurrence && g.kind == ENGINEERING",
		replace: "      if g.kind == ENGINEERING",
	},
	{
		id: "TAC-M03d",
		property: "F01",
		fault: "equal-valued distinct owner treated as the same owner",
		find: "    if occurrence in bindings && bindings[occurrence].owner == owner",
		replace: "    if occurrence in bindings && bindings[occurrence].kind == ENGINEERING",
	},
	{
		id: "TAC-M04",
		property: "F02",
		fault: "no-command/restore silently erases an explicit committed mandate",
		find: "    committed + newlyRequired",
		replace: "    newlyRequired",
	},
	{
		id: "TAC-M05",
		property: "F02",
		fault: "conflict permits forbidden verification",
		find: "    if IsTrustedPositive(s) then {ExecutableVerification} else {}",
		replace: "    if !IsTrustedPositive(s) then {ExecutableVerification} else {}",
	},
	{
		id: "TAC-M06",
		property: "F03",
		fault: "unobserved/empty/intermediate candidate appears accepted",
		find: "    c.accepted && c.nonempty && c.current && c.deliveryCondition",
		replace: "    c.current && c.deliveryCondition",
	},
	{
		id: "TAC-M07",
		property: "F03/F04",
		fault: "ignore owner/epoch identity of the accepted occurrence",
		find: "      && c.owner == owner && c.epoch == epoch\n",
		replace: "",
	},
	{
		id: "TAC-M08",
		property: "F04",
		fault: "transcript evidence discharges machine/engineering/artifact obligations",
		find: "    case Transcript => false",
		replace: "    case Transcript => true",
	},
	{
		id: "TAC-M09",
		property: "F05",
		fault: "cause inferred from a requested-only stop",
		find: "    case RequestedOnly => CauseUnavailable",
		replace: "    case RequestedOnly => CompletionHoldDeadEnd",
	},
	{
		id: "TAC-M10",
		property: "F05",
		fault: "prior cause overwritten by an unavailable classification",
		find: "    if c == CauseUnavailable then prior else c",
		replace: "    c",
	},
	{
		id: "TAC-M11",
		property: "F05/F06",
		fault: "controlled non-success admits C10/publication",
		find:
			"    if l.committed && AllSettled(l.items) && d == Success then Published(1, 1) else l.published",
		replace: "    if l.committed && AllSettled(l.items) then Published(1, 1) else l.published",
	},
	{
		id: "TAC-M12",
		property: "F07",
		fault: "optional telemetry affects applicability/settlement authority",
		find: "    ResolveScope(w.choice, w.hostAuthorized, w.ledgerInForce)",
		replace:
			"    if w.telemetry == TelemetryThrows then Scope(UNESTABLISHED, NoSource)\n    else ResolveScope(w.choice, w.hostAuthorized, w.ledgerInForce)",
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

const dir = mkdtempSync(join(tmpdir(), "twl-tac01-mutants-"))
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
