/**
 * ACT-CLINEMM-OPD-01-C4-C1 — COMPOSED PAUSE-DIAGNOSIS HOST HALF (W2).
 *
 * Split-process composition (permitted by the ACT: the webview surfaces are
 * jsdom/React, the host producer/receiver is Node). This file is the HOST half;
 * the WEBVIEW half is
 * `apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/opd01c4c1.composed-pause-diagnosis.test.tsx`.
 *
 * PHASE `produce` (env OPD01C4C1_HOST_PHASE=produce)
 *   Produces the REAL host publications through the genuine C9 terminal/cancel
 *   /current-state route on a REAL `SdkController`:
 *     - C1: applied stagnation stop (REAL AgentRuntime + REAL stagnation policy
 *           + REAL `RuntimeEventAdapter` translation of the producer's own
 *           `run-finished` -> `done`), published via the controller's own
 *           `getStateToPostToWebview()`.
 *     - C2: accepted manual cancel (`controller.cancelTask()`).
 *     - C3: unknown interruption (`done` aborted without retained applied
 *           evidence) -> explicit `unavailable`.
 *   Writes the exact published state bytes (`stateJson`) + identity/digests to
 *   OPD01C4C1_PUBLICATION_ARTIFACT_PATH. Nothing is hand-built: every byte is
 *   the serialized `getStateToPostToWebview()` result.
 *
 * PHASE `receive` (env OPD01C4C1_HOST_PHASE=receive)
 *   Reconstructs the SAME authorized state from the SAME deterministic
 *   production route (digest-compared against the publication artifact), then
 *   feeds the EXACT outbound `grpc_request` bytes the webview half captured at
 *   the platform transport boundary (OPD01C4C1_OUTBOUND_ARTIFACT_PATH) through
 *   the REAL production receiver:
 *
 *     handleGrpcRequest(controller, postMessage, grpc_request)
 *       -> serviceHandlers["cline.TaskService"].askResponse
 *       -> core/controller/task/askResponse
 *       -> controller.task.handleWebviewAskResponse(...)  (observed: wrapped,
 *          delegating to the REAL implementation)
 *       -> TaskProxy.onAskResponse -> controller.askResponse(...)  (the REAL
 *          authorized resume entry point)
 *
 *   Observes: accepted task/session identity, ONE accepted resume dispatch, and
 *   the subsequent genuine publication.
 *
 * EVIDENCE CLASS: COMPOSED REAL_PRODUCTION_SEAM + SYNTHETIC_REAL.
 *   - REAL: SdkController, turn-state tracker + pause-reason resolution,
 *     RuntimeEventAdapter, handleGrpcRequest, the askResponse handler, the
 *     TaskProxy binding, controller.askResponse.
 *   - DOUBLED (disclosed): VSCode host boundary (the incumbent C9 mock set),
 *     the deterministic scripted model transport, `sdkHost` session transport.
 *   - FIXTURE JOIN: `controller.task` is installed with the production
 *     `createTaskProxy(sessionId, onAskResponse -> controller.askResponse,
 *     onCancel -> controller.cancelTask)` binding — the same construction
 *     `SdkController` performs after a session starts. It is NOT a spy/stub.
 *   - NOT LIVE.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import {
	_resetSdkAbortCauseRetention,
	createHostExecutionProgressClassifier,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentRuntimeEvent,
	AgentTool,
	ExecutionStagnationTerminalObservation,
} from "@cline/shared"
import { decideExecutionStagnationTermination } from "@cline/shared"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { URI } from "vscode-uri"

// ============================================================================
// vi.mock — the SAME proven external-boundary mock set as the C9 route.
// ============================================================================

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn(), trace: vi.fn() },
}))

vi.mock("@/services/logging/distinctId", () => ({
	initializeDistinctId: vi.fn(async () => undefined),
	getDistinctId: vi.fn(() => undefined),
	getDeviceId: vi.fn(() => undefined),
	setDistinctId: vi.fn(),
	_GENERATED_MACHINE_ID_KEY: "cline.generatedMachineId",
}))

vi.mock("@/services/mcp/McpHub", () => ({
	McpHub: class {
		getServers = vi.fn(() => [])
		getServersAsMap = vi.fn(() => new Map())
		getAllServers = vi.fn(() => [])
		dispose = vi.fn()
		connectToServer = vi.fn(async () => {})
		disconnectSession = vi.fn(async () => {})
		setToolListChangeCallback = vi.fn()
		setMcpToolObserver = vi.fn()
	},
}))

vi.mock("@/services/account/ClineAccountService", () => ({
	ClineAccountService: {
		getInstance: vi.fn(() => ({
			getUser: vi.fn(async () => undefined),
			fetchOrganizationBillingData: vi.fn(async () => undefined),
		})),
	},
}))

vi.mock("@/services/auth/AuthService", () => ({
	AuthService: {
		getInstance: vi.fn(() => ({
			getState: vi.fn(() => "logged-out"),
			subscribe: vi.fn(() => () => {}),
		})),
	},
	LogoutReason: { USER_INITIATED: "user_initiated" },
}))

vi.mock("@/services/auth/oca/OcaAuthService", () => ({
	OcaAuthService: {
		initialize: vi.fn(() => ({
			handleAuthCallback: vi.fn(async () => {}),
			handleDeauth: vi.fn(async () => {}),
		})),
	},
}))

vi.mock("@/services/banner/BannerService", () => ({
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

vi.mock("@core/storage/disk", () => ({
	getMcpSettingsFilePath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
	ensureMcpServersDirectoryExists: vi.fn(() => "/tmp/mock-mcp-servers"),
	ensureSettingsDirectoryExists: vi.fn(() => "/tmp/mock-settings"),
	resolveDefaultMcpSettingsPath: vi.fn(() => "/tmp/mock-mcp-settings.json"),
}))

// Imports placed AFTER vi.mock so the mocked versions resolve.
import { createHash } from "node:crypto"
import type { ExtensionState } from "@shared/ExtensionMessage"
import { ClineEndpoint } from "@/config"
import { handleGrpcRequest, type PostMessageToWebview } from "@/core/controller/grpc-handler"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import type { GrpcRequest } from "@/shared/WebviewMessage"
import {
	getModelBehaviorTraceRecorder,
	modelBehaviorTraceSink,
	setModelBehaviorTraceEnabled,
} from "../model-behavior-trace-runtime"
import { Controller } from "../SdkController"
import { createTaskProxy } from "../task-proxy"

const RUNTIME_EVENT_ADAPTER_SOURCE = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)

interface RuntimeEventAdapterLike {
	translate(event: unknown): unknown[]
}

let runtimeEventAdapterCtor: (new () => RuntimeEventAdapterLike) | undefined
async function loadRuntimeEventAdapter(): Promise<new () => RuntimeEventAdapterLike> {
	if (runtimeEventAdapterCtor === undefined) {
		const module = (await import(/* @vite-ignore */ RUNTIME_EVENT_ADAPTER_SOURCE)) as {
			RuntimeEventAdapter: new () => RuntimeEventAdapterLike
		}
		runtimeEventAdapterCtor = module.RuntimeEventAdapter
	}
	return runtimeEventAdapterCtor
}

