// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01 (W3 witnesses V04/V05/V06).
//
// Synthetic fixtures at the REAL SdkModeCoordinator seam: the VS Code
// extension is Act-only, so the legacy Plan/Act toggle is a deterministic
// no-op and the old Plan->Act auto-continue path is gone.
import type { ClineMessage } from "@shared/ExtensionMessage"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { StateManager } from "@/core/storage/StateManager"
import { SdkModeCoordinator, type SdkModeCoordinatorOptions } from "./sdk-mode-coordinator"
import { SdkSessionRebuildScheduler } from "./sdk-session-rebuild-scheduler"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { debug: vi.fn(), error: vi.fn(), log: vi.fn(), warn: vi.fn() },
}))

vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))

describe("SdkModeCoordinator (Act-only)", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("V06: refuses a legacy Plan toggle under the authority lock with zero side effects", async () => {
		const activeSession = makeActiveSession({ mode: "plan" })
		const { coordinator, options, state } = makeCoordinator({
			activeSession,
			task: makeTask("old-session", planMessages()),
			mode: "plan",
			turnPhase: "awaiting_followup",
			serializeRebuilds: true,
		})

		const result = await coordinator.togglePlanActMode("plan", {
			message: "draft",
			images: ["img"],
			files: ["f"],
		})

		expect(result).toBe(false)
		expect(options.sessions.waitForSessionStarts).toHaveBeenCalled()
		expect(state.mode).toBe("plan")
		expect(options.stateManager.setGlobalState).not.toHaveBeenCalled()
		expect(options.sessions.replaceActiveSession).not.toHaveBeenCalled()
		expect(options.sessions.fireAndForgetSend).not.toHaveBeenCalled()
		expect(options.messages.appendAndEmit).not.toHaveBeenCalled()
		expect(options.buildStartSessionInput).not.toHaveBeenCalled()
		expect(options.sessionConfigBuilder.build).not.toHaveBeenCalled()
	})

	it("V05: Act toggle on a presented plan + supplied draft does NOT auto-continue or consume the draft", async () => {
		const activeSession = makeActiveSession({ mode: "plan" })
		const { coordinator, options, state } = makeCoordinator({
			activeSession,
			task: makeTask("old-session", planMessages()),
			mode: "plan",
			turnPhase: "awaiting_followup",
		})

		const result = await coordinator.togglePlanActMode("act", {
			message: "implement the plan",
			images: ["img"],
			files: ["f"],
		})

		expect(result).toBe(false)
		expect(options.sessions.fireAndForgetSend).not.toHaveBeenCalled()
		expect(options.messages.appendAndEmit).not.toHaveBeenCalled()
		expect(options.sessions.replaceActiveSession).not.toHaveBeenCalled()
		expect(options.sessions.setRunning).not.toHaveBeenCalled()
		expect(options.onAutoContinueStarting).not.toHaveBeenCalled()
		expect(options.getTask).not.toHaveBeenCalled()
		expect(state.mode).toBe("plan")
	})

	it("V06: serializes the refusal behind an in-flight session start", async () => {
		const { coordinator, options } = makeCoordinator({
			activeSession: makeActiveSession({ mode: "act" }),
			mode: "act",
			serializeRebuilds: true,
		})
		let releaseStart!: () => void
		const startGate = new Promise<void>((resolve) => {
			releaseStart = resolve
		})
		options.sessions.waitForSessionStarts.mockImplementationOnce(() => startGate)
		let settled = false
		const toggle = coordinator.togglePlanActMode("act").then((value) => {
			settled = true
			return value
		})
		await Promise.resolve()
		expect(settled).toBe(false)
		releaseStart()
		await expect(toggle).resolves.toBe(false)
		expect(options.sessions.replaceActiveSession).not.toHaveBeenCalled()
	})

	it("V04/V05: a rebuild target is normalized to Act and never auto-continues", async () => {
		const activeSession = makeActiveSession({ mode: "plan" })
		const { coordinator, options, state } = makeCoordinator({
			activeSession,
			task: makeTask("old-session", planMessages()),
			mode: "plan",
			turnPhase: "awaiting_followup",
		})

		const result = await coordinator.rebuildSessionForMode("plan", {
			autoContinue: true,
			userContinuationPrompt: "draft",
			userImages: ["img"],
			userFiles: ["f"],
		})

		expect(result).toBe(false)
		expect(state.mode).toBe("act")
		expect(options.buildStartSessionInput).toHaveBeenCalledWith(expect.anything(), { cwd: "/workspace", mode: "act" })
		expect(options.sessionConfigBuilder.build).toHaveBeenCalledWith(expect.objectContaining({ mode: "act" }))
		expect(options.sessions.fireAndForgetSend).not.toHaveBeenCalled()
		expect(options.messages.appendAndEmit).not.toHaveBeenCalled()
		expect(options.sessions.setRunning).not.toHaveBeenCalled()
		expect(options.onAutoContinueStarting).not.toHaveBeenCalled()
	})

	// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01-C1:
	// The legacy rebuild path is retained as unreachable compatibility code, but
	// NO failure rollback may re-persist an effective Plan behind the Act-only
	// webview. `previousMode` here is the legacy observed "plan"; every rollback
	// must write the host effective mode (Act) instead.
	it("C1: a Cline auth refusal rolls the setting back to ACT, never the legacy Plan", async () => {
		const activeSession = makeActiveSession({ mode: "plan" })
		const { coordinator, options, state } = makeCoordinator({
			activeSession,
			mode: "plan",
			config: { providerId: "cline", modelId: "claude", apiKey: undefined },
		})

		await coordinator.rebuildSessionForMode("act")

		expect(options.emitClineAuthError).toHaveBeenCalled()
		expect(options.sessions.replaceActiveSession).not.toHaveBeenCalled()
		expect(state.mode).toBe("act")
	})

	it("C1: a refused replacement rolls the setting back to ACT, never the legacy Plan", async () => {
		const activeSession = makeActiveSession({ mode: "plan" })
		const { coordinator, options, state } = makeCoordinator({ activeSession, mode: "plan" })
		options.sessions.replaceActiveSession.mockResolvedValueOnce(undefined)

		await coordinator.rebuildSessionForMode("act")

		expect(options.sessions.replaceActiveSession).toHaveBeenCalled()
		expect(state.mode).toBe("act")
	})

	it("C1: an exception before replacement rolls the setting back to ACT and reports an error", async () => {
		const activeSession = makeActiveSession({ mode: "plan" })
		const { coordinator, options, state } = makeCoordinator({ activeSession, mode: "plan" })
		options.loadInitialMessages.mockRejectedValueOnce(new Error("boom"))

		await coordinator.rebuildSessionForMode("act")

		expect(state.mode).toBe("act")
		expect(options.messages.appendAndEmit).toHaveBeenCalledWith(
			[expect.objectContaining({ say: "error" })],
			expect.objectContaining({ type: "status" }),
		)
	})

	it("C1: a turn-send timeout (waitForTurnSend false) rolls the setting back to ACT, never Plan", async () => {
		const activeSession = makeActiveSession({ mode: "plan" })
		const { coordinator, options, state } = makeCoordinator({ activeSession, mode: "plan" })
		options.sessions.waitForTurnSend.mockResolvedValueOnce(false)

		await coordinator.rebuildSessionForMode("act")

		expect(options.sessions.replaceActiveSession).not.toHaveBeenCalled()
		expect(state.mode).toBe("act")
	})
})

