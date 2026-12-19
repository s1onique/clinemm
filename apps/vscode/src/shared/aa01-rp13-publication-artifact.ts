/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3-C1 (W1/W2) — RP-13 publication
 * artifact contract: ACTUAL host publication frames + ACTUAL host-ingress
 * response bytes + admission sidecar.
 *
 * P1 integration correction: the validator does NOT trust the producer's
 * sidecar metadata. Every sidecar field (`stateVersion`, `epoch`, `turnPhase`,
 * `anchorTs`, `actionableApprovalRequestId`, `askRows`, response
 * `responseType` and `targetApprovalRequestId`) is RE-DERIVED from the ACTUAL
 * payload bytes (`stateJson` textual bytes and the protobuf response bytes
 * decoded with the authoritative generated codec) and compared.
 *
 * Binding: the whole committed tree identity (`head` + `tree` +
 * `trackedClean`) and the explicit run identity supplied by the caller. The
 * caller decides whether that identity is the CURRENT committed subject
 * (fresh source-bound pair) or an explicitly labelled historical replay
 * fixture; this module never substitutes one for the other.
 */
import { createHash } from "node:crypto"
import { AskResponseRequest } from "./proto/cline/task"

export type Rp13SourceIdentity = {
	head: string
	tree: string
	trackedClean: boolean
}

export type Rp13AskRow = {
	ts?: number
	text?: string
	approvalRequestId?: string
}

export type Rp13FrameRecord = {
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
	askRows?: Rp13AskRow[]
}

export type Rp13ResponseRecord = {
	role: string
	responseType: string
	targetApprovalRequestId: string | null
	byteLength: number
	sha256: string
	bytesBase64: string
	admissionAfter: number
	reachedPending: boolean
}

export type Rp13CaseRecord = {
	caseId: string
	scope: string
	events: unknown[]
	identities: Record<string, unknown>
	counts: Record<string, number>
	frames?: Rp13FrameRecord[]
	responses?: Rp13ResponseRecord[]
	limits: string[]
	verdict: string
}

export type Rp13PublicationArtifact = {
	scopeId: string
	proofFamily: string
	actId: string
	runId: string
	subject: Rp13SourceIdentity
	cases: Rp13CaseRecord[]
}

/** Required publication-frame phases per case (the observed phase roster). */
export const RP13_REQUIRED_FRAME_PHASES: Record<string, readonly string[]> = {
	"RP08-1": ["F1_M_pending", "F2_J_terminal_held", "F3_X_ordinary_queued", "F4_M_settled", "F5_A_awaits", "F6_A_settled"],
	"RP08-2": ["F1_M_pending", "F4_M_settled_no"],
}

/**
 * The historical RP08-1 phase roster the conserved `rp13run1` artifact
 * actually carries (it predates the RP08-2 pre-NO frame). Used ONLY for the
 * explicitly labelled historical replay fixture; a fresh paired artifact MUST
 * carry the full RP13_REQUIRED_FRAME_PHASES roster.
 */
export const RP13_HISTORICAL_REQUIRED_FRAME_PHASES: Record<string, readonly string[]> = {
	"RP08-1": ["F1_M_pending", "F2_J_terminal_held", "F3_X_ordinary_queued", "F4_M_settled", "F5_A_awaits", "F6_A_settled"],
	"RP08-2": ["F4_M_settled_no"],
}

export const rp13Sha256Text = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")
export const rp13Sha256Bytes = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex")

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value)

const requireString = (value: unknown, label: string): string => {
	if (typeof value !== "string" || value.length === 0) {
		throw new Error(`rp13 artifact: ${label} must be a non-empty string`)
	}
	return value
}

type PayloadIdentity = {
	stateVersion: number
	epoch: number
	turnPhase: string | undefined
	anchorTs: number | undefined
	actionableApprovalRequestId: string | null
	askRows: Array<{ ts: number | null; text: string | null; approvalRequestId: string | null }>
}

/**
 * Independently derive the publication identity from the ACTUAL `stateJson`
 * payload bytes. Mirrors the production anchor contract (turnState.anchorTs
 * names the actionable row) WITHOUT calling the production resolver, so the
 * fixture contract does not depend on the code under test.
 */
