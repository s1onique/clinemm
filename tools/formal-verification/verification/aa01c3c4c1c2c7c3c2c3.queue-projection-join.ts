/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C3 — PROMOTED SP-QUEUE-PROJECTION-JOIN
 * semantic validator (JUDGED data — host publication artifact + committed
 * webview consumer).
 *
 * Promoted from the scope-local validator of ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3-C1
 * into the canonical correspondence adapter path. It is parameterized on the
 * independently supplied subject/run and EXACT inputs; it never trusts a
 * producer's verdict strings, counts or declared hashes without their payload:
 * it parses the actual `stateJson` bytes, decodes the actual response protobuf
 * bytes with the authoritative generated codec, re-derives every sidecar field
 * and checks the consumer's emitted bytes and both raw reports.
 *
 * The host and UI phases stay EXPLICITLY SPLIT (REAL_PRODUCTION_SEAM, NOT_LIVE).
 */
import { createHash } from "node:crypto"
import { AskResponseRequest } from "../../../apps/vscode/src/shared/proto/cline/task"

export const AA01_QUEUE_HOST_SUITE =
	"apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts"
export const AA01_QUEUE_CONSUMER_SUITE =
	"apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1-c2-c3-c3-c1.rp13-publication.consumer.test.tsx"
export const AA01_QUEUE_REQUIRED_CASES = ["QP-1", "QP-2", "QP-3", "QP-4", "QP-5"] as const
export const AA01_QUEUE_HOST_REQUIRED_CASES = [
	"Q12-1",
	"Q12-2",
	"Q12-3a",
	"Q12-3b",
	"Q12-4",
	"Q13-1/Q13-2",
	"Q13-3",
	"CB-1",
	"CB-2",
	"RP08-1",
	"RP08-2",
] as const
export const AA01_QUEUE_HOST_TOTAL = 12

const sha256Text = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex")
const sha256Bytes = (b: Uint8Array): string => createHash("sha256").update(b).digest("hex")
const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

export type Aa01QueueJoinInputs = {
	readonly expectedHead: string
	readonly expectedTree: string
	readonly expectedRunId: string
	readonly artifact: unknown
	readonly artifactTextSha256: string
	readonly hostReport: unknown
	readonly consumerOut: unknown
	readonly consumerReport: unknown
}

type PayloadIdentity = {
	stateVersion: number
	epoch: number
	turnPhase: string | undefined
	anchorTs: number | undefined
	actionable: string | null
	askRows: Array<{ ts: number | null; text: string | null; approvalRequestId: string | null }>
}

function derivePayload(stateJson: string): PayloadIdentity | string {
	let parsed: unknown
	try {
		parsed = JSON.parse(stateJson)
	} catch {
		return "STATE_JSON_INVALID"
	}
	if (!isRecord(parsed)) return "STATE_JSON_ROOT"
	const sv = parsed.stateVersion
	if (typeof sv !== "number" || !Number.isFinite(sv)) return "STATE_VERSION_ABSENT"
	const epoch = typeof parsed.epoch === "number" ? parsed.epoch : 0
	const turn = isRecord(parsed.turnState) ? parsed.turnState : undefined
	const turnPhase = typeof turn?.phase === "string" ? turn.phase : undefined
	const anchorTs = typeof turn?.anchorTs === "number" ? turn.anchorTs : undefined
	const messages = Array.isArray(parsed.clineMessages) ? parsed.clineMessages.filter(isRecord) : []
	const asks = messages.filter((m) => m.type === "ask")
	const askRows = asks.map((m) => ({
		ts: typeof m.ts === "number" ? m.ts : null,
		text: typeof m.text === "string" ? m.text : null,
		approvalRequestId: typeof m.approvalRequestId === "string" ? m.approvalRequestId : null,
	}))
	let actionable: string | null = null
	if (turn) {
		if (anchorTs !== undefined) {
			const row = messages.find((m) => m.ts === anchorTs)
			if (row && row.type === "ask" && typeof row.approvalRequestId === "string" && row.approvalRequestId.trim()) {
				actionable = row.approvalRequestId.trim()
			}
		}
	} else {
		const tail = messages[messages.length - 1]
		if (tail && tail.type === "ask" && typeof tail.approvalRequestId === "string" && tail.approvalRequestId.trim()) {
			actionable = tail.approvalRequestId.trim()
		}
	}
	return { stateVersion: sv, epoch, turnPhase, anchorTs, actionable, askRows }
}

