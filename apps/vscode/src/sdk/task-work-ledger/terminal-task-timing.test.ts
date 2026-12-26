/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01 — W2 adversarial witnesses for
 * the bounded TASK-timing projector / capture / deterministic renderer.
 *
 * These exercise the ACT-owned pure module directly with controlled
 * observations (REAL_PRODUCTION_CODE + SYNTHETIC observation). They are the
 * negative-boundary discriminators: missing is NEVER zero, malformed is NEVER
 * clamped, a throwing clock/reader degrades only the affected component, and a
 * wall-clock step never changes the accounted duration.
 */

import type { TaskDurationSnapshot } from "@shared/ExtensionMessage"
import { describe, expect, it } from "vitest"
import {
	buildUnavailableTaskTiming,
	captureTerminalTaskTiming,
	formatAccountedDuration,
	projectTerminalTaskTiming,
	renderTaskTimingFooterLines,
	toCanonicalUtcIso,
} from "./terminal-task-timing"

const SUBJECT = "SUBJECT-TASK-A"
const START_MS = 1_800_000_000_000

function snapshot(overrides: Partial<TaskDurationSnapshot> = {}): TaskDurationSnapshot {
	return {
		taskId: SUBJECT,
		elapsedMs: 16_000,
		activeMs: 11_000,
		waitingMs: 5_000,
		unknownMs: 0,
		phase: "terminal",
		coverage: "complete",
		...overrides,
	}
}

describe("formatAccountedDuration — deterministic exact decomposition (D01/D09)", () => {
	it("renders the exact floor decomposition and never rounds milliseconds away", () => {
		expect(formatAccountedDuration(16_000)).toBe("16s")
		expect(formatAccountedDuration(61_000)).toBe("1m 1s")
		expect(formatAccountedDuration(3_661_001)).toBe("1h 1m 1s 1ms")
		expect(formatAccountedDuration(1_000)).toBe("1s")
		expect(formatAccountedDuration(1)).toBe("1ms")
		expect(formatAccountedDuration(0)).toBe("0s")
	})

	it("is deterministic and locale-independent for identical input", () => {
		const a = formatAccountedDuration(7_777_777)
		const b = formatAccountedDuration(7_777_777)
		expect(a).toBe(b)
		expect(a).toBe("2h 9m 37s 777ms")
	})

	it("renders malformed input as explicit unavailable, never as zero", () => {
		expect(formatAccountedDuration(-1)).toBe("unavailable")
		expect(formatAccountedDuration(Number.NaN)).toBe("unavailable")
		expect(formatAccountedDuration(Number.POSITIVE_INFINITY)).toBe("unavailable")
		expect(formatAccountedDuration(Number.MAX_SAFE_INTEGER + 2)).toBe("unavailable")
	})
})

describe("toCanonicalUtcIso — canonical UTC anchors (T1)", () => {
	it("serializes millisecond precision with a trailing Z", () => {
		expect(toCanonicalUtcIso(START_MS)).toBe("2027-01-15T08:00:00.000Z")
		expect(toCanonicalUtcIso(START_MS + 1)).toBe("2027-01-15T08:00:00.001Z")
	})

	it("returns null for a non-usable anchor instead of a fabricated timestamp", () => {
		expect(toCanonicalUtcIso(undefined)).toBeNull()
		expect(toCanonicalUtcIso(Number.NaN)).toBeNull()
		expect(toCanonicalUtcIso(-1)).toBeNull()
		expect(toCanonicalUtcIso(1.5)).toBeNull()
		expect(toCanonicalUtcIso(Number.MAX_SAFE_INTEGER)).toBeNull()
	})
})

