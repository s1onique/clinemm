/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — keep the report's measured numbers bound to
 * the benchmark receipt.
 *
 * LANGUAGE-QUALIFICATION.md quotes measured figures. When the benchmark is
 * re-run those figures can change, and a hand-copied number would silently
 * drift away from the receipt it summarises. This tool rewrites the quoted
 * figures FROM the receipt, so the document can never contradict its own
 * evidence.
 *
 * Usage: bun tools/hep-qualification/src/sync-report-numbers.ts
 */
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const TOOL_ROOT = join(import.meta.dirname, "..")
const ACT_DIR = join(TOOL_ROOT, "..", "..", ".factory", "acts", "ACT-CLINEMM-HEP-FOUNDATION-01")

interface Stats {
	readonly medianMs: number
	readonly p95Ms: number
}
interface Benchmark {
	readonly language: string
	readonly implementation: string
	readonly executionModel: string
	readonly compileStats: Stats
	readonly evaluationStats: Stats
	readonly coldInitializationStats: Stats
}

const bench = JSON.parse(readFileSync(join(ACT_DIR, "BENCHMARK-RAW.json"), "utf8")) as {
	benchmarks: Benchmark[]
}
const find = (language: string, implementation: string): Benchmark => {
	const entry = bench.benchmarks.find((b) => b.language === language && b.implementation === implementation)
	if (!entry) throw new Error(`benchmark receipt has no ${language}/${implementation} entry`)
	return entry
}

const mdPath = join(ACT_DIR, "LANGUAGE-QUALIFICATION.md")
let md = readFileSync(mdPath, "utf8")

for (const [language, implementation] of [
	["CEL", "cel-js"],
	["CEL-go", "cel-go"],
	["CUE", "cue-cli"],
	["Dhall", "dhall-cli"],
] as const) {
	const b = find(language, implementation)
	const bold = language === "CEL"
	const w = (s: string): string => (bold ? `**${s}**` : s)
	const row = `| ${language} (\`${implementation}\`) | ${b.executionModel === "in_process" ? "in-process" : "subprocess"} | ${w(`${b.coldInitializationStats.medianMs.toFixed(1)} ms`)} | ${w(`${b.compileStats.medianMs.toFixed(1)} / ${b.compileStats.p95Ms.toFixed(1)} ms`)} | ${w(`${b.evaluationStats.medianMs.toFixed(3)} / ${b.evaluationStats.p95Ms.toFixed(3)} ms`)} |`
	const existing = md.match(new RegExp(`^\\| ${language} \\(.*$`, "m"))
	if (!existing) throw new Error(`no table row for ${language}`)
	md = md.replace(existing[0], row)
}

const cel = find("CEL", "cel-js")
const cue = find("CUE", "cue-cli")
const celEval = cel.evaluationStats.medianMs
const cueEval = cue.evaluationStats.medianMs
const ratio = Math.round((cueEval / celEval) * 10) / 10

md = md.replace(
	/evaluation median [0-9.]+ ms in-process, cold initialization median [0-9.]+ ms\./g,
	`evaluation median ${celEval.toFixed(3)} ms in-process, cold initialization median ${cel.coldInitializationStats.medianMs.toFixed(1)} ms.`,
)
md = md.replace(
	/evaluation is ~[0-9.]+× slower than in-process CEL \([0-9.]+ ms vs [0-9.]+ ms median\)/g,
	`evaluation is ~${ratio}× slower than in-process CEL (${cueEval.toFixed(3)} ms vs ${celEval.toFixed(3)} ms median)`,
)
writeFileSync(mdPath, md)
process.stdout.write(
	`synced ${mdPath}: celEval=${celEval.toFixed(3)}ms cueEval=${cueEval.toFixed(3)}ms ratio=${ratio}x cold=${cel.coldInitializationStats.medianMs.toFixed(1)}ms\n`,
)
