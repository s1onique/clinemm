/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — W5 measurements.
 *
 * Measures the host/evaluator latency and the resource footprint of the
 * ACTUAL reusable host, and records the exact dependency and artefact
 * identities the qualified host is bound to.
 *
 * The evaluator's OWN execution time and the total HOST-VISIBLE latency are
 * reported separately: they are different quantities, and a reader must not
 * be able to confuse them.
 *
 * Usage:
 *   bun sdk/packages/policy-host/scripts/run-measurements.ts [--out <path>]
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { createHash } from "node:crypto"
import { dirname, join } from "node:path"
import { createAdmissionRecord, type AdmissionRegistry } from "../src/admission"
import { computeEvaluatorArtifactIdentity } from "../src/artifacts"
import { TrustedPolicyHost } from "../src/host"
import { BoundedEvaluatorTransport, CONTRACT_VERSION, resolveNodeBinary } from "../src/transport"

const AUTHORITY = { id: "operator", description: "the repository operator" }
const VERIFIER = "hep-domain-verifier-v1"

const VALID_POLICY = `
h.measurementAvailable && h.pressureHigh
  ? (h.experimentActive ? (h.atWorkBoundary ? "COMPACT" : "DEFER") : "COMPACT")
  : "USE_DEFAULT"
`

const STATE = {
	measurementAvailable: true,
	pressureHigh: true,
	experimentActive: false,
	atWorkBoundary: false,
}

interface LatencySample {
	readonly phase: "admission_compile" | "evaluation"
	readonly hostVisibleMs: number
	readonly evaluatorMs: number | null
	readonly childRssBytes: number | null
	readonly childHeapLimitBytes: number | null
}

const percentile = (values: readonly number[], p: number): number => {
	if (values.length === 0) return 0
	const sorted = [...values].sort((a, b) => a - b)
	const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
	return sorted[index]
}

const main = async () => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0
			? process.argv[outIndex + 1]
			: join(
					import.meta.dirname,
					"..",
					"..",
					"..",
					"..",
					".factory",
					"acts",
					"ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01",
					"MEASUREMENTS.json",
				)

	const root = mkdtempSync(join(tmpdir(), "hep-measure-registry-"))
	const registry: AdmissionRegistry = { root, authority: AUTHORITY, verifierIdentity: VERIFIER }
	writeFileSync(
		join(root, "policy.json"),
		`${JSON.stringify(
			createAdmissionRecord({
				source: VALID_POLICY,
				hook: "compaction",
				contractVersion: CONTRACT_VERSION,
				authority: AUTHORITY,
				verifierIdentity: VERIFIER,
			}),
			null,
			2,
		)}\n`,
		"utf8",
	)

	const artifact = computeEvaluatorArtifactIdentity()
	const compileSamples: LatencySample[] = []
	const evaluateSamples: LatencySample[] = []
	const ITERATIONS = 20

	// The host's OWN end-to-end path, measured through the public API.
	const host = new TrustedPolicyHost({ registry })
	for (let index = 0; index < ITERATIONS; index += 1) {
		const result = await host.decide({
			source: VALID_POLICY,
			state: STATE,
			invocation: {
				taskId: "measure",
				sessionId: "measure",
				hookName: "PreCompact",
				revision: index + 1,
			},
		})
		evaluateSamples.push({
			phase: "evaluation",
			hostVisibleMs: result.elapsedMs,
			evaluatorMs: result.evaluatorMs,
			childRssBytes: null,
			childHeapLimitBytes: null,
		})
	}
	await host.dispose()

	// The transport's own phases, measured directly, so the child resource
	// footprint is observable.
	const transport = new BoundedEvaluatorTransport()
	for (let index = 0; index < ITERATIONS; index += 1) {
		const compiled = await transport.compile(VALID_POLICY, "compaction")
		compileSamples.push({
			phase: "admission_compile",
			hostVisibleMs: compiled.elapsedMs,
			evaluatorMs: compiled.child.evaluatorMs,
			childRssBytes: compiled.child.rssBytes,
			childHeapLimitBytes: compiled.child.heapLimitBytes,
		})
		const evaluated = await transport.evaluate(VALID_POLICY, "compaction", STATE)
		evaluateSamples.push({
			phase: "evaluation",
			hostVisibleMs: evaluated.elapsedMs,
			evaluatorMs: evaluated.child.evaluatorMs,
			childRssBytes: evaluated.child.rssBytes,
			childHeapLimitBytes: evaluated.child.heapLimitBytes,
		})
	}
	await transport.dispose()

	const summarise = (samples: readonly LatencySample[]) => {
		const hostVisible = samples.map((sample) => sample.hostVisibleMs)
		const evaluator = samples
			.map((sample) => sample.evaluatorMs)
			.filter((value): value is number => value !== null)
		const rss = samples
			.map((sample) => sample.childRssBytes)
			.filter((value): value is number => value !== null)
		return {
			samples: samples.length,
			hostVisibleMs: {
				p50: Number(percentile(hostVisible, 50).toFixed(3)),
				p95: Number(percentile(hostVisible, 95).toFixed(3)),
				min: Number(Math.min(...hostVisible).toFixed(3)),
				max: Number(Math.max(...hostVisible).toFixed(3)),
			},
			evaluatorMs: evaluator.length
				? {
						p50: Number(percentile(evaluator, 50).toFixed(3)),
						p95: Number(percentile(evaluator, 95).toFixed(3)),
						min: Number(Math.min(...evaluator).toFixed(3)),
						max: Number(Math.max(...evaluator).toFixed(3)),
					}
				: null,
			childRssBytes: rss.length ? { p50: percentile(rss, 50), max: Math.max(...rss) } : null,
		}
	}

	// The exact dependency identity: the installed CEL package.
	const celPackagePath = join(
		import.meta.dirname,
		"..",
		"node_modules",
		"@marcbachmann",
		"cel-js",
		"package.json",
	)
	const celPackage = JSON.parse(readFileSync(celPackagePath, "utf8")) as {
		version?: string
		license?: string
	}
	const celLibDigest = createHash("sha256")
	for (const entry of artifact.closure.filter((item) => item.path.startsWith("cel/"))) {
		celLibDigest.update(`${entry.path}${entry.sha256}\n`, "utf8")
	}

	const payload = {
		act: "ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01",
		phase: "W5",
		runtime: resolveNodeBinary(),
		iterations: ITERATIONS,
		latency: {
			admissionCompile: summarise(compileSamples),
			evaluation: summarise(evaluateSamples),
			note: "hostVisibleMs is the total latency the host observed; evaluatorMs is the evaluator process's own execution time. They are different quantities and are reported separately.",
		},
		dependencies: {
			evaluatorImplementation: artifact.implementation,
			evaluatorPackageVersion: celPackage.version ?? "unknown",
			evaluatorPackageLicense: celPackage.license ?? "unknown",
			evaluatorClosureDigest: artifact.closureDigest,
			evaluatorClosureFileCount: artifact.closure.length,
			evaluatorCelModuleDigest: celLibDigest.digest("hex"),
		},
		artifacts: {
			implementation: artifact.implementation,
			closureDigest: artifact.closureDigest,
			closureEntries: artifact.closure.map((entry) => ({
				path: entry.path,
				sha256: entry.sha256,
				bytes: entry.bytes,
			})),
		},
	}
	rmSync(root, { recursive: true, force: true })
	mkdirSync(dirname(outPath), { recursive: true })
	writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8")
	process.stdout.write(`${outPath}\n`)
}

await main()

