/**
 * ACT-CLINEMM-PAG-01-C1 — W2 LIFECYCLE / HOST BOUNDARY WITNESSES.
 *
 * Closes review finding R2: the earlier N01 "connected" witness mocked
 * `sessions.startNewSession`, so the ACTUAL host-start boundary was never
 * exercised. Here the PRODUCTION host construction path is used:
 *
 *   VscodeSessionHost.create({...})
 *     -> ClineCore.create({ prepare })  -> prepare()
 *     -> prepare.applyToStartSessionInput(input)   [the production seam]
 *
 * `applyToStartSessionInput` is the host's own `prepareStartSessionInput`,
 * which calls `consumePromptWorkScopeAdmissionForHostStart` immediately
 * BEFORE `attachTaskWorkLedgerForStartedSession`. Only the external edges are
 * substituted (ClineCore runtime, extra-tool factory, storage).
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { type ClineCoreStartInput } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	hasStructuredActEnvelope,
	resetPromptWorkScopeAdmissionForTests,
	setPromptWorkScopeAdmissionKernelPath,
} from "./prompt-work-scope-admission"
import {
	bindPromptWorkScopeAdmissionForSession,
	consumePromptWorkScopeAdmissionForHostStart,
	evaluateFreshLocalTaskPromptAdmission,
	getPromptWorkScopeAdmissionBindingCounters,
	resetPromptWorkScopeAdmissionBindingsForTests,
} from "./prompt-work-scope-admission-binding"
import { TaskOperationFence } from "./task-operation-fence"

const mockClineCoreCreate = vi.hoisted(() => vi.fn())
const mockCreateVscodeExtraTools = vi.hoisted(() => vi.fn(async () => []))

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, ClineCore: { create: mockClineCoreCreate } }
})
vi.mock("@/services/logging/distinctId", () => ({ getDistinctId: () => "distinct-id" }))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalStateKey: () => undefined,
			getGlobalSettingsKey: () => "act",
		}),
	},
}))
vi.mock("@/utils/fs", () => ({
	isDirectory: vi.fn().mockResolvedValue(false),
}))
vi.mock("./vscode-runtime-builder", () => ({ createVscodeExtraTools: mockCreateVscodeExtraTools }))
vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

import type { StateManager } from "@/core/storage/StateManager"
import { SdkTaskStartCoordinator } from "./sdk-task-start-coordinator"
import { VscodeSessionHost } from "./vscode-session-host"

const FIXTURES = join(__dirname, "__tests__", "fixtures", "pag01")
const N01_TEXT = readFileSync(join(FIXTURES, "n01-incident-act.md"), "utf8")
const K01_TEXT = readFileSync(join(FIXTURES, "k01-original-act.md"), "utf8")
const KERNEL_PATH = join(__dirname, "..", "..", "elm", "prompt-work-scope-admission", "vendor", "prompt-work-scope-admission.js")

const ALIGNMENT_ONLY = `# ACT-CLINEMM-ALIGN-ONLY-01

**Date:** 2026-12-30
**Purpose:** Discard the abandoned local commits and align main exactly with origin/main.
**Target disposition:** D1 — ALIGNED
**Production delta:** NONE. **Formal-model delta:** NONE. **New commits:** NONE. **Push:** NONE.

## 0. Authority and observed custody

Verify the exact ref postcondition main == origin/main (0 ahead, 0 behind) and a clean tracked checkout.

## 1. Discard and align exactly

Relocate the local branch with the expected-old OID guard.

## 2. Terminal dispositions

- D1 — aligned.
`
let latestPrepare: (() => Promise<{ applyToStartSessionInput: (input: unknown) => Promise<unknown> }>) | undefined

beforeEach(() => {
	resetPromptWorkScopeAdmissionForTests()
	resetPromptWorkScopeAdmissionBindingsForTests()
	setPromptWorkScopeAdmissionKernelPath(KERNEL_PATH)
	latestPrepare = undefined
	mockClineCoreCreate.mockReset()
	mockCreateVscodeExtraTools.mockReset().mockResolvedValue([])
	mockClineCoreCreate.mockImplementation((opts: { prepare?: typeof latestPrepare }) => {
		latestPrepare = opts.prepare
		return Promise.resolve({
			runtimeAddress: undefined,
			start: async () => ({ sessionId: "session" }),
			dispose: async () => undefined,
			send: async () => undefined,
			stop: async () => undefined,
		})
	})
})

afterEach(() => {
	setPromptWorkScopeAdmissionKernelPath(null)
	resetPromptWorkScopeAdmissionForTests()
	resetPromptWorkScopeAdmissionBindingsForTests()
})

async function createHost(): Promise<VscodeSessionHost> {
	return await VscodeSessionHost.create({
		// biome-ignore lint/suspicious/noExplicitAny: focused host witness
		mcpHub: {} as any,
		// biome-ignore lint/suspicious/noExplicitAny: focused host witness
		telemetry: {} as any,
		resolveWorkspaceTrust: () => true,
	})
}

async function applyStartInput(input: Partial<ClineCoreStartInput> & { sessionId?: string }): Promise<unknown> {
	if (latestPrepare === undefined) throw new Error("prepare seam not captured")
	const bootstrap = await latestPrepare()
	return await bootstrap.applyToStartSessionInput({
		source: undefined,
		config: { cwd: "/workspace", extraTools: [], sessionId: input.sessionId },
		...input,
	})
}

describe("PAG-01 C1 W2 — actual host-start boundary (VscodeSessionHost.prepareStartSessionInput)", () => {
	it("N01-host: a raw fresh N01 prompt is REFUSED at the real host boundary before TWL attach", async () => {
		const host = await createHost()
		await expect(applyStartInput({ prompt: N01_TEXT, sessionId: "n01-host-session" })).rejects.toThrow(
			/Prompt admission refused at host start: overscoped_formal_campaign/,
		)
		expect(getPromptWorkScopeAdmissionBindingCounters().outstandingBindings).toBe(0)
		await host.dispose()
	})

	it("K01-host: the byte-exact legacy envelope reaches the accepted path at the same boundary", async () => {
		const host = await createHost()
		const prepared = await applyStartInput({ prompt: K01_TEXT, sessionId: "k01-host-session" })
		expect(prepared).toBeDefined()
		await host.dispose()
	})

	it("N04-host: a restore (sessionMetadata) start is NOT reclassified as a fresh ACT", async () => {
		const host = await createHost()
		const boundary = await consumePromptWorkScopeAdmissionForHostStart({
			sessionId: "restore-session",
			prompt: undefined,
		})
		expect(boundary.kind).toBe("not_applicable")
		const prepared = await applyStartInput({
			prompt: N01_TEXT,
			sessionId: "restore-session-2",
			sessionMetadata: { sessionId: "restore-session-2" } as never,
		})
		expect(prepared).toBeDefined()
		await host.dispose()
	})

	it("P04-host: prompt-less (initialMessages) starts are not reclassified either", async () => {
		const host = await createHost()
		const prepared = await applyStartInput({
			sessionId: "promptless-session",
			initialMessages: [] as never,
		})
		expect(prepared).toBeDefined()
		await host.dispose()
	})

	it("N05-host: a substituted prompt cannot consume a stale admitted grant", async () => {
		const host = await createHost()
		const admitted = await evaluateFreshLocalTaskPromptAdmission(ALIGNMENT_ONLY)
		expect(admitted.kind).toBe("admit")
		bindPromptWorkScopeAdmissionForSession("subst-session", ALIGNMENT_ONLY, admitted.grant as never)
		await expect(applyStartInput({ prompt: N01_TEXT, sessionId: "subst-session" })).rejects.toThrow(
			/Prompt admission refused at host start: overscoped_formal_campaign/,
		)
		expect(getPromptWorkScopeAdmissionBindingCounters().outstandingBindings).toBe(0)
		await host.dispose()
	})
})

describe("PAG-01 C1 W2 — R4 deterministic overlapping / cancelled / replayed starts", () => {
	function makeCoordinator() {
		const config = { providerId: "anthropic", modelId: "model", apiKey: "key" }
		const sdkHost = { send: vi.fn() }
		const options = {
			stateManager: { getGlobalSettingsKey: vi.fn(() => "act") } as unknown as StateManager,
			sessions: {
				startNewSession: vi.fn((startInput?: { config?: { sessionId?: string } }) => ({
					status: "started" as const,
					startResult: { sessionId: startInput?.config?.sessionId ?? "session-123" },
					sdkHost,
				})),
				fireAndForgetSend: vi.fn(),
				trackSessionStart: vi.fn((operation: () => Promise<unknown>) => operation()),
			},
			messages: { appendAndEmit: vi.fn(), emitSessionEvents: vi.fn() },
			taskHistory: {
				findHistoryItem: vi.fn().mockResolvedValue(undefined),
				updateTaskHistory: vi.fn().mockResolvedValue([]),
				updateTaskHistoryItem: vi.fn().mockResolvedValue(undefined),
			},
			sessionConfigBuilder: { build: vi.fn().mockResolvedValue(config) },
			buildStartSessionInput: vi.fn((startConfig, startInput) => ({
				config: startConfig,
				interactive: true,
				prompt: startInput.prompt,
			})),
			createHistoryItemFromSession: vi.fn((sessionId: string, task: string) => ({
				id: sessionId,
				task,
				ts: 1,
				tokensIn: 0,
				tokensOut: 0,
				totalCost: 0,
			})),
			setTurnPhase: vi.fn(),
			resolveSessionAutoApprovalOverride: vi.fn(() => ({ kind: "none" as const })),
			clearTask: vi.fn().mockResolvedValue(undefined),
			clearTaskForOperation: vi.fn().mockResolvedValue(undefined),
			taskOperationFence: new TaskOperationFence(),
			setTask: vi.fn(),
			onAskResponse: vi.fn().mockResolvedValue(undefined),
			onCancelTask: vi.fn().mockResolvedValue(undefined),
			getWorkspaceRoot: vi.fn().mockResolvedValue("/workspace"),
			createTempSessionHost: vi.fn().mockResolvedValue({ readMessages: vi.fn(), dispose: vi.fn() }),
			loadInitialMessages: vi.fn().mockResolvedValue(undefined),
			resolveContextMentions: vi.fn(async (text: string) => text),
			isClineManagedProviderActive: vi.fn(() => false),
			emitClineAuthError: vi.fn(),
			postStateToWebview: vi.fn().mockResolvedValue(undefined),
		}
		const coordinator = new SdkTaskStartCoordinator(options as never)
		return { coordinator, options }
	}

	it("replayed start: a consumed grant is never transferred twice (bound -> boundary_evaluated)", async () => {
		const admitted = await evaluateFreshLocalTaskPromptAdmission(ALIGNMENT_ONLY)
		expect(admitted.kind).toBe("admit")
		bindPromptWorkScopeAdmissionForSession("dup-session", ALIGNMENT_ONLY, admitted.grant as never)
		const boundaryA = await consumePromptWorkScopeAdmissionForHostStart({
			sessionId: "dup-session",
			prompt: ALIGNMENT_ONLY,
		})
		expect(boundaryA.kind).toBe("admit")
		if (boundaryA.kind === "admit") expect(boundaryA.source).toBe("bound")
		const boundaryB = await consumePromptWorkScopeAdmissionForHostStart({
			sessionId: "dup-session",
			prompt: ALIGNMENT_ONLY,
		})
		expect(boundaryB.kind).toBe("admit")
		if (boundaryB.kind === "admit") expect(boundaryB.source).toBe("boundary_evaluated")
	})

	it("cross-occurrence: a grant for occurrence A never authorizes a different prompt", async () => {
		const grantedA = await evaluateFreshLocalTaskPromptAdmission(ALIGNMENT_ONLY)
		expect(grantedA.kind).toBe("admit")
		bindPromptWorkScopeAdmissionForSession("cross-session", ALIGNMENT_ONLY, grantedA.grant as never)
		const substituted = await consumePromptWorkScopeAdmissionForHostStart({
			sessionId: "cross-session",
			prompt: N01_TEXT,
		})
		expect(substituted.kind).toBe("refuse")
		if (substituted.kind === "refuse") expect(substituted.reason).toBe("overscoped_formal_campaign")
	})

	it("cancellation while a request is pending leaves no lingering grant", async () => {
		resetPromptWorkScopeAdmissionBindingsForTests()
		const pending = evaluateFreshLocalTaskPromptAdmission(ALIGNMENT_ONLY)
		resetPromptWorkScopeAdmissionForTests()
		const outcome = await pending.catch(() => ({ kind: "refuse", grant: null }))
		expect(getPromptWorkScopeAdmissionBindingCounters().outstandingBindings).toBe(0)
		expect("grant" in outcome ? outcome.grant : null).toBeNull()
		const boundary = await consumePromptWorkScopeAdmissionForHostStart({
			sessionId: "no-grant-session",
			prompt: ALIGNMENT_ONLY,
		})
		expect(boundary.kind).toBe("admit")
	})

	it("rejection leaves older active work untouched (no clearTaskForOperation on a refused start)", async () => {
		const harness = makeCoordinator()
		const sessionId = await harness.coordinator.initTask(N01_TEXT)
		expect(sessionId).toBeUndefined()
		expect(harness.options.clearTaskForOperation).not.toHaveBeenCalled()
		expect(harness.options.clearTask).not.toHaveBeenCalled()
		expect(harness.options.sessions.startNewSession).not.toHaveBeenCalled()
		expect(harness.options.setTask).not.toHaveBeenCalled()
		expect(hasStructuredActEnvelope(N01_TEXT)).toBe(true)
	})

	it("K01 accepted through the real coordinator start path (accepted start reached, not executed)", async () => {
		const harness = makeCoordinator()
		const sessionId = await harness.coordinator.initTask(K01_TEXT)
		expect(sessionId).toEqual(expect.any(String))
		expect(harness.options.clearTaskForOperation).toHaveBeenCalledOnce()
		expect(harness.options.sessions.startNewSession).toHaveBeenCalledOnce()
	})
})