const SESSION_A = "1797838867001_opdc4c1A"

/** The PRODUCTION stagnation policy (apps/vscode/src/sdk/cline-session-factory.ts). */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []

	constructor(private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>>) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			return (async function* () {})()
		}
		return (async function* () {
			for (const event of step(request)) {
				yield event
			}
		})()
	}
}

function inspectRound(toolCallId: string, toolName: string): (request: AgentModelRequest) => Iterable<AgentModelEvent> {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify({ path: "unchanged.txt" }),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishRound(): Iterable<AgentModelEvent> {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
}

const inspectTool: AgentTool = {
	name: "read_files",
	description: "Reads files (inspection only)",
	inputSchema: { type: "object" },
	async execute() {
		return "the same unchanged file contents"
	},
}

interface ProducerResult {
	readonly status: string
	readonly runId: string
	readonly rounds: readonly ExecutionStagnationTerminalObservation[]
	readonly terminations: readonly string[]
	readonly runtimeEvents: readonly AgentRuntimeEvent[]
}

async function produceStagnationStop(sessionId: string, maxRounds = 40): Promise<ProducerResult> {
	const steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent>> = []
	for (let index = 0; index < maxRounds; index += 1) {
		steps.push(inspectRound(`call-${index}`, "read_files"))
	}
	steps.push(finishRound)

	const rounds: ExecutionStagnationTerminalObservation[] = []
	const terminations: string[] = []
	const runtimeEvents: AgentRuntimeEvent[] = []

	const runtime = new AgentRuntime({
		model: new ScriptedModel(steps),
		tools: [inspectTool],
		sessionId,
		modelBehaviorTraceSink,
		executionStagnationPolicy: {
			...PRODUCTION_POLICY,
			classifyToolCall: createHostExecutionProgressClassifier(),
			terminalAuthority: (observation: ExecutionStagnationTerminalObservation) => {
				rounds.push(observation)
				const decision = decideExecutionStagnationTermination(observation, PRODUCTION_POLICY)
				if (decision.kind !== "terminate") {
					return undefined
				}
				terminations.push(decision.reason)
				return { terminate: true as const, reason: decision.reason }
			},
		},
	})
	runtime.subscribe((event) => {
		runtimeEvents.push(event as unknown as AgentRuntimeEvent)
	})
	const result = await runtime.run("Read the file until the stagnation authority stops the run.")
	return {
		status: result.status,
		runId: result.runId,
		rounds,
		terminations,
		runtimeEvents,
	}
}

async function allTranslatedEvents(producer: ProducerResult): Promise<Array<Record<string, unknown>>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	const out: Array<Record<string, unknown>> = []
	for (const event of producer.runtimeEvents) {
		const translated = adapter.translate(event as never) as unknown as Array<Record<string, unknown>>
		for (const legacy of translated) out.push(legacy)
	}
	return out
}

