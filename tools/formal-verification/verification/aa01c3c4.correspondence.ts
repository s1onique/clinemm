/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4 — CANONICAL PRODUCTION CORRESPONDENCE PRODUCER.
 *
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C1 (W2): the producer emits RAW
 * evidence only. It executes each registered config group FRESH through the
 * incumbent vitest runner (JSON reporter -> raw report file per group), binds
 * the invocation-supplied subject HEAD/TREE and run id, and writes a detail
 * whose every row joins its registered EXACT case identities to those raw
 * report bytes. For P15 it invokes the incumbent paired committed-projection
 * runner under the SAME invocation run id and keeps the fresh host stateJson
 * artifact, the emitter artifact and the host/consumer/emitter raw JSON
 * reports. A `ROW … VERDICT=PASS` summary is never the evidence: the canonical
 * gate re-parses every raw report and re-derives every join itself.
 *
 * Usage (from repo root):
 *   AA01C3C4_EVIDENCE_OUT=<fresh dir> AA01C3C4_RUN_ID=<run id> \
 *     bun tools/formal-verification/verification/aa01c3c4.correspondence.ts
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	assertionsForSuite,
	countFailed,
	countSkipped,
	designatedMatches,
	parseVitestReport,
	validateReportSchema,
} from "./aa01c3c4.production-mutants.report"
import {
	AA01C5_PROBE_REQUEST,
	AA01C5_PROBE_RESPONSE,
	AA01C5_PROBE_STDERR,
	AA01C5_REPORT_NAME,
	AA01C5_S02_OBSERVATION,
	AA01C5_X14_OBSERVATION,
	runAa01C5Producer,
} from "./aa01c3c4c1c2c7c3c2c2.c5-producer"
import { AA01_MKT_REPORT_NAME, runAa01MktProducer } from "./aa01c3c4c1c2c7c3c2c4.mkt-producer"
import {
	AA01_AIO_OBSERVATION,
	AA01_AIO_REPORT_NAME,
	runAa01AioProducer,
} from "./aa01c3c4c1c2c7c3c2c3.aio-producer"
import {
	AA01_QUEUE_ARTIFACT,
	AA01_QUEUE_CONSUMER_OUT,
	AA01_QUEUE_CONSUMER_REPORT,
	AA01_QUEUE_HOST_REPORT,
	runAa01QueueProducer,
} from "./aa01c3c4c1c2c7c3c2c3.queue-producer"
import {
	AA01_SCOPE_ADAPTERS,
	aa01ScopeArtifactDescriptor,
	aa01ScopeSemanticReceiptDigest,
	aa01ScopeSemanticReportRef,
	aa01ScopeSourceRoster,
	validateAa01ScopeAdapter,
} from "./aa01c3c4c1c2c7c3c2c1.scope-adapters"
import {
	AA01_CONFIGS,
	AA01_CORRESPONDENCE_ROWS,
	AA01_MODEL_PATH,
	AA01_MODEL_SHA256,
	AA01_REQUIRED_ROW_IDS,
	AA01_ROSTER_ROW_IDS,
	AA01_ROSTER_SUITE_PATHS,
	AA01_SUITES,
	type AaConfigKey,
	type AaRowSpec,
	type AaSuiteKey,
} from "./aa01c3c4.roster"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const GATE = "tools/formal-verification/verification/aa01c3c4.correspondence.ts"
const ROSTER = "tools/formal-verification/verification/aa01c3c4.roster.ts"
const PAIR_RUNNER = "apps/vscode/scripts/run-aa01-c3c3c2-committed-projection-pair.ts"
const GROUP_KEYS: readonly AaConfigKey[] = ["default", "agents-source", "queue"]
const sha256 = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex")

const outDirRaw = (process.env.AA01C3C4_EVIDENCE_OUT ?? "").trim()
const runId = (process.env.AA01C3C4_RUN_ID ?? "").trim()
if (outDirRaw.length === 0) {
	process.stderr.write("AA01C3C4_EVIDENCE_OUT is not set: a fresh evidence destination is required\n")
	process.exit(2)
}
if (!/^[A-Za-z0-9][A-Za-z0-9._-]{5,63}$/.test(runId) || runId.toLowerCase() === "synthetic") {
	process.stderr.write(`AA01C3C4_RUN_ID '${runId}' is missing or unsafe: an explicit invocation run id is required\n`)
	process.exit(2)
}
const outDir = resolve(outDirRaw)
if (existsSync(outDir) && readdirSync(outDir).length > 0) {
	process.stderr.write(`AA01C3C4_EVIDENCE_OUT '${outDir}' already holds evidence: refusing to overwrite (fresh directory required)\n`)
	process.exit(2)
}
mkdirSync(outDir, { recursive: true })

