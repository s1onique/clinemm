/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01a) — THE CONNECTED OPERATOR SOURCE-TO-START
 * AUTHORITY INGRESS.
 *
 * THE DEFECT THIS WITNESSES (C3 review)
 * -------------------------------------
 * C3 made the per-task applicability scope TRAVEL WITH THE REQUEST
 * (`TWLTaskApplicabilityRequest` threaded from `SdkController.initTask` into
 * `SdkTaskStartCoordinator.initTask`). The transport was real, but NO REAL
 * PRODUCER ever supplied it: `core/controller/task/newTask.ts` called
 * `controller.initTask(...)` with six positional arguments, so the eighth
 * (`taskApplicability`) was always `undefined` and the only POSITIVE lane
 * remained the process-global `CLINEMM_TWL_TASK_SCOPE` environment override.
 *
 * REAL SEAMS DRIVEN HERE (nothing re-implemented, no helper arm):
 *   NewTaskRequest.task_scope                       <-- the OPERATOR surface
 *     -> newTask(controller, request)               <-- REAL gRPC handler
 *       -> controller.initTask(...)                 <-- REAL signature forward
 *         -> SdkTaskStartCoordinator.initTask(...)  <-- REAL coordinator
 *           -> resolveAndBindTaskApplicability(...)  <-- REAL ingress
 *             -> VscodeSessionHost attach seam       <-- REAL consumer
 *               -> attachTaskWorkLedgerForStartedSession  <-- committed spec
 *
 * The controller envelope supplies ONLY the authority the production classes
 * require and forwards `initTask` with the EXACT positional mapping
 * `SdkController.initTask` uses (`taskStart.initTask(prompt, images, files,
 * historyItem, taskSettings, modelProfileId, taskApplicability)`).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT a live installed-extension trace.
 */

import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { ClineCoreStartInput } from "@cline/core"
import { NewTaskRequest } from "@shared/proto/cline/task"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

const SUBJECT_ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], {
	cwd: resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.."),
	encoding: "utf8",
}).trim()

const clineCore = vi.hoisted(() => {
	const state: { prepare?: () => Promise<{ applyToStartSessionInput: (input: unknown) => Promise<unknown> }> } = {}
	const fakeInner = {
		runtimeAddress: undefined,
		subscribe: () => () => {},
		start: async (input: { config: { sessionId: string } }) => ({ sessionId: input.config.sessionId }),
		stop: async () => undefined,
		dispose: async () => undefined,
		send: async () => undefined,
		updateSessionModel: async () => undefined,
		getAccumulatedUsage: async () => ({ usage: {} }),
		abort: async () => undefined,
		captureHostOwnershipFacts: () => null,
		get: () => undefined,
	}
	return {
		state,
		create: (options: { prepare?: () => Promise<never> }) => {
			if (options.prepare) state.prepare = options.prepare as never
			return Promise.resolve(fakeInner)
		},
		latestPrepare: () => state.prepare,
	}
})

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, ClineCore: { create: clineCore.create } }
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

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => true,
		workspace: { getWorkspacePaths: async () => ({ paths: [SUBJECT_ROOT] }) },
	},
}))

import { newTask } from "@/core/controller/task/newTask"
import { SdkTaskStartCoordinator } from "../sdk-task-start-coordinator"
import { TaskOperationFence } from "../task-operation-fence"
import { disposeTaskWorkLedgerBinding, getTaskWorkLedgerBinding } from "../task-work-ledger/session-host"
import { peekTaskApplicability } from "../task-work-ledger/task-applicability"
import { VscodeSessionHost } from "../vscode-session-host"

const ENV_KEYS = [
	"HOME",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_TWL_EXECUTABLE_QUALIFICATION",
	"CLINEMM_TWL_LOCAL_QUALIFICATION",
	"CLINEMM_TWL_TASK_SCOPE",
	"CLINEMM_RUNTIME_PROFILE",
] as const

const envSnapshot: Record<string, string | undefined> = {}

let root = ""
let startSeam: StartSeam | undefined
/**
 * ONE shared task-operation fence, exactly as the production controller owns a
 * single fence for every task operation it starts. A competing start ADVANCES
 * it, which is what supersedes an in-flight start.
 */
let fence: TaskOperationFence
const sessionIds: string[] = []

async function installProductSeam(): Promise<StartSeam> {
	clineCore.state.prepare = undefined
	await VscodeSessionHost.create({
		// biome-ignore lint/suspicious/noExplicitAny: minimal MCP hub surface for the tool builder
		mcpHub: { getServers: () => [] } as any,
		// biome-ignore lint/suspicious/noExplicitAny: the SDK boundary is stubbed above
		telemetry: {} as any,
	})
	const prepare = clineCore.latestPrepare()
	if (!prepare) throw new Error("VscodeSessionHost.create did not install the start-input seam")
	const bootstrap = await prepare()
	return bootstrap.applyToStartSessionInput as StartSeam
}

