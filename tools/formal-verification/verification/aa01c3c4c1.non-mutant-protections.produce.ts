/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C2 — COMPACT NON-MUTANT PROTECTION
 * PRODUCER.
 *
 * Produces the three real non-mutant protection records (RP-08/M08 guard,
 * RP-14/M20b guard, RP-03/M03/M13/M21 abstract exclusion) from the COMMITTED
 * CLEAN authoritative checkout — never a worktree, never a mutation. Each
 * witness suite runs under its registered binding config with its registered
 * event/effect artifact environment variable; the raw report, log and
 * event/effect bytes are written under a fresh, owned output directory and
 * bound into `non-mutant-detail.txt` by alias + SHA-256 + run id.
 *
 * The canonical gate (`vtk-qualify.ts` `validateAa01NonMutantRecords`)
 * re-derives every fact from those raw bytes; this producer only FAILS CLOSED
 * on an unsuccessful run and never claims coverage by itself.
 *
 * Usage:
 *   AA01C3C4C1_NONMUTANT_EVIDENCE_OUT=<fresh dir> \
 *   AA01C3C4C1_NONMUTANT_RUN_ID=<run id> \
 *   AA01_EXPECTED_SUBJECT_HEAD=<40hex> AA01_EXPECTED_SUBJECT_TREE=<40hex> \
 *   bun tools/formal-verification/verification/aa01c3c4c1.non-mutant-protections.produce.ts
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	AA01C3C4C1_FROZEN_MODEL_PATH,
	AA01C3C4C1_FROZEN_MODEL_SHA256,
	AA01C3C4C1_NON_MUTANT_PROTECTIONS,
	type Aa01NonMutantProtectionSpec,
} from "./aa01c3c4c1.non-mutant-protections"
import { countFailed, countSkipped, parseVitestReport, validateReportSchema } from "./aa01c3c4.production-mutants.report"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const GATE = "tools/formal-verification/verification/aa01c3c4c1.non-mutant-protections.produce.ts"
const REGISTRY = "tools/formal-verification/verification/aa01c3c4c1.non-mutant-protections.ts"
const sha256 = (v: string | Buffer): string => createHash("sha256").update(v).digest("hex")

/** Historic predecessor run ids are never relabelled as a fresh run. */
const HISTORIC_RUN_IDS = new Set(["rp08run1", "c2run1", "c1run3", "18fb202a8325de3f", "rp13run1"])

const failures: string[] = []
const fail = (msg: string): void => {
	failures.push(msg)
}

const outRaw = (process.env.AA01C3C4C1_NONMUTANT_EVIDENCE_OUT ?? "").trim()
if (outRaw.length === 0) {
	process.stderr.write("AA01C3C4C1_NONMUTANT_EVIDENCE_OUT is not set\n")
	process.exit(2)
}
const outDir = resolve(outRaw)
if (existsSync(outDir) && readdirSync(outDir).length > 0) {
	process.stderr.write(`AA01C3C4C1_NONMUTANT_EVIDENCE_OUT must be a FRESH directory: ${outDir}\n`)
	process.exit(2)
}
mkdirSync(outDir, { recursive: true })

const runId = (process.env.AA01C3C4C1_NONMUTANT_RUN_ID ?? "").trim()
if (!/^[A-Za-z0-9._-]+$/.test(runId) || runId === "." || runId === "..") {
	process.stderr.write(`AA01C3C4C1_NONMUTANT_RUN_ID is unsafe or absent: ${JSON.stringify(runId)}\n`)
	process.exit(2)
}
if (HISTORIC_RUN_IDS.has(runId)) {
	process.stderr.write(`AA01C3C4C1_NONMUTANT_RUN_ID reuses a historic predecessor run id: ${runId}\n`)
	process.exit(2)
}

const expectedHead = (process.env.AA01_EXPECTED_SUBJECT_HEAD ?? "").trim()
const expectedTree = (process.env.AA01_EXPECTED_SUBJECT_TREE ?? "").trim()
if (!/^[0-9a-f]{40}$/.test(expectedHead) || !/^[0-9a-f]{40}$/.test(expectedTree)) {
	process.stderr.write("AA01_EXPECTED_SUBJECT_HEAD / AA01_EXPECTED_SUBJECT_TREE must be independently supplied 40-hex ids\n")
	process.exit(2)
}

const git = (args: readonly string[]): { ok: boolean; out: string } => {
	const r = spawnSync("git", [...args], { cwd: REPO, encoding: "utf8" })
	return { ok: r.status === 0, out: r.status === 0 ? (r.stdout ?? "").trim() : (r.stderr ?? "").trim() }
}

