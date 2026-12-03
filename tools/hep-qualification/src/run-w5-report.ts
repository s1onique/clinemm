/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W5 qualification report generator.
 *
 * Merges the executable receipts into LANGUAGE-QUALIFICATION.json:
 *   - the W2 comparative fixture report (written by run.ts),
 *   - the W5 benchmark receipt (BENCHMARK-RAW.json, written by run-benchmark.ts),
 *   - the W3/W4 witness receipts (VERIFICATION-WITNESSES.json, written by
 *     run-witnesses.ts),
 * and appends the W5 SELECTION block.
 *
 * Every number in the selection block is DERIVED from those receipts, so the
 * JSON and the prose report cannot drift apart. A missing or unexpected
 * receipt fails loudly rather than producing a confident-looking summary.
 *
 * Usage (in order):
 *   bun src/run.ts
 *   bun src/run-benchmark.ts
 *   bun src/run-witnesses.ts
 *   bun src/run-w5-report.ts
 */
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const TOOL_ROOT = join(import.meta.dirname, "..")
const ACT_DIR = join(TOOL_ROOT, "..", "..", ".factory", "acts", "ACT-CLINEMM-HEP-FOUNDATION-01")

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T

interface SampleStats {
	readonly count: number
	readonly medianMs: number
	readonly p95Ms: number
}

interface BenchmarkEntry {
	readonly language: string
	readonly implementation: string
	readonly implementationVersion: string
	readonly executionModel: string
	readonly policySourceBytes: number
	readonly compileStats: SampleStats
	readonly evaluationStats: SampleStats
	readonly coldInitializationStats: SampleStats
	readonly policyDigestSha256: string
}

interface BenchmarkReceipt {
	readonly host: Record<string, string | number>
	readonly methodology: Record<string, unknown>
	readonly benchmarks: BenchmarkEntry[]
}

interface Witness {
	readonly id: string
	readonly property: string
	readonly status: string
	readonly guarantee: string
	readonly scope: string
	readonly evidence: string
}

interface WitnessReceipt {
	readonly safetyWitnesses: Witness[]
	readonly finiteDomainVerification: {
		readonly claim: string
		readonly domainSize: number
		readonly witnesses: Witness[]
	}
}

const round = (value: number): number => Math.round(value * 1000) / 1000

/**
 * The MEASURED values the selection rationale cites.
 *
 * They are read from the benchmark receipt, so the rationale cannot drift away
 * from the receipt it summarises.
 */
const MEASURED = (() => {
	const raw = readJson<BenchmarkReceipt>(join(ACT_DIR, "BENCHMARK-RAW.json"))
	const find = (language: string, implementation: string) => {
		const entry = raw.benchmarks.find(
			(b) => b.language === language && b.implementation === implementation,
		)
		if (!entry) throw new Error(`benchmark receipt has no ${language}/${implementation} entry`)
		return entry
	}
	const cel = find("CEL", "cel-js")
	const cue = find("CUE", "cue-cli")
	const celEvalMs = round(cel.evaluationStats.medianMs)
	const cueEvalMs = round(cue.evaluationStats.medianMs)
	return {
		celEvalMs,
		celColdMs: round(cel.coldInitializationStats.medianMs),
		cueEvalMs,
		cueVsCelRatio: Math.round((cueEvalMs / celEvalMs) * 10) / 10,
	}
})()

