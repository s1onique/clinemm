/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2 (F02) — committed-projection split-witness
 * artifact contract + qualification validation.
 *
 * The host producer writes this artifact into an ISOLATED FRESH run directory
 * and the webview consumer + paired qualification runner read it back through
 * `validateProjectionArtifact(...)`. The contract binds the two halves to the
 * SAME FROZEN SOURCE: the whole committed tree identity (`head` + `tree` +
 * `trackedClean`), not a handpicked subset of transitive inputs, plus the run
 * identity, the exact immutable wire frame bytes/hash, and the occurrence
 * joins between the host-published frames and the recorded occurrences.
 *
 * Any mismatch (missing run id, wrong subject, altered frame bytes, broken
 * occurrence join) throws — the qualification route is fail-closed.
 */
import { createHash } from "node:crypto"

export type ProjectionSourceIdentity = {
	head: string
	tree: string
	trackedClean: boolean
}

export type ProjectionFrame = {
	label: string
	stateJson: string
	sha256: string
	stateVersion?: number
	epoch?: number
	turnPhase?: string
}

export type ProjectionOccurrence = {
	toolCallId: string
	messageTs: number
	command: string
}

export type ProjectionArtifact = {
	runId: string
	source: ProjectionSourceIdentity
	identities: {
		sessionId: string
		occurrenceA: ProjectionOccurrence
		occurrenceB: ProjectionOccurrence
	}
	frames: ProjectionFrame[]
	observations: Record<string, unknown>
}

export const PROJECTION_FRAME_LABELS = [
	"Q15-1_A_pending",
	"Q15-2_A_settled",
	"Q15-3_B_pending",
	"Q13-1_B_pending_after_unrelated_publication",
	"Q13-1_B_pending_after_unrelated_response",
	"Q15-3_B_settled",
] as const

export const sha256Hex = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value)

const requireString = (value: unknown, label: string): string => {
	if (typeof value !== "string" || value.length === 0) {
		throw new Error(`projection artifact: ${label} must be a non-empty string`)
	}
	return value
}

const requireNumber = (value: unknown, label: string): number => {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		throw new Error(`projection artifact: ${label} must be a finite number`)
	}
	return value
}

type AskCard = { ts?: number; ask?: string; text?: string }

const askCards = (stateJson: string): AskCard[] => {
	const parsed = JSON.parse(stateJson) as { clineMessages?: Array<AskCard & { type?: string }> }
	return (parsed.clineMessages ?? []).filter((m) => m.type === "ask")
}

const occurrenceFrom = (value: unknown, label: string): ProjectionOccurrence => {
	if (!isRecord(value)) {
		throw new Error(`projection artifact: ${label} must be an object`)
	}
	return {
		toolCallId: requireString(value.toolCallId, `${label}.toolCallId`),
		messageTs: requireNumber(value.messageTs, `${label}.messageTs`),
		command: requireString(value.command, `${label}.command`),
	}
}