const head = git(["rev-parse", "HEAD"]).out
const tree = git(["rev-parse", "HEAD^{tree}"]).out
const dirty = git(["status", "--porcelain", "--untracked-files=no"]).out
if (head !== expectedHead) fail(`SUBJECT_MISMATCH HEAD ${head} != ${expectedHead}`)
if (tree !== expectedTree) fail(`SUBJECT_MISMATCH TREE ${tree} != ${expectedTree}`)
if (dirty.length > 0) fail(`SUBJECT_NOT_TRACKED_CLEAN: ${dirty.slice(0, 200)}`)

const frozenModelSha = sha256(readFileSync(join(REPO, AA01C3C4C1_FROZEN_MODEL_PATH)))
if (frozenModelSha !== AA01C3C4C1_FROZEN_MODEL_SHA256) fail("FROZEN_MODEL_DRIFT")

const detail: string[] = []
const artifacts: string[] = []
const written = new Set<string>()

function writeArtifact(alias: string, filename: string, bytes: Buffer | string): string {
	if (written.has(filename) || existsSync(join(outDir, filename))) {
		fail(`ARTIFACT_PREEXISTING: ${filename}`)
		return ""
	}
	const buf = typeof bytes === "string" ? Buffer.from(bytes, "utf8") : bytes
	writeFileSync(join(outDir, filename), buf)
	written.add(filename)
	const digest = sha256(buf)
	artifacts.push(`ARTIFACT ${alias} file=${filename} sha256=${digest}`)
	return digest
}

interface SuiteRunOutcome {
	readonly exit: number
	readonly signal: string | null
}

const SUITE_STEM: Record<string, string> = {
	"RP-08-PENDING-CONSERVATION": "rp08",
	"RP-14-FRESH-OCCURRENCE-ADMISSIBLE": "rp14",
	"RP-03-BLOCKED-ASK-SEPARATE": "rp03",
}

