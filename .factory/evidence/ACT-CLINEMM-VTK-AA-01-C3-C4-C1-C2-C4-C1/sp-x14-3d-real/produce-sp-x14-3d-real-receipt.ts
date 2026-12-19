/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1 (W2) — SP-X14-3D-REAL-PARSER scope
 * receipt PRODUCER. Invocation-bound: the expected subject HEAD/TREE and the
 * run id are supplied by the INVOCATION (env), never read from an artifact.
 *
 * It runs the c5 suite at the frozen subject with the additive observation
 * env (`AA01C1_SP_X14_3D_REAL_OUT`), captures the RAW vitest JSON report and
 * the RAW observation artifact bytes, RECOMPUTES the helper binary identity
 * (realpath, sha256, size, executable bit) during this producer run, executes
 * ONE independent direct binary probe (SEPARATE invocation: same helper binary
 * + exact protocol request bytes on stdin) and verifies lossless parsed
 * equality with the wrapper-decoded object canonical hash.
 *
 * Run (from repo root):
 *   SP_EXPECT_HEAD=<40hex> SP_EXPECT_TREE=<40hex> SP_RUN_ID=<runId> \
 *   bun .factory/evidence/.../sp-x14-3d-real/produce-sp-x14-3d-real-receipt.ts
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"

const HERE = import.meta.dir
const ROOT = path.resolve(HERE, "../../../..")
const sha256 = (v: Buffer | string): string => createHash("sha256").update(v).digest("hex")
const fail = (token: string, detail: string): never => {
	process.stderr.write(`SP_RECEIPT_PRODUCER_FAILED ${token}: ${detail}\n`)
	process.exit(1)
}
const git = (args: string[]): string => {
	const r = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" })
	if (r.status !== 0) fail("GIT_FAILED", `${args.join(" ")}: ${r.stderr ?? ""}`)
	return (r.stdout ?? "").trim()
}

const expectHead = (process.env.SP_EXPECT_HEAD ?? "").trim()
const expectTree = (process.env.SP_EXPECT_TREE ?? "").trim()
const runId = (process.env.SP_RUN_ID ?? "").trim()
if (!/^[0-9a-f]{40}$/.test(expectHead) || !/^[0-9a-f]{40}$/.test(expectTree) || runId.length === 0) {
	fail("MISSING_EXPECTATION", "SP_EXPECT_HEAD / SP_EXPECT_TREE / SP_RUN_ID are required")
}
const head = git(["rev-parse", "HEAD"])
const tree = git(["rev-parse", "HEAD^{tree}"])
if (head !== expectHead) fail("SUBJECT_HEAD_MISMATCH", `${head} != ${expectHead}`)
if (tree !== expectTree) fail("SUBJECT_TREE_MISMATCH", `${tree} != ${expectTree}`)
if (git(["status", "--porcelain", "--untracked-files=no"]).length > 0) {
	fail("TRACKED_TREE_DIRTY", "tracked modifications present at producer time")
}

const SUITE_REL =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts"
const SUITE_VSCODE_REL =
	"src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts"
const REQUIRED_CASES = ["X14-3d-real", "X14-3p"] as const

const files = {
	report: "sp-x14-3d-real-report.json",
	observation: "sp-x14-3d-real-observation.json",
	log: "sp-x14-3d-real-run.log",
	probeRequest: "sp-x14-3d-real-probe-request.bin",
	probeResponse: "sp-x14-3d-real-probe-response.bin",
	probeStderr: "sp-x14-3d-real-probe-stderr.bin",
	receipt: "sp-x14-3d-real-receipt.json",
}
for (const name of Object.values(files)) {
	if (existsSync(path.join(HERE, name))) fail("PREEXISTING_ARTIFACT", name)
}

const reportPath = path.join(HERE, files.report)
const observationPath = path.join(HERE, files.observation)
const vscodeCwd = path.join(ROOT, "apps/vscode")
const r = spawnSync(
	process.execPath,
	["x", "vitest", "run", "--config", "vitest.config.ts", "--reporter=json", `--outputFile=${reportPath}`, SUITE_VSCODE_REL],
	{
		cwd: vscodeCwd,
		encoding: "utf8",
		timeout: 900_000,
		maxBuffer: 64 * 1024 * 1024,
		env: {
			...process.env,
			NO_COLOR: "1",
			FORCE_COLOR: "0",
			AA01C1_SP_X14_3D_REAL_OUT: observationPath,
			AA01C1_SP_RUN_ID: runId,
			AA01C1_SP_SUBJECT_HEAD: head,
			AA01C1_SP_SUBJECT_TREE: tree,
		},
	},
)
writeFileSync(path.join(HERE, files.log), `${r.stdout ?? ""}${r.stderr ?? ""}`, "utf8")
if (r.status !== 0) fail("SUITE_EXIT", `vitest exit ${String(r.status)}`)
if (!existsSync(reportPath)) fail("MISSING_ARTIFACT", files.report)
if (!existsSync(observationPath)) fail("MISSING_ARTIFACT", files.observation)