export function validateProjectionArtifact(
	raw: unknown,
	expected: { runId: string; source: ProjectionSourceIdentity },
): ProjectionArtifact {
	if (!isRecord(raw)) {
		throw new Error("projection artifact: root must be an object")
	}
	const runId = requireString(raw.runId, "runId")
	if (runId !== expected.runId) {
		throw new Error(`projection artifact: run id mismatch (artifact=${runId}, expected=${expected.runId})`)
	}
	if (!isRecord(raw.source)) {
		throw new Error("projection artifact: source must be an object")
	}
	const source: ProjectionSourceIdentity = {
		head: requireString(raw.source.head, "source.head"),
		tree: requireString(raw.source.tree, "source.tree"),
		trackedClean: raw.source.trackedClean === true,
	}
	if (source.head !== expected.source.head) {
		throw new Error(`projection artifact: source head mismatch (artifact=${source.head}, expected=${expected.source.head})`)
	}
	if (source.tree !== expected.source.tree) {
		throw new Error(`projection artifact: source tree mismatch (artifact=${source.tree}, expected=${expected.source.tree})`)
	}
	if (!source.trackedClean) {
		throw new Error("projection artifact: producer source was not a clean tracked worktree")
	}
	if (!isRecord(raw.identities)) {
		throw new Error("projection artifact: identities must be an object")
	}
	const sessionId = requireString(raw.identities.sessionId, "identities.sessionId")
	const occurrenceA = occurrenceFrom(raw.identities.occurrenceA, "identities.occurrenceA")
	const occurrenceB = occurrenceFrom(raw.identities.occurrenceB, "identities.occurrenceB")
	if (occurrenceA.messageTs === occurrenceB.messageTs) {
		throw new Error("projection artifact: occurrence A and B must have distinct messageTs")
	}
	if (occurrenceA.toolCallId === occurrenceB.toolCallId) {
		throw new Error("projection artifact: occurrence A and B must have distinct toolCallId")
	}
	if (!Array.isArray(raw.frames)) {
		throw new Error("projection artifact: frames must be an array")
	}
	if (raw.frames.length !== PROJECTION_FRAME_LABELS.length) {
		throw new Error(`projection artifact: expected ${PROJECTION_FRAME_LABELS.length} frames, found ${raw.frames.length}`)
	}
	const frames: ProjectionFrame[] = []
	for (const [index, label] of PROJECTION_FRAME_LABELS.entries()) {
		const entry = raw.frames[index]
		if (!isRecord(entry)) {
			throw new Error(`projection artifact: frame ${index} must be an object`)
		}
		if (entry.label !== label) {
			throw new Error(`projection artifact: frame ${index} label mismatch (${String(entry.label)} != ${label})`)
		}
		const stateJson = requireString(entry.stateJson, `frames[${index}].stateJson`)
		const sha256 = requireString(entry.sha256, `frames[${index}].sha256`)
		if (sha256Hex(stateJson) !== sha256) {
			throw new Error(`projection artifact: frame "${label}" bytes do not match its recorded sha256`)
		}
		frames.push({
			label,
			stateJson,
			sha256,
			stateVersion: typeof entry.stateVersion === "number" ? entry.stateVersion : undefined,
			epoch: typeof entry.epoch === "number" ? entry.epoch : undefined,
			turnPhase: typeof entry.turnPhase === "string" ? entry.turnPhase : undefined,
		})
	}
	for (let i = 1; i < frames.length; i++) {
		const previous = frames[i - 1]!.stateVersion ?? 0
		const current = frames[i]!.stateVersion ?? 0
		if (current <= previous) {
			throw new Error(
				`projection artifact: stateVersion must strictly increase across frames (${frames[i]!.label}: ${current} !> ${previous})`,
			)
		}
	}

	const frameByLabel = (label: string): ProjectionFrame => {
		const frame = frames.find((candidate) => candidate.label === label)
		if (!frame) throw new Error(`projection artifact: missing frame "${label}"`)
		return frame
	}
	const askA = askCards(frameByLabel("Q15-1_A_pending").stateJson).find(
		(m) => m.ts === occurrenceA.messageTs && m.ask === "command",
	)
	if (!askA || askA.text !== occurrenceA.command) {
		throw new Error("projection artifact: occurrence A join failed (ask frame does not carry occurrence A)")
	}
	const askB = askCards(frameByLabel("Q15-3_B_pending").stateJson).find(
		(m) => m.ts === occurrenceB.messageTs && m.ask === "command",
	)
	if (!askB || askB.text !== occurrenceB.command) {
		throw new Error("projection artifact: occurrence B join failed (ask frame does not carry occurrence B)")
	}

	return {
		runId,
		source,
		identities: { sessionId, occurrenceA, occurrenceB },
		frames,
		observations: isRecord(raw.observations) ? raw.observations : {},
	}
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2 (W1) emitter-frames artifact contract.
// ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W3): bind the REAL host state frames
// consumed by the real `useMessageHandlers` emitter to the SAME frozen source
// identity (SUBJECT_HEAD/TREE + trackedClean), a unique run identity, exact
// frame bytes/digest and the occurrence joins — so the consumer rejects a
// stale, altered or wrong-subject artifact BEFORE any assertion runs.
// ---------------------------------------------------------------------------

export const EMITTER_FRAME_LABELS = [
	"E1_A_pending",
	"E3_A_pending_trailing",
	"E4_B_pending",
	// ACT-CLINEMM-VTK-AA-01-C3-C3-C4 (W3) — P12/P13 authentic background
	// terminal ingress frames consumed by the REAL webview receiver.
	"B12_A_auto_after_J_terminal",
	"B12_A_auto_while_M_pending",
	"B13_M_pending_after_J_terminal",
	"B13_M_settled",
	"B13_M_settled_stale_replay",
] as const

export type EmitterOccurrence = {
	toolCallId: string
	messageTs: number
	command: string
	approvalRequestId: string
}

export type EmitterFramesArtifact = {
	runId: string
	source: ProjectionSourceIdentity
	identities: {
		sessionId: string
		occurrenceA: EmitterOccurrence
		occurrenceB: EmitterOccurrence
		/** ACT-CLINEMM-VTK-AA-01-C3-C3-C4: independent lawful manual pending M. */
		occurrenceM: EmitterOccurrence
	}
	frames: ProjectionFrame[]
}

type AskCardWithIdentity = AskCard & { approvalRequestId?: string }

const askCardsWithIdentity = (stateJson: string): AskCardWithIdentity[] => {
	const parsed = JSON.parse(stateJson) as { clineMessages?: Array<AskCardWithIdentity & { type?: string }> }
	return (parsed.clineMessages ?? []).filter((m) => m.type === "ask")
}

const emitterOccurrenceFrom = (value: unknown, label: string): EmitterOccurrence => {
	if (!isRecord(value)) {
		throw new Error(`emitter artifact: ${label} must be an object`)
	}
	return {
		toolCallId: requireString(value.toolCallId, `${label}.toolCallId`),
		messageTs: requireNumber(value.messageTs, `${label}.messageTs`),
		command: requireString(value.command, `${label}.command`),
		approvalRequestId: requireString(value.approvalRequestId, `${label}.approvalRequestId`),
	}
}

export function validateEmitterFramesArtifact(
	raw: unknown,
	expected: { runId: string; source: ProjectionSourceIdentity },
): EmitterFramesArtifact {
	if (!isRecord(raw)) {
		throw new Error("emitter artifact: root must be an object")
	}
	const runId = requireString(raw.runId, "runId")
	if (runId !== expected.runId) {
		throw new Error(`emitter artifact: run id mismatch (artifact=${runId}, expected=${expected.runId})`)
	}
	if (!isRecord(raw.source)) {
		throw new Error("emitter artifact: source must be an object")
	}
	const source: ProjectionSourceIdentity = {
		head: requireString(raw.source.head, "source.head"),
		tree: requireString(raw.source.tree, "source.tree"),
		trackedClean: raw.source.trackedClean === true,
	}
	if (source.head !== expected.source.head) {
		throw new Error(`emitter artifact: source head mismatch (artifact=${source.head}, expected=${expected.source.head})`)
	}
	if (source.tree !== expected.source.tree) {
		throw new Error(`emitter artifact: source tree mismatch (artifact=${source.tree}, expected=${expected.source.tree})`)
	}
	if (!source.trackedClean) {
		throw new Error("emitter artifact: producer source was not a clean tracked worktree")
	}
	if (!isRecord(raw.identities)) {
		throw new Error("emitter artifact: identities must be an object")
	}
	const sessionId = requireString(raw.identities.sessionId, "identities.sessionId")
	const occurrenceA = emitterOccurrenceFrom(raw.identities.occurrenceA, "identities.occurrenceA")
	const occurrenceB = emitterOccurrenceFrom(raw.identities.occurrenceB, "identities.occurrenceB")
	const occurrenceM = emitterOccurrenceFrom(raw.identities.occurrenceM, "identities.occurrenceM")
	if (occurrenceA.messageTs === occurrenceB.messageTs) {
		throw new Error("emitter artifact: occurrence A and B must have distinct messageTs")
	}
	if (occurrenceA.toolCallId === occurrenceB.toolCallId) {
		throw new Error("emitter artifact: occurrence A and B must have distinct toolCallId")
	}
	if (occurrenceA.approvalRequestId === occurrenceB.approvalRequestId) {
		throw new Error("emitter artifact: occurrence A and B must have distinct approvalRequestId")
	}
	if (
		occurrenceM.messageTs === occurrenceA.messageTs ||
		occurrenceM.messageTs === occurrenceB.messageTs ||
		occurrenceM.toolCallId === occurrenceA.toolCallId ||
		occurrenceM.toolCallId === occurrenceB.toolCallId ||
		occurrenceM.approvalRequestId === occurrenceA.approvalRequestId ||
		occurrenceM.approvalRequestId === occurrenceB.approvalRequestId
	) {
		throw new Error("emitter artifact: occurrence M must have a distinct messageTs/toolCallId/approvalRequestId")
	}
	if (!Array.isArray(raw.frames)) {
		throw new Error("emitter artifact: frames must be an array")
	}
	if (raw.frames.length !== EMITTER_FRAME_LABELS.length) {
		throw new Error(`emitter artifact: expected ${EMITTER_FRAME_LABELS.length} frames, found ${raw.frames.length}`)
	}
	const frames: ProjectionFrame[] = []
	for (const [index, label] of EMITTER_FRAME_LABELS.entries()) {
		const entry = raw.frames[index]
		if (!isRecord(entry)) {
			throw new Error(`emitter artifact: frame ${index} must be an object`)
		}
		if (entry.label !== label) {
			throw new Error(`emitter artifact: frame ${index} label mismatch (${String(entry.label)} != ${label})`)
		}
		const stateJson = requireString(entry.stateJson, `frames[${index}].stateJson`)
		const sha256 = requireString(entry.sha256, `frames[${index}].sha256`)
		if (sha256Hex(stateJson) !== sha256) {
			throw new Error(`emitter artifact: frame "${label}" bytes do not match its recorded sha256`)
		}
		frames.push({
			label,
			stateJson,
			sha256,
			stateVersion: typeof entry.stateVersion === "number" ? entry.stateVersion : undefined,
			epoch: typeof entry.epoch === "number" ? entry.epoch : undefined,
			turnPhase: typeof entry.turnPhase === "string" ? entry.turnPhase : undefined,
		})
	}
	const frameByLabel = (label: string): ProjectionFrame => {
		const frame = frames.find((candidate) => candidate.label === label)
		if (!frame) throw new Error(`emitter artifact: missing frame "${label}"`)
		return frame
	}
	const askA = askCardsWithIdentity(frameByLabel("E1_A_pending").stateJson).find(
		(m) =>
			m.ts === occurrenceA.messageTs &&
			m.ask === "command" &&
			m.text === occurrenceA.command &&
			m.approvalRequestId === occurrenceA.approvalRequestId,
	)
	if (!askA) {
		throw new Error("emitter artifact: occurrence A join failed (E1 ask frame does not carry occurrence A identity)")
	}
	const askAInE3 = askCardsWithIdentity(frameByLabel("E3_A_pending_trailing").stateJson).find(
		(m) => m.ts === occurrenceA.messageTs && m.approvalRequestId === occurrenceA.approvalRequestId,
	)
	if (!askAInE3) {
		throw new Error("emitter artifact: occurrence A join failed in the trailing-row frame")
	}
	const trailingState = JSON.parse(frameByLabel("E3_A_pending_trailing").stateJson) as {
		clineMessages?: Array<{ type?: string; ts?: number; approvalRequestId?: string }>
	}
	const trailingRows = trailingState.clineMessages ?? []
	const trailingTail = trailingRows[trailingRows.length - 1]
	if (
		!trailingTail ||
		trailingTail.type !== "say" ||
		trailingTail.ts === occurrenceA.messageTs ||
		trailingTail.approvalRequestId !== undefined
	) {
		throw new Error("emitter artifact: E3 trailing row join failed (expected an identity-less trailing say row)")
	}
	const askB = askCardsWithIdentity(frameByLabel("E4_B_pending").stateJson).find(
		(m) =>
			m.ts === occurrenceB.messageTs &&
			m.ask === "command" &&
			m.text === occurrenceB.command &&
			m.approvalRequestId === occurrenceB.approvalRequestId,
	)
	if (!askB) {
		throw new Error("emitter artifact: occurrence B join failed (E4 ask frame does not carry occurrence B identity)")
	}

	// ACT-CLINEMM-VTK-AA-01-C3-C3-C4 (W3): the P12/P13 background-terminal
	// ingress frames. B12 frame has NO actionable awaiting-approval phase;
	// B12/while-M and B13 frames carry the exact independent lawful M ask row
	// with its own immutable approvalRequestId; settled + stale-replay frames
	// keep M's row in the transcript while the committed turnState is no
	// longer awaiting_approval (a stale replay cannot resurrect M).
	const turnStateOf = (stateJson: string): { phase?: string; anchorTs?: number } => {
		const parsed = JSON.parse(stateJson) as { turnState?: { phase?: string; anchorTs?: number } }
		return parsed.turnState ?? {}
	}
	const b12Auto = turnStateOf(frameByLabel("B12_A_auto_after_J_terminal").stateJson)
	if (b12Auto.phase === "awaiting_approval") {
		throw new Error("emitter artifact: B12 auto A frame must not carry an actionable inherited pending phase")
	}
	for (const label of ["B12_A_auto_while_M_pending", "B13_M_pending_after_J_terminal"] as const) {
		const frame = frameByLabel(label)
		const mAsk = askCardsWithIdentity(frame.stateJson).find(
			(m) =>
				m.ts === occurrenceM.messageTs &&
				m.ask === "command" &&
				m.text === occurrenceM.command &&
				m.approvalRequestId === occurrenceM.approvalRequestId,
		)
		if (!mAsk) {
			throw new Error(`emitter artifact: occurrence M join failed in frame "${label}"`)
		}
		const turn = turnStateOf(frame.stateJson)
		if (turn.phase !== "awaiting_approval" || turn.anchorTs !== occurrenceM.messageTs) {
			throw new Error(`emitter artifact: frame "${label}" must remain anchored on M's awaiting_approval identity`)
		}
	}
	for (const label of ["B13_M_settled", "B13_M_settled_stale_replay"] as const) {
		const frame = frameByLabel(label)
		const mRow = askCardsWithIdentity(frame.stateJson).find(
			(m) => m.ts === occurrenceM.messageTs && m.approvalRequestId === occurrenceM.approvalRequestId,
		)
		if (!mRow) {
			throw new Error(`emitter artifact: settled frame "${label}" lost M's transcript row`)
		}
		const turn = turnStateOf(frame.stateJson)
		if (turn.phase === "awaiting_approval") {
			throw new Error(`emitter artifact: settled frame "${label}" must not be awaiting_approval`)
		}
	}
	return {
		runId,
		source,
		identities: { sessionId, occurrenceA, occurrenceB, occurrenceM },
		frames,
	}
}
