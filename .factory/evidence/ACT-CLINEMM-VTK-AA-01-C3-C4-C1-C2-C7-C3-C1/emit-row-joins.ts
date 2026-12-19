/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C1 (W2) — exact row-to-raw case join
 * extractor: prints, for the actual produced detail, every row's JOIN with the
 * ACTUAL matched assertion title read back from the raw Vitest report bytes.
 *
 * Usage: bun emit-row-joins.ts <runDir>
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { AA01_SUITES } from "../../../tools/formal-verification/verification/aa01c3c4.roster"

const runDir = resolve(process.argv[2] ?? ".")
const sha = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex")
const detailBytes = readFileSync(join(runDir, "correspondence-detail.txt"))
const detail = detailBytes.toString("utf8").split("\n").filter((l) => l.length > 0)

const groups = new Map<string, { report: string; sha: string }>()
for (const line of detail) {
	const m = /^GROUP (\S+) config=\S+ config_sha256=[0-9a-f]{64} cwd=\S+ exit=-?\d+ argv_sha256=[0-9a-f]{64} report=(\S+) report_sha256=([0-9a-f]{64})$/.exec(line)
	if (m !== null) groups.set(m[1]!, { report: m[2]!, sha: m[3]! })
}
const reports = new Map<string, { testResults: Array<{ name: string; assertionResults: Array<{ title: string; status: string }> }> }>()
for (const [key, g] of groups) {
	reports.set(key, JSON.parse(readFileSync(join(runDir, g.report), "utf8")))
}

const out: string[] = []
out.push(`DETAIL_SHA256=${sha(detailBytes)}`)
for (const [key, g] of groups) {
	const r = reports.get(key)!
	let total = 0
	for (const tr of r.testResults) total += tr.assertionResults.length
	out.push(`RAW_REPORT group=${key} file=${g.report} sha256=${g.sha} suites=${r.testResults.length} assertions=${total}`)
}
for (const line of detail) if (line.startsWith("PAIR ")) out.push(line)

const stripDelim = (t: string): string => t.trim().replace(/:+$/, "")
let joins = 0
for (const line of detail) {
	if (!line.startsWith("JOIN ")) continue
	const m = /^JOIN (\S+) suite=(\S+) case=(.+)$/.exec(line)
	if (m === null) throw new Error(`malformed JOIN: ${line}`)
	const [, rowId, suiteKey, caseId] = m
	const suite = AA01_SUITES[suiteKey as keyof typeof AA01_SUITES]
	const report = reports.get(suite.config)!
	const file = report.testResults.find((tr) => resolve(tr.name).endsWith(suite.path))
	if (file === undefined) throw new Error(`suite ${suite.path} not in report ${suite.config}`)
	const matches = file.assertionResults.filter((a) => {
		const t = a.title.trim()
		const p = stripDelim(caseId!)
		if (t === p) return true
		if (!t.startsWith(p)) return false
		const c = t.slice(p.length)[0]!
		return c === ":" || c === " " || c === "\t" || c === "—" || c === "–"
	})
	if (matches.length !== 1) throw new Error(`case ${caseId} matched ${matches.length}`)
	joins += 1
	out.push(`JOIN row=${rowId} suite=${suiteKey} file=${grepFile(groups, suite.config)} case=${caseId} assertion="${matches[0]!.title}" status=${matches[0]!.status}`)
}
out.push(`JOIN_TOTAL=${joins}`)
process.stdout.write(`${out.join("\n")}\n`)

function grepFile(map: Map<string, { report: string }>, key: string): string {
	return map.get(key)?.report ?? "?"
}
