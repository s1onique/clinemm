/**
 * ACT-CLINEMM-OPD-01-C5-C4-AA05-09-SUBJECT-DRIFT-RECOVERY-01 — SEMANTIC
 * CONSERVATION WITNESS for the AA-05-09 `SdkController` source drift.
 *
 * WHY THIS FILE EXISTS. The AA-05-09 commit added 49 pure-insertion lines to
 * `apps/vscode/src/sdk/SdkController.ts` (an import, an ephemeral
 * `TaskResourceScopeReviewStore` field and the `reviewTaskResourceScope()`
 * operator RPC). A whole-file identity boundary cannot be renewed by inspecting
 * the diff alone, so this witness EXERCISES the real changed controller seam
 * and observes that OPD-01 terminal/pause/occurrence publication is UNCHANGED
 * when the AA-05-09 operator review boundary is actually driven, and that the
 * review boundary itself never admits execution or resource access.
 *
 * EVIDENCE CLASSIFICATION (honest)
 * ---------------------------------
 *   - CONTROLLER: the REAL `SdkController` (`Controller`) constructed via
 *     `new Controller(stubContext)` with ONLY the external (VSCode host)
 *     boundary mocked (same proven mock set as the incumbent OPD C3-C5
 *     harness). Its `sessionEvents` coordinator, `turnStateTracker`,
 *     `writerIdentity` and `getStateToPostToWebview()` publication are real.
 *   - PRODUCER: the REAL `AgentRuntime` (@cline/agents compiled artifact) runs
 *     the REAL stagnation policy; the only substituted boundary is the model
 *     transport (deterministic scripted model).
 *   - INERT FIXTURES: the active-owner task id and the repository label are
 *     inert test strings. No repository is read, no command is executed, no
 *     approval is granted, no admitted occurrence is asserted.
 *   - NOT LIVE: no paid provider, no live UI, no VSIX/dogfood.
 */
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import {
	_resetSdkAbortCauseRetention,
	createHostExecutionProgressClassifier,
	getSdkAbortCauseSnapshots,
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
import { pauseReasonPresentation } from "@shared/pause-reason"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { URI } from "vscode-uri"

// ============================================================================
// vi.mock — the SAME proven external-boundary mock set as the OPD C3-C5 /
// AOC02 / AOPC02 harnesses.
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
import type { ExtensionState } from "@shared/ExtensionMessage"
import { ClineEndpoint } from "@/config"
import { StateManager } from "@/core/storage/StateManager"
import { HostProvider } from "@/hosts/host-provider"
import { createStorageContext } from "@/shared/storage/storage-context"
import {
	getModelBehaviorTraceRecorder,
	modelBehaviorTraceSink,
	setModelBehaviorTraceEnabled,
} from "../model-behavior-trace-runtime"
import { Controller } from "../SdkController"

// The REAL `RuntimeEventAdapter` (stateless production translation only; the
// compiled package root does not export it) — same assembly as the OPD C3-C5
// harness so the `done` event is the producer's own translation.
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

const SESSION_A = "1797840000001_opdc5c4A"
const TASK_FIXTURE = "conv_opd01c5c4_inert_task"
const OWNER_FIXTURE = SESSION_A

/** The PRODUCTION stagnation policy (apps/vscode/src/sdk/cline-session-factory.ts). */
const PRODUCTION_POLICY = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const

// ---------------------------------------------------------------------------
// Deterministic scripted model transport (the ONLY substituted boundary).
// ---------------------------------------------------------------------------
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
	sessions: { activeSession?: Record<string, unknown> }
	sessionEvents: {
		handleSessionEvent: (event: unknown) => Promise<void>
		reevaluateDeferredContinuation?: () => void
	}
	turnStateTracker: {
		get: () => { phase: string; pauseReason?: unknown; seq: number }
		currentPhase: string
		currentWriterId: string | undefined
	}
	messageTranslatorState: {
		getMinter: () => { epoch: number; bumpEpoch: () => number }
	}
	task?: Record<string, unknown> | undefined
}

function internals(): ControllerInternals {
	return controller as unknown as ControllerInternals
}

/**
 * Install a controlled ACTIVE SESSION bound to `sessionId` on the REAL
 * controller (same boundary mock as the incumbent OPD C3-C5 harness) AND the
 * inert active-task fixture the AA-05-09 active-owner resolver reads
 * (`this.task?.taskId`). Both are inert identity fixtures; no task is created.
 */