async function doneEventFromProducer(producer: ProducerResult): Promise<Record<string, unknown>> {
	const Adapter = await loadRuntimeEventAdapter()
	const adapter = new Adapter()
	let done: Record<string, unknown> | undefined
	for (const event of producer.runtimeEvents) {
		if (event.type !== "run-finished") continue
		const translated = adapter.translate(event as never) as unknown as Array<Record<string, unknown>>
		for (const legacy of translated) {
			if (legacy.type === "done") done = legacy
		}
	}
	if (!done) {
		throw new Error("the producer emitted no translatable run-finished event")
	}
	return done
}

// ---------------------------------------------------------------------------
// REAL SdkController harness — the ONLY mocked boundary is the VSCode host.
// ---------------------------------------------------------------------------

let isolatedHomeDir: string
let controller: Controller

function makeStubContext(): any {
	return {
		subscriptions: [],
		workspaceState: {
			get: vi.fn(() => undefined),
			update: vi.fn(async () => undefined),
		},
		extensionUri: {
			fsPath: "/tmp/mock-extension",
			scheme: "file",
			path: "/tmp/mock-extension",
		} as unknown as URI,
		extensionPath: "/tmp/mock-extension",
		environmentVariableCollection: {},
		asAbsolutePath: (p: string) => `/tmp/mock-extension/${p}`,
		storageUri: undefined,
		storagePath: undefined,
		globalStorageUri: {
			fsPath: "/tmp/mock-global-storage",
			scheme: "file",
			path: "/tmp/mock-global-storage",
		} as unknown as URI,
		globalStoragePath: "/tmp/mock-global-storage",
		logUri: {
			fsPath: "/tmp/mock-logs",
			scheme: "file",
			path: "/tmp/mock-logs",
		} as unknown as URI,
		logPath: "/tmp/mock-logs",
		extensionMode: 1,
		extension: {
			exports: undefined,
			id: "clinemm",
			extensionPath: "/tmp/mock-extension",
		},
	}
}

interface ControllerInternals {
	sessions: { activeSession?: Record<string, unknown>; getActiveSession?: () => Record<string, unknown> | undefined }
	sessionEvents: {
		handleSessionEvent: (event: unknown) => Promise<void>
		reevaluateDeferredContinuation?: () => void
	}
	turnStateTracker: {
		get: () => {
			phase: string
			pauseReason?: { cause?: string; seq?: number; detail?: unknown } | undefined
			seq: number
		}
		currentPhase: string
		currentWriterId: string | undefined
	}
	task?: unknown
}

function internals(): ControllerInternals {
	return controller as unknown as ControllerInternals
}

function installActiveSession(sessionId: string): Record<string, unknown> {
	const activeSession: Record<string, unknown> = {
		sessionId,
		sdkHost: {
			subscribe: () => () => {},
			stop: async () => {},
			dispose: async () => {},
			pendingPrompts: async () => [],
			send: async () => {},
		},
		unsubscribe: () => {},
		isRunning: false,
	}
	internals().sessions.activeSession = activeSession
	return activeSession
}