const reportBytes = readFileSync(reportPath)
const observationBytes = readFileSync(observationPath)
const report = JSON.parse(reportBytes.toString("utf8")) as {
	numTotalTests?: number
	numFailedTests?: number
	numPassedTests?: number
	numPendingTests?: number
	numTodoTests?: number
	testResults?: Array<{ name?: string; assertionResults?: Array<{ title?: string; fullName?: string; status?: string }> }>
}
if (report.numFailedTests !== 0 || report.numPendingTests !== 0 || (report.numTodoTests ?? 0) !== 0) {
	fail("REPORT_NOT_GREEN", `failed=${String(report.numFailedTests)} pending=${String(report.numPendingTests)}`)
}
const assertions = (report.testResults ?? []).flatMap((f) => f.assertionResults ?? [])
const requiredCases = REQUIRED_CASES.map((caseId) => {
	const matched = assertions.filter((a) => typeof a.title === "string" && a.title.startsWith(`${caseId}:`))
	if (matched.length !== 1) fail("REQUIRED_CASE_IDENTITY", `${caseId} matched ${matched.length}`)
	const a = matched[0]!
	if (a.status !== "passed") fail("REQUIRED_CASE_NOT_PASSED", `${caseId} status ${String(a.status)}`)
	return { caseId, title: a.title ?? "", fullName: a.fullName ?? "", status: a.status }
})

const observation = JSON.parse(observationBytes.toString("utf8")) as {
	scopeId?: string
	caseId?: string
	runId?: string
	toolCallId?: string
	sourceSubject?: { head?: string | null; tree?: string | null }
	helper?: { binaryPath?: string | null; binaryRealpath?: string | null; binarySha256?: string | null }
	joinedSource?: { text?: string; byteLength?: number; sha256?: string }
	protocolRequest?: { bytes?: string; byteLength?: number; sha256?: string }
	decodedObject?: {
		protocolVersion?: number | null
		parseStatus?: string | null
		sourceSha256?: string | null
		canonicalSerializationSha256?: string | null
	}
	transport?: { sameObjectReference?: boolean; helperInvokeCountInDecision?: number }
	decision?: Record<string, unknown>
	plan?: { profileSource?: string | null; transformedCommand?: string | null; transformedCommandIsRawCommand?: boolean | null }
	admission?: { executorInvocations?: number; admittedToolCallId?: string | null }
}

// RECOMPUTE the helper binary identity during this producer run.
const binaryPath = observation.helper?.binaryRealpath ?? null
if (binaryPath === null) fail("HELPER_BINARY_ABSENT", "observation carries no helper binaryRealpath")
const binaryReal = realpathSync(binaryPath)
const binaryBytes = readFileSync(binaryReal)
const binaryStat = statSync(binaryReal)
const helperIdentity = {
	binaryPath: observation.helper?.binaryPath ?? null,
	binaryRealpath: binaryReal,
	binarySha256: sha256(binaryBytes),
	binaryByteLength: binaryStat.size,
	binaryExecutable: (binaryStat.mode & 0o111) !== 0,
	observedBinarySha256: observation.helper?.binarySha256 ?? null,
}

// SEPARATE independent direct binary probe (same helper binary + exact request bytes).
const requestBytes = Buffer.from(observation.protocolRequest?.bytes ?? "", "utf8")
const probe = spawnSync(binaryReal, [], { input: requestBytes, timeout: 10_000, maxBuffer: 16 * 1024 * 1024 })
const probeStdout = Buffer.isBuffer(probe.stdout) ? probe.stdout : Buffer.from(String(probe.stdout ?? ""), "utf8")
const probeStderr = Buffer.isBuffer(probe.stderr) ? probe.stderr : Buffer.from(String(probe.stderr ?? ""), "utf8")
writeFileSync(path.join(HERE, files.probeRequest), requestBytes)
writeFileSync(path.join(HERE, files.probeResponse), probeStdout)
writeFileSync(path.join(HERE, files.probeStderr), probeStderr)
if (probe.status !== 0) fail("PROBE_EXIT", `binary exit ${String(probe.status)}`)
let probeParsed: unknown
try {
	probeParsed = JSON.parse(probeStdout.toString("utf8"))
} catch {
	fail("PROBE_UNPARSEABLE", "direct binary probe stdout is not JSON")
}
const probeCanonical = JSON.stringify(probeParsed)
const losslessParsedEqual =
	sha256(probeCanonical) === (observation.decodedObject?.canonicalSerializationSha256 ?? "") &&
	(probeParsed as { sourceSha256?: string }).sourceSha256 === (observation.decodedObject?.sourceSha256 ?? "")
if (!losslessParsedEqual) {
	fail("PROBE_LOSSLESS_MISMATCH", `probe canonical ${sha256(probeCanonical)} != observed`)
}

