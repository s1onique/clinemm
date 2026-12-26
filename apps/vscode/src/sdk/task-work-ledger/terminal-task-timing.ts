/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01 — the bounded, host-observable
 * TASK-timing projection carried by the terminal telemetry footer.
 *
 * WHAT THIS IS (and what it is NOT)
 * ---------------------------------
 * It projects the EXISTING authoritative OBS05 task-duration accounting
 * (`TaskDurationSnapshot`) plus the EXISTING host wall-clock anchors into one
 * small, persisted field on the terminal report. It constructs no timer, no
 * accumulator, no lifecycle authority and no second publication pipeline.
 *
 * It is deliberately TASK-scoped (task-lifetime), never per-run and never
 * per-obligation. Absolute timestamps (UTC ISO 8601) and accounted duration are
 * DIFFERENT quantities: the duration is NEVER derived from the difference of
 * the two wall-clock anchors (a wall clock can step backwards), it is the
 * OBS05 monotonic-interval accounting verbatim.
 *
 * CAPTURE ONCE, RENDER MANY
 * -------------------------
 * `captureTerminalTaskTiming` reads the injectable wall clock exactly ONCE at
 * the report boundary and hands an immutable observation to the PURE projector.
 * `renderTaskTimingFooterLines` renders from the projected value and never
 * reads a clock, so replay / reload / copy / export cannot re-sample time.
 *
 * FAIL CLOSED, NEVER ZERO
 * -----------------------
 * A malformed, inconsistent or absent observation yields explicit
 * unavailability for the affected component (`null` numbers, `null` anchors) —
 * it is never clamped, normalised or invented as zero.
 */

import type { ClineTerminalTaskTiming, TaskDurationSnapshot } from "@shared/ExtensionMessage"

/** A wall-clock reader returning milliseconds since the Unix epoch. */
export type TerminalTaskTimingWallClock = () => number

/** The largest millisecond value a `Date` can represent. */
const MAX_DATE_MS = 8_640_000_000_000_000

/**
 * The raw, already-captured observation the pure projector consumes.
 *
 * Every field is a value captured ONCE at the terminal-report boundary. The
 * projector never reads a clock or a tracker; it only validates and shapes.
 */
export interface TerminalTaskTimingObservation {
	/** The SUBJECT identity this observation is bound to. */
	readonly subjectTaskId: string
	/** Authoritative task-start wall anchor (ms since the epoch), or `undefined`. */
	readonly taskStartedAtMs: number | undefined
	/** Wall-clock reading at the report-capture boundary (ms), or `undefined`. */
	readonly reportCapturedAtMs: number | undefined
	/** The subject-bound OBS05 duration snapshot, or `undefined`. */
	readonly duration: TaskDurationSnapshot | undefined
}

/**
 * The subject-bound part of the observation, exactly as the read-only
 * tracker accessor supplies it. The capture-boundary wall clock is NOT part
 * of the source observation: `captureTerminalTaskTiming` reads it once and
 * composes the full `TerminalTaskTimingObservation` from the two halves.
 */
export interface TerminalTaskTimingSourceObservation {
	readonly subjectTaskId: string
	readonly taskStartedAtMs: number | undefined
	readonly duration: TaskDurationSnapshot | undefined
}

/** The validated, internally-consistent duration decomposition. */
interface ValidatedDuration {
	readonly elapsedMs: number
	readonly activeMs: number
	readonly waitingMs: number
	readonly unknownMs: number
	readonly coverage: "complete" | "partial"
}

function isNonNegativeSafeInteger(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value) && Number.isSafeInteger(value) && value >= 0
}

/**
 * Serialize a millisecond anchor as canonical UTC ISO 8601 (millisecond
 * precision, trailing `Z`), or `null` when the value is not a usable anchor.
 * Locale-independent: `Date.prototype.toISOString` is always UTC.
 */
export function toCanonicalUtcIso(milliseconds: number | undefined): string | null {
	if (typeof milliseconds !== "number" || !Number.isFinite(milliseconds)) return null
	if (!Number.isSafeInteger(milliseconds)) return null
	if (milliseconds < 0 || milliseconds > MAX_DATE_MS) return null
	try {
		const iso = new Date(milliseconds).toISOString()
		return typeof iso === "string" && iso.length > 0 ? iso : null
	} catch {
		return null
	}
}

function safeAnchor(milliseconds: number | undefined): string | null {
	try {
		return toCanonicalUtcIso(milliseconds)
	} catch {
		return null
	}
}

/**
 * Validate an OBS05 duration snapshot. Returns the exact observed totals when
 * the snapshot is internally consistent and bound to the SAME subject, or
 * `null` when malformed / inconsistent / mis-attributed. Never clamps and never
 * invents zeros.
 */
function validateDuration(duration: TaskDurationSnapshot | undefined, subjectTaskId: string | null): ValidatedDuration | null {
	if (duration === undefined || duration === null || typeof duration !== "object") return null
	try {
		const { taskId, elapsedMs, activeMs, waitingMs, unknownMs, coverage } = duration
		// SUBJECT IDENTITY: a snapshot bound to a different subject is REJECTED.
		if (typeof taskId !== "string" || subjectTaskId === null || taskId !== subjectTaskId) return null
		if (
			!isNonNegativeSafeInteger(elapsedMs) ||
			!isNonNegativeSafeInteger(activeMs) ||
			!isNonNegativeSafeInteger(waitingMs) ||
			!isNonNegativeSafeInteger(unknownMs)
		) {
			return null
		}
		// CONSERVATION: elapsed MUST equal the exact decomposition. A snapshot
		// that does not conserve is inconsistent → fail closed.
		if (activeMs + waitingMs + unknownMs !== elapsedMs) return null
		if (coverage !== "complete" && coverage !== "partial") return null
		return { elapsedMs, activeMs, waitingMs, unknownMs, coverage }
	} catch {
		// A throwing getter is a non-answer, not a valid measurement.
		return null
	}
}