function makeCoordinator(input: Partial<MakeCoordinatorInput> = {}) {
	const state = { mode: input.mode ?? "plan" }
	const activeSession = input.activeSession
	const config = {
		providerId: "anthropic",
		modelId: "claude",
		apiKey: "key",
		...input.config,
	}
	const options = {
		stateManager: {
			getGlobalSettingsKey: vi.fn((key: string) => state[key as "mode"]),
			setGlobalState: vi.fn(async (key: string, value: string) => {
				state[key as "mode"] = value as "act" | "plan"
			}),
		} as unknown as StateManager,
		sessions: {
			getActiveSession: vi.fn(() => activeSession),
			replaceActiveSession: vi.fn().mockResolvedValue({
				startResult: { sessionId: "new-session" },
				sdkHost: { send: vi.fn() },
			}),
			fireAndForgetSend: vi.fn(),
			setRunning: vi.fn(),
			waitForSessionStarts: vi.fn().mockResolvedValue(undefined),
			waitForTurnSend: vi.fn().mockResolvedValue(true),
		},
		interactions: { clearPending: vi.fn() },
		messages: {
			appendAndEmit: vi.fn(),
			appendMessages: vi.fn(),
			cancelPendingSave: vi.fn(),
			finalizeMessagesForSave: vi.fn(() => [{ ts: 1, type: "say", say: "text", text: "done" }]),
		},
		sessionConfigBuilder: { build: vi.fn().mockResolvedValue(config) },
		resolveSessionAutoApprovalOverride: vi.fn(() => "none"),
		getTask: vi.fn(() => input.task),
		getWorkspaceRoot: vi.fn().mockResolvedValue("/workspace"),
		loadInitialMessages: vi.fn().mockResolvedValue([{ role: "user", content: "hello" }]),
		buildStartSessionInput: vi.fn(() => ({ prompt: "start" })),
		emitClineAuthError: vi.fn(),
		resetMessageTranslator: vi.fn(),
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		getTurnPhase: vi.fn(() => input.turnPhase ?? "idle"),
		setTurnPhase: vi.fn(),
		resolveContextMentions: vi.fn(async (text: string) => text),
		onAutoContinueStarting: vi.fn(),
		onAutoContinueFailed: vi.fn(),
		rebuilds: {
			runExclusive: vi.fn(async (operation: () => Promise<unknown>) => operation()),
		},
	} as unknown as SdkModeCoordinatorOptions & {
		stateManager: StateManager & {
			getGlobalSettingsKey: ReturnType<typeof vi.fn>
			setGlobalState: ReturnType<typeof vi.fn>
		}
		sessions: SdkModeCoordinatorOptions["sessions"] & {
			getActiveSession: ReturnType<typeof vi.fn>
			fireAndForgetSend: ReturnType<typeof vi.fn>
			replaceActiveSession: ReturnType<typeof vi.fn>
			setRunning: ReturnType<typeof vi.fn>
			waitForSessionStarts: ReturnType<typeof vi.fn>
			waitForTurnSend: ReturnType<typeof vi.fn>
		}
		interactions: SdkModeCoordinatorOptions["interactions"] & { clearPending: ReturnType<typeof vi.fn> }
		messages: SdkModeCoordinatorOptions["messages"] & {
			appendAndEmit: ReturnType<typeof vi.fn>
			appendMessages: ReturnType<typeof vi.fn>
			cancelPendingSave: ReturnType<typeof vi.fn>
			finalizeMessagesForSave: ReturnType<typeof vi.fn>
		}
		sessionConfigBuilder: SdkModeCoordinatorOptions["sessionConfigBuilder"] & { build: ReturnType<typeof vi.fn> }
		getTask: ReturnType<typeof vi.fn>
		getWorkspaceRoot: ReturnType<typeof vi.fn>
		loadInitialMessages: ReturnType<typeof vi.fn>
		buildStartSessionInput: ReturnType<typeof vi.fn>
		emitClineAuthError: ReturnType<typeof vi.fn>
		resetMessageTranslator: ReturnType<typeof vi.fn>
		postStateToWebview: ReturnType<typeof vi.fn>
		getTurnPhase: ReturnType<typeof vi.fn>
		setTurnPhase: ReturnType<typeof vi.fn>
		resolveContextMentions: ReturnType<typeof vi.fn>
		onAutoContinueStarting: ReturnType<typeof vi.fn>
		onAutoContinueFailed: ReturnType<typeof vi.fn>
		rebuilds: SdkModeCoordinatorOptions["rebuilds"] & { runExclusive: ReturnType<typeof vi.fn> }
	}

	if (input.serializeRebuilds) {
		options.rebuilds = new SdkSessionRebuildScheduler({ sessions: options.sessions }) as never
	}

	return { coordinator: new SdkModeCoordinator(options), options, state }
}

