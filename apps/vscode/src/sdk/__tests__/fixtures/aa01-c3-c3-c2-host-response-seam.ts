/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2 — shared authentic host response seam.
 *
 * Extracted from the authentic C1 committed-projection host fixture so the
 * response-ownership / lifecycle witnesses reuse ONE real host/response/SDK
 * fixture instead of each rebuilding it. Real production pieces (unchanged):
 *   - production authorization closures, SdkInteractionCoordinator,
 *     SdkMessageCoordinator, createTaskProxy, SdkFollowupCoordinator,
 *     SdkController prototype publisher, core/controller/task/askResponse,
 *     AgentRuntime with a counted executor.
 * Substituted (declared): model provider transport (ScriptedModel), OS command
 * executor (counted executor), fixture `this` for the SdkController prototype,
 * inert StateManager reader, stable active-session read.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT LIVE. Dispatch admission only.
 */
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { AgentRuntime, type AgentTool } from "@cline/agents"
import type { SandboxMode, SupervisableShellProcess } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { setSessionAutoApprovalOverride as rpcSetSessionAutoApprovalOverride } from "@core/controller/state/setSessionAutoApprovalOverride"
import { subscribeToState } from "@core/controller/state/subscribeToState"
import { askResponse as handleAskResponse } from "@core/controller/task/askResponse"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { approvalRequestIdFields, captureActionableApprovalRequestIdFromState } from "@shared/approval-response-emission"
import type { ExtensionState } from "@shared/ExtensionMessage"
import { EmptyRequest } from "@shared/proto/cline/common"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { resolveActiveTemporaryExternalCanonicalRootsFromBackingFile } from "@shared/storage/temporaryExternalPathAuthorities"
import { vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	type NotifyDecisionRecord,
	recordTerminalReceiptFromLifecycle,
} from "../../background-notify-coordinator"
import { type CommandJobLifecycleEvent, CommandJobManager } from "../../command-job-manager"
import * as ElmAuthorityModule from "../../completion-authority-elm-authority-runtime"
import { MessageIdMinter } from "../../message-id-minter"
import { MessageTranslatorState } from "../../message-translator"
import { PublishedTaskStateStore } from "../../published-task-state"
import {
	buildSdkControllerEnqueueTerminalWake,
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
	Controller as SdkController,
} from "../../SdkController"
import { SdkFollowupCoordinator } from "../../sdk-followup-coordinator"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "../../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../../sdk-message-coordinator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../../sdk-session-event-coordinator"
import { SdkTaskControlCoordinator } from "../../sdk-task-control-coordinator"
import { type SessionAutoApprovalOverride, SessionAutoApprovalStore } from "../../session-auto-approval"
import { TaskOperationFence } from "../../task-operation-fence"
import { createTaskProxy, type TaskProxy } from "../../task-proxy"
import { TurnStateTracker } from "../../turn-state-tracker"
import { createVscodeExtraTools } from "../../vscode-runtime-builder"

export const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

export interface WireFrame {
	label: string
	stateJson: string
	sha256: string
	stateVersion: number | undefined
	epoch: number | undefined
	turnPhase: string | undefined
}

export interface ExecutorAdmission {
	toolCallId: string
	input: unknown
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1 (W2): production-owned runtime
	 * identity read from the REAL `AgentToolContext` the runtime passes to
	 * `tool.execute` (never synthesized by the fixture).
	 */
	runId?: string
	sessionId?: string
	iteration?: number
}

export interface DecisionRecord {
	toolCallId: string | undefined
	approved: boolean | undefined
	kind: string | undefined
	source: string | undefined
	reason: string | undefined
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1 (W2): digest of the exact
	 * model-proposed input the REAL decision saw (sha256 of the JSON encoding).
	 */
	inputDigest?: string
}

export interface PendingApprovalOwner {
	toolCallId: string
	messageTs: number
	toolName: string
	approvalRequestId?: string
}

