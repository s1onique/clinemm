/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C1 (W1) — P15 committed approval projection and
 * P13 owned-pending conservation: HOST PRODUCER half (Form B split witness).
 *
 * WHY TWO FILES
 * -------------
 * The host producer (`apps/vscode`, node env) has no React/jsdom; the
 * committed webview view can only be observed in the real React receiver
 * (`apps/vscode/webview-ui`, jsdom + @testing-library/react). The repository's
 * established Form B pattern (ACT-CLINEMM-BJCC-05-C1) splits the witness into a
 * HOST PRODUCER that writes the REAL wire artifact and a WEBVIEW CONSUMER that
 * reads ONLY that artifact and drives the REAL reception path. This is the
 * host producer.
 *
 * WHAT IS REAL (no substitution)
 * ------------------------------
 *   - `buildSdkControllerResolveHostAuthorization` /
 *     `buildSdkControllerPathAuthorityEvidence` /
 *     `buildSdkControllerEvaluateCommandToolApproval` — the production-owned
 *     authorization closures (the same factories the `Controller` constructor
 *     registers), driven by the real filesystem / realpath.
 *   - `SdkInteractionCoordinator.handleRequestToolApproval` — the production
 *     approval authority that opens the pending approval and mints the ask row
 *     (`buildToolApprovalAskMessage`, `ask: "command"`).
 *   - `SdkMessageCoordinator` + `createTaskProxy` — the production transcript.
 *   - `SdkController.prototype.flushStateToWebview` — the production state
 *     publisher: `getStateToPostToWebview` (real snapshot producer, called on
 *     the prototype with a fixture `this`) -> `sendStateUpdate` (real transport
 *     serializer) -> the real gRPC state subscription registered by
 *     `subscribeToState`. `stateJson` is the real wire payload.
 *   - `MessageIdMinter` / `MessageTranslatorState` / `TurnStateTracker` — the
 *     real stamp authorities (`stateVersion`, `epoch`, `turnState`).
 *   - `core/controller/task/askResponse` (real gRPC response handler) ->
 *     `TaskProxy.handleWebviewAskResponse` -> `SdkFollowupCoordinator.askResponse`
 *     -> `SdkInteractionCoordinator.resolvePendingToolApproval` — the real
 *     response ingress and settlement.
 *   - `AgentRuntime` (real SDK runtime) — dispatch admission counter.
 *
 * WHAT IS SUBSTITUTED (declared)
 * ------------------------------
 *   - the model provider transport (a scripted AgentModel) and the OS process
 *     behind the tool executor (a counted executor returning fixture text).
 *   - the `SdkController` instance itself: a fixture `this` carries the
 *     production collaborators (real TaskProxy, real minter/tracker/translator,
 *     inert StateManager reader, stable active-session read). The production
 *     prototype methods (`getStateToPostToWebview`, `capturePublishedTaskState`,
 *     `flushStateToWebview`) are invoked UNMODIFIED on that fixture.
 *   - the extension-host workspace API (`getWorkspacePaths`/`getWorkspaceRoot`
 *     return the real fixture workspace root).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT LIVE. Dispatch admission only —
 * no OS process launch is claimed.
 */
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { basename, join, resolve } from "node:path"
import { AgentRuntime, type AgentTool } from "@cline/agents"
import type { SandboxMode } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { subscribeToState } from "@core/controller/state/subscribeToState"
import { askResponse as handleAskResponse } from "@core/controller/task/askResponse"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { validateProjectionArtifact } from "@shared/aa01-c3c3c2-projection-artifact"
import { approvalRequestIdFields, captureActionableApprovalRequestId } from "@shared/approval-response-emission"
import type { ExtensionState } from "@shared/ExtensionMessage"
import { EmptyRequest } from "@shared/proto/cline/common"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { resolveActiveTemporaryExternalCanonicalRootsFromBackingFile } from "@shared/storage/temporaryExternalPathAuthorities"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { PublishedTaskStateStore } from "../published-task-state"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
	Controller as SdkController,
} from "../SdkController"
import { SdkFollowupCoordinator } from "../sdk-followup-coordinator"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { SessionAutoApprovalStore } from "../session-auto-approval"
import { createTaskProxy, type TaskProxy } from "../task-proxy"
import { TurnStateTracker } from "../turn-state-tracker"

