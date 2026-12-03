/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — comparative qualification runner.
 *
 * Executes the shared fixture suite against every candidate implementation and
 * writes LANGUAGE-QUALIFICATION.json.
 *
 * Usage: bun tools/hep-qualification/src/run.ts [--out <path>]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { ALL_FIXTURES, type Fixture, type WorkloadId } from "./contract"
import { CelAdapter } from "./adapters/cel"
import { CelGoAdapter } from "./adapters/celgo"
import { CueAdapter } from "./adapters/cue"
import { DhallAdapter } from "./adapters/dhall"
import { ALL_CAPABILITIES } from "./capabilities"
import { DEFAULT_LIMITS, type Adapter, type Decision, type ExecutionLimits } from "./adapters/types"

const TOOL_ROOT = join(import.meta.dirname, "..")
const POLICY_ROOT = join(TOOL_ROOT, "policies")

const WORKLOAD_FILES: Record<WorkloadId, string> = {
	"A.compaction": "compaction",
	"B.knowledge": "knowledge",
	"C.scheduling": "scheduling",
}

const EXTENSIONS: Record<string, string> = { cel: ".cel", cue: ".cue", dhall: ".dhall" }

const POLICY_LANGUAGE: Record<string, WorkloadId> = {
	cel: "A.compaction",
	cue: "A.compaction",
	dhall: "A.compaction",
}

export interface FixtureResult {
	readonly fixture: string
	readonly workload: WorkloadId
	readonly expected: unknown
	readonly observed: Decision | null
	readonly outcome: "MATCH" | "MISMATCH" | "EVALUATION_FAILURE" | "REJECTED" | "COMPILE_REJECTED"
	readonly detail?: string
}

export interface CandidateReport {
	readonly language: string
	readonly implementation: string
	readonly implementationVersion: string
	readonly limits: ExecutionLimits
	readonly compile: Record<WorkloadId, "ACCEPTED" | "REJECTED">
	readonly compileDetail: Record<string, string>
	readonly results: FixtureResult[]
	readonly matches: number
	readonly mismatches: number
	readonly failures: number
}

const loadPolicy = (language: string, workload: WorkloadId): string =>
	readFileSync(join(POLICY_ROOT, language, `${WORKLOAD_FILES[workload]}${EXTENSIONS[language]}`), "utf8")

const sameDecision = (expected: unknown, observed: Decision): boolean => JSON.stringify(expected) === JSON.stringify(observed)

export const runCandidate = async (
	adapter: Adapter,
	languageKey: string,
	limits: ExecutionLimits = DEFAULT_LIMITS,
): Promise<CandidateReport> => {
	const compile: Record<string, string> = {}
	const compileStatus: Record<string, string> = {}
	const results: FixtureResult[] = []

	for (const workload of Object.keys(WORKLOAD_FILES) as WorkloadId[]) {
		const source = loadPolicy(languageKey, workload)
		const compiled = adapter.compile(source, workload)
		if (compiled.kind === "REJECTED") {
			compileStatus[workload] = "REJECTED"
			compile[workload] = `REJECTED: ${compiled.reason} ${compiled.detail ?? ""}`.trim()
			for (const fixture of ALL_FIXTURES.filter((f) => f.workload === workload)) {
				results.push({
					fixture: fixture.id,
					workload,
					expected: fixture.expected,
					observed: null,
					outcome: "COMPILE_REJECTED",
					detail: compiled.reason,
				})
			}
			continue
		}
		compileStatus[workload] = "ACCEPTED"
		compile[workload] = `ACCEPTED (${compiled.sourceBytes} bytes)`

		for (const fixture of ALL_FIXTURES.filter((f) => f.workload === workload)) {
			const evaluated = adapter.evaluate(compiled, fixture.input, limits)
			if (evaluated.kind === "FAILURE") {
				results.push({
					fixture: fixture.id,
					workload,
					expected: fixture.expected,
					observed: null,
					outcome: "EVALUATION_FAILURE",
					detail: `${evaluated.reason} ${evaluated.detail ?? ""}`.trim(),
				})
				continue
			}
			const validated = adapter.validate(evaluated.decision, workload)
			if (validated.kind === "REJECTED") {
				results.push({
					fixture: fixture.id,
					workload,
					expected: fixture.expected,
					observed: evaluated.decision,
					outcome: "REJECTED",
					detail: `${validated.reason} ${validated.detail ?? ""}`.trim(),
				})
				continue
			}
			const observed = validated.decision
			results.push({
				fixture: fixture.id,
				workload,
				expected: fixture.expected,
				observed,
				outcome: sameDecision(fixture.expected, observed) ? "MATCH" : "MISMATCH",
			})
		}
	}

	await adapter.dispose()
	return {
		language: adapter.language,
		implementation: adapter.implementation,
		implementationVersion: adapter.implementationVersion,
		limits,
		compile: compileStatus as CandidateReport["compile"],
		compileDetail: compile,
		results,
		matches: results.filter((r) => r.outcome === "MATCH").length,
		mismatches: results.filter((r) => r.outcome === "MISMATCH").length,
		failures: results.filter((r) => r.outcome !== "MATCH").length,
	}
}

const main = async (): Promise<void> => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0 && process.argv[outIndex + 1]
			? process.argv[outIndex + 1]
			: join(TOOL_ROOT, "..", "..", ".factory", "acts", "ACT-CLINEMM-HEP-FOUNDATION-01", "LANGUAGE-QUALIFICATION.json")

	const cel = new CelAdapter()
	const celgo = new CelGoAdapter()
	const cue = CueAdapter.create()
	const dhall = DhallAdapter.create()

	const reports: CandidateReport[] = []
	reports.push(await runCandidate(cel, "cel"))
	reports.push(await runCandidate(celgo, "cel"))
	reports.push(await runCandidate(cue, "cue"))
	reports.push(await runCandidate(dhall, "dhall"))

	const payload = {
		act: "ACT-CLINEMM-HEP-FOUNDATION-01",
		workload: "W2",
		generatedBy: "tools/hep-qualification/src/run.ts",
		fixtureCount: ALL_FIXTURES.length,
		executionLimits: DEFAULT_LIMITS,
		capabilities: ALL_CAPABILITIES,
		reports,
	}
	mkdirSync(dirname(outPath), { recursive: true })
	writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`)
	for (const report of reports) {
		process.stdout.write(
			`${report.language.padEnd(6)} ${report.implementation.padEnd(11)} ${report.implementationVersion.padEnd(10)} matches=${report.matches} mismatches=${report.mismatches} other=${report.failures}\n`,
		)
	}
	process.stdout.write(`wrote ${outPath}\n`)
}

if (import.meta.main) {
	await main()
}