describe("projectTerminalTaskTiming — OBS05 invariants (T2)", () => {
	it("projects the exact valid decomposition with complete coverage (D01)", () => {
		const timing = projectTerminalTaskTiming({
			subjectTaskId: SUBJECT,
			taskStartedAtMs: START_MS,
			reportCapturedAtMs: START_MS + 20_000,
			duration: snapshot(),
		})
		expect(timing).toEqual({
			scope: "task",
			taskId: SUBJECT,
			taskStartedAt: "2027-01-15T08:00:00.000Z",
			reportCapturedAt: "2027-01-15T08:00:20.000Z",
			durationAvailability: "available",
			duration: { elapsedMs: 16_000, activeMs: 11_000, waitingMs: 5_000, unknownMs: 0, coverage: "complete" },
		})
	})

	it("preserves a PARTIAL observation verbatim and labels it partial (D07)", () => {
		const timing = projectTerminalTaskTiming({
			subjectTaskId: SUBJECT,
			taskStartedAtMs: START_MS,
			reportCapturedAtMs: START_MS,
			duration: snapshot({ elapsedMs: 9_000, activeMs: 0, waitingMs: 0, unknownMs: 9_000, coverage: "partial" }),
		})
		expect(timing.durationAvailability).toBe("partial")
		expect(timing.duration).toEqual({
			elapsedMs: 9_000,
			activeMs: 0,
			waitingMs: 0,
			unknownMs: 9_000,
			coverage: "partial",
		})
	})

	it("keeps a legitimate measured ZERO distinct from missing (D07)", () => {
		const zero = projectTerminalTaskTiming({
			subjectTaskId: SUBJECT,
			taskStartedAtMs: START_MS,
			reportCapturedAtMs: START_MS,
			duration: snapshot({ elapsedMs: 0, activeMs: 0, waitingMs: 0, unknownMs: 0 }),
		})
		const missing = projectTerminalTaskTiming({
			subjectTaskId: SUBJECT,
			taskStartedAtMs: START_MS,
			reportCapturedAtMs: START_MS,
			duration: undefined,
		})
		expect(zero.duration).not.toBeNull()
		expect(zero.duration!.elapsedMs).toBe(0)
		expect(zero.durationAvailability).toBe("available")
		expect(missing.duration).toBeNull()
		expect(missing.durationAvailability).toBe("unavailable")
	})

	it("rejects every malformed / inconsistent observation instead of clamping (D08)", () => {
		const cases: TaskDurationSnapshot[] = [
			snapshot({ elapsedMs: -1, activeMs: -1, waitingMs: 0, unknownMs: 0 }),
			snapshot({ elapsedMs: Number.NaN }),
			snapshot({ activeMs: Number.POSITIVE_INFINITY }),
			snapshot({ elapsedMs: Number.MAX_SAFE_INTEGER + 4 }),
			// inconsistent decomposition: 10 + 5 !== 16
			snapshot({ elapsedMs: 16_000, activeMs: 10_000, waitingMs: 5_000, unknownMs: 0 }),
			// mis-attributed subject
			snapshot({ taskId: "SUBJECT-TASK-B" }),
		]
		for (const bad of cases) {
			const timing = projectTerminalTaskTiming({
				subjectTaskId: SUBJECT,
				taskStartedAtMs: START_MS,
				reportCapturedAtMs: START_MS,
				duration: bad,
			})
			expect(timing.duration).toBeNull()
			expect(timing.durationAvailability).toBe("unavailable")
			// the VALID independent anchors survive the rejected duration
			expect(timing.taskStartedAt).toBe("2027-01-15T08:00:00.000Z")
		}
	})

	it("reads no clock and keeps unavailable anchors explicit (buildUnavailableTaskTiming)", () => {
		const timing = buildUnavailableTaskTiming(SUBJECT)
		expect(timing).toEqual({
			scope: "task",
			taskId: SUBJECT,
			taskStartedAt: null,
			reportCapturedAt: null,
			durationAvailability: "unavailable",
			duration: null,
		})
		const lines = renderTaskTimingFooterLines(timing)
		expect(lines).toContain("- task started: unavailable")
		expect(lines).toContain("- report captured: unavailable")
		expect(lines).toContain("- duration coverage: unavailable")
	})
})

