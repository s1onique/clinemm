/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W5 implementation benchmark.
 *
 * METHODOLOGY
 * -----------
 * Three costs are measured SEPARATELY, because they are not comparable
 * across candidates that differ in execution model:
 *
 *   initialization — a FRESH PROCESS that performs one complete
 *                     compile+evaluate of one policy, end to end. This is
 *                     the only apples-to-apples cold cost, because it
 *                     includes process start for the CLI candidates and
 *                     module load for the in-process candidate.
 *   compilation    — repeated compile() calls on an ALREADY RUNNING
 *                     adapter. For the CLI candidates this necessarily
 *                     includes spawning the CLI, so it is NOT a pure
 *                     parse cost; it is reported as "compile (including
 *                     evaluator start)".
 *   evaluation     — repeated evaluate() calls on an ALREADY COMPILED
 *                     policy, within one running process. This is the
 *                     warm in-process evaluation cost and IS comparable
 *                     across candidates.
 *
 * Host, runtime versions and sample counts are recorded with the results.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { CelAdapter } from "./adapters/cel"
import { CueAdapter } from "./adapters/cue"
import { DhallAdapter } from "./adapters/dhall"
import { DEFAULT_LIMITS, type Adapter } from "./adapters/types"
import { COMPACTION_FIXTURES } from "./contract"

export interface SampleStats {
	readonly count: number
	readonly medianMs: number
	readonly p95Ms: number
	readonly minMs: number
	readonly maxMs: number
}

export interface CandidateBenchmark {
	readonly language: string
	readonly implementation: string
	readonly implementationVersion: string
	readonly executionModel: "in_process" | "subprocess"
	readonly policySourceBytes: number
	readonly compileStats: SampleStats
	readonly evaluationStats: SampleStats
	readonly coldInitializationStats: SampleStats
	readonly policyDigestSha256: string
	readonly notes: string
}

const quantile = (sorted: readonly number[], q: number): number => {
	if (sorted.length === 0) return Number.NaN
	const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))
	return sorted[index]
}

export const stats = (samples: readonly number[]): SampleStats => {
	const sorted = [...samples].sort((a, b) => a - b)
	return {
		count: sorted.length,
		medianMs: quantile(sorted, 0.5),
		p95Ms: quantile(sorted, 0.95),
		minMs: sorted[0] ?? Number.NaN,
		maxMs: sorted[sorted.length - 1] ?? Number.NaN,
	}
}

export const median = (samples: readonly number[]): number => stats(samples).medianMs

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

const POLICY_DIR = join(import.meta.dirname, "..", "policies")

/**
 * The policy source measured for each candidate. cel-go and cel-js evaluate
 * the SAME CEL source, so they are measured on identical policy text.
 */
const POLICY_FILES: Record<string, { dir: string; file: string }> = {
	CEL: { dir: "cel", file: "compaction.cel" },
	"CEL-go": { dir: "cel", file: "compaction.cel" },
	CUE: { dir: "cue", file: "compaction.cue" },
	Dhall: { dir: "dhall", file: "compaction.dhall" },
}

const policySource = (language: string): string => {
	const entry = POLICY_FILES[language]
	if (!entry) throw new Error(`no benchmark policy for language ${language}`)
	return readFileSync(join(POLICY_DIR, entry.dir, entry.file), "utf8")
}

/** Number of samples per measured dimension. */
export const SAMPLE_COUNT = 25

/**
 * Benchmark one candidate across all measured dimensions.
 */
export const benchmarkCandidate = async (
	language: string,
	implementation: string,
	implementationVersion: string,
	executionModel: "in_process" | "subprocess",
	create: () => Adapter,
	sampleCount: number,
): Promise<CandidateBenchmark> => {
	const source = policySource(language)
	const input = COMPACTION_FIXTURES[1].input

	// Compilation cost (for subprocess candidates this includes evaluator start).
	const adapter = create()
	const compileSamples: number[] = []
	for (let i = 0; i < sampleCount; i += 1) {
		const started = performance.now()
		const compiled = adapter.compile(source, "A.compaction")
		compileSamples.push(performance.now() - started)
		if (compiled.kind === "REJECTED") {
			throw new Error(`compile rejected during benchmark: ${compiled.reason}`)
		}
	}

	// Warm in-process evaluation cost.
	const compiled = adapter.compile(source, "A.compaction")
	if (compiled.kind === "REJECTED") throw new Error("compile rejected during benchmark")
	const evaluationSamples: number[] = []
	for (let i = 0; i < sampleCount; i += 1) {
		const started = performance.now()
		const evaluated = adapter.evaluate(compiled, input, DEFAULT_LIMITS)
		evaluationSamples.push(performance.now() - started)
		if (evaluated.kind === "FAILURE") {
			throw new Error(`evaluation failed during benchmark: ${evaluated.reason}`)
		}
	}
	await adapter.dispose()

	// Cold initialization cost (fresh process, end to end).
	const coldInitializationStats = measureColdInitialization(language, Math.min(sampleCount, 10))

	return {
		language,
		implementation,
		implementationVersion,
		executionModel,
		policySourceBytes: Buffer.byteLength(source, "utf8"),
		compileStats: stats(compileSamples),
		evaluationStats: stats(evaluationSamples),
		coldInitializationStats,
		policyDigestSha256: sha256(source),
		notes:
			executionModel === "subprocess"
				? "compile includes spawning the evaluator CLI; evaluation is one CLI invocation"
				: "compile and evaluation are in-process",
	}
}

/**
 * Measure cold initialization: a FRESH PROCESS performing one complete
 * compile+evaluate of one policy. This is the only cost that is directly
 * comparable across candidates with different execution models.
 */
export const measureColdInitialization = (language: string, sampleCount: number): SampleStats => {
	const samples: number[] = []
	const runner = join(import.meta.dirname, "cold-runner.ts")
	for (let i = 0; i < sampleCount; i += 1) {
		const started = performance.now()
		execFileSync(process.execPath, [runner, language], {
			cwd: join(import.meta.dirname, ".."),
			stdio: ["ignore", "ignore", "pipe"],
		})
		samples.push(performance.now() - started)
	}
	return stats(samples)
}