function runWitness(spec: Aa01NonMutantProtectionSpec): SuiteRunOutcome {
	const stem = SUITE_STEM[spec.protection] ?? spec.protection.toLowerCase()
	const reportName = `nm-${runId}-${stem}-report.json`
	const logName = `nm-${runId}-${stem}.log`
	const eventName = `nm-${runId}-${stem}-event.json`
	const scratch = join(outDir, ".reports")
	mkdirSync(scratch, { recursive: true })
	const reportPath = join(scratch, reportName)
	const eventPath = join(outDir, eventName)
	const cwd = join(REPO, "apps/vscode")
	const configArg = relative(cwd, join(REPO, spec.suiteConfig)).replace(/\\/g, "/")
	const relSuite = spec.witnessSuite.replace(/^apps\/vscode\//, "")
	const argv = ["x", "vitest", "run", "--config", configArg, "--reporter=json", `--outputFile=${reportPath}`, relSuite]
	const env: NodeJS.ProcessEnv = { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0", [spec.eventEnv]: eventPath }
	if (spec.eventRole === "rp08-event") {
		env.AA01_RP13_RUN_ID = runId
		env.AA01_RP13_EXPECTED_HEAD = expectedHead
		env.AA01_RP13_EXPECTED_TREE = expectedTree
	} else {
		env.AA01C3C4C1_RUN_ID = runId
		env.AA01C3C4C1_SUBJECT_HEAD = expectedHead
		env.AA01C3C4C1_SUBJECT_TREE = expectedTree
		env.AA01C5_SP_RUN_ID = runId
		env.AA01C5_SP_SUBJECT_HEAD = expectedHead
		env.AA01C5_SP_SUBJECT_TREE = expectedTree
	}
	const r = spawnSync(process.execPath, argv, {
		cwd,
		encoding: "utf8",
		env,
		timeout: 1_800_000,
		maxBuffer: 64 * 1024 * 1024,
	})
	writeArtifact(`LOG:${spec.protection}`, logName, `${r.stdout ?? ""}${r.stderr ?? ""}`)
	if (!existsSync(reportPath)) {
		fail(`REPORT_MISSING: ${spec.protection}`)
		return { exit: typeof r.status === "number" ? r.status : -1, signal: r.signal ?? null }
	}
	const reportBytes = readFileSync(reportPath)
	writeArtifact(`REPORT:${spec.protection}`, reportName, reportBytes)
	const report = parseVitestReport(reportBytes)
	const schema = validateReportSchema(report)
	if (!schema.ok) fail(`REPORT_SCHEMA: ${spec.protection}: ${schema.why}`)
	if (report !== null) {
		if (report.numFailedTests !== 0 || countFailed(report) !== 0) fail(`REPORT_FAILED: ${spec.protection}`)
		if (countSkipped(report) !== 0 || report.numPendingTests !== 0 || report.numTodoTests !== 0) {
			fail(`REPORT_SKIPPED: ${spec.protection}`)
		}
		if (report.numTotalTests !== spec.suiteTotal) {
			fail(`REPORT_TOTAL: ${spec.protection}: ${report.numTotalTests} != ${spec.suiteTotal}`)
		}
		if (report.numPassedTests !== report.numTotalTests) fail(`REPORT_NOT_ALL_PASSED: ${spec.protection}`)
		const titles = report.testResults.flatMap((f) => f.assertionResults.map((a) => a.title))
		for (const caseId of spec.requiredCases) {
			const hits = titles.filter((t) => t.startsWith(`${caseId} `) || t.startsWith(`${caseId}:`) || t === caseId)
			if (hits.length !== 1) fail(`REPORT_CASE_COUNT: ${spec.protection} ${caseId} -> ${hits.length}`)
		}
	}
	if (!existsSync(eventPath)) {
		fail(`EVENT_ARTIFACT_MISSING: ${spec.protection}`)
	} else {
		// The witness itself emitted the event/effect artifact into the owned
		// output directory during this run; bind its actual bytes (never rewrite).
		const eventBytes = readFileSync(eventPath)
		written.add(eventName)
		artifacts.push(`ARTIFACT EVENT:${spec.protection} file=${eventName} sha256=${sha256(eventBytes)}`)
	}
	return { exit: typeof r.status === "number" ? r.status : -1, signal: r.signal ?? null }
}

for (const spec of AA01C3C4C1_NON_MUTANT_PROTECTIONS) {
	const outcome = runWitness(spec)
	if (outcome.exit !== 0 || outcome.signal !== null) {
		fail(`SUITE_EXIT: ${spec.protection}: ${outcome.exit}/${String(outcome.signal)}`)
	}
	detail.push(
		`PROTECTION ${spec.protection} DISPOSITION=${spec.disposition} FAMILIES=${spec.proofFamilies.join(",")}`,
		`RECORD ${spec.protection} SUITE=${spec.witnessSuite} CONFIG=${spec.suiteConfig} SUITE_SHA256=${sha256(readFileSync(join(REPO, spec.witnessSuite)))} CONFIG_SHA256=${sha256(readFileSync(join(REPO, spec.suiteConfig)))} TOTAL=${spec.suiteTotal}`,
	)
	for (const caseId of spec.requiredCases) detail.push(`CASE ${spec.protection} id=${caseId} status=passed`)
	for (const src of spec.governingSources) {
		detail.push(`SOURCE ${spec.protection} file=${src.file} sha256=${sha256(readFileSync(join(REPO, src.file)))}`)
	}
}

detail.push(...artifacts)
detail.unshift(`RUN=${runId}`, `SUBJECT_HEAD=${head}`, `SUBJECT_TREE=${tree}`, `GATE=${GATE}`)
const detailBytes = Buffer.from(`${detail.join("\n")}\n`, "utf8")
writeFileSync(join(outDir, "non-mutant-detail.txt"), detailBytes)
const detailDigest = sha256(detailBytes)

const ok = failures.length === 0
const lines = [
	`AA01C3C4C1_NON_MUTANT_RECORDS=${ok ? "PASS" : "FAIL"}`,
	`AA01C3C4C1_NON_MUTANT_GATE=${GATE}`,
	`AA01C3C4C1_NON_MUTANT_GATE_SHA256=${sha256(readFileSync(join(REPO, GATE)))}`,
	`AA01C3C4C1_NON_MUTANT_REGISTRY_SHA256=${sha256(readFileSync(join(REPO, REGISTRY)))}`,
	`AA01C3C4C1_NON_MUTANT_MODEL_SHA256=${frozenModelSha}`,
	`AA01C3C4C1_NON_MUTANT_RUN_ID=${runId}`,
	`AA01C3C4C1_NON_MUTANT_SUBJECT_HEAD=${head}`,
	`AA01C3C4C1_NON_MUTANT_SUBJECT_TREE=${tree}`,
	`AA01C3C4C1_NON_MUTANT_PROTECTIONS=${AA01C3C4C1_NON_MUTANT_PROTECTIONS.map((s) => s.protection).join(",")}`,
	`AA01C3C4C1_NON_MUTANT_FAMILIES=${AA01C3C4C1_NON_MUTANT_PROTECTIONS.flatMap((s) => [...s.proofFamilies]).join(",")}`,
	"AA01C3C4C1_NON_MUTANT_DETAIL=non-mutant-detail.txt",
	`AA01C3C4C1_NON_MUTANT_DETAIL_SHA256=${detailDigest}`,
]
if (!ok) lines.push(`FAILURE=NON_MUTANT_RECORDS: ${failures.slice(0, 6).join(" | ")}`)
writeFileSync(join(outDir, "non-mutant-receipt.txt"), `${lines.join("\n")}\n`, "utf8")
process.stdout.write(`${lines.join("\n")}\n`)
if (!ok) {
	process.stderr.write(`\nfailures:\n${failures.join("\n")}\n`)
	process.exit(1)
}
process.exit(0)
