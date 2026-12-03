/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W6 shadow-witness runner.
 *
 * Drives the REAL production compaction seam, evaluates the SELECTED
 * language (CEL) against the seam's own published decision, and writes one
 * JSON receipt per execution to SHADOW-WITNESS.jsonl.
 *
 * NO production code is modified: the seam already publishes its decision and
 * its inputs through the existing observation-only diagnostics channel.
 *
 * The candidate decision is NEVER applied. The effective decision in every
 * receipt is the incumbent.
 *
 * Usage: bun tools/hep-qualification/src/run-shadow-witness.ts [--out <path>]
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { DEFAULT_LIMITS } from "./adapters/types"
import {
	driveProductionSeam,
	runShadowScenario,
	type ShadowScenario,
} from "./shadow-witness"

const TOOL_ROOT = join(import.meta.dirname, "..")
const ACT_DIR = join(TOOL_ROOT, "..", "..", ".factory", "acts", "ACT-CLINEMM-HEP-FOUNDATION-01")

/**
 * The candidate policies.
 *
 * The below-threshold seam publishes `shouldCompact=false`, so the incumbent
 * decision is `USE_DEFAULT`. The agreement policy reproduces it; the
 * disagreement policy does not.
 */
const SCENARIOS: ShadowScenario[] = [
	{
		name: "agreement",
		kind: "agreement",
		policySource: `h.measurementAvailable && h.pressureHigh
  ? (h.experimentActive ? (h.atWorkBoundary ? "COMPACT" : "DEFER") : "COMPACT")
  : "USE_DEFAULT"`,
	},
	{
		name: "disagreement",
		kind: "disagreement",
		policySource: `h.measurementAvailable ? "COMPACT" : "USE_DEFAULT"`,
	},
	{
		name: "invalid-policy",
		kind: "invalid",
		policySource: `this is not a valid cel expression ((`,
	},
	{
		name: "evaluator-failure",
		kind: "failure",
		policySource: `h.fieldThatDoesNotExist`,
	},
	{
		name: "evaluation-timeout",
		kind: "timeout",
		policySource: `h.measurementAvailable ? "COMPACT" : "USE_DEFAULT"`,
		limits: { ...DEFAULT_LIMITS, maxEvaluateMs: 0 },
	},
]

const main = async (): Promise<void> => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0 && process.argv[outIndex + 1]
			? process.argv[outIndex + 1]
			: join(ACT_DIR, "SHADOW-WITNESS.jsonl")

	// The DISARMED baseline: the same input with the observation channel off.
	// It is the reference against which "instrumentation preserves existing
	// behaviour" is measured.
	const disabledBaseline = await driveProductionSeam({
		messageChars: 600,
		traceEnabled: false,
		sessionId: "session-hep-shadow-disabled",
	})
	const context = {
		disabledBaseline: {
			compactedContinuation: disabledBaseline.compactedContinuation,
			diagnosticsCount: disabledBaseline.diagnosticsCount,
		},
	}

	const lines: string[] = []
	for (const scenario of SCENARIOS) {
		// Each execution drives the REAL seam again, armed, so the receipt
		// describes an actual production decision rather than a replay.
		const seam = await driveProductionSeam({
			messageChars: 600,
			traceEnabled: true,
			sessionId: `session-hep-shadow-${scenario.name}`,
		})
		const receipt = await runShadowScenario(scenario, seam, context)
		lines.push(JSON.stringify(receipt))
		process.stdout.write(
			`${scenario.name.padEnd(20)} incumbent=${receipt.incumbentDecision.padEnd(12)} ` +
				`candidate=${(receipt.candidateDecision ?? receipt.evaluationFailure ?? "none").padEnd(30)} ` +
				`effective=${receipt.effectiveDecision}\n`,
		)
	}

	mkdirSync(dirname(outPath), { recursive: true })
	writeFileSync(outPath, `${lines.join("\n")}\n`)
	process.stdout.write(`wrote ${outPath} (${lines.length} receipts)\n`)
}

if (import.meta.main) {
	await main()
}
