/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C2 — F05 receiving-boundary
 * validation regressions (R3a conservation, R3b shape/isolation, D08 isolation).
 *
 * Every witness drives the ACTUAL production receiving seam with an
 * INTENTIONALLY MALFORMED received value — the subject binder, the report
 * builder/renderer, the resolver and the terminal publisher are never mocked.
 * The authentic Ledger binding and the real publication seam are the same ones
 * C1 used (`terminal-telemetry-resolver-subject-conservation.c1.test.ts`,
 * `terminal-telemetry-task-duration.integration.test.ts`).
 *
 * SYNTHETIC adverse input + REAL_PRODUCTION_CODE. Not LIVE.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage, ClineTerminalTaskTiming, ClineTerminalTelemetryReport } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import {
	disposeTaskWorkLedgerBinding,
	openTaskWorkLedgerBinding,
	resolveTerminalTelemetryReportForSession,
} from "../task-work-ledger/session-host"
import { bindTaskTimingToSubject } from "../task-work-ledger/terminal-task-timing"
import {
	buildTerminalTelemetryReport,
	TWL_TERMINAL_TELEMETRY_FOOTER_HEADING,
} from "../task-work-ledger/terminal-telemetry-report"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const SESSION_ID = "SESSION-C2-R3-RECEIVING-A"
const TASK_ID = "TASK-C2-R3-RECEIVING-A"
const STARTED_AT = "2027-01-15T08:00:00.000Z"
const CAPTURED_AT = "2027-01-15T08:00:20.000Z"
const MODEL_AUTHORED_REPORT = "Bounded receiving-boundary validation.\n\n- minimal\n- additive"

