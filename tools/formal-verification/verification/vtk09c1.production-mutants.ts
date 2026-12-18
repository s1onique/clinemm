// ACT-CLINEMM-VTK-09-C1-PUBLICATION-FENCING-CANONICAL-QUALIFICATION-01
// PRODUCTION-MUTATION PRODUCER (real source injection into the production
// authority, exact read-back, mutation kill by the real witness suite, and exact
// source restoration verified byte-for-byte).
//
// Usage: VTK09_EVIDENCE_OUT=<fresh dir> bun tools/formal-verification/verification/vtk09c1.production-mutants.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { VTK09_DIFFERENTIAL, VTK09_MODEL, VTK09_MODEL_SHA, VTK09_PRODUCTION_MUTANT_IDS, VTK09_WITNESS_SUITES } from "../gate/kernels"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS = join(REPO, "apps/vscode")
const GATE = "tools/formal-verification/verification/vtk09c1.production-mutants.ts"
const sha256 = (v: string | Buffer): string => createHash("sha256").update(v).digest("hex")
const PTS = "apps/vscode/src/sdk/published-task-state.ts"
const CSA = "apps/vscode/src/sdk/control-seam/control-seam-authority.ts"
const CTRL = "apps/vscode/src/sdk/SdkController.ts"
const SUITE = VTK09_WITNESS_SUITES[0]!.suite
const ALL_SUITES = VTK09_WITNESS_SUITES.map((s) => s.suite)

interface Spec {
	readonly id: string
	readonly file: string
	readonly defect: string
	readonly from: string
	readonly to: string
	/** The witness CASE id that must fail for a KILL. */
	readonly designatedCase: string
	/** Optional witness suite override (defaults to the first registered suite). */
	readonly suite?: string
}
const MUTANTS: readonly Spec[] = [
	{
		id: "P01_EPOCH_FENCE_REMOVED",
		file: PTS,
		defect: "lower-epoch fence removed",
		from: "\t\t\tif (record.epoch < current.epoch) {\n\t\t\t\treturn false\n\t\t\t}\n\t\t\tconst sameIdentity",
		to: "\t\t\tconst sameIdentity",
		designatedCase: "VTK09C1-F02",
	},
	{
		id: "P02_NEST_IDENTITY",
		file: PTS,
		defect: "parent defect restored (epoch fence nested in identity scope)",
		from: "\t\t\tif (record.epoch < current.epoch) {\n\t\t\t\treturn false\n\t\t\t}",
		to: "\t\t\tif (current.sessionId === record.sessionId && current.taskId === record.taskId && record.epoch < current.epoch) {\n\t\t\t\treturn false\n\t\t\t}",
		designatedCase: "VTK09C1-F02",
	},
	{
		id: "P03_REVERSE_ORDER",
		file: PTS,
		defect: "same-epoch ordering reversed",
		from: "record.epoch === current.epoch && record.stateVersion <= current.stateVersion",
		to: "record.epoch === current.epoch && record.stateVersion >= current.stateVersion",
		designatedCase: "VTK09C1-F05",
	},
	{
		id: "P04_CONSERVE_BROKEN",
		file: PTS,
		defect: "stale rejection mutates the conserved record",
		from: "\t\t\tif (record.epoch < current.epoch) {\n\t\t\t\treturn false\n\t\t\t}",
		to: "\t\t\tif (record.epoch < current.epoch) {\n\t\t\t\tthis.record = freezeRecord(record)\n\t\t\t\treturn false\n\t\t\t}",
		designatedCase: "VTK09C1-F02",
	},
	{
		id: "P05_READFENCE_IDENTITY",
		file: CSA,
		defect: "read fence drops the session identity check",
		from: "\tif (!activeSessionId || published.sessionId !== activeSessionId) {\n\t\treturn undefined\n\t}",
		to: "",
		designatedCase: "VTK09C1-F09",
	},
	{
		id: "P06_READFENCE_EPOCH",
		file: CSA,
		defect: "read fence drops the epoch check",
		from: "\tif (currentEpoch === undefined || published.epoch !== currentEpoch) {\n\t\treturn undefined\n\t}",
		to: "\tif (currentEpoch === undefined) {\n\t\treturn undefined\n\t}",
		designatedCase: "VTK09C1-F09",
	},
	{
		id: "P07_REJECT_ALL",
		file: PTS,
		defect: "every publication is rejected (non-vacuity removed)",
		from: "\t\tthis.record = freezeRecord(record)\n\t\treturn true",
		to: "\t\treturn false",
		designatedCase: "VTK09C1-F01",
	},
	{
		id: "P08_PROVENANCE_CORRUPT",
		file: PTS,
		defect: "accepted provenance payload corrupted (seq shifted)",
		from: "\t\tprojection: Object.freeze({ ...record.projection }),",
		to: "\t\tprojection: Object.freeze({ ...record.projection, seq: record.projection.seq + 1 }),",
		designatedCase: "VTK09C1-F08",
	},
	{
		id: "P09_OWNERSHIP_EPOCH_ADVANCE_REMOVED",
		file: "apps/vscode/src/sdk/SdkController.ts",
		defect: "real ownership transition no longer advances the epoch (bumpEpoch removed from resetMessageTranslatorAndFence)",
		from: "\t\tthis.messageTranslatorState.getMinter().bumpEpoch()\n\t\t// ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: an epoch transition",
		to: "\t\t// ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: an epoch transition",
		designatedCase: "VTK09C2-P02",
		suite: "apps/vscode/src/sdk/__tests__/vtk09c2.superseded-identity.witness.test.ts",
	},
]

