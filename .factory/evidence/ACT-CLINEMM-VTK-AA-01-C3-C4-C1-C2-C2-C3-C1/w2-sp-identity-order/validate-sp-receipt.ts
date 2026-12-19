/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1 (W2) — LOCAL SP-AUTO-IDENTITY-ORDER
 * receipt validator.
 *
 * NOT a generalized framework: it validates ONE receipt against an
 * independently supplied expected case set, the frozen committed subject
 * (HEAD/TREE) and the ACTUAL raw artifact bytes of this run. It never trusts
 * a hand-written claim.
 *
 * Run (from repo root):
 *   SP_EXPECT_HEAD=<40hex> SP_EXPECT_TREE=<40hex> SP_RUN_ID=<runId> \
 *   bun .factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1/w2-sp-identity-order/validate-sp-receipt.ts
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

const HERE = import.meta.dir
const ROOT = path.resolve(HERE, "../../../..")
const EV = path.relative(ROOT, HERE)

const sha256 = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex")
const fail = (token: string, detail: string): never => {
	process.stderr.write(`SP_RECEIPT_REJECTED ${token}: ${detail}\n`)
	process.exit(1)
}
const git = (args: string[]): string =>
	execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim()

const expectHead = (process.env.SP_EXPECT_HEAD ?? "").trim()
const expectTree = (process.env.SP_EXPECT_TREE ?? "").trim()
const runId = (process.env.SP_RUN_ID ?? "").trim()
const expectedCases = (process.env.SP_EXPECT_CASES ?? "SP-AIO-1,SP-AIO-2,SP-AIO-3,SP-AIO-4,SP-AIO-5,SP-AIO-6")
	.split(",")
	.map((s) => s.trim())
	.filter((s) => s.length > 0)
if (!/^[0-9a-f]{40}$/.test(expectHead) || !/^[0-9a-f]{40}$/.test(expectTree) || runId.length === 0) {
	fail("MISSING_EXPECTATION", "SP_EXPECT_HEAD / SP_EXPECT_TREE / SP_RUN_ID are required")
}
const head = git(["rev-parse", "HEAD"])
const tree = git(["rev-parse", "HEAD^{tree}"])
if (head !== expectHead) fail("SUBJECT_HEAD_MISMATCH", `${head} != ${expectHead}`)
if (tree !== expectTree) fail("SUBJECT_TREE_MISMATCH", `${tree} != ${expectTree}`)
if (git(["status", "--porcelain", "--untracked-files=no"]).length > 0) {
	fail("TRACKED_TREE_DIRTY", "tracked modifications present at validation time")
}

const SOURCE_FILES = [
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c2-c3-c1.sp-identity-order.host.test.ts",
	"apps/vscode/src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts",
	"apps/vscode/vitest.config.aa01-agents-source.ts",
	"sdk/packages/shared/src/llms/tools.ts",
	"apps/vscode/src/sdk/session-auto-approval.ts",
	"apps/vscode/src/sdk/SdkController.ts",
	"apps/vscode/src/sdk/sdk-interaction-coordinator.ts",
	"sdk/packages/agents/src/agent-runtime.ts",
] as const
const sourceHashes: Record<string, string> = {}
for (const rel of SOURCE_FILES) sourceHashes[rel] = sha256(readFileSync(path.join(ROOT, rel)))

const reportRel = `${EV}/sp-source-bound-report.json`
const artifactRel = `${EV}/sp-event-artifact.json`
const reportBytes = readFileSync(path.join(ROOT, reportRel))
const artifactBytes = readFileSync(path.join(ROOT, artifactRel))
const report = JSON.parse(reportBytes.toString("utf8")) as {
	numTotalTests?: number
	numFailedTests?: number
	numPassedTests?: number
	numPendingTests?: number
	numTodoTests?: number
	testResults?: Array<{
		name?: string
		assertionResults?: Array<{ title?: string; status?: string }>
	}>
}
if (report.numFailedTests !== 0) fail("REPORT_FAILED_CASES", String(report.numFailedTests))
if (report.numPendingTests !== 0) fail("REPORT_PENDING_CASES", String(report.numPendingTests))
if ((report.numTodoTests ?? 0) !== 0) fail("REPORT_TODO_CASES", String(report.numTodoTests))
const files = report.testResults ?? []
if (files.length !== 1) fail("REPORT_SUITE_COUNT", String(files.length))
const suiteFile = files[0]!
if (!(suiteFile.name ?? "").endsWith(`/${SOURCE_FILES[0]}`)) {
	fail("REPORT_WITNESS_PATH", String(suiteFile.name))
}
const assertions = suiteFile.assertionResults ?? []
const titleLead = (t: string | undefined): string => ((t ?? "").trim().split(/\s+/)[0] ?? "").trim()
const reportCaseIds: string[] = []
for (const a of assertions) {
	const lead = titleLead(a.title)
	if (!expectedCases.includes(lead)) fail("REPORT_UNEXPECTED_CASE", String(a.title))
	if (a.status !== "passed") fail("REPORT_CASE_NOT_PASSED", `${lead}:${String(a.status)}`)
	reportCaseIds.push(lead)
}
for (const c of expectedCases) {
	const n = reportCaseIds.filter((x) => x === c).length
	if (n !== 1) fail("REPORT_CASE_CARDINALITY", `${c} matched ${n}`)
}
if (assertions.length !== expectedCases.length) {
	fail("REPORT_CASE_TOTAL", `${assertions.length} != ${expectedCases.length}`)
}

