/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1 (W2) — SP-X14-3D-REAL-PARSER scope
 * receipt VALIDATOR + negative self-controls. NOT a generalized framework: it
 * validates ONE invocation-bound receipt against independently supplied
 * expected proof context (env) and the ACTUAL raw bytes. It never trusts a
 * producer-declared success string and never derives its expectations from
 * the receipt being validated.
 *
 * Positive run (from repo root):
 *   SP_EXPECT_HEAD=<40hex> SP_EXPECT_TREE=<40hex> SP_EXPECT_RUN_ID=<runId> \
 *   SP_EXPECT_HELPER_SHA256=<64hex> SP_EXPECT_SOURCE_SHA256=<64hex> \
 *   SP_EXPECT_REQUEST_SHA256=<64hex> [SP_EXPECT_PROFILE=host_safe_git_diff_profile] \
 *   [SP_EXPECT_CASES=X14-3d-real,X14-3p] [SP_EXPECT_EXECUTOR_INVOCATIONS=1] \
 *   bun .../validate-sp-x14-3d-real-receipt.ts [evidenceDir]
 *
 * Negative controls:
 *   ... bun .../validate-sp-x14-3d-real-receipt.ts --self-controls [evidenceDir]
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

const HERE = import.meta.dir
const ROOT = path.resolve(HERE, "../../../..")
const sha256 = (v: Buffer | string): string => createHash("sha256").update(v).digest("hex")
const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

class Reject extends Error {
	constructor(
		readonly token: string,
		detail: string,
	) {
		super(`${token}: ${detail}`)
	}
}
const fail = (token: string, detail: string): never => {
	throw new Reject(token, detail)
}

const FILES = {
	report: "sp-x14-3d-real-report.json",
	observation: "sp-x14-3d-real-observation.json",
	probeRequest: "sp-x14-3d-real-probe-request.bin",
	probeResponse: "sp-x14-3d-real-probe-response.bin",
	probeStderr: "sp-x14-3d-real-probe-stderr.bin",
	receipt: "sp-x14-3d-real-receipt.json",
} as const

export interface SpExpect {
	head: string
	tree: string
	runId: string
	helperSha256: string
	sourceSha256: string
	requestSha256: string
	profile: string
	cases: string[]
	executorInvocations: number
}

const readRequired = (dir: string, name: string): Buffer => {
	const p = path.join(dir, name)
	if (!existsSync(p)) fail("MISSING_ARTIFACT", name)
	return readFileSync(p)
}
const git = (args: string[]): string => {
	const r = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" })
	if (r.status !== 0) fail("GIT_FAILED", `${args.join(" ")}`)
	return (r.stdout ?? "").trim()
}

