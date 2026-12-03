/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — cold-initialization runner.
 *
 * Performs ONE complete compile+evaluate of one policy in a FRESH process, so
 * the benchmark can measure cold initialization (process start + module load +
 * evaluator start + parse + evaluate) for every candidate in the same way.
 *
 * Usage: bun src/cold-runner.ts <CEL|CUE|Dhall>
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { CelAdapter } from "./adapters/cel"
import { CelGoAdapter } from "./adapters/celgo"
import { CueAdapter } from "./adapters/cue"
import { DhallAdapter } from "./adapters/dhall"
import { DEFAULT_LIMITS } from "./adapters/types"

const POLICY_DIR = join(import.meta.dirname, "..", "policies")

const FILES: Record<string, string> = {
	CEL: "cel/compaction.cel",
	"CEL-go": "cel/compaction.cel",
	CUE: "cue/compaction.cue",
	Dhall: "dhall/compaction.dhall",
}

const language = process.argv[2]
if (!FILES[language]) {
	process.stderr.write(`usage: cold-runner.ts <CEL|CUE|Dhall>\n`)
	process.exit(2)
}

const source = readFileSync(join(POLICY_DIR, FILES[language]), "utf8")
const adapter =
	language === "CEL"
		? new CelAdapter()
		: language === "CEL-go"
			? new CelGoAdapter()
			: language === "CUE"
				? CueAdapter.create()
				: DhallAdapter.create()

const compiled = adapter.compile(source, "A.compaction")
if (compiled.kind === "REJECTED") {
	process.stderr.write(`compile rejected: ${compiled.reason}\n`)
	process.exit(1)
}
const evaluated = adapter.evaluate(
	compiled,
	{ measurementAvailable: true, pressureHigh: true, experimentActive: false, atWorkBoundary: false },
	DEFAULT_LIMITS,
)
if (evaluated.kind === "FAILURE") {
	process.stderr.write(`evaluation failed: ${evaluated.reason}\n`)
	process.exit(1)
}
process.stdout.write("ok\n")