type Frame = {
	phase: string
	label: string
	capture: string
	stateJson: string
	sha256: string
	stateVersion?: number
	epoch?: number
	turnPhase?: string
	anchorTs?: number
	actionableApprovalRequestId?: string | null
	askRows?: Array<{ ts?: number; text?: string; approvalRequestId?: string }>
	derived?: PayloadIdentity
}

type ResponseRec = {
	role: string
	responseType: string
	targetApprovalRequestId: string | null
	byteLength: number
	sha256: string
	bytesBase64: string
	admissionAfter: number
	reachedPending: boolean
}

const normalizeRows = (rows: Array<{ ts?: number | null; text?: string | null; approvalRequestId?: string | null }>) =>
	rows.map((r) => ({
		ts: typeof r.ts === "number" ? r.ts : null,
		text: typeof r.text === "string" ? r.text : null,
		approvalRequestId: typeof r.approvalRequestId === "string" ? r.approvalRequestId : null,
	}))

const REQUIRED_PHASES: Record<string, readonly string[]> = {
	"RP08-1": [
		"F1_M_pending",
		"F2_J_terminal_held",
		"F3_X_ordinary_queued",
		"F4_M_settled",
		"F5_A_awaits",
		"F6_A_settled",
	],
	"RP08-2": ["F1_M_pending", "F4_M_settled_no"],
}
/** Validate a frame's actual bytes and independently re-derived sidecar. */
function validateFrame(frame: unknown, ctx: string, errors: string[]): Frame | undefined {
	if (!isRecord(frame)) {
		errors.push(`${ctx}: FRAME_NOT_OBJECT`)
		return undefined
	}
	const phase = String(frame.phase ?? "")
	const label = String(frame.label ?? "")
	const capture = String(frame.capture ?? "")
	const stateJson = typeof frame.stateJson === "string" ? frame.stateJson : ""
	const sha = typeof frame.sha256 === "string" ? frame.sha256 : ""
	if (!stateJson) errors.push(`${ctx}: STATE_JSON_EMPTY`)
	if (!sha) errors.push(`${ctx}: FRAME_SHA_ABSENT`)
	if (sha256Text(stateJson) !== sha) errors.push(`${ctx}: FRAME_BYTES_SHA_MISMATCH`)
	const derived = derivePayload(stateJson)
	if (typeof derived === "string") {
		errors.push(`${ctx}: ${derived}`)
		return undefined
	}
	// Semantic sidecar-vs-payload checks (catches a REHASHED semantic frame
	// whose digest was recomputed to match the altered payload).
	if (frame.stateVersion !== derived.stateVersion) errors.push(`${ctx}: PAYLOAD_SIDECAR_MISMATCH stateVersion`)
	if ((frame.epoch as number | undefined) !== derived.epoch) errors.push(`${ctx}: PAYLOAD_SIDECAR_MISMATCH epoch`)
	if ((frame.turnPhase as string | undefined) !== derived.turnPhase) {
		errors.push(`${ctx}: PAYLOAD_SIDECAR_MISMATCH turnPhase`)
	}
	if ((frame.anchorTs as number | undefined) !== derived.anchorTs) errors.push(`${ctx}: PAYLOAD_SIDECAR_MISMATCH anchorTs`)
	if ((frame.actionableApprovalRequestId ?? null) !== derived.actionable) {
		errors.push(`${ctx}: PAYLOAD_SIDECAR_MISMATCH actionableApprovalRequestId`)
	}
	if (!Array.isArray(frame.askRows)) {
		errors.push(`${ctx}: ASK_ROWS_ABSENT`)
	} else {
		const sidecarRows = normalizeRows(frame.askRows as Array<Record<string, never>>)
		if (JSON.stringify(sidecarRows) !== JSON.stringify(derived.askRows)) {
			errors.push(`${ctx}: PAYLOAD_SIDECAR_MISMATCH askRows`)
		}
	}
	return { ...(frame as unknown as Frame), phase, label, capture, stateJson, sha256: sha, derived }
}