function committedExecutableObligations(sessionId: string): string[] {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) return []
	return binding.coordinator
		.model()
		.items.filter((item) => item.assuranceRequirement === "executable_verification")
		.map((item) => item.itemId)
		.sort()
}

/**
 * THE PRODUCTION TASK-START COORDINATOR, reached through the REAL operator
 * surface. The authority envelope below is the one the production classes
 * require; `sessions.startNewSession` drives the REAL product attach seam for
 * the session id the coordinator just allocated.
 */
function productionCoordinator(onBuild?: () => Promise<void>): {
	coordinator: SdkTaskStartCoordinator
	allocated: () => string | undefined
} {
	const seam = startSeam
	if (!seam) throw new Error("the product seam was not installed")
	let allocated: string | undefined

	const coordinator = new SdkTaskStartCoordinator({
		stateManager: {
			getGlobalSettingsKey: (key: string) => (key === "mode" ? "act" : undefined),
		} as never,
		sessions: {
			trackSessionStart: async (operation: () => Promise<unknown>) => operation(),
			startNewSession: async (startInput: { config?: { sessionId?: string } }) => {
				allocated = startInput?.config?.sessionId
				if (!allocated) throw new Error("the coordinator did not allocate a session id")
				sessionIds.push(allocated)
				// THE REAL ATTACH SEAM, driven for the session id the coordinator
				// allocated — exactly what the production lifecycle does.
				await seam({
					prompt: "Establish the mandatory executable engineering obligations of this subject.",
					config: {
						sessionId: allocated,
						cwd: SUBJECT_ROOT,
						providerId: "anthropic",
						modelId: "claude-sonnet-4-6",
					},
				} as unknown as ClineCoreStartInput)
				return {
					status: "started" as const,
					startResult: { sessionId: allocated },
					sdkHost: { send: () => undefined },
				}
			},
			fireAndForgetSend: () => undefined,
		} as never,
		messages: { appendAndEmit: () => undefined, emitSessionEvents: () => undefined } as never,
		taskHistory: {
			findHistoryItem: () => undefined,
			updateTaskHistory: async () => [],
			updateTaskHistoryItem: async () => undefined,
		} as never,
		sessionConfigBuilder: {
			build: async () => {
				if (onBuild) await onBuild()
				return { providerId: "anthropic", modelId: "claude-sonnet-4-6" }
			},
		} as never,
		resolveSessionAutoApprovalOverride: () => "none",
		taskOperationFence: fence,
		buildStartSessionInput: (config, startInput) => ({ config, prompt: startInput.prompt, interactive: true }) as never,
		createHistoryItemFromSession: (id, task, modelId, cwd) => ({
			id,
			task,
			ts: 1,
			tokensIn: 0,
			tokensOut: 0,
			totalCost: 0,
			modelId,
			cwdOnTaskInitialization: cwd,
		}),
		clearTask: async () => undefined,
		clearTaskForOperation: async () => undefined,
		setTask: () => undefined,
		onAskResponse: async () => undefined,
		onCancelTask: async () => undefined,
		getWorkspaceRoot: async () => SUBJECT_ROOT,
		createTempSessionHost: async () => ({ readMessages: async () => [], dispose: async () => undefined }) as never,
		loadInitialMessages: async () => [],
		resolveContextMentions: async (text: string) => text,
		isClineManagedProviderActive: () => false,
		emitClineAuthError: () => undefined,
		postStateToWebview: async () => undefined,
		setTurnPhase: () => undefined,
	})

	return { coordinator, allocated: () => allocated }
}

/**
 * The controller envelope: supplies the authority `newTask` reads and forwards
 * `initTask` with the EXACT positional mapping the production
 * `SdkController.initTask` uses.
 */
function controllerEnvelope(coordinator: SdkTaskStartCoordinator) {
	return {
		stateManager: {
			getGlobalSettingsKey: () => ({ version: 1, enableNotifications: false, actions: {} }),
		},
		async initTask(
			prompt?: string,
			images?: string[],
			files?: string[],
			historyItem?: never,
			taskSettings?: never,
			_cloudTarget?: never,
			modelProfileId?: string,
			taskApplicability?: Parameters<SdkTaskStartCoordinator["initTask"]>[6],
		): Promise<string | undefined> {
			return coordinator.initTask(prompt, images, files, historyItem, taskSettings, modelProfileId, taskApplicability)
		},
	} as never
}

/** Drive the REAL operator gRPC handler with an optional operator scope token. */
async function operatorNewTask(taskScope?: string, onBuild?: () => Promise<void>): Promise<string | undefined> {
	const { coordinator, allocated } = productionCoordinator(onBuild)
	const request = NewTaskRequest.create({
		text: "Establish the mandatory executable engineering obligations of this subject.",
		...(taskScope !== undefined ? { taskApplicabilityScope: taskScope } : {}),
	} as never)
	await newTask(controllerEnvelope(coordinator) as never, request)
	return allocated()
}

