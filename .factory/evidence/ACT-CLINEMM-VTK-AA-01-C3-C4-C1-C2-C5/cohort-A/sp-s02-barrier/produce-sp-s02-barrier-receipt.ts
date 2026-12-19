/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W1) — SP-S02-BARRIER scope-local
 * receipt producer.
 *
 * NOT a generalized framework. It binds the ACTUAL observation artifact
 * produced by the real C5 harness (opt-in AA01C5_SP_S02_BARRIER_OUT) to the
 * ACTUAL raw Vitest JSON report bytes and the exact source subject, and
 * writes one receipt JSON. It never invents an observation: every value is
 * copied from the observation/report bytes it read.
 *
 * Invocation (from repo root):
 *   SP_RUN_ID=c5sps02run1 SP_SUBJECT_HEAD=<40hex> SP_SUBJECT_TREE=<40hex> \
 *   bun produce-sp-s02-barrier-receipt.ts <evidenceDir>
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

const sha256 = (v: Buffer | string): string => createHash("sha256").update(v).digest("hex")
const dir = process.argv[2]!
const RUN_ID = process.env.SP_RUN_ID!
const HEAD = process.env.SP_SUBJECT_HEAD!
const TREE = process.env.SP_SUBJECT_TREE!

const observationPath = path.join(dir, "sp-s02-barrier-observation.json")
const reportPath = path.join(dir, "sp-s02-barrier-report.json")
if (!existsSync(observationPath)) throw new Error(`missing observation: ${observationPath}`)
if (!existsSync(reportPath)) throw new Error(`missing raw report: ${reportPath}`)

const observationBytes = readFileSync(observationPath)
const reportBytes = readFileSync(reportPath)
const observation = JSON.parse(observationBytes.toString("utf8")) as Record<string, unknown>
const report = JSON.parse(reportBytes.toString("utf8")) as Record<string, unknown>

const receipt = {
	scope_id: "SP-S02-BARRIER",
	parent_row: "RP-15-SEATBELT-OBLIGATION",
	subject: { head: HEAD, tree: TREE },
	run_id: RUN_ID,
	suite: {
		path: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts",
		sha256: sha256(readFileSync(path.resolve(dir, "../../../../../apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts"))),
	},
	observation: {
		file: "sp-s02-barrier-observation.json",
		sha256: sha256(observationBytes),
		declared_run_id: observation.run_id ?? null,
		declared_subject: observation.subject ?? null,
	},
	raw_report: {
		file: "sp-s02-barrier-report.json",
		sha256: sha256(reportBytes),
		numTotalTests: report.numTotalTests ?? null,
		numPassedTests: report.numPassedTests ?? null,
		numFailedTests: report.numFailedTests ?? null,
		numPendingTests: report.numPendingTests ?? null,
	},
	occurrence: observation.occurrence ?? null,
	ordered_observations: observation.ordered_observations ?? null,
	counts: observation.counts ?? null,
	raw_result_bytes_sha256: observation.raw_result_bytes_sha256 ?? null,
}

writeFileSync(path.join(dir, "sp-s02-barrier-receipt.json"), `${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
console.log(`SP_S02_BARRIER_RECEIPT_WRITTEN=${path.join(dir, "sp-s02-barrier-receipt.json")}`)
