/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C1 — W1/R2 report-resolver
 * subject conservation (permanent regression).
 *
 * Exercises the ACTUAL production resolver `resolveTerminalTelemetryReportForSession`
 * with an authentic report subject A and a valid-shaped FOREIGN timing snapshot B
 * handed in as the 4th `taskTiming` argument. This is a deliberately adversarial
 * input (a prebuilt mismatched capture), NOT a live-leak claim.
 *
 * Contract: A's report must NOT carry B's timing/anchors; timing must be explicit
 * unavailability; the Ledger projection and runtime outcome are preserved; the
 * positive same-subject path still carries timing.
 *
 * SYNTHETIC_OBSERVATION + REAL_PRODUCTION_CODE. Not LIVE.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineTerminalTaskTiming, ClineTerminalTelemetryReport } from "@/shared/ExtensionMessage"
import {
	disposeTaskWorkLedgerBinding,
	openTaskWorkLedgerBinding,
	resolveTerminalTelemetryReportForSession,
} from "../task-work-ledger/session-host"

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

const SESSION_ID = "SESSION-C1-R2-RESOLVER-A"
const TASK_ID = "TASK-C1-R2-RESOLVER-A"

let sessionsDir = ""

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "c1-r2-resolver-"))
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION_ID)
	rmSync(sessionsDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

const FOREIGN_TIMING: ClineTerminalTaskTiming = {
	scope: "task",
	taskId: "FOREIGN-SUBJECT-B",
	taskStartedAt: "2027-01-15T08:00:00.000Z",
	reportCapturedAt: "2027-01-15T08:00:20.000Z",
	durationAvailability: "available",
	duration: { elapsedMs: 16_000, activeMs: 11_000, waitingMs: 5_000, unknownMs: 0, coverage: "complete" },
}

const SAME_SUBJECT_TIMING: ClineTerminalTaskTiming = {
	scope: "task",
	taskId: SESSION_ID,
	taskStartedAt: "2027-01-15T08:00:00.000Z",
	reportCapturedAt: "2027-01-15T08:00:20.000Z",
	durationAvailability: "available",
	duration: { elapsedMs: 16_000, activeMs: 11_000, waitingMs: 5_000, unknownMs: 0, coverage: "complete" },
}

async function openBinding() {
	const reportPath = join(sessionsDir, "report.md")
	writeFileSync(reportPath, "| R1 | ok |\n")
	const binding = await openTaskWorkLedgerBinding({
		enabled: true,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		objective: "resolver subject conservation",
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

describe("C1 R2 — report resolver subject conservation", () => {
	it("does not attach a FOREIGN timing snapshot to subject A's report", async () => {
		const binding = await openBinding()
		const committed = binding.coordinator.model()

		const report = requireReport(resolveTerminalTelemetryReportForSession(SESSION_ID, "completed", undefined, FOREIGN_TIMING))
		// Ledger projection and runtime outcome are preserved
		expect(report.availability).toBe("available")
		expect(report.ledgerRevision).toBe(committed.revision)
		expect(report.runtimeOutcome).toBe("completed")
		// DISC: timing must NOT be the foreign record
		expect(report.taskTiming).toBeDefined()
		expect(report.taskTiming?.taskId).toBe(SESSION_ID)
		expect(report.taskTiming?.taskId).not.toBe("FOREIGN-SUBJECT-B")
		expect(report.taskTiming?.duration).toBeNull()
		expect(report.taskTiming?.durationAvailability).toBe("unavailable")
		expect(report.taskTiming?.taskStartedAt).toBeNull()
		// the foreign footer lines never reach the markdown
		expect(report.markdown).not.toContain("2027-01-15T08:00:00.000Z")
	})

	it("retains a SAME-subject timing snapshot (positive control)", async () => {
		const binding = await openBinding()
		const committed = binding.coordinator.model()

		const report = requireReport(
			resolveTerminalTelemetryReportForSession(SESSION_ID, "completed", undefined, SAME_SUBJECT_TIMING),
		)
		expect(report.availability).toBe("available")
		expect(report.ledgerRevision).toBe(committed.revision)
		expect(report.taskTiming?.taskId).toBe(SESSION_ID)
		expect(report.taskTiming?.duration).toEqual({
			elapsedMs: 16_000,
			activeMs: 11_000,
			waitingMs: 5_000,
			unknownMs: 0,
			coverage: "complete",
		})
	})

	it("an absent timing is explicit unavailability, never a fabricated value", async () => {
		await openBinding()
		const report = requireReport(resolveTerminalTelemetryReportForSession(SESSION_ID, "completed"))
		expect(report.taskTiming?.taskId).toBe(SESSION_ID)
		expect(report.taskTiming?.duration).toBeNull()
		expect(report.taskTiming?.durationAvailability).toBe("unavailable")
	})
})