// The REAL `subscribeToState` module imports the telemetry singleton (needs a
// HostProvider). The telemetry call is irrelevant to the publication contract;
// the incumbent publication-boundary suite stubs it the same way.
vi.mock("@/services/telemetry", () => ({
	telemetryService: { captureGrpcResponseSize: () => {} },
}))
vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

// HARNESS PREREQUISITES (declared): the production snapshot producer reads
// `ClineEnv.config()` (throws until `ClineEndpoint.initialize()` ran in a real
// extension host) and the banner service. Same stubs as the incumbent host
// producer (`connected-projection-host-producer.bjcc05c1.test.ts`). No
// producer logic is bypassed; stubbed banners are EMPTY (the production value
// when nothing is active).
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({
			apiBaseUrl: "https://api.cline.bot",
			appBaseUrl: "https://app.cline.bot",
			environment: "test",
		}),
	},
	ClineEndpoint: {
		initialize: vi.fn(),
		get instance() {
			return undefined
		},
		config: () => ({ isSelfHosted: () => false }),
		isSelfHosted: () => false,
	},
}))
vi.mock("../../services/banner/BannerService", () => ({
	BannerService: {
		get: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		initialize: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		reset: vi.fn(),
	},
}))

const REPO_ROOT = resolve(__dirname, "../../../../..")

// F02 (ACT-CLINEMM-VTK-AA-01-C3-C3-C2): the paired qualification runner passes
// an ISOLATED, FRESH run directory + run identity through the environment. A
// standalone run still mints a fresh isolated directory, so a stale or static
// artifact from a previous run can never be consumed by the qualification route.
const RUN_DIR_ENV = process.env.AA01_PROJECTION_RUN_DIR
const ARTIFACT_DIR =
	typeof RUN_DIR_ENV === "string" && RUN_DIR_ENV.length > 0
		? RUN_DIR_ENV
		: mkdtempSync(join(REPO_ROOT, "tmp", "aa01c3c3c2-run-"))
const RUN_ID = process.env.AA01_PROJECTION_RUN_ID ?? basename(ARTIFACT_DIR)
const ARTIFACT_PATH = join(ARTIFACT_DIR, "artifact.json")

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

let workspaceRoot: string
let insideDir: string
let pkgPath: string

beforeAll(() => {
	workspaceRoot = realpathSync(process.cwd())
	mkdirSync(join(workspaceRoot, ".factory/tmp"), { recursive: true })
	insideDir = mkdtempSync(join(workspaceRoot, ".factory/tmp/aa01c3c3c1-"))
	pkgPath = join(insideDir, "package.json")
	writeFileSync(pkgPath, '{ "name": "aa01c3c3c1-witness", "private": true }\n', "utf8")
})

afterAll(() => {
	try {
		rmSync(insideDir, { recursive: true, force: true })
	} catch {
		// best effort
	}
})