/**
 * FIXTURE JOIN (disclosed): install the production TaskProxy binding the same
 * way `SdkController` does after a session starts. `onAskResponse` delegates to
 * the REAL `controller.askResponse`; nothing is stubbed.
 */
function installTaskBinding(sessionId: string): void {
	const task = createTaskProxy(
		sessionId,
		(text?: string, images?: string[], files?: string[], approvalRequestId?: string) =>
			controller.askResponse(text, images, files, approvalRequestId),
		() => controller.cancelTask(),
	)
	internals().task = task
}

function publishedState(): Promise<ExtensionState> {
	return controller.getStateToPostToWebview()
}

async function ingressAgentEvent(sessionId: string, event: Record<string, unknown>): Promise<void> {
	await internals().sessionEvents.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId, event: event as never },
	} as never)
}

async function ingressPendingPrompt(sessionId: string, id: string, prompt: string): Promise<void> {
	await internals().sessionEvents.handleSessionEvent({
		type: "pending_prompt_submitted",
		payload: { sessionId, id, prompt },
	} as never)
}

function sha256(text: string): string {
	return createHash("sha256").update(text).digest("hex")
}

const PHASE = process.env.OPD01C4C1_HOST_PHASE ?? "produce"
const PUBLICATION_PATH = process.env.OPD01C4C1_PUBLICATION_ARTIFACT_PATH
const OUTBOUND_PATH = process.env.OPD01C4C1_OUTBOUND_ARTIFACT_PATH
const RECEIPT_PATH = process.env.OPD01C4C1_HOST_RECEIPT_PATH

interface PublicationRow {
	readonly row: string
	readonly stateJson: string
	readonly digest: string
	readonly phase: string
	readonly seq: number
	readonly stateVersion: number | undefined
	readonly pauseCause: string | undefined
	readonly pauseReasonSeq: number | undefined
	readonly taskHeaderPresentationPhase: string | undefined
	readonly taskHeaderPresentationSeq: number | undefined
}

interface PublicationArtifact {
	readonly act: string
	readonly fixture: string
	readonly sessionId: string
	readonly rows: readonly PublicationRow[]
}

function publicationRow(row: string, state: ExtensionState): PublicationRow {
	const stateJson = JSON.stringify(state)
	const turnState = state.turnState as unknown as
		| { phase?: string; seq?: number; pauseReason?: { cause?: string; seq?: number } | undefined }
		| undefined
	const presentation = state.taskHeaderPresentation as unknown as { phase?: string; seq?: number } | undefined
	return {
		row,
		stateJson,
		digest: sha256(stateJson),
		phase: turnState?.phase ?? "",
		seq: turnState?.seq ?? -1,
		stateVersion: (state as unknown as { stateVersion?: number }).stateVersion,
		pauseCause: turnState?.pauseReason?.cause,
		pauseReasonSeq: turnState?.pauseReason?.seq,
		taskHeaderPresentationPhase: presentation?.phase,
		taskHeaderPresentationSeq: presentation?.seq,
	}
}

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c4c1-"))
	process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
	HostProvider.initialize(
		() => ({}) as never,
		() => ({}) as never,
		() => ({}) as never,
		{
			workspaceClient: {} as never,
			envClient: {
				getTelemetrySettings: async () => ({ isEnabled: false }),
				subscribeToTelemetrySettings: () => ({ unsubscribe: () => {} }),
				getEnvironmentDetails: async () => ({}),
				getHostVersion: async () => ({
					version: "test-host-version",
					clineVersion: "test-cline-version",
					platform: process.platform,
					clineType: "cline",
				}),
			} as never,
			windowClient: {} as never,
			diffClient: {} as never,
		} as never,
		() => {},
		async () => "",
		async () => "",
		"/tmp/mock-extension",
		"/tmp/mock-global-storage",
	)
	await ClineEndpoint.initialize("/tmp/mock-extension")
	await StateManager.initialize(
		createStorageContext({
			clineDir: join(isolatedHomeDir, ".cline"),
			workspacePath: isolatedHomeDir,
		}),
	)
	controller = new Controller(makeStubContext())
}, 120_000)

afterAll(async () => {
	await StateManager.get().flushPendingState()
	await StateManager.get().reInitialize()
	rmSync(isolatedHomeDir, { recursive: true, force: true })
})