export class ScriptedModel implements AgentModel {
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

export function toolCallStep(toolCallId: string, input: unknown, toolName = "run_commands"): () => AgentModelEvent[] {
	return () => [
		{ type: "tool-call-delta", toolCallId, toolName, input },
		{ type: "finish", reason: "tool-calls" },
	]
}

export function finishStep(): AgentModelEvent[] {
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

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C1 (W1): REAL-state providers threaded
 * into the opt-in `SdkSessionEventCoordinator` (same option names the
 * production `SdkController` wires). Every provider is expected to read REAL
 * runtime/queue/terminal state — never a fabricated verdict.
 */
export interface RealSessionEventsGates {
	getPendingPromptCount?: (ownerSessionId: string | undefined) => { available: boolean; count?: number }
	getUnconsumedOwnedTerminalResultCount?: (ownerSessionId: string | undefined) => number
	getUnconsumedOwnedTerminalJobIds?: (ownerSessionId: string | undefined, taskId: string | undefined) => string[]
	getActiveNotifyCount?: (ownerSessionId?: string, taskId?: string) => number
	hasActiveNotify?: (jobId: string) => boolean
	hasRunningBackgroundJobForOwner?: (ownerSessionId: string | undefined) => boolean
	getBackgroundCommandJobStates?: () => Record<string, string>
	getBackgroundCommandJobOwners?: () => Record<string, string | undefined>
	getActiveJobOwnershipSnapshot?: () => ReadonlyArray<{
		readonly jobId: string
		readonly state: string
		readonly ownerSessionId: string | undefined
	}>
	getLaunchedBackgroundJobIds?: () => string[]
	[key: string]: unknown
}

export interface HostSeam {
	workspaceRoot: string
	pkgPath: string
	insideDir: string
	minter: MessageIdMinter
	turnStateTracker: TurnStateTracker
	frames: WireFrame[]
	waitForFrames: (count: number) => Promise<void>
	setNextPostLabel: (label: string) => void
	publish: (label: string) => Promise<WireFrame>
	task: TaskProxy
	coordinator: SdkInteractionCoordinator
	decisions: DecisionRecord[]
	executorInvocations: ExecutorAdmission[]
	executor: ReturnType<typeof vi.fn>
	/** Counted executor for the `cancel_command` tool (its own counter). */
	cancelInvocations: ExecutorAdmission[]
	buildRuntime: (steps: Array<() => AgentModelEvent[]>) => AgentRuntime
	deliverIngress: (responseType: "yesButtonClicked" | "noButtonClicked" | "messageResponse", text?: string) => Promise<void>
	/** Build the canonical wire response request the UI producer emits. */
	buildCanonicalResponse: (
		responseType: "yesButtonClicked" | "noButtonClicked" | "messageResponse",
		text?: string,
	) => AskResponseRequest
	/** Deliver an exact (possibly held/delayed) wire request object. */
	deliverIngressRequest: (request: AskResponseRequest) => Promise<void>
	/**
	 * Emit a reachable unrelated transcript row (bookkeeping status say row)
	 * through the REAL host message coordinator, then publish state through the
	 * real state serialization path. The committed turnState is untouched.
	 */
	appendUnrelatedTrailingRow: (text: string, label?: string) => Promise<WireFrame>
	/** Read the committed turnState (phase/seq/anchorTs) from the latest frame. */
	committedTurnState: () => { phase?: string; seq?: number; anchorTs?: number } | undefined
	/** Read the committed transcript rows from the latest frame. */
	committedMessages: () => ExtensionState["clineMessages"]
	queuedFollowUps: Array<{ sessionId: string; prompt: string }>
	pendingApprovalOwner: () => PendingApprovalOwner | undefined
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C3: the persisted auto-approval settings the
	 * real authority closure reads (the manual base). */
	persistedSettings: () => AutoApprovalSettings
	/** Read the LIVE bound session override from the real SessionAutoApprovalStore. */
	boundOverride: () => SessionAutoApprovalOverride
	/**
	 * Drive the REAL host task-mode ingress: the webview RPC handler
	 * `core/controller/state/setSessionAutoApprovalOverride` ->
	 * `SdkController.prototype.setSessionAutoApprovalOverride` ->
	 * `SessionAutoApprovalStore.setOverride(activeSessionId, override)`. */
	driveSessionAutoApprovalOverride: (override: "all" | "none") => Promise<void>
	/** Calls observed at the rebuild coordinator (idle-deferred in production). */
	overrideRebuildCalls: Array<{ prev: string }>
	/** Install/clear a deterministic barrier at the real authority-evaluation await. */
	setPathAuthorityGate: (gate: (() => Promise<void>) | undefined) => void
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W2): install/clear a deterministic
	 * barrier at the REAL parser-helper await inside the production
	 * `buildSdkControllerEvaluateCommandToolApproval` callback. The helper body
	 * is a declared substitution; the real authority evaluation and plan
	 * consumption still run.
	 */
	setParserHelperGate: (gate: (() => Promise<void>) | undefined) => void
	/** Count of real parser-helper invocations observed. */
	parserHelperInvocations: () => number
	/** Inputs passed to the real parser helper (in invocation order). */
	parserHelperInputs: () => unknown[]
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3 (W1/W2): transparent synchronous
	 * observers for ordered-event probes. Each is invoked SYNCHRONOUSLY at the
	 * corresponding real boundary and MUST NOT await, replace a return value,
	 * synthesize a decision, or otherwise reorder the boundary under test.
	 */
	setDecisionObserver: (fn: ((record: DecisionRecord) => void) | undefined) => void
	setExecutorObserver: (fn: ((admission: ExecutorAdmission) => void) | undefined) => void
	setAuthorityWriteObserver: (
		fn:
			| ((info: {
					op: "set" | "clear"
					sessionId: string | undefined
					requested: SessionAutoApprovalOverride | undefined
					bound: SessionAutoApprovalOverride
					generation: number
			  }) => void)
			| undefined,
	) => void
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1 (W2): transparent synchronous
	 * observer fired immediately AFTER the real epoch fence commit
	 * (`minter.bumpEpoch()`), with the committed epoch value.
	 */
	setEpochFenceObserver: (fn: ((info: { source: "cancel_fence" | "owner_switch"; epoch: number }) => void) | undefined) => void
	/** Current bound-authority write generation (real store read). */
	authorityGeneration: () => number
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C3: switch the LIVE active owner — the active
	 * session id moves to `nextSessionId` and the epoch fence bumps (the frozen
	 * model `SwitchIdentity`). Old-owner grants/pending do not transfer.
	 */
	switchActiveOwner: (nextSessionId: string) => void
	/** The current live active session id. */
	currentSessionId: () => string
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C3 (W2): drive the REAL host cancel ingress
	 * (`SdkTaskControlCoordinator.cancelTask()`), composing
	 * clearPending → raiseCancelFence (epoch bump) → abort → publish.
	 */
	hostCancelTask: () => Promise<void>
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C4: lazily compose the REAL background
	 * terminal ingress arm on top of this seam (same owner, same authority
	 * closures, same interaction coordinator, same state publisher). Existing
	 * witnesses that never call this are unaffected.
	 */
	initBackground: (options?: { backgroundJoinMode?: "yield" | "join" }) => Promise<BackgroundComposition>
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C4-C1 (F01): bind the seam's session-host
	 * transport (`activeSession.sdkHost`) to an AUTHENTIC production local host
	 * so the real `buildSdkControllerEnqueueTerminalWake` closure publishes its
	 * queued wake INTO the real host (queue insertion, hold, claim, drain).
	 *
	 * OBSERVER/TRANSPORT ONLY: the recorder `wakeTransportEvents` still
	 * records every input; when no authentic transport is attached the
	 * recorder-only default used by the C3-C3-C4 witnesses is unchanged.
	 */
	attachAuthenticHostTransport: (
		transport:
			| {
					send: (input: {
						sessionId: string
						prompt: string
						delivery?: string
						jobId?: string
						runtimeControlKind?: string
					}) => Promise<unknown>
					pendingPrompts: () => Promise<unknown[]>
			  }
			| undefined,
	) => void
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C4-C1 (Q12-4): OBSERVATION ONLY. How many times
	 * the real production re-evaluation triggers called the session-events
	 * coordinator seam. The seam takes no decision here (declared: the real
	 * completion-barrier decision is not executed by this fixture).
	 */
	sessionEventsCalls: () => { continuation: number; completionBarrier: number }
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C1 (W1): attach an ACTUAL
	 * `SdkSessionEventCoordinator` behind the session-events seam so the
	 * production terminal ingress executes the REAL decision (counters remain
	 * observers). Idempotent; returns the attached instance.
	 */
	enableRealSessionEvents: (gates?: RealSessionEventsGates) => SdkSessionEventCoordinator
	/** The attached REAL coordinator, or `undefined` before opt-in. */
	realSessionEventsCoordinator: () => SdkSessionEventCoordinator | undefined
	cleanup: () => void
}

export interface BackgroundComposition {
	manager: CommandJobManager
	notifyCoordinator: BackgroundNotifyCoordinator
	runCommandsTool: AgentTool
	commandStatusTool: AgentTool | undefined
	buildBackgroundRuntime: (steps: Array<() => AgentModelEvent[]>) => AgentRuntime
	spawnedSupervisors: Array<{ resolveExit: (code: number | null) => void; stdout: string }>
	wakeDecisionRecords: Array<{ jobId: string; decision: string; reason: string | undefined }>
	wakeTransportEvents: Array<{ sessionId: string; prompt: string; jobId: string | undefined; delivery: string | undefined }>
	lifecycleEventsReceived: Array<{ event: string; jobId: string; state: string; receiptKind: string }>
	lifecycleEventObjects: CommandJobLifecycleEvent[]
	runObservations: string[]
	launchedBackgroundJobs: string[]
	backgroundProjection: () => Record<string, string | undefined>
	backgroundOwners: () => Record<string, string | undefined>
	backgroundRunning: () => boolean
	setPostconditionOverride: (value: "gone" | "alive" | "eperm" | "unknown" | undefined) => void
	dispose: () => Promise<void>
}

export const backgroundToolResultText = (result: unknown): string => {
	const arr = Array.isArray(result) ? result : [result]
	const entry = (arr[0] ?? {}) as { result?: string; error?: string }
	return [entry.result, entry.error].filter((v): v is string => typeof v === "string" && v.length > 0).join("\n")
}

export const backgroundJobIdOf = (raw: string): string | undefined => {
	try {
		const parsed = JSON.parse(raw) as { jobId?: unknown }
		if (typeof parsed.jobId === "string") return parsed.jobId
	} catch {
		// not a JSON envelope — fall through to the terminal identity line
	}
	const match = raw.match(/\[command-job-id\] (cmd_[A-Za-z0-9_]+)/)
	return match?.[1]
}

/**
 * ACT-CLINEMM-AA-02-C3-C1: additive, OPT-IN seam options. Every incumbent
 * caller passes only `sessionId`, so the default behaviour is byte-for-byte
 * the declared substitution the earlier witnesses pinned (the helper body
 * returns `null`, so V2 / the source-bound structured determination stays
 * dormant).
 *
 * `parserHelper` supplies a REAL parser-helper capability (production
 * `MvdanShHelper`) through the SAME observation log + deterministic gate.
 * Nothing else is substituted: the production authority closure, the
 * production evaluate callback, the plan consumption and the coordinator are
 * unchanged.
 */
export interface HostSeamOptions {
	parserHelper?: { invoke: (input: unknown) => Promise<unknown> } | undefined
	/**
	 * ACT-CLINEMM-AA-02-C3-C2-C1-EXACT-SUBJECT-BATCH-LIFECYCLE-CORRESPONDENCE-01:
	 * additive, OPT-IN sandbox policy for the real
	 * `buildSdkControllerResolveHostAuthorization` closure (`resolveSandboxMode`).
	 * Absent (every incumbent caller) ⇒ `undefined`, byte-for-byte the previous
	 * default. Present as `"seatbelt-experimental"` ⇒ the REAL production
	 * `applySeatbeltAuthorityEnvelope` stamps `mandatorySeatbelt: true` when the
	 * session override projected `mode: "all"` (the incident's mandatory
	 * containment context). The real authority closure is unchanged.
	 */
	sandboxMode?: SandboxMode | undefined
}

export async function buildHostSeam(sessionId: string, seamOptions?: HostSeamOptions): Promise<HostSeam> {
	const workspaceRoot = realpathSync(process.cwd())
	mkdirSync(join(workspaceRoot, ".factory/tmp"), { recursive: true })
	const insideDir = mkdtempSync(join(workspaceRoot, ".factory/tmp/aa01c3c3c2-"))
	const pkgPath = join(insideDir, "package.json")
	writeFileSync(pkgPath, '{ "name": "aa01c3c3c2-witness", "private": true }\n', "utf8")

	const store = new SessionAutoApprovalStore()
	// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3: transparent synchronous observer
	// of the REAL authority write commit. Wrap the store's own `setOverride`
	// (no await, no return change) so a witness can record the ACTUAL commit
	// instant — not a callback entry. `bound` and `generation` are read back
	// AFTER the real write (never inferred chronology).
	let authorityWriteObserver:
		| ((info: {
				op: "set" | "clear"
				sessionId: string | undefined
				requested: SessionAutoApprovalOverride | undefined
				bound: SessionAutoApprovalOverride
				generation: number
		  }) => void)
		| undefined
	const originalSetOverride = store.setOverride.bind(store)
	const originalClearActiveOverride = store.clearActiveOverride.bind(store)
	store.clearActiveOverride = (): void => {
		originalClearActiveOverride()
		authorityWriteObserver?.({
			op: "clear",
			sessionId: undefined,
			requested: undefined,
			bound: store.getOverride(sessionId),
			generation: store.getAuthorityGeneration(),
		})
	}
	store.setOverride = (sid: string | undefined, override: SessionAutoApprovalOverride): void => {
		originalSetOverride(sid, override)
		authorityWriteObserver?.({
			op: "set",
			sessionId: sid,
			requested: override,
			bound: store.getOverride(sid),
			generation: store.getAuthorityGeneration(),
		})
	}
	let epochFenceObserver: ((info: { source: "cancel_fence" | "owner_switch"; epoch: number }) => void) | undefined
	const settings = {
		// ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W2): per-seam CLONE of the default
		// settings. The seam exposes `persistedSettings()` so a witness can
		// vary the persisted base; sharing the module constant let one witness
		// mutate `executeSafeCommands` for every later seam in the same file.
		persisted: structuredClone(DEFAULT_AUTO_APPROVAL_SETTINGS) as AutoApprovalSettings,
		sandboxMode: (seamOptions?.sandboxMode ?? undefined) as SandboxMode | undefined,
	}
	const minter = new MessageIdMinter()
	const turnStateTracker = new TurnStateTracker(minter)
	const messageTranslatorState = new MessageTranslatorState(minter)
	const backingFilePath = join(insideDir, `globalState-${Math.random().toString(36).slice(2)}.json`)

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

	const queuedFollowUps: Array<{ sessionId: string; prompt: string }> = []
	// ACT-CLINEMM-VTK-AA-01-C3-C3-C3 (W1 R11-3): the LIVE active owner identity.
	// A real owner switch moves the active session id and bumps the epoch fence
	// (frozen model `SwitchIdentity`); the fixture surfaces it through
	// `switchActiveOwner`.
	let liveSessionId = sessionId
	// ACT-CLINEMM-VTK-AA-01-C3-C3-C4: the session-host transport boundary double
	// (`sdkHost.send`) only RECORDS the queued wake input produced by the real
	// `buildSdkControllerEnqueueTerminalWake` closure. It decides nothing about
	// the wake and performs no provider dispatch.
	const wakeTransportEvents: Array<{
		sessionId: string
		prompt: string
		jobId: string | undefined
		delivery: string | undefined
	}> = []
	// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C1 (W1): opt-in REAL
	// `SdkSessionEventCoordinator`. Absent ⇒ the incumbent observer-only
	// default (every earlier witness unchanged). Present ⇒ the counters below
	// stay transparent OBSERVERS and the production-selected decision on the
	// ACTUAL coordinator instance is executed (the real result is returned /
	// awaited — never a fire-and-forget success).
	let realSessionEvents: SdkSessionEventCoordinator | undefined
	const sessionEventsStub = {
		// ACT-CLINEMM-VTK-AA-01-C3-C3-C4-C1 (Q12-4): OBSERVATION counters.
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C1 (W1): when
		// `enableRealSessionEvents()` attached an ACTUAL
		// `SdkSessionEventCoordinator`, the production-selected decision runs
		// and its real (a)sync result is returned / awaited.
		reevaluateDeferredContinuation: () => {
			sessionEventsStub.reevaluateDeferredContinuationCalls += 1
			realSessionEvents?.reevaluateDeferredContinuation()
		},
		reevaluateDeferredCompletionBarrier: async (): Promise<void> => {
			sessionEventsStub.reevaluateDeferredCompletionBarrierCalls += 1
			if (realSessionEvents) await realSessionEvents.reevaluateDeferredCompletionBarrier()
		},
		reevaluateDeferredContinuationCalls: 0,
		reevaluateDeferredCompletionBarrierCalls: 0,
	}
	// ACT-CLINEMM-VTK-AA-01-C3-C3-C4-C1 (F01): optional transparent forward to
	// an AUTHENTIC production local host. Absent ⇒ recorder-only (the C4
	// witnesses' declared transport double). Present ⇒ the recorder still
	// observes the input AND the real host receives it.
	let authenticHostTransport:
		| {
				send: (input: {
					sessionId: string
					prompt: string
					delivery?: string
					jobId?: string
					runtimeControlKind?: string
				}) => Promise<unknown>
				pendingPrompts: () => Promise<unknown[]>
		  }
		| undefined
	const activeSession = {
		get sessionId(): string {
			return liveSessionId
		},
		isRunning: true,
		sdkHost: {
			pendingPrompts: async () =>
				authenticHostTransport ? await authenticHostTransport.pendingPrompts() : ([] as unknown[]),
			abort: async () => undefined,
			send: async (input: {
				sessionId: string
				prompt: string
				delivery?: string
				jobId?: string
				runtimeControlKind?: string
			}) => {
				wakeTransportEvents.push({
					sessionId: input.sessionId,
					prompt: input.prompt,
					jobId: input.jobId,
					delivery: input.delivery,
				})
				if (authenticHostTransport) {
					return await authenticHostTransport.send(input)
				}
				return undefined
			},
		},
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

	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C1 (W1): opt-in REAL
	 * `SdkSessionEventCoordinator`.
	 *
	 * The production terminal ingress (`maybeReevaluateDeferredContinuationOnTerminalSettlement`
	 * and the terminal-idle / containment-failure publication path) then
	 * DELEGATES to the production-selected decision on an ACTUAL coordinator
	 * instance; the call counters above remain transparent OBSERVERS.
	 *
	 * Read/write inputs are backed by the SAME real state this seam already
	 * owns (live session identity, real message translator state + minter
	 * epoch, real task proxy, real message coordinator, real turn-state
	 * tracker) plus the caller's REAL runtime/queue/terminal providers
	 * (`gates`, e.g. the authentic `CommandJobManager`, the production-selected
	 * `BackgroundNotifyCoordinator` and the real local host queue count).
	 * Defaults read the real background composition when it exists.
	 *
	 * The completion authority is the PRODUCTION-SELECTED compiled Elm module
	 * (`getElmAuthorityCompletionDecision`) — the same module `SdkController`
	 * wires — never a verdict coded here.
	 *
	 * No witness that does not call this is affected: the observer-only
	 * default is preserved.
	 */
	const enableRealSessionEvents = (gates?: RealSessionEventsGates): SdkSessionEventCoordinator => {
		if (realSessionEvents) return realSessionEvents
		const coordinatorOptions = {
			messageTranslatorState,
			sessions: {
				getActiveSession: () => activeSession as never,
				setRunning: () => undefined,
			},
			messages,
			taskHistory: { updateTaskUsage: () => undefined },
			getTask: () => task,
			postStateToWebview: async () => undefined,
			setTurnPhase: (phase: string, anchorTs?: number, writerId?: string) =>
				turnStateTracker.setWithWriter(phase as never, anchorTs, {
					writerId: (writerId ?? "unknown-legacy-writer") as never,
					taskId: liveSessionId,
					epoch: minter.epoch,
				}),
			getTurnPhase: () => turnStateTracker.currentPhase,
			getElmCompletionAuthorityDecision: (sid?: string) => ElmAuthorityModule.getElmAuthorityCompletionDecision(sid ?? ""),
			flushElmAuthorityForSession: (sid: string) => ElmAuthorityModule.flushElmAuthorityForSession(sid),
			// REAL background terminal projection maintained by the production
			// `updateBackgroundCommandState` publication on this seam.
			getBackgroundCommandJobStates: () => (publisherThis.backgroundCommandJobStates as Record<string, string>) ?? {},
			getBackgroundCommandJobOwners: () =>
				(publisherThis.backgroundCommandJobOwners as Record<string, string | undefined>) ?? {},
			hasRunningBackgroundJobForOwner: (ownerSessionId: string | undefined) =>
				backgroundComposition?.manager.hasRunningBackgroundJobForOwner(ownerSessionId) ?? false,
			getActiveJobOwnershipSnapshot: () => backgroundComposition?.manager.getActiveJobOwnershipSnapshot() ?? [],
			getUnconsumedOwnedTerminalResultCount: (ownerSessionId: string | undefined) =>
				backgroundComposition?.notifyCoordinator.unconsumedTerminalCountForOwner(
					ownerSessionId ?? liveSessionId,
					task.taskId,
				) ?? 0,
			getUnconsumedOwnedTerminalJobIds: (ownerSessionId: string | undefined, taskId: string | undefined) =>
				backgroundComposition?.notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(
					ownerSessionId ?? liveSessionId,
					taskId,
				) ?? [],
			getActiveNotifyCount: (ownerSessionId?: string, taskId?: string) =>
				backgroundComposition?.notifyCoordinator.activeNotifyCountForOwner(ownerSessionId ?? "", taskId) ?? 0,
			hasActiveNotify: (jobId: string) => backgroundComposition?.notifyCoordinator.hasActiveNotify(jobId) ?? false,
			getLaunchedBackgroundJobIds: () => backgroundComposition?.launchedBackgroundJobs ?? [],
			...(gates ?? {}),
		} as unknown as SdkSessionEventCoordinatorOptions
		realSessionEvents = new SdkSessionEventCoordinator(coordinatorOptions)
		return realSessionEvents
	}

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
		reconciledBackgroundCommandJobs: new Set<string>(),
		postStateToWebview: async () => undefined,
		foregroundCommands: { isRunning: false },
		isRemoteConfigAvailable: false,
		currentRemoteConfigRevision: 0,
		ensureWorkspaceManager: async () => undefined,
		modelProfilesOwner: undefined,
		workingContextHostCapture: undefined,
		taskHistory: { listHistory: async () => [] },
		taskTelemetry: { get: () => undefined },
		sessionAutoApproval: { snapshot: () => ({ override: undefined, sessionId: undefined, armed: false }) },
		sessionEvents: sessionEventsStub,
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
	// ACT-CLINEMM-VTK-AA-01-C3-C3-C4: `updateBackgroundCommandState` calls the
	// private prototype helper `didProjectionChange`. On a real SdkController
	// instance the prototype supplies it; the fixture publishes through a plain
	// `this`, so bind the exact production predicate (conservative: any explicit
	// terminalState invalidates the no-op short-circuit).
	publisherThis.didProjectionChange = (terminalState?: unknown) => terminalState !== undefined

	let pendingPostLabel = "unlabelled_post"
	const postStateToWebview = async (): Promise<void> => {
		publishLabel = pendingPostLabel
		await prototype.flushStateToWebview.call(publisherThis)
	}
	publisherThis.postStateToWebview = postStateToWebview
	const publish = async (label: string): Promise<WireFrame> => {
		const before = frames.length
		pendingPostLabel = label
		await postStateToWebview()
		if (frames.length === before) {
			await waitForFrames(before + 1)
		}
		return frames[frames.length - 1]!
	}

	await subscribeToState(
		{
			getStateToPostToWebview: async () =>
				({ stateVersion: 0, epoch: 0, clineMessages: [], turnState: { phase: "idle", seq: 0 } }) as never,
		} as never,
		EmptyRequest.create({}),
		responseStream as never,
	)

	const decisions: DecisionRecord[] = []
	// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3: transparent synchronous observer
	// fired at the REAL decision-return boundary (right after the production
	// evaluate callback resolves, before the coordinator continuation).
	let decisionObserver: ((record: DecisionRecord) => void) | undefined
	// ACT-CLINEMM-VTK-AA-01-C3-C3-C3: deterministic barrier at the REAL authority-
	// evaluation await. `buildSdkControllerResolveHostAuthorization` reads the
	// override snapshot synchronously at entry, then `await`s
	// `buildPathAuthorityEvidence`; this gate lets the witness pause the actual
	// production evaluation after the snapshot read and before composition.
	let pathAuthorityGate: (() => Promise<void>) | undefined
	const setPathAuthorityGate = (gate: (() => Promise<void>) | undefined) => {
		pathAuthorityGate = gate
	}
	// ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W2): deterministic barrier at the REAL
	// parser-helper await inside `buildSdkControllerEvaluateCommandToolApproval`.
	// The helper body is a declared substitution; the real authority evaluation
	// and plan consumption still run.
	let parserHelperGate: (() => Promise<void>) | undefined
	const parserHelperInvokeLog: unknown[] = []
	const setParserHelperGate = (gate: (() => Promise<void>) | undefined) => {
		parserHelperGate = gate
	}
	const productionResolveHostAuthorization = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => settings.persisted,
		getSessionId: () => liveSessionId,
		getOverride: (sid) => store.getOverride(sid),
		getAuthorityGeneration: () => store.getAuthorityGeneration(),
		resolveActiveTemporaryExternalCanonicalRoots: () =>
			resolveActiveTemporaryExternalCanonicalRootsFromBackingFile({ backingFilePath }),
		buildPathAuthorityEvidence: async (toolInput, temporaryExternalCanonicalRoots) => {
			if (pathAuthorityGate) await pathAuthorityGate()
			return buildSdkControllerPathAuthorityEvidence({
				toolInput,
				temporaryExternalCanonicalRoots,
				getLastKnownWorkspaceRoot: () => workspaceRoot,
				getWorkspacePaths: async () => [workspaceRoot],
				getWorkspaceRoot: async () => workspaceRoot,
			})
		},
		mcpHub: undefined,
		resolveSandboxMode: () => settings.sandboxMode,
	})
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => productionResolveHostAuthorization(toolName, requestInput),
		getHelper: () =>
			({
				invoke: async (input: unknown) => {
					parserHelperInvokeLog.push(input)
					if (parserHelperGate) await parserHelperGate()
					// ACT-CLINEMM-AA-02-C3-C1: OPT-IN real helper capability. Absent
					// (every incumbent witness) ⇒ the declared substitution `null`.
					if (seamOptions?.parserHelper) {
						return await seamOptions.parserHelper.invoke(input)
					}
					return null
				},
			}) as never,
	})
	const evaluateCommandToolApproval = async (request: ToolApprovalRequest) => {
		const result = await callback({
			sessionId: liveSessionId,
			toolName: request.toolName,
			input: request.input,
		})
		if (result !== undefined) {
			const record = {
				toolCallId: request.toolCallId,
				approved: result.approved,
				kind: result.decision?.kind,
				source: result.decision?.source,
				reason: result.decision?.reason,
				inputDigest: sha256(JSON.stringify(request.input ?? null)),
			}
			decisions.push(record)
			decisionObserver?.(record)
		}
		return result ?? undefined
	}

	coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => liveSessionId,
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

	const executorInvocations: ExecutorAdmission[] = []
	let executorObserver: ((admission: ExecutorAdmission) => void) | undefined
	const executor = vi.fn(async (input: unknown, context: AgentToolContext) => {
		const ctx = context as { toolCallId?: string; runId?: string; sessionId?: string; iteration?: number }
		const admission = {
			toolCallId: String(ctx.toolCallId ?? ""),
			input,
			runId: ctx.runId,
			sessionId: ctx.sessionId,
			iteration: ctx.iteration,
		}
		executorInvocations.push(admission)
		executorObserver?.(admission)
		return { output: `fixture read: ${pkgPath}` }
	})
	const tool = {
		name: "run_commands",
		description: "Run shell commands",
		inputSchema: { type: "object" },
		execute: executor,
	} as unknown as AgentTool

	// ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W2): the job-control capability
	// (`cancel_command`) is a real command tool (isCommandTool) that routes
	// through the dedicated hard-deny path (evaluateCancelCommandToolApproval).
	// Its executor is a separate counter so a deny can be proven by zero
	// invocations of THIS tool.
	const cancelInvocations: ExecutorAdmission[] = []
	const cancelExecutor = vi.fn(async (input: unknown, context: AgentToolContext) => {
		cancelInvocations.push({
			toolCallId: String((context as { toolCallId?: string }).toolCallId ?? ""),
			input,
		})
		return { output: "cancelled" }
	})
	const cancelTool = {
		name: "cancel_command",
		description: "Cancel a running command job",
		inputSchema: { type: "object" },
		execute: cancelExecutor,
	} as unknown as AgentTool

	const buildRuntime = (steps: Array<() => AgentModelEvent[]>): AgentRuntime =>
		new AgentRuntime({
			sessionId,
			agentId: "agent-aa01-c3c3c2",
			conversationId: "conv-aa01-c3c3c2",
			model: new ScriptedModel(steps),
			tools: [tool, cancelTool],
			toolPolicies: { "*": { autoApprove: false } },
			requestToolApproval: (request) => coordinator.handleRequestToolApproval(request),
		})

	const ingressController = { task }
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2: the emitter captures the occurrence
	 * identity from the ACTIONABLE ask row resolved from the last published
	 * state's committed transcript + turnState, using the same shared production
	 * emission helper (`captureActionableApprovalRequestIdFromState`) as the
	 * real webview `useMessageHandlers` hook — the fixture does not mirror the
	 * resolution logic.
	 */
	const captureEmittedApprovalRequestId = (): string | undefined => {
		const lastFrame = frames[frames.length - 1]
		if (!lastFrame) return undefined
		const state = JSON.parse(lastFrame.stateJson) as ExtensionState
		return captureActionableApprovalRequestIdFromState(state.clineMessages ?? [], state.turnState)
	}
	const buildCanonicalResponse = (
		responseType: "yesButtonClicked" | "noButtonClicked" | "messageResponse",
		text?: string,
	): AskResponseRequest =>
		AskResponseRequest.create({
			...(text === undefined ? { responseType } : { responseType, text }),
			...approvalRequestIdFields(captureEmittedApprovalRequestId()),
		})
	const deliverIngressRequest = async (request: AskResponseRequest): Promise<void> => {
		await handleAskResponse(ingressController as never, request)
	}
	const deliverIngress = async (responseType: "yesButtonClicked" | "noButtonClicked" | "messageResponse", text?: string) => {
		await deliverIngressRequest(buildCanonicalResponse(responseType, text))
	}

	const pendingApprovalOwner = (): PendingApprovalOwner | undefined => {
		const candidate = coordinator as unknown as {
			pendingToolApprovalMessage?: {
				toolCallId: string
				messageTs: number
				toolName: string
				approvalRequestId?: string
			}
			pendingToolApprovalResolve?: unknown
		}
		if (!candidate.pendingToolApprovalResolve || !candidate.pendingToolApprovalMessage) {
			return undefined
		}
		return {
			toolCallId: candidate.pendingToolApprovalMessage.toolCallId,
			messageTs: candidate.pendingToolApprovalMessage.messageTs,
			toolName: candidate.pendingToolApprovalMessage.toolName,
			approvalRequestId: candidate.pendingToolApprovalMessage.approvalRequestId,
		}
	}

	const appendUnrelatedTrailingRow = async (text: string, label = "unrelated_trailing_row"): Promise<WireFrame> => {
		messages.appendAndEmit(
			[
				{
					ts: minter.nextId(),
					type: "say",
					say: "api_req_finished",
					text,
					partial: false,
				},
			],
			{ type: "status", payload: { sessionId, status: "running" } },
		)
		return publish(label)
	}

	const committedTurnState = (): { phase?: string; seq?: number; anchorTs?: number } | undefined => {
		const lastFrame = frames[frames.length - 1]
		if (!lastFrame) return undefined
		const state = JSON.parse(lastFrame.stateJson) as ExtensionState
		return state.turnState
	}

	const committedMessages = (): ExtensionState["clineMessages"] => {
		const lastFrame = frames[frames.length - 1]
		if (!lastFrame) return []
		const state = JSON.parse(lastFrame.stateJson) as ExtensionState
		return state.clineMessages
	}

	const overrideRebuildCalls: Array<{ prev: string }> = []
	const overrideIngressThis: Record<string, unknown> = {
		sessions: { getActiveSession: () => activeSession },
		sessionAutoApproval: store,
		sessionAutoApprovalRebuild: {
			handleOverrideChanged: (prev: string) => {
				overrideRebuildCalls.push({ prev })
				return false
			},
		},
		postStateToWebview,
	}
	const driveSessionAutoApprovalOverride = async (override: SessionAutoApprovalOverride): Promise<void> => {
		const controllerProxy = {
			setSessionAutoApprovalOverride: (value: SessionAutoApprovalOverride) =>
				(
					SdkController.prototype as unknown as {
						setSessionAutoApprovalOverride: (this: unknown, value: SessionAutoApprovalOverride) => Promise<void>
					}
				).setSessionAutoApprovalOverride.call(overrideIngressThis, value),
		}
		await rpcSetSessionAutoApprovalOverride(controllerProxy as never, { override } as never)
	}
	const boundOverride = (): SessionAutoApprovalOverride => store.getOverride(sessionId)

	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C3 (W2): drive the REAL host cancel ingress —
	 * `SdkTaskControlCoordinator.cancelTask()` — which composes the production
	 * ordering: clearPending("Task cancelled") → raiseCancelFence (epoch bump) →
	 * sdkHost.abort → setRunning(false) → publish.
	 */
	const hostCancelTask = async (): Promise<void> => {
		// ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1 (W2): the REAL host cancel ingress is
		// `SdkController.cancelTask()`, which clears the bound session override
		// (`this.sessionAutoApproval.clearActiveOverride()`, SdkController.ts
		// ~6344) BEFORE `await this.taskControl.cancelTask()`. Mirror that
		// production composition here so the seam's cancel is faithful.
		store.clearActiveOverride()
		const taskControl = new SdkTaskControlCoordinator({
			sessions: {
				getActiveSession: () => activeSession,
				setRunning: () => undefined,
			} as never,
			interactions: coordinator,
			messages,
			taskHistory: {} as never,
			taskOperationFence: new TaskOperationFence(),
			getTask: () => task,
			setTask: () => undefined,
			onAskResponse,
			resetMessageTranslator: () => undefined,
			postStateToWebview,
			rebuilds: { runTaskTransition: async <T>(operation: () => Promise<T>): Promise<T> => operation() },
			clearTaskSettings: async () => undefined,
			setTurnPhase: (phase, anchorTs, writerId) =>
				turnStateTracker.setWithWriter(phase, anchorTs, {
					writerId: (writerId ?? "unknown-legacy-writer") as never,
					taskId: liveSessionId,
					epoch: minter.epoch,
				}),
			getTurnPhase: () => turnStateTracker.currentPhase,
			raiseCancelFence: () => {
				minter.bumpEpoch()
				epochFenceObserver?.({ source: "cancel_fence", epoch: minter.epoch })
			},
			resolveCancelledTerminalTelemetryReport: () => undefined,
		})
		await taskControl.cancelTask()
	}

	let backgroundComposition: BackgroundComposition | undefined
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C4: compose the REAL production background
	 * terminal arm:
	 *   createVscodeExtraTools -> production `run_commands`/`command_status`
	 *     -> REAL `CommandJobManager` (controlled supervisor + postcondition probe)
	 *     -> REAL `BackgroundNotifyCoordinator` with the PRODUCTION-SELECTED
	 *        terminal consumption authority (no `consumeTerminalAuthority`
	 *        override — the compiled Elm kernel reached through
	 *        `defaultElmAuthority`)
	 *     -> REAL `buildSdkControllerEnqueueTerminalWake` (queued transport)
	 *     -> REAL `AgentRuntime` + scripted provider.
	 *
	 * Fixture wrapper (declared): the manager's `onCommandJobLifecycle` sink
	 * mirrors the production `SdkController.handleCommandJobLifecycle`
	 * composition — it calls the EXACT exported production consumer
	 * `recordTerminalReceiptFromLifecycle(coordinator, event)` and then the
	 * production `Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement`.
	 * The projection publisher is the REAL
	 * `SdkController.prototype.updateBackgroundCommandState` bound to the same
	 * fixture `this` the seam already uses for state publication.
	 */
	const initBackground = async (options?: { backgroundJoinMode?: "yield" | "join" }): Promise<BackgroundComposition> => {
		if (backgroundComposition) return backgroundComposition
		const wakeDecisionRecords: Array<{ jobId: string; decision: string; reason: string | undefined }> = []
		const launchedBackgroundJobs: string[] = []
		const lifecycleEventsReceived: Array<{ event: string; jobId: string; state: string; receiptKind: string }> = []
		const lifecycleEventObjects: CommandJobLifecycleEvent[] = []
		const spawnedSupervisors: Array<{ resolveExit: (code: number | null) => void; stdout: string }> = []
		const runObservations: string[] = []
		let postconditionOverride: "gone" | "alive" | "eperm" | "unknown" | undefined
		let pidCounter = 995000

		const notifyCoordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: liveSessionId, taskId: task.taskId }),
			enqueueTerminalWake: buildSdkControllerEnqueueTerminalWake({
				getActiveSession: () => activeSession as never,
				logger: { warn: () => {} },
			}),
			now: () => Date.now(),
			// NO consumeTerminalAuthority override: the production-selected
			// compiled Elm `background-notify-authority` kernel decides.
			recordNotifyDecision: (record: NotifyDecisionRecord) => {
				wakeDecisionRecords.push({ jobId: record.jobId, decision: record.decision, reason: record.reason })
			},
			onOwnedTerminalSetDrained: () => undefined,
		})

		const manager = new CommandJobManager({
			maxWaitBudgetMs: 50,
			maxExecutionDeadlineMs: 60_000,
			terminalPostconditionProbe: () => postconditionOverride ?? "gone",
			spawnFactory: () => {
				const pid = ++pidCounter
				let resolveExit: (code: number | null) => void = () => {}
				const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
					resolveExit = (code) => resolve({ exitCode: code, signal: null })
				})
				const handle = { resolveExit, stdout: "" }
				spawnedSupervisors.push(handle)
				return Object.freeze({
					exit: exitPromise as unknown as Promise<never>,
					pid,
					pgid: pid,
					killTree: async () => {},
					terminateTree: async () => {
						resolveExit(0)
						return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
					},
					stdoutSnapshot: () => ({ text: handle.stdout, totalChars: handle.stdout.length, dropped: false }),
					stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
				}) as unknown as SupervisableShellProcess
			},
			onCommandJobLifecycle: (event: CommandJobLifecycleEvent) => {
				lifecycleEventObjects.push(event)
				const receipt = recordTerminalReceiptFromLifecycle(notifyCoordinator, event)
				lifecycleEventsReceived.push({
					event: event.event,
					jobId: event.jobId,
					state: event.jobState,
					receiptKind: receipt.kind,
				})
				SdkController.maybeReevaluateDeferredContinuationOnTerminalSettlement(event, sessionEventsStub as never)
			},
		})

		const updateBackgroundCommandState = (
			running: boolean,
			jobId?: string,
			terminalState?: never,
			evidence?: never,
			ownerSessionId?: string,
		): Promise<void> =>
			(
				SdkController.prototype as unknown as {
					updateBackgroundCommandState: (this: unknown, ...args: unknown[]) => Promise<void>
				}
			).updateBackgroundCommandState.call(publisherThis, running, jobId, terminalState, evidence, ownerSessionId)

		const tools = await createVscodeExtraTools({ getServers: () => [] } as never, {
			cwd: workspaceRoot,
			getTerminalManager: () => {
				throw new Error("foreground terminal not used in the C3-C3-C4 background terminal witness")
			},
			vscodeTerminalExecutionMode: "backgroundExec",
			backgroundJoinMode: options?.backgroundJoinMode ?? "join",
			commandJobManager: manager,
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId: liveSessionId, taskId: task.taskId }),
			onBackgroundStateChange: (
				running: boolean,
				jobId: string | undefined,
				terminalState?: "exited" | "cancelled" | "deadline_exceeded" | "spawn_failed" | "containment_failed",
				_evidence?: { isLiveInManager?: boolean },
				ownerSessionId?: string,
			) => updateBackgroundCommandState(running, jobId, terminalState as never, undefined, ownerSessionId),
			recordLaunchedBackgroundJob: (jobId: string) => launchedBackgroundJobs.push(jobId),
		})
		const rawRunTool = tools.find((t) => t.name === "run_commands") as unknown as AgentTool
		if (!rawRunTool) throw new Error("the production builder did not supply the run_commands tool")
		const runCommandsTool: AgentTool = {
			...rawRunTool,
			async execute(input: unknown, context: unknown) {
				const output = await (rawRunTool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(input, context)
				runObservations.push(backgroundToolResultText(output))
				return output
			},
		} as AgentTool
		const commandStatusTool = tools.find((t) => t.name === "command_status") as unknown as AgentTool | undefined

		const buildBackgroundRuntime = (steps: Array<() => AgentModelEvent[]>): AgentRuntime =>
			new AgentRuntime({
				sessionId,
				agentId: "agent-aa01-c3c3c4",
				conversationId: "conv-aa01-c3c3c4",
				model: new ScriptedModel(steps),
				tools: commandStatusTool ? [runCommandsTool, commandStatusTool] : [runCommandsTool],
				toolPolicies: { "*": { autoApprove: false } },
				requestToolApproval: (request: Parameters<typeof coordinator.handleRequestToolApproval>[0]) =>
					coordinator.handleRequestToolApproval(request),
			} as never)

		backgroundComposition = {
			manager,
			notifyCoordinator,
			runCommandsTool,
			commandStatusTool,
			buildBackgroundRuntime,
			spawnedSupervisors,
			wakeDecisionRecords,
			wakeTransportEvents,
			lifecycleEventsReceived,
			lifecycleEventObjects,
			runObservations,
			launchedBackgroundJobs,
			backgroundProjection: () => ({ ...(publisherThis.backgroundCommandJobStates as Record<string, string>) }),
			backgroundOwners: () => ({ ...(publisherThis.backgroundCommandJobOwners as Record<string, string>) }),
			backgroundRunning: () => publisherThis.backgroundCommandRunning === true,
			setPostconditionOverride: (value) => {
				postconditionOverride = value
			},
			dispose: async () => {
				try {
					await manager.dispose()
				} catch {
					// best effort
				}
				try {
					notifyCoordinator.dispose()
				} catch {
					// best effort
				}
			},
		}
		return backgroundComposition
	}

	const cleanup = () => {
		try {
			rmSync(insideDir, { recursive: true, force: true })
		} catch {
			// best effort
		}
	}

	return {
		workspaceRoot,
		pkgPath,
		insideDir,
		minter,
		turnStateTracker,
		frames,
		waitForFrames,
		setNextPostLabel: (label: string) => {
			pendingPostLabel = label
		},
		publish,
		task,
		coordinator,
		decisions,
		executorInvocations,
		executor,
		cancelInvocations,
		buildRuntime,
		deliverIngress,
		buildCanonicalResponse,
		deliverIngressRequest,
		appendUnrelatedTrailingRow,
		committedTurnState,
		committedMessages,
		queuedFollowUps,
		pendingApprovalOwner,
		persistedSettings: () => settings.persisted,
		boundOverride,
		driveSessionAutoApprovalOverride,
		overrideRebuildCalls,
		setPathAuthorityGate,
		setParserHelperGate,
		parserHelperInvocations: () => parserHelperInvokeLog.length,
		parserHelperInputs: () => [...parserHelperInvokeLog],
		setDecisionObserver: (fn) => {
			decisionObserver = fn
		},
		setExecutorObserver: (fn) => {
			executorObserver = fn
		},
		setAuthorityWriteObserver: (fn) => {
			authorityWriteObserver = fn
		},
		setEpochFenceObserver: (fn) => {
			epochFenceObserver = fn
		},
		authorityGeneration: () => store.getAuthorityGeneration(),
		switchActiveOwner: (nextSessionId: string) => {
			liveSessionId = nextSessionId
			minter.bumpEpoch()
			epochFenceObserver?.({ source: "owner_switch", epoch: minter.epoch })
		},
		currentSessionId: () => liveSessionId,
		hostCancelTask,
		initBackground,
		attachAuthenticHostTransport: (transport) => {
			authenticHostTransport = transport
		},
		sessionEventsCalls: () => ({
			continuation: sessionEventsStub.reevaluateDeferredContinuationCalls,
			completionBarrier: sessionEventsStub.reevaluateDeferredCompletionBarrierCalls,
		}),
		enableRealSessionEvents,
		realSessionEventsCoordinator: () => realSessionEvents,
		cleanup,
	}
}
