// ACT-CLINEMM-MPS-04-C3 (I4e) — the CANCELLATION receiving witness.
//
// The seam under test is the REAL cancellation terminal publication:
// `SdkTaskControlCoordinator.cancelTask()` publishes its incumbent
// `resume_task` ask row, and that row must carry the optional host-generated
// skill-exposure section — honest `unavailable` with NULL totals (no route
// coverage authority exists yet), bound to the session that was actually
// cancelled, with the model-visible `text` untouched.
//
// It ALSO proves the cut released the scope: a late observation after the
// publication cannot alter the published receipt.

import { createHash } from "node:crypto"
import { describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { SdkTaskControlCoordinator, type SdkTaskControlCoordinatorOptions } from "../sdk-task-control-coordinator"
import {
	recordSkillExposureSubmission,
	releaseSkillExposureScope,
	resolveSkillExposureReportForSession,
	skillExposureObserverForSession,
} from "../skill-exposure-report"
import { TaskOperationFence } from "../task-operation-fence"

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

const sha = (value: string): string => createHash("sha256").update(value, "utf8").digest("hex")

const SESSION_ID = "SESSION-MPS04-C3-I4E-CANCEL"
const MATERIAL = "SKILL-MATERIAL::beta::v1"
const VERSION = { id: "beta", source: "repository", digest: sha(MATERIAL) }

function makeControlCoordinator(emitted: ClineMessage[]): SdkTaskControlCoordinator {
	const options: SdkTaskControlCoordinatorOptions = {
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: { abort: async () => {} },
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: true,
			}),
			setRunning: vi.fn(),
		} as never,
		interactions: { clearPending: vi.fn() } as never,
		messages: {
			appendAndEmit: (messages: ClineMessage[]) => {
				emitted.push(...messages)
			},
			emitHookMessage: (message: ClineMessage) => {
				emitted.push(message)
			},
			finalizeMessagesForSave: (messages: ClineMessage[]) => messages,
		} as never,
		taskHistory: {
			isLegacyTask: async () => false,
			getSessionStatus: async () => "completed",
			getClineMessages: async () => [],
		} as never,
		taskOperationFence: new TaskOperationFence(),
		getTask: () => undefined,
		setTask: vi.fn(),
		onAskResponse: async () => {},
		resetMessageTranslator: vi.fn(),
		postStateToWebview: async () => {},
		rebuilds: { runTaskTransition: vi.fn() } as never,
		clearTaskSettings: async () => {},
		setTurnPhase: vi.fn(),
		getTurnPhase: () => "streaming",
		raiseCancelFence: vi.fn(),
		// DELIBERATELY OMITTED: the production telemetry resolver.
	}
	return new SdkTaskControlCoordinator(options)
}

describe("MPS-04-C3 I4e — cancellation publication carries the optional skill-exposure section", () => {
	it("publishes the resume_task row with an honest unavailable section and the text untouched", async () => {
		const observer = skillExposureObserverForSession(SESSION_ID)
		observer.observedLoad?.({
			loadId: `${SESSION_ID}\u0000call_skill`,
			version: VERSION,
			materialDigest: sha(MATERIAL),
		})
		recordSkillExposureSubmission(SESSION_ID, "attempt-1", [{ toolUseId: "call_skill", contentDigest: sha(MATERIAL) }])

		const emitted: ClineMessage[] = []
		const control = makeControlCoordinator(emitted)
		await control.cancelTask()

		const cancelRow = emitted.find((message) => message.type === "ask" && message.ask === "resume_task")
		expect(cancelRow).toBeDefined()
		expect(cancelRow!.text).toBe("")
		const section = cancelRow!.skillExposureReport
		expect(section).toBeDefined()
		expect(section!.coverage).toBe("unavailable")
		expect(section!.totals).toBeNull()
		expect(section!.scopeId).toBe(SESSION_ID)
		expect(section!.markdown).toContain("NOT zero")

		releaseSkillExposureScope(SESSION_ID)
	})

	it("releases the scope at the cancellation cut: a LATE observation cannot alter the row", async () => {
		const observer = skillExposureObserverForSession(SESSION_ID)
		observer.observedLoad?.({
			loadId: `${SESSION_ID}\u0000call_skill`,
			version: VERSION,
			materialDigest: sha(MATERIAL),
		})

		const emitted: ClineMessage[] = []
		const control = makeControlCoordinator(emitted)
		await control.cancelTask()

		const cancelRow = emitted.find((message) => message.ask === "resume_task")!
		const frozen = JSON.stringify(cancelRow.skillExposureReport)

		// A genuine later submission arrives AFTER the cancellation publication.
		recordSkillExposureSubmission(SESSION_ID, "attempt-9", [{ toolUseId: "call_skill", contentDigest: sha(MATERIAL) }])

		expect(JSON.stringify(cancelRow.skillExposureReport)).toBe(frozen)
		const afterwards = resolveSkillExposureReportForSession(SESSION_ID)
		expect(afterwards.coverage).toBe("unavailable")
		expect(afterwards.totals).toBeNull()

		releaseSkillExposureScope(SESSION_ID)
	})

	it("an unobserved scope still publishes the resume row with an explicit unavailable section", async () => {
		const emitted: ClineMessage[] = []
		const control = makeControlCoordinator(emitted)
		await control.cancelTask()

		const cancelRow = emitted.find((message) => message.ask === "resume_task")
		expect(cancelRow).toBeDefined()
		expect(cancelRow!.text).toBe("")
		expect(cancelRow!.skillExposureReport?.coverage).toBe("unavailable")
		expect(cancelRow!.skillExposureReport?.totals).toBeNull()
	})
})
