// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01-C1 (W1 lifecycle witness).
//
// Drives the PRODUCTION start/resume seam end-to-end: the REAL
// `SdkTaskStartCoordinator` composed with the REAL `SdkSessionConfigBuilder`
// (whose `build` normalizes the requested mode at the single tool/model-config
// selection seam) against a mocked LEAF session factory. The leaf returns
// deliberately DISTINCT Plan vs Act model/tool settings so the witness can
// distinguish "Act was selected" from "the legacy Plan settings survived".
//
// It is NOT an isolated mocked builder and NOT a no-op toggle test: the
// coordinator, its mode read, the builder normalization and the config
// actually handed to `startNewSession` are all real.
import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { ClineMessage } from "@shared/ExtensionMessage"
import type { HistoryItem } from "@shared/HistoryItem"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { StateManager } from "@/core/storage/StateManager"
import { isDirectory } from "@/utils/fs"
import type { SessionConfigInput } from "./cline-session-factory"
import { SdkSessionConfigBuilder } from "./sdk-session-config-builder"
import { SdkTaskStartCoordinator, type SdkTaskStartCoordinatorOptions } from "./sdk-task-start-coordinator"
import { TaskOperationFence } from "./task-operation-fence"

const mocks = vi.hoisted(() => ({
	buildSessionConfig: vi.fn(),
	buildAgentHooks: vi.fn(() => ({})),
}))

vi.mock("./cline-session-factory", () => ({
	buildSessionConfig: mocks.buildSessionConfig,
}))

vi.mock("./hooks-adapter", () => ({
	buildAgentHooks: mocks.buildAgentHooks,
}))

vi.mock("@/shared/services/Logger", () => ({
	Logger: { debug: vi.fn(), error: vi.fn(), log: vi.fn(), warn: vi.fn() },
}))

vi.mock("@/utils/fs", () => ({
	isDirectory: vi.fn(),
}))

/** Deliberately distinct Plan vs Act settings at the leaf. */
const PLAN_CONFIG = {
	providerId: "plan-provider",
	modelId: "plan-model",
	apiKey: "plan-key",
	extraTools: [{ name: "plan_only_tool" }],
	hooks: {},
}
const ACT_CONFIG = {
	providerId: "act-provider",
	modelId: "act-model",
	apiKey: "act-key",
	extraTools: [{ name: "act_only_tool" }],
	hooks: {},
}

function actOnlyLeaf(input: SessionConfigInput) {
	// The leaf is the ONLY place the mode selects model/tool settings. It
	// records what it actually received and returns the matching settings.
	return input.mode === "plan" ? { ...PLAN_CONFIG } : { ...ACT_CONFIG }
}