/** Decode response bytes with the generated codec; bind to sidecar + frames. */
function validateResponse(
	resp: unknown,
	ctx: string,
	errors: string[],
): (ResponseRec & { decodedType: string; decodedTarget: string | null }) | undefined {
	if (!isRecord(resp)) {
		errors.push(`${ctx}: RESPONSE_NOT_OBJECT`)
		return undefined
	}
	const bytes = Buffer.from(String(resp.bytesBase64 ?? ""), "base64")
	if (bytes.length !== resp.byteLength) errors.push(`${ctx}: RESPONSE_BYTELENGTH_MISMATCH`)
	const sha = String(resp.sha256 ?? "")
	if (sha256Bytes(bytes) !== sha) errors.push(`${ctx}: RESPONSE_BYTES_SHA_MISMATCH`)
	let decoded: ReturnType<typeof AskResponseRequest.decode>
	try {
		decoded = AskResponseRequest.decode(bytes)
	} catch {
		errors.push(`${ctx}: RESPONSE_PROTO_DECODE_FAILED`)
		return undefined
	}
	const decodedType = decoded.responseType ?? ""
	const decodedTarget = decoded.approvalRequestId ?? null
	// Re-derived type/target must agree with the sidecar (catches rehashed
	// response bytes carrying a different type or target).
	if (decodedType !== resp.responseType) errors.push(`${ctx}: RESPONSE_DECODE_TYPE_MISMATCH`)
	if (decodedTarget !== (resp.targetApprovalRequestId ?? null)) errors.push(`${ctx}: RESPONSE_DECODE_TARGET_MISMATCH`)
	const admissionAfter = typeof resp.admissionAfter === "number" ? resp.admissionAfter : NaN
	if (!Number.isFinite(admissionAfter)) errors.push(`${ctx}: RESPONSE_ADMISSION_ABSENT`)
	return {
		role: String(resp.role ?? ""),
		responseType: String(resp.responseType ?? ""),
		targetApprovalRequestId: decodedTarget,
		byteLength: bytes.length,
		sha256: sha,
		bytesBase64: String(resp.bytesBase64 ?? ""),
		admissionAfter,
		reachedPending: resp.reachedPending === true,
		decodedType,
		decodedTarget,
	}
}
/**
 * Re-derive every host/consumer join fact from the ACTUAL bytes. Returns the
 * typed token list; an empty list is acceptance.
 */