interface SpEvent {
	seq: number
	kind: string
	role: string
	[key: string]: unknown
}
interface SpCase {
	caseId: string
	scope: string
	events: SpEvent[]
	runs: Array<{ label: string; runId: string }>
	counts: Record<string, number>
	verdict: string
}
const artifact = JSON.parse(artifactBytes.toString("utf8")) as {
	scopeId?: string
	parentRow?: string
	cases?: SpCase[]
}
if (artifact.scopeId !== "SP-AUTO-IDENTITY-ORDER") fail("ARTIFACT_SCOPE", String(artifact.scopeId))
if (artifact.parentRow !== "P09") fail("ARTIFACT_PARENT_ROW", String(artifact.parentRow))
const cases = artifact.cases ?? []
if (cases.length !== 7) fail("ARTIFACT_CASE_RECORDS", String(cases.length))
const caseIdSet = [...new Set(cases.map((c) => c.caseId))].sort()
if (JSON.stringify(caseIdSet) !== JSON.stringify([...expectedCases].sort())) {
	fail("ARTIFACT_CASE_SET", JSON.stringify(caseIdSet))
}
const num = (v: unknown, token: string): number => {
	if (typeof v !== "number") fail(token, `expected number, got ${typeof v}`)
	return v as number
}
const seqOf = (e: SpEvent | undefined, token: string): number => {
	if (e === undefined) fail(token, "event absent")
	return num((e as SpEvent).seq, token)
}
const runsOf = (c: SpCase, label: string): string => {
	const hit = c.runs.find((r) => r.label === label)
	if (hit === undefined || hit.runId.length === 0) fail("ARTIFACT_RUN_ID", `${c.caseId}:${label}`)
	return hit!.runId
}