function derivePayloadIdentity(stateJson: string, ctx: string): PayloadIdentity {
	let parsed: unknown
	try {
		parsed = JSON.parse(stateJson)
	} catch {
		throw new Error(`rp13 artifact: ${ctx}: stateJson is not valid JSON`)
	}
	if (!isRecord(parsed)) throw new Error(`rp13 artifact: ${ctx}: stateJson root is not an object`)
	const stateVersion = parsed.stateVersion
	if (typeof stateVersion !== "number" || !Number.isFinite(stateVersion)) {
		throw new Error(`rp13 artifact: ${ctx}: stateJson has no finite stateVersion`)
	}
	const epoch = typeof parsed.epoch === "number" && Number.isFinite(parsed.epoch) ? parsed.epoch : 0
	const turnState = isRecord(parsed.turnState) ? parsed.turnState : undefined
	const turnPhase = typeof turnState?.phase === "string" ? turnState.phase : undefined
	const anchorTs = typeof turnState?.anchorTs === "number" ? turnState.anchorTs : undefined
	const messages = Array.isArray(parsed.clineMessages) ? parsed.clineMessages.filter(isRecord) : []
	const asks = messages.filter((m) => m.type === "ask")
	const askRows = asks.map((m) => ({
		ts: typeof m.ts === "number" ? m.ts : null,
		text: typeof m.text === "string" ? m.text : null,
		approvalRequestId: typeof m.approvalRequestId === "string" ? m.approvalRequestId : null,
	}))
	let actionable: string | null = null
	if (turnState !== undefined) {
		if (anchorTs !== undefined) {
			const anchored = messages.find((m) => m.ts === anchorTs)
			if (anchored && anchored.type === "ask" && typeof anchored.approvalRequestId === "string") {
				const trimmed = anchored.approvalRequestId.trim()
				actionable = trimmed.length > 0 ? trimmed : null
			}
		}
	} else {
		const tail = messages[messages.length - 1]
		if (tail && tail.type === "ask" && typeof tail.approvalRequestId === "string") {
			const trimmed = tail.approvalRequestId.trim()
			actionable = trimmed.length > 0 ? trimmed : null
		}
	}
	return { stateVersion, epoch, turnPhase, anchorTs, actionableApprovalRequestId: actionable, askRows }
}

const normalizeRows = (
	rows: Array<{ ts?: number; text?: string; approvalRequestId?: string }>,
): Array<{ ts: number | null; text: string | null; approvalRequestId: string | null }> =>
	rows.map((row) => ({
		ts: typeof row.ts === "number" ? row.ts : null,
		text: typeof row.text === "string" ? row.text : null,
		approvalRequestId: typeof row.approvalRequestId === "string" ? row.approvalRequestId : null,
	}))

function validateFrame(frame: unknown, ctx: string): Rp13FrameRecord {
	if (!isRecord(frame)) throw new Error(`rp13 artifact: ${ctx}: frame must be an object`)
	const phase = requireString(frame.phase, `${ctx}.phase`)
	const label = requireString(frame.label, `${ctx}.label`)
	const capture = requireString(frame.capture, `${ctx}.capture`)
	const stateJson = requireString(frame.stateJson, `${ctx}.stateJson`)
	const sha256 = requireString(frame.sha256, `${ctx}.sha256`)
	if (rp13Sha256Text(stateJson) !== sha256) {
		throw new Error(`rp13 artifact: ${ctx}: frame stateJson bytes do not match its recorded sha256`)
	}
	const derived = derivePayloadIdentity(stateJson, ctx)
	if (frame.stateVersion !== derived.stateVersion) {
		throw new Error(
			`rp13 artifact: ${ctx}: sidecar stateVersion ${String(frame.stateVersion)} != payload ${derived.stateVersion}`,
		)
	}
	if (frame.epoch !== derived.epoch) {
		throw new Error(`rp13 artifact: ${ctx}: sidecar epoch ${String(frame.epoch)} != payload ${derived.epoch}`)
	}
	if ((frame.turnPhase as string | undefined) !== derived.turnPhase) {
		throw new Error(
			`rp13 artifact: ${ctx}: sidecar turnPhase ${String(frame.turnPhase)} != payload ${String(derived.turnPhase)}`,
		)
	}
	if ((frame.anchorTs as number | undefined) !== derived.anchorTs) {
		throw new Error(
			`rp13 artifact: ${ctx}: sidecar anchorTs ${String(frame.anchorTs)} != payload ${String(derived.anchorTs)}`,
		)
	}
	if ((frame.actionableApprovalRequestId ?? null) !== derived.actionableApprovalRequestId) {
		throw new Error(
			`rp13 artifact: ${ctx}: sidecar actionableApprovalRequestId ${String(frame.actionableApprovalRequestId)} != payload ${String(derived.actionableApprovalRequestId)}`,
		)
	}
	if (!Array.isArray(frame.askRows)) {
		throw new Error(`rp13 artifact: ${ctx}: sidecar askRows must be an array`)
	}
	const sidecarRows = normalizeRows(frame.askRows as Array<{ ts?: number; text?: string; approvalRequestId?: string }>)
	if (JSON.stringify(sidecarRows) !== JSON.stringify(derived.askRows)) {
		throw new Error(`rp13 artifact: ${ctx}: sidecar askRows do not match the payload ask rows`)
	}
	return {
		phase,
		label,
		capture,
		stateJson,
		sha256,
		stateVersion: derived.stateVersion,
		epoch: derived.epoch,
		turnPhase: derived.turnPhase,
		anchorTs: derived.anchorTs,
		actionableApprovalRequestId: derived.actionableApprovalRequestId,
		askRows: derived.askRows as Rp13AskRow[],
	}
}