describe("captureTerminalTaskTiming — capture once, fail closed (T1/T5)", () => {
	it("reads the wall clock exactly once at the boundary", () => {
		let reads = 0
		const timing = captureTerminalTaskTiming({
			subjectTaskId: SUBJECT,
			wallClock: () => {
				reads += 1
				return START_MS + 30_000
			},
			readObservation: () => ({ subjectTaskId: SUBJECT, taskStartedAtMs: START_MS, duration: snapshot() }),
		})
		expect(reads).toBe(1)
		expect(timing.reportCapturedAt).toBe("2027-01-15T08:00:30.000Z")
		expect(timing.durationAvailability).toBe("available")
	})

	it("degrades only the anchor when the wall clock throws (D08)", () => {
		const timing = captureTerminalTaskTiming({
			subjectTaskId: SUBJECT,
			wallClock: () => {
				throw new Error("clock unavailable")
			},
			readObservation: () => ({ subjectTaskId: SUBJECT, taskStartedAtMs: START_MS, duration: snapshot() }),
		})
		expect(timing.reportCapturedAt).toBeNull()
		expect(timing.taskStartedAt).toBe("2027-01-15T08:00:00.000Z")
		expect(timing.durationAvailability).toBe("available")
		expect(timing.duration!.elapsedMs).toBe(16_000)
	})

	it("degrades only the duration when the reader throws (D08)", () => {
		const timing = captureTerminalTaskTiming({
			subjectTaskId: SUBJECT,
			wallClock: () => START_MS + 5_000,
			readObservation: () => {
				throw new Error("reader unavailable")
			},
		})
		expect(timing.duration).toBeNull()
		expect(timing.durationAvailability).toBe("unavailable")
		expect(timing.reportCapturedAt).toBe("2027-01-15T08:00:05.000Z")
		expect(timing.taskStartedAt).toBeNull()
	})

	it("reports explicit unavailability for a STALE/MISMATCHED subject (D06)", () => {
		const timing = captureTerminalTaskTiming({
			subjectTaskId: SUBJECT,
			wallClock: () => START_MS + 5_000,
			// the tracker is bound to a DIFFERENT task -> read yields undefined
			readObservation: () => undefined,
		})
		expect(timing.duration).toBeNull()
		expect(timing.durationAvailability).toBe("unavailable")
		expect(timing.taskStartedAt).toBeNull()
		expect(timing.taskId).toBe(SUBJECT)
	})

	it("preserves truthful nonmonotone UTC anchors and leaves OBS05 duration unchanged (D09)", () => {
		// wall clock stepped BACKWARD past the task-start anchor
		const timing = captureTerminalTaskTiming({
			subjectTaskId: SUBJECT,
			wallClock: () => START_MS - 3_600_000,
			readObservation: () => ({ subjectTaskId: SUBJECT, taskStartedAtMs: START_MS, duration: snapshot() }),
		})
		expect(timing.reportCapturedAt).toBe("2027-01-15T07:00:00.000Z")
		expect(timing.taskStartedAt).toBe("2027-01-15T08:00:00.000Z")
		// the duration is the OBS05 accounting — NOT the anchor difference
		expect(timing.duration).toEqual({
			elapsedMs: 16_000,
			activeMs: 11_000,
			waitingMs: 5_000,
			unknownMs: 0,
			coverage: "complete",
		})
	})
})

describe("renderTaskTimingFooterLines — bounded deterministic lines (T4)", () => {
	it("renders the exact compact split and coverage", () => {
		const timing = projectTerminalTaskTiming({
			subjectTaskId: SUBJECT,
			taskStartedAtMs: START_MS,
			reportCapturedAtMs: START_MS + 20_000,
			duration: snapshot({ elapsedMs: 16_000, activeMs: 11_000, waitingMs: 5_000, unknownMs: 0 }),
		})
		expect(renderTaskTimingFooterLines(timing)).toEqual([
			"- task started: 2027-01-15T08:00:00.000Z",
			"- report captured: 2027-01-15T08:00:20.000Z",
			"- accounted task duration: 16s — active 11s / human waiting 5s / unclassified 0s",
			"- duration coverage: complete",
		])
	})
})