// ---------------------------------------------------------------------------
// Deterministic model double (provider boundary only)
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		const events = step ? step() : []
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function toolCallStep(toolCallId: string, input: unknown, toolName = "run_commands"): () => AgentModelEvent[] {
	return () => [
		{ type: "tool-call-delta", toolCallId, toolName, input },
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
}

/** Inert StateManager reader: every unrelated key is absent. */
function inertStateManager(): never {
	const target: Record<string, unknown> = {
		getApiConfiguration: () => ({}),
		getRemoteConfigSettings: () => undefined,
	}
	return new Proxy(target, {
		get(source, property) {
			if (property in source) {
				return (source as Record<string | symbol, unknown>)[property as string]
			}
			if (typeof property === "string" && property.startsWith("get")) {
				return () => undefined
			}
			return undefined
		},
	}) as never
}

// ---------------------------------------------------------------------------
// The composed host seam
// ---------------------------------------------------------------------------

interface WireFrame {
	label: string
	stateJson: string
	sha256: string
	stateVersion: number | undefined
	epoch: number | undefined
	turnPhase: string | undefined
}

interface ExecutorAdmission {
	toolCallId: string
	input: unknown
}

interface DecisionRecord {
	toolCallId: string | undefined
	approved: boolean | undefined
	kind: string | undefined
	source: string | undefined
	reason: string | undefined
}

async function buildHostSeam(sessionId: string) {
	const store = new SessionAutoApprovalStore()
	const settings = {
		persisted: DEFAULT_AUTO_APPROVAL_SETTINGS as AutoApprovalSettings,
		sandboxMode: undefined as SandboxMode | undefined,
	}
	const minter = new MessageIdMinter()
	const turnStateTracker = new TurnStateTracker(minter)
	const messageTranslatorState = new MessageTranslatorState(minter)
	const backingFilePath = join(insideDir, `globalState-${Math.random().toString(36).slice(2)}.json`)

	// --- the REAL production state subscription (gRPC state stream) ---
	const frames: WireFrame[] = []
	const frameWaiters: Array<() => void> = []
	let publishLabel = "subscription_initial"
	const responseStream = async (response: { stateJson?: string }, _isLast: boolean): Promise<void> => {
		if (typeof response.stateJson !== "string") return
		const parsed = JSON.parse(response.stateJson) as ExtensionState
		frames.push({
			label: publishLabel,
			stateJson: response.stateJson,
			sha256: sha256(response.stateJson),
			stateVersion: parsed.stateVersion,
			epoch: parsed.epoch,
			turnPhase: parsed.turnState?.phase,
		})
		for (const waiter of frameWaiters.splice(0, frameWaiters.length)) waiter()
	}
	const waitForFrames = async (count: number): Promise<void> => {
		while (frames.length < count) {
			await new Promise<void>((resolveFrame) => frameWaiters.push(resolveFrame))
		}
	}

	// --- production transcript + real response routing ---
	const queuedFollowUps: Array<{ sessionId: string; prompt: string }> = []
	const activeSession = {
		sessionId,
		isRunning: true,
		sdkHost: { pendingPrompts: async () => [] as unknown[] },
	}

	let taskProxy: TaskProxy
	let coordinator: SdkInteractionCoordinator
	let followups: SdkFollowupCoordinator

	const onAskResponse = async (
		text?: string,
		images?: string[],
		files?: string[],
		approvalRequestId?: string,
	): Promise<void> => {
		// EXACTLY the production `SdkController.askResponse` handoff: the
		// response type is the persisted `taskState.askResponse` the task proxy
		// recorded from the gRPC handler, the phase is the pre-submit phase, and
		// the occurrence-bound approval identity rides verbatim.
		await followups.askResponse(
			text,
			images,
			files,
			taskProxy.taskState.askResponse,
			turnStateTracker.currentPhase,
			approvalRequestId,
		)
	}
	taskProxy = createTaskProxy(sessionId, onAskResponse, async () => undefined)
	const task = taskProxy
	const messages = new SdkMessageCoordinator({ getTask: () => task })

	followups = new SdkFollowupCoordinator({
		interactions: {
			resolvePendingToolApproval: (
				prompt: string | undefined,
				responseType: string | undefined,
				images?: string[],
				files?: string[],
				approvalRequestId?: string,
			) => coordinator.resolvePendingToolApproval(prompt, responseType as never, images, files, approvalRequestId),
			resolvePendingAskQuestion: (prompt: string | undefined, images?: string[], files?: string[]) =>
				coordinator.resolvePendingAskQuestion(prompt, images, files),
		},
		sessions: {
			getActiveSession: () => activeSession,
			setRunning: () => undefined,
			fireAndForgetSend: (_sdkHost: unknown, sid: string, prompt: string) => {
				queuedFollowUps.push({ sessionId: sid, prompt })
			},
		},
		getTask: () => task,
		runExclusive: async (operation: () => Promise<void>) => {
			await operation()
		},
		resolveContextMentions: async (text: string) => text,
		postStateToWebview: async () => undefined,
	} as never)

	// --- the REAL publisher: SdkController prototype methods on a fixture `this` ---
	const publishedTaskState = new PublishedTaskStateStore()
	const publisherThis: Record<string, unknown> = {
		context: {
			workspaceState: { get: () => undefined, update: () => undefined },
			globalStorageUri: { fsPath: "/tmp" },
			subscriptions: [],
		},
		task,
		sessions: { getActiveSession: () => activeSession },
		messageTranslatorState,
		turnStateTracker,
		stateManager: inertStateManager(),
		mcpHub: undefined,
		backgroundCommandRunning: false,
		backgroundCommandTaskId: undefined,
		backgroundCommandJobStates: {},
		backgroundCommandJobOwners: {},
		foregroundCommands: { isRunning: false },
		isRemoteConfigAvailable: false,
		currentRemoteConfigRevision: 0,
		ensureWorkspaceManager: async () => undefined,
		modelProfilesOwner: undefined,
		workingContextHostCapture: undefined,
		taskHistory: { listHistory: async () => [] },
		taskTelemetry: { get: () => undefined },
		sessionAutoApproval: { snapshot: () => ({ override: undefined, sessionId: undefined, armed: false }) },
		sessionEvents: undefined,
		cloud: {
			getCurrentTaskInfo: () => undefined,
			getCloudModelId: () => undefined,
			nextCloudModelId: () => undefined,
			clinePassSubscribed: () => false,
		},
		cloudTaskTarget: { view: () => undefined },
		getLocalShadowProjection: () => undefined,
		getLocalShadowPhase: () => undefined,
		getLocalShadowTurnSeqForPhase: () => undefined,
		projectCacheTelemetryForPublication: () => undefined,
		computeMycTelemetryProjection: () => undefined,
		computeMycPrimeAutomationProjection: () => undefined,
		getWorkspaceRoot: async () => workspaceRoot,
		getNoWorkspaceFallback: async () => workspaceRoot,
		publishedTaskState,
	}
	const prototype = SdkController.prototype as unknown as {
		getStateToPostToWebview: (this: unknown) => Promise<ExtensionState>
		flushStateToWebview: (this: unknown) => Promise<void>
		capturePublishedTaskState: (this: unknown, state: ExtensionState) => void
	}
	publisherThis.getStateToPostToWebview = () => prototype.getStateToPostToWebview.call(publisherThis)
	publisherThis.capturePublishedTaskState = (state: ExtensionState) =>
		prototype.capturePublishedTaskState.call(publisherThis, state)

	let pendingPostLabel = "unlabelled_post"
	const postStateToWebview = async (): Promise<void> => {
		publishLabel = pendingPostLabel
		await prototype.flushStateToWebview.call(publisherThis)
	}
	const publish = async (label: string): Promise<WireFrame> => {
		const before = frames.length
		pendingPostLabel = label
		await postStateToWebview()
		if (frames.length === before) {
			await waitForFrames(before + 1)
		}
		return frames[frames.length - 1]!
	}

	// Register the REAL state subscription (the initial frame is the
	// subscription's own initial snapshot, labelled `subscription_initial`).
	await subscribeToState(
		{
			getStateToPostToWebview: async () =>
				({ stateVersion: 0, epoch: 0, clineMessages: [], turnState: { phase: "idle", seq: 0 } }) as never,
		} as never,
		EmptyRequest.create({}),
		responseStream as never,
	)

	// --- the REAL production authorization closures ---
	const decisions: DecisionRecord[] = []
	const productionResolveHostAuthorization = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => settings.persisted,
		getSessionId: () => sessionId,
		getOverride: (sid) => store.getOverride(sid),
		resolveActiveTemporaryExternalCanonicalRoots: () =>
			resolveActiveTemporaryExternalCanonicalRootsFromBackingFile({ backingFilePath }),
		buildPathAuthorityEvidence: (toolInput, temporaryExternalCanonicalRoots) =>
			buildSdkControllerPathAuthorityEvidence({
				toolInput,
				temporaryExternalCanonicalRoots,
				getLastKnownWorkspaceRoot: () => workspaceRoot,
				getWorkspacePaths: async () => [workspaceRoot],
				getWorkspaceRoot: async () => workspaceRoot,
			}),
		mcpHub: undefined,
		resolveSandboxMode: () => settings.sandboxMode,
	})
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => productionResolveHostAuthorization(toolName, requestInput),
		getHelper: () => ({ invoke: async (_input: unknown) => null }) as never,
	})
	const evaluateCommandToolApproval = async (request: ToolApprovalRequest) => {
		const result = await callback({
			sessionId,
			toolName: request.toolName,
			input: request.input,
		})
		if (result !== undefined) {
			decisions.push({
				toolCallId: request.toolCallId,
				approved: result.approved,
				kind: result.decision?.kind,
				source: result.decision?.source,
				reason: result.decision?.reason,
			})
		}
		return result ?? undefined
	}

	coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => sessionId,
		postStateToWebview,
		getMinter: () => minter,
		setTurnPhase: (phase, anchorTs, writerId) =>
			turnStateTracker.setWithWriter(phase, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
				taskId: sessionId,
				epoch: minter.epoch,
			}),
		recordApprovedToolMessage: (toolCallId, messageTs) =>
			messageTranslatorState.recordApprovedToolMessageTs(toolCallId, messageTs),
		recordDeniedToolApproval: (toolCallId, toolName, reason) =>
			messageTranslatorState.recordDeniedToolApproval(toolCallId, toolName, reason),
		evaluateCommandToolApproval,
		getCwd: () => workspaceRoot,
	})

	// --- the REAL SDK runtime + counted executor (dispatch admission) ---
	const executorInvocations: ExecutorAdmission[] = []
	const executor = vi.fn(async (input: unknown, context: AgentToolContext) => {
		executorInvocations.push({
			toolCallId: String((context as { toolCallId?: string }).toolCallId ?? ""),
			input,
		})
		return { output: `fixture read: ${pkgPath}` }
	})
	const tool = {
		name: "run_commands",
		description: "Run shell commands",
		inputSchema: { type: "object" },
		execute: executor,
	} as unknown as AgentTool

	const buildRuntime = (steps: Array<() => AgentModelEvent[]>): AgentRuntime =>
		new AgentRuntime({
			sessionId,
			agentId: "agent-aa01-c3c3c1",
			conversationId: "conv-aa01-c3c3c1",
			model: new ScriptedModel(steps),
			tools: [tool],
			// The runtime calls requestToolApproval only when the resolved
			// policy disables auto-approval (agent-runtime.ts approval gate).
			toolPolicies: { "*": { autoApprove: false } },
			requestToolApproval: (request) => coordinator.handleRequestToolApproval(request),
		})

	// --- the REAL response ingress (gRPC handler -> task proxy -> settlement) ---
	const ingressController = { task }
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1: the emitter captures the occurrence
	 * identity from the actionable ask row the action belongs to (last
	 * published message the webview renders), using the shared emission helper.
	 */
	const captureEmittedApprovalRequestId = (): string | undefined => {
		const lastFrame = frames[frames.length - 1]
		if (!lastFrame) return undefined
		const state = JSON.parse(lastFrame.stateJson) as ExtensionState
		const messages = state.clineMessages ?? []
		const lastMessage = messages[messages.length - 1]
		return captureActionableApprovalRequestId(lastMessage)
	}
	const deliverIngress = async (responseType: "yesButtonClicked" | "noButtonClicked" | "messageResponse", text?: string) => {
		await handleAskResponse(
			ingressController as never,
			AskResponseRequest.create({
				...(text === undefined ? { responseType } : { responseType, text }),
				...approvalRequestIdFields(captureEmittedApprovalRequestId()),
			}),
		)
	}

	return {
		store,
		settings,
		minter,
		turnStateTracker,
		messageTranslatorState,
		frames,
		waitForFrames,
		setNextPostLabel: (label: string) => {
			pendingPostLabel = label
		},
		publish,
		task,
		messages,
		coordinator,
		decisions,
		executorInvocations,
		executor,
		buildRuntime,
		deliverIngress,
		queuedFollowUps,
	}
}