function installActiveOwner(sessionId: string): Record<string, unknown> {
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
	internals().task = inertTaskFixture()
	return activeSession
}

/**
 * The inert active-task fixture the AA-05-09 active-owner resolver reads
 * (`this.task?.taskId`). It carries ONLY the taskId plus the two
 * message/projection surfaces the controller's own publication/teardown
 * touches, so the real publication path stays exercised with no task created.
 */
function inertTaskFixture(): Record<string, unknown> {
	return {
		taskId: TASK_FIXTURE,
		messageStateHandler: {
			getClineMessages: () => [],
			clear: () => {},
			addMessages: () => {},
			replaceMessages: () => {},
			updateMessages: () => {},
		},
		taskState: {},
		api: { getModel: () => undefined },
	}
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

interface OpdPublishedFacts {
	readonly phase: string
	readonly seq: number
	readonly writer: string | undefined
	readonly pauseReason: unknown
	readonly label: string
}

/** The OPD-relevant published facts: phase, seq, writer, applied pause reason. */
async function opdPublishedFacts(): Promise<OpdPublishedFacts> {
	const state = await publishedState()
	const turnState = state.turnState as unknown as {
		phase: string
		seq: number
		pauseReason?: unknown
	}
	return {
		phase: turnState.phase,
		seq: turnState.seq,
		writer: internals().turnStateTracker.currentWriterId,
		pauseReason: turnState.pauseReason ?? null,
		label: turnState.pauseReason ? pauseReasonPresentation(turnState.pauseReason as never).label : "none",
	}
}

/** Drive the REAL AA-05-09 operator review boundary to an OPERATOR_ACCEPTED record. */
async function operatorAcceptReview(
	proposalId: string,
	label: string,
): Promise<{ proposed: Record<string, unknown>; accepted: Record<string, unknown> }> {
	const proposed = (await controller.reviewTaskResourceScope({
		action: "propose",
		proposalId,
		taskId: TASK_FIXTURE,
		ownerId: OWNER_FIXTURE,
		repositoryLabel: label,
	})) as unknown as Record<string, unknown>
	const accepted = (await controller.reviewTaskResourceScope({
		action: "accept",
		proposalId,
		taskId: TASK_FIXTURE,
		ownerId: OWNER_FIXTURE,
		expectedEpoch: proposed.epoch as number,
	})) as unknown as Record<string, unknown>
	return { proposed, accepted }
}

beforeAll(async () => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "opd01c5c4-"))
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

// Per-test isolation through the REAL lifecycle: clearTask() commits the idle
// phase through the controller's own writer (no direct tracker mutation).
beforeEach(async () => {
	await controller.clearTask()
	expect(internals().turnStateTracker.currentPhase).toBe("idle")
	internals().task = undefined
})