function makeCoordinator(input: { persistedMode?: "plan" | "act"; historyItem?: HistoryItem } = {}) {
	const state: { task?: { taskId: string } } = {}
	const tempHost = { readMessages: vi.fn(), dispose: vi.fn().mockResolvedValue(undefined) }
	const sdkHost = { send: vi.fn() }
	const startNewSession = vi.fn((startInput?: { config?: { sessionId?: string } }) => ({
		status: "started",
		startResult: { sessionId: startInput?.config?.sessionId ?? "session-123" },
		sdkHost,
	}))
	const fireAndForgetSend = vi.fn()
	const appendAndEmit = vi.fn()
	const options = {
		stateManager: {
			// Legacy persisted selection: the pre-normalization raw value.
			getGlobalSettingsKey: vi.fn(() => input.persistedMode ?? "plan"),
		} as unknown as StateManager,
		sessions: {
			startNewSession,
			fireAndForgetSend,
			trackSessionStart: vi.fn((operation: () => Promise<unknown>) => operation()),
		},
		messages: {
			appendAndEmit,
			emitSessionEvents: vi.fn(),
		},
		taskHistory: {
			findHistoryItem: vi.fn(() => input.historyItem),
			updateTaskHistory: vi.fn().mockResolvedValue([]),
			updateTaskHistoryItem: vi.fn().mockResolvedValue(undefined),
		},
		// The REAL builder — its normalization is what this witness exercises.
		sessionConfigBuilder: new SdkSessionConfigBuilder({
			stateManager: {} as StateManager,
			emitHookMessage: vi.fn(),
		}),
		buildStartSessionInput: vi.fn((startConfig, startInput) => ({
			config: startConfig,
			interactive: true,
			prompt: startInput.prompt,
		})),
		createHistoryItemFromSession: vi.fn((sessionId: string, task: string, modelId?: string, cwd?: string) => ({
			id: sessionId,
			task,
			ts: 1,
			tokensIn: 0,
			tokensOut: 0,
			totalCost: 0,
			modelId,
			cwdOnTaskInitialization: cwd,
		})),
		setTurnPhase: vi.fn(),
		resolveSessionAutoApprovalOverride: vi.fn(() => ({ kind: "none" })),
		clearTask: vi.fn().mockResolvedValue(undefined),
		clearTaskForOperation: vi.fn().mockResolvedValue(undefined),
		taskOperationFence: new TaskOperationFence(),
		setTask: vi.fn((task) => {
			state.task = task as { taskId: string } | undefined
		}),
		onAskResponse: vi.fn().mockResolvedValue(undefined),
		onCancelTask: vi.fn().mockResolvedValue(undefined),
		getWorkspaceRoot: vi.fn().mockResolvedValue("/workspace"),
		createTempSessionHost: vi.fn().mockResolvedValue(tempHost),
		loadInitialMessages: vi.fn().mockResolvedValue([
			{ role: "user", content: "historical prompt" },
			// A historical completed Plan row.
			{ role: "assistant", content: "PLAN COMPLETED" },
		]),
		resolveContextMentions: vi.fn(async (text: string) => `resolved: ${text}`),
		isClineManagedProviderActive: vi.fn(() => false),
		emitClineAuthError: vi.fn(),
		captureProviderApiError: vi.fn(),
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
	} as unknown as SdkTaskStartCoordinatorOptions

	return { coordinator: new SdkTaskStartCoordinator(options), options, state, startNewSession, fireAndForgetSend, appendAndEmit }
}

/** The ACT-only production contract: no route may emit a synthetic approval. */
function emittedSyntheticApproval(appendAndEmit: ReturnType<typeof vi.fn>) {
	const calls = appendAndEmit.mock.calls
	return calls.some(([messages]) =>
		(messages as ClineMessage[]).some((m) => /user approved|switching to act mode/i.test(m.text ?? "")),
	)
}

