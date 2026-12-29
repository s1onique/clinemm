/**
 * ACT-CLINEMM-ALM-01-C1 (W3) — bounded Approval learning telemetry.
 *
 * Host-owned, bounded, privacy-safe OBSERVATION records of the Learn
 * admission decision boundary. Consumed by two incumbent surfaces only:
 *
 *   - the incident bundle export (`dumpCompletionIncidentBundle`), and
 *   - the host-terminal completion boundary ("Approval learning telemetry"
 *     section attached beside the incumbent telemetry reports).
 *
 * NO new diagnostics service and NO per-command file I/O: this is a bounded
 * in-memory ring read synchronously by the incumbent dump / terminal cut.
 *
 * PRIVACY: only bounded identities, digests, structured reason/source
 * vocabulary and counts. Never raw command text, environment, credentials,
 * PATH or grant tokens.
 *
 * HONESTY: what this boundary does not measure is recorded as UNKNOWN — never
 * zero. A shadow ASK count is NOT a count of cards saved.
 */
import type { ClineApprovalLearningReport } from "@shared/ExtensionMessage"

/** The stable heading of the host-generated section. */
export const APPROVAL_LEARNING_SECTION_HEADING = "Approval learning telemetry"

/** Observation honesty: the boundary either OBSERVED a fact or does not know. */
export type ApprovalLearningObservation = "OBSERVED" | "UNKNOWN"

export interface ApprovalLearningRecordInput {
	readonly sessionId: string
	readonly taskId?: string
	readonly toolCallId: string
	readonly mode: string
	readonly envelopeDigest?: string
	readonly shadowKind: string
	readonly shadowSource: string
	readonly shadowReason: string
	readonly refusalClasses: readonly string[]
	readonly subjectDigest: string
	readonly disposition: string
	readonly reason: string
	readonly admitted: boolean
}

export interface ApprovalLearningRecord extends ApprovalLearningRecordInput {
	readonly occurrenceId: string
	readonly sequence: number
	/** What this boundary does NOT measure is UNKNOWN — never zero. */
	readonly cardPublication: ApprovalLearningObservation
	readonly cardSettlement: ApprovalLearningObservation
	readonly receivingAdmission: ApprovalLearningObservation
	readonly receivingPrepare: ApprovalLearningObservation
	readonly receivingStart: ApprovalLearningObservation
	readonly commandOutcome: ApprovalLearningObservation
}

export interface ApprovalLearningSummary {
	readonly scopeId: string | null
	readonly totalRecords: number
	readonly droppedRecords: number
	readonly duplicateCallbacks: number
	readonly coverage: "available" | "partial" | "unavailable"
	readonly admissions: number
	readonly protectedRefusals: number
	readonly noIntervention: number
	readonly ordinaryAllow: number
	readonly shadowKindCounts: Readonly<Record<string, number>>
	readonly shadowSourceCounts: Readonly<Record<string, number>>
	readonly reasonHistogram: Readonly<Record<string, number>>
	readonly cardPublication: ApprovalLearningObservation
	readonly cardSettlement: ApprovalLearningObservation
	readonly reformulationInterventions: ApprovalLearningObservation
	readonly commandOutcomes: ApprovalLearningObservation
	readonly dumpAvailability: ApprovalLearningObservation
}

const MAX_RECORDS = 512

const records: ApprovalLearningRecord[] = []
const seen = new Map<string, true>()
let droppedRecords = 0
let duplicateCallbacks = 0
let sequenceCounter = 0
let dumpObserved = false

function occurrenceKey(input: ApprovalLearningRecordInput): string {
	return `${input.sessionId}\u0000${input.toolCallId}\u0000${input.subjectDigest}`
}

/**
 * Record ONE occurrence at the Learn admission boundary. Idempotent for the
 * SAME occurrence: a duplicate callback never inflates the counts. Never
 * throws (observation must not change an outcome).
 */
export function recordApprovalLearningOccurrence(input: ApprovalLearningRecordInput): void {
	try {
		const key = occurrenceKey(input)
		if (seen.has(key)) {
			duplicateCallbacks += 1
			return
		}
		if (records.length >= MAX_RECORDS) {
			droppedRecords += 1
			return
		}
		sequenceCounter += 1
		seen.set(key, true)
		records.push({
			...input,
			refusalClasses: [...input.refusalClasses],
			occurrenceId: `approval-learning:${sequenceCounter}`,
			sequence: sequenceCounter,
			cardPublication: "UNKNOWN",
			cardSettlement: "UNKNOWN",
			receivingAdmission: "UNKNOWN",
			receivingPrepare: "UNKNOWN",
			receivingStart: "UNKNOWN",
			commandOutcome: "UNKNOWN",
		})
	} catch {
		/* observation must never change an outcome */
	}
}

/** Read API for the incumbent bundle export. */
export function getApprovalLearningTelemetryRecords(): readonly ApprovalLearningRecord[] {
	return records
}

/** Mark that the incident dump ran (so the terminal section can say so). */
export function markApprovalLearningDumpObserved(): void {
	dumpObserved = true
}