beforeEach(() => {
	_resetSdkAbortCauseRetention()
	setSdkAbortCauseRecordProvider(() => getModelBehaviorTraceRecorder().getRecords())
	setModelBehaviorTraceEnabled(true)
})

beforeEach(async () => {
	await controller.clearTask()
	expect(internals().turnStateTracker.currentPhase).toBe("idle")
})

// ---------------------------------------------------------------------------
// The deterministic production route per row. Reused by BOTH phases so the
// host state at receive is reconstructed from the SAME production route the
// publication came from (digest-compared, never hand-built).
// ---------------------------------------------------------------------------

type RowId = "C1" | "C2" | "C3"

async function buildRowState(row: RowId): Promise<ExtensionState> {
	if (row === "C1") {
		const producer = await produceStagnationStop(SESSION_A)
		expect(producer.status).toBe("aborted")
		expect(producer.terminations[0]).toBe("execution_stagnation_recovery_exhausted")
		installActiveSession(SESSION_A)
		installTaskBinding(SESSION_A)
		const done = await doneEventFromProducer(producer)
		await ingressAgentEvent(SESSION_A, done)
		return publishedState()
	}
	if (row === "C2") {
		installActiveSession(SESSION_A)
		installTaskBinding(SESSION_A)
		await ingressPendingPrompt(SESSION_A, "opdc4c1-turn-C2", "begin the turn that will be cancelled")
		expect(internals().turnStateTracker.get().phase).toBe("streaming")
		await controller.cancelTask()
		return publishedState()
	}
	installActiveSession(SESSION_A)
	installTaskBinding(SESSION_A)
	// A real interrupted turn HAS a transcript: activate the turn first (the
	// production pending-prompt ingress), then deliver the unknown interruption.
	await ingressPendingPrompt(SESSION_A, "opdc4c1-turn-C3", "begin the turn that will be interrupted")
	await ingressAgentEvent(SESSION_A, {
		type: "done",
		reason: "aborted",
		text: "",
		iterations: 0,
		runId: "run_unretained_occurrence_opd01c4c1",
	})
	return publishedState()
}

function pauseDiagnosisOf(state: ExtensionState): { cause?: string; seq?: number } | undefined {
	return (state.turnState as unknown as { pauseReason?: { cause?: string; seq?: number } } | undefined)?.pauseReason
}

const describeProduce = PHASE === "produce" ? describe : describe.skip
const describeReceive = PHASE === "receive" ? describe : describe.skip

describeProduce("ACT-CLINEMM-OPD-01-C4-C1 — W2 host producer (real publication bytes)", () => {
	it("produces the three genuine publications and writes the artifact with digests", async () => {
		if (!PUBLICATION_PATH) throw new Error("OPD01C4C1_PUBLICATION_ARTIFACT_PATH is required in produce phase")
		const rows: PublicationRow[] = []

		const c1 = publicationRow("C1", await buildRowState("C1"))
		rows.push(c1)
		expect(c1.phase).toBe("resumable")
		expect(c1.pauseCause).toBe("execution_stagnation_exhausted")
		expect(c1.pauseReasonSeq).toBe(c1.seq)
		expect(c1.taskHeaderPresentationPhase).toBe("resumable")
		expect(c1.taskHeaderPresentationSeq).toBe(c1.seq)

		await controller.clearTask()
		const c2 = publicationRow("C2", await buildRowState("C2"))
		rows.push(c2)
		expect(c2.phase).toBe("resumable")
		expect(c2.pauseCause).toBe("operator_interruption")
		expect(c2.pauseReasonSeq).toBe(c2.seq)

		await controller.clearTask()
		const c3 = publicationRow("C3", await buildRowState("C3"))
		rows.push(c3)
		expect(c3.phase).toBe("resumable")
		expect(c3.pauseCause).toBe("unavailable")
		expect(c3.pauseReasonSeq).toBe(c3.seq)

		const artifact: PublicationArtifact = {
			act: "ACT-CLINEMM-OPD-01-C4-C1-UI-COMPOSITION-AND-FORMAL-SOURCE-BINDING-CLOSURE-01",
			fixture: "opd01c4c1.composed-pause-diagnosis.host",
			sessionId: SESSION_A,
			rows,
		}
		mkdirSync(dirname(PUBLICATION_PATH), { recursive: true })
		writeFileSync(PUBLICATION_PATH, `${JSON.stringify(artifact, null, 2)}\n`, "utf8")
		// The artifact must round-trip byte-identically.
		const reread = JSON.parse(readFileSync(PUBLICATION_PATH, "utf8")) as PublicationArtifact
		for (const row of reread.rows) {
			expect(sha256(row.stateJson)).toBe(row.digest)
		}
	})
})