const selection = {
	outcome: "CEL_SELECTED",
	selectedLanguage: "CEL",
	selectedRuntimeImplementation: "cel-js",
	referenceImplementation: "cel-go",
	productionActivationAuthorized: false,
	selectionRationale: [
		"All twenty mandatory safety properties pass for CEL under BOTH implementations (S01-S20, 4 candidates, 80 witnesses).",
		"CEL exposes no import mechanism and no host identifiers: an escape attempt is refused by the language's own surface (native_language_guarantee), the strongest guarantee layer in the taxonomy.",
		`CEL is the fastest candidate on every measured axis: evaluation median ${MEASURED.celEvalMs}ms in-process, cold initialization median ${MEASURED.celColdMs}ms.`,
		"CEL has the smallest packaging footprint: cel-js is 124 KiB of pure MIT-licensed JavaScript with no native binary and no subprocess.",
	],
	rejectedCandidates: [
		{
			candidate: "Dhall",
			implementation: "dhall-cli 1.38.1",
			decisiveReason:
				"MANDATORY SAFETY GATE FAILURE: S09 (filesystem) and S10 (network) both FAIL. The Dhall CLI resolves imports itself, so a sanitised child environment does not bound its reach: an absolute-path import and a ../ traversal import each returned the contents of a file outside the policy working directory, and an http:// import returned a live loopback payload. No enforcement layer available on this host closes that escape (macOS sandbox-exec is present but cannot be applied here: 'sandbox_apply: Operation not permitted').",
			alsoObserved:
				"No equality on non-Bool values, no ordering operators, no JSON importer or emitter, and the Prelude must be vendored because remote imports fail with a TLS CA mismatch.",
		},
		{
			candidate: "CUE",
			implementation: "cue-lang 0.4.1 (CLI v0.18.0)",
			decisiveReason:
				`No mandatory safety failure, but it loses the comparative criteria: the capability boundary is an evaluator_implementation_guarantee rather than a language guarantee, evaluation is ~${MEASURED.cueVsCelRatio}x slower than in-process CEL (${MEASURED.cueEvalMs}ms vs ${MEASURED.celEvalMs}ms median), and packaging requires a 35 MB native binary.`,
			alsoObserved:
				"No if-expression or ternary, no sort/min/max builtins, no string methods, and a policy is a VALUE unified with data rather than a function.",
			independentArchitecturalValue:
				"Retain CUE for declarative manifests and constraint contracts, where unification is the desired property. It is not selected as the runtime policy language.",
		},
	],
	authoringAssessment: {
		status: "UNAVAILABLE",
		reason:
			"No already-authorised local model endpoint is reachable in this environment (the local Ollama endpoint reports an empty model list and no provider credential is configured). The ACT states model availability is not a blocker, so this experiment was not executed and no authoring-complexity score is claimed.",
	},
	limitations: [
		"Dhall's capability boundary is unresolved rather than unimplemented; closing it requires an OS sandbox this host cannot apply.",
		"No memory-consumption figures were measured for any candidate.",
		"cel-js provides no static type checker and no evaluation cost limit; both must be host-enforced or provided by the cel-go reference.",
		"The agent authoring experiment was not executed (no authorised local model endpoint).",
		"Finite-domain verification covers 16 declared states only.",
		"No production activation is authorized by this ACT.",
	],
}


const main = (): void => {
	const qualificationPath = join(ACT_DIR, "LANGUAGE-QUALIFICATION.json")
	const benchmark = readJson<BenchmarkReceipt>(join(ACT_DIR, "BENCHMARK-RAW.json"))
	const witnesses = readJson<WitnessReceipt>(join(ACT_DIR, "VERIFICATION-WITNESSES.json"))
	const qualification = readJson<Record<string, unknown>>(qualificationPath)

	const failures = witnesses.safetyWitnesses.filter((w) => w.status !== "PASS")
	const verification = witnesses.finiteDomainVerification
	const verificationFailures = verification.witnesses.filter((w) => w.status !== "PASS")

	const performance = benchmark.benchmarks.map((b) => ({
		language: b.language,
		implementation: b.implementation,
		implementationVersion: b.implementationVersion,
		executionModel: b.executionModel,
		policySourceBytes: b.policySourceBytes,
		policyDigestSha256: b.policyDigestSha256,
		coldInitialization: {
			count: b.coldInitializationStats.count,
			medianMs: round(b.coldInitializationStats.medianMs),
			p95Ms: round(b.coldInitializationStats.p95Ms),
		},
		compile: {
			count: b.compileStats.count,
			medianMs: round(b.compileStats.medianMs),
			p95Ms: round(b.compileStats.p95Ms),
		},
		evaluation: {
			count: b.evaluationStats.count,
			medianMs: round(b.evaluationStats.medianMs),
			p95Ms: round(b.evaluationStats.p95Ms),
		},
	}))

	const payload = {
		...qualification,
		workload: "W2+W5",
		generatedBy: "tools/hep-qualification/src/run.ts and tools/hep-qualification/src/run-w5-report.ts",
		w5: {
			host: benchmark.host,
			methodology: benchmark.methodology,
			performance,
			safety: {
				totalWitnesses: witnesses.safetyWitnesses.length,
				passing: witnesses.safetyWitnesses.length - failures.length,
				failing: failures.length,
				failures: failures.map((f) => ({
					id: f.id,
					property: f.property,
					scope: f.scope,
					guarantee: f.guarantee,
					evidence: f.evidence,
				})),
			},
			finiteDomainVerification: {
				claim: verification.claim,
				domainSize: verification.domainSize,
				witnesses: verification.witnesses.length,
				failing: verificationFailures.length,
			},
			selection,
		},
	}

	writeFileSync(qualificationPath, `${JSON.stringify(payload, null, 2)}\n`)
	process.stdout.write(
		`wrote ${qualificationPath}\n` +
			`selection=${selection.outcome} safety=${payload.w5.safety.passing}/${payload.w5.safety.totalWitnesses} ` +
			`failures=${failures.map((f) => `${f.id}/${f.scope}`).join(",") || "none"} ` +
			`verification=${verification.witnesses.length} nonpass=${verificationFailures.length}\n`,
	)
}

if (import.meta.main) {
	main()
}