const failures: string[] = []
const lines: string[] = []
const rowDetail: string[] = []

const git = (args: readonly string[]): string => {
	const r = spawnSync("git", [...args], { cwd: REPO, encoding: "utf8" })
	return r.status === 0 ? (r.stdout ?? "").trim() : "UNAVAILABLE"
}

// ---- 1. invocation-subject binding ----
const subjectHead = git(["rev-parse", "HEAD"])
const subjectTree = git(["rev-parse", "HEAD^{tree}"])
if (!/^[0-9a-f]{40}$/.test(subjectHead) || /^0+$/.test(subjectHead)) failures.push(`SUBJECT_HEAD: ${subjectHead}`)
if (!/^[0-9a-f]{40}$/.test(subjectTree) || /^0+$/.test(subjectTree)) failures.push(`SUBJECT_TREE: ${subjectTree}`)
const trackedDirty = git(["status", "--porcelain", "--untracked-files=no"])
if (trackedDirty.length > 0) failures.push(`TRACKED_WORKTREE_DIRTY: ${trackedDirty.split("\n")[0]}`)
const expectedHead = (process.env.AA01_EXPECTED_SUBJECT_HEAD ?? "").trim()
const expectedTree = (process.env.AA01_EXPECTED_SUBJECT_TREE ?? "").trim()
if (expectedHead.length > 0 && expectedHead !== subjectHead) failures.push(`SUBJECT_HEAD_MISMATCH: ${subjectHead} != ${expectedHead}`)
if (expectedTree.length > 0 && expectedTree !== subjectTree) failures.push(`SUBJECT_TREE_MISMATCH: ${subjectTree} != ${expectedTree}`)

// ---- 2. source receipt bindings ----
const modelText = readFileSync(join(REPO, AA01_MODEL_PATH), "utf8")
const modelSha = sha256(modelText)
lines.push(`AA01C3C4_MODEL_SHA256=${modelSha}`)
lines.push(`AA01C3C4_GATE_SHA256=${sha256(readFileSync(join(REPO, GATE)))}`)
lines.push(`AA01C3C4_ROSTER_SHA256=${sha256(readFileSync(join(REPO, ROSTER)))}`)
lines.push(`AA01C3C4_GATE=${GATE}`)
lines.push(`AA01C3C4_RUN_ID=${runId}`)
if (modelSha !== AA01_MODEL_SHA256) failures.push(`MODEL_IDENTITY: ${modelSha} != frozen ${AA01_MODEL_SHA256}`)
const suiteDigestLines = AA01_ROSTER_SUITE_PATHS.map((p) => `${p}=${sha256(readFileSync(join(REPO, p)))}`)
lines.push(`AA01C3C4_ROSTER_SUITE_DIGEST=${sha256(suiteDigestLines.join("\n"))}`)

// ---- 3. run every registered config group FRESH (raw JSON report per group) ----
interface GroupResult {
	readonly key: AaConfigKey
	readonly reportName: string
	readonly exit: number
	readonly argvSha: string
}

const suiteKeysFor = (key: AaConfigKey): AaSuiteKey[] =>
	(Object.keys(AA01_SUITES) as AaSuiteKey[]).filter((k) => AA01_SUITES[k].config === key)

