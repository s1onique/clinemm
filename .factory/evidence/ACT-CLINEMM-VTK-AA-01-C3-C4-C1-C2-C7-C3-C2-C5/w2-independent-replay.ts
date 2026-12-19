/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C5 — W2 INDEPENDENT ACCEPTANCE
 * AND EVIDENCE-INTEGRITY REPLAY.
 *
 * NOT a parallel qualification framework: it re-uses the incumbent canonical
 * validators ONLY and supplies the expected subject identity and the expected
 * invocation run INDEPENDENTLY of the artefacts:
 *
 *   bun w2-independent-replay.ts <runDir> <head40> <tree40> <invocationRun>
 *
 * Steps (each through the ACTUAL production validation entry point):
 *   1. validateAa01GateReceipt for ALL FOUR registered external layers
 *      (subject, model/gate source binding, registry markers, receipt keys,
 *      detail digest, raw per-phase artifacts). Correspondence is validated
 *      with the independently supplied run id and the mandatory six-scope
 *      guard left ON (default requireScopes=true).
 *   2. validateAa01NonMutantRecords with the production-mutation receipt run
 *      supplied INDEPENDENTLY.
 *   3. aa01AcceptedConcreteKills + deriveAa01ExecutedCoverage +
 *      assertAa01ExecutedCoverage against the committed required coverage
 *      contract (19 protections / 23 proof families).
 *
 * Exit 0 only when every step is accepted.
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"

const sha256 = (v: Buffer | string): string => createHash("sha256").update(v).digest("hex")

const runDir = resolve(process.argv[2] ?? "")
const head = process.argv[3] ?? ""
const tree = process.argv[4] ?? ""
const invocationRun = process.argv[5] ?? ""
if (!existsSync(runDir) || !/^[0-9a-f]{40}$/.test(head) || !/^[0-9a-f]{40}$/.test(tree) || invocationRun.length === 0) {
	process.stderr.write("FAIL-CLOSED: <runDir> <head40> <tree40> <invocationRun> are required\n")
	process.exit(4)
}

const gateModule = await import("../../../tools/formal-verification/gate/vtk-qualify.ts")
const kernels = await import("../../../tools/formal-verification/gate/kernels.ts")
const gate = gateModule as unknown as Record<string, unknown>
const target = (kernels as unknown as Record<string, unknown>).VTK_AA_01_TARGET as {
	externalGates: Array<{ gateId: string; receiptName: string }>
	proofMutantIds: readonly string[]
	productionMutantIds: readonly string[]
	requiredRowIds: readonly string[]
	rosterRowIds: readonly string[]
}
const validateGateReceipt = gate.validateAa01GateReceipt as (
	g: unknown,
	t: unknown,
	text: string,
	subject?: { head: string; tree: string },
	outDir?: string,
	options?: { requireScopes?: boolean; expectedRun?: string },
) => string
const validateNonMutant = gate.validateAa01NonMutantRecords as (
	outDir: string,
	subject?: { head: string; tree: string },
	expectedRun?: string,
) => { records: unknown[]; receiptSha256: string; detailSha256: string; runId: string }
const acceptedKills = gate.aa01AcceptedConcreteKills as (outDir: string, t: unknown) => unknown[]
const deriveCoverage = gate.deriveAa01ExecutedCoverage as (input: {
	target: unknown
	concreteKills: unknown[]
	nonMutantRecords: unknown[]
}) => Record<string, unknown>
const assertCoverage = gate.assertAa01ExecutedCoverage as (coverage: unknown) => void
const parseReceipt = gate.parseRidReceiptStrict as (text: string) => Map<string, string>

const subject = { head, tree }
const out: string[] = []
let failed = false
const fail = (label: string, error: unknown): void => {
	failed = true
	const boundary = (error as { boundary?: string }).boundary ?? "UNKNOWN"
	out.push(`REPLAY_${label}=REJECTED(${boundary}: ${String((error as Error).message ?? error)})`)
}

const digests: string[] = []
for (const spec of target.externalGates) {
	const dir = join(runDir, spec.gateId)
	const receiptPath = join(dir, spec.receiptName)
	const tag = spec.gateId.replace(/-/g, "_").toUpperCase()
	if (!existsSync(receiptPath)) {
		fail(tag, new Error(`missing receipt ${receiptPath}`))
		continue
	}
	const text = readFileSync(receiptPath, "utf8")
	try {
		const digest = validateGateReceipt(
			spec,
			target,
			text,
			subject,
			dir,
			spec.gateId === "correspondence" ? { expectedRun: invocationRun } : undefined,
		)
		digests.push(`REPLAY_${tag}_RECEIPT_SHA256=${digest}`)
		out.push(`REPLAY_${tag}=ACCEPTED`)
	} catch (error) {
		fail(tag, error)
	}
}

const pmDir = join(runDir, "production-mutation")
const pmReceiptPath = join(pmDir, "production-mutants-receipt.txt")
if (!existsSync(pmReceiptPath)) {
	fail("PRODUCTION_MUTATION", new Error("production-mutants receipt absent"))
} else {
	try {
		const pmMap = parseReceipt(readFileSync(pmReceiptPath, "utf8"))
		const pmRun = pmMap.get("AA01C3C4_PM_RUN_ID") ?? ""
		out.push(`REPLAY_PM_PARENT_RUN=${pmRun}`)
		const nonMutantDir = existsSync(join(pmDir, "non-mutant")) ? join(pmDir, "non-mutant") : pmDir
		const nonMutant = validateNonMutant(nonMutantDir, subject, pmRun)
		out.push(
			`REPLAY_NON_MUTANT_RECORDS=${nonMutant.records.length}`,
			`REPLAY_NON_MUTANT_RECEIPT_SHA256=${nonMutant.receiptSha256}`,
			`REPLAY_NON_MUTANT_DETAIL_SHA256=${nonMutant.detailSha256}`,
			`REPLAY_NON_MUTANT_RUN=${nonMutant.runId}`,
		)
		const concreteKills = acceptedKills(pmDir, target)
		const coverage = deriveCoverage({ target, concreteKills, nonMutantRecords: nonMutant.records })
		assertCoverage(coverage)
		out.push(
			`REPLAY_CONCRETE_KILLS=${concreteKills.length}`,
			`REPLAY_COVERAGE_PROTECTIONS=${(coverage.creditedProtections as string[]).join(",")}`,
			`REPLAY_COVERAGE_FAMILIES=${(coverage.creditedFamilies as string[]).join(",")}`,
			`REPLAY_COVERAGE_VARIANTS=${(coverage.creditedVariants as string[]).join(",")}`,
			`REPLAY_COVERAGE_GUARDS=${(coverage.creditedGuards as string[]).join(",")}`,
			`REPLAY_COVERAGE_EXCLUSIONS=${(coverage.creditedExclusions as string[]).join(",")}`,
			`REPLAY_COVERAGE_RECORD_DIGEST=${String(coverage.recordDigest)}`,
			"REPLAY_COVERAGE=ACCEPTED",
		)
	} catch (error) {
		fail("COVERAGE", error)
	}
}

out.push(...digests)
out.push(`REPLAY_VERDICT=${failed ? "REJECTED" : "ACCEPTED"}`)
process.stdout.write(`${out.join("\n")}\n`)
process.exit(failed ? 1 : 0)