function testedSourceIdentity(): {
	head: string
	tree: string
	trackedClean: boolean
} {
	const exec = (args: string[]): string =>
		// biome-ignore lint/suspicious/noExplicitAny: node child_process at the test boundary
		(require("node:child_process") as any).execFileSync("git", args, { cwd: REPO_ROOT, encoding: "utf8" }).trim()
	const porcelain = exec(["status", "--porcelain", "--untracked-files=no"])
	return {
		head: exec(["rev-parse", "HEAD"]),
		tree: exec(["rev-parse", "HEAD^{tree}"]),
		trackedClean: porcelain.length === 0,
	}
}

function askCards(state: ExtensionState): Array<{ ts?: number; ask?: string; text?: string }> {
	return (state.clineMessages ?? []).filter((m) => m.type === "ask")
}

describe("ACT-CLINEMM-VTK-AA-01-C3-C3-C1 W1 committed approval projection — host producer", () => {
	it("Q15-1/Q15-2/Q15-3/Q13-1/Q13-2: real host authorization -> real pending -> real wire frames -> real ingress settlement -> executor admission counts", async () => {
		const SESSION_ID = "task-aa01-c3c3c1"
		const seam = await buildHostSeam(SESSION_ID)

		// ---------------- Q15-1: occurrence A opens a manual pending ----------------
		const commandA = `head -20 ${pkgPath}`
		const toolCallIdA = "tc_aa01c3c3c1_A"
		seam.setNextPostLabel("Q15-1_A_pending")
		const runtimeA = seam.buildRuntime([
			toolCallStep(toolCallIdA, { command: commandA, requires_approval: false }),
			finishStep,
		])
		const beforeA = seam.frames.length
		const runA = runtimeA.run("occurrence A under the persisted manual base")
		await seam.waitForFrames(beforeA + 1)

		const frameAPending = seam.frames[seam.frames.length - 1]!
		expect(frameAPending.label).toBe("Q15-1_A_pending")
		const stateAPending = JSON.parse(frameAPending.stateJson) as ExtensionState
		const askA = askCards(stateAPending).find((m) => m.ask === "command")
		expect(askA).toBeDefined()
		expect(askA?.text).toBe(commandA)
		const messageTsA = askA!.ts as number
		expect(typeof messageTsA).toBe("number")
		expect(stateAPending.turnState?.phase).toBe("awaiting_approval")
		expect(stateAPending.turnState?.anchorTs).toBe(messageTsA)
		// authorization really ran and produced ASK (no auto grant)
		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0]).toMatchObject({ toolCallId: toolCallIdA, approved: false, kind: "ask" })
		// zero executor admissions while the approval is pending
		expect(seam.executorInvocations).toHaveLength(0)

		// ---------------- Q15-2: matching NO settles A rejected ----------------
		await seam.deliverIngress("noButtonClicked")
		const resultA = await runA
		expect(resultA.status).toBe("completed")
		expect(seam.executorInvocations).toHaveLength(0)
		expect(seam.executor).toHaveBeenCalledTimes(0)
		expect(seam.turnStateTracker.currentPhase).toBe("streaming")

		const frameASettled = await seam.publish("Q15-2_A_settled")
		const stateASettled = JSON.parse(frameASettled.stateJson) as ExtensionState
		expect(stateASettled.turnState?.phase).toBe("streaming")
		// the historical ask card may still be in the transcript (non-actionable)
		expect(askCards(stateASettled).some((m) => m.ts === messageTsA)).toBe(true)
		expect(stateASettled.stateVersion!).toBeGreaterThan(stateAPending.stateVersion!)

		// a delayed/stale A response after settlement cannot grant or dispatch
		await seam.deliverIngress("noButtonClicked")
		expect(seam.executorInvocations).toHaveLength(0)
		expect(seam.decisions).toHaveLength(1)

		// ---------------- Q15-3: distinct occurrence B opens its own pending ----------------
		const commandB = `cat ${pkgPath}`
		const toolCallIdB = "tc_aa01c3c3c1_B"
		seam.setNextPostLabel("Q15-3_B_pending")
		const runtimeB = seam.buildRuntime([
			toolCallStep(toolCallIdB, { command: commandB, requires_approval: false }),
			finishStep,
		])
		const beforeB = seam.frames.length
		const runB = runtimeB.run("occurrence B under the persisted manual base")
		await seam.waitForFrames(beforeB + 1)

		const frameBPending = seam.frames[seam.frames.length - 1]!
		expect(frameBPending.label).toBe("Q15-3_B_pending")
		const stateBPending = JSON.parse(frameBPending.stateJson) as ExtensionState
		const askB = askCards(stateBPending).find((m) => m.ask === "command" && m.text === commandB)
		expect(askB).toBeDefined()
		const messageTsB = askB!.ts as number
		expect(messageTsB).not.toBe(messageTsA)
		expect(stateBPending.turnState?.phase).toBe("awaiting_approval")
		expect(stateBPending.turnState?.anchorTs).toBe(messageTsB)
		expect(seam.decisions).toHaveLength(2)
		expect(seam.decisions[1]).toMatchObject({ toolCallId: toolCallIdB, approved: false, kind: "ask" })
		expect(seam.executorInvocations).toHaveLength(0)

		// ---------------- Q13-1: unrelated publication / response conserve B ----------------
		// (a) an UNRELATED state publication while B awaits its response.
		const frameBAfterUnrelatedPublication = await seam.publish("Q13-1_B_pending_after_unrelated_publication")
		const stateBAfterUnrelatedPublication = JSON.parse(frameBAfterUnrelatedPublication.stateJson) as ExtensionState
		expect(stateBAfterUnrelatedPublication.turnState?.phase).toBe("awaiting_approval")
		expect(stateBAfterUnrelatedPublication.turnState?.anchorTs).toBe(messageTsB)
		expect(askCards(stateBAfterUnrelatedPublication).some((m) => m.ts === messageTsB && m.ask === "command")).toBe(true)
		expect(seam.executorInvocations).toHaveLength(0)

		// (b) an UNRELATED response (typed message) through the REAL ingress:
		// the coordinator leaves the pending approval OPEN and routes the text
		// as a queued follow-up.
		await seam.deliverIngress("messageResponse", "typed while the approval is pending")
		expect(seam.executorInvocations).toHaveLength(0)
		expect(seam.queuedFollowUps.length).toBeGreaterThan(0)
		expect(seam.decisions).toHaveLength(2)
		const frameBAfterUnrelatedResponse = await seam.publish("Q13-1_B_pending_after_unrelated_response")
		const stateBAfterUnrelatedResponse = JSON.parse(frameBAfterUnrelatedResponse.stateJson) as ExtensionState
		expect(stateBAfterUnrelatedResponse.turnState?.phase).toBe("awaiting_approval")
		expect(stateBAfterUnrelatedResponse.turnState?.anchorTs).toBe(messageTsB)
		expect(askCards(stateBAfterUnrelatedResponse).some((m) => m.ts === messageTsB && m.ask === "command")).toBe(true)
		expect(seam.executorInvocations).toHaveLength(0)

		// ---------------- Q15-3: B's own matching YES dispatches exactly once ----------------
		await seam.deliverIngress("yesButtonClicked")
		const resultB = await runB
		expect(resultB.status).toBe("completed")
		expect(seam.executorInvocations).toHaveLength(1)
		expect(seam.executorInvocations[0]).toMatchObject({ toolCallId: toolCallIdB })
		expect(seam.executor).toHaveBeenCalledTimes(1)
		const frameBSettled = await seam.publish("Q15-3_B_settled")
		const stateBSettled = JSON.parse(frameBSettled.stateJson) as ExtensionState
		expect(stateBSettled.turnState?.phase).toBe("streaming")
		expect(stateBSettled.stateVersion!).toBeGreaterThan(stateBPending.stateVersion!)

		// ---------------- Q13-2: single-slot admission scope ----------------
		// The SDK runtime awaits each `requestToolApproval` before dispatching
		// the tool call, so a concurrent second approval request is not
		// reachable from the runtime (serialized by await). The reachable
		// competing event through the REAL ingress is a duplicate response
		// after settlement: it must neither grant nor dispatch again.
		const runtimeSource = readFileSync(resolve(REPO_ROOT, "sdk/packages/agents/src/agent-runtime.ts"), "utf8")
		expect(runtimeSource).toContain("const approval = await this.requestToolApproval(")
		await seam.deliverIngress("yesButtonClicked")
		expect(seam.executorInvocations).toHaveLength(1)
		expect(seam.executor).toHaveBeenCalledTimes(1)
		expect(seam.decisions).toHaveLength(2)

		// ---------------- wire artifact (consumed by the webview consumer) ----------------
		const publishedLabels = [
			"Q15-1_A_pending",
			"Q15-2_A_settled",
			"Q15-3_B_pending",
			"Q13-1_B_pending_after_unrelated_publication",
			"Q13-1_B_pending_after_unrelated_response",
			"Q15-3_B_settled",
		]
		const artifactFrames = publishedLabels.map((label) => {
			const frame = seam.frames.find((candidate) => candidate.label === label)
			if (!frame) throw new Error(`host producer did not publish frame "${label}"`)
			return frame
		})
		const artifact = {
			runId: RUN_ID,
			source: testedSourceIdentity(),
			identities: {
				sessionId: SESSION_ID,
				occurrenceA: { toolCallId: toolCallIdA, messageTs: messageTsA, command: commandA },
				occurrenceB: { toolCallId: toolCallIdB, messageTs: messageTsB, command: commandB },
			},
			frames: artifactFrames,
			observations: {
				q15_1: { decisions: seam.decisions.length, executorAdmissions: 0 },
				q15_2: { settled: "awaiting_approval -> streaming", executorAdmissions: 0 },
				q15_3: { executorAdmissions: 1, toolCallId: toolCallIdB },
				q13_1: { queuedFollowUps: seam.queuedFollowUps.length, executorAdmissionsBeforeOwnResponse: 0 },
				q13_2: { duplicateResponseAdmissions: seam.executorInvocations.length },
			},
		}
		// Self-validate the producer output through the SAME shared contract the
		// consumer + paired runner read, so a malformed/partial frame or a broken
		// occurrence join can never be written as a "qualified" artifact.
		validateProjectionArtifact(artifact, { runId: RUN_ID, source: artifact.source })
		mkdirSync(ARTIFACT_DIR, { recursive: true })
		writeFileSync(ARTIFACT_PATH, JSON.stringify(artifact, null, 2), "utf8")
		expect(seam.frames.filter((f) => f.label.startsWith("Q")).length).toBeGreaterThanOrEqual(publishedLabels.length)
	})
})