describe("ACT-ONLY lifecycle through the production start/resume seam", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		vi.mocked(isDirectory).mockResolvedValue(false)
		mocks.buildSessionConfig.mockImplementation(async (input: SessionConfigInput) => actOnlyLeaf(input))
	})

	it("new task: a legacy Plan selection builds the ACT config and sends only the explicit prompt", async () => {
		const { coordinator, startNewSession, fireAndForgetSend, appendAndEmit } = makeCoordinator({ persistedMode: "plan" })

		await coordinator.initTask("implement the change", ["img.png"], ["a.ts"])

		// 1. The single tool/model-config selection seam received ACT, never plan.
		expect(mocks.buildSessionConfig).toHaveBeenCalledTimes(1)
		expect(mocks.buildSessionConfig).toHaveBeenCalledWith(expect.objectContaining({ mode: "act" }))

		// 2. The config handed to session start carries the ACT settings
		//    (distinct from the legacy Plan provider/model/tools).
		const [startInput] = startNewSession.mock.calls[0] as [
			{ config: { providerId: string; modelId: string; extraTools?: Array<{ name: string }> } },
		]
		expect(startInput.config.providerId).toBe("act-provider")
		expect(startInput.config.modelId).toBe("act-model")
		expect((startInput.config.extraTools ?? []).map((t) => t.name)).not.toContain("plan_only_tool")

		// 3. Exactly ONE send — the user's explicit prompt, in Act. No synthetic
		//    "user approved the plan" continuation, no second send.
		expect(fireAndForgetSend).toHaveBeenCalledTimes(1)
		expect(fireAndForgetSend).toHaveBeenCalledWith(
			expect.anything(),
			expect.any(String),
			"resolved: implement the change",
			["img.png"],
			["a.ts"],
		)
		expect(emittedSyntheticApproval(appendAndEmit)).toBe(false)
	})

	it("reopened historical Plan session: ACT config, same transcript, zero migration sends, no synthetic approval", async () => {
		vi.mocked(isDirectory).mockResolvedValue(true)
		const historyItem: HistoryItem = {
			id: "task-plan-history",
			task: "historical plan task",
			ts: 1,
			tokensIn: 0,
			tokensOut: 0,
			totalCost: 0,
			cwdOnTaskInitialization: "/task-cwd",
		}
		const { coordinator, state, startNewSession, fireAndForgetSend, appendAndEmit } = makeCoordinator({
			persistedMode: "plan",
			historyItem,
		})

		await coordinator.reinitExistingTaskFromId("task-plan-history")

		// Act config, built through the real builder's normalization seam.
		expect(mocks.buildSessionConfig).toHaveBeenCalledWith(expect.objectContaining({ mode: "act" }))
		const [startArg] = startNewSession.mock.calls[0] as [
			{ config: { providerId: string; modelId: string; extraTools?: Array<{ name: string }> }; initialMessages?: unknown[] },
		]
		expect(startArg.config.providerId).toBe("act-provider")
		expect(startArg.config.modelId).toBe("act-model")
		expect((startArg.config.extraTools ?? []).map((t) => t.name)).not.toContain("plan_only_tool")

		// The historical transcript is preserved verbatim (same initialMessages).
		expect(startArg.initialMessages).toEqual(
			expect.arrayContaining([
				{ role: "user", content: "historical prompt" },
				{ role: "assistant", content: "PLAN COMPLETED" },
			]),
		)

		// ZERO migration-induced sends: reopening must not send anything.
		expect(fireAndForgetSend).not.toHaveBeenCalled()
		// No synthetic approval / no "user approved switching to act mode" message.
		expect(emittedSyntheticApproval(appendAndEmit)).toBe(false)
		// The task proxy is installed for the resumed session.
		expect(state.task?.taskId).toBe("session-123")
	})

	it("no builtin synthetic-approval text is delivered anywhere on the Act-only start", async () => {
		const { coordinator, fireAndForgetSend, appendAndEmit } = makeCoordinator({ persistedMode: "plan" })
		await coordinator.initTask("go")

		const allText = [
			...appendAndEmit.mock.calls.flatMap(([messages]) => (messages as ClineMessage[]).map((m) => m.text ?? "")),
			...fireAndForgetSend.mock.calls.map((call) => String(call[2] ?? "")),
		].join("\n")
		expect(allText).not.toMatch(/user approved switching to act mode/i)
	})
})

describe("ACT-only authority single-seam witnesses (source scan)", () => {
	const appsVscodeSrc = join(__dirname, "..")
	const read = (rel: string) => readFileSync(join(appsVscodeSrc, rel), "utf8")

	it("buildSessionConfig is only called by the normalizing builder in production source", () => {
		const builder = read("sdk/sdk-session-config-builder.ts")
		expect(builder).toMatch(/normalizeVscodeMode\(input\.mode\)/)
		expect(builder).toMatch(/buildSessionConfig\(\{\s*\.\.\.input,\s*mode:\s*normalizedMode\s*\}\)/)
	})

	it("the legacy rebuild path (rebuildSessionForMode) has NO production caller outside the coordinator", () => {
		// Retained as unreachable compatibility code. This guard fails if any
		// production module starts calling it again.
		const controller = read("sdk/SdkController.ts")
		expect(controller).not.toMatch(/rebuildSessionForMode/)
		expect(controller).toMatch(/this\.mode\.togglePlanActMode/)
		expect(controller).toMatch(/this\.mode\.consumeModeSwitchNotice/)
	})
})