describe("ACT-CLINEMM-OPD-01-C5-C4 — AA-05-09 review boundary is display-only at the REAL SdkController", () => {
	it("N1: an OPERATOR_ACCEPTED review never admits execution/access and leaves the published OPD state identical", async () => {
		installActiveOwner(OWNER_FIXTURE)
		const before = await opdPublishedFacts()

		const proposed = (await controller.reviewTaskResourceScope({
			action: "propose",
			proposalId: "rp-c5c4-1",
			taskId: TASK_FIXTURE,
			ownerId: OWNER_FIXTURE,
			repositoryLabel: "inert-sibling-c5c4",
		})) as unknown as Record<string, unknown>
		expect(proposed.consentState).toBe("PROPOSED_UNREVIEWED")
		expect(proposed.enforceability).toBe("NOT_CURRENTLY_ENFORCEABLE")
		expect(proposed.admitsExecution).toBe(false)
		expect(proposed.admitsResourceAccess).toBe(false)

		const accepted = (await controller.reviewTaskResourceScope({
			action: "accept",
			proposalId: "rp-c5c4-1",
			taskId: TASK_FIXTURE,
			ownerId: OWNER_FIXTURE,
			expectedEpoch: proposed.epoch as number,
		})) as unknown as Record<string, unknown>
		expect(accepted.consentState).toBe("OPERATOR_ACCEPTED")
		expect(accepted.enforceability).toBe("NOT_CURRENTLY_ENFORCEABLE")
		expect(accepted.admitsExecution).toBe(false)
		expect(accepted.admitsResourceAccess).toBe(false)

		// The review boundary published NOTHING into the OPD turn state.
		const after = await opdPublishedFacts()
		expect(after).toEqual(before)
		expect(after.phase).toBe("idle")
		expect(after.pauseReason).toBeNull()
	})

	it("N2: non-interference pair — the accepted stagnation stop is bit-identical with and without an accepted review", async () => {
		// CONTROL run: no AA-05-09 review activity at all.
		const producerControl = await produceStagnationStop(SESSION_A)
		const doneControl = await doneEventFromProducer(producerControl)
		installActiveOwner(SESSION_A)
		await ingressAgentEvent(SESSION_A, doneControl)
		const control = await opdPublishedFacts()
		expect(control.phase).toBe("resumable")
		expect(control.label).toBe("Paused due to stagnation")

		// Fresh lifecycle state for the WITNESS run.
		await controller.clearTask()
		internals().task = undefined

		// WITNESS run: the SAME producer path, with an ACCEPTED AA-05-09 review
		// interleaved before and after the operator terminal ingress.
		const producerReview = await produceStagnationStop(SESSION_A)
		const doneReview = await doneEventFromProducer(producerReview)
		installActiveOwner(SESSION_A)
		const { accepted } = await operatorAcceptReview("rp-c5c4-2", "inert-sibling-c5c4")
		expect(accepted.consentState).toBe("OPERATOR_ACCEPTED")
		expect(accepted.admitsExecution).toBe(false)
		expect(accepted.admitsResourceAccess).toBe(false)

		await ingressAgentEvent(SESSION_A, doneReview)
		const witness = await opdPublishedFacts()
		// A post-terminal read-back through the review RPC must not mutate OPD.
		await controller.reviewTaskResourceScope({
			action: "inspect",
			proposalId: "rp-c5c4-2",
			taskId: TASK_FIXTURE,
			ownerId: OWNER_FIXTURE,
		})
		const witnessAfterReadback = await opdPublishedFacts()

		// The OPD observation/decision/publication facts are deep-equal to the
		// control run: same phase, same applied pause cause, same detail and
		// the same writer. (The producer's own runId/occurrence token and the
		// monotonic publication seq are per-run identities, so they are
		// normalised out of the pair comparison and asserted separately.)
		const opdEssence = (f: OpdPublishedFacts) => {
			const p = f.pauseReason as { cause?: string; detail?: unknown; writerId?: string } | null
			return {
				phase: f.phase,
				writer: f.writer,
				label: f.label,
				cause: p?.cause ?? null,
				detail: p?.detail ?? null,
				writerId: p?.writerId ?? null,
			}
		}
		expect(opdEssence(witness)).toEqual(opdEssence(control))
		expect(witnessAfterReadback).toEqual(witness)
		const pause = witness.pauseReason as {
			cause?: string
			sourceOccurrence?: string
			detail?: { stopReasonCode?: string; finalUnproductiveRounds?: number }
		}
		expect(pause.cause).toBe("execution_stagnation_exhausted")
		expect(pause.sourceOccurrence).toBe(producerReview.runId)
		expect(pause.detail?.stopReasonCode).toBe("execution_stagnation_recovery_exhausted")
		expect(typeof pause.detail?.finalUnproductiveRounds).toBe("number")
		expect(witness.writer).toBe("session-event-turn-complete-interrupted-resumable")
		// The retained application evidence is the producer's own run.
		expect(getSdkAbortCauseSnapshots().map((s) => s.identity.runId)).toContain(producerReview.runId)
	})
})

