// ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01
// BOUNDED PERFORMANCE PROBE (no microbenchmark framework).
//
// Measures TWO distinct things on the REAL compiled Elm kernel through the
// REAL TypeScript bridge:
//   - cold: the first invocation in a fresh process (includes kernel module
//     evaluation / app init);
//   - warm: repeated invocations on the same process.
//
// Inputs: the actual incident fixture (N01), a lean alignment-only ACT (P01),
// an ordinary prose prompt (P03) and an oversized input (termination control).
//
// Usage: bun pag01.perf-probe.ts [samples] [--receipt out.json]
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { performance } from "node:perf_hooks"
import {
	hasStructuredActEnvelope,
	invokePromptWorkScopeAdmission,
	resetPromptWorkScopeAdmissionForTests,
	setPromptWorkScopeAdmissionKernelPath,
	getPromptWorkScopeAdmissionCounters,
} from "../../../apps/vscode/src/sdk/prompt-work-scope-admission"

const KERNEL_PATH = join(
	__dirname,
	"..",
	"..",
	"..",
	"apps",
	"vscode",
	"elm",
	"prompt-work-scope-admission",
	"vendor",
	"prompt-work-scope-admission.js",
)
const N01_TEXT = readFileSync(
	join(__dirname, "..", "..", "..", "apps", "vscode", "src", "sdk", "__tests__", "fixtures", "pag01", "n01-incident-act.md"),
	"utf8",
)

const P01_TEXT = `# ACT-CLINEMM-ALIGN-ONLY-01

**Date:** 2026-12-30
**Purpose:** Discard the abandoned local commits and align \`main\` exactly with \`origin/main\`.
**Target disposition:** D1 — \`ALIGNED\`
**Production delta:** NONE. **Formal-model delta:** NONE. **New commits:** NONE. **Push:** NONE.

## 0. Authority and observed custody

Verify the exact ref postcondition \`main == origin/main\` (0 ahead, 0 behind) and a clean tracked checkout.

## 1. Discard and align exactly

Relocate the local branch with the expected-old OID guard.
`

const P03_TEXT = "Explain the difference between Git and Dafny."

// ACT-CLINEMM-PAG-01-C1: representative LEGACY-format input (the byte-exact
// original PAG-01 ACT, historical envelope dialect).
const K01_TEXT = readFileSync(
	join(__dirname, "..", "..", "..", "apps", "vscode", "src", "sdk", "__tests__", "fixtures", "pag01", "k01-original-act.md"),
	"utf8",
)

function p95(samples: number[]): number {
	const sorted = [...samples].sort((a, b) => a - b)
	const idx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)
	return sorted[idx]
}

function median(samples: number[]): number {
	const sorted = [...samples].sort((a, b) => a - b)
	return sorted[Math.floor(sorted.length / 2)]
}

interface ProbeResult {
	readonly input: string
	readonly samples: number
	readonly coldMs: number
	readonly warmP50Ms: number
	readonly warmP95Ms: number
	readonly warmMaxMs: number
	readonly verdict: string
	readonly reason: string
}

async function probe(name: string, prompt: string, samples: number, resetKernel: boolean): Promise<ProbeResult> {
	if (resetKernel) resetPromptWorkScopeAdmissionForTests()
	setPromptWorkScopeAdmissionKernelPath(KERNEL_PATH)
	const structuredRequest = hasStructuredActEnvelope(prompt)
	const coldStart = performance.now()
	const first = await invokePromptWorkScopeAdmission({
		occurrenceId: `perf:${name}:cold`,
		lifecycle: "fresh_local",
		prompt,
		structuredRequest,
	})
	const coldMs = performance.now() - coldStart
	const warm: number[] = []
	let last = first
	for (let i = 0; i < samples; i++) {
		const t0 = performance.now()
		last = await invokePromptWorkScopeAdmission({
			occurrenceId: `perf:${name}:warm:${i}`,
			lifecycle: "fresh_local",
			prompt,
			structuredRequest,
		})
		warm.push(performance.now() - t0)
	}
	return {
		input: name,
		samples,
		coldMs: Number(coldMs.toFixed(3)),
		warmP50Ms: Number(median(warm).toFixed(3)),
		warmP95Ms: Number(p95(warm).toFixed(3)),
		warmMaxMs: Number(Math.max(...warm).toFixed(3)),
		verdict: last.kind === "decision" ? last.verdict : last.kind,
		reason: last.kind === "decision" ? last.reasonCode : last.reason,
	}
}

async function main(): Promise<void> {
	const sampleArg = process.argv[2] && /^\d+$/.test(process.argv[2]) ? Number.parseInt(process.argv[2], 10) : 50
	const receiptIdx = process.argv.indexOf("--receipt")
	const receiptPath = receiptIdx >= 0 ? process.argv[receiptIdx + 1] : undefined

	const results: ProbeResult[] = []
	// Cold measurement must be the VERY FIRST kernel invocation in the process.
	results.push(await probe("n01_incident", N01_TEXT, sampleArg, true))
	results.push(await probe("k01_legacy_original", K01_TEXT, sampleArg, false))
	results.push(await probe("p01_alignment_only", P01_TEXT, sampleArg, false))
	results.push(await probe("p03_ordinary_prose", P03_TEXT, sampleArg, false))
	results.push(await probe("oversized_input", `# ACT-OVERSIZE\n**Purpose:** x\n${"x".repeat(70_000)}`, 5, false))

	const counters = getPromptWorkScopeAdmissionCounters()
	const receipt = {
		check: "pag01.performance-probe",
		runtime: `bun ${Bun.version}`,
		platform: process.platform,
		arch: process.arch,
		nodeVersion: process.version,
		samplesPerInput: sampleArg,
		inputs: results,
		bridgeCounters: counters,
	}
	if (receiptPath) writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`)
	console.log(JSON.stringify(receipt, null, 2))
}

main().catch((err) => {
	console.error(err)
	process.exit(1)
})
