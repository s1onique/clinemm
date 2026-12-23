/**
 * ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01
 * W2 — correspondence comparator NEGATIVE CONTROLS.
 *
 * Feeds deliberately corrupted copies of the real inputs to the comparator and
 * asserts that EACH control is DETECTED (calculator exits non-zero). Proves the
 * comparator is not a rubber stamp.
 *
 * Controls: missing row, extra row, duplicate row, decision mismatch,
 * fabricated (non-OBSERVED) observation, roster key collapse.
 *
 * Usage: bun negative-controls.ts <oracle-rows.txt> <observed.json>
 */
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs"
import { execFileSync } from "node:child_process"
import { tmpdir } from "node:os"
import { join } from "node:path"

const [oraclePath, observedPath] = process.argv.slice(2)
if (!oraclePath || !observedPath) {
	console.error("usage: bun negative-controls.ts <oracle-rows.txt> <observed.json>")
	process.exit(2)
}

const COMPARATOR = join(import.meta.dir, "correspondence-compare.ts")
const dir = mkdtempSync(join(tmpdir(), "aa0514c1-neg-"))

function writeTmp(name: string, content: unknown): string {
	const p = join(dir, name)
	writeFileSync(p, typeof content === "string" ? content : JSON.stringify(content, null, 1))
	return p
}

function runComparator(oracleFile: string, observedFile: string): number {
	try {
		execFileSync(process.execPath, ["run", COMPARATOR, oracleFile, observedFile], {
			stdio: "pipe",
		})
		return 0
	} catch (e) {
		return (e as { status?: number }).status ?? 1
	}
}

const oracleText = readFileSync(oraclePath, "utf8")
const observedText = readFileSync(observedPath, "utf8")
const observed = JSON.parse(observedText) as { rows: Array<Record<string, unknown>> }

const controls: Array<{ name: string; oracle: string; observed: string }> = []

// 1. missing required row (drop the M03/C3 oracle line)
controls.push({
	name: "missing_row",
	oracle: oracleText.split("\n").filter((l) => !(l.includes("|M03|C3_task_all|"))).join("\n"),
	observed: observedText,
})

// 2. extra unexpected row (append a bogus key row)
controls.push({
	name: "extra_row",
	oracle: `${oracleText}\nAA0514C1_ROW|M09|C1_safe_only|expected_decision=ask|authority=UNKNOWN`,
	observed: observedText,
})

// 3. duplicate row (append duplicate of M01/C1)
const m01line = oracleText.split("\n").find((l) => l.includes("|M01|C1_safe_only|"))!
controls.push({
	name: "duplicate_row",
	oracle: `${oracleText}\n${m01line}`,
	observed: observedText,
})

// 4. decision mismatch (flip M01/C3 oracle expected to allow)
controls.push({
	name: "decision_mismatch",
	oracle: oracleText.replace(
		"AA0514C1_ROW|M01|C3_task_all|expected_decision=ask",
		"AA0514C1_ROW|M01|C3_task_all|expected_decision=allow",
	),
	observed: observedText,
})

// 5. fabricated observation (mark M02/C2 as CONTEXT_UNAVAILABLE)
const fabObs = JSON.parse(observedText) as { rows: Array<Record<string, unknown>> }
for (const r of fabObs.rows) {
	if (r.key === "M02" && r.context === "C2_manual") r.evidence_completeness = "CONTEXT_UNAVAILABLE"
}
controls.push({ name: "fabricated_observation", oracle: oracleText, observed: JSON.stringify(fabObs, null, 1) })

// 6. roster key collapse (rename M05 -> M04 in observed)
const collapseObs = JSON.parse(observedText) as { rows: Array<Record<string, unknown>> }
for (const r of collapseObs.rows) if (r.key === "M05") r.key = "M04"
controls.push({ name: "roster_collapse", oracle: oracleText, observed: JSON.stringify(collapseObs, null, 1) })

const results: Array<{ control: string; exit: number; detected: boolean }> = []
for (const c of controls) {
	const of = writeTmp(`${c.name}.oracle.txt`, c.oracle)
	const pf = writeTmp(`${c.name}.observed.json`, c.observed)
	const exit = runComparator(of, pf)
	results.push({ control: c.name, exit, detected: exit !== 0 })
}

const allDetected = results.every((r) => r.detected)
console.log(JSON.stringify({ all_detected: allDetected, detected: results.filter((r) => r.detected).length, total: results.length, results }, null, 1))
process.exit(allDetected ? 0 : 1)