describe("ACT-CLINEMM-OPD-01-C5-C4 — AA-05-09 review consent confers no terminal authority and leaves admission unchanged", () => {
	it("N3: with an accepted review present, stale/foreign terminal admission and unknown-interruption degradation are unchanged", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const doneA = await doneEventFromProducer(producerA)
		installActiveOwner(SESSION_A)
		await ingressAgentEvent(SESSION_A, doneA)
		expect(internals().turnStateTracker.get().phase).toBe("resumable")

		// Accept a review for A's task/owner.
		const { accepted } = await operatorAcceptReview("rp-c5c4-3", "inert-sibling-c5c4")
		expect(accepted.consentState).toBe("OPERATOR_ACCEPTED")

		// Owner switch: B is a genuine next activation; the review bound to A's
		// identity is invalidated and never carried over to B.
		await ingressPendingPrompt(SESSION_A, "opdc5c4-turn-B", "continue with the next task")
		expect(internals().turnStateTracker.get().phase).toBe("streaming")
		// The next task is a DIFFERENT owner identity: A's review is invalidated.
		internals().task = { ...(inertTaskFixture() as Record<string, unknown>), taskId: "conv_opd01c5c4_next_task" }
		const staleReadback = (await controller.reviewTaskResourceScope({
			action: "inspect",
			proposalId: "rp-c5c4-3",
			taskId: TASK_FIXTURE,
			ownerId: OWNER_FIXTURE,
		})) as unknown as Record<string, unknown>
		expect(staleReadback.consentState).toBe("INVALIDATED")
		expect(staleReadback.admitsExecution).toBe(false)
		expect(staleReadback.admitsResourceAccess).toBe(false)
		// A decision naming the stale identity cannot resurrect consent either.
		const staleDecision = (await controller.reviewTaskResourceScope({
			action: "accept",
			proposalId: "rp-c5c4-3",
			taskId: TASK_FIXTURE,
			ownerId: OWNER_FIXTURE,
			expectedEpoch: staleReadback.epoch as number,
		})) as unknown as Record<string, unknown>
		expect(staleDecision.consentState).toBe("INVALIDATED")

		// STALE A terminal arrives while B owns the lifecycle: still a NO-OP.
		const seqBeforeStaleA = internals().turnStateTracker.get().seq
		await ingressAgentEvent(SESSION_A, doneA)
		const afterStaleA = internals().turnStateTracker.get()
		expect(afterStaleA.phase).toBe("streaming")
		expect(afterStaleA.pauseReason).toBeUndefined()
		expect(afterStaleA.seq).toBe(seqBeforeStaleA)

		// A FOREIGN session event still cannot manufacture a diagnosis.
		await ingressAgentEvent("1797840000001_opdc5c4FOREIGN", {
			type: "done",
			reason: "aborted",
			text: "",
			iterations: 0,
			runId: "run_c5c4_foreign",
		})
		expect(internals().turnStateTracker.get().phase).toBe("streaming")

		// Unknown interruption degradation is unchanged by the review boundary.
		await controller.clearTask()
		internals().task = undefined
		installActiveOwner(SESSION_A)
		const { accepted: acceptedAgain } = await operatorAcceptReview("rp-c5c4-3b", "inert-sibling-c5c4")
		expect(acceptedAgain.consentState).toBe("OPERATOR_ACCEPTED")
		await ingressAgentEvent(SESSION_A, {
			type: "done",
			reason: "aborted",
			text: "",
			iterations: 0,
			runId: "run_c5c4_unretained",
		})
		const state = await publishedState()
		const turnState = state.turnState as unknown as { phase: string; pauseReason?: { cause?: string } }
		expect(turnState.phase).toBe("resumable")
		expect(turnState.pauseReason?.cause).toBe("unavailable")
	})

	it("N4: with an accepted review present, controller.cancelTask() still commits operator_interruption", async () => {
		const producerA = await produceStagnationStop(SESSION_A)
		const doneA = await doneEventFromProducer(producerA)
		installActiveOwner(SESSION_A)
		const { accepted } = await operatorAcceptReview("rp-c5c4-4", "inert-sibling-c5c4")
		expect(accepted.consentState).toBe("OPERATOR_ACCEPTED")
		await ingressAgentEvent(SESSION_A, doneA)
		expect((internals().turnStateTracker.get() as { pauseReason?: { cause?: string } }).pauseReason?.cause).toBe(
			"execution_stagnation_exhausted",
		)

		// The ACTUAL controller cancel ingress.
		await controller.cancelTask()

		const state = await publishedState()
		const turnState = state.turnState as unknown as {
			phase: string
			pauseReason?: { cause?: string; sourceOccurrence?: string }
		}
		expect(turnState.phase).toBe("resumable")
		expect(turnState.pauseReason?.cause).toBe("operator_interruption")
		expect(turnState.pauseReason?.sourceOccurrence).toBeUndefined()
		expect(pauseReasonPresentation(turnState.pauseReason as never).label).toBe("Paused manually")
		expect(internals().turnStateTracker.currentWriterId).toBe("controller-cancel-task")
	})
})