interface AssertionRes { title?: string; status?: string }
interface FileRes { name?: string; assertionResults?: AssertionRes[] }
interface Report { numTotalTests?: number; numFailedTests?: number; testResults?: FileRes[] }
function runSuite(tag: string, suites: readonly string[] = [SUITE]): { exit: number; failedCases: Set<string>; allFailed: number; total: number } {
	const jsonPath = join(outDir, ".vtk09-mut-" + tag + ".json")
	const suiteArgs = suites.map((s) => s.replace(/^apps\/vscode\//, ""))
	const r = spawnSync(process.execPath, ["x", "vitest", "run", "--config", "vitest.config.ts", "--reporter=json", `--outputFile=${jsonPath}`, ...suiteArgs], {
		cwd: APPS,
		encoding: "utf8",
		env: { ...process.env, NO_COLOR: "1" },
		timeout: 300_000,
	})
	let rep: Report = {}
	try { rep = JSON.parse(readFileSync(jsonPath, "utf8")) as Report } catch { /* handled by caller */ }
	const failedCases = new Set<string>()
	for (const f of rep.testResults ?? []) for (const a of f.assertionResults ?? []) if (a.status !== "passed") failedCases.add(((a.title ?? "").split(" — ")[0] ?? "").trim())
	return { exit: typeof r.status === "number" ? r.status : 1, failedCases, allFailed: rep.numFailedTests ?? 0, total: rep.numTotalTests ?? 0 }
}

const outDir = (process.env.VTK09_EVIDENCE_OUT ?? "").trim()
if (outDir.length === 0) { process.stderr.write("VTK09_EVIDENCE_OUT is not set\n"); process.exit(2) }
mkdirSync(outDir, { recursive: true })
const modelText = readFileSync(join(REPO, VTK09_MODEL), "utf8")
const lines: string[] = [
	`VTK09C1_MODEL_SHA256=${sha256(modelText)}`,
	`VTK09C1_GATE_SHA256=${sha256(readFileSync(join(REPO, GATE)))}`,
	`VTK09C1_GATE=${GATE}`,
]
const detail: string[] = []
const failures: string[] = []
if (sha256(modelText) !== VTK09_MODEL_SHA) failures.push("MODEL_IDENTITY drift")

// originals + baseline
const originals = new Map<string, string>()
for (const f of [PTS, CSA, CTRL]) originals.set(f, readFileSync(join(REPO, f), "utf8"))
const base = runSuite("baseline", ALL_SUITES)
detail.push(`BASELINE_EXIT=${base.exit}`, `BASELINE_FAILED=${base.allFailed}`, `BASELINE_TOTAL=${base.total}`)
const baselineOk = base.exit === 0 && base.allFailed === 0
if (!baselineOk) failures.push(`BASELINE_FAILED exit=${base.exit} failed=${base.allFailed}`)

const verdicts: Array<{ id: string; verdict: string }> = []
try {
	for (const spec of MUTANTS) {
		if (!VTK09_PRODUCTION_MUTANT_IDS.includes(spec.id)) { failures.push(`ROSTER ${spec.id} unregistered`); continue }
		const orig = originals.get(spec.file)!
		const anchors = orig.split(spec.from).length - 1
		if (anchors !== 1) { verdicts.push({ id: spec.id, verdict: "INVALID_INJECTION" }); detail.push(`VARIANT ${spec.id} VERDICT=INVALID_INJECTION(anchor=${anchors})`); failures.push(`${spec.id}: anchor ${anchors} != 1`); continue }
		const mutated = orig.replace(spec.from, spec.to)
		if (sha256(mutated) === sha256(orig)) { verdicts.push({ id: spec.id, verdict: "INVALID_INJECTION" }); failures.push(`${spec.id}: digest unchanged`); continue }
		// inject + read-back
		writeFileSync(join(REPO, spec.file), mutated, "utf8")
		const readback = readFileSync(join(REPO, spec.file), "utf8")
		if (readback !== mutated) { failures.push(`${spec.id}: read-back mismatch`); verdicts.push({ id: spec.id, verdict: "INJECTION_UNVERIFIED" }) }
		const res = runSuite(spec.id, spec.suite === undefined ? [SUITE] : [spec.suite])
		const killed = res.exit !== 0 && res.failedCases.has(spec.designatedCase)
		verdicts.push({ id: spec.id, verdict: killed ? "KILLED" : "SURVIVED" })
		detail.push(
			`VARIANT ${spec.id} FILE=${spec.file}`,
			`VARIANT ${spec.id} DEFECT=${spec.defect}`,
			`VARIANT ${spec.id} MUTANT_SHA256=${sha256(mutated)}`,
			`VARIANT ${spec.id} DESIGNATED_CASE=${spec.designatedCase}`,
			`VARIANT ${spec.id} FAILED_CASES=${[...res.failedCases].join(",") || "(none)"}`,
			`VARIANT ${spec.id} EXIT=${res.exit}`,
			`VARIANT ${spec.id} VERDICT=${killed ? "KILLED" : "SURVIVED"}`,
		)
		if (!killed) failures.push(`${spec.id}: SURVIVED (designated ${spec.designatedCase} did not fail; failed=[${[...res.failedCases].join(",")}])`)
		// restore exact original
		writeFileSync(join(REPO, spec.file), orig, "utf8")
		const restored = readFileSync(join(REPO, spec.file), "utf8")
		if (sha256(restored) !== sha256(orig)) failures.push(`${spec.id}: RESTORE_MISMATCH`)
	}
	const missing = VTK09_PRODUCTION_MUTANT_IDS.filter((id) => !verdicts.some((v) => v.id === id))
	if (missing.length > 0) failures.push(`ROSTER not executed: ${missing.join(",")}`)
} finally {
	// guarantee restoration
	for (const f of [PTS, CSA, CTRL]) writeFileSync(join(REPO, f), originals.get(f)!, "utf8")
}
// final restored positive
const restoredRun = runSuite("restored", ALL_SUITES)
detail.push(`RESTORED_EXIT=${restoredRun.exit}`, `RESTORED_FAILED=${restoredRun.allFailed}`)
const restoredOk = restoredRun.exit === 0 && restoredRun.allFailed === 0
if (!restoredOk) failures.push(`RESTORED_POSITIVE_FAILED exit=${restoredRun.exit} failed=${restoredRun.allFailed}`)
const subj = (a: string[]): string => {
	const r = spawnSync("git", a, { cwd: REPO, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : "UNAVAILABLE"
}
lines.push(`VTK09C1_PRODUCTION_MUTANT_IDS=${VTK09_PRODUCTION_MUTANT_IDS.join(",")}`)
lines.push(`VTK09C1_PRODUCTION_MUTANTS_KILLED=${verdicts.filter((v) => v.verdict === "KILLED").length}/${VTK09_PRODUCTION_MUTANT_IDS.length}`)
lines.push(`VTK09C1_PRODUCTION_BASELINE=${baselineOk ? "PASS" : "FAIL"}`)
lines.push(`VTK09C1_PRODUCTION_RESTORED_POSITIVE=${restoredOk ? "PASS" : "FAIL"}`)
lines.push(`VTK09C1_PRODUCTION_SUBJECT_HEAD=${subj(["rev-parse", "HEAD"])}`)
lines.push(`VTK09C1_PRODUCTION_SUBJECT_TREE=${subj(["rev-parse", "HEAD^{tree}"])}`)
lines.push(`VTK09C1_PRODUCTION_DETAIL=production-mutants-detail.txt`)
const detailText = `${detail.join("\n")}\n`
lines.push(`VTK09C1_PRODUCTION_DETAIL_SHA256=${sha256(detailText)}`)
const ok = failures.length === 0
lines.push(`VTK09C1_PRODUCTION_MUTATION_LAYER=${ok ? "PASS" : "FAIL"}`)
if (!ok) lines.push(`FAILURE=PRODUCTION_MUTANTS: ${failures.slice(0, 6).join(" | ")}`)
writeFileSync(join(outDir, "production-mutants-receipt.txt"), `${lines.join("\n")}\n`, "utf8")
writeFileSync(join(outDir, "production-mutants-detail.txt"), detailText, "utf8")
process.stdout.write(`${lines.join("\n")}\n${detail.join("\n")}\n`)
if (!ok) { process.stderr.write(`\nfailures:\n${failures.join("\n")}\n`); process.exit(1) }
process.exit(0)