// ---------------------------------------------------------------------------
// RECEIVE phase — the EXACT outbound bytes from the webview half are routed
// through the REAL production receiver.
// ---------------------------------------------------------------------------

interface OutboundRow {
	readonly row: RowId
	readonly grpcRequest: GrpcRequest
	readonly transportMessages: number
}

interface OutboundArtifact {
	readonly act: string
	readonly fixture: string
	readonly rows: readonly OutboundRow[]
}

describeReceive("ACT-CLINEMM-OPD-01-C4-C1 — W2 host receiver (real acceptance)", () => {
	it("accepts exactly one real resume per row from the unchanged outbound request bytes", async () => {
		if (!PUBLICATION_PATH) throw new Error("OPD01C4C1_PUBLICATION_ARTIFACT_PATH is required")
		if (!OUTBOUND_PATH) throw new Error("OPD01C4C1_OUTBOUND_ARTIFACT_PATH is required in receive phase")
		const publication = JSON.parse(readFileSync(PUBLICATION_PATH, "utf8")) as PublicationArtifact
		const outbound = JSON.parse(readFileSync(OUTBOUND_PATH, "utf8")) as OutboundArtifact

		expect(outbound.rows.length).toBe(3)

		const receipts: Array<Record<string, unknown>> = []

		for (const out of outbound.rows) {
			const published = publication.rows.find((r) => r.row === out.row)
			if (!published) throw new Error(`no publication row ${out.row}`)

			// Same deterministic production route; the digest must equal the
			// digest the webview half consumed.
			await controller.clearTask()
			const state = await buildRowState(out.row)
			const stateJson = JSON.stringify(state)
			expect(sha256(stateJson)).toBe(published.digest)
			expect(pauseDiagnosisOf(state)?.cause).toBe(published.pauseCause)

			// Production TaskProxy binding (delegating to the REAL askResponse).
			installTaskBinding(SESSION_A)
			const task = internals().task as {
				handleWebviewAskResponse: (...args: unknown[]) => Promise<void>
			}
			const original = task.handleWebviewAskResponse.bind(task)
			const accepted: unknown[][] = []
			task.handleWebviewAskResponse = async (...args: unknown[]) => {
				accepted.push(args)
				return original(...args)
			}

			const posted: unknown[] = []
			const postMessageToWebview: PostMessageToWebview = async (message) => {
				posted.push(message)
				return true
			}

			// The EXACT captured transport request, unchanged.
			expect(out.grpcRequest.service).toBe("cline.TaskService")
			expect(out.grpcRequest.method).toBe("askResponse")
			await handleGrpcRequest(controller as never, postMessageToWebview, out.grpcRequest)

			expect(accepted.length).toBe(1)
			expect(accepted[0]?.[0]).toBe("yesButtonClicked")
			expect(accepted[0]?.[1] ?? "").toBe("")

			const successor = await publishedState()
			const successorTurn = successor.turnState as unknown as { phase?: string; pauseReason?: unknown }
			expect(successorTurn.phase).toBe("streaming")
			expect(successorTurn.pauseReason).toBeUndefined()

			receipts.push({
				row: out.row,
				publicationDigest: published.digest,
				reconstructedDigest: sha256(stateJson),
				transportMessages: out.transportMessages,
				hostAcceptances: accepted.length,
				acceptedResponseType: accepted[0]?.[0],
				acceptedTaskId: SESSION_A,
				successorPhase: successorTurn.phase,
				successorHasPauseReason: successorTurn.pauseReason !== undefined,
				postedMessages: posted.length,
			})
		}

		if (RECEIPT_PATH) {
			mkdirSync(dirname(RECEIPT_PATH), { recursive: true })
			writeFileSync(RECEIPT_PATH, `${JSON.stringify({ act: "ACT-CLINEMM-OPD-01-C4-C1", receipts }, null, 2)}\n`, "utf8")
		}
	})
})
