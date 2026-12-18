// ACT-CLINEMM-VTK-AA-01-C1 — W3 M-CAUSAL PRODUCTION CAUSAL-REVERSION PROBE.
//
// Isolated/ephemeral production mutant: it reverts ONLY the manual-base
// workspace-context preservation at the original repaired boundary in
// apps/vscode/src/sdk/sdk-tool-policies.ts, proves the production AA-01 witness
// fails (formerly eligible task-ALL command reverts to ASK with
// host_workspace_realpath_authority / no dispatch), then restores the exact
// original bytes and proves the same witness passes again. The source hash is
// checked before and after; no mutant remains tracked.
//
// Run from the repository root (bun on PATH):
//   AA01_CAUSAL_RECEIPT=<path> bun tools/formal-verification/verification/aa01.causal-reversion.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "../../..")
const SOURCE = join(REPO, "apps/vscode/src/sdk/sdk-tool-policies.ts")
const TEST_FILE = "src/sdk/__tests__/act-clinemm-vtk-aa-01.auto-approval-authority.test.ts"
const EXPECTED_OLD = `\t\t\tresolved = commandHostAuthorization({ mode: "manual", ...hostWorkspaceContext })`
const EXPECTED_NEW = `\t\t\tresolved = commandHostAuthorization({ mode: "manual" })`
const DISCRIMINATOR = "host_workspace_realpath_authority"

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

function runTest(): { status: number | null; output: string } {
	const bunDir = dirname(process.execPath)
	const res = spawnSync(
		process.execPath,
		["x", "vitest", "run", "--config", "vitest.config.ts", TEST_FILE],
		{
			cwd: join(REPO, "apps/vscode"),
			encoding: "utf8",
			timeout: 600_000,
			env: { ...process.env, PATH: `${bunDir}:${process.env.PATH ?? ""}` },
		},
	)
	return { status: res.status, output: `${res.stdout ?? ""}\n${res.stderr ?? ""}` }
}

const original = readFileSync(SOURCE, "utf8")
const originalHash = sha256(original)
const matches = original.split(EXPECTED_OLD).length - 1
if (matches !== 1) {
	console.error(`CAUSAL_TARGET_MISMATCH matches=${matches}`)
	process.exit(1)
}

const baseline = runTest()
const baselineOk = baseline.status === 0
console.log(`CAUSAL_BASELINE ${baselineOk ? "PASS" : "FAIL"} exit=${String(baseline.status)}`)
if (!baselineOk) {
	console.error(baseline.output.slice(-3000))
	process.exit(1)
}

let mutantStatus: number | null = null
let mutantOutput = ""
let restoredHash = originalHash
let restorationOk = false
try {
	writeFileSync(SOURCE, original.replace(EXPECTED_OLD, EXPECTED_NEW), "utf8")
	const mutant = runTest()
	mutantStatus = mutant.status
	mutantOutput = mutant.output
	if (mutantStatus === 0) {
		console.error("CAUSAL_MUTANT_SURVIVED (production witness still passed under reversion)")
	} else if (!mutantOutput.includes(DISCRIMINATOR) && !/approved|ASK|pending/i.test(mutantOutput)) {
		console.error("CAUSAL_MUTANT_UNRECOGNIZED_FAILURE")
		console.error(mutantOutput.slice(-3000))
		mutantStatus = -1
	} else if (mutantStatus === null) {
		console.error("CAUSAL_MUTANT_TIMEOUT")
	}
} finally {
	writeFileSync(SOURCE, original, "utf8")
	restoredHash = sha256(readFileSync(SOURCE, "utf8"))
	restorationOk = restoredHash === originalHash
}

const after = runTest()
const afterOk = after.status === 0 && restorationOk
console.log(
	`CAUSAL_MUTANT ${mutantStatus !== 0 && mutantStatus !== null && mutantStatus !== -1 ? "KILLED" : "FAILED"} exit=${String(mutantStatus)} discriminator=${mutantOutput.includes(DISCRIMINATOR) ? "present" : "absent"}`,
)
console.log(
	`CAUSAL_RESTORATION ${afterOk ? "PASS" : "FAIL"} sha256=${restoredHash} before=${originalHash} exit=${String(after.status)}`,
)
if (!afterOk) console.error(after.output.slice(-3000))

const passed =
	baselineOk &&
	mutantStatus !== 0 &&
	mutantStatus !== null &&
	mutantStatus !== -1 &&
	mutantOutput.includes(DISCRIMINATOR) &&
	afterOk

const receiptPath = process.env.AA01_CAUSAL_RECEIPT
if (receiptPath) {
	const receipt = {
		act: "ACT-CLINEMM-VTK-AA-01-C1",
		witness: "aa01.causal-reversion.ts",
		source: "apps/vscode/src/sdk/sdk-tool-policies.ts",
		sourceSha256Before: originalHash,
		sourceSha256After: restoredHash,
		mutation: {
			oldText: 'resolved = commandHostAuthorization({ mode: "manual", ...hostWorkspaceContext })',
			newText: 'resolved = commandHostAuthorization({ mode: "manual" })',
		},
		test: `apps/vscode/${TEST_FILE}`,
		baselineExit: baseline.status,
		mutantExit: mutantStatus,
		mutantDiscriminator: DISCRIMINATOR,
		restorationExit: after.status,
		restorationOk,
		passed,
	}
	writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + "\n", "utf8")
}
console.log(`AA01_CAUSAL_REVERSION=${passed ? "PASS" : "FAIL"}`)
process.exit(passed ? 0 : 1)
