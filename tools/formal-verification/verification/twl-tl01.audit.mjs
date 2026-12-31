// ACT-CLINEMM-TWL-TL01 — SEPARATE AUDIT of the bounded model and the
// executable oracle harness.
//
// It is a SEPARATE invocation (distinct from the model verification and the
// mutation campaign): it scans BOTH the model and the harness for forbidden
// constructs, asserts the F01-F07 theorem families are present, EXERCISES an
// explicit `dafny verify` on the model AND on the harness independently (not
// only via an include), and checks the harness enumerates a total denominator.
//
// Run: bun tools/formal-verification/verification/twl-tl01.audit.mjs

import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"

const MODEL =
	"tools/formal-verification/verification/twl-tl01.terminal-liveness-and-qualification-admission.dfy"
const HARNESS =
	"tools/formal-verification/verification/twl-tl01.oracle-harness.dfy"

const findings = []
const note = (m) => findings.push(m)

function stripComments(src) {
	return src.replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "")
}

function scanForbidden(label, path) {
	const raw = readFileSync(path, "utf8")
	const code = stripComments(raw)
	const forbidden = [
		["assume", /(^|[^A-Za-z_])assume(\s|$)/m],
		["{:axiom}", /\{:axiom\}/],
		["verify false", /verify\s+false/],
	]
	for (const [name, re] of forbidden) {
		if (re.test(code)) note(`${label}: forbidden construct '${name}'`)
	}
	return { raw, code }
}

const model = scanForbidden("model", MODEL)
const harness = scanForbidden("harness", HARNESS)

// F01-F07 theorem family presence.
for (const family of ["F01", "F02", "F03", "F04", "F05", "F06", "F07"]) {
	const re = new RegExp(`lemma\\s+${family}_`)
	if (!re.test(model.code)) note(`model: missing ${family} theorem family`)
}

// Non-vacuous positive witnesses present.
for (const witness of [
	"W_RedShapedDeadEnd",
	"W_CurrentPassing",
	"W_RecoverableRoute",
	"W_Pending",
	"W_Unknown",
	"W_NoQualificationRequirement",
	"W_StaleNoRoute",
]) {
	if (!new RegExp(`lemma\\s+${witness}\\s*\\(`).test(model.code)) note(`model: missing witness ${witness}`)
}

// Harness must print a derived denominator.
if (!/TL01_TOTAL=/.test(harness.code)) note("harness: missing TL01_TOTAL denominator")

function verify(file) {
	const r = spawnSync("dafny", ["verify", "--verification-time-limit", "60", file], {
		encoding: "utf8",
	})
	const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`
	const m = /Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(out)
	if (/parse errors detected/.test(out)) return { ok: false, why: "parse errors" }
	if (/resolution\/type errors detected/.test(out)) return { ok: false, why: "resolution/type errors" }
	if (!m) return { ok: false, why: "no verifier summary" }
	return { ok: Number(m[2]) === 0 && Number(m[1]) > 0, verified: Number(m[1]), errors: Number(m[2]) }
}

for (const [label, path] of [
	["model", MODEL],
	["harness", HARNESS],
]) {
	const v = verify(path)
	console.log(`VERIFY|${label}|verified=${v.verified ?? "?"}|errors=${v.errors ?? "?"}|ok=${v.ok}`)
	if (!v.ok) note(`${label}: verify not clean (${v.why ?? `errors=${v.errors}`})`)
}

for (const f of findings) console.log(`FINDING|${f}`)
console.log(`AUDIT|findings=${findings.length}`)
process.exit(findings.length === 0 ? 0 : 1)
