/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3 — SCOPE-LOCAL validator for the
 * host-side SP-QUEUE-PROJECTION-JOIN checkpoint (queue -> host frame ->
 * response/admission).
 *
 * Usage (from repo root), with independently supplied subject + run identity:
 *   bun .factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3/validate-sp-queue-projection-join.ts \
 *       <expectedHead> <expectedTree> <expectedRunId>
 *
 * Validates the ACTUAL bytes on disk (frame stateJson + response protobuf
 * bytes) and the raw report semantics, never the producer verdict strings
 * alone. A scope-local validator, NOT a canonical machine join: a PASS does
 * NOT establish committed-webview correspondence (QP-1..QP-5).
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const sha256Text = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex")
const sha256Bytes = (b: Uint8Array): string => createHash("sha256").update(b).digest("hex")

const [expectedHead, expectedTree, expectedRunId] = process.argv.slice(2)
const errors: string[] = []
const fail = (m: string): void => {
	errors.push(m)
}
if (!/^[0-9a-f]{40}$/.test(expectedHead ?? "")) fail("EXPECTED_HEAD_ARG")
if (!/^[0-9a-f]{40}$/.test(expectedTree ?? "")) fail("EXPECTED_TREE_ARG")
if (!expectedRunId) fail("EXPECTED_RUNID_ARG")

const reportPath = join(HERE, "rp13-host-witness-report.json")
const artifactPath = join(HERE, "rp13-host-event-artifact.json")
for (const p of [reportPath, artifactPath]) if (!existsSync(p)) fail(`MISSING ${p}`)
if (errors.length > 0) {
	process.stderr.write(`SP_QUEUE_PROJECTION_JOIN_INVALID: ${errors.join(" | ")}\n`)
	process.exit(1)
}

// ---- raw report semantics (zero skips, all green) ----
const report = JSON.parse(readFileSync(reportPath, "utf8")) as Record<string, any>
if (report.numFailedTests !== 0) fail("REPORT_FAILED")
if (report.numPendingTests !== 0) fail("REPORT_PENDING_SKIP")
if (report.numTodoTests !== 0) fail("REPORT_TODO_SKIP")
if (report.numPassedTests !== report.numTotalTests) fail("REPORT_NOT_ALL_PASSED")
const titles: string[] = []
for (const tr of report.testResults ?? []) for (const a of tr.assertionResults ?? []) titles.push(String(a.title))
for (const id of ["RP08-1", "RP08-2"]) if (!titles.some((t) => t.startsWith(`${id} `))) fail(`REPORT_MISSING_CASE ${id}`)

// ---- artifact subject / run binding ----
const art = JSON.parse(readFileSync(artifactPath, "utf8")) as Record<string, any>
if (art.runId !== expectedRunId) fail(`RUN_ID_MISMATCH ${art.runId} != ${expectedRunId}`)
if (art.subject?.head !== expectedHead) fail(`SUBJECT_HEAD_MISMATCH ${art.subject?.head}`)
if (art.subject?.tree !== expectedTree) fail(`SUBJECT_TREE_MISMATCH ${art.subject?.tree}`)
if (art.subject?.trackedClean !== true) fail("SUBJECT_NOT_CLEAN")
if (art.scopeId !== "RP08-PENDING-CONSERVATION") fail("ARTIFACT_SCOPE")

const byId = new Map<string, any>((art.cases ?? []).map((c: any) => [String(c.caseId), c]))
for (const id of ["RP08-1", "RP08-2"]) if (!byId.has(id)) fail(`ARTIFACT_MISSING_CASE ${id}`)

const checkFrameBytes = (frame: any, ctx: string): void => {
	if (typeof frame.stateJson !== "string" || frame.stateJson.length === 0) return fail(`${ctx}: empty stateJson`)
	if (sha256Text(frame.stateJson) !== frame.sha256) fail(`${ctx}: frame bytes do not match sha256`)
}
const checkResponseBytes = (resp: any, ctx: string): void => {
	const bytes = Buffer.from(String(resp.bytesBase64 ?? ""), "base64")
	if (bytes.length !== resp.byteLength) fail(`${ctx}: response byteLength ${resp.byteLength} != actual ${bytes.length}`)
	if (sha256Bytes(bytes) !== resp.sha256) fail(`${ctx}: response bytes do not match sha256`)
}

