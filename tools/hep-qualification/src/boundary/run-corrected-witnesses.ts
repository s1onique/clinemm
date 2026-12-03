/**
 * ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — corrected witness runner.
 *
 * Runs the corrected witness suite against BOTH boundaries:
 *
 *   1. the PREDECESSOR implementation (`cel-js@0.8.2`, in-process) — this is
 *      the RED run, which demonstrates that the masked witnesses really were
 *      masked;
 *   2. the CANDIDATE implementation (`@marcbachmann/cel-js@8.0.0`, typed
 *      admission + child-process evaluation).
 *
 * Usage:
 *   bun tools/hep-qualification/src/boundary/run-corrected-witnesses.ts \
 *     [--out <path>] [--only legacy|typed]
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { LegacyCelBoundary } from "./legacy-cel"
import { TypedCelBoundary } from "./typed-cel"
import { runCorrectedWitnesses, type BoundaryWitness } from "./witnesses"
import type { CelBoundary } from "./types"

const TOOL_ROOT = join(import.meta.dirname, "..", "..")
const DEFAULT_OUT = join(
	TOOL_ROOT,
	"..",
	"..",
	".factory",
	"acts",
	"ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01",
	"VERIFICATION-WITNESSES.json",
)

const arg = (name: string): string | undefined => {
	const index = process.argv.indexOf(`--${name}`)
	return index >= 0 ? process.argv[index + 1] : undefined
}

interface RunResult {
	readonly implementation: string
	readonly version: string
	readonly role: string
	readonly witnesses: readonly BoundaryWitness[]
	readonly passed: number
	readonly failed: number
}

const run = async (
	boundary: CelBoundary,
	role: string,
): Promise<RunResult> => {
	const witnesses = await runCorrectedWitnesses(boundary)
	await boundary.dispose()
	return {
		implementation: boundary.implementation,
		version: boundary.version,
		role,
		witnesses,
		passed: witnesses.filter((w) => w.status === "PASS").length,
		failed: witnesses.filter((w) => w.status !== "PASS").length,
	}
}

const main = async (): Promise<void> => {
	const only = arg("only")
	const runs: RunResult[] = []
	if (only !== "typed") {
		runs.push(await run(new LegacyCelBoundary(), "predecessor RED baseline"))
	}
	if (only !== "legacy") {
		runs.push(await run(new TypedCelBoundary(), "candidate"))
	}

	const payload = {
		act: "ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01",
		witnessSet: "corrected safety witnesses (S04, S13, S14, S16, S18, S19, S20)",
		note:
			"Each witness records the boundary it actually reached. A FAIL means the property was exercised and NOT established; it is not a pass.",
		runs,
	}
	const out = arg("out") ?? DEFAULT_OUT
	mkdirSync(dirname(out), { recursive: true })
	writeFileSync(out, `${JSON.stringify(payload, null, 2)}\n`)
	for (const result of runs) {
		process.stdout.write(`\n=== ${result.role}: ${result.implementation}@${result.version} ===\n`)
		for (const w of result.witnesses) {
			process.stdout.write(`[${w.status.padEnd(10)}] ${w.id} (${w.boundary}) ${w.property}\n`)
			process.stdout.write(`             ${w.evidence}\n`)
		}
		process.stdout.write(`-> ${result.passed} passed, ${result.failed} not passed\n`)
	}
	process.stdout.write(`\nwrote ${out}\n`)
}

await main()