export function validateReceipt(dir: string, expect: SpExpect): string {
	const receiptBytes = readRequired(dir, FILES.receipt)
	let receipt: Record<string, unknown>
	try {
		const parsed = JSON.parse(receiptBytes.toString("utf8")) as unknown
		if (!isRecord(parsed)) fail("RECEIPT_UNREADABLE", "receipt root is not an object")
		receipt = parsed as Record<string, unknown>
	} catch (error) {
		if (error instanceof Reject) throw error
		fail("RECEIPT_UNREADABLE", String(error))
	}

	// --- subject + run identity (invocation-bound) -------------------------
	const subject = receipt.subject as { head?: string; tree?: string } | undefined
	if (subject?.head !== expect.head) fail("SUBJECT_HEAD_MISMATCH", `${String(subject?.head)} != ${expect.head}`)
	if (subject?.tree !== expect.tree) fail("SUBJECT_TREE_MISMATCH", `${String(subject?.tree)} != ${expect.tree}`)
	if (receipt.run_id !== expect.runId) fail("RUN_ID_MISMATCH", `${String(receipt.run_id)} != ${expect.runId}`)
	const actualHead = git(["rev-parse", "HEAD"])
	const actualTree = git(["rev-parse", "HEAD^{tree}"])
	if (actualHead !== expect.head) fail("SUBJECT_HEAD_MISMATCH", `repo HEAD ${actualHead} != ${expect.head}`)
	if (actualTree !== expect.tree) fail("SUBJECT_TREE_MISMATCH", `repo TREE ${actualTree} != ${expect.tree}`)
	if (git(["status", "--porcelain", "--untracked-files=no"]).length > 0) {
		fail("TRACKED_TREE_DIRTY", "tracked modifications present at validation time")
	}

	// --- raw report bytes --------------------------------------------------
	const reportBytes = readRequired(dir, FILES.report)
	const rawReport = receipt.raw_report as { sha256?: string; file?: string } | undefined
	if (rawReport?.file !== FILES.report) fail("REPORT_DIGEST_MISMATCH", "receipt raw_report.file mismatch")
	if (rawReport?.sha256 !== sha256(reportBytes)) {
		fail("REPORT_DIGEST_MISMATCH", `receipt ${String(rawReport?.sha256)} != actual ${sha256(reportBytes)}`)
	}
	const report = JSON.parse(reportBytes.toString("utf8")) as {
		numTotalTests?: number
		numFailedTests?: number
		numPassedTests?: number
		numPendingTests?: number
		numTodoTests?: number
		testResults?: Array<{ assertionResults?: Array<{ title?: string; status?: string }> }>
	}
	const assertions = (report.testResults ?? []).flatMap((f) => f.assertionResults ?? [])
	for (const caseId of expect.cases) {
		const matched = assertions.filter((a) => typeof a.title === "string" && a.title.startsWith(`${caseId}:`))
		if (matched.length !== 1) fail("REQUIRED_CASE_MISSING", `${caseId} matched ${matched.length}`)
		const status = matched[0]!.status
		if (status === "skipped" || status === "pending" || status === "todo") {
			fail("REQUIRED_CASE_SKIPPED", `${caseId} status ${String(status)}`)
		}
		if (status !== "passed") fail("REQUIRED_CASE_NOT_PASSED", `${caseId} status ${String(status)}`)
	}
	if (report.numFailedTests !== 0 || report.numPendingTests !== 0 || (report.numTodoTests ?? 0) !== 0) {
		fail("REPORT_NOT_GREEN", `failed=${String(report.numFailedTests)} pending=${String(report.numPendingTests)}`)
	}
	const declaredCases = (rawReport as { required_cases?: Array<{ caseId?: string; status?: string }> }).required_cases ?? []
	for (const caseId of expect.cases) {
		const d = declaredCases.find((c) => c.caseId === caseId)
		if (d === undefined || d.status !== "passed") fail("REQUIRED_CASE_MISSING", `receipt required_cases lacks passing ${caseId}`)
	}

	// --- observation bytes -------------------------------------------------
	const observationBytes = readRequired(dir, FILES.observation)
	const obsRef = receipt.observation as { sha256?: string; file?: string } | undefined
	if (obsRef?.file !== FILES.observation) fail("OBSERVATION_DIGEST_MISMATCH", "receipt observation.file mismatch")
	if (obsRef?.sha256 !== sha256(observationBytes)) {
		fail("OBSERVATION_DIGEST_MISMATCH", `receipt ${String(obsRef?.sha256)} != actual ${sha256(observationBytes)}`)
	}
	const observation = JSON.parse(observationBytes.toString("utf8")) as Record<string, unknown>
	if (observation.scopeId !== "SP-X14-3D-REAL-PARSER") fail("OBSERVATION_UNREADABLE", "scopeId mismatch")
	if (observation.runId !== expect.runId) fail("RUN_ID_MISMATCH", `observation ${String(observation.runId)}`)
	const obsSubject = observation.sourceSubject as { head?: string | null; tree?: string | null } | undefined
	if (obsSubject?.head !== expect.head) fail("SUBJECT_HEAD_MISMATCH", `observation ${String(obsSubject?.head)}`)
	if (obsSubject?.tree !== expect.tree) fail("SUBJECT_TREE_MISMATCH", `observation ${String(obsSubject?.tree)}`)

	// --- helper identity (recomputed from disk) ----------------------------
	const helperReceipt = receipt.helper as
		| { binaryRealpath?: string; binarySha256?: string; binaryExecutable?: boolean }
		| undefined
	const obsHelper = observation.helper as { binaryRealpath?: string | null; binarySha256?: string | null } | undefined
	const helperSha = helperReceipt?.binarySha256
	if (helperSha !== expect.helperSha256) {
		fail("HELPER_FINGERPRINT_MISMATCH", `receipt ${String(helperSha)} != expected ${expect.helperSha256}`)
	}
	if (obsHelper?.binarySha256 !== expect.helperSha256) {
		fail("HELPER_FINGERPRINT_MISMATCH", `observation ${String(obsHelper?.binarySha256)}`)
	}
	if (helperReceipt?.binaryExecutable !== true) fail("HELPER_FINGERPRINT_MISMATCH", "helper binary not executable")
	const binaryReal = helperReceipt?.binaryRealpath
	if (typeof binaryReal !== "string" || !existsSync(binaryReal)) fail("HELPER_FINGERPRINT_MISMATCH", "helper binary absent")
	const recomputedHelperSha = sha256(readFileSync(binaryReal as string))
	if (recomputedHelperSha !== expect.helperSha256) {
		fail("HELPER_FINGERPRINT_MISMATCH", `recomputed ${recomputedHelperSha} != expected ${expect.helperSha256}`)
	}

	// --- source / request / output digests ---------------------------------
	const joinedSource = observation.joinedSource as { sha256?: string } | undefined
	const decodedObject = observation.decodedObject as
		| {
				protocolVersion?: number | null
				parseStatus?: string | null
				sourceSha256?: string | null
				canonicalSerializationSha256?: string | null
		  }
		| undefined
	const protocolRequest = observation.protocolRequest as { bytes?: string; sha256?: string } | undefined
	const transport = observation.transport as
		| { sameObjectReference?: boolean; helperInvokeCountInDecision?: number; invokeJoinedSource?: { sha256?: string } }
		| undefined
	if (joinedSource?.sha256 !== expect.sourceSha256) {
		fail("SOURCE_DIGEST_MISMATCH", `joinedSource ${String(joinedSource?.sha256)} != expected ${expect.sourceSha256}`)
	}
	if (decodedObject?.sourceSha256 !== expect.sourceSha256) {
		fail("SOURCE_DIGEST_MISMATCH", `decodedObject.sourceSha256 ${String(decodedObject?.sourceSha256)}`)
	}
	if (transport?.invokeJoinedSource?.sha256 !== expect.sourceSha256) {
		fail("SOURCE_DIGEST_MISMATCH", "transport.invokeJoinedSource.sha256 mismatch")
	}
	if (protocolRequest?.sha256 !== expect.requestSha256) {
		fail("REQUEST_DIGEST_MISMATCH", `observation protocolRequest ${String(protocolRequest?.sha256)}`)
	}
	const requestBytes = readRequired(dir, FILES.probeRequest)
	if (sha256(requestBytes) !== expect.requestSha256) {
		fail("REQUEST_DIGEST_MISMATCH", `probe request bytes ${sha256(requestBytes)}`)
	}
	if (protocolRequest?.bytes !== undefined && Buffer.compare(Buffer.from(protocolRequest.bytes, "utf8"), requestBytes) !== 0) {
		fail("REQUEST_DIGEST_MISMATCH", "observation protocolRequest.bytes != probe request bytes")
	}
	const responseBytes = readRequired(dir, FILES.probeResponse)
	const probe = receipt.parser_probe as
		| { response?: { sha256?: string; file?: string }; parsed?: { protocolVersion?: unknown; parseStatus?: unknown; sourceSha256?: unknown; canonical_serialization_sha256?: string } }
		| undefined
	if (probe?.response?.file !== FILES.probeResponse || probe?.response?.sha256 !== sha256(responseBytes)) {
		fail("OUTPUT_DIGEST_MISMATCH", `receipt probe response ${String(probe?.response?.sha256)} != actual ${sha256(responseBytes)}`)
	}
	if (decodedObject?.protocolVersion !== 4) fail("OUTPUT_DIGEST_MISMATCH", `decoded protocolVersion ${String(decodedObject?.protocolVersion)}`)
	if (decodedObject?.parseStatus !== "complete") fail("OUTPUT_DIGEST_MISMATCH", `decoded parseStatus ${String(decodedObject?.parseStatus)}`)
	let probeParsed: unknown
	try {
		probeParsed = JSON.parse(responseBytes.toString("utf8"))
	} catch {
		fail("OUTPUT_DIGEST_MISMATCH", "probe response bytes are not JSON")
	}
	const canonical = JSON.stringify(probeParsed)
	if (sha256(canonical) !== decodedObject?.canonicalSerializationSha256) {
		fail(
			"OUTPUT_DIGEST_MISMATCH",
			`canonical ${sha256(canonical)} != observed decoded ${String(decodedObject?.canonicalSerializationSha256)}`,
		)
	}
	if ((probeParsed as { sourceSha256?: string }).sourceSha256 !== expect.sourceSha256) {
		fail("SOURCE_DIGEST_MISMATCH", "probe parsed sourceSha256 mismatch")
	}
	if (probe?.parsed?.protocolVersion !== 4 || probe?.parsed?.parseStatus !== "complete") {
		fail("OUTPUT_DIGEST_MISMATCH", "receipt probe parsed fields not complete/v4")
	}

	// --- transport + plan + admission --------------------------------------
	if (transport?.sameObjectReference !== true) fail("TRANSPORT_NOT_SAME_OBJECT", "sameObjectReference not true")
	if (transport?.helperInvokeCountInDecision !== 1) fail("TRANSPORT_NOT_SAME_OBJECT", "helper invoke count != 1")
	const plan = observation.plan as
		| { profileSource?: string | null; transformedCommand?: string | null; transformedCommandIsRawCommand?: boolean | null }
		| undefined
	if (plan?.profileSource !== expect.profile) fail("PLAN_INVALID", `profileSource ${String(plan?.profileSource)}`)
	if (plan?.transformedCommandIsRawCommand !== false) fail("PLAN_INVALID", "transformed command was the raw command")
	if (typeof plan?.transformedCommand !== "string" || plan.transformedCommand === "git diff --stat") {
		fail("PLAN_INVALID", "transformed command missing/raw")
	}
	const decision = observation.decision as Record<string, unknown> | undefined
	if (decision?.approved !== true || decision?.kind !== "allow" || decision?.matchedRuleSource !== "host_safe_git_diff") {
		fail("PLAN_INVALID", "decision is not the expected hardened git ALLOW")
	}
	const admission = observation.admission as
		| { executorInvocations?: number; admittedToolCallId?: string | null }
		| undefined
	if (admission?.executorInvocations !== expect.executorInvocations) {
		fail("ADMISSION_INVALID", `executorInvocations ${String(admission?.executorInvocations)} != ${expect.executorInvocations}`)
	}
	const occurrence = observation.occurrence as { decidedToolCallId?: string | null; admittedToolCallId?: string | null } | undefined
	const toolCallId = observation.toolCallId
	if (
		typeof toolCallId !== "string" ||
		admission?.admittedToolCallId !== toolCallId ||
		occurrence?.decidedToolCallId !== toolCallId ||
		occurrence?.admittedToolCallId !== toolCallId
	) {
		fail("ADMISSION_INVALID", "toolCallId join is not consistent across decision/occurrence/admission")
	}
	const consumed = receipt.consumed as { same_object_transport?: boolean; helper_invoke_count?: number; tool_call_id?: unknown } | undefined
	if (consumed?.same_object_transport !== true || consumed?.helper_invoke_count !== 1 || consumed?.tool_call_id !== toolCallId) {
		fail("TRANSPORT_NOT_SAME_OBJECT", "receipt consumed identity mismatch")
	}

	return sha256(receiptBytes)
}