for (const c of cases) {
	if (c.verdict !== "GREEN") fail("ARTIFACT_VERDICT", `${c.caseId}:${c.verdict}`)
	let prev = 0
	for (const e of c.events) {
		if (e.seq <= prev) fail("ARTIFACT_SEQ_ORDER", `${c.caseId} seq ${e.seq} <= ${prev}`)
		prev = e.seq
	}
	const events = c.events
	const executors = events.filter((e) => e.kind === "executor")
	const decisions = events.filter((e) => e.kind === "decision")
	const asks = events.filter((e) => e.kind === "pending_ask")
	const isAba = c.caseId === "SP-AIO-3" && c.scope.includes("ABA")
	const isTerminal = c.caseId === "SP-AIO-3" && !isAba
	if (c.caseId === "SP-AIO-1") {
		const subjectId = "tc_sp_aio1_a"
		const d = decisions.find((e) => e.role === "subject" && e.toolCallId === subjectId)
		if (d?.decisionKind !== "allow" || d?.approved !== true) fail("AIO1_DECISION", JSON.stringify(d))
		const loss = events.find(
			(e) =>
				e.kind === "authority_write" &&
				e.role === "subject" &&
				e.op === "set" &&
				e.requested === "none" &&
				e.bound === "none",
		)
		if (loss === undefined) fail("AIO1_LOSS_WRITE", "absent")
		if (!(num(loss!.committedGeneration, "AIO1_LOSS_GEN") > num(d!.authorityGeneration, "AIO1_DECISION_GEN"))) {
			fail("AIO1_LOSS_GENERATION", "not increased")
		}
		if (!(seqOf(d, "AIO1_DECISION_SEQ") < seqOf(loss, "AIO1_LOSS_SEQ"))) {
			fail("AIO1_ORDER", "decision must precede committed loss")
		}
		if (executors.some((e) => e.toolCallId === subjectId)) fail("AIO1_STALE_ADMISSION", "executor entered")
		if (asks.some((e) => e.role === "subject")) fail("AIO1_OWN_ASK", "automatic grant minted an ask")
		if (c.counts.subjectAdmissions !== 0) fail("AIO1_SUBJECT_COUNT", String(c.counts.subjectAdmissions))
		if (c.counts.controlNoAdmissions !== 0) fail("AIO1_NO_COUNT", String(c.counts.controlNoAdmissions))
		if (c.counts.controlYesAdmissions !== 1) fail("AIO1_YES_COUNT", String(c.counts.controlYesAdmissions))
		const yesExec = executors.filter((e) => e.toolCallId === "tc_sp_aio1_yes")
		if (yesExec.length !== 1) fail("AIO1_YES_EXECUTOR", String(yesExec.length))
		if (yesExec[0]?.runtimeRunId !== runsOf(c, "control-yes")) fail("AIO1_YES_RUN_JOIN", "mismatch")
		continue
	}
	if (c.caseId === "SP-AIO-2") {
		const subjectId = "tc_sp_aio2_a"
		const d = decisions.find((e) => e.role === "subject" && e.toolCallId === subjectId)
		if (d?.decisionKind !== "allow") fail("AIO2_DECISION", JSON.stringify(d))
		const fence = events.find((e) => e.kind === "epoch_fence" && e.fenceSource === "cancel_fence")
		if (fence === undefined) fail("AIO2_FENCE", "absent")
		if (!(num(fence!.committedEpoch, "AIO2_FENCE_EPOCH") > num(d!.epoch, "AIO2_DECISION_EPOCH"))) {
			fail("AIO2_EPOCH_ADVANCE", "not advanced")
		}
		if (!(seqOf(d, "AIO2_DECISION_SEQ") < seqOf(fence, "AIO2_FENCE_SEQ"))) fail("AIO2_ORDER", "fence before decision")
		if (executors.some((e) => e.toolCallId === subjectId)) fail("AIO2_STALE_ADMISSION", "executor entered")
		if (c.counts.subjectAdmissions !== 0) fail("AIO2_SUBJECT_COUNT", String(c.counts.subjectAdmissions))
		if (c.counts.freshBAdmissions !== 1) fail("AIO2_FRESH_B_COUNT", String(c.counts.freshBAdmissions))
		const freshExec = executors.filter((e) => e.toolCallId === "tc_sp_aio2_b")
		if (freshExec.length !== 1 || freshExec[0]?.runtimeRunId !== runsOf(c, "fresh-B")) {
			fail("AIO2_FRESH_B_JOIN", "mismatch")
		}
		continue
	}

	if (isTerminal) {
		const subjectId = "tc_sp_aio3_terminal_a"
		const fence = events.find((e) => e.kind === "epoch_fence" && e.fenceSource === "cancel_fence")
		const clear = events.find((e) => e.kind === "authority_write" && e.op === "clear")
		const reEnable = events.find(
			(e) =>
				e.kind === "authority_write" &&
				e.role === "subject" &&
				e.op === "set" &&
				e.bound === "all" &&
				seqOf(e, "AIO3T_REENABLE_SEQ") > seqOf(fence, "AIO3T_FENCE_SEQ"),
		)
		if (fence === undefined || clear === undefined || reEnable === undefined) fail("AIO3_TERMINAL_EVENTS", "absent")
		if (!(seqOf(clear, "AIO3T_CLEAR_SEQ") < seqOf(fence, "AIO3T_FENCE_SEQ"))) {
			fail("AIO3_TERMINAL_ORDER", "clear must precede fence")
		}
		if (executors.some((e) => e.toolCallId === subjectId)) fail("AIO3_TERMINAL_ADMISSION", "executor entered")
		if (c.counts.terminalAdmissions !== 0) fail("AIO3_TERMINAL_COUNT", String(c.counts.terminalAdmissions))
		if (c.counts.terminalFreshBAdmissions !== 1) {
			fail("AIO3_TERMINAL_B_COUNT", String(c.counts.terminalFreshBAdmissions))
		}
		const freshExec = executors.filter((e) => e.toolCallId === "tc_sp_aio3_terminal_b")
		if (freshExec.length !== 1 || freshExec[0]?.runtimeRunId !== runsOf(c, "terminal-fresh-B")) {
			fail("AIO3_TERMINAL_B_JOIN", "mismatch")
		}
		continue
	}
	if (isAba) {
		const subjectId = "tc_sp_aio3_aba_a"
		const d = decisions.find((e) => e.role === "subject" && e.toolCallId === subjectId)
		if (d?.decisionKind !== "allow") fail("AIO3_ABA_DECISION", JSON.stringify(d))
		const baseGen = num(d!.authorityGeneration, "AIO3_ABA_GEN")
		const loss = events.find(
			(e) =>
				e.kind === "authority_write" &&
				e.role === "subject" &&
				e.op === "set" &&
				e.requested === "none" &&
				e.bound === "none",
		)
		const reEnable = events.find(
			(e) =>
				e.kind === "authority_write" &&
				e.role === "subject" &&
				e.op === "set" &&
				e.requested === "all" &&
				e.bound === "all" &&
				seqOf(e, "AIO3A_REENABLE_SEQ") > seqOf(loss, "AIO3A_LOSS_SEQ"),
		)
		if (loss === undefined || reEnable === undefined) fail("AIO3_ABA_EVENTS", "absent")
		if (num(loss!.committedGeneration, "AIO3A_LOSS_GEN") !== baseGen + 1) fail("AIO3_ABA_LOSS_GEN", "mismatch")
		if (num(reEnable!.committedGeneration, "AIO3A_REENABLE_GEN") !== baseGen + 2) {
			fail("AIO3_ABA_REENABLE_GEN", "mismatch")
		}
		if (events.some((e) => e.kind === "epoch_fence")) fail("AIO3_ABA_EPOCH", "nonterminal ABA advanced the epoch")
		if (c.counts.abaEpochDelta !== 0) fail("AIO3_ABA_EPOCH_DELTA", String(c.counts.abaEpochDelta))
		if (executors.some((e) => e.toolCallId === subjectId)) fail("AIO3_ABA_ADMISSION", "executor entered")
		if (c.counts.abaAdmissions !== 0) fail("AIO3_ABA_COUNT", String(c.counts.abaAdmissions))
		if (c.counts.abaFreshBAdmissions !== 1) fail("AIO3_ABA_B_COUNT", String(c.counts.abaFreshBAdmissions))
		const freshExec = executors.filter((e) => e.toolCallId === "tc_sp_aio3_aba_b")
		if (freshExec.length !== 1 || freshExec[0]?.runtimeRunId !== runsOf(c, "aba-fresh-B")) {
			fail("AIO3_ABA_B_JOIN", "mismatch")
		}
		continue
	}

	if (c.caseId === "SP-AIO-4") {
		const subjectId = "tc_sp_aio4_a"
		const exec = executors.filter((e) => e.toolCallId === subjectId)
		if (exec.length !== 1) fail("AIO4_SUBJECT_EXECUTOR", String(exec.length))
		if (exec[0]?.runtimeRunId !== runsOf(c, "subject-A")) fail("AIO4_SUBJECT_RUN_JOIN", "mismatch")
		const loss = events.find(
			(e) => e.kind === "authority_write" && e.op === "set" && e.requested === "none" && e.bound === "none",
		)
		if (loss === undefined) fail("AIO4_LOSS_WRITE", "absent")
		if (!(seqOf(exec[0], "AIO4_EXEC_SEQ") < seqOf(loss, "AIO4_LOSS_SEQ"))) {
			fail("AIO4_ENTRY_BEFORE_LOSS", "loss preceded executor")
		}
		if (c.counts.historicalAdmissions !== 1) fail("AIO4_HISTORICAL_COUNT", String(c.counts.historicalAdmissions))
		if (c.counts.manualNextAdmissions !== 0) fail("AIO4_MANUAL_COUNT", String(c.counts.manualNextAdmissions))
		const next = decisions.find((e) => e.role === "manual_next" && e.toolCallId === "tc_sp_aio4_next")
		if (next?.decisionKind !== "ask") fail("AIO4_NEXT_ASK", JSON.stringify(next))
		if (executors.some((e) => e.toolCallId === "tc_sp_aio4_next")) fail("AIO4_MANUAL_ADMISSION", "executor entered")
		continue
	}
	if (c.caseId === "SP-AIO-5") {
		if (c.counts.modelResponses !== 1) fail("AIO5_MODEL_RESPONSES", String(c.counts.modelResponses))
		if (c.counts.totalAdmissions !== 2) fail("AIO5_TOTAL_ADMISSIONS", String(c.counts.totalAdmissions))
		for (const id of ["tc_sp_aio5_a", "tc_sp_aio5_b"]) {
			const exec = executors.filter((e) => e.toolCallId === id)
			if (exec.length !== 1) fail("AIO5_OCCURRENCE_CARDINALITY", `${id}:${exec.length}`)
			if (exec[0]?.runtimeRunId !== runsOf(c, "same-stream")) fail("AIO5_RUN_JOIN", id)
		}
		if (asks.length !== 0) fail("AIO5_OWN_ASK", String(asks.length))
		continue
	}
	if (c.caseId === "SP-AIO-6") {
		const subjectId = "tc_sp_aio6_a"
		const d = decisions.find((e) => e.role === "subject" && e.toolCallId === subjectId)
		if (d?.decisionKind !== "allow" || d?.approved !== true) fail("AIO6_DECISION", JSON.stringify(d))
		if (d?.boundOverride !== "none") fail("AIO6_BOUND_OVERRIDE", String(d?.boundOverride))
		const fence = events.find((e) => e.kind === "epoch_fence" && e.fenceSource === "cancel_fence")
		if (fence === undefined) fail("AIO6_FENCE", "absent")
		if (!(num(fence!.committedEpoch, "AIO6_FENCE_EPOCH") > num(d!.epoch, "AIO6_DECISION_EPOCH"))) {
			fail("AIO6_EPOCH_ADVANCE", "not advanced")
		}
		if (!(seqOf(d, "AIO6_DECISION_SEQ") < seqOf(fence, "AIO6_FENCE_SEQ"))) fail("AIO6_ORDER", "fence before decision")
		if (executors.some((e) => e.toolCallId === subjectId)) fail("AIO6_STALE_ADMISSION", "executor entered")
		if (c.counts.subjectAdmissions !== 0) fail("AIO6_SUBJECT_COUNT", String(c.counts.subjectAdmissions))
		if (c.counts.controlAdmissions !== 1) fail("AIO6_CONTROL_COUNT", String(c.counts.controlAdmissions))
		const ctlExec = executors.filter((e) => e.toolCallId === "tc_sp_aio6_control")
		if (ctlExec.length !== 1 || ctlExec[0]?.runtimeRunId !== runsOf(c, "control")) {
			fail("AIO6_CONTROL_JOIN", "mismatch")
		}
		continue
	}
	fail("ARTIFACT_UNCLASSIFIED_CASE", `${c.caseId}:${c.scope}`)
}