export function validateAa01QueueProjectionJoin(input: Aa01QueueJoinInputs): string[] {
	const errors: string[] = []
	const { expectedHead, expectedTree, expectedRunId } = input
	if (!/^[0-9a-f]{40}$/.test(expectedHead)) errors.push("EXPECTED_HEAD_ARG")
	if (!/^[0-9a-f]{40}$/.test(expectedTree)) errors.push("EXPECTED_TREE_ARG")
	if (!expectedRunId) errors.push("EXPECTED_RUNID_ARG")

	// ---- raw host report: required passing cases, zero skips ----------------
	const hostReport = isRecord(input.hostReport) ? input.hostReport : {}
	if (hostReport.numFailedTests !== 0) errors.push("HOST_REPORT_FAILED")
	if (hostReport.numPendingTests !== 0) errors.push("HOST_REPORT_PENDING")
	if (hostReport.numTodoTests !== 0) errors.push("HOST_REPORT_TODO")
	if (Number(hostReport.numPassedTests ?? 0) !== Number(hostReport.numTotalTests ?? -1)) {
		errors.push("HOST_REPORT_NOT_ALL_PASSED")
	}
	if (Number(hostReport.numTotalTests ?? 0) !== AA01_QUEUE_HOST_TOTAL) errors.push("HOST_REPORT_CASE_COUNT")
	const hostTitles: string[] = []
	for (const tr of (hostReport.testResults as Array<Record<string, unknown>> | undefined) ?? []) {
		for (const a of (tr.assertionResults as Array<Record<string, unknown>> | undefined) ?? []) {
			if (a.status !== "passed") errors.push(`HOST_REPORT_NON_PASSED ${String(a.title)}`)
			hostTitles.push(String(a.title))
		}
	}
	for (const id of ["RP08-1", "RP08-2"]) {
		if (!hostTitles.some((t) => t === id || t.startsWith(`${id} `))) errors.push(`HOST_REPORT_MISSING_CASE ${id}`)
	}

	// ---- artifact subject / run binding ------------------------------------
	const art = isRecord(input.artifact) ? input.artifact : {}
	if (art.runId !== expectedRunId) errors.push(`RUN_ID_MISMATCH ${String(art.runId)}`)
	const subject = isRecord(art.subject) ? art.subject : {}
	if (subject.head !== expectedHead) errors.push(`SUBJECT_HEAD_MISMATCH ${String(subject.head)}`)
	if (subject.tree !== expectedTree) errors.push(`SUBJECT_TREE_MISMATCH ${String(subject.tree)}`)
	if (subject.trackedClean !== true) errors.push("SUBJECT_NOT_CLEAN")
	if (art.scopeId !== "RP08-PENDING-CONSERVATION") errors.push("ARTIFACT_SCOPE")
	const rawCases = Array.isArray(art.cases) ? art.cases.filter(isRecord) : []
	const caseOf = (id: string) => rawCases.find((c) => c.caseId === id)
	const cases: Record<
		string,
		{ frames: Frame[]; responses: Array<ResponseRec & { decodedType: string; decodedTarget: string | null }>; rec: Record<string, unknown> }
	> = {}
	for (const id of Object.keys(REQUIRED_PHASES)) {
		const c = caseOf(id)
		if (!c) {
			errors.push(`ARTIFACT_MISSING_CASE ${id}`)
			continue
		}
		if (c.verdict !== "GREEN") errors.push(`${id}: VERDICT_NOT_GREEN`)
		const frames: Frame[] = []
		for (const [i, rawFrame] of (Array.isArray(c.frames) ? c.frames : []).entries()) {
			const f = validateFrame(rawFrame, `${id}.frames[${i}]`, errors)
			if (f) frames.push(f)
		}
		const phases = new Set(frames.map((f) => f.phase))
		for (const phase of REQUIRED_PHASES[id]) {
			if (!phases.has(phase)) errors.push(`${id}: MISSING_REQUIRED_FRAME ${phase}`)
		}
		for (let i = 1; i < REQUIRED_PHASES[id].length; i++) {
			const a = frames.find((f) => f.phase === REQUIRED_PHASES[id][i - 1])
			const b = frames.find((f) => f.phase === REQUIRED_PHASES[id][i])
			if (a && b && !((b.derived!.stateVersion ?? 0) > (a.derived!.stateVersion ?? 0))) {
				errors.push(`${id}: STATE_VERSION_NOT_INCREASING ${a.phase}->${b.phase}`)
			}
		}
		const responses: Array<ResponseRec & { decodedType: string; decodedTarget: string | null }> = []
		for (const [i, rawResp] of (Array.isArray(c.responses) ? c.responses : []).entries()) {
			const r = validateResponse(rawResp, `${id}.responses[${i}]`, errors)
			if (r) responses.push({ ...r, decodedType: r.decodedType })
		}
		cases[id] = { frames, responses, rec: c }
	}

	// ---- frame semantics and identities (payload-derived only) -------------
	const rp1 = cases["RP08-1"]
	const rp2 = cases["RP08-2"]
	const fnd = (c: typeof rp1, phase: string) => c?.frames.find((f) => f.phase === phase)
	const mId = fnd(rp1, "F1_M_pending")?.derived?.actionable ?? null
	const mTs = fnd(rp1, "F1_M_pending")?.derived?.anchorTs ?? null
	const aId = fnd(rp1, "F5_A_awaits")?.derived?.actionable ?? null
	const noId = fnd(rp2, "F1_M_pending")?.derived?.actionable ?? null
	if (!mId || typeof mTs !== "number") errors.push("RP08_1 M_IDENTITY_UNOBSERVED")
	if (!aId || aId === mId) errors.push("RP08_1 A_IDENTITY_UNOBSERVED_OR_REUSED")
	if (!noId) errors.push("RP08_2 PRE_NO_ACTIONABLE_UNOBSERVED")
	if (new Set([mId, aId, noId]).size !== 3) errors.push("IDENTITY_COLLISION_ACROSS_OCCURRENCES")
	if (rp1) {
		for (const phase of ["F1_M_pending", "F2_J_terminal_held", "F3_X_ordinary_queued"]) {
			const f = fnd(rp1, phase)
			if (!f) continue
			if (f.derived?.actionable !== mId) errors.push(`RP08_1 ${phase}: M_NOT_ACTIONABLE`)
			if (f.derived?.turnPhase !== "awaiting_approval") errors.push(`RP08_1 ${phase}: NOT_AWAITING_APPROVAL`)
			if (f.derived?.anchorTs !== mTs) errors.push(`RP08_1 ${phase}: ANCHOR_DRIFT`)
		}
		const f4 = fnd(rp1, "F4_M_settled")
		if (f4 && f4.derived?.actionable === mId) errors.push("RP08_1 F4: M_STILL_ACTIONABLE_AFTER_SETTLE")
		const f5 = fnd(rp1, "F5_A_awaits")
		if (f5 && f5.derived?.turnPhase !== "awaiting_approval") errors.push("RP08_1 F5: NOT_AWAITING_APPROVAL")
		if (f5 && f5.derived?.anchorTs === mTs) errors.push("RP08_1 F5: ANCHOR_STILL_ON_M")
		const f6 = fnd(rp1, "F6_A_settled")
		if (f6 && f6.derived?.actionable !== null) errors.push("RP08_1 F6: PHANTOM_ACTIONABLE")
		const resp = (role: string) => rp1.responses.find((r) => r.role === role)
		const rM = resp("M")
		const rStale = resp("M_stale_after_settle")
		const rA = resp("A")
		if (!rM) errors.push("RP08_1 MISSING_RESPONSE M")
		if (!rStale) errors.push("RP08_1 MISSING_RESPONSE M_stale_after_settle")
		if (!rA) errors.push("RP08_1 MISSING_RESPONSE A")
		if (rM) {
			if (rM.decodedType !== "yesButtonClicked" || rM.decodedTarget !== mId) {
				errors.push("RP08_1 M: RESPONSE_IDENTITY_MISMATCH")
			}
			const atIngress = fnd(rp1, "F3_X_ordinary_queued")?.derived?.actionable === rM.decodedTarget
			if (rM.reachedPending !== atIngress) errors.push("RP08_1 M: REACHED_PENDING_INCONSISTENT")
			if (rM.admissionAfter !== 1) errors.push("RP08_1 M: ADMISSION_MISMATCH")
		}
		if (rStale) {
			if (rStale.decodedType !== "yesButtonClicked" || rStale.decodedTarget !== mId) {
				errors.push("RP08_1 STALE_M: RESPONSE_IDENTITY_MISMATCH")
			}
			const atIngress = fnd(rp1, "F5_A_awaits")?.derived?.actionable === rStale.decodedTarget
			if (rStale.reachedPending !== atIngress) errors.push("RP08_1 STALE_M: REACHED_PENDING_INCONSISTENT")
			if (rStale.reachedPending) errors.push("RP08_1 STALE_M: REACHED_LIVE_PENDING")
			if (rStale.admissionAfter !== 0) errors.push("RP08_1 STALE_M: ADMISSION_NONZERO")
		}
		if (rA) {
			if (rA.decodedType !== "yesButtonClicked" || rA.decodedTarget !== aId) {
				errors.push("RP08_1 A: RESPONSE_IDENTITY_MISMATCH")
			}
			if (!rA.reachedPending) errors.push("RP08_1 A: DID_NOT_REACH_PENDING")
			if (rA.admissionAfter !== 1) errors.push("RP08_1 A: ADMISSION_MISMATCH")
		}
		const counts: Record<string, unknown> = isRecord(rp1.rec.counts) ? (rp1.rec.counts as Record<string, unknown>) : {}
		if (counts.mAdmissions !== 1) errors.push("RP08_1 ADMISSION_COUNT mAdmissions")
		if (counts.aAdmissions !== 1) errors.push("RP08_1 ADMISSION_COUNT aAdmissions")
		if (counts.executorInvocations !== 2) errors.push("RP08_1 EXECUTOR_COUNT")
		if (counts.preSettlementClaimed !== 0) errors.push("RP08_1 PRESETTLEMENT_CLAIM")
		const ids: Record<string, any> = isRecord(rp1.rec.identities) ? (rp1.rec.identities as Record<string, any>) : {}
		if (ids?.m?.approvalRequestId !== mId) errors.push("RP08_1 IDENTITY_SIDECAR_M")
		if (ids?.a?.approvalRequestId !== aId) errors.push("RP08_1 IDENTITY_SIDECAR_A")
		if (ids?.m?.messageTs !== mTs) errors.push("RP08_1 IDENTITY_SIDECAR_M_TS")
		const events: Array<Record<string, unknown>> = Array.isArray(rp1.rec.events)
			? (rp1.rec.events as Array<Record<string, unknown>>)
			: []
		const seqOf = (pred: (e: Record<string, unknown>) => boolean) => Number(events.find(pred)?.seq ?? -1)
		const jEnq = seqOf((e) => e.kind === "queue_enqueue" && e.jobId === ids?.j?.jobId)
		const xEnq = seqOf((e) => e.kind === "queue_enqueue" && e.promptId === ids?.x?.promptId)
		const mExec = seqOf((e) => e.kind === "sdk_executor" && e.toolCallId === ids?.m?.toolCallId)
		const firstClaim = seqOf((e) => e.kind === "queue_claim")
		const aExec = seqOf((e) => e.kind === "sdk_executor" && e.toolCallId === ids?.a?.toolCallId)
		if (!(jEnq > 0)) errors.push("RP08_1 EVENT_ORDER J_ENQUEUE")
		if (!(xEnq > jEnq)) errors.push("RP08_1 EVENT_ORDER X_AFTER_J")
		if (!(mExec > xEnq)) errors.push("RP08_1 EVENT_ORDER M_EXECUTOR_AFTER_X")
		if (!(firstClaim > mExec)) errors.push("RP08_1 EVENT_ORDER CLAIM_AFTER_M_SETTLE")
		if (!(aExec > firstClaim)) errors.push("RP08_1 EVENT_ORDER A_EXECUTOR_AFTER_CLAIM")
	}
	if (rp2) {
		const noFrame = fnd(rp2, "F1_M_pending")
		const noSettled = fnd(rp2, "F4_M_settled_no")
		if (!noFrame) errors.push("RP08_2 MISSING_PRE_NO_FRAME")
		if (noFrame && noFrame.derived?.turnPhase !== "awaiting_approval") {
			errors.push("RP08_2 PRE_NO_NOT_AWAITING_APPROVAL")
		}
		if (noFrame && noFrame.derived?.actionable === mId) errors.push("RP08_2 PRE_NO_IDENTITY_REUSES_RP08_1_M")
		if (noSettled && noSettled.derived?.actionable !== null) errors.push("RP08_2 NO_SETTLED_STILL_ACTIONABLE")
		const noResp = rp2.responses.find((r) => r.role === "M")
		if (!noResp) errors.push("RP08_2 MISSING_NO_RESPONSE")
		else {
			if (noResp.decodedType !== "noButtonClicked" || noResp.decodedTarget !== noId) {
				errors.push("RP08_2 NO: RESPONSE_IDENTITY_MISMATCH")
			}
			if (!noResp.reachedPending) errors.push("RP08_2 NO: DID_NOT_REACH_PENDING")
			if (noResp.admissionAfter !== 0) errors.push("RP08_2 NO: ADMISSION_NONZERO")
		}
		const ids2: Record<string, any> = isRecord(rp2.rec.identities) ? (rp2.rec.identities as Record<string, any>) : {}
		if (ids2?.m?.approvalRequestId !== noId) errors.push("RP08_2 IDENTITY_SIDECAR_M")
		const counts2: Record<string, unknown> = isRecord(rp2.rec.counts) ? (rp2.rec.counts as Record<string, unknown>) : {}
		if (counts2.mAdmissions !== 0) errors.push("RP08_2 ADMISSION_COUNT mAdmissions")
		if (counts2.executorInvocations !== 0) errors.push("RP08_2 EXECUTOR_COUNT")
	}

	// ---- consumer-join section (committed webview correspondence) -----------
	const out = isRecord(input.consumerOut) ? input.consumerOut : {}
	if (out.mode !== "fresh_pair") errors.push("CONSUMER_MODE_NOT_FRESH_PAIR")
	if (out.runId !== expectedRunId) errors.push("CONSUMER_RUN_ID_MISMATCH")
	if (out.artifactSha256 !== input.artifactTextSha256) errors.push("CONSUMER_ARTIFACT_DIGEST_MISMATCH")
	const subjOut = isRecord(out.subject) ? out.subject : {}
	if (subjOut.head !== expectedHead || subjOut.tree !== expectedTree) errors.push("CONSUMER_SUBJECT_MISMATCH")
	const emissions: Array<Record<string, any>> = Array.isArray(out.emissions)
		? (out.emissions as Array<Record<string, any>>)
		: []
	const emitOf = (role: string) => emissions.find((e) => e.role === role)
	type JoinSpec = {
		role: string
		caseId: string
		phase: string
		expectType: string
		expectId: string | null
		hostCase: string
		hostRole: string
	}
	const joinSpecs: JoinSpec[] = [
		{ role: "M_YES", caseId: "RP08-1", phase: "F3_X_ordinary_queued", expectType: "yesButtonClicked", expectId: mId, hostCase: "RP08-1", hostRole: "M" },
		{ role: "M_REJECT", caseId: "RP08-1", phase: "F3_X_ordinary_queued", expectType: "noButtonClicked", expectId: mId, hostCase: "RP08-1", hostRole: "" },
		{ role: "M_YES_AFTER_UNRELATED_F2", caseId: "RP08-1", phase: "F2_J_terminal_held", expectType: "yesButtonClicked", expectId: mId, hostCase: "RP08-1", hostRole: "M" },
		{ role: "A_YES", caseId: "RP08-1", phase: "F5_A_awaits", expectType: "yesButtonClicked", expectId: aId, hostCase: "RP08-1", hostRole: "A" },
		{ role: "M_delayed_after_F5", caseId: "RP08-1", phase: "F5_A_awaits", expectType: "yesButtonClicked", expectId: mId, hostCase: "RP08-1", hostRole: "M_stale_after_settle" },
		{ role: "M_NO", caseId: "RP08-2", phase: "F1_M_pending", expectType: "noButtonClicked", expectId: noId, hostCase: "RP08-2", hostRole: "M" },
	]
	for (const spec of joinSpecs) {
		const e = emitOf(spec.role)
		if (!e) {
			errors.push(`MISSING_QP_EMISSION ${spec.role}`)
			continue
		}
		if (e.caseId !== spec.caseId || e.phase !== spec.phase) errors.push(`CONSUMER_EMISSION_PHASE_MISMATCH ${spec.role}`)
		if (e.responseType !== spec.expectType || e.approvalRequestId !== spec.expectId) {
			errors.push(`CONSUMER_EMISSION_IDENTITY_MISMATCH ${spec.role}`)
		}
		const bytes = Buffer.from(String(e.bytesBase64 ?? ""), "base64")
		if (bytes.length !== e.byteLength || sha256Bytes(bytes) !== e.sha256) {
			errors.push(`CONSUMER_EMISSION_BYTES_INCONSISTENT ${spec.role}`)
		}
		try {
			const decoded = AskResponseRequest.decode(bytes)
			if ((decoded.responseType ?? "") !== spec.expectType || (decoded.approvalRequestId ?? null) !== spec.expectId) {
				errors.push(`CONSUMER_EMISSION_DECODE_MISMATCH ${spec.role}`)
			}
		} catch {
			errors.push(`CONSUMER_EMISSION_DECODE_FAILED ${spec.role}`)
		}
		if (spec.hostRole) {
			const host = cases[spec.hostCase]?.responses.find((r) => r.role === spec.hostRole)
			if (!host) errors.push(`HOST_RESPONSE_MISSING ${spec.hostCase}/${spec.hostRole}`)
			else if (host.bytesBase64 !== e.bytesBase64 || host.sha256 !== e.sha256) {
				errors.push(`BYTE_JOIN_MISMATCH ${spec.role} <=> ${spec.hostCase}/${spec.hostRole}`)
			}
		}
	}
	// Consumer observations: bind the committed-state semantics.
	const obs: Array<Record<string, any>> = Array.isArray(out.observations)
		? (out.observations as Array<Record<string, any>>)
		: []
	const obsOf = (caseId: string) => obs.find((o) => o.case === caseId)
	for (const id of ["QP-1", "QP-2", "QP-3", "QP-4", "QP-5"]) {
		if (!obsOf(id)) errors.push(`MISSING_QP_OBSERVATION ${id}`)
	}
	const f3Version = fnd(rp1, "F3_X_ordinary_queued")?.derived?.stateVersion ?? null
	const f4Version = fnd(rp1, "F4_M_settled")?.derived?.stateVersion ?? null
	const f5Version = fnd(rp1, "F5_A_awaits")?.derived?.stateVersion ?? null
	const qp2Pressure: Array<Record<string, any>> = Array.isArray(obsOf("QP-2")?.replayPressure)
		? (obsOf("QP-2")!.replayPressure as Array<Record<string, any>>)
		: []
	for (const phase of ["F1_M_pending", "F2_J_terminal_held"]) {
		const p = qp2Pressure.find((x) => x.replayed === phase)
		if (!p) errors.push(`QP_2_MISSING_PRESSURE ${phase}`)
		else {
			if (p.committedStateVersion !== f3Version) errors.push(`QP_2_REVISION_ROLLBACK ${phase}`)
			if (p.actionable !== mId) errors.push(`QP_2_ACTIONABILITY_LOST ${phase}`)
		}
	}
	const qp3Stale: Array<Record<string, any>> = Array.isArray(obsOf("QP-3")?.staleResults)
		? (obsOf("QP-3")!.staleResults as Array<Record<string, any>>)
		: []
	for (const phase of ["F1_M_pending", "F2_J_terminal_held", "F3_X_ordinary_queued"]) {
		const s = qp3Stale.find((x) => x.replayed === phase)
		if (!s) errors.push(`QP_3_MISSING_STALE ${phase}`)
		else {
			if (s.committedStateVersion !== f4Version) errors.push(`QP_3_REVISION_ROLLBACK ${phase}`)
			if (s.actionable !== null && s.actionable !== undefined) errors.push(`QP_3_STALE_ACTIONABLE ${phase}`)
		}
	}
	const qp4Stale: Array<Record<string, any>> = Array.isArray(obsOf("QP-4")?.staleResults)
		? (obsOf("QP-4")!.staleResults as Array<Record<string, any>>)
		: []
	for (const phase of ["F1_M_pending", "F2_J_terminal_held", "F3_X_ordinary_queued", "F4_M_settled"]) {
		const s = qp4Stale.find((x) => x.replayed === phase)
		if (!s) errors.push(`QP_4_MISSING_STALE ${phase}`)
		else {
			if (s.committedStateVersion !== f5Version) errors.push(`QP_4_REVISION_ROLLBACK ${phase}`)
			if (s.actionable !== aId) errors.push(`QP_4_IDENTITY_ROLLED_BACK ${phase}`)
		}
	}
	const qp5No = obsOf("QP-5")?.noCase as Record<string, any> | undefined
	if (!qp5No) errors.push("QP_5_MISSING_NO_OBSERVATION")
	else {
		if (qp5No.identity !== noId) errors.push("QP_5_NO_IDENTITY_MISMATCH")
		if (qp5No.responseType !== "noButtonClicked") errors.push("QP_5_NO_TYPE_MISMATCH")
		const hostNo = cases["RP08-2"]?.responses.find((r) => r.role === "M")
		if (hostNo && qp5No.sha256 !== hostNo.sha256) errors.push("QP_5_NO_SHA_MISMATCH")
	}
	// Consumer raw report: 5 required cases, zero skips.
	const crep = isRecord(input.consumerReport) ? input.consumerReport : {}
	if (crep.numFailedTests !== 0) errors.push("CONSUMER_REPORT_FAILED")
	if (crep.numPendingTests !== 0) errors.push("CONSUMER_REPORT_PENDING")
	if (crep.numTodoTests !== 0) errors.push("CONSUMER_REPORT_TODO")
	if (Number(crep.numPassedTests ?? 0) !== Number(crep.numTotalTests ?? -1) || Number(crep.numTotalTests ?? 0) !== 5) {
		errors.push("CONSUMER_REPORT_NOT_5_PASSED")
	}
	const cTitles: string[] = []
	for (const tr of (crep.testResults as Array<Record<string, unknown>> | undefined) ?? []) {
		for (const a of (tr.assertionResults as Array<Record<string, unknown>> | undefined) ?? []) {
			if (a.status !== "passed") errors.push(`CONSUMER_REPORT_NON_PASSED ${String(a.title)}`)
			cTitles.push(String(a.title))
		}
	}
	for (const id of ["QP-1", "QP-2", "QP-3", "QP-4", "QP-5"]) {
		if (!cTitles.some((t) => t.startsWith(`${id} `))) errors.push(`CONSUMER_REPORT_MISSING ${id}`)
	}
	return errors
}