// ---------------------------------------------------------------------------
// CLI: positive validation or negative self-controls
// ---------------------------------------------------------------------------
const envExpect = (): SpExpect => {
	const head = (process.env.SP_EXPECT_HEAD ?? "").trim()
	const tree = (process.env.SP_EXPECT_TREE ?? "").trim()
	const runId = (process.env.SP_EXPECT_RUN_ID ?? "").trim()
	const helperSha256 = (process.env.SP_EXPECT_HELPER_SHA256 ?? "").trim()
	const sourceSha256 = (process.env.SP_EXPECT_SOURCE_SHA256 ?? "").trim()
	const requestSha256 = (process.env.SP_EXPECT_REQUEST_SHA256 ?? "").trim()
	const profile = (process.env.SP_EXPECT_PROFILE ?? "host_safe_git_diff_profile").trim()
	const cases = (process.env.SP_EXPECT_CASES ?? "X14-3d-real,X14-3p")
		.split(",")
		.map((s) => s.trim())
		.filter((s) => s.length > 0)
	const executorInvocations = Number((process.env.SP_EXPECT_EXECUTOR_INVOCATIONS ?? "1").trim())
	if (
		!/^[0-9a-f]{40}$/.test(head) ||
		!/^[0-9a-f]{40}$/.test(tree) ||
		runId.length === 0 ||
		!/^[0-9a-f]{64}$/.test(helperSha256) ||
		!/^[0-9a-f]{64}$/.test(sourceSha256) ||
		!/^[0-9a-f]{64}$/.test(requestSha256) ||
		cases.length === 0 ||
		!Number.isInteger(executorInvocations)
	) {
		fail("MISSING_EXPECTATION", "invocation-supplied expected proof context is incomplete")
	}
	return { head, tree, runId, helperSha256, sourceSha256, requestSha256, profile, cases, executorInvocations }
}