const receipt = {
	scope_id: "SP-AUTO-IDENTITY-ORDER",
	parent_row: "P09",
	subject: { head, tree },
	run_id: runId,
	case_ids: expectedCases,
	source_hashes_sha256: sourceHashes,
	raw_report: { path: reportRel, sha256: sha256(reportBytes), tests: assertions.length },
	event_artifact: { path: artifactRel, sha256: sha256(artifactBytes), case_records: cases.length },
	observed: cases.map((c) => ({
		caseId: c.caseId,
		scope: c.scope,
		runs: c.runs,
		counts: c.counts,
		ordered_event_kinds: c.events.map((e) => `${e.seq}:${e.kind}:${e.role}`),
	})),
	verdict: "SP_AUTO_IDENTITY_ORDER_SOURCE_BOUND_GREEN",
	scope_exclusions: [
		"LOCAL scope only: does NOT claim all six AA01 scope receipts or a joined canonical gate",
		"Automatic grants carry no approvalRequestId (none minted or required); pending_ask rows are recorded only for real manual ASK controls",
		"Observer seq numbers identify observation ORDER only, never production occurrence identity; the join uses production-owned runId/toolCallId/session/epoch/generation values",
		"Post-coordinator-return window for base-authority ALLOW (after the incumbent post-evaluation owner/epoch fence) is not observable with the existing test seams; no macrotask-timer inference is made",
	],
}
const receiptText = `${JSON.stringify(receipt, null, "\t")}\n`
const outPath = path.join(HERE, "sp-auto-identity-order-receipt.json")
writeFileSync(outPath, receiptText, "utf8")
process.stdout.write(
	`SP_RECEIPT_VALIDATED sha256=${sha256(receiptText)} path=${path.relative(ROOT, outPath)} cases=${expectedCases.join(",")} head=${head} tree=${tree} run=${runId}\n`,
)

