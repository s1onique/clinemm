/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W5 benchmark runner.
 *
 * Measures every candidate and writes the raw benchmark receipt.
 *
 * Usage: bun tools/hep-qualification/src/run-benchmark.ts [--out <path>]
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { CelAdapter } from "./adapters/cel"
import { CelGoAdapter } from "./adapters/celgo"
import { CueAdapter } from "./adapters/cue"
import { DhallAdapter } from "./adapters/dhall"
import { SAMPLE_COUNT, benchmarkCandidate, type CandidateBenchmark } from "./benchmark"

const TOOL_ROOT = join(import.meta.dirname, "..")
const ACT_DIR = join(TOOL_ROOT, "..", "..", ".factory", "acts", "ACT-CLINEMM-HEP-FOUNDATION-01")

const hostDescription = {
	platform: `${process.platform}-${process.arch}`,
	cpu: "Apple M3 Max",
	cpus: 16,
	memoryGiB: 64,
	os: "macOS 14.7.4 (23H420)",
	runtime: `bun ${process.versions.bun}`,
}

const main = async (): Promise<void> => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0 && process.argv[outIndex + 1]
			? process.argv[outIndex + 1]
			: join(ACT_DIR, "BENCHMARK-RAW.json")

	const cue = CueAdapter.create()
	const dhall = DhallAdapter.create()

	const benchmarks: CandidateBenchmark[] = []
	benchmarks.push(
		await benchmarkCandidate(
			"CEL",
			"cel-js",
			"0.8.2",
			"in_process",
			() => new CelAdapter(),
			SAMPLE_COUNT,
		),
	)
	benchmarks.push(
		await benchmarkCandidate(
			"CEL-go",
			"cel-go",
			"0.26.1",
			"subprocess",
			() => new CelGoAdapter(),
			SAMPLE_COUNT,
		),
	)
	benchmarks.push(
		await benchmarkCandidate("CUE", "cue-cli", cue.implementationVersion, "subprocess", () => CueAdapter.create(), SAMPLE_COUNT),
	)
	benchmarks.push(
		await benchmarkCandidate(
			"Dhall",
			"dhall-cli",
			dhall.implementationVersion,
			"subprocess",
			() => DhallAdapter.create(),
			SAMPLE_COUNT,
		),
	)

	const payload = {
		act: "ACT-CLINEMM-HEP-FOUNDATION-01",
		workload: "W5",
		generatedBy: "tools/hep-qualification/src/run-benchmark.ts",
		methodology: {
			sampleCount: SAMPLE_COUNT,
			coldInitializationSampleCount: 10,
			separatedCosts: [
				"initialization: fresh process performing one complete compile+evaluate (comparable across execution models)",
				"compile: repeated compile() on a running adapter (includes evaluator start for subprocess candidates)",
				"evaluation: repeated evaluate() on a compiled policy in one running process",
			],
		},
		host: hostDescription,
		benchmarks,
	}
	mkdirSync(dirname(outPath), { recursive: true })
	writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`)
	for (const b of benchmarks) {
		process.stdout.write(
			`${b.language.padEnd(6)} ${b.executionModel.padEnd(11)} cold_med=${b.coldInitializationStats.medianMs.toFixed(1)}ms ` +
				`compile_med=${b.compileStats.medianMs.toFixed(1)}ms compile_p95=${b.compileStats.p95Ms.toFixed(1)}ms ` +
				`eval_med=${b.evaluationStats.medianMs.toFixed(3)}ms eval_p95=${b.evaluationStats.p95Ms.toFixed(3)}ms\n`,
		)
	}
	process.stdout.write(`wrote ${outPath}\n`)
}

if (import.meta.main) {
	await main()
}