function runGroup(key: AaConfigKey): GroupResult {
	const config = AA01_CONFIGS[key]
	// SHARED QUEUE PRODUCER: the canonical queue group IS the authentic queue host
	// suite (`AA01_SUITES.queue.path === AA01_QUEUE_HOST_SUITE_REL`). Running it
	// ONCE through the promoted producer serves the group AND emits the paired
	// committed webview consumer artifacts + rejection controls under one
	// invocation envelope. No duplicate execution of the authentic suite.
	const reportName = key === "queue" ? AA01_QUEUE_HOST_REPORT : `vitest-${key}.json`
	const configBase = config.configPath.split("/").pop()!
	const suiteArgs = suiteKeysFor(key).map((k) => AA01_SUITES[k].path.replace(/^apps\/vscode\//, ""))
	const canonicalArgv = [
		"x",
		"vitest",
		"run",
		"--config",
		configBase,
		"--reporter=json",
		`--outputFile=${reportName}`,
		...suiteArgs,
	]
	const argvSha = sha256(canonicalArgv.join("\u0000"))
	const jsonPath = join(outDir, reportName)
	if (key === "agents-source") {
		// SHARED C5 PRODUCER: the SAME real agents-source group run emits the raw
		// report AND both C5 scope observations (parser + Seatbelt barrier) in one
		// execution. The complete C5 suite is never re-run per SP.
		const c5 = runAa01C5Producer({ outDir, head: subjectHead, tree: subjectTree, runId })
		if (!c5.ok) failures.push(`C5_PRODUCER: ${c5.tokens.join(",")}`)
		return { key, reportName, exit: c5.exit, argvSha }
	}
	if (key === "queue") {
		const q = runAa01QueueProducer({ outDir, head: subjectHead, tree: subjectTree, runId })
		if (!q.ok) failures.push(`QUEUE_PRODUCER: ${q.tokens.join(",")}`)
		lines.push(`AA01C3C4_QUEUE_PRODUCER=${q.ok ? "OK" : "FAILED"}`)
		lines.push(`AA01C3C4_QUEUE_PRODUCER_NEGATIVES=${q.negativesRejected}/5`)
		return { key, reportName: q.hostReportName, exit: q.hostExit, argvSha }
	}
	const r = spawnSync(
		process.execPath,
		["x", "vitest", "run", "--config", configBase, "--reporter=json", `--outputFile=${jsonPath}`, ...suiteArgs],
		{
			cwd: join(REPO, config.cwd),
			encoding: "utf8",
			env: { ...process.env, NO_COLOR: "1" },
			timeout: 1_800_000,
			maxBuffer: 64 * 1024 * 1024,
		},
	)
	writeFileSync(join(outDir, `vitest-${key}.log`), `${r.stdout ?? ""}${r.stderr ?? ""}`, "utf8")
	const exit = typeof r.status === "number" ? r.status : -1
	return { key, reportName, exit, argvSha }
}

const reports = new Map<AaConfigKey, ReturnType<typeof parseVitestReport>>()
const groupLines: string[] = []
let testsFailed = 0
let testsSkipped = 0
for (const key of GROUP_KEYS) {
	const result = runGroup(key)
	const reportPath = join(outDir, result.reportName)
	const bytes = existsSync(reportPath) ? readFileSync(reportPath) : Buffer.alloc(0)
	const report = parseVitestReport(bytes)
	const schema = validateReportSchema(report)
	if (result.exit !== 0) failures.push(`VITEST_${key.toUpperCase()}_EXIT: ${result.exit}`)
	if (!schema.ok) failures.push(`VITEST_${key.toUpperCase()}_REPORT: ${schema.why}`)
	const failed = countFailed(report)
	const skipped = countSkipped(report)
	testsFailed += failed
	testsSkipped += skipped
	reports.set(key, report)
	const config = AA01_CONFIGS[key]
	groupLines.push(
		`GROUP ${key} config=${config.configPath} config_sha256=${sha256(readFileSync(join(REPO, config.configPath)))} cwd=${config.cwd} exit=${result.exit} argv_sha256=${result.argvSha} report=${result.reportName} report_sha256=${sha256(bytes)}`,
	)
	lines.push(`AA01C3C4_VITEST_${key.replace("-", "_").toUpperCase()}_EXIT=${result.exit}`)
}
lines.push(`AA01C3C4_TESTS_FAILED=${testsFailed}`)
lines.push(`AA01C3C4_TESTS_SKIPPED=${testsSkipped}`)
if (testsFailed > 0) failures.push(`EXECUTED_SUITE_FAILURES: ${testsFailed} failing assertion(s)`)
if (testsSkipped > 0) failures.push(`EXECUTED_SUITE_SKIPPED: ${testsSkipped} skipped assertion(s) in a required suite`)

// ---- 3b. SP-AUTO-IDENTITY-ORDER dedicated scope run (own bound suite) ----
// The AIO witness suite is NOT part of AA01_SUITES, so it runs as a dedicated
// scope run through the SAME promoted producer used by the scoped evidence
// path. It emits its own raw report + ordered observation artifact.
const aioResult = runAa01AioProducer({ outDir, head: subjectHead, tree: subjectTree, runId })
if (!aioResult.ok) failures.push(`AIO_PRODUCER: ${aioResult.tokens.join(",")}`)
lines.push(`AA01C3C4_AIO_PRODUCER=${aioResult.ok ? "OK" : "FAILED"}`)
lines.push(`AA01C3C4_AIO_REPORT=${aioResult.reportName}`)
lines.push(`AA01C3C4_AIO_REPORT_SHA256=${aioResult.reportSha256}`)
lines.push(`AA01C3C4_AIO_OBSERVATION=${aioResult.observationName}`)
lines.push(`AA01C3C4_AIO_OBSERVATION_SHA256=${aioResult.observationSha256}`)

// ---- 3c. SP-MKT-ROOT-DOWNSTREAM dedicated scope run (own bound suite) ----
// The mktemp downstream witness suite is NOT part of AA01_SUITES, so it runs as
// a dedicated scope run through the SAME promoted producer family. It emits its
// own raw report + the actual observed D1/D2/D3/D4 evidence artifacts.
const mktResult = runAa01MktProducer({ outDir, head: subjectHead, tree: subjectTree, runId })
if (!mktResult.ok) failures.push(`MKT_PRODUCER: ${mktResult.tokens.join(",")}`)
lines.push(`AA01C3C4_MKT_PRODUCER=${mktResult.ok ? "OK" : "FAILED"}`)
lines.push(`AA01C3C4_MKT_REPORT=${mktResult.reportName}`)
lines.push(`AA01C3C4_MKT_REPORT_SHA256=${mktResult.reportSha256}`)

/**
 * Produce the registered scope semantic receipt from the actual evidence-dir
 * bytes (the SAME shape as the scope-adapter CLI `produce`), then validate the
 * scope through the ONE shared adapter entry point under the invocation identity.
 * A missing artifact or a rejected adapter is a correspondence FAILURE: the full
 * path stays fail-closed; nothing is fabricated.
 */
function produceAndValidateScope(
	scopeId: string,
	roleFiles: ReadonlyArray<{ role: string; file: string }>,
): void {
	const adapter = AA01_SCOPE_ADAPTERS.get(scopeId)
	if (adapter === undefined) {
		failures.push(`SCOPE_ADAPTER_MISSING: ${scopeId}`)
		return
	}
	const artifacts = []
	for (const { role, file } of roleFiles) {
		const d = aa01ScopeArtifactDescriptor(outDir, role, file)
		if ("token" in d) {
			failures.push(`SCOPE_ARTIFACT_MISSING: ${scopeId}/${role}: ${d.token}`)
			return
		}
		artifacts.push(d)
	}
	const receipt = {
		scope_id: adapter.id,
		parent_row: adapter.parentRow,
		subject: { head: subjectHead, tree: subjectTree },
		run_id: runId,
		artifacts,
		sources: aa01ScopeSourceRoster(adapter.id, subjectHead),
	}
	const bytes = Buffer.from(`${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
	writeFileSync(join(outDir, adapter.semanticReceipt), bytes)
	lines.push(`AA01C3C4_SCOPE_${scopeId.replace(/[^A-Za-z0-9]/g, "_")}_SEMANTIC=${adapter.semanticReceipt}`)
	lines.push(`AA01C3C4_SCOPE_${scopeId.replace(/[^A-Za-z0-9]/g, "_")}_SEMANTIC_SHA256=${sha256(bytes)}`)
	const outcome = validateAa01ScopeAdapter(scopeId, outDir, { head: subjectHead, tree: subjectTree, runId })
	if (!outcome.ok) failures.push(`SCOPE_ADAPTER_REJECTED: ${scopeId}: ${outcome.tokens.slice(0, 4).join(",")}`)
	lines.push(`AA01C3C4_SCOPE_${scopeId.replace(/[^A-Za-z0-9]/g, "_")}_ADAPTER=${outcome.ok ? "ACCEPTED" : "REJECTED"}`)
}
// All six registered scopes go through the SAME shared adapter registry under
// THIS invocation envelope. The shared C5 producer served the agents-source
// group ONCE; its accepted report + observation bytes are reused here for both
// C5 scopes, and (with the AIO / MKT / S02 bytes) for the composed P06 scope.
produceAndValidateScope("SP-X14-3D-REAL-PARSER", [
	{ role: "raw-report", file: AA01C5_REPORT_NAME },
	{ role: "observation", file: AA01C5_X14_OBSERVATION },
	{ role: "probe-request", file: AA01C5_PROBE_REQUEST },
	{ role: "probe-response", file: AA01C5_PROBE_RESPONSE },
	{ role: "probe-stderr", file: AA01C5_PROBE_STDERR },
])
produceAndValidateScope("SP-S02-BARRIER", [
	{ role: "raw-report", file: AA01C5_REPORT_NAME },
	{ role: "observation", file: AA01C5_S02_OBSERVATION },
])
produceAndValidateScope("SP-AUTO-IDENTITY-ORDER", [
	{ role: "raw-report", file: AA01_AIO_REPORT_NAME },
	{ role: "observation", file: AA01_AIO_OBSERVATION },
])
produceAndValidateScope("SP-QUEUE-PROJECTION-JOIN", [
	{ role: "raw-report", file: AA01_QUEUE_CONSUMER_REPORT },
	{ role: "host-report", file: AA01_QUEUE_HOST_REPORT },
	{ role: "publication-artifact", file: AA01_QUEUE_ARTIFACT },
	{ role: "consumer-out", file: AA01_QUEUE_CONSUMER_OUT },
])
produceAndValidateScope("SP-MKT-ROOT-DOWNSTREAM", [
	{ role: "raw-report", file: AA01_MKT_REPORT_NAME },
	{ role: "d1-evidence", file: "D1-canonical-positive.evidence.json" },
	{ role: "d1-profile", file: "D1-canonical-positive.profile.txt" },
	{ role: "d2-evidence", file: "D2-raw-fallback-alias.evidence.json" },
	{ role: "d2-profile", file: "D2-raw-fallback-alias.profile.txt" },
	{ role: "d3-evidence", file: "D3-unresolvable-raw-root.evidence.json" },
	{ role: "d4-evidence", file: "D4-isolation.evidence.json" },
])
// P06 depends on the already-validated C5 (X14/S02), AIO and MKT scopes from
// THIS SAME invocation: produce it only after its dependencies are available.
produceAndValidateScope("SP-P06-A2-A7-SCOPE", [
	{ role: "raw-report", file: AA01C5_REPORT_NAME },
	{ role: "a2-lifecycle-report", file: "vitest-default.json" },
	{ role: "a2-identity-report", file: AA01_AIO_REPORT_NAME },
	{ role: "a2-identity-observation", file: AA01_AIO_OBSERVATION },
	{ role: "a7-s02-observation", file: AA01C5_S02_OBSERVATION },
	{ role: "mkt-report", file: AA01_MKT_REPORT_NAME },
	{ role: "mkt-d1-evidence", file: "D1-canonical-positive.evidence.json" },
	{ role: "mkt-d3-evidence", file: "D3-unresolvable-raw-root.evidence.json" },
	{ role: "mkt-d4-evidence", file: "D4-isolation.evidence.json" },
])

/** Resolve one EXACT registered case identity against its raw report. */
function resolveCase(suiteKey: AaSuiteKey, caseId: string): { ok: boolean; detail: string } {
	const spec = AA01_SUITES[suiteKey]
	const report = reports.get(spec.config) ?? null
	const matches = assertionsForSuite(report, spec.path).filter((a) => designatedMatches(a.title, caseId))
	if (matches.length !== 1) return { ok: false, detail: `CASE_IDENTITY(${caseId} matched ${matches.length} in ${spec.path})` }
	if (matches[0]!.status !== "passed") return { ok: false, detail: `CASE_STATUS(${caseId} status=${String(matches[0]!.status)})` }
	return { ok: true, detail: `PASS(${caseId})` }
}

// ---- 4. derive every row verdict from the ACTUAL named assertions ----
const rowVerdicts: Array<{ id: string; verdict: "PASS" | "FAIL"; detail: string }> = []
const joinLines: string[] = []
for (const row of AA01_CORRESPONDENCE_ROWS as readonly AaRowSpec[]) {
	if (row.pairedProjection) {
		// handled below via the incumbent paired projection runner; its ROW line
		// is emitted ONLY with the independently checked paired evidence, so a
		// failed pair never leaves a contradictory placeholder row behind.
		rowVerdicts.push({ id: row.id, verdict: "FAIL", detail: "paired-projection-pending" })
		continue
	}
	const caseResults = row.cases.map((c) => ({ c, r: resolveCase(c.suite, c.caseId) }))
	const bad = caseResults.filter((x) => !x.r.ok)
	const ok = row.cases.length > 0 && bad.length === 0
	if (!ok) failures.push(`ROW ${row.id}: ${bad.map((b) => b.r.detail).join("; ") || "no cases"}`)
	rowVerdicts.push({ id: row.id, verdict: ok ? "PASS" : "FAIL", detail: ok ? `${row.cases.length} named case(s) passed` : `${bad.length} case failure(s)` })
	rowDetail.push(`ROW ${row.id} KIND=${row.kind} DISPOSITION=${row.disposition} VERDICT=${ok ? "PASS" : "FAIL"} PROPERTY=${row.property}`)
	if (ok) {
		for (const c of row.cases) joinLines.push(`JOIN ${row.id} suite=${c.suite} case=${c.caseId}`)
	}
}


// ---- 5. P15 / paired committed projection (incumbent paired runner) ----
// The incumbent paired runner mints its own fresh isolated run directories
// under `tmp/`, validates the producer artifact against the COMMITTED source,
// runs the real webview consumer and rejects five + five negative controls.
// It is invoked under THIS invocation's run id and asked to write its raw JSON
// reports into the evidence dir. Its own run directories are removed after the
// fresh artifacts have been copied byte-for-byte into the evidence dir.
const tmpRoot = join(REPO, "tmp")
const tmpRootExisted = (() => {
	try {
		readdirSync(tmpRoot)
		return true
	} catch {
		return false
	}
})()
if (!tmpRootExisted) mkdirSync(tmpRoot, { recursive: true })
const tmpBefore = new Set(readdirSync(tmpRoot))
const pairRun = spawnSync(process.execPath, [join(REPO, PAIR_RUNNER)], {
	cwd: REPO,
	encoding: "utf8",
	env: {
		...process.env,
		NO_COLOR: "1",
		AA01_C3C3C2_PAIR_RUN_ID: runId,
		AA01_C3C3C2_PAIR_REPORT_DIR: outDir,
	},
	timeout: 1_800_000,
	maxBuffer: 64 * 1024 * 1024,
})
const pairLog = `${pairRun.stdout ?? ""}${pairRun.stderr ?? ""}`
writeFileSync(join(outDir, "pair-log.txt"), pairLog, "utf8")
const pairExit = typeof pairRun.status === "number" ? pairRun.status : -1
lines.push(`AA01C3C4_PAIRED_PROJECTION_EXIT=${pairExit}`)
const pairLogLines = pairLog.split("\n")
const artifactOf = (marker: string): string | null => {
	for (const l of pairLogLines) {
		const idx = l.indexOf(marker)
		if (idx >= 0) return l.slice(idx + marker.length).trim()
	}
	return null
}
const hostArtifactPath = artifactOf("] artifact=")
const emitterArtifactPath = artifactOf("] emitter artifact=")
const copied: { host: string | null; emitter: string | null } = { host: null, emitter: null }
if (hostArtifactPath !== null && existsSync(hostArtifactPath)) {
	copyFileSync(hostArtifactPath, join(outDir, "pair-host-state.json"))
	copied.host = "pair-host-state.json"
}
if (emitterArtifactPath !== null && existsSync(emitterArtifactPath)) {
	copyFileSync(emitterArtifactPath, join(outDir, "pair-emitter-state.json"))
	copied.emitter = "pair-emitter-state.json"
}
try {
	for (const name of readdirSync(tmpRoot)) {
		if (!tmpBefore.has(name) && name.startsWith("aa01c3c3c2")) {
			rmSync(join(tmpRoot, name), { recursive: true, force: true })
		}
	}
} catch {
	/* best effort */
}
const pairReportName = (role: string): string => `pair-${role}-report.json`
const pairReportSha = (role: string): string => {
	const p = join(outDir, pairReportName(role))
	return existsSync(p) ? sha256(readFileSync(p)) : "MISSING"
}
const pairQualified =
	pairExit === 0 &&
	pairLogLines.some((l) => l.includes("QUALIFIED: producer+consumer PASS") && l.includes("negativesRejected=5")) &&
	pairLogLines.some((l) => l.includes("EMITTER QUALIFIED: producer+consumer PASS") && l.includes("negativesRejected=5")) &&
	copied.host !== null &&
	copied.emitter !== null &&
	["host", "consumer", "emitter-host", "emitter-consumer"].every((r) => pairReportSha(r) !== "MISSING")
lines.push(`AA01C3C4_PAIRED_PROJECTION=${pairQualified ? "QUALIFIED" : "FAILED"}`)
if (!pairQualified) failures.push(`PAIRED_PROJECTION: exit=${pairExit}`)
let pairLine = ""
if (pairQualified) {
	pairLine = [
		"PAIR",
		`run=${runId}`,
		`head=${subjectHead}`,
		`tree=${subjectTree}`,
		`artifact=${copied.host}`,
		`artifact_sha256=${sha256(readFileSync(join(outDir, copied.host!)))}`,
		`emitter_artifact=${copied.emitter}`,
		`emitter_artifact_sha256=${sha256(readFileSync(join(outDir, copied.emitter!)))}`,
		`host_report=${pairReportName("host")}`,
		`host_report_sha256=${pairReportSha("host")}`,
		`consumer_report=${pairReportName("consumer")}`,
		`consumer_report_sha256=${pairReportSha("consumer")}`,
		`emitter_host_report=${pairReportName("emitter-host")}`,
		`emitter_host_report_sha256=${pairReportSha("emitter-host")}`,
		`emitter_consumer_report=${pairReportName("emitter-consumer")}`,
		`emitter_consumer_report_sha256=${pairReportSha("emitter-consumer")}`,
		`log=pair-log.txt`,
		`log_sha256=${sha256(pairLog)}`,
		`negatives=10/10`,
	].join(" ")
}
for (const rv of rowVerdicts) {
	if (rv.id === "P15") {
		rv.verdict = pairQualified ? "PASS" : "FAIL"
		rv.detail = `exit=${pairExit} ${pairQualified ? "QUALIFIED" : "FAILED"}`
		const spec = AA01_CORRESPONDENCE_ROWS.find((r) => r.id === "P15") as AaRowSpec
		rowDetail.push(`ROW P15 KIND=${spec.kind} DISPOSITION=${spec.disposition} VERDICT=${rv.verdict} PROPERTY=${spec.property}`)
	}
}
if (pairLine.length > 0) rowDetail.push(pairLine)


// ---- 6. C5 SCOPE records (two validated scopes ONLY; no fabricated records) --
// The shared C5 producer wrote ONE raw agents-source report carrying the real
// C5 witness run. Only the two scopes whose canonical semantic adapters are
// registered emit a SCOPE record here; the remaining four scopes have no
// semantic adapter yet and are deliberately NOT fabricated.
const c5ScopeDetailLines: string[] = []
{
	const c5ReportPath = join(outDir, AA01C5_REPORT_NAME)
	const c5ReportBytes = existsSync(c5ReportPath) ? readFileSync(c5ReportPath) : Buffer.alloc(0)
	const c5ReportSha = sha256(c5ReportBytes)
	for (const spec of [
		{ id: "SP-X14-3D-REAL-PARSER", parentRow: "P14" },
		{ id: "SP-S02-BARRIER", parentRow: "C-SEATBELT" },
	] as const) {
		const sem = aa01ScopeSemanticReceiptDigest(spec.id, outDir)
		const semanticSuffix = "token" in sem ? "" : ` SEMANTIC=${sem.file} SEMANTIC_SHA256=${sem.sha256}`
		c5ScopeDetailLines.push(
			`SCOPE ${spec.id} ROW=${spec.parentRow} RUN=${runId} HEAD=${subjectHead} TREE=${subjectTree} REPORT=${AA01C5_REPORT_NAME} REPORT_SHA256=${c5ReportSha}${semanticSuffix}`,
		)
	}
}

// ---- 7. PROMOTED scope records (AIO, queue join, MKT, composed P06) ----
// Every semantic receipt was produced above from the ACTUAL evidence-dir bytes
// and validated through the ONE shared adapter registry under this invocation.
// The SCOPE record references the EXACT report the registered semantic receipt
// binds (`aa01ScopeSemanticReportRef`), never an unrelated green report.
const promotedScopeDetailLines: string[] = []
{
	for (const spec of [
		{ id: "SP-AUTO-IDENTITY-ORDER", parentRow: "P09", fallbackReport: AA01_AIO_REPORT_NAME },
		{ id: "SP-QUEUE-PROJECTION-JOIN", parentRow: "P15", fallbackReport: AA01_QUEUE_CONSUMER_REPORT },
		{ id: "SP-MKT-ROOT-DOWNSTREAM", parentRow: "C-MKTEMP-EVIDENCE-SCOPE", fallbackReport: AA01_MKT_REPORT_NAME },
		{ id: "SP-P06-A2-A7-SCOPE", parentRow: "P06", fallbackReport: AA01C5_REPORT_NAME },
	] as const) {
		const bound = aa01ScopeSemanticReportRef(spec.id, outDir)
		const reportFileName = "token" in bound ? spec.fallbackReport : bound.file
		const reportPath = join(outDir, reportFileName)
		const reportBytes = existsSync(reportPath) ? readFileSync(reportPath) : Buffer.alloc(0)
		const sem = aa01ScopeSemanticReceiptDigest(spec.id, outDir)
		const semanticSuffix = "token" in sem ? "" : ` SEMANTIC=${sem.file} SEMANTIC_SHA256=${sem.sha256}`
		promotedScopeDetailLines.push(
			`SCOPE ${spec.id} ROW=${spec.parentRow} RUN=${runId} HEAD=${subjectHead} TREE=${subjectTree} REPORT=${reportFileName} REPORT_SHA256=${sha256(reportBytes)}${semanticSuffix}`,
		)
	}
}

// ---- 6. detail + receipt ----
const detailLines = [
	`RUN=${runId}`,
	`SUBJECT_HEAD=${subjectHead}`,
	`SUBJECT_TREE=${subjectTree}`,
	...groupLines,
	...rowDetail.filter((l) => l.startsWith("ROW ")),
	...joinLines,
	...c5ScopeDetailLines,
	...promotedScopeDetailLines,
	...(pairLine.length > 0 ? [pairLine] : []),
]
const detailBytes = Buffer.from(`${detailLines.join("\n")}\n`, "utf8")
lines.push(`AA01C3C4_SUBJECT_HEAD=${subjectHead}`)
lines.push(`AA01C3C4_SUBJECT_TREE=${subjectTree}`)
const sortedRequired = [...AA01_REQUIRED_ROW_IDS].sort().join(",")
lines.push(`AA01C3C4_REQUIRED_ROW_IDS=${sortedRequired}`)
for (const rv of rowVerdicts) {
	lines.push(`AA01C3C4_ROW_${rv.id.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}=${rv.verdict}`)
}
const passedRequired = rowVerdicts.filter((r) => r.verdict === "PASS" && AA01_REQUIRED_ROW_IDS.includes(r.id)).length
lines.push(`AA01C3C4_REQUIRED_PASSED=${passedRequired}/${AA01_REQUIRED_ROW_IDS.length}`)
lines.push(`AA01C3C4_ROW_TOTAL=${AA01_ROSTER_ROW_IDS.length}`)
const ok = failures.length === 0
lines.push(`AA01C3C4_CORRESPONDENCE=${ok ? "PASS" : "FAIL"}`)
if (!ok) lines.push(`FAILURE=CORRESPONDENCE: ${failures.slice(0, 6).join(" | ")}`)
lines.push(`AA01C3C4_DETAIL=correspondence-detail.txt`)
lines.push(`AA01C3C4_DETAIL_SHA256=${sha256(detailBytes)}`)
writeFileSync(join(outDir, "correspondence-detail.txt"), detailBytes)
writeFileSync(join(outDir, "correspondence-receipt.txt"), `${lines.join("\n")}\n`, "utf8")
process.stdout.write(`${lines.join("\n")}\n`)
if (!ok) {
	process.stderr.write(`\nfailures:\n${failures.join("\n")}\n`)
	process.exit(1)
}
process.exit(0)