function validateResponse(response: unknown, ctx: string): Rp13ResponseRecord {
	if (!isRecord(response)) throw new Error(`rp13 artifact: ${ctx}: response must be an object`)
	const role = requireString(response.role, `${ctx}.role`)
	const responseType = requireString(response.responseType, `${ctx}.responseType`)
	const bytesBase64 = typeof response.bytesBase64 === "string" ? response.bytesBase64 : ""
	const bytes = Buffer.from(bytesBase64, "base64")
	if (bytes.length !== response.byteLength) {
		throw new Error(`rp13 artifact: ${ctx}: byteLength ${String(response.byteLength)} != actual ${bytes.length}`)
	}
	const sha256 = requireString(response.sha256, `${ctx}.sha256`)
	if (rp13Sha256Bytes(bytes) !== sha256) {
		throw new Error(`rp13 artifact: ${ctx}: response bytes do not match sha256`)
	}
	// Independently decode the ACTUAL protobuf bytes with the authoritative
	// generated codec; the sidecar type/identity must agree with the payload.
	const decoded = AskResponseRequest.decode(bytes)
	if (decoded.responseType !== responseType) {
		throw new Error(`rp13 artifact: ${ctx}: sidecar responseType ${responseType} != decoded protobuf ${decoded.responseType}`)
	}
	const decodedTarget = decoded.approvalRequestId ?? null
	if ((response.targetApprovalRequestId ?? null) !== decodedTarget) {
		throw new Error(
			`rp13 artifact: ${ctx}: sidecar targetApprovalRequestId ${String(response.targetApprovalRequestId)} != decoded protobuf ${String(decodedTarget)}`,
		)
	}
	if (typeof response.admissionAfter !== "number" || typeof response.reachedPending !== "boolean") {
		throw new Error(`rp13 artifact: ${ctx}: admission sidecar fields missing`)
	}
	return {
		role,
		responseType,
		targetApprovalRequestId: decodedTarget,
		byteLength: bytes.length,
		sha256,
		bytesBase64,
		admissionAfter: response.admissionAfter,
		reachedPending: response.reachedPending,
	}
}