function bump(bucket: Record<string, number>, key: string): void {
	const safe = key.length > 0 ? key : "unknown"
	bucket[safe] = (bucket[safe] ?? 0) + 1
}

/** Bounded summary over the records of ONE scope (task isolation). */
export function buildApprovalLearningSummary(sessionId: string | null): ApprovalLearningSummary {
	const scoped = sessionId === null ? records : records.filter((record) => record.sessionId === sessionId)
	const shadowKindCounts: Record<string, number> = {}
	const shadowSourceCounts: Record<string, number> = {}
	const reasonHistogram: Record<string, number> = {}
	let admissions = 0
	let protectedRefusals = 0
	let noIntervention = 0
	let ordinaryAllow = 0
	for (const record of scoped) {
		bump(shadowKindCounts, record.shadowKind)
		bump(shadowSourceCounts, record.shadowSource)
		bump(reasonHistogram, record.reason)
		if (record.admitted) admissions += 1
		if (record.disposition === "protected") protectedRefusals += 1
		if (record.disposition === "no_intervention") noIntervention += 1
		if (record.disposition === "ordinary_allow") ordinaryAllow += 1
	}
	const coverage: ApprovalLearningSummary["coverage"] =
		scoped.length === 0 ? (droppedRecords > 0 ? "partial" : "unavailable") : droppedRecords > 0 ? "partial" : "available"
	return {
		scopeId: sessionId,
		totalRecords: scoped.length,
		droppedRecords,
		duplicateCallbacks,
		coverage,
		admissions,
		protectedRefusals,
		noIntervention,
		ordinaryAllow,
		shadowKindCounts,
		shadowSourceCounts,
		reasonHistogram,
		cardPublication: "UNKNOWN",
		cardSettlement: "UNKNOWN",
		reformulationInterventions: "UNKNOWN",
		commandOutcomes: "UNKNOWN",
		dumpAvailability: dumpObserved ? "OBSERVED" : "UNKNOWN",
	}
}

function countLine(label: string, counts: Readonly<Record<string, number>>): string {
	const entries = Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0]))
	if (entries.length === 0) return `- ${label}: none`
	return `- ${label}: ${entries.map(([key, value]) => `\`${key}\`=${value}`).join(", ")}`
}

/**
 * Render the bounded, privacy-safe host-generated Markdown section. It states
 * ONLY what was observed, and says UNKNOWN explicitly where this boundary does
 * not measure (card publication/settlement, receiving lifecycle, command
 * outcome). N shadow ASK is NOT N cards saved.
 */
export function renderApprovalLearningTelemetrySection(summary: ApprovalLearningSummary): string {
	const lines: string[] = []
	lines.push("---")
	lines.push(`**${APPROVAL_LEARNING_SECTION_HEADING}** (host-generated — not part of the model's report)`)
	lines.push(
		`- capture coverage: ${summary.coverage} — ${summary.totalRecords} distinct occurrence(s) recorded, ${summary.droppedRecords} dropped (bounded), ${summary.duplicateCallbacks} duplicate callback(s) deduplicated`,
	)
	lines.push(
		`- learn admissions: ${summary.admissions}; protected refusals: ${summary.protectedRefusals}; no-intervention: ${summary.noIntervention}; ordinary ALLOW: ${summary.ordinaryAllow}`,
	)
	lines.push(countLine("shadow kind", summary.shadowKindCounts))
	lines.push(countLine("shadow source", summary.shadowSourceCounts))
	lines.push(countLine("reason histogram", summary.reasonHistogram))
	lines.push(
		`- not measured at this boundary (UNKNOWN, not zero): card publication=${summary.cardPublication}, card settlement=${summary.cardSettlement}, reformulation interventions=${summary.reformulationInterventions}, command outcome=${summary.commandOutcomes}`,
	)
	lines.push(`- incident dump observed: ${summary.dumpAvailability}`)
	lines.push("- note: a shadow ASK count is NOT a count of approval cards saved; no human wait saving is claimed")
	return lines.join("\n")
}

/** The terminal-boundary cut: synchronous, pure, never throws. */
export function cutApprovalLearningTelemetryForSession(sessionId: string | undefined): ClineApprovalLearningReport | undefined {
	try {
		if (typeof sessionId !== "string" || sessionId.trim().length === 0) return undefined
		const summary = buildApprovalLearningSummary(sessionId)
		if (summary.totalRecords === 0 && summary.droppedRecords === 0) return undefined
		return {
			markdown: renderApprovalLearningTelemetrySection(summary),
			availability: summary.coverage,
			sessionId,
			totalRecords: summary.totalRecords,
			droppedRecords: summary.droppedRecords,
			admissions: summary.admissions,
			protectedRefusals: summary.protectedRefusals,
			coverage: summary.coverage,
		}
	} catch {
		return undefined
	}
}

/** Test seam only: reset the bounded store. */
export function resetApprovalLearningTelemetryForTests(): void {
	records.length = 0
	seen.clear()
	droppedRecords = 0
	duplicateCallbacks = 0
	sequenceCounter = 0
	dumpObserved = false
}