let sessionsDir = ""

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "c2-r3-receiving-"))
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION_ID)
	rmSync(sessionsDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

async function openBinding() {
	const reportPath = join(sessionsDir, "report.md")
	writeFileSync(reportPath, "| R1 | ok |\n")
	const binding = await openTaskWorkLedgerBinding({
		enabled: true,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		objective: "receiving-boundary validation",
		completionCondition: `exists:${reportPath}`,
		sessionsDir,
		workspaceRoots: [sessionsDir],
	})
	expect(binding).not.toBeNull()
	if (binding === null) throw new Error("ledger binding did not open")
	return binding
}

function requireReport(report: ClineTerminalTelemetryReport | undefined): ClineTerminalTelemetryReport {
	expect(report).toBeDefined()
	if (report === undefined) throw new Error("resolver returned no report")
	return report
}

/** A genuinely valid, same-subject complete observation (positive control). */
const VALID_TIMING: ClineTerminalTaskTiming = {
	scope: "task",
	taskId: SESSION_ID,
	taskStartedAt: STARTED_AT,
	reportCapturedAt: CAPTURED_AT,
	durationAvailability: "available",
	duration: { elapsedMs: 16_000, activeMs: 11_000, waitingMs: 5_000, unknownMs: 0, coverage: "complete" },
}

/** R3a: same subject, typed shape, but elapsed 1 !== 2 + 0 + 0. */
const NONCONSERVING_TIMING = {
	scope: "task",
	taskId: SESSION_ID,
	taskStartedAt: STARTED_AT,
	reportCapturedAt: CAPTURED_AT,
	durationAvailability: "available",
	duration: { elapsedMs: 1, activeMs: 2, waitingMs: 0, unknownMs: 0, coverage: "complete" },
} as unknown as ClineTerminalTaskTiming

/** R3b: same subject, claimed available, duration field MISSING. */
const MISSING_DURATION_TIMING = {
	scope: "task",
	taskId: SESSION_ID,
	taskStartedAt: STARTED_AT,
	reportCapturedAt: CAPTURED_AT,
	durationAvailability: "available",
} as unknown as ClineTerminalTaskTiming

function ledgerPortion(markdown: string): string {
	return markdown.split("\n- task started:")[0]
}

describe("C2 F05/R3a — receiving-boundary duration conservation", () => {
	it("rejects a same-subject NONCONSERVING duration at the binder (direct discriminator)", () => {
		const bound = bindTaskTimingToSubject(SESSION_ID, NONCONSERVING_TIMING)
		expect(bound.taskId).toBe(SESSION_ID)
		expect(bound.duration).toBeNull()
		expect(bound.durationAvailability).toBe("unavailable")

		const report = buildTerminalTelemetryReport({ kind: "unavailable", reason: "test" }, "failed", bound)
		expect(report?.taskTiming?.duration).toBeNull()
		expect(report?.markdown).not.toContain("accounted task duration: 1ms")
		expect(report?.markdown).not.toContain("active 2ms")
		expect(report?.markdown).toContain("- duration coverage: unavailable")
	})

	it("rejects every non-conserving / malformed / contradictory received duration", () => {
		const cases: ClineTerminalTaskTiming[] = [
			NONCONSERVING_TIMING,
			{ ...VALID_TIMING, duration: { ...VALID_TIMING.duration!, activeMs: -1, waitingMs: 6_001 } },
			{ ...VALID_TIMING, duration: { ...VALID_TIMING.duration!, elapsedMs: Number.NaN } },
			{ ...VALID_TIMING, duration: { ...VALID_TIMING.duration!, activeMs: Number.POSITIVE_INFINITY } },
			{ ...VALID_TIMING, duration: { ...VALID_TIMING.duration!, elapsedMs: 1.5 } },
			{ ...VALID_TIMING, duration: { ...VALID_TIMING.duration!, elapsedMs: Number.MAX_SAFE_INTEGER + 4 } },
			// coverage / availability contradiction in BOTH directions
			{ ...VALID_TIMING, durationAvailability: "available", duration: { ...VALID_TIMING.duration!, coverage: "partial" } },
			{ ...VALID_TIMING, durationAvailability: "partial", duration: { ...VALID_TIMING.duration!, coverage: "complete" } },
			// explicit unavailability carrying numbers
			{ ...VALID_TIMING, durationAvailability: "unavailable" },
			// claimed availability with no snapshot at all
			{ ...VALID_TIMING, duration: null },
			MISSING_DURATION_TIMING,
			// unknown coverage label
			{ ...VALID_TIMING, duration: { ...VALID_TIMING.duration!, coverage: "unknown" as unknown as "complete" } },
		]
		for (const bad of cases) {
			const bound = bindTaskTimingToSubject(SESSION_ID, bad)
			expect(bound.duration).toBeNull()
			expect(bound.durationAvailability).toBe("unavailable")
			// the independently valid canonical anchors SURVIVE the rejected duration
			expect(bound.taskStartedAt).toBe(STARTED_AT)
			expect(bound.reportCapturedAt).toBe(CAPTURED_AT)
		}
	})

	it("real resolver + authentic Ledger binding: the malformed timing never reaches the available report", async () => {
		const binding = await openBinding()
		const committed = binding.coordinator.model()

		const baseline = requireReport(resolveTerminalTelemetryReportForSession(SESSION_ID, "completed", undefined, VALID_TIMING))
		const report = requireReport(
			resolveTerminalTelemetryReportForSession(SESSION_ID, "completed", undefined, NONCONSERVING_TIMING),
		)

		// The Ledger projection, revision and runtime outcome are UNCHANGED.
		expect(report.availability).toBe("available")
		expect(report.ledgerRevision).toBe(committed.revision)
		expect(report.runtimeOutcome).toBe("completed")
		expect(report.counts).toEqual(baseline.counts)
		expect(report.allocation).toEqual(baseline.allocation)
		expect(report.sessionId).toBe(baseline.sessionId)
		expect(ledgerPortion(report.markdown)).toBe(ledgerPortion(baseline.markdown))

		// The timing component degrades EXPLICITLY and publishes no false numbers.
		expect(report.taskTiming?.taskId).toBe(SESSION_ID)
		expect(report.taskTiming?.duration).toBeNull()
		expect(report.taskTiming?.durationAvailability).toBe("unavailable")
		expect(report.markdown).not.toContain("accounted task duration: 1ms")
		expect(report.markdown).toContain("- duration coverage: unavailable")
		expect(report.markdown).toContain("- task started: " + STARTED_AT)
	})
})

describe("C2 F05/R3b — receiving-boundary shape and Ledger isolation", () => {
	it("never throws when a claimed-available duration is MISSING, and keeps the Ledger report", async () => {
		const binding = await openBinding()
		const committed = binding.coordinator.model()

		let report: ClineTerminalTelemetryReport | undefined
		expect(() => {
			report = resolveTerminalTelemetryReportForSession(SESSION_ID, "failed", undefined, MISSING_DURATION_TIMING)
		}).not.toThrow()
		const resolved = requireReport(report)
		expect(resolved.availability).toBe("available")
		expect(resolved.ledgerRevision).toBe(committed.revision)
		expect(resolved.runtimeOutcome).toBe("failed")
		expect(resolved.counts).not.toBeNull()
		expect(resolved.taskTiming?.duration).toBeNull()
		expect(resolved.taskTiming?.durationAvailability).toBe("unavailable")
		expect(resolved.markdown).toContain("- runtime outcome: `failed`")
		expect(resolved.markdown).toContain("- duration coverage: unavailable")
	})

	it("degrades only the unreadable component when a received field getter throws", () => {
		const throwing = {
			scope: "task",
			taskId: SESSION_ID,
			taskStartedAt: STARTED_AT,
			reportCapturedAt: CAPTURED_AT,
			durationAvailability: "available",
			get duration(): never {
				throw new Error("hostile accessor")
			},
		} as unknown as ClineTerminalTaskTiming
		const bound = bindTaskTimingToSubject(SESSION_ID, throwing)
		expect(bound.duration).toBeNull()
		expect(bound.durationAvailability).toBe("unavailable")
		expect(bound.taskStartedAt).toBe(STARTED_AT)
		expect(bound.reportCapturedAt).toBe(CAPTURED_AT)
		expect(() => buildTerminalTelemetryReport({ kind: "unavailable", reason: "test" }, "failed", throwing)).not.toThrow()
	})

	it("attributes NOTHING from a wrong scope, and keeps each component independent", () => {
		const wrongScope = { ...VALID_TIMING, scope: "run" as unknown as "task" }
		const rejected = bindTaskTimingToSubject(SESSION_ID, wrongScope)
		expect(rejected.duration).toBeNull()
		expect(rejected.taskStartedAt).toBeNull()
		expect(rejected.reportCapturedAt).toBeNull()
		expect(rejected.durationAvailability).toBe("unavailable")

		// non-canonical anchor is unavailable for THAT component only
		const badAnchor = { ...VALID_TIMING, taskStartedAt: "2027-01-15 08:00:00" }
		const bound = bindTaskTimingToSubject(SESSION_ID, badAnchor)
		expect(bound.taskStartedAt).toBeNull()
		expect(bound.reportCapturedAt).toBe(CAPTURED_AT)
		expect(bound.duration).not.toBeNull()
		expect(bound.durationAvailability).toBe("available")
	})

	it("reads each received field once and is unaffected by later mutation of the caller's object", () => {
		let reads = 0
		const observed = {
			scope: "task",
			taskId: SESSION_ID,
			reportCapturedAt: CAPTURED_AT,
			durationAvailability: "available",
			duration: { ...VALID_TIMING.duration! },
			get taskStartedAt(): string {
				reads += 1
				return STARTED_AT
			},
		} as unknown as ClineTerminalTaskTiming
		const bound = bindTaskTimingToSubject(SESSION_ID, observed)
		expect(reads).toBe(1)
		expect(bound.taskStartedAt).toBe(STARTED_AT)

		const mutable = { ...VALID_TIMING, duration: { ...VALID_TIMING.duration! } }
		const boundFromMutable = bindTaskTimingToSubject(SESSION_ID, mutable)
		;(mutable.duration as { elapsedMs: number }).elapsedMs = 999
		expect(boundFromMutable.duration?.elapsedMs).toBe(16_000)
	})
})

describe("C2 F05 — positive controls conserved", () => {
	it("retains a genuinely valid same-subject observation verbatim (complete / partial / measured zero)", () => {
		const complete = bindTaskTimingToSubject(SESSION_ID, VALID_TIMING)
		expect(complete).toEqual(VALID_TIMING)

		const partialReceived: ClineTerminalTaskTiming = {
			...VALID_TIMING,
			durationAvailability: "partial",
			duration: { elapsedMs: 9_000, activeMs: 0, waitingMs: 0, unknownMs: 9_000, coverage: "partial" },
		}
		expect(bindTaskTimingToSubject(SESSION_ID, partialReceived)).toEqual(partialReceived)

		const measuredZero: ClineTerminalTaskTiming = {
			...VALID_TIMING,
			duration: { elapsedMs: 0, activeMs: 0, waitingMs: 0, unknownMs: 0, coverage: "complete" },
		}
		const zero = bindTaskTimingToSubject(SESSION_ID, measuredZero)
		expect(zero.durationAvailability).toBe("available")
		expect(zero.duration?.elapsedMs).toBe(0)
	})

	it("retains canonical explicit unavailability (never a fabricated zero or anchor)", () => {
		const unavailable: ClineTerminalTaskTiming = {
			scope: "task",
			taskId: SESSION_ID,
			taskStartedAt: null,
			reportCapturedAt: null,
			durationAvailability: "unavailable",
			duration: null,
		}
		expect(bindTaskTimingToSubject(SESSION_ID, unavailable)).toEqual(unavailable)
	})

	it("still rejects a FOREIGN subject (C1 R1/R2 conservation cannot regress)", () => {
		const foreign: ClineTerminalTaskTiming = { ...VALID_TIMING, taskId: "FOREIGN-SUBJECT-B" }
		const bound = bindTaskTimingToSubject(SESSION_ID, foreign)
		expect(bound.taskId).toBe(SESSION_ID)
		expect(bound.duration).toBeNull()
		expect(bound.taskStartedAt).toBeNull()
		expect(bound.reportCapturedAt).toBeNull()
		expect(bound.durationAvailability).toBe("unavailable")
	})
})

function makePublishingCoordinator(
	sink: (message: ClineMessage) => void,
	capture: (subject: string) => unknown,
): SdkSessionEventCoordinator {
	const minter = new MessageIdMinter()
	const translatorState = new MessageTranslatorState(minter)
	const tracker = new TurnStateTracker(minter)
	const options = {
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn(), emitHookMessage: sink },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: TASK_ID }),
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: never, anchorTs: never, writerId: never) =>
			tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "test-writer") as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent: (() => []) as never,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "c2-receiving-witness" }),
		flushElmAuthorityForSession: async () => {},
		getPendingPromptCount: () => ({ available: true, count: 0 }) as never,
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		// DELIBERATELY OMITTED: `resolveTerminalTelemetryReport` (production default).
		captureTerminalTaskTiming: capture,
	} as unknown as SdkSessionEventCoordinatorOptions
	return new SdkSessionEventCoordinator(options)
}