const cloneEvidence = (src: string): string => {
	const dst = mkdtempSync(path.join(tmpdir(), "aa01c1-sp-control-"))
	for (const name of Object.values(FILES)) cpSync(path.join(src, name), path.join(dst, name))
	return dst
}

const rewriteObservation = (dir: string, mutate: (obs: Record<string, unknown>) => void): void => {
	const obsPath = path.join(dir, FILES.observation)
	const obs = JSON.parse(readFileSync(obsPath, "utf8")) as Record<string, unknown>
	mutate(obs)
	const obsBytes = Buffer.from(`${JSON.stringify(obs, null, "\t")}\n`, "utf8")
	writeFileSync(obsPath, obsBytes)
	const rPath = path.join(dir, FILES.receipt)
	const receipt = JSON.parse(readFileSync(rPath, "utf8")) as Record<string, unknown>
	;(receipt.observation as { sha256?: string }).sha256 = sha256(obsBytes)
	writeFileSync(rPath, `${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
}

const rewriteReport = (dir: string, mutate: (report: Record<string, unknown>) => void): void => {
	const reportPath = path.join(dir, FILES.report)
	const report = JSON.parse(readFileSync(reportPath, "utf8")) as Record<string, unknown>
	mutate(report)
	const reportBytes = Buffer.from(`${JSON.stringify(report, null, "\t")}\n`, "utf8")
	writeFileSync(reportPath, reportBytes)
	const rPath = path.join(dir, FILES.receipt)
	const receipt = JSON.parse(readFileSync(rPath, "utf8")) as Record<string, unknown>
	;(receipt.raw_report as { sha256?: string }).sha256 = sha256(reportBytes)
	writeFileSync(rPath, `${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
}

const runSelfControls = (srcDir: string, base: SpExpect): boolean => {
	let allOk = true
	const cases: Array<{ name: string; token: string; run: (dir: string) => SpExpect }> = [
		{
			name: "missing-artifact(observation removed)",
			token: "MISSING_ARTIFACT",
			run: (dir) => {
				rmSync(path.join(dir, FILES.observation), { force: true })
				return base
			},
		},
		{ name: "wrong-subject-head", token: "SUBJECT_HEAD_MISMATCH", run: () => ({ ...base, head: "0".repeat(40) }) },
		{ name: "wrong-subject-tree", token: "SUBJECT_TREE_MISMATCH", run: () => ({ ...base, tree: "0".repeat(40) }) },
		{ name: "wrong-run-id", token: "RUN_ID_MISMATCH", run: () => ({ ...base, runId: "other-run" }) },
		{
			name: "wrong-helper-fingerprint",
			token: "HELPER_FINGERPRINT_MISMATCH",
			run: () => ({ ...base, helperSha256: "1".repeat(64) }),
		},
		{
			name: "wrong-request-digest",
			token: "REQUEST_DIGEST_MISMATCH",
			run: () => ({ ...base, requestSha256: "2".repeat(64) }),
		},
		{
			name: "rehashed-wrong-provenance(source digest altered + rehashed)",
			token: "SOURCE_DIGEST_MISMATCH",
			run: (dir) => {
				rewriteObservation(dir, (obs) => {
					;(obs.joinedSource as { sha256?: string }).sha256 = "3".repeat(64)
				})
				return base
			},
		},
		{
			name: "altered-output(rehashed probe response)",
			token: "OUTPUT_DIGEST_MISMATCH",
			run: (dir) => {
				const p = path.join(dir, FILES.probeResponse)
				const txt = readFileSync(p, "utf8").replace('"hasCommandSubstitution":false', '"hasCommandSubstitution":true')
				const bytes = Buffer.from(txt, "utf8")
				writeFileSync(p, bytes)
				const rPath = path.join(dir, FILES.receipt)
				const receipt = JSON.parse(readFileSync(rPath, "utf8")) as Record<string, unknown>
				;(receipt.parser_probe as { response: { sha256: string } }).response.sha256 = sha256(bytes)
				writeFileSync(rPath, `${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
				return base
			},
		},
		{
			name: "invalid-plan(profileSource replaced + rehashed)",
			token: "PLAN_INVALID",
			run: (dir) => {
				rewriteObservation(dir, (obs) => {
					;(obs.plan as { profileSource?: string }).profileSource = "raw_command_profile"
				})
				return base
			},
		},
		{
			name: "invalid-admission(executorInvocations 2 + rehashed)",
			token: "ADMISSION_INVALID",
			run: (dir) => {
				rewriteObservation(dir, (obs) => {
					;(obs.admission as { executorInvocations?: number }).executorInvocations = 2
				})
				return base
			},
		},
		{
			name: "omitted-required-case(X14-3p removed from raw report + rehashed)",
			token: "REQUIRED_CASE_MISSING",
			run: (dir) => {
				rewriteReport(dir, (report) => {
					const files = report.testResults as Array<{ assertionResults?: Array<{ title?: string }> }>
					for (const f of files) {
						f.assertionResults = (f.assertionResults ?? []).filter(
							(a) => typeof a.title !== "string" || !a.title.startsWith("X14-3p:"),
						)
					}
					report.numTotalTests = Number(report.numTotalTests) - 1
					report.numPassedTests = Number(report.numPassedTests) - 1
				})
				return base
			},
		},
		{
			name: "skipped-required-case(X14-3p skipped + rehashed)",
			token: "REQUIRED_CASE_SKIPPED",
			run: (dir) => {
				rewriteReport(dir, (report) => {
					const files = report.testResults as Array<{ assertionResults?: Array<{ title?: string; status?: string }> }>
					for (const f of files) {
						for (const a of f.assertionResults ?? []) {
							if (typeof a.title === "string" && a.title.startsWith("X14-3p:")) a.status = "skipped"
						}
					}
					report.numPassedTests = Number(report.numPassedTests) - 1
					report.numPendingTests = Number(report.numPendingTests) + 1
				})
				return base
			},
		},
	]
	for (const c of cases) {
		const dir = cloneEvidence(srcDir)
		try {
			const expect = c.run(dir)
			validateReceipt(dir, expect)
			process.stdout.write(`SP_SELF_CONTROL ${c.name} -> ACCEPTED(unexpected)\n`)
			allOk = false
		} catch (error) {
			if (error instanceof Reject && error.token === c.token) {
				process.stdout.write(`SP_SELF_CONTROL ${c.name} -> REJECTED ${error.token}\n`)
			} else {
				process.stdout.write(
					`SP_SELF_CONTROL ${c.name} -> WRONG_BOUNDARY ${error instanceof Reject ? error.token : String(error)}\n`,
				)
				allOk = false
			}
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	}
	return allOk
}

const main = (): void => {
	const args = process.argv.slice(2)
	const selfControls = args.includes("--self-controls")
	const dirArg = args.find((a) => !a.startsWith("--"))
	const dir = dirArg === undefined ? HERE : path.resolve(process.cwd(), dirArg)
	const base = envExpect()
	if (selfControls) {
		const ok = runSelfControls(dir, base)
		process.stdout.write(`SP_SELF_CONTROLS=${ok ? "ALL_REJECTED_AT_EXPECTED_BOUNDARY" : "FAILED"}\n`)
		process.exit(ok ? 0 : 1)
	}
	try {
		const digest = validateReceipt(dir, base)
		process.stdout.write(`SP_RECEIPT_VALIDATED_SHA256=${digest}\n`)
		process.stdout.write(`SP_SUBJECT_HEAD=${base.head}\nSP_SUBJECT_TREE=${base.tree}\nSP_RUN_ID=${base.runId}\n`)
		process.stdout.write("SP_SCOPE_RECEIPT_ACCEPTED=1\n")
	} catch (error) {
		process.stdout.write(`SP_RECEIPT_REJECTED ${error instanceof Reject ? `${error.token}: ${error.detail}` : String(error)}\n`)
		process.exitCode = 1
	}
}

if (import.meta.main) main()