beforeEach(async () => {
	root = mkdtempSync(join(tmpdir(), "twl-tac01-c4-ingress-"))
	mkdirSync(root, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]

	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	// NO process-global scope override: the positive lane must come from the
	// operator's own per-request choice, never from the launch environment.
	delete process.env.CLINEMM_TWL_TASK_SCOPE
	delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
	delete process.env.CLINEMM_TWL_LOCAL_QUALIFICATION

	fence = new TaskOperationFence()
	startSeam = await installProductSeam()
})

afterEach(() => {
	for (const sessionId of sessionIds) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// a fixture that failed closed must not mask the assertion
		}
	}
	sessionIds.length = 0
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
})

describe("A01 — the operator's own per-request scope reaches the real attach seam", () => {
	it("A01-GREEN-1: operator `engineering` on the new-task request commits the dogfood mandatory spec", async () => {
		const sessionId = await operatorNewTask("engineering")
		expect(sessionId).toBeDefined()
		const decision = peekTaskApplicability(sessionId)
		expect(decision?.kind).toBe("ENGINEERING")
		expect(decision?.source).toBe("operator_task_scope")

		expect(committedExecutableObligations(sessionId as string)).toContain("repository-hygiene")
		expect(getTaskWorkLedgerBinding(sessionId as string)?.coordinator.model().qualificationRequirement).toBe(
			"executable_qualification_required",
		)
	})

	it("A01-GREEN-2: operator `answer-only` commits NO automatic engineering obligation", async () => {
		const sessionId = await operatorNewTask("answer-only")
		expect(peekTaskApplicability(sessionId)?.kind).toBe("ANSWER_ONLY")
		expect(committedExecutableObligations(sessionId as string)).toEqual([])
		expect(getTaskWorkLedgerBinding(sessionId as string)?.coordinator.model().qualificationRequirement).not.toBe(
			"executable_qualification_required",
		)
	})

	it("A01-GREEN-3: an ABSENT operator scope stays UNESTABLISHED — never an engineering grant", async () => {
		const sessionId = await operatorNewTask(undefined)
		expect(peekTaskApplicability(sessionId)?.kind).toBe("UNESTABLISHED")
		expect(peekTaskApplicability(sessionId)?.source).toBe("unestablished_default")
		expect(committedExecutableObligations(sessionId as string)).toEqual([])
	})

	it("A01-GREEN-4: an unrecognised operator token grants nothing (UNESTABLISHED, no automatic check)", async () => {
		const sessionId = await operatorNewTask("make-it-engineering-please")
		expect(peekTaskApplicability(sessionId)?.kind).toBe("UNESTABLISHED")
		expect(committedExecutableObligations(sessionId as string)).toEqual([])
	})

	it("A01-COMPETING: a competing start supersedes an in-flight start; its scope never transfers", async () => {
		let releaseFirstStart: () => void = () => undefined
		let markFirstBuildEntered: () => void = () => undefined
		const firstBuildEntered = new Promise<void>((resolve) => {
			markFirstBuildEntered = resolve
		})
		const holdFirstBuild = new Promise<void>((resolve) => {
			releaseFirstStart = resolve
		})
		let gatedOnce = false

		// The FIRST operator request carries a POSITIVE engineering scope and is
		// held inside session-config build (the real awaiting boundary).
		const firstPromise = operatorNewTask("engineering", async () => {
			if (gatedOnce) return
			gatedOnce = true
			markFirstBuildEntered()
			await holdFirstBuild
		})
		await firstBuildEntered

		// A COMPETING operator start is issued while the first is still in flight.
		// `initTask` begins a new task-operation token, which supersedes the first.
		const competing = await operatorNewTask("answer-only")
		expect(competing).toBeDefined()

		releaseFirstStart()
		const superseded = await firstPromise

		// The superseded start never reached allocation or the attach seam, so the
		// engineering scope it carried was never bound to any session.
		expect(superseded).toBeUndefined()
		// The competing task keeps ITS OWN scope — the superseded request's
		// engineering scope did not transfer.
		expect(peekTaskApplicability(competing)?.kind).toBe("ANSWER_ONLY")
		expect(committedExecutableObligations(competing as string)).toEqual([])
	})

	it("A01-NO-TRANSFER: one request's engineering scope cannot transfer to a second operator task", async () => {
		const first = await operatorNewTask("engineering")
		expect(peekTaskApplicability(first)?.kind).toBe("ENGINEERING")

		const second = await operatorNewTask(undefined)
		expect(second).not.toBe(first)
		expect(peekTaskApplicability(second)?.kind).toBe("UNESTABLISHED")
		expect(committedExecutableObligations(second as string)).toEqual([])
	})
})
