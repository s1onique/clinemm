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
 * The INCUMBENT canonical subject identity: a non-empty trimmed string, or
 * `null` when the value cannot name a subject at all.
 *
 * Trimming only removes SURROUNDING whitespace — it never folds case, never
 * shortens an identifier and never otherwise erases a real identity
 * distinction. Every identity comparison in this module uses this single
 * canonical form (ACT-…-C1: canonical and exact).
 */
function canonicalSubjectIdentity(value: unknown): string | null {
	if (typeof value !== "string") return null
	const trimmed = value.trim()
	return trimmed.length > 0 ? trimmed : null
}

/**
 * ACT-…-C1 (R1): an observation is ATTRIBUTABLE to the requested subject only
 * when the observation itself DECLARES that same canonical subject.
 *
 * The declared `subjectTaskId` is the observation's provenance claim. When it is
 * absent, malformed, unreadable or DIFFERENT from the requested subject the
 * observation is a non-answer for this report: neither its task-start anchor nor
 * its duration may be attributed to the requested subject. A nested duration
 * that names the requested subject cannot authenticate an observation that does
 * not (the nested identity is not authority over the outer one).
 */
function observationIsBoundToSubject(
	observation: TerminalTaskTimingSourceObservation | undefined,
	subjectTaskId: string,
): boolean {
	try {
		if (observation === undefined || observation === null || typeof observation !== "object") return false
		const requested = canonicalSubjectIdentity(subjectTaskId)
		if (requested === null) return false
		return canonicalSubjectIdentity(observation.subjectTaskId) === requested
	} catch {
		// A throwing getter is a non-answer, not a provenance claim.
		return false
	}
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
 * Validate the FIELDS of a duration decomposition: every total is a finite,
 * non-negative safe integer, the decomposition conserves `elapsedMs` EXACTLY and
 * the coverage label is one of the two OBS05 values. Returns the exact observed
 * totals or `null`. Never clamps, never rounds and never invents zeros.
 *
 * FACTORED (ACT-…-C2) so the OBS05 snapshot check and the RECEIVING-boundary
 * check of a received `ClineTerminalTaskTimingDuration` share this ONE primitive
 * instead of drifting into two duration authorities.
 */
function validateDurationFields(raw: unknown): ValidatedDuration | null {
	if (raw === undefined || raw === null || typeof raw !== "object") return null
	try {
		const { elapsedMs, activeMs, waitingMs, unknownMs, coverage } = raw as {
			elapsedMs?: unknown
			activeMs?: unknown
			waitingMs?: unknown
			unknownMs?: unknown
			coverage?: unknown
		}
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
 * Validate an OBS05 duration snapshot. Returns the exact observed totals when
 * the snapshot is internally consistent and bound to the SAME subject, or
 * `null` when malformed / inconsistent / mis-attributed. Never clamps and never
 * invents zeros.
 */
function validateDuration(duration: TaskDurationSnapshot | undefined, subjectTaskId: string | null): ValidatedDuration | null {
	if (duration === undefined || duration === null || typeof duration !== "object") return null
	let taskId: unknown
	try {
		taskId = duration.taskId
	} catch {
		// A throwing getter is a non-answer, not a valid measurement.
		return null
	}
	// SUBJECT IDENTITY: a snapshot bound to a different subject is REJECTED.
	if (typeof taskId !== "string" || subjectTaskId === null || taskId !== subjectTaskId) return null
	return validateDurationFields(duration)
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

/**
 * ACT-…-C2 (F05/R3): a GENUINE canonical UTC ISO 8601 anchor, or `null`.
 *
 * The receiving boundary accepts a reported anchor ONLY when it round-trips
 * EXACTLY through the incumbent canonical serializer (`toCanonicalUtcIso`) — no
 * invented anchor, no wall resampling, no locale transformation, no inferred
 * chronology. An unreadable or non-canonical anchor is unavailable for THAT
 * component and never suppresses an independently valid one.
 */
function admittedAnchor(value: unknown): string | null {
	if (typeof value !== "string") return null
	try {
		const milliseconds = Date.parse(value)
		if (!Number.isSafeInteger(milliseconds)) return null
		return toCanonicalUtcIso(milliseconds) === value ? value : null
	} catch {
		return null
	}
}

/**
 * Read ONE field of a RECEIVED value without trusting it.
 *
 * A throwing getter (or a proxy that refuses the read) is an unreadable
 * COMPONENT, never an exception escaping into report rendering or publication.
 * Each field is read AT MOST ONCE here, so a hostile accessor cannot make the
 * metadata and the rendered Markdown disagree.
 */
function readReceivedField(received: object, field: string): { readonly readable: boolean; readonly value: unknown } {
	try {
		return { readable: true, value: (received as Record<string, unknown>)[field] }
	} catch {
		return { readable: false, value: undefined }
	}
}

/**
 * Validate a RECEIVED duration claim (availability + numeric snapshot).
 *
 * Fail-closed rules, none of which clamp, coerce, round or fabricate a zero:
 *   - `unavailable` carries NO numbers (canonical explicit unavailability);
 *   - `available` / `partial` require a snapshot that conserves exactly;
 *   - the snapshot's coverage must correspond EXACTLY to the claimed
 *     availability (`complete` ⇔ `available`, `partial` ⇔ `partial`);
 *   - anything else (missing, throwing, contradictory, unknown) is unavailable.
 */
function admittedReceivedDuration(
	availabilityRead: { readonly readable: boolean; readonly value: unknown },
	durationRead: { readonly readable: boolean; readonly value: unknown },
): { readonly durationAvailability: "available" | "partial" | "unavailable"; readonly duration: ValidatedDuration | null } {
	const unavailable = { durationAvailability: "unavailable" as const, duration: null }
	if (!availabilityRead.readable || !durationRead.readable) return unavailable
	const availability = availabilityRead.value
	if (availability !== "available" && availability !== "partial") return unavailable
	const validated = validateDurationFields(durationRead.value)
	if (validated === null) return unavailable
	if (availability === "available") {
		return validated.coverage === "complete" ? { durationAvailability: "available", duration: validated } : unavailable
	}
	return validated.coverage === "partial" ? { durationAvailability: "partial", duration: validated } : unavailable
}

/**
 * ACT-…-C2 (F05/R3): admit ONE received timing value for an ALREADY ESTABLISHED
 * canonical subject, returning a FRESHLY BUILT timing from checked primitives.
 *
 * The returned value is the one that is both persisted as metadata and rendered
 * into the Markdown, so the two can never disagree, a later mutation of the
 * caller's object cannot reach the report, and a throwing accessor cannot break
 * rendering. Identity/scope admission is all-or-nothing; the two anchors and the
 * duration are then validated INDEPENDENTLY, so a malformed duration never
 * discards a valid anchor and vice versa.
 */
function admitReceivedTaskTimingForSubject(canonicalSubject: string | null, received: unknown): ClineTerminalTaskTiming {
	const reject = buildUnavailableTaskTiming(canonicalSubject ?? "")
	if (canonicalSubject === null) return reject
	if (received === undefined || received === null || typeof received !== "object") return reject
	const scope = readReceivedField(received, "scope")
	if (!scope.readable || scope.value !== "task") return reject
	const declared = readReceivedField(received, "taskId")
	if (!declared.readable || canonicalSubjectIdentity(declared.value) !== canonicalSubject) return reject
	const started = readReceivedField(received, "taskStartedAt")
	const captured = readReceivedField(received, "reportCapturedAt")
	const admittedDuration = admittedReceivedDuration(
		readReceivedField(received, "durationAvailability"),
		readReceivedField(received, "duration"),
	)
	return {
		scope: "task",
		taskId: canonicalSubject,
		taskStartedAt: started.readable ? admittedAnchor(started.value) : null,
		reportCapturedAt: captured.readable ? admittedAnchor(captured.value) : null,
		durationAvailability: admittedDuration.durationAvailability,
		duration: admittedDuration.duration,
	}
}

/**
 * ACT-…-C1 (R2) + ACT-…-C2 (F05/R3): SUBJECT CONSERVATION **and** VALUE
 * VALIDATION at a RECEIVING seam.
 *
 * A resolver that receives an optional captured timing for a report subject must
 * not trust a typed value merely because TypeScript accepted it. The caller's
 * value is admitted ONLY when it declares the SAME canonical subject the report
 * is for, and only its CHECKED components reach the report; anything absent,
 * mismatched, malformed, inconsistent or unreadable degrades to explicit
 * unavailability (which reads no clock and fabricates no anchor or zero). The
 * Ledger projection and runtime outcome are never affected.
 */
export function bindTaskTimingToSubject(
	subjectTaskId: string,
	taskTiming: ClineTerminalTaskTiming | undefined,
): ClineTerminalTaskTiming {
	return admitReceivedTaskTimingForSubject(canonicalSubjectIdentity(subjectTaskId), taskTiming)
}

/**
 * ACT-…-C2 (F05/R3): VALUE VALIDATION for a received timing whose subject is
 * established by the value's OWN declared identity.
 *
 * Used by the report builder, which has no external subject parameter: the
 * builder re-admits whatever it was handed, so a caller that bypassed the
 * subject binder still cannot push malformed numbers into a published report or
 * make rendering throw. It never widens attribution — the declared identity is
 * still the only subject the components may belong to.
 */
export function admitReceivedTaskTiming(received: unknown): ClineTerminalTaskTiming {
	if (received === undefined || received === null || typeof received !== "object") return buildUnavailableTaskTiming("")
	const scope = readReceivedField(received, "scope")
	const declared = readReceivedField(received, "taskId")
	const subject = declared.readable ? canonicalSubjectIdentity(declared.value) : null
	if (!scope.readable || scope.value !== "task") return buildUnavailableTaskTiming(subject ?? "")
	return admitReceivedTaskTimingForSubject(subject, received)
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
 * The structurally-required surface of the incumbent task-telemetry tracker.
 *
 * Only the READ-ONLY, SUBJECT-CHECKED accessor is used — never `get()`, which
 * would mint a header publication identity as a side effect.
 */
export interface TerminalTaskTimingTrackerReader {
	captureTaskTimingForSubject(subjectTaskId: string): TerminalTaskTimingSourceObservation | undefined
}

/**
 * ACT-…-C1 (W2): THE ONE shared production composition of read-only,
 * subject-bound task-timing capture.
 *
 * `SdkController`'s terminal-publication capture AND the real-seam witnesses
 * both call THIS function, so a witness cannot "recompose" the timing with
 * test-side logic: the tracker's subject-checked accessor is fed into
 * `captureTerminalTaskTiming`, which reads the wall clock ONCE and hands the
 * immutable observation to the PURE projector. No timing arithmetic, anchor
 * construction or availability decision exists in a caller.
 *
 * A missing tracker is an absent source (the caller's own failure policy
 * applies); a mismatched subject, an absent observation, a throwing reader or a
 * throwing clock all degrade INSIDE the composition — never fabricated.
 */
export function captureTerminalTaskTimingForTracker(
	tracker: TerminalTaskTimingTrackerReader | undefined,
	subjectTaskId: string,
	wallClock: TerminalTaskTimingWallClock,
): ClineTerminalTaskTiming | undefined {
	if (tracker === undefined || tracker === null || typeof tracker !== "object") return undefined
	return captureTerminalTaskTiming({
		subjectTaskId,
		wallClock,
		readObservation: (subject) => tracker.captureTaskTimingForSubject(subject),
	})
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
	// ACT-…-C1 (R1): SUBJECT BINDING. The read-only observation contributes
	// ONLY when it declares the requested canonical subject. A foreign
	// observation (stale / other task) contributes NO component at all — not
	// the task-start anchor and not the duration. The report keeps its own
	// subject identity and its independently sampled report-capture anchor,
	// both of which were NOT derived from the observation.
	const bound = observationIsBoundToSubject(observation, input.subjectTaskId)
	return projectTerminalTaskTiming({
		subjectTaskId: input.subjectTaskId,
		taskStartedAtMs: bound ? observation?.taskStartedAtMs : undefined,
		reportCapturedAtMs,
		duration: bound ? observation?.duration : undefined,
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