/**
 * The PURE projector. Shapes an immutable observation into the persisted
 * `taskTiming` field. Never reads a clock, never throws.
 */
export function projectTerminalTaskTiming(observation: TerminalTaskTimingObservation): ClineTerminalTaskTiming {
	let subjectTaskId: string | null = null
	try {
		const raw = observation.subjectTaskId
		if (typeof raw === "string" && raw.trim().length > 0) subjectTaskId = raw.trim()
	} catch {
		subjectTaskId = null
	}
	const taskStartedAt = safeAnchor(observation.taskStartedAtMs)
	const reportCapturedAt = safeAnchor(observation.reportCapturedAtMs)
	let duration: ValidatedDuration | null = null
	try {
		duration = validateDuration(observation.duration, subjectTaskId)
	} catch {
		duration = null
	}
	if (duration === null) {
		return {
			scope: "task",
			taskId: subjectTaskId,
			taskStartedAt,
			reportCapturedAt,
			durationAvailability: "unavailable",
			duration: null,
		}
	}
	return {
		scope: "task",
		taskId: subjectTaskId,
		taskStartedAt,
		reportCapturedAt,
		durationAvailability: duration.coverage === "complete" ? "available" : "partial",
		duration,
	}
}

/**
 * The explicit-unavailability timing for a subject whose observation could not
 * be established. It reads NO clock, so it is deterministic and never
 * fabricates an anchor or a zero duration.
 */
export function buildUnavailableTaskTiming(subjectTaskId: string): ClineTerminalTaskTiming {
	return projectTerminalTaskTiming({
		subjectTaskId,
		taskStartedAtMs: undefined,
		reportCapturedAtMs: undefined,
		duration: undefined,
	})
}

export interface CaptureTerminalTaskTimingInput {
	/** The subject task/session identity the report is captured for. */
	readonly subjectTaskId: string
	/** Injectable wall clock — read EXACTLY ONCE at the capture boundary. */
	readonly wallClock: TerminalTaskTimingWallClock
	/**
	 * Subject-checked read of the authoritative observation. MUST return
	 * `undefined` when the tracker is bound to a different subject (stale /
	 * mismatched identity) rather than borrowing another subject's snapshot.
	 */
	readonly readObservation: (subjectTaskId: string) => TerminalTaskTimingSourceObservation | undefined
}

/**
 * Capture ONE immutable task-timing observation at the terminal-report
 * boundary. The wall clock is read exactly once; a throwing clock or reader
 * degrades the affected component to explicit unavailability without throwing.
 */
export function captureTerminalTaskTiming(input: CaptureTerminalTaskTimingInput): ClineTerminalTaskTiming {
	let reportCapturedAtMs: number | undefined
	try {
		const now = input.wallClock()
		if (isNonNegativeSafeInteger(now)) reportCapturedAtMs = now
	} catch {
		reportCapturedAtMs = undefined
	}
	let observation: TerminalTaskTimingSourceObservation | undefined
	try {
		observation = input.readObservation(input.subjectTaskId)
	} catch {
		observation = undefined
	}
	return projectTerminalTaskTiming({
		subjectTaskId: input.subjectTaskId,
		taskStartedAtMs: observation?.taskStartedAtMs,
		reportCapturedAtMs,
		duration: observation?.duration,
	})
}

/**
 * Deterministic, locale-independent rendering of a millisecond duration.
 *
 * The rendering is EXACT (it never rounds away milliseconds): the hour /
 * minute / second / millisecond parts are the floor decomposition of the exact
 * integer, so the displayed parts always sum to the displayed total.
 */
export function formatAccountedDuration(milliseconds: number): string {
	if (!Number.isSafeInteger(milliseconds) || milliseconds < 0) return "unavailable"
	const hours = Math.floor(milliseconds / 3_600_000)
	const minutes = Math.floor((milliseconds % 3_600_000) / 60_000)
	const seconds = Math.floor((milliseconds % 60_000) / 1000)
	const millis = milliseconds % 1000
	const parts: string[] = []
	if (hours > 0) parts.push(`${hours}h`)
	if (hours > 0 || minutes > 0) parts.push(`${minutes}m`)
	if (hours > 0 || minutes > 0 || seconds > 0 || millis === 0) parts.push(`${seconds}s`)
	if (millis > 0) parts.push(`${millis}ms`)
	return parts.join(" ")
}

/**
 * Render the task-timing block of the footer. Pure: reads no clock.
 *
 * Unavailability is stated EXPLICITLY for each missing component — it is never
 * rendered as an empty value and never as zero.
 */
export function renderTaskTimingFooterLines(timing: ClineTerminalTaskTiming): string[] {
	const lines: string[] = []
	lines.push(`- task started: ${timing.taskStartedAt ?? "unavailable"}`)
	lines.push(`- report captured: ${timing.reportCapturedAt ?? "unavailable"}`)
	const duration = timing.duration
	if (duration === null) {
		lines.push(
			"- accounted task duration: unavailable — no authoritative duration observation was established for this task; this is NOT zero",
		)
		lines.push("- duration coverage: unavailable")
		return lines
	}
	lines.push(
		`- accounted task duration: ${formatAccountedDuration(duration.elapsedMs)}` +
			` — active ${formatAccountedDuration(duration.activeMs)} / human waiting ${formatAccountedDuration(duration.waitingMs)} / unclassified ${formatAccountedDuration(duration.unknownMs)}`,
	)
	lines.push(`- duration coverage: ${duration.coverage}`)
	return lines
}