const receipt = {
	scope_id: "SP-X14-3D-REAL-PARSER",
	parent_row: "P14",
	subject: { head, tree },
	run_id: runId,
	produced_by: {
		script: ".factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1/sp-x14-3d-real/produce-sp-x14-3d-real-receipt.ts",
		script_sha256: sha256(readFileSync(path.join(HERE, "produce-sp-x14-3d-real-receipt.ts"))),
	},
	suite: { path: SUITE_REL, sha256: sha256(readFileSync(path.join(ROOT, SUITE_REL))) },
	configuration: {
		verbatim_command: "bun x vitest run --config vitest.config.ts --reporter=json <report> <suite>",
		additive_env: "AA01C1_SP_X14_3D_REAL_OUT + AA01C1_SP_RUN_ID + AA01C1_SP_SUBJECT_HEAD/TREE only; no production behaviour change",
	},
	raw_report: {
		file: files.report,
		sha256: sha256(reportBytes),
		numTotalTests: report.numTotalTests ?? null,
		numPassedTests: report.numPassedTests ?? null,
		numFailedTests: report.numFailedTests ?? null,
		numPendingTests: report.numPendingTests ?? null,
		numTodoTests: report.numTodoTests ?? null,
		required_cases: requiredCases,
	},
	log: { file: files.log, sha256: sha256(readFileSync(path.join(HERE, files.log))) },
	observation: { file: files.observation, sha256: sha256(observationBytes), byteLength: observationBytes.length },
	helper: helperIdentity,
	parser_probe: {
		label: "SEPARATE_INVOCATION",
		invocation:
			"direct spawn of the same helper binary with the exact protocol request bytes on stdin (independent from the wrapper invocation in X14-3d-real)",
		request: { file: files.probeRequest, byteLength: requestBytes.length, sha256: sha256(requestBytes) },
		response: { file: files.probeResponse, byteLength: probeStdout.length, sha256: sha256(probeStdout) },
		stderr: { file: files.probeStderr, byteLength: probeStderr.length, sha256: sha256(probeStderr) },
		exitStatus: probe.status,
		parsed_losslessly_equals_observed_decoded_object: losslessParsedEqual,
		parsed: {
			protocolVersion: (probeParsed as { protocolVersion?: unknown }).protocolVersion ?? null,
			parseStatus: (probeParsed as { parseStatus?: unknown }).parseStatus ?? null,
			sourceSha256: (probeParsed as { sourceSha256?: unknown }).sourceSha256 ?? null,
			canonical_serialization_sha256: sha256(probeCanonical),
		},
	},
	digests: {
		joined_source_sha256: observation.joinedSource?.sha256 ?? null,
		protocol_request_sha256: observation.protocolRequest?.sha256 ?? null,
		decoded_object_canonical_sha256: observation.decodedObject?.canonicalSerializationSha256 ?? null,
		raw_probe_stdout_sha256: sha256(probeStdout),
	},
	consumed: {
		tool_call_id: observation.toolCallId ?? null,
		same_object_transport: observation.transport?.sameObjectReference === true,
		helper_invoke_count: observation.transport?.helperInvokeCountInDecision ?? null,
		decision: observation.decision ?? null,
		plan: observation.plan ?? null,
		admission: observation.admission ?? null,
	},
	boundary: {
		wrapper_stdout:
			"MvdanShHelper.invoke returns only the decoded ParsedShell object; raw wrapper stdout is not exposed at this test boundary",
		canonical_object_vs_raw_stdout:
			"decoded_object_canonical_sha256 is the deterministic serialization hash of the decoded object; raw_probe_stdout_sha256 is the raw stdout hash of the SEPARATE direct binary invocation",
	},
}
const receiptBytes = Buffer.from(`${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
writeFileSync(path.join(HERE, files.receipt), receiptBytes)
process.stdout.write(
	[
		`SP_RECEIPT_FILE=${files.receipt}`,
		`SP_RECEIPT_SHA256=${sha256(receiptBytes)}`,
		`SP_SUBJECT_HEAD=${head}`,
		`SP_SUBJECT_TREE=${tree}`,
		`SP_RUN_ID=${runId}`,
		`SP_HELPER_SHA256=${helperIdentity.binarySha256}`,
		`SP_JOINED_SOURCE_SHA256=${String(receipt.digests.joined_source_sha256)}`,
		`SP_PROTOCOL_REQUEST_SHA256=${String(receipt.digests.protocol_request_sha256)}`,
		`SP_DECODED_OBJECT_CANONICAL_SHA256=${String(receipt.digests.decoded_object_canonical_sha256)}`,
		`SP_RAW_PROBE_STDOUT_SHA256=${String(receipt.digests.raw_probe_stdout_sha256)}`,
		"SP_RECEIPT_PRODUCED=1",
	].join("\n") + "\n",
)