interface MakeCoordinatorInput {
	mode: "act" | "plan"
	activeSession: ReturnType<typeof makeActiveSession>
	config: { providerId: string; modelId: string; apiKey: string | undefined }
	task: ReturnType<typeof makeTask>
	turnPhase: string
	serializeRebuilds: boolean
}

function makeActiveSession(input: { isRunning?: boolean; mode?: "act" | "plan" } = {}) {
	return {
		sessionId: "old-session",
		mode: input.mode,
		sdkHost: {
			abort: vi.fn().mockResolvedValue(undefined),
			send: vi.fn(),
			stop: vi.fn().mockResolvedValue(undefined),
			dispose: vi.fn().mockResolvedValue(undefined),
		},
		unsubscribe: vi.fn(),
		startResult: { sessionId: "old-session" },
		isRunning: input.isRunning ?? false,
		queuedPromptCount: 0,
	}
}

function makeTask(taskId: string, messages: Array<Partial<ClineMessage>> = []) {
	return {
		taskId,
		messageStateHandler: { getClineMessages: vi.fn(() => messages as ClineMessage[]) },
	} as unknown as {
		taskId: string
		messageStateHandler: { getClineMessages: () => ClineMessage[] }
	}
}

function planMessages(): Array<Partial<ClineMessage>> {
	return [{ ts: 1, type: "say", say: "plan_completion_result", text: "Implement the approved change.", partial: false }]
}
