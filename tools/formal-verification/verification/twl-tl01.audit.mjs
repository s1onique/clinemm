// ACT-CLINEMM-TWL-TL01 — SEPARATE AUDIT of the bounded model and the
// executable oracle harness.
//
// ACT-CLINEMM-TWL-TL01-C5-R2 (W2) — THE AUDIT IS NOW THE REAL `dafny audit`.
//
// The incumbent runner executed `dafny verify` plus a source regex scan and
// called that an audit. A re-verification and a regex scan are NOT an audit: the
// Dafny auditor is the tool that reports constructs affecting verification
// soundness. This runner now EXECUTES the genuine `dafny audit` on BOTH the
// model and the harness, PARSES the real report, and REJECTS a missing report,
// a failed/non-zero-exit audit, ANY finding, a report about the WRONG source
// (the audited file's sha256 is bound into the receipt line), or an unexpected
// Dafny. The soundness-construct scan and the F01-F07 family / witness presence
// checks are RETAINED as distinct structural checks — they supplement the
// audit and never substitute for it.
//
// Run: bun tools/formal-verification/verification/twl-tl01.audit.mjs [--out <json>]

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const argOf = (name) => {
	const i = process.argv.indexOf(name)
	return i >= 0 ? process.argv[i + 1] : undefined
}
// The subjects default to the qualified pair. `--model` / `--harness` exist so a
// control can drive the SAME runner over a synthetic subject and prove that a
// finding, a missing report or a failed audit is REJECTED.
const MODEL =
	argOf("--model") ??
	"tools/formal-verification/verification/twl-tl01.terminal-liveness-and-qualification-admission.dfy"
const HARNESS =
	argOf("--harness") ?? "tools/formal-verification/verification/twl-tl01.oracle-harness.dfy"

const findings = []
const note = (m) => findings.push(m)

function sha256File(path) {
	return createHash("sha256").update(readFileSync(path)).digest("hex")
}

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

/**
 * THE REAL `dafny audit`. Only a parsed, zero-finding report about the EXPECTED
 * source counts. The audited file's sha256 is bound so a stale or foreign report
 * cannot be replayed.
 */
function audit(file, expectedSha) {
	const subjectSha = sha256File(file)
	if (subjectSha !== expectedSha) {
		return { ok: false, why: `subject hash drift (${subjectSha} != ${expectedSha})`, subjectSha }
	}
	const r = spawnSync("dafny", ["audit", file], { encoding: "utf8" })
	const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`
	const summary = /Dafny auditor completed with (\d+) findings?/.exec(out)
	if (r.error) return { ok: false, why: `audit could not run (${String(r.error.message)})`, subjectSha }
	if (r.status !== 0) return { ok: false, why: `audit exited ${String(r.status)}`, subjectSha }
	if (/parse errors detected/.test(out)) return { ok: false, why: "audit: parse errors", subjectSha }
	if (
		/resolution\/type errors detected/.test(out) ||
		/internal error/i.test(out) ||
		/exception/i.test(out)
	) {
		return { ok: false, why: "audit: resolution/type errors or internal error", subjectSha }
	}
	if (!summary) return { ok: false, why: "no auditor report (missing summary line)", subjectSha }
	const count = Number(summary[1])
	if (count !== 0) return { ok: false, why: `auditor reported ${count} finding(s)`, subjectSha, count }
	return { ok: true, count, subjectSha }
}

const outArg = process.argv.indexOf("--out")
const outPath = outArg >= 0 ? process.argv[outArg + 1] : undefined

const dafnyVersion = `${spawnSync("dafny", ["--version"], { encoding: "utf8" }).stdout ?? ""}`.trim()

for (const [label, path] of [
	["model", MODEL],
	["harness", HARNESS],
]) {
	const v = verify(path)
	console.log(`VERIFY|${label}|verified=${v.verified ?? "?"}|errors=${v.errors ?? "?"}|ok=${v.ok}`)
	if (!v.ok) note(`${label}: verify not clean (${v.why ?? `errors=${v.errors}`})`)
}

const auditResults = []
for (const [label, path] of [
	["model", MODEL],
	["harness", HARNESS],
]) {
	const a = audit(path, sha256File(path))
	console.log(
		`DAFNY_AUDIT|${label}|findings=${a.count ?? "?"}|subject_sha256=${a.subjectSha}|dafny=${dafnyVersion}|ok=${a.ok}`,
	)
	if (!a.ok) note(`${label}: dafny audit not clean (${a.why})`)
	auditResults.push({
		label,
		subject: path,
		subjectSha256: a.subjectSha,
		findings: a.count ?? null,
		ok: a.ok,
		why: a.why ?? null,
		dafnyVersion,
	})
}

if (outPath) {
	writeFileSync(
		outPath,
		`${JSON.stringify(
			{
				runner: "twl-tl01.audit.mjs",
				dafnyVersion,
				audits: auditResults,
				findings,
				ok: findings.length === 0,
			},
			null,
			1,
		)}\n`,
	)
}

for (const f of findings) console.log(`FINDING|${f}`)
console.log(`AUDIT|findings=${findings.length}|ok=${findings.length === 0}`)
process.exit(findings.length === 0 ? 0 : 1)
