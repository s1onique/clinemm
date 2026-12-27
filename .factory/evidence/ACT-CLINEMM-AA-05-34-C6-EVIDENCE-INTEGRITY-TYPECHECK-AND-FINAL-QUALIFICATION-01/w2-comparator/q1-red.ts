// AA-05-34-C6 W2 RED reproduction.
// Runs the UNMODIFIED C5 comparator (c00b56d3...) against perturbed copies of the
// C5 runtime envelope (Git-blob copies) in an authorized /tmp scratch that
// reproduces the comparator's relative layout, and records the actual exit code
// and baseline.ok. A false accept is exit==0 AND baseline.ok==true.
//
// Usage: cd <scratch-root> && bun <this-file>
import { readFileSync, writeFileSync } from "node:fs"

const ENV_REL =
	".factory/evidence/ACT-CLINEMM-AA-05-34-C5-CAPTURE-FIRST-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01/w1-runtime/envelopes/DNE_RUNTIME/envelope-aa0534c5-w1-dne-run-2026-12-28t02.json"
const COMPARATOR = "c5-comparator.ts"

const baselineText = readFileSync(ENV_REL, "utf8")
const baselineObj = JSON.parse(baselineText)

type Case = { id: string; family: string; text: string }
const cases: Case[] = []

const clone = () => JSON.parse(JSON.stringify(baselineObj))
const asText = (o: unknown) => `${JSON.stringify(o, null, 2)}\n`

// Q1a: duplicate runtime row
{
	const o = clone()
	o.rows.push(JSON.parse(JSON.stringify(o.rows[0])))
	cases.push({ id: "Q1a_dup_row_identical", family: "Q1a", text: asText(o) })
}
{
	const o = clone()
	const conflict = JSON.parse(JSON.stringify(o.rows[0]))
	conflict.fields.catalogued = false
	o.rows = [conflict, ...o.rows]
	cases.push({ id: "Q1a_dup_row_conflicting_masked", family: "Q1a", text: asText(o) })
}
// Q1b: foreign nonempty run / invocation
{
	const o = clone()
	o.runId = "foreign-nonempty-run-2026"
	cases.push({ id: "Q1b_foreign_run_only", family: "Q1b", text: asText(o) })
}
{
	const o = clone()
	o.invocationId = "foreign-nonempty-invocation-2026"
	cases.push({ id: "Q1b_foreign_invocation_only", family: "Q1b", text: asText(o) })
}
{
	const o = clone()
	o.runId = "foreign-nonempty-run-2026"
	o.invocationId = "foreign-nonempty-invocation-2026"
	cases.push({ id: "Q1b_foreign_both", family: "Q1b", text: asText(o) })
}
// Q1c: substituted subject digests
{
	const o = clone()
	for (const k of Object.keys(o.subject)) o.subject[k] = "0".repeat(64)
	cases.push({ id: "Q1c_zero_digests", family: "Q1c", text: asText(o) })
}
{
	const o = clone()
	const k = Object.keys(o.subject)[0]
	o.subject[k] = `${o.subject[k].slice(0, 63)}${o.subject[k].endsWith("0") ? "1" : "0"}`
	cases.push({ id: "Q1c_one_wrong_digest", family: "Q1c", text: asText(o) })
}
{
	const o = clone()
	o.subject["apps/vscode/src/sdk/foreign-injected.ts"] = "a".repeat(64)
	cases.push({ id: "Q1c_extra_subject_key", family: "Q1c", text: asText(o) })
}
{
	const o = clone()
	delete o.subject[Object.keys(o.subject)[0]]
	cases.push({ id: "Q1c_missing_subject_key", family: "Q1c", text: asText(o) })
}
// Q1d: duplicate JSON property (raw-text edits so JSON.parse sees duplicate members)
{
	const t = baselineText.replace('"rowCount": 47,', '"rowCount": 47,\n  "rowCount": 47,')
	cases.push({ id: "Q1d_dup_rowcount_property", family: "Q1d", text: t })
}
{
	const t = baselineText.replace(
		'"catalogued": true,\n        "argv": "--version",',
		'"catalogued": true,\n        "catalogued": true,\n        "argv": "--version",',
	)
	cases.push({ id: "Q1d_dup_fields_identical", family: "Q1d", text: t })
}
{
	const t = baselineText.replace(
		'"catalogued": true,\n        "argv": "--version",',
		'"catalogued": false,\n        "catalogued": true,\n        "argv": "--version",',
	)
	cases.push({ id: "Q1d_dup_fields_conflicting_masked", family: "Q1d", text: t })
}

function runComparator(): { exit: number; baselineOk: boolean | null } {
	const r = Bun.spawnSync([process.execPath, COMPARATOR], { cwd: process.cwd(), stdout: "pipe", stderr: "pipe" })
	const out = r.stdout.toString()
	let baselineOk: boolean | null = null
	try {
		baselineOk = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1)).baseline.ok ?? null
	} catch {
		baselineOk = null
	}
	return { exit: r.exitCode ?? -1, baselineOk }
}

const results: Array<Record<string, unknown>> = []
writeFileSync(ENV_REL, baselineText, "utf8")
const baseRun = runComparator()
results.push({ id: "BASELINE", family: "baseline", exit: baseRun.exit, baselineOk: baseRun.baselineOk })

for (const c of cases) {
	writeFileSync(ENV_REL, c.text, "utf8")
	const run = runComparator()
	results.push({ id: c.id, family: c.family, exit: run.exit, baselineOk: run.baselineOk })
}
writeFileSync(ENV_REL, baselineText, "utf8")
console.log(JSON.stringify({ comparator: "unmodified C5 (c00b56d3...)", results }, null, 2))
