/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C4 (W2 / D11-D12) — the
 * PROVIDER / MODEL ISOLATION witness.
 *
 * The host-generated timing footer is PERSISTED HOST INFORMATION, not
 * model-authored report text. This witness proves the separation at BOTH ends:
 *
 *   1. the timing-bearing accepted UI row really IS in the real UI store
 *      (`ui_messages.json`, read back through the real `readUiMessages`) — so
 *      the negative below is not vacuous; and
 *   2. the conversation that a NEW session hands to the provider (the REAL
 *      `SdkSessionHistoryLoader.loadInitialMessages`, both the SDK-transcript
 *      path and the classic API-history fallback) contains the model-authored
 *      content ONLY — no footer, no `taskTiming`, no `terminalTelemetryReport`.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. Deterministic, offline,
 * no provider, no model, no network.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { ClineMessage, TaskDurationSnapshot } from "@shared/ExtensionMessage"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { readUiMessages, taskDirPath } from "../legacy-state-reader"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { SdkSessionHistoryLoader } from "../sdk-session-history-loader"
import type { SdkSessionHost } from "../session-host"
import { projectTerminalTaskTiming } from "../task-work-ledger/terminal-task-timing"
import { projectTerminalTelemetry } from "../task-work-ledger/terminal-telemetry-projection"
import { buildTerminalTelemetryReport } from "../task-work-ledger/terminal-telemetry-report"

const { getSavedApiConversationHistory } = vi.hoisted(() => ({
	getSavedApiConversationHistory: vi.fn(),
}))

vi.mock("@core/storage/disk", () => ({
	getSavedApiConversationHistory,
}))

vi.mock("@/shared/services/Logger", () => ({
	Logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const TASK_ID = "task-c4-provider-isolation"
const TASK_STARTED_MS = Date.UTC(2027, 0, 15, 8, 0, 0)
const MODEL_TEXT = "Model-authored final report.\n\n- item one\n- item two"

let sessionsDir = ""

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "c4-provider-isolation-"))
	getSavedApiConversationHistory.mockReset()
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
})

/** The REAL production timing projection of one subject-bound OBS05 snapshot. */
function timing() {
	return projectTerminalTaskTiming({
		subjectTaskId: TASK_ID,
		taskStartedAtMs: TASK_STARTED_MS,
		reportCapturedAtMs: TASK_STARTED_MS + 4_250,
		duration: {
			taskId: TASK_ID,
			elapsedMs: 4_250,
			activeMs: 3_000,
			waitingMs: 1_000,
			unknownMs: 250,
			coverage: "complete",
			phase: "terminal",
		} as TaskDurationSnapshot,
	})
}

/** The REAL production timing-bearing report (builder re-admits the timing). */
function timingReport() {
	return buildTerminalTelemetryReport(
		{
			kind: "available",
			projection: projectTerminalTelemetry({
				schemaVersion: 3,
				sessionId: "ses-c4-provider-isolation",
				taskId: TASK_ID,
				revision: 6,
				status: { kind: "terminal", disposition: "closed", reason: null },
				parent: { objective: "provider isolation", completionCondition: null },
				items: [],
				activeItemId: null,
				quantum: { roundsUsed: 0, roundLimit: 8 },
				suspended: false,
				lastTransitionId: `${TASK_ID}:6:close`,
				terminalReason: null,
				completionPolicy: "semantic_attestation_only",
			} as never),
		},
		"completed",
		timing(),
	)!
}

describe("C4 W2 — a timing-bearing UI report never reaches the provider-bound conversation", () => {
	it("persists the timing report in the real UI store, while the provider-bound history stays model-authored only", async () => {
		// ---- 1. the timing-bearing accepted UI row, persisted for REAL ----------
		const report = timingReport()
		expect(report.taskTiming?.duration?.elapsedMs).toBe(4_250)
		const uiRow: ClineMessage = {
			ts: 1_800_000_000_123,
			type: "say",
			say: "completion_result",
			text: MODEL_TEXT,
			partial: false,
			isAuthoritativelyCompletedResult: true,
			terminalTelemetryReport: report,
		}
		const finalizer = new SdkMessageCoordinator({ getTask: () => undefined })
		const finalized = finalizer.finalizeMessagesForSave([uiRow])
		mkdirSync(taskDirPath(TASK_ID, sessionsDir), { recursive: true })
		writeFileSync(join(taskDirPath(TASK_ID, sessionsDir), "ui_messages.json"), JSON.stringify(finalized, null, 2))

		// POSITIVE CONTROL: the real reader sees the timing report in the UI store.
		const stored = readUiMessages(TASK_ID, sessionsDir)
		const storedReport = stored.find((m) => m.isAuthoritativelyCompletedResult === true)?.terminalTelemetryReport
		expect(storedReport).toBeDefined()
		expect(storedReport!.taskTiming?.duration?.elapsedMs).toBe(4_250)
		expect(storedReport!.markdown).toContain("accounted task duration: 4s 250ms")

		// ---- 2. the provider-bound session-start conversation ------------------
		// The SDK transcript (the conversation history the SDK session actually
		// holds): model-authored content ONLY.
		const sdkTranscript = [
			{ role: "user", content: "do the work" },
			{ role: "assistant", content: [{ type: "text", text: MODEL_TEXT }] },
		]
		const host = { readMessages: vi.fn().mockResolvedValue(sdkTranscript) } as unknown as SdkSessionHost

		const loaded = await new SdkSessionHistoryLoader().loadInitialMessages(host, TASK_ID)

		// The provider-bound conversation is EXACTLY the model-authored history.
		expect(loaded).toEqual(sdkTranscript)
		const serialized = JSON.stringify(loaded)
		// No host footer, no timing field, no UI report attribute.
		expect(serialized).not.toContain("Ledger telemetry")
		expect(serialized).not.toContain("accounted task duration")
		expect(serialized).not.toContain("duration coverage")
		expect(serialized).not.toContain("taskTiming")
		expect(serialized).not.toContain("terminalTelemetryReport")
		// And the UI report is NOT silently appended to the model's text.
		expect((loaded as Array<{ content: unknown }>)[1].content).toEqual([{ type: "text", text: MODEL_TEXT }])
	})

	it("keeps the classic API-history fallback free of host telemetry as well", async () => {
		const apiHistory = [
			{ role: "user", content: [{ type: "text", text: "do the work" }] },
			{ role: "assistant", content: [{ type: "text", text: MODEL_TEXT }] },
		]
		getSavedApiConversationHistory.mockResolvedValue(apiHistory)
		// No SDK-persisted messages at all → the classic fallback is used.
		const host = { readMessages: vi.fn().mockResolvedValue([]) } as unknown as SdkSessionHost

		const loaded = await new SdkSessionHistoryLoader().loadInitialMessages(host, TASK_ID)

		expect(getSavedApiConversationHistory).toHaveBeenCalledWith(TASK_ID)
		expect(loaded).toEqual(apiHistory)
		const serialized = JSON.stringify(loaded)
		expect(serialized).not.toContain("Ledger telemetry")
		expect(serialized).not.toContain("accounted task duration")
		expect(serialized).not.toContain("taskTiming")
		expect(serialized).not.toContain("terminalTelemetryReport")
	})
})