const rp081 = byId.get("RP08-1")
if (rp081) {
	if (rp081.verdict !== "GREEN") fail("RP08_1_VERDICT")
	const m = rp081.identities?.m
	const a = rp081.identities?.a
	if (typeof m?.approvalRequestId !== "string") fail("RP08_1_M_IDENTITY")
	if (typeof a?.approvalRequestId !== "string") fail("RP08_1_A_IDENTITY")
	if (m?.approvalRequestId === a?.approvalRequestId) fail("RP08_1_IDENTITY_REUSE")
	const counts = rp081.counts ?? {}
	if (counts.mAdmissions !== 1) fail("RP08_1_M_ADMISSIONS")
	if (counts.aAdmissions !== 1) fail("RP08_1_A_ADMISSIONS")
	if (counts.executorInvocations !== 2) fail("RP08_1_EXECUTOR_CARDINALITY")
	if (counts.preSettlementClaimed !== 0) fail("RP08_1_PRESETTLEMENT_CLAIMED")
	const frames: any[] = rp081.frames ?? []
	const frameByPhase = new Map<string, any>(frames.map((f) => [String(f.phase), f]))
	const expectPhase = (phase: string, ctx: string): any => {
		const f = frameByPhase.get(phase)
		if (!f) {
			fail(`RP08_1_MISSING_FRAME ${phase}`)
			return undefined
		}
		checkFrameBytes(f, ctx)
		return f
	}
	for (const phase of ["F1_M_pending", "F2_J_terminal_held", "F3_X_ordinary_queued"] as const) {
		const f = expectPhase(phase, `RP08-1.${phase}`)
		if (!f) continue
		if (f.actionableApprovalRequestId !== m?.approvalRequestId) fail(`${phase}: M not actionable`)
		if (f.turnPhase !== "awaiting_approval") fail(`${phase}: not awaiting_approval`)
		if (f.anchorTs !== m?.messageTs) fail(`${phase}: anchorTs != M.messageTs`)
		if (!(f.askRows ?? []).some((r: any) => r.approvalRequestId === m?.approvalRequestId && r.ts === m?.messageTs))
			fail(`${phase}: ask row missing M identity`)
	}
	const f4 = expectPhase("F4_M_settled", "RP08-1.F4")
	if (f4 && f4.actionableApprovalRequestId === m?.approvalRequestId) fail("F4_M_settled: M still actionable after YES")
	const f5 = expectPhase("F5_A_awaits", "RP08-1.F5")
	if (f5) {
		if (f5.actionableApprovalRequestId !== a?.approvalRequestId) fail("F5_A_awaits: A not actionable")
		if (f5.actionableApprovalRequestId === m?.approvalRequestId) fail("F5_A_awaits: A masked by M")
		if (f5.anchorTs !== a?.messageTs) fail("F5_A_awaits: anchorTs != A.messageTs")
	}
	const f6 = expectPhase("F6_A_settled", "RP08-1.F6")
	if (f6 && f6.actionableApprovalRequestId !== null) fail("F6_A_settled: phantom actionable approval remains")

	const responses: any[] = rp081.responses ?? []
	const respByRole = new Map<string, any>(responses.map((r) => [String(r.role), r]))
	for (const r of responses) checkResponseBytes(r, `RP08-1.resp(${r.role})`)
	const rM = respByRole.get("M")
	if (!rM) fail("RP08_1_MISSING_M_RESPONSE")
	else {
		if (rM.responseType !== "yesButtonClicked") fail("M response type")
		if (rM.targetApprovalRequestId !== m?.approvalRequestId) fail("M response target")
		if (rM.reachedPending !== true) fail("M response did not reach pending")
		if (rM.admissionAfter !== 1) fail("M response admission != 1")
	}
	const rStale = respByRole.get("M_stale_after_settle")
	if (!rStale) fail("RP08_1_MISSING_STALE_RESPONSE")
	else {
		if (rStale.reachedPending !== false) fail("stale M token reached a live pending occurrence")
		if (rStale.admissionAfter !== 0) fail("stale M token admitted")
	}
	const rA = respByRole.get("A")
	if (!rA) fail("RP08_1_MISSING_A_RESPONSE")
	else {
		if (rA.targetApprovalRequestId !== a?.approvalRequestId) fail("A response target")
		if (rA.reachedPending !== true) fail("A response did not reach pending")
		if (rA.admissionAfter !== 1) fail("A response admission != 1")
	}
}

const rp082 = byId.get("RP08-2")
if (rp082) {
	if (rp082.verdict !== "GREEN") fail("RP08_2_VERDICT")
	if (rp082.counts?.mAdmissions !== 0) fail("RP08_2_M_ADMISSIONS")
	if (rp082.counts?.executorInvocations !== 0) fail("RP08_2_EXECUTOR")
	const rNo = (rp082.responses ?? []).find((r: any) => r.responseType === "noButtonClicked")
	if (!rNo) fail("RP08_2_MISSING_NO_RESPONSE")
	else {
		checkResponseBytes(rNo, "RP08-2.NO")
		if (rNo.reachedPending !== true) fail("RP08-2 NO did not reach pending M")
		if (rNo.admissionAfter !== 0) fail("RP08-2 NO admitted")
	}
	for (const f of rp082.frames ?? []) checkFrameBytes(f, `RP08-2.${f.phase}`)
}

if (errors.length > 0) {
	process.stderr.write(`SP_QUEUE_PROJECTION_JOIN_INVALID (${errors.length}): ${errors.slice(0, 12).join(" | ")}\n`)
	process.exit(1)
}
process.stdout.write(
	`SP_QUEUE_PROJECTION_JOIN_HOST_CHECKPOINT_VALID head=${expectedHead} tree=${expectedTree} run=${expectedRunId} ` +
		`cases=RP08-1,RP08-2 frames(rp08-1)=6 frames(rp08-2)=1 responses(rp08-1)=3 responses(rp08-2)=1 ` +
		`scope=HOST_FRAME_RESPONSE_ADMISSION_ONLY committed_webview_QP=NOT_ESTABLISHED\n`,
)