export function validateRp13PublicationArtifact(
	raw: unknown,
	expected: {
		runId: string
		source: Rp13SourceIdentity
		/** Defaults to the full fresh roster; historical replay passes the conserved roster. */
		requiredPhases?: Record<string, readonly string[]>
	},
): Rp13PublicationArtifact {
	if (!isRecord(raw)) throw new Error("rp13 artifact: root must be an object")
	const runId = requireString(raw.runId, "runId")
	if (runId !== expected.runId) {
		throw new Error(`rp13 artifact: run id mismatch (artifact=${runId}, expected=${expected.runId})`)
	}
	if (!isRecord(raw.subject)) throw new Error("rp13 artifact: subject must be an object")
	const subject: Rp13SourceIdentity = {
		head: requireString(raw.subject.head, "subject.head"),
		tree: requireString(raw.subject.tree, "subject.tree"),
		trackedClean: raw.subject.trackedClean === true,
	}
	if (subject.head !== expected.source.head) {
		throw new Error(`rp13 artifact: subject head mismatch (artifact=${subject.head}, expected=${expected.source.head})`)
	}
	if (subject.tree !== expected.source.tree) {
		throw new Error(`rp13 artifact: subject tree mismatch (artifact=${subject.tree}, expected=${expected.source.tree})`)
	}
	if (!subject.trackedClean) throw new Error("rp13 artifact: producer source was not a clean tracked worktree")
	const scopeId = requireString(raw.scopeId, "scopeId")
	if (scopeId !== "RP08-PENDING-CONSERVATION") throw new Error(`rp13 artifact: unexpected scopeId ${scopeId}`)
	if (!Array.isArray(raw.cases)) throw new Error("rp13 artifact: cases must be an array")
	const cases: Rp13CaseRecord[] = []
	const requiredPhases = expected.requiredPhases ?? RP13_REQUIRED_FRAME_PHASES
	for (const rawCase of raw.cases) {
		if (!isRecord(rawCase)) throw new Error("rp13 artifact: case must be an object")
		const caseId = requireString(rawCase.caseId, "case.caseId")
		const scope = typeof rawCase.scope === "string" ? rawCase.scope : ""
		const verdict = requireString(rawCase.verdict, `${caseId}.verdict`)
		if (!isRecord(rawCase.identities)) throw new Error(`rp13 artifact: ${caseId}: identities must be an object`)
		if (!isRecord(rawCase.counts)) throw new Error(`rp13 artifact: ${caseId}: counts must be an object`)
		if (!Array.isArray(rawCase.frames)) throw new Error(`rp13 artifact: ${caseId}: frames must be an array`)
		const frames = rawCase.frames.map((f, index) => validateFrame(f, `${caseId}.frames[${index}]`))
		const phases = new Set(frames.map((f) => f.phase))
		for (const phase of requiredPhases[caseId] ?? []) {
			if (!phases.has(phase)) throw new Error(`rp13 artifact: ${caseId}: missing required frame phase ${phase}`)
		}
		// stateVersion must strictly increase across the required phase order.
		const requiredOrder = requiredPhases[caseId] ?? []
		for (let i = 1; i < requiredOrder.length; i++) {
			const prior = frames.find((f) => f.phase === requiredOrder[i - 1])
			const current = frames.find((f) => f.phase === requiredOrder[i])
			if (prior && current) {
				if (!((current.stateVersion ?? 0) > (prior.stateVersion ?? 0))) {
					throw new Error(
						`rp13 artifact: ${caseId}: stateVersion must strictly increase (${current.phase} ${current.stateVersion} !> ${prior.phase} ${prior.stateVersion})`,
					)
				}
			}
		}
		const rawResponses = Array.isArray(rawCase.responses) ? rawCase.responses : []
		const responses = rawResponses.map((r, index) => validateResponse(r, `${caseId}.responses[${index}]`))
		cases.push({
			caseId,
			scope,
			events: Array.isArray(rawCase.events) ? rawCase.events : [],
			identities: rawCase.identities,
			counts: rawCase.counts as Record<string, number>,
			frames,
			responses,
			limits: Array.isArray(rawCase.limits) ? rawCase.limits.map((l) => String(l)) : [],
			verdict,
		})
	}
	for (const caseId of Object.keys(requiredPhases)) {
		if (!cases.some((c) => c.caseId === caseId)) {
			throw new Error(`rp13 artifact: missing required case ${caseId}`)
		}
	}
	return {
		scopeId,
		proofFamily: typeof raw.proofFamily === "string" ? raw.proofFamily : "",
		actId: typeof raw.actId === "string" ? raw.actId : "",
		runId,
		subject,
		cases,
	}
}

export function rp13Case(artifact: Rp13PublicationArtifact, caseId: string): Rp13CaseRecord {
	const found = artifact.cases.find((c) => c.caseId === caseId)
	if (!found) throw new Error(`rp13 artifact: no case ${caseId}`)
	return found
}

export function rp13Frame(artifact: Rp13PublicationArtifact, caseId: string, phase: string): Rp13FrameRecord {
	const found = (rp13Case(artifact, caseId).frames ?? []).find((f) => f.phase === phase)
	if (!found) throw new Error(`rp13 artifact: case ${caseId} has no frame phase ${phase}`)
	return found
}

export function rp13OptionalFrame(artifact: Rp13PublicationArtifact, caseId: string, phase: string): Rp13FrameRecord | undefined {
	return (rp13Case(artifact, caseId).frames ?? []).find((f) => f.phase === phase)
}