function promote(coordinator: SdkSessionEventCoordinator, row: ClineMessage): void {
	const internal = coordinator as unknown as {
		pendingCompletionAuthorityRow?: ClineMessage
		promoteCompletionAuthorityMarker: (event: unknown) => void
	}
	internal.pendingCompletionAuthorityRow = row
	internal.promoteCompletionAuthorityMarker({ type: "done" })
}

describe("C2 F05/D08 — real terminal publication is isolated from a malformed received timing", () => {
	it("publishes the accepted Ledger report unchanged while the timing degrades explicitly", async () => {
		const reportPath = join(sessionsDir, "report.md")
		writeFileSync(reportPath, "| R1 | ok |\n")
		const binding = await openTaskWorkLedgerBinding({
			enabled: true,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			objective: "publish a report with a malformed received timing",
			completionCondition: `exists:${reportPath}`,
			sessionsDir,
			workspaceRoots: [sessionsDir],
		})
		expect(binding).not.toBeNull()
		await binding!.verifyItem("root")
		await binding!.coordinator.evaluateCompletion()
		const committed = binding!.coordinator.model()
		expect(committed.status.kind).toBe("terminal")

		const emitted: ClineMessage[] = []
		// The malformed SAME-SUBJECT timing is injected at the REAL receiving seam.
		const coordinator = makePublishingCoordinator(
			(message) => emitted.push(message),
			() => NONCONSERVING_TIMING,
		)
		expect(() =>
			promote(coordinator, {
				ts: 5151,
				type: "say",
				say: "completion_result",
				text: MODEL_AUTHORED_REPORT,
				partial: false,
			}),
		).not.toThrow()

		expect(emitted).toHaveLength(1)
		const published = emitted[0]
		const report = published.terminalTelemetryReport
		expect(report).toBeDefined()
		expect(report!.availability).toBe("available")
		expect(report!.ledgerRevision).toBe(committed.revision)
		expect(report!.runtimeOutcome).toBe("completed")
		expect(report!.taskTiming?.duration).toBeNull()
		expect(report!.taskTiming?.durationAvailability).toBe("unavailable")
		expect(report!.markdown).not.toContain("accounted task duration: 1ms")
		// Model bytes and the accepted row identity/outcome are untouched.
		expect(published.text).toBe(MODEL_AUTHORED_REPORT)
		expect(published.text).not.toContain(TWL_TERMINAL_TELEMETRY_FOOTER_HEADING)
		expect(published.isAuthoritativelyCompletedResult).toBe(true)
	})

	it("never throws and keeps the accepted row when the received timing is missing-shape (R3b)", async () => {
		const reportPath = join(sessionsDir, "report.md")
		writeFileSync(reportPath, "| R1 | ok |\n")
		const binding = await openTaskWorkLedgerBinding({
			enabled: true,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			objective: "publish a report with a missing-shape timing",
			completionCondition: `exists:${reportPath}`,
			sessionsDir,
			workspaceRoots: [sessionsDir],
		})
		expect(binding).not.toBeNull()
		await binding!.verifyItem("root")
		await binding!.coordinator.evaluateCompletion()
		const committed = binding!.coordinator.model()

		const emitted: ClineMessage[] = []
		const coordinator = makePublishingCoordinator(
			(message) => emitted.push(message),
			() => MISSING_DURATION_TIMING,
		)
		expect(() =>
			promote(coordinator, {
				ts: 5152,
				type: "say",
				say: "completion_result",
				text: MODEL_AUTHORED_REPORT,
				partial: false,
			}),
		).not.toThrow()

		expect(emitted).toHaveLength(1)
		const report = emitted[0].terminalTelemetryReport
		expect(report?.availability).toBe("available")
		expect(report?.ledgerRevision).toBe(committed.revision)
		expect(report?.taskTiming?.duration).toBeNull()
		expect(emitted[0].text).toBe(MODEL_AUTHORED_REPORT)
	})
})
