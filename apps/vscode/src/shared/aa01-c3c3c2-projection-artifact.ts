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
		throw new Error(
			`projection artifact: expected ${PROJECTION_FRAME_LABELS.length} frames, found ${raw.frames.length}`,
		)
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
