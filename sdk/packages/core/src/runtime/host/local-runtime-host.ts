import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import type { ResourceAdmissionEnvelope } from "@cline/agents";
import type * as LlmsProviders from "@cline/llms";
import {
	type AgentConfig,
	type AgentEvent,
	type AgentMessage,
	type AgentResult,
	type AgentRuntimeEvent,
	type AgentRuntimeRecoverySnapshot,
	type BasicLogger,
	captureSdkError,
	createSessionId,
	EXECUTION_STAGNATION_TERMINATION_REASON,
	type ExecutionStagnationDecisionSnapshot,
	// ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1):
	// the SINGLE place migration eligibility is established. This host is the
	// task owner that OWNS the envelope, so it is the trusted construction
	// boundary.
	establishTaskGlobalInferenceAuthority,
	type ITelemetryService,
	isLikelyAuthError,
	type LiveAgentRuntimeStateSnapshot,
	normalizeUserInput,
	type ToolDefinition,
} from "@cline/shared";
import { setHomeDirIfUnset } from "@cline/shared/storage";
import { isOAuthProvider } from "../../auth/provider-auth-registry";
import type { ConnectorsRequest } from "../../extensions/composio/composio-meta-tools";
import {
	AdjudicationEvidenceRegistry,
	applyAdjudicationPublicationInstruction,
	attachEvidenceHandlesToAgentMessages,
	buildAcquisitionEvidenceLedger,
} from "../../extensions/context/adjudication-continuity";
import {
	createCompactionStateAwarePrepareTurn,
	createContextCompactionPrepareTurn,
	createImportedHistoryCompactionPrepareTurn,
} from "../../extensions/context/compaction";
import { resolveSummarizerConfig } from "../../extensions/context/compaction-shared";
import {
	applyPckInferencePolicy,
	resolvePckInferencePolicy,
} from "../../extensions/context/precompaction-knowledge-checkpoint/inference-policy";
import { applyPckPhysicalRequestPolicy } from "../../extensions/context/precompaction-knowledge-checkpoint/physical-request-policy";
import {
	forwardPckTerminalObservations,
	isPckClosedEnabled,
	resolvePckDeadlineMs,
} from "../../extensions/context/precompaction-knowledge-checkpoint/runtime";
import { generateSummary } from "../../extensions/context/summary-generation";
import type {
	McpAppResourceReadRequest,
	McpAppsRuntime,
	McpAppToolBinding,
	McpAppToolCallRequest,
	McpResourceReadResult,
	McpToolCallResult,
} from "../../extensions/mcp";
import { defaultMcpToolNameTransform } from "../../extensions/mcp/name-transform";
import {
	formatSessionPluginIssue,
	isPluginCommand,
} from "../../extensions/plugin/plugin-registry";
import type { ToolExecutors } from "../../extensions/tools";
import {
	DefaultToolNames,
	RunCommandExecutionController,
} from "../../extensions/tools";
import { cleanupStaleDetachedCommandLogs } from "../../extensions/tools/executors/bash";
import type { TeamEvent } from "../../extensions/tools/team";
import type { HookEventPayload } from "../../hooks";
import { buildTelemetryAgentIdentity } from "../../services/agent-events";
import { resolveWorkspacePath } from "../../services/config";
import { resolveConnectionProviderConfig } from "../../services/llms/handler-factory";
import { prepareLocalRuntimeBootstrap } from "../../services/local-runtime-bootstrap";
import {
	executePluginCommand,
	listPluginCommands,
	type PluginCommandsApi,
} from "../../services/plugin-command-api";
import { PluginCommandManager } from "../../services/plugin-commands";
import { nowIso } from "../../services/session-artifacts";
import {
	toSessionRecord,
	withLatestAssistantTurnMetadata,
} from "../../services/session-data";
import { readImportedFromMetadata } from "../../services/session-import/service";
import {
	emitMentionTelemetry,
	emitSessionCreationTelemetry,
} from "../../services/session-telemetry";
import { ProviderSettingsManager } from "../../services/storage/provider-settings-manager";
import {
	captureAgentCreated,
	captureAgentTeamCreated,
	captureConversationTurnEvent,
	captureModeSwitch,
	captureTaskCompleted,
	captureToolUsage,
} from "../../services/telemetry/core-events";
import { resolveCoreDistinctId } from "../../services/telemetry/distinct-id";
import { classifyBumpText } from "../../services/telemetry/stall-signals";
import {
	accumulateUsageTotals,
	createInitialAccumulatedUsage,
	summarizeUsageFromMessages,
	sumUsageTotals,
} from "../../services/usage";
import { enrichPromptWithMentions } from "../../services/workspace";
import { resolveStartSessionWorkspace } from "../../services/workspace/chat-workspace";
import {
	type GitWorkspaceState,
	hasCurrentSessionGitMetadata,
	readGitWorkspaceState,
	withSessionGitMetadata,
} from "../../services/workspace/workspace-manifest";
import {
	readSessionHistoryOriginMetadata,
	withSessionHistoryOriginMetadata,
} from "../../session/history-origin";
import {
	projectSessionCompactionState,
	type SessionCompactionState,
} from "../../session/models/session-compaction";
import {
	type SessionManifest,
	SessionManifestSchema,
} from "../../session/models/session-manifest";
import type { SessionRow } from "../../session/models/session-row";
import type { RootSessionArtifacts } from "../../session/services/session-service";
import { createCoreSessionSnapshot } from "../../session/session-snapshot";
import { SessionVersioningService } from "../../session/session-versioning-service";
import {
	buildTeamRunContinuationPrompt,
	formatModePrompt,
	hasPendingTeamRunWork,
	notifyTeamRunWaiters,
	shouldAutoContinueTeamRuns,
	waitForTeamRunUpdates,
} from "../../session/team";
import {
	isNonTerminalSessionStatus,
	SessionSource,
	type SessionStatus,
} from "../../types/common";
import type { CoreSessionConfig } from "../../types/config";
import type { CoreSessionEvent } from "../../types/events";
import type { ActiveSession, PreparedTurnInput } from "../../types/session";
import {
	type CompletionProvenance,
	type CompletionProvenanceWriteResult,
	buildCompletionProvenanceMessage,
	completionProvenanceKey,
	isCompletionProvenance,
	readCompletionProvenance,
	buildCompletionProvenanceHistoryMessage,
	readCompletionProvenanceHistory,
} from "./completion-authority-provenance";
import type { SessionRecord } from "../../types/sessions";
import type { RuntimeCapabilities } from "../capabilities";
import { normalizeRuntimeCapabilities } from "../capabilities";
import { normalizeConnectionUpdate } from "../config/connection-update";
import { DefaultRuntimeBuilder } from "../orchestration/runtime-builder";
import {
	OAuthReauthRequiredError,
	type RuntimeOAuthResolution,
	RuntimeOAuthTokenManager,
} from "../orchestration/runtime-oauth-token-manager";
import type { RuntimeBuilder } from "../orchestration/session-runtime";
import { SessionRuntime } from "../orchestration/session-runtime-orchestrator";
import { markHostRuntimeControl } from "../turn-queue/host-runtime-control-brand";
import { PendingPromptsController } from "../turn-queue/pending-prompt-service";
import { manifestToSessionRecord } from "./history";
import { AgentEventBridge } from "./local/agent-event-bridge";
import {
	type SessionBackend,
	toActiveSessionRecord,
} from "./local/session-record";
import {
	invokeBackend,
	invokeBackendOptional,
	invokeBackendOptionalValue,
} from "./local/session-service-invoker";
import {
	createSessionSpawnTool,
	createSessionSubAgentLifecycleCallbacks,
	type SubAgentStartTracker,
} from "./local/spawn-tool";
import { loadUserFileContent } from "./local/user-files";
import type {
	HostOwnershipFactsSnapshotInternal,
	ListSessionsOptions,
	PendingPromptsServiceApi,
	ResolvedStartSessionInput,
	RestoreSessionInput,
	RestoreSessionResult,
	RuntimeHost,
	RuntimeHostSubscribeOptions,
	SendSessionInput,
	SessionAccumulatedUsage,
	SessionConnectionUpdate,
	SessionUsageSummary,
	StartSessionInput,
	StartSessionResult,
} from "./runtime-host";
import { SessionNotFoundError } from "./runtime-host";
import {
	cloneAccumulatedUsage,
	RuntimeHostEventBus,
	readPersistedMessagesFile,
	replaySubagentHookEvent,
} from "./runtime-host-support";
import {
	markTaskAsBudgeted,
	TaskResourceBudgetAuthority,
	wasTaskPreviouslyBudgeted,
} from "./task-resource-budget-authority";

const MAX_SCAN_LIMIT = 5000;

// Detached-log retention timers are process-local and intentionally unref'd.
// Recover once for every process that owns a LocalRuntimeHost so embedders get
// the same restart cleanup guarantee as the Hub daemon. A failed scan is
// cleared so a later host construction can retry it.
let detachedCommandLogRecovery: Promise<void> | undefined;

function recoverDetachedCommandLogsOnce(
	logger?: BasicLogger,
	telemetry?: ITelemetryService,
): void {
	if (detachedCommandLogRecovery) return;
	detachedCommandLogRecovery = cleanupStaleDetachedCommandLogs()
		.then(() => undefined)
		.catch((error) => {
			detachedCommandLogRecovery = undefined;
			logger?.error?.("Detached command log recovery failed", { error });
			captureSdkError(telemetry, {
				component: "core",
				operation: "command.detached_log_recovery",
				error,
				severity: "warn",
				handled: true,
			});
		});
}

function asFiniteUsageNumber(value: unknown): number | undefined {
	return typeof value === "number" && Number.isFinite(value)
		? value
		: undefined;
}

function parseAccumulatedUsage(
	value: unknown,
): SessionAccumulatedUsage | undefined {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		return undefined;
	}
	const record = value as Record<string, unknown>;
	const inputTokens = asFiniteUsageNumber(record.inputTokens);
	const outputTokens = asFiniteUsageNumber(record.outputTokens);
	const cacheReadTokens = asFiniteUsageNumber(record.cacheReadTokens);
	const cacheWriteTokens = asFiniteUsageNumber(record.cacheWriteTokens);
	const totalCost = asFiniteUsageNumber(record.totalCost);
	if (
		inputTokens === undefined ||
		outputTokens === undefined ||
		cacheReadTokens === undefined ||
		cacheWriteTokens === undefined ||
		totalCost === undefined
	) {
		return undefined;
	}
	return {
		inputTokens,
		outputTokens,
		cacheReadTokens,
		cacheWriteTokens,
		totalCost,
	};
}

function maxAccumulatedUsage(
	left: SessionAccumulatedUsage,
	right: SessionAccumulatedUsage,
): SessionAccumulatedUsage {
	return {
		inputTokens: Math.max(left.inputTokens, right.inputTokens),
		outputTokens: Math.max(left.outputTokens, right.outputTokens),
		cacheReadTokens: Math.max(left.cacheReadTokens, right.cacheReadTokens),
		cacheWriteTokens: Math.max(left.cacheWriteTokens, right.cacheWriteTokens),
		totalCost: Math.max(left.totalCost, right.totalCost),
	};
}

function isIncomingCompactionStateStale(
	incoming: SessionCompactionState,
	current: SessionCompactionState | undefined,
): boolean {
	if (!current) {
		return false;
	}
	if (incoming.source_message_count !== current.source_message_count) {
		return incoming.source_message_count < current.source_message_count;
	}
	return Date.parse(incoming.updated_at) < Date.parse(current.updated_at);
}

export interface LocalRuntimeHostOptions {
	distinctId?: string;
	sessionService: SessionBackend;
	runtimeBuilder?: RuntimeBuilder;
	connectorsRequest?: ConnectorsRequest;
	createAgent?: (config: AgentConfig) => SessionRuntime;
	capabilities?: RuntimeCapabilities;
	toolPolicies?: AgentConfig["toolPolicies"];
	providerSettingsManager?: ProviderSettingsManager;
	oauthTokenManager?: RuntimeOAuthTokenManager;
	telemetry?: ITelemetryService;
	logger?: BasicLogger;
	/**
	 * Default custom `fetch` implementation threaded into every
	 * `ProviderConfig.fetch` built during local session bootstrap. Used by
	 * the AI gateway providers when issuing HTTP requests.
	 */
	fetch?: typeof fetch;
	/**
	 * ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 (P0+P1 fix):
	 *
	 * Optional capture hooks threaded through to the
	 * `PendingPromptsController` so C4 (pending_prompt_enqueued) +
	 * C5 (pending_prompt_dequeued) + C6 (continuation_scheduled) can
	 * be observed from a host-side capture module without making the
	 * SDK depend on apps/vscode. The default production wiring in
	 * `apps/vscode/src/sdk/vscode-runtime-builder.ts` supplies these
	 * from the dogfood-only Continuation Cardinality Authority
	 * capture module; tests / external embedders may omit them and
	 * the controller is a complete no-op.
	 *
	 * The P0 fix split the C5/C6 observation into distinct hooks
	 * (`onBeforeDrain` for dequeue, `onBeforeDispatch` for send)
	 * so C5=1 with C6=2 is observable as a duplicate-dispatch
	 * fingerprint.
	 *
	 * The P0 fix also stopped hard-coding C7/C8 origin; the
	 * host derives the origin from `input.delivery`.
	 *
	 * The P1 fix threads `jobId` through `onBeforeDrain`,
	 * `onBeforeDispatch`, `onRunTurnStarted`, and `onAgentTurnDone`
	 * so the JSONL can correlate one logical job through
	 * C4 → C5 → C6 → C7 → C8.
	 */
	pendingPromptCapture?: {
		onEnqueue?: (input: {
			sessionId: string;
			delivery: "queue" | "steer";
			promptId: string;
			jobId?: string;
		}) => void;
		onBeforeDrain?: (input: {
			sessionId: string;
			promptId: string;
			delivery: "queue" | "steer";
			jobId?: string;
		}) => void;
		onBeforeDispatch?: (input: {
			sessionId: string;
			promptId: string;
			delivery: "queue" | "steer";
			jobId?: string;
		}) => void;
		/**
		 * ACT-CLINEMM-BJCC-09 — QUEUE-ENTRY RETIREMENT.
		 *
		 * Fired when a queue entry is legitimately REMOVED (`pendingPrompts
		 * .delete`) without ever starting a run. Optional: when undefined the
		 * controller's retirement report is a no-op.
		 */
		onRetire?: (input: {
			sessionId: string;
			promptId: string;
			delivery: "queue" | "steer";
			jobId?: string;
		}) => void;
		/**
		 * ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 (P0 fix):
		 *
		 * Fired at the start of every `runTurn` call, BEFORE the
		 * queue/steer short-circuit, so the capture covers BOTH the
		 * "drain dispatched a queued prompt" path (callback fires
		 * here too) AND the "user-supplied immediate prompt" path.
		 * Use this for C7 (run_turn_started). The host derives the
		 * origin from `input.delivery` (the `pending_prompt_drain`
		 * hard-coding bug is fixed — see the reviewer note in
		 * `vscode-session-host.ts`).
		 */
		onRunTurnStarted?: (input: {
			sessionId: string;
			delivery: "queue" | "steer" | undefined;
			jobId?: string;
		}) => void;
		/**
		 * Fired when an agent turn's run completes (C8 — agent_turn_done).
		 * Fires on every finishReason, including "completed" /
		 * "aborted" / "error". The host-side completion commit
		 * observer uses this to distinguish "agent turn done" from
		 * "user-visible completion commit". The host derives the
		 * origin from `input.delivery` (no hard-coding).
		 */
		onAgentTurnDone?: (input: {
			sessionId: string;
			finishReason: string;
			delivery: "queue" | "steer" | undefined;
			jobId?: string;
		}) => void;
		/**
		 * ACT-CLINEMM-POST-CONTINUATION-RUN-STALL02 (bounded
		 * diagnostic-only observation seam):
		 *
		 * Fired at the FIRST EXECUTABLE LINE of
		 * `executeTurn(session, input)` in `LocalRuntimeHost`,
		 * BEFORE the await chain (`prepareTurnInput` →
		 * `ensureSessionPersisted` →
		 * `refreshActiveSessionGitMetadata` →
		 * `syncOAuthCredentials` → `markTurnRunning` →
		 * `executeAgentTurn`) begins. This is the FIRST currently-
		 * unobservable boundary after C7 (`run_turn_started`) and
		 * it discriminates:
		 *
		 *   - C7 fired → onExecuteTurnPreludeEnter fired → (no C8):
		 *     `EXECUTE_TURN_PRELUDE_STALL` (stall is INSIDE
		 *     `executeAgentTurn` → `AgentRuntime.execute` →
		 *     model.stream / beforeModel hooks / prepareTurn /
		 *     compaction).
		 *
		 *   - C7 fired → onExecuteTurnPreludeEnter NOT fired → (no
		 *     C8): `EXECUTE_TURN_PRELUDE_HUNG` (stall is in the
		 *     prelude awaits themselves).
		 *
		 * CORRECTION01 (this ACT): the capture site was MOVED from
		 * the caller-side line in `runTurn` (immediately before the
		 * `executeTurn(...)` await) to the first executable line
		 * inside `executeTurn` itself. The caller-side placement
		 * proved only that `runTurn` reached the call site; it
		 * could not prove `executeTurn` had begun executing. In
		 * JavaScript, code before the first `await` inside an async
		 * function executes synchronously when that function is
		 * called; firing the hook on the first executable line of
		 * `executeTurn` is the only placement that proves the
		 * prelude entered.
		 *
		 * FROZEN per §3 of
		 * ACT-CLINEMM-POST-CONTINUATION-RUN-STALL02 (stage name and
		 * option name are FIXED — see the production-shape witness
		 * at
		 * apps/vscode/src/sdk/__tests__/post-continuation-run-stall02-correction01.pcrs02c01.c24-c-bridge.test.ts
		 * which pins the corrected placement).
		 *
		 * When undefined (production default), the production path
		 * is a complete no-op.
		 */
		onExecuteTurnPreludeEnter?: (input: {
			sessionId: string;
			delivery: "queue" | "steer" | undefined;
			jobId?: string;
		}) => void;
	};
}

/** Plugin events that act on a session (prompts) rather than report. */
function isSessionDirectedPluginEvent(name: string): boolean {
	return (
		name === "steer_message" ||
		name === "queue_message" ||
		name === "pending_prompt"
	);
}

export class LocalRuntimeHost implements RuntimeHost {
	public readonly runtimeAddress = undefined;
	public readonly pendingPrompts: PendingPromptsServiceApi;
	public readonly pluginCommands: PluginCommandsApi;
	private readonly pluginCommandManager: PluginCommandManager;
	private readonly sessionService: SessionBackend;
	private readonly runtimeBuilder: RuntimeBuilder;
	private readonly createAgentInstance: (config: AgentConfig) => SessionRuntime;
	private readonly toolExecutors?: Partial<ToolExecutors>;
	private readonly defaultCapabilities?: RuntimeCapabilities;
	private readonly defaultToolPolicies?: AgentConfig["toolPolicies"];
	private readonly providerSettingsManager: ProviderSettingsManager;
	private readonly oauthTokenManager: RuntimeOAuthTokenManager;
	private readonly defaultTelemetry?: ITelemetryService;
	private readonly distinctId: string;
	private readonly defaultLogger?: BasicLogger;
	private readonly defaultFetch?: typeof fetch;
	private readonly pendingPromptCaptureHooks: LocalRuntimeHostOptions["pendingPromptCapture"];
	private readonly connectorsRequest?: ConnectorsRequest;
	private readonly events = new RuntimeHostEventBus();
	private readonly sessions = new Map<string, ActiveSession>();
	/**
	 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-01 (F02): the set of completion
	 * provenance observations whose durability has been ACKNOWLEDGED by the
	 * persistence owner. This is what separates an in-memory materialization
	 * from a durable write, so a failed write stays pending and the next
	 * identical observation retries it instead of short-circuiting on the
	 * in-memory presence of the record.
	 */
	private readonly acknowledgedCompletionProvenance = new Set<string>();
	/**
	 * HCE-02 CORRECTION-01 (W0): the TASK-AUTHORITY-owned resource envelope,
	 * keyed by the host-owned session (= task) id.
	 *
	 * This host owns the session/task lifetime, so this map is the
	 * authoritative owner of resource authorization: every runtime recreation
	 * for the SAME session receives the SAME envelope (so a rebuild, provider
	 * change, compaction rebuild, mode switch or ordinary retry cannot
	 * replenish it), while a NEW session receives an independent envelope.
	 * Entries are deliberately retained for the lifetime of the process so a
	 * stop/start of the same task cannot mint a fresh allowance.
	 */
	private readonly taskResourceBudgets = new TaskResourceBudgetAuthority();
	// Serializes manifest read-modify-writes per session; see mutateSessionManifest.
	private readonly manifestMutationQueues = new Map<string, Promise<void>>();
	private readonly usageBySession = new Map<string, SessionAccumulatedUsage>();
	private readonly aggregateUsageBySession = new Map<
		string,
		SessionAccumulatedUsage
	>();
	private readonly subAgentStarts: SubAgentStartTracker = new Map();
	private readonly pendingPromptsController: PendingPromptsController;
	private readonly eventBridge: AgentEventBridge;
	private readonly sessionVersioning = new SessionVersioningService();
	private readonly runCommandExecutionController =
		new RunCommandExecutionController();

	constructor(options: LocalRuntimeHostOptions) {
		const homeDir = homedir();
		if (homeDir) setHomeDirIfUnset(homeDir);
		const distinctId = resolveCoreDistinctId(options.distinctId);
		this.distinctId = distinctId;
		this.sessionService = options.sessionService;
		this.runtimeBuilder = options.runtimeBuilder ?? new DefaultRuntimeBuilder();
		this.createAgentInstance =
			options.createAgent ?? ((config) => new SessionRuntime(config));
		this.defaultCapabilities = normalizeRuntimeCapabilities(
			options.capabilities,
		);
		this.toolExecutors = this.defaultCapabilities?.toolExecutors;
		this.defaultToolPolicies = options.toolPolicies;
		this.providerSettingsManager =
			options.providerSettingsManager ?? new ProviderSettingsManager();
		this.oauthTokenManager =
			options.oauthTokenManager ??
			new RuntimeOAuthTokenManager({
				providerSettingsManager: this.providerSettingsManager,
				telemetry: options.telemetry,
			});
		this.defaultTelemetry = options.telemetry;
		this.defaultLogger = options.logger;
		this.pluginCommandManager = new PluginCommandManager({
			logger: options.logger,
			telemetry: options.telemetry,
		});
		this.pluginCommands = {
			list: async (target) => {
				if (!target.sessionId) return this.pluginCommandManager.list(target);
				const session = this.sessions.get(target.sessionId);
				if (!session) return this.pluginCommandManager.list(target);
				if (
					resolve(target.workspacePath) !==
					resolve(resolveWorkspacePath(session.config))
				)
					throw new Error(
						"Plugin command workspace does not match the session",
					);
				return this.withSessionPluginCommands(session, () => ({
					workspacePath: resolveWorkspacePath(session.config),
					sessionId: target.sessionId,
					status: session.pluginCommandError
						? ("error" as const)
						: ("ready" as const),
					error: session.pluginCommandError,
					commands: listPluginCommands(
						session.agent
							.getExtensionRegistry()
							.commands.filter(isPluginCommand),
					),
				}));
			},
			run: async (input) => {
				if (!input.sessionId) return this.pluginCommandManager.run(input);
				const session = this.sessions.get(input.sessionId);
				if (!session) return this.pluginCommandManager.run(input);
				if (
					resolve(input.workspacePath) !==
					resolve(resolveWorkspacePath(session.config))
				)
					throw new Error(
						"Plugin command workspace does not match the session",
					);
				return this.withSessionPluginCommands(session, () =>
					executePluginCommand(
						session.agent
							.getExtensionRegistry()
							.commands.filter(isPluginCommand),
						input.prompt,
						{
							telemetry: session.config.telemetry ?? this.defaultTelemetry,
							sessionId: session.sessionId,
							modelId: session.config.modelId,
							provider: session.config.providerId,
							agentIdentity: this.getSessionAgentTelemetryIdentity(session),
						},
					),
				);
			},
		};
		// A caller-owned telemetry service may already be identified to an
		// authenticated account (the long-lived Hub daemon is one example).
		// Only replace that identity when the caller explicitly supplied the
		// runtime distinct id. ClineCore always does so through host.ts.
		if (options.distinctId !== undefined) {
			this.defaultTelemetry?.setDistinctId(distinctId);
		}
		this.defaultFetch = options.fetch;
		// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01:
		// Cache the optional capture hooks so the C7 capture site in
		// `runTurn` (which takes only the SendSessionInput parameter)
		// can reach them via `this.pendingPromptCaptureHooks`. When
		// undefined the production path is a complete no-op.
		this.pendingPromptCaptureHooks = options.pendingPromptCapture;
		this.connectorsRequest = options.connectorsRequest;
		recoverDetachedCommandLogsOnce(this.defaultLogger, this.defaultTelemetry);

		this.pendingPromptsController = new PendingPromptsController({
			getSession: (sid) => this.sessions.get(sid),
			emit: (event) => this.emit(event),
			send: (input) => this.runTurn(input),
			// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01:
			// Forward the optional pendingPromptCapture hooks to the
			// controller so C4 (pending_prompt_enqueued) + C5/C6
			// (drain boundary) are observable. When undefined the
			// controller is a complete no-op.
			...(options.pendingPromptCapture?.onEnqueue
				? { onEnqueue: options.pendingPromptCapture.onEnqueue }
				: {}),
			...(options.pendingPromptCapture?.onBeforeDrain
				? { onBeforeDrain: options.pendingPromptCapture.onBeforeDrain }
				: {}),
			// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01
			// (production wiring fix per FACTORY HALT_CCARD_V2_PRODUCTION_WIRING_FALSE_GREEN):
			// Forward `onBeforeDispatch` so the C6 hook actually fires
			// in LIVE production. Without this forwarding the
			// PendingPromptsController never observes dispatch-side
			// cardinality — a duplicate-dispatch path that re-enters
			// `deps.send` is INVISIBLE to the diagnostic.
			...(options.pendingPromptCapture?.onBeforeDispatch
				? { onBeforeDispatch: options.pendingPromptCapture.onBeforeDispatch }
				: {}),
			// ACT-CLINEMM-BJCC-09: forward the retirement hook so a legitimate
			// queue removal withdraws the obsolete scheduling authority of an
			// attempt that never started a run.
			...(options.pendingPromptCapture?.onRetire
				? { onRetire: options.pendingPromptCapture.onRetire }
				: {}),
		});
		this.pendingPrompts = {
			steerFirst: async (input) =>
				this.pendingPromptsController.steerFirst(input.sessionId),
			list: async (input) =>
				this.pendingPromptsController.list(input.sessionId),
			update: async (input) => this.pendingPromptsController.update(input),
			delete: async (input) => this.pendingPromptsController.delete(input),
			// ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01 /
			// CORRECTION01:
			// Synchronous authoritative count read. Reaches
			// `active.pendingPrompts.length` directly — the queue is mutated
			// synchronously inside `PendingPromptService.enqueue`/`update`/
			// `delete`/`clear`, so a wake enqueued at time T is observable at
			// time T (same JavaScript turn). The Q5 composition seam reads
			// through this service-style operation, NOT through any
			// `RuntimeHost` primitive.
			//
			// CORRECTION01: return the new availability-aware
			// `PendingPromptCountRead` shape. LocalRuntimeHost ALWAYS
			// returns `{ available: true; count }` — its in-memory queue
			// is unconditionally authoritative and the empty
			// sessionId/unknown session case returns `{ available: false }`
			// to prevent a stale read at Q5 from being read as
			// "queue is empty" (fail-closed on unknown sessionId).
			count: (sessionId) => {
				if (!sessionId) return { available: false };
				const active = this.sessions.get(sessionId);
				if (!active) return { available: false };
				return { available: true, count: active.pendingPrompts.length };
			},
		};
		this.eventBridge = new AgentEventBridge({
			getSession: (sid) => this.sessions.get(sid),
			usageBySession: this.usageBySession,
			aggregateUsageBySession: this.aggregateUsageBySession,
			emit: (event) => this.emit(event),
			persistMessages: (sid, messages, systemPrompt) => {
				// Fire-and-forget: an unobserved rejection here would surface as
				// an unhandledRejection, which is fatal in the hub daemon.
				void this.invoke<void>(
					"persistSessionMessages",
					sid,
					messages,
					systemPrompt,
				).catch((error) => {
					const session = this.sessions.get(sid);
					const logger = session?.config.logger ?? this.defaultLogger;
					logger?.error?.(
						"Failed to persist session messages from agent event",
						{
							sessionId: sid,
							error,
						},
					);
					captureSdkError(session?.config.telemetry ?? this.defaultTelemetry, {
						component: "core",
						operation: "session.persist_messages_on_agent_event",
						error,
						severity: "warn",
						handled: true,
						context: {
							sessionId: sid,
							providerId: session?.config.providerId,
							modelId: session?.config.modelId,
						},
					});
				});
			},
			enqueuePendingPrompt: (sid, entry) =>
				this.pendingPromptsController.enqueue(sid, entry),
			invokeBackendOptional: (method, ...args) =>
				this.invokeOptional(method, ...args),
		});
	}

	private async applyInitialOAuthCredentials(
		input: ResolvedStartSessionInput,
	): Promise<ResolvedStartSessionInput> {
		if (input.config.apiKey?.trim()) {
			return input;
		}

		const resolved = await this.oauthTokenManager.resolveProviderApiKey({
			providerId: input.config.providerId,
		});
		if (!resolved?.apiKey) {
			return input;
		}

		return {
			...input,
			config: {
				...input.config,
				apiKey: resolved.apiKey,
			},
		};
	}

	/**
	 * HCE-02 CORRECTION-01 (W0): resolve the ONE resource-admission envelope
	 * owned by this task/session.
	 *
	 * - Same-task runtime recreation REUSES the live envelope: counters,
	 *   elapsed origin, standing blockers and consumed attempts are conserved.
	 * - A new session id receives an independent envelope.
	 * - A session whose in-process accounting did not survive a restart (the
	 *   host is resuming persisted artifacts and has no live envelope) is NOT
	 *   silently given a fresh allowance: it receives an envelope that denies
	 *   inference with `RESOURCE_ACCOUNTING_UNAVAILABLE` until the operator
	 *   explicitly authorizes (`authorizeRestartAccountingLoss`).
	 * - DEFAULT OFF: with no operator limits, no envelope exists at all and the
	 *   runtime behaves exactly as before this ACT.
	 */
	private resolveTaskResourceBudget(
		sessionId: string,
		limits: AgentConfig["resourceLimits"],
		restored: boolean,
		previouslyBudgeted: boolean,
		authorizationMetadataUnavailable: boolean,
	): ResourceAdmissionEnvelope | undefined {
		return this.taskResourceBudgets.acquire(sessionId, limits, {
			restored,
			previouslyBudgeted,
			authorizationMetadataUnavailable,
		});
	}

	// ── Public API ──────────────────────────────────────────────────────

	async startSession(input: StartSessionInput): Promise<StartSessionResult> {
		const requestedSessionId = input.config.sessionId?.trim() ?? "";
		const sessionId = requestedSessionId || createSessionId();
		// Starting a session that is mid-run must not replace it: the replaced
		// run keeps going unreachable (no abort, no queue) and its transcript
		// writes resolve to the replacement's stale snapshot. Reattach instead.
		const live = this.sessions.get(sessionId);
		if (live && !live.agent.canStartRun()) {
			if (input.prompt?.trim()) {
				throw new Error(
					`Session ${sessionId} already has a run in progress; queue the prompt instead.`,
				);
			}
			return await this.liveSessionStartResult(live);
		}
		const isReadOnlyResumeStart =
			requestedSessionId.length > 0 &&
			(input.initialMessages?.length ?? 0) > 0 &&
			!input.prompt?.trim();
		const hasRequestedWorkspace = Boolean(
			input.config.cwd?.trim() || input.config.workspaceRoot?.trim(),
		);
		const existingResumeManifest =
			isReadOnlyResumeStart && !hasRequestedWorkspace
				? await this.invokeOptionalValue<SessionManifest>(
						"readSessionManifest",
						sessionId,
					)
				: undefined;
		const config = existingResumeManifest
			? {
					...input.config,
					cwd: existingResumeManifest.cwd,
					workspaceRoot: existingResumeManifest.workspace_root,
				}
			: await resolveStartSessionWorkspace(input.config);
		return await this.startResolvedSession(
			{ ...input, config },
			sessionId,
			requestedSessionId.length > 0,
			existingResumeManifest,
		);
	}

	private async liveSessionStartResult(
		session: ActiveSession,
	): Promise<StartSessionResult> {
		const artifacts = session.artifacts;
		if (!artifacts) {
			throw new Error(
				`Session ${session.sessionId} is running but was never persisted`,
			);
		}
		const manifest =
			(await this.invokeOptionalValue<SessionManifest>(
				"readSessionManifest",
				session.sessionId,
			)) ?? artifacts.manifest;
		return {
			sessionId: session.sessionId,
			manifest,
			manifestPath: artifacts.manifestPath,
			messagesPath: artifacts.messagesPath,
		};
	}

	private async startResolvedSession(
		input: ResolvedStartSessionInput,
		sessionId: string,
		wasSessionIdRequested: boolean,
		existingResumeManifest?: SessionManifest,
	): Promise<StartSessionResult> {
		const source = input.source ?? SessionSource.CLI;
		const startedAt = nowIso();
		const startInput: ResolvedStartSessionInput =
			await this.applyInitialOAuthCredentials(input);
		const initialMessages = startInput.initialMessages ?? [];
		const initialUsage =
			initialMessages.length > 0
				? summarizeUsageFromMessages(initialMessages)
				: createInitialAccumulatedUsage();

		const sessionsDir =
			((await this.invokeOptionalValue("ensureSessionsDir")) as
				| string
				| undefined) ?? "";
		if (!sessionsDir) {
			throw new Error(
				"session service method not available: ensureSessionsDir",
			);
		}

		const sessionDir = join(sessionsDir, sessionId);
		const messagesPath = join(sessionDir, `${sessionId}.messages.json`);
		const manifestPath = join(sessionDir, `${sessionId}.json`);
		const workspacePath = resolveWorkspacePath(input.config);

		// An interactive session started without a prompt has no turn in
		// flight (turns arrive through separate send calls), so it must not
		// report "running" — a created-but-never-prompted session otherwise
		// stayed "running" forever, wedging clients that gate workspace
		// operations (e.g. checkpoint restore) on active turns. One-shot
		// starts still run their prompt inside start() and begin "running".
		const startsWithoutTurn =
			input.interactive === true && !startInput.prompt?.trim();
		let manifest = SessionManifestSchema.parse({
			version: 1,
			session_id: sessionId,
			source,
			pid: process.pid,
			started_at: startedAt,
			status: startsWithoutTurn ? "idle" : "running",
			interactive: input.interactive === true,
			provider: startInput.config.providerId,
			model: startInput.config.modelId,
			cwd: startInput.config.cwd,
			workspace_root: workspacePath,
			team_name: startInput.config.teamName,
			enable_tools: startInput.config.enableTools,
			enable_spawn: startInput.config.enableSpawnAgent,
			enable_teams: startInput.config.enableAgentTeams,
			prompt: startInput.prompt?.trim() || undefined,
			messages_path: messagesPath,
		});
		let resumedArtifacts: RootSessionArtifacts | undefined;
		let resumedCompactionState: SessionCompactionState | undefined;
		const isReadOnlyResumeStart =
			wasSessionIdRequested &&
			initialMessages.length > 0 &&
			!startInput.prompt?.trim();
		//
		// ACT-CLINEMM-COMPACTION-CONTINUITY-01 (CCC-01) —
		// CONTINUATION REHYDRATION.
		//
		// The persisted compaction sidecar is the CONTINUITY EVIDENCE of a
		// successful compaction. It is rehydrated ONLY on a read-only
		// resume (the `isReadOnlyResumeStart` gate below), which requires
		// the start to carry NO prompt.
		//
		// A successor run that carries a NEW OPERATOR INSTRUCTION has a
		// prompt, so the gate is false, `resumedCompactionState` stays
		// undefined, and the state-aware prepare-turn has no `existingState`
		// to project. The consequence is that the compacted context is LOST
		// across the abort/resume boundary: the working context expands
		// back to the full canonical transcript and the compaction seam
		// pays for a SECOND summarization of history it had already
		// summarized.
		//
		// That is exactly the CCC-01 symptom: two successful compactions
		// followed by context expansion across an abort/resume boundary.
		//
		// THE REPAIR: rehydrate the persisted compaction state for a
		// CONTINUATION of an existing session as well — i.e. when the
		// session id was requested, the session already has canonical
		// history, and a NEW instruction is being added to it.
		//
		// CONSERVATION — the rehydrated state is NOT trusted blindly:
		//
		//   - It is read through the SAME production reader
		//     (`readSessionCompactionState`) the read-only resume uses.
		//   - It is only ADOPTED when it still PROJECTS against the
		//     canonical history the successor run starts from
		//     (`projectSessionCompactionState`). The canonical-prefix
		//     validation (`source_prefix_hash` /
		//     `source_last_message_key`) is therefore NOT bypassed: a
		//     state whose prefix no longer matches is simply not adopted,
		//     and the run proceeds from the full canonical transcript.
		//   - The conversation-identity guard (`isCompactionStateForSession`)
		//     still applies below, so a state belonging to a different
		//     conversation is discarded.
		//   - The post-compaction TAIL is conserved: the projection is
		//     `[...compacted, ...canonicalTail]`, so every message after
		//     the compaction boundary is preserved.
		//
		// NOTHING ELSE CHANGES. No context limit is raised, no cooldown is
		// introduced, and no validation is bypassed. HCE and TWL authority
		// are untouched.
		const isContinuationStart =
			wasSessionIdRequested &&
			initialMessages.length > 0 &&
			!!startInput.prompt?.trim();
		if (isReadOnlyResumeStart || isContinuationStart) {
			const existingManifest =
				existingResumeManifest ??
				(await this.invokeOptionalValue<SessionManifest>(
					"readSessionManifest",
					sessionId,
				));
			if (existingManifest) {
				manifest = existingManifest;
				resumedArtifacts = {
					manifestPath,
					messagesPath: existingManifest.messages_path || messagesPath,
					compactionPath: existingManifest.compaction_path,
					manifest: existingManifest,
				};
				resumedCompactionState =
					await this.invokeOptionalValue<SessionCompactionState>(
						"readSessionCompactionState",
						sessionId,
					);
				//
				// CCC-01: a continuation inherits the compacted context only
				// when the persisted state still PROJECTS against the
				// canonical history this run starts from. A state whose
				// canonical prefix no longer matches is NOT adopted: the
				// canonical-prefix validation is applied, not bypassed.
				if (
					resumedCompactionState &&
					isContinuationStart &&
					projectSessionCompactionState(
						resumedCompactionState,
						initialMessages,
					) === undefined
				) {
					resumedCompactionState = undefined;
				}
			}
		}
		const initialAggregateUsage = await this.seedAggregateUsageFromArtifacts({
			initialUsage,
			sessionDir,
			rootMessagesPath: resumedArtifacts?.messagesPath ?? messagesPath,
			manifest,
		});
		this.usageBySession.set(sessionId, initialUsage);
		this.aggregateUsageBySession.set(sessionId, initialAggregateUsage);

		const capabilities = normalizeRuntimeCapabilities(
			this.defaultCapabilities,
			input.capabilities,
		);
		const sessionToolExecutors =
			capabilities?.toolExecutors ?? this.toolExecutors;
		const inputLocalConfig = input.localRuntime as
			| Partial<CoreSessionConfig>
			| undefined;
		const pluginEventFallbackLogger =
			inputLocalConfig?.extensionContext?.logger ?? inputLocalConfig?.logger;
		const pluginEventFallbackAutomation =
			inputLocalConfig?.extensionContext?.automation;
		const pluginEventFallbackTelemetry =
			inputLocalConfig?.extensionContext?.telemetry ??
			inputLocalConfig?.telemetry ??
			this.defaultTelemetry;
		let bootstrap!: Awaited<ReturnType<typeof prepareLocalRuntimeBootstrap>>;
		// Plugin setup runs while the session bootstraps (in worker mode), before
		// the session is registered. Prompts it sends to the session would find
		// no session and be dropped, so hold them until registration below.
		let heldSessionEvents: Array<{ name: string; payload?: unknown }> | null =
			[];
		const subAgentDeps = {
			getSession: (sid: string) => this.sessions.get(sid),
			subAgentStarts: this.subAgentStarts,
			onAgentEvent: (
				rootSessionId: string,
				config: CoreSessionConfig,
				event: AgentEvent,
			) => this.eventBridge.dispatchAgentEvent(rootSessionId, config, event),
			invokeBackendOptional: (method: string, ...args: unknown[]) =>
				this.invokeOptional(method, ...args),
		};
		// A resumed session keeps the provenance it was initiated with
		// (automation trigger, import source): the start input's metadata
		// always carries a default "user" origin, which would otherwise
		// overwrite the stored one on the next metadata write. An explicit
		// mode on the start input replaces the stored origin entirely.
		const resumedOrigin = readSessionHistoryOriginMetadata(
			resumedArtifacts?.manifest.metadata,
		);
		const sessionOrigin = readSessionHistoryOriginMetadata(
			withSessionHistoryOriginMetadata(startInput.sessionMetadata, {
				mode: startInput.mode ?? resumedOrigin?.mode,
				trigger: startInput.mode ? undefined : resumedOrigin?.trigger,
			}),
		);
		bootstrap = await prepareLocalRuntimeBootstrap({
			input: startInput,
			localRuntime: input.localRuntime,
			sessionId,
			sessionOrigin,
			providerSettingsManager: this.providerSettingsManager,
			defaultTelemetry: this.defaultTelemetry,
			defaultLogger: this.defaultLogger,
			defaultCapabilities: capabilities,
			defaultToolPolicies: this.defaultToolPolicies,
			defaultFetch: this.defaultFetch,
			connectorsRequest: this.connectorsRequest,
			onPluginEvent: (event) => {
				if (event.name === "plugin_log") {
					this.eventBridge.handlePluginLog(
						sessionId,
						event.payload,
						pluginEventFallbackLogger,
					);
					return;
				}
				if (heldSessionEvents && isSessionDirectedPluginEvent(event.name)) {
					heldSessionEvents.push(event);
					return;
				}
				void this.eventBridge.handlePluginEvent(
					sessionId,
					event,
					pluginEventFallbackAutomation,
					pluginEventFallbackTelemetry,
				);
			},
			onPluginIssue: (issue) => {
				// Setup runs on the first turn, after the start result went out;
				// surface later plugin failures as a status notice instead.
				if (!bootstrap) return;
				this.eventBridge.dispatchAgentEvent(sessionId, bootstrap.config, {
					type: "notice",
					noticeType: "status",
					displayRole: "status",
					message: formatSessionPluginIssue(issue),
					metadata: { pluginIssue: issue },
				});
			},
			onTeamEvent: (event: TeamEvent) => {
				void this.eventBridge.handleTeamEvent(sessionId, event);
				bootstrap.config.onTeamEvent?.(event);
			},
			createSpawnTool: () =>
				createSessionSpawnTool(
					subAgentDeps,
					bootstrap.config,
					sessionId,
					sessionToolExecutors,
				),
			createSubAgentLifecycleCallbacks: (config) =>
				createSessionSubAgentLifecycleCallbacks(
					subAgentDeps,
					config,
					sessionId,
				),
			readSessionMetadata: async () =>
				(await this.getSession(sessionId))?.metadata as
					| Record<string, unknown>
					| undefined,
			writeSessionMetadata: async (metadata) => {
				await this.persistSessionMetadata(sessionId, () => metadata);
			},
		});
		const initialSessionMetadata = withSessionHistoryOriginMetadata(
			withSessionGitMetadata(
				{
					...(resumedArtifacts?.manifest.metadata ?? {}),
					...(startInput.sessionMetadata ?? {}),
				},
				bootstrap.gitState,
			),
			{
				mode: sessionOrigin?.mode,
				trigger: sessionOrigin?.trigger,
				version: bootstrap.config.extensionContext?.client?.version,
			},
		);
		if (!resumedArtifacts) manifest.metadata = initialSessionMetadata;
		let runtime: Awaited<ReturnType<typeof this.runtimeBuilder.build>>;
		try {
			runtime = await this.runtimeBuilder.build({
				...bootstrap.runtimeBuilderInput,
				distinctId: this.distinctId,
				runCommandExecutionController: this.runCommandExecutionController,
			});
		} catch (error) {
			// The session never registers, so its stop/dispose paths will not
			// run; release the plugin copies the bootstrap loaded for it.
			await bootstrap.pluginSandboxShutdown?.().catch(() => undefined);
			throw error;
		}
		const configWithProvider = bootstrap.config;
		const providerConfig = bootstrap.providerConfig;
		if (runtime.teamRuntime && !configWithProvider.teamName?.trim()) {
			configWithProvider.teamName = runtime.teamRuntime.getTeamName();
		}

		// Auth-retry hook for every agent in the session (lead, teammates,
		// subagents): refresh OAuth credentials and propagate the new key to
		// all connections, then let the runtime retry the failed run. Without
		// this, a token that expires while the lead is blocked (e.g. in
		// team_await_runs) kills teammate runs with a raw provider 401.
		const onAuthError = async (): Promise<boolean> => {
			const liveSession = this.sessions.get(sessionId);
			if (!liveSession || !isOAuthProvider(liveSession.config.providerId)) {
				return false;
			}
			try {
				await this.syncOAuthCredentials(liveSession, { forceRefresh: true });
				return true;
			} catch {
				return false;
			}
		};
		runtime.delegatedAgentConfigProvider?.updateConnectionDefaults({
			onAuthError,
		});

		const tools = [...runtime.tools, ...(configWithProvider.extraTools ?? [])];
		const extensions = runtime.extensions ?? bootstrap.extensions;
		const explicitInitialCompactionState = startInput.initialCompactionState;
		let activeSessionRef: ActiveSession | undefined;
		const rawInitialCompactionState =
			explicitInitialCompactionState ?? resumedCompactionState;
		const autoCompact = createContextCompactionPrepareTurn(configWithProvider);
		// Resuming an imported session summarizes the foreign transcript before
		// the model sees it. The summary persists to the compaction sidecar and
		// the policy stands down once that sidecar projects, so it applies once
		// per session and again only if the sidecar has gone stale.
		const importedFrom = isReadOnlyResumeStart
			? readImportedFromMetadata(manifest.metadata)
			: undefined;
		const compact = importedFrom
			? createImportedHistoryCompactionPrepareTurn({
					config: configWithProvider,
					importedFrom: importedFrom.tool,
					next: autoCompact,
				})
			: autoCompact;
		// A compaction sidecar must keep projecting into the working context even
		// when auto-compaction is disabled (`compact` undefined): manual /compact
		// persists a sidecar and promises the next turn will use it. The
		// state-aware prepareTurn handles `compact: undefined` by projecting the
		// existing state without re-compacting, and no-ops when no state exists.
		const initialCompactionState = rawInitialCompactionState
			? {
					...rawInitialCompactionState,
					conversation_id:
						rawInitialCompactionState.conversation_id?.trim() || sessionId,
				}
			: undefined;
		// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01:
		// the SESSION-SCOPED evidence-handle registry.
		//
		// The registry is created ONCE per session and lives for the session.
		// Its secret is what makes a handle unguessable and session-scoped:
		// a handle minted here never resolves in another session, and the
		// same canonical tool call always yields the same handle.
		//
		// It is created ONLY when the host supplied an enabled adjudication
		// contract, so the default path allocates nothing.
		//
		// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01:
		// the secret is HOST-SUPPLIED when the host can re-derive it, so the
		// handles survive a session recreation. Without a host-supplied
		// secret the registry generates an in-memory one and reports itself
		// as NOT restorable — the fail-closed direction, reported rather
		// than claimed away.
		const adjudicationSecret = configWithProvider.adjudication?.enabled
			? await configWithProvider.adjudication.secretProvider?.(sessionId)
			: undefined;
		const adjudicationRegistry = configWithProvider.adjudication?.enabled
			? new AdjudicationEvidenceRegistry({
					sessionId,
					...(adjudicationSecret !== undefined
						? { secret: adjudicationSecret }
						: {}),
				})
			: undefined;
		/**
		 * ACT-CLINEMM-CMP09-CONTEXT-BUDGET-AUTHORITY-01 (AMENDMENT-01, A2/A3).
		 *
		 * The DESTINATION ORIGIN AUTHORITY of the request this session dispatches.
		 *
		 * The resolver lives in `@cline/llms` and is the SAME one the wire gate
		 * uses, so the budget and the wire compare the recorded origin against the
		 * IDENTICAL destination authority.
		 *
		 * It is reached through a LAZY, DEFENSIVE accessor because the host is
		 * imported by witnesses that substitute `@cline/llms` wholesale. An
		 * unestablished destination grants NO opaque replay authority, which is the
		 * SAFE direction: the reasoning the wire would also drop is not measured.
		 */
		function resolveDestinationOriginAuthority(
			config: Parameters<typeof resolveConnectionProviderConfig>[0],
		): string | undefined {
			try {
				const llms = require("@cline/llms") as {
					/**
					 * ACT-CLINEMM-CMP09-INTEGRATED-AUTHORITY-CLOSURE-01 (A2):
					 * the SINGLE destination origin-authority resolver.
					 *
					 * It consumes the route facts — the configured base URL AND
					 * the API line — so the destination names the endpoint the
					 * request is actually dispatched to.
					 */
					resolveDestinationOriginAuthority?: (input: {
						providerId: string;
						baseUrl?: string | undefined;
						apiLine?: string | undefined;
					}) => string | undefined;
				};
				const connectionProviderConfig =
					resolveConnectionProviderConfig(config);
				return llms.resolveDestinationOriginAuthority?.({
					providerId: config.providerId,
					baseUrl: connectionProviderConfig.baseUrl,
					apiLine: connectionProviderConfig.apiLine,
				});
			} catch {
				return undefined;
			}
		}

		/**
		 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
		 * — C6.
		 *
		 * The ACTUAL RESOLVED PCK inference policy, captured at the
		 * policy's resolution boundary.
		 */
		let resolvedPckInferencePolicyId: string | undefined;
		const prepareTurn = createCompactionStateAwarePrepareTurn({
			compact,
			getState: () => activeSessionRef?.compactionState,
			// ACT-CLINEMM-PCK-CLOSED-PUBLICATION-IMPLEMENT-01: the
			// Pre-Compaction Knowledge Checkpoint seam.
			//
			// The seam is ALWAYS PRESENT here, but it is a NO-OP unless the
			// feature is explicitly enabled by the operator
			// (`CLINEMM_PCK_CLOSED_ENABLED=1`). With the feature disabled,
			// the compaction output is byte-identical to the pre-ACT
			// behaviour: no checkpoint model call, no checkpoint section,
			// no change to the summary, the sidecar, the task contract, the
			// verified-outcome carry-forward or the adjudication
			// carry-forward.
			//
			// The checkpoint uses the SAME provider configuration resolution
			// as the ordinary summarizer, so it never sends credentials the
			// host has since refreshed or replaced, and it never introduces
			// a second transport.
			knowledgeCheckpoint: {
				/**
				 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01
				 * (AMENDMENT-01) — C6.
				 *
				 * The ACTUAL RESOLVED inference policy, captured at the
				 * policy's resolution boundary.
				 */
				resolvedInferencePolicyId: () => resolvedPckInferencePolicyId,
				generate: async ({
					systemPrompt,
					request,
					signal,
					messages,
					tools,
				}) => {
					const checkpointProviderConfig = resolveSummarizerConfig({
						activeProviderConfig: {
							...resolveConnectionProviderConfig(configWithProvider),
							abortSignal: signal,
						},
						summarizer: configWithProvider.compaction?.summarizer,
					});
					// ACT-CLINEMM-PCK-QWEN-INFERENCE-POLICY-01.
					//
					// The optimized inference policy is resolved AFTER the
					// summarizer configuration resolution, so the EFFECTIVE
					// model is the model that will ANSWER the checkpoint
					// request — not the working agent's model.
					//
					// The resolver is pure and the application produces a NEW
					// configuration, so the shared summarizer/agent
					// configuration is never mutated and the policy can
					// never leak into an unrelated request.
					//
					// With the policy not applied — which is the case for
					// every model, every provider and every operator who did
					// not opt in — the configuration handed to the transport
					// is the resolved summarizer configuration ITSELF, so
					// the request is byte-identical to the pre-ACT shape.
					const policyResolution = resolvePckInferencePolicy({
						purpose: "pck",
						featureEnabled: isPckClosedEnabled(),
						effectiveProviderConfig: checkpointProviderConfig,
					});
					const effectiveCheckpointProviderConfig = policyResolution.applied
						? applyPckInferencePolicy(
								checkpointProviderConfig,
								policyResolution.parameters,
							)
						: checkpointProviderConfig;
					// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01
					// (AMENDMENT-01) — C6.
					//
					// The ACTUAL RESOLVED inference policy is captured HERE,
					// at the policy's RESOLUTION boundary, so the capture
					// records the policy that was really applied rather than
					// the one an operator selected.
					resolvedPckInferencePolicyId = policyResolution.applied
						? policyResolution.policyId
						: undefined;
					// ACT-CLINEMM-PCK-PHYSICAL-REQUEST-CARDINALITY-REPAIR-01.
					//
					// The PCK's NO-AUTOMATIC-RETRY contract is enforced at the
					// PHYSICAL provider-request boundary, not merely at the
					// PCK-attempt boundary.
					//
					// The policy is applied UNCONDITIONALLY — for every PCK
					// model, every provider and every operator — because the
					// contract belongs to the PCK's own failure semantics and
					// is NOT part of the Qwen inference-policy opt-in scope.
					// The inference policy above stays restricted to its own
					// opt-in scope; the two policies are independent
					// channels on the SAME configuration.
					//
					// The application produces a NEW configuration, so the
					// shared summarizer/agent configuration is never mutated
					// and the ordinary summarizer's and the working agent's
					// retries are preserved exactly.
					const pckCheckpointProviderConfig = applyPckPhysicalRequestPolicy(
						effectiveCheckpointProviderConfig,
					);
					const summary = await generateSummary({
						providerConfig: pckCheckpointProviderConfig,
						systemPrompt,
						request,
						// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01.
						//
						// The EXPLICIT message array and the visible tool
						// schema are forwarded ONLY when the
						// prefix-preserving route selected them. When they
						// are ABSENT the request is byte-identical to the
						// predecessor's.
						...(messages ? { messages } : {}),
						...(tools ? { tools: tools as ToolDefinition[] } : {}),
						signal,
					});
					// ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01
					// (CORRECTION-01) — P1.
					//
					// The summarizer reports the provider's output and
					// reasoning counters INSIDE `usage`, while the PCK
					// attempt reads them as TOP-LEVEL terminal
					// observations. Forwarding them here is the smallest
					// mapping that keeps the reported counters observable;
					// it derives nothing, and a counter the provider did not
					// report stays ABSENT.
					// ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01
					// (TERMINAL CORRECTION-01) — W1.
					//
					// THE EFFECTIVE REQUEST AUTHORITY.
					//
					// It is reported from HERE — the ONLY place that resolves
					// and applies the policy — so the attempt can distinguish
					// a policy that was APPLIED from one the operator merely
					// REQUESTED. `resolvedPckInferencePolicyId` is set by the
					// resolver above and is `undefined` whenever the policy
					// was refused for the effective model, provider, feature
					// state or policy id, so a refused policy is reported as
					// ABSENT authority rather than a matching one.
					//
					// Nothing is derived: the provider, model and base URL are
					// the EFFECTIVE configuration the transport was handed.
					return {
						...forwardPckTerminalObservations(summary),
						effectivePckAuthority: {
							policyId: resolvedPckInferencePolicyId,
							providerId: checkpointProviderConfig.providerId,
							modelId: checkpointProviderConfig.modelId,
							baseUrl: checkpointProviderConfig.baseUrl,
						},
					};
				},
				// ACT-CLINEMM-PCK-GENERATION-ELIGIBILITY-REPAIR-01: the
				// decision identity is NOT supplied here.
				//
				// The session id is not a decision identity: two
				// eligibility decisions inside the SAME iteration (a
				// re-compaction attempt after a failed summarizer call,
				// for example) share a session id, and a session-scoped
				// identity could not tell them apart. The seam that OWNS
				// the compaction eligibility decision mints the
				// authoritative identity — the per-session monotonic
				// decision-ordinal identity the diagnostics and the
				// private candidate capture already use — so the
				// checkpoint attempt, the diagnostics record and the
				// captured candidate all agree on ONE identity per
				// decision.
				decisionId: () => "",
				deadlineMs: () => resolvePckDeadlineMs(),
			},
			logger: configWithProvider.logger,
			// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01: the
			// adjudication seam is present ONLY when the host supplied an
			// enabled contract. Without it the compaction output is
			// byte-identical to the pre-ACT behaviour.
			...(adjudicationRegistry
				? {
						adjudication: {
							registry: adjudicationRegistry,
							...(configWithProvider.adjudication?.vocabulary
								? { vocabulary: configWithProvider.adjudication.vocabulary }
								: {}),
							...(configWithProvider.adjudication?.revisionResolver
								? {
										revisionResolver:
											configWithProvider.adjudication.revisionResolver,
									}
								: {}),
							// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01:
							// the acquisition-time records.
							//
							// They are derived from the CANONICAL HISTORY, which is
							// the DURABLE authority: the records ride on the
							// persisted tool-result blocks, so a session recreated
							// from the persisted transcript restores them with no
							// in-memory handover and no workspace re-read.
							...(configWithProvider.adjudication?.revisionResolver
								? {
										getAcquisitions: (
											canonicalMessages: readonly LlmsProviders.MessageWithMetadata[],
										) => buildAcquisitionEvidenceLedger(canonicalMessages),
									}
								: {}),
						},
					}
				: {}),
			// ACT-CLINEMM-COMPACTION-TASK-CONTRACT-CONSERVATION-REPAIR01:
			// use the SAME configured operating ceiling as the compaction
			// policy. The contract guard must never see a larger capacity than
			// the provider request itself is allowed to use.
			maxRequestTokens: configWithProvider.compaction?.userContextCeiling,
			prepareApiMessages: (messages) => {
				const agent = activeSessionRef?.agent;
				if (!agent) {
					throw new Error(
						"Compaction prepareTurn ran before the session runtime was created",
					);
				}
				return agent.prepareProviderMessagesForApi(messages);
			},
			// ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: the request
			// budget guard measures the provider-visible representation of the
			// contracted candidate. It uses an ISOLATED, short-lived builder so
			// the accounting projection cannot perturb the stateful production
			// builder that produces the dispatched request.
			//
			// When the session runtime does not expose the isolated projection
			// (older host shape, or a test double), the guard falls back to the
			// production transform. When neither is available, the candidate is
			// measured in its internal form. Both fallbacks are CONSERVATIVE:
			// they can only over-count, never under-count, so the fail-closed
			// invariant is preserved either way.
			// ACT-CLINEMM-CMP09-CONTEXT-BUDGET-AUTHORITY-01 (AMENDMENT-01,
			// A2/A3).
			//
			// The DESTINATION ORIGIN AUTHORITY of the request this session
			// dispatches.
			//
			// The task-contract budget guard applies the SAME
			// destination-specific replay eligibility the WIRE gate
			// applies, so it needs the SAME destination authority, built by
			// the repository's single resolver.
			//
			// An UNRESOLVED destination produces NO authority, exactly as the
			// wire treats it.
			destinationAuthority:
				resolveDestinationOriginAuthority(configWithProvider),
			prepareBudgetAccountingMessages: async (messages) => {
				const agent = activeSessionRef?.agent;
				if (!agent) {
					throw new Error(
						"Compaction prepareTurn ran before the session runtime was created",
					);
				}
				if (
					typeof agent.prepareProviderMessagesForBudgetAccounting === "function"
				) {
					return await agent.prepareProviderMessagesForBudgetAccounting(
						messages,
					);
				}
				if (typeof agent.prepareProviderMessagesForApi === "function") {
					return await agent.prepareProviderMessagesForApi(messages);
				}
				return messages;
			},
			// ACT-CLINEMM-CMP06-DURABLE-COMMIT-AUTHORITY-01: the seam's OWN
			// abort signal travels with the installation, and the outcome is
			// reported back so the seam can withhold its success notice when
			// the durable commit boundary refused the replacement.
			saveState: async (state, sourceMessages, abortSignal) => {
				const activeSession = activeSessionRef;
				if (!activeSession) return true;
				const stateForSession = {
					...state,
					conversation_id: activeSession.sessionId,
				};
				try {
					// Validate against the exact messages the state's hash was
					// computed from. Mid-turn, `agent.getMessages()` (the
					// conversation store) can legally differ from the runtime's
					// working transcript, so validating against the store would
					// spuriously reject the write.
					const result = await this.persistActiveSessionCompactionState(
						activeSession,
						stateForSession,
						sourceMessages,
						abortSignal,
					);
					if (!result.updated) {
						configWithProvider.logger?.debug?.(
							"Skipped stale session compaction state",
							{
								sessionId: activeSession.sessionId,
								sourceMessageCount: stateForSession.source_message_count,
							},
						);
					}
					// ACT-CLINEMM-CMP06-DURABLE-COMMIT-AUTHORITY-01: report the
					// INSTALLATION OUTCOME. `false` means the durable commit
					// boundary refused the replacement (nothing was written), so
					// the seam must not publish a successful compaction.
					//
					// ACT-CLINEMM-CMP07-PROVIDER-CANCELLATION-PROPAGATION-01:
					// the outcome carries the REFUSAL REASON, so the seam can
					// tell a cancellation from a persistence failure and
					// report the truthful diagnosis.
					//
					// ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01
					// (AMENDMENT-02 §5) — THE OUTCOME IS A DISCRIMINATED
					// UNION, NOT A CAST.
					//
					// The previous form built an optional-reason object and
					// CAST it into the union, so the type system never checked
					// that an unsuccessful installation actually carried a
					// reason. The producer now CONSTRUCTS the union: an
					// unsuccessful outcome is impossible to express without an
					// established refusal reason.
					//
					// The LEGACY shapes are untouched: the boolean `false` and
					// the reason-less object keep their historical meaning
					// elsewhere; only this producer opts into the structured
					// form.
					if (result.updated) {
						return { installed: true };
					}
					return {
						installed: false,
						reason: result.reason ?? "persistence_failed",
					};
				} catch (error) {
					configWithProvider.logger?.error?.(
						"Failed to persist session compaction state",
						{ sessionId: activeSession.sessionId, error },
					);
					captureSdkError(configWithProvider.telemetry, {
						component: "core",
						operation: "session.persist_compaction_state",
						severity: "warn",
						handled: true,
						error,
						context: {
							sessionId: activeSession.sessionId,
							providerId: configWithProvider.providerId,
							modelId: configWithProvider.modelId,
						},
					});
				}
				// The durable replacement FAILED, so nothing was installed.
				// The seam must not publish a successful compaction for it.
				//
				// ACT-CLINEMM-CMP07-PROVIDER-CANCELLATION-PROPAGATION-01:
				// the failure is reported as a PERSISTENCE FAILURE, not as a
				// cancellation. The turn was not cancelled — the write
				// failed — and the two facts have different remedies.
				return { installed: false, reason: "persistence_failed" };
			},
		});

		// HCE-02 CORRECTION-01 (W0): a requested session id that already has a
		// persisted manifest but no live in-process envelope was resumed after a
		// restart: its accounting is unavailable, so `resolveTaskResourceBudget`
		// will deny inference until the operator explicitly re-authorizes.
		// HCE-02 CORRECTION-01 (W0): the host can tell that this task already
		// EXISTED before this construction — and therefore that its in-process
		// accounting is unavailable — from persisted artifacts, an existing
		// manifest, or a requested session id resumed WITH a prior transcript.
		// In that case `resolveTaskResourceBudget` denies inference until the
		// operator explicitly re-authorizes.
		//
		// HCE-02 RESTART-AUTHORITY HOTFIX: restart detection alone cannot tell
		// a PREVIOUSLY BUDGETED task from a genuinely unbudgeted one. The
		// durable marker in the task's existing session manifest metadata is
		// the authoritative distinction, so a budgeted task resumed with no
		// operator limits fails closed instead of silently becoming unbounded.
		// HCE-02 PERSISTENCE-BOUNDARY CORRECTION: an ABSENT marker is only an
		// authoritative "never budgeted" signal when the persisted metadata was
		// actually READABLE. If a manifest file exists but cannot be read, we
		// cannot prove the task was never budgeted, so that case carries an
		// explicit "unavailable" bit instead of collapsing into `undefined`
		// (which would silently mean DEFAULT OFF / unbounded).
		let persistedManifestMetadata: Record<string, unknown> | undefined;
		let authorizationMetadataUnavailable = false;
		if (resumedArtifacts) {
			persistedManifestMetadata = resumedArtifacts.manifest.metadata as
				| Record<string, unknown>
				| undefined;
		} else if (existsSync(manifestPath)) {
			const readManifest = await this.invokeOptionalValue<SessionManifest>(
				"readSessionManifest",
				sessionId,
			);
			if (readManifest) {
				persistedManifestMetadata = readManifest.metadata as
					| Record<string, unknown>
					| undefined;
			} else {
				// The manifest file exists but could not be read/parsed. This is
				// NOT the same as an authoritative absent marker.
				authorizationMetadataUnavailable = true;
			}
		}
		const previouslyBudgetedTask = wasTaskPreviouslyBudgeted(
			persistedManifestMetadata,
		);
		const restoredTaskAccounting =
			!this.taskResourceBudgets.peek(sessionId) &&
			(resumedArtifacts !== undefined ||
				existsSync(manifestPath) ||
				(wasSessionIdRequested && initialMessages.length > 0));
		const resourceBudget = this.resolveTaskResourceBudget(
			sessionId,
			configWithProvider.resourceLimits,
			restoredTaskAccounting,
			previouslyBudgetedTask,
			authorizationMetadataUnavailable,
		);
		// ACT-CLINEMM-INFERENCE-ADMISSION-COVERAGE-01 (IAC-01 / W3).
		//
		// Publish the task's ONE envelope on the session configuration, so the
		// runtime builder and the spawn tool can carry it into DELEGATED child
		// agents. Without this the child built its own configuration, found no
		// envelope and silently initialized a FRESH, unbounded entitlement —
		// governed inference escaping the task-global ceiling.
		//
		// ACT-CLINEMM-INFERENCE-ADMISSION-COVERAGE-01-CORRECTION-01 (IAC-01-C1)
		// — W1 OWNERSHIP REPAIR.
		//
		// The host is the TASK OWNER, so it is AUTHORITATIVE for this field, and
		// the assignment below is therefore UNCONDITIONAL.
		//
		// The predecessor form only OVERWROTE when the host had resolved an
		// envelope (`if (resourceBudget) { ... }`). For a session where the host
		// resolved NONE, the caller's own `resourceBudget` was left in place:
		// `local-runtime-bootstrap.ts` spreads `input.config` into the session
		// configuration, so caller-supplied state survived the host's
		// resolution. That published value is then handed to
		// `createSessionSpawnTool` (this file), whose FALLBACK delegated-child
		// configuration reads `resourceBudget` — so a delegated child could
		// inherit an entitlement the host never authorized (observed: a foreign
		// envelope whose counters were already consumed).
		//
		// Assigning unconditionally makes the AUTHORITATIVE resolution — the
		// host-owned envelope, or "no task envelope", which is the incumbent
		// DEFAULT OFF behaviour — the ONLY value ever published. No new
		// accounting hierarchy is introduced: the host already owns the
		// envelope; this makes the published field reflect that ownership.
		configWithProvider.resourceBudget = resourceBudget;
		// ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1):
		// THE QUALIFIED CONSTRUCTION PROVENANCE.
		//
		// This is the ONLY place migration eligibility is established, and it
		// is established POSITIVELY from facts THIS host owns:
		//
		//   1. the envelope is the one THIS host resolved and owns for the
		//      task (`resolveTaskResourceBudget` → `TaskResourceBudgetAuthority`).
		//      A caller-supplied envelope was just overwritten above, so caller
		//      state cannot masquerade as host-owned. `undefined` (DEFAULT OFF,
		//      no operator limits) establishes nothing;
		//   2. child execution is UNREACHABLE in the host's normalized execution
		//      configuration — derived from the host's own `enableSpawnAgent` /
		//      `enableAgentTeams`, never from a tool-name list, a model, a
		//      provider, a recorder or a diagnostic.
		//
		// It is ASSIGNED (not conditionally spread) so the host's resolution is
		// the only value ever published: a caller that pre-supplied the field
		// cannot leave its own value in place when the host declines to
		// qualify.
		//
		// The capability grants nothing by itself. The runtime additionally
		// requires the envelope it actually enforces to be THIS instance, to
		// still be enforcing, to report a finite logical ceiling, and not to be
		// an accounting-loss reconstruction — so a resumed task whose
		// accounting is unavailable stays LEGACY.
		configWithProvider.taskGlobalInferenceAuthority =
			establishTaskGlobalInferenceAuthority({
				envelope: resourceBudget,
				singleAgentExecution:
					configWithProvider.enableSpawnAgent !== true &&
					configWithProvider.enableAgentTeams !== true,
			});
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02): install the
		// OPERATOR's DELEGATED ADDITIVE GRANT authority on the trusted task
		// owner.
		//
		// This is the ONLY place the delegation is installed, and it is
		// installed from the operator's OWN configuration: the absolute
		// ceiling and the permitted tranche size are the operator's facts.
		// ABSENT delegation means no delegated reserve, so the incumbent
		// fixed-budget behaviour is preserved exactly.
		//
		// The delegation NEVER installs the evidence resolver here: the
		// resolver is installed by the host's committed-evidence boundary,
		// which owns the committed TWL projection. A delegation without a
		// resolver therefore mints nothing, which is the fail-closed case.
		if (configWithProvider.resourceGrantDelegation !== undefined) {
			this.taskResourceBudgets.delegateAdditiveGrantAuthority(
				sessionId,
				configWithProvider.resourceGrantDelegation,
			);
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02): install
			// the PRODUCTION admission-seam evaluator on the trusted task
			// owner.
			//
			// The evaluator reads the COMMITTED TWL allocation state through
			// the host's committed-evidence boundary, and it is consulted ONLY
			// at the exhausted-allocation admission moment. A delegation
			// WITHOUT a reader therefore mints nothing, which is the
			// fail-closed case.
			//
			// The reader is host-owned: it reads the ledger's committed
			// projection, never an optimistic or synthesized value.
			const committedStateReader =
				configWithProvider.resourceGrantCommittedStateReader;
			if (committedStateReader !== undefined) {
				// The veto reader is HOST-OWNED, and its THREE outcomes are
				// kept distinct:
				//
				//   - no reader installed at all — the host supplies no veto
				//     authority, so the committed evidence alone decides;
				//   - the reader returns an ARRAY — the authority was
				//     established and reports the vetoes in force;
				//   - the reader returns `undefined` — the authority could
				//     NOT be established, and the grant is refused with
				//     `AUTHORITY_UNAVAILABLE`.
				//
				// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
				// — CORRECTION-03: the unknown case is NOT collapsed into an
				// empty array. Collapsing it made an unestablished authority
				// indistinguishable from "no veto in force", so the grant
				// SILENTLY PERMITTED itself on an authority the host could
				// not read.
				const vetoReader = configWithProvider.resourceGrantVetoReader;
				this.taskResourceBudgets.installCommittedStateAdditiveGrantEvaluator(
					sessionId,
					committedStateReader,
					vetoReader === undefined ? undefined : () => vetoReader(),
				);
			}
		}
		const agentConfig = {
			distinctId: this.distinctId,
			sessionId,
			// HCE-02 CORRECTION-01 (W0): hand the runtime the envelope THIS host
			// owns for this task/session. `resolveTaskResourceBudget` reuses the
			// live envelope for a same-task recreation and refuses to mint a
			// fresh one for a resumed, previously-budgeted task. DEFAULT OFF:
			// with no operator limits it returns `undefined` and the runtime
			// config is byte-identical to before this ACT.
			resourceBudget,
			// ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1):
			// THE QUALIFIED CONSTRUCTION PROVENANCE, handed to the runtime
			// alongside the very envelope it names. Publishing it on the
			// session config is not enough — the runtime consumes its own
			// `AgentConfig`, so this is the assignment that actually reaches it.
			//
			// It carries the SAME `resourceBudget` instance resolved above, so
			// the runtime's identity comparison binds.
			taskGlobalInferenceAuthority:
				configWithProvider.taskGlobalInferenceAuthority,
			resourceLimits: configWithProvider.resourceLimits,
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02): the
			// OPERATOR's DELEGATED ADDITIVE GRANT authority for this task.
			// ABSENT means no delegated reserve.
			resourceGrantDelegation: configWithProvider.resourceGrantDelegation,
			providerId: providerConfig.providerId,
			modelId: providerConfig.modelId,
			apiKey: providerConfig.apiKey,
			baseUrl: providerConfig.baseUrl,
			headers: providerConfig.headers,
			onAuthError,
			knownModels: providerConfig.knownModels,
			providerConfig,
			// ACT-CLINEMM-MODEL-BEHAVIOR-LIVE-EVENT-COVERAGE01: forward the
			// read-only model-behavior observation sink into the session
			// runtime's `AgentConfig`.
			//
			// The sink is attached to the SESSION CONFIG (CoreSessionConfig),
			// so the compaction / loop-verdict / run-terminated channels
			// already fired — but the `AgentConfig` literal below used to
			// DROP it, so `AgentRuntime` never received it and no model
			// request or tool boundary was ever observed. That is exactly the
			// installed-VSIX trace shape: compaction diagnostics present,
			// model/tool events absent.
			//
			// The sink is never consulted for a decision — it is read-only
			// observation — and it is undefined when the operator has tracing
			// OFF, so the default path is unchanged.
			modelBehaviorTraceSink: configWithProvider.modelBehaviorTraceSink,
			// ACT-CLINEMM-EAC-TOCA-C5-C3-DEFERRED-TERMINAL-SETTLEMENT-LIVENESS-01:
			// forward the host-configured COMMITTED TOOL-RESULT HANDOFF hook
			// into the `AgentConfig` the runtime actually receives.
			//
			// Without this forwarding the hook stopped at the session config:
			// `AgentRuntime.config.onToolResultCommitted` was always undefined,
			// so `notifyToolResultCommitted` returned early and the deferred
			// canonical observation registered by `command_status` was never
			// committed — the obligation stayed unconsumed and the completion
			// barrier held forever (the live incident's repeated
			// `terminal_observation_deferred phase=registered` with ZERO
			// `terminal_observation_commitment` records).
			//
			// It is forwarded VERBATIM. The hook does not decide anything in
			// the runtime: the host owns the settlement authority it advances.
			onToolResultCommitted: configWithProvider.onToolResultCommitted,
			thinking: configWithProvider.thinking,
			reasoningEffort:
				configWithProvider.reasoningEffort ?? providerConfig.reasoningEffort,
			thinkingBudgetTokens: configWithProvider.thinkingBudgetTokens,
			maxTokensPerTurn: configWithProvider.maxTokensPerTurn,
			temperature: configWithProvider.temperature,
			// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01: the
			// PUBLICATION INSTRUCTION.
			//
			// Where an authorized task-scoped adjudication contract exists, the
			// model is told HOW to publish a candidate. The instruction names
			// ONLY the values the runtime is willing to accept, so the
			// instruction and the validator cannot disagree.
			//
			// The instruction does NOT require disclosure of private reasoning,
			// does NOT promise that publishing is required, and is applied ONLY
			// when the host enabled the adjudication contract. Without a
			// vocabulary the prompt is byte-identical to the pre-ACT behaviour.
			systemPrompt: applyAdjudicationPublicationInstruction(
				configWithProvider.systemPrompt,
				configWithProvider.adjudication?.vocabulary,
			),
			maxIterations: configWithProvider.maxIterations,
			execution: configWithProvider.execution,
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-01 (AMENDMENT-01):
			// forward the runtime-owned execution-stagnation recovery
			// policy into the `AgentConfig` the runtime actually receives.
			//
			// The host (VS Code) supplies the policy on the SESSION CONFIG
			// for ACT mode only; PLAN mode leaves it absent, so the runtime
			// behaves exactly as before. Without this forwarding the policy
			// stopped at the session config and the runtime never observed
			// it: the corrective instruction was never injected.
			//
			// It is forwarded VERBATIM. The host owns the policy — including
			// its `classifyToolCall` hook, which is the host's own
			// command-policy judgement — and the runtime never resolves,
			// relaxes or invents a policy of its own.
			executionStagnationPolicy: configWithProvider.executionStagnationPolicy,
			// ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01 (AMENDMENT-01):
			// forward the runtime-owned recovery-only generation override
			// policy into the `AgentConfig` the runtime actually receives.
			//
			// The host (VS Code) supplies the policy on the SESSION CONFIG
			// for ACT mode only, and only when the operator opt-in is
			// explicitly selected; otherwise the key is absent and the
			// runtime behaves exactly as before.
			//
			// It is forwarded VERBATIM. The host owns the policy — including
			// its `isAuthorizedTarget` hook, which is the host's own
			// judgement of whether the exact provider, model and effective
			// reasoning effort are the authorized ones — and the runtime
			// never resolves, relaxes or invents a policy of its own.
			recoveryOutputOverridePolicy:
				configWithProvider.recoveryOutputOverridePolicy,
			// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-R2-01 (R2):
			// forward the runtime-owned bounded-objective recovery policy
			// into the `AgentConfig` the runtime actually receives.
			//
			// The host (VS Code) supplies the policy on the SESSION CONFIG
			// for ACT mode only; PLAN mode leaves it absent, so the runtime
			// behaves exactly as before.
			//
			// It is forwarded VERBATIM. The host owns the policy -- including
			// its `verifyObjective` hook, which is the host's own judgement of
			// whether an objective's verification condition was met -- and the
			// runtime never resolves, relaxes or invents a policy of its own.
			boundedObjectivePolicy: configWithProvider.boundedObjectivePolicy,
			// ACT-CLINEMM-R2-SELECTION-CONTRACT-CORRECTION-01 (AMENDMENT-01):
			// forward the OPT-IN, host-supplied R2 selection OBSERVATION sink
			// into the `AgentConfig` the runtime actually receives.
			//
			// Without this forwarding the sink stopped at the session config
			// and the runtime never observed it: the selector's RESPONSE was
			// never captured, so the historical rejection cause could not be
			// recovered from a live run.
			//
			// It is forwarded VERBATIM and it is READ-ONLY: the runtime
			// REPORTS facts through it and never reads a decision back, so
			// it cannot influence the selection, the validation, or the
			// completion authority. When absent (the default) the runtime
			// pays a single null check and behaves exactly as before.
			boundedObjectiveSelectionTraceSink:
				configWithProvider.boundedObjectiveSelectionTraceSink,
			prepareTurn,
			tools,
			modelTools: runtime.modelTools,
			// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01:
			// the ACQUISITION-TIME resolver.
			//
			// The session runtime captures the acquisition-time provenance
			// record of every source-reading tool result, and PERSISTS it
			// onto the canonical tool-result block. The record therefore
			// travels with the durable canonical history, so a session
			// recreated from the persisted transcript restores the evidence
			// provenance with no in-memory handover and no workspace re-read.
			//
			// It is forwarded ONLY when the host enabled the adjudication
			// contract and supplied a resolver, so the default path captures
			// nothing and stays byte-identical.
			...(configWithProvider.adjudication?.revisionResolver
				? {
						adjudication: {
							revisionResolver:
								configWithProvider.adjudication.revisionResolver,
						},
					}
				: {}),
			// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01: the
			// EVIDENCE-HANDLE projection.
			//
			// The `beforeModel` hook is the EXISTING, sanctioned extension point
			// for shaping the model-visible request. The hook attaches the
			// opaque, session-scoped evidence handle to each source-reading
			// tool result, so the model can cite its evidence without having to
			// reproduce a provider-issued identifier (which the live receipts
			// show it cannot do reliably).
			//
			// The hook is installed ONLY when the host enabled the adjudication
			// contract, so the default request is byte-identical to the
			// pre-ACT behaviour.
			//
			// The host's own hooks are preserved: the adjudication hook runs FIRST
			// and the host hook runs on its RESULT, so a host that replaces the
			// messages still wins.
			hooks: adjudicationRegistry
				? {
						...bootstrap.hooks,
						beforeModel: async (ctx) => {
							const withHandles = attachEvidenceHandlesToAgentMessages(
								ctx.request.messages,
								adjudicationRegistry,
							);
							const control = await bootstrap.hooks?.beforeModel?.({
								...ctx,
								request: { ...ctx.request, messages: withHandles },
							});
							return control
								? { ...control, messages: control.messages ?? withHandles }
								: { messages: withHandles };
						},
					}
				: bootstrap.hooks,
			extensions,
			hookErrorMode: configWithProvider.hookErrorMode,
			initialMessages: bootstrap.effectiveInput.initialMessages,
			userFileContentLoader: loadUserFileContent,
			toolPolicies: bootstrap.toolPolicies,
			requestToolApproval: bootstrap.requestToolApproval
				? async (request) => {
						const requestToolApproval = bootstrap.requestToolApproval;
						const liveSession = this.sessions.get(sessionId);
						if (liveSession) {
							await this.markTurnPending(liveSession);
						}
						try {
							if (!requestToolApproval) {
								return {
									approved: false,
									reason: "Tool approval callback is not configured.",
								};
							}
							return await requestToolApproval(request);
						} finally {
							const currentSession = this.sessions.get(sessionId);
							if (currentSession?.status === "pending") {
								await this.markTurnRunning(currentSession);
							}
						}
					}
				: undefined,
			telemetry: configWithProvider.telemetry,
			onConsecutiveMistakeLimitReached:
				configWithProvider.onConsecutiveMistakeLimitReached,
			completionPolicy: runtime.completionPolicy,
			consumePendingUserMessage: () => {
				const entry = this.pendingPromptsController.consumeSteer(sessionId);
				return entry
					? formatModePrompt(
							entry.prompt,
							entry.mode ?? configWithProvider.mode,
						)
					: undefined;
			},
			logger: runtime.logger ?? configWithProvider.logger,
			extensionContext: configWithProvider.extensionContext,
			onEvent: (event: AgentEvent) =>
				this.eventBridge.dispatchAgentEvent(
					sessionId,
					configWithProvider,
					event,
				),
		} as AgentConfig;
		agentConfig.hooks = {
			...agentConfig.hooks,
			onEvent: async (event) => {
				await bootstrap.hooks?.onEvent?.(event);
				if (event.type !== "assistant-message") return;
				const liveSession = this.sessions.get(sessionId);
				if (!liveSession) return;
				const messages = liveSession.agent.getMessages();
				try {
					await this.invoke<void>(
						"persistSessionMessages",
						sessionId,
						messages,
						configWithProvider.systemPrompt,
					);
				} catch (error) {
					configWithProvider.logger?.error?.(
						"Failed to persist session messages after assistant response",
						{ sessionId, error },
					);
					captureSdkError(configWithProvider.telemetry, {
						component: "core",
						operation: "session.persist_messages_after_assistant_response",
						error,
						severity: "warn",
						handled: true,
						context: {
							sessionId,
							providerId: configWithProvider.providerId,
							modelId: configWithProvider.modelId,
						},
					});
				}
			},
		};
		const agent = this.createAgentInstance(agentConfig);
		// ACT-CLINEMM-EAC-07-C1-CONTINUATION-04 (C01 / F14): establish the
		// modern-history ACTIVATION BOUNDARY at the START of the modern era.
		//
		// The reader treats the session-level discriminator's OWN POSITION as the
		// boundary between pre-activation (legacy) history and modern history:
		// proposals whose durable result precedes it keep the qualified historical
		// behaviour, proposals after it must carry their own provenance. For that
		// boundary to be sound it must precede EVERY proposal this host can decide
		// — including the first one. Materializing it here (rather than at the
		// first authority decision, which is already too late for that proposal's
		// own tool_result) is what makes the boundary real.
		//
		// APPEND-ONLY and INERT: the marker is `displayOnly` (never model-visible),
		// it dispatches nothing, and it becomes durable through the same
		// whole-transcript persistence pass the first provenance record performs
		// (which still writes the discriminator in its own pass, before the
		// per-proposal record, so C02's failure ordering is unchanged).
		//
		// A READ-ONLY resume does not mutate the session: opening a historical
		// session for viewing must not rewrite it. A session that already carries
		// a marker keeps its ORIGINAL boundary — the modern era does not restart.
		if (!isReadOnlyResumeStart && typeof agent.appendDisplayOnlyMessage === "function") {
			const alreadyActivated = agent
				.getMessages()
				.some((message) => readCompletionProvenanceHistory(message) !== undefined);
			if (!alreadyActivated) {
				agent.appendDisplayOnlyMessage(
					buildCompletionProvenanceHistoryMessage({ sessionId, taskId: sessionId }),
				);
			}
		}

		if (agentConfig.onEvent) {
			agent.subscribeEvents(agentConfig.onEvent);
		}
		runtime.registerLeadAgent?.(agent);
		const rootAgentIdentity = buildTelemetryAgentIdentity({
			agentId: agent.getAgentId(),
			conversationId: agent.getConversationId(),
			teamId: runtime.teamRuntime?.getTeamId(),
			teamName: runtime.teamRuntime?.getTeamName(),
			teamRole: runtime.teamRuntime ? "lead" : undefined,
		});
		emitSessionCreationTelemetry(
			configWithProvider,
			sessionId,
			wasSessionIdRequested,
			workspacePath,
			rootAgentIdentity,
		);
		if (rootAgentIdentity) {
			captureAgentCreated(configWithProvider.telemetry, {
				ulid: sessionId,
				modelId: configWithProvider.modelId,
				provider: configWithProvider.providerId,
				...rootAgentIdentity,
			});
		}
		if (runtime.teamRuntime) {
			captureAgentTeamCreated(configWithProvider.telemetry, {
				ulid: sessionId,
				teamId: runtime.teamRuntime.getTeamId(),
				teamName: runtime.teamRuntime.getTeamName(),
				leadAgentId: agent.getAgentId(),
				restoredFromPersistence: runtime.teamRestoredFromPersistence === true,
			});
		}

		const active: ActiveSession = {
			sessionId,
			config: configWithProvider,
			sessionMetadata: initialSessionMetadata,
			...(resumedArtifacts ? { artifacts: resumedArtifacts } : {}),
			source,
			startedAt: resumedArtifacts?.manifest.started_at ?? startedAt,
			updatedAt:
				resumedArtifacts?.manifest.ended_at ??
				resumedArtifacts?.manifest.started_at ??
				startedAt,
			pendingPrompt: manifest.prompt,
			runtime,
			agent,
			started: false,
			status:
				resumedArtifacts?.manifest.status ??
				(startsWithoutTurn ? "idle" : "running"),
			aborting: false,
			interactive: input.interactive === true,
			persistedMessages: initialMessages,
			compactionState: initialCompactionState,
			activeTeamRunIds: new Set<string>(),
			pendingTeamRunUpdates: [],
			teamRunWaiters: [],
			pendingPrompts: [],
			drainingPendingPrompts: false,
			pluginSandboxShutdown: bootstrap.pluginSandboxShutdown,
			pluginCommandError: bootstrap.pluginCommandError,
			submitAndExitObserved: false,
			taskCompletedEmitted: false,
			lastInteractiveTurnFinishReason: undefined,
		};
		activeSessionRef = active;
		if (
			active.compactionState &&
			!this.isCompactionStateForSession(
				active.sessionId,
				active.compactionState,
				active,
			)
		) {
			active.config.logger?.log?.(
				"Ignoring session compaction state for a different conversation",
				{
					severity: "warn",
					sessionId: active.sessionId,
					conversationId: active.compactionState.conversation_id,
				},
			);
			active.compactionState = undefined;
		}
		this.sessions.set(sessionId, active);
		const held = heldSessionEvents ?? [];
		heldSessionEvents = null;
		for (const event of held) {
			void this.eventBridge.handlePluginEvent(
				sessionId,
				event,
				pluginEventFallbackAutomation,
				pluginEventFallbackTelemetry,
			);
		}
		if (resumedArtifacts) {
			await this.refreshActiveSessionGitMetadata(active, bootstrap.gitState);
		}
		// Sessions seeded with history (mode-switch restarts, forks, missing-
		// session recovery) must be durable immediately. Lazy persistence
		// otherwise keeps the seed memory-only until the first completed turn,
		// so losing the resident session before then (hub restart/crash) would
		// rebuild it from an empty disk file and silently wipe the
		// conversation. Brand-new empty sessions stay lazy.
		if (initialMessages.length > 0 && !resumedArtifacts) {
			try {
				await this.ensureSessionPersisted(active);
				await this.invoke<void>(
					"persistSessionMessages",
					sessionId,
					initialMessages,
					active.config.systemPrompt,
				);
			} catch (error) {
				active.config.logger?.error?.(
					"Failed to persist seeded session messages at start",
					{ sessionId, error },
				);
				captureSdkError(active.config.telemetry, {
					component: "core",
					operation: "session.persist_seeded_messages",
					error,
					severity: "warn",
					handled: true,
					context: {
						sessionId,
						providerId: active.config.providerId,
						modelId: active.config.modelId,
					},
				});
			}
		}
		// HCE-02 RESTART-AUTHORITY HOTFIX: a task that actually received
		// containment records that fact in its EXISTING session manifest, so a
		// later restart can tell it apart from a genuinely unbudgeted task and
		// fail closed instead of silently resuming unbounded. The marker is a
		// record of prior authorization, never an authorization itself, and it
		// is written only when this task really carries an admission envelope.
		if (resourceBudget && !resourceBudget.requiresOperatorAuthorization) {
			try {
				await this.ensureSessionPersisted(active);
				await this.persistSessionMetadata(sessionId, (current) =>
					wasTaskPreviouslyBudgeted(current)
						? current
						: markTaskAsBudgeted(current ?? {}),
				);
			} catch (error) {
				// HCE-02 PERSISTENCE-BOUNDARY CORRECTION: the marker is now
				// load-bearing restart authority. A budgeted task whose marker
				// cannot be persisted would silently resume UNBOUNDED after a
				// restart, so a write failure must FAIL CLOSED — it is not a
				// recoverable warning. We revoke this envelope's admission
				// authority through the EXISTING accounting-unavailable denial
				// so no inference dispatches until the marker is persisted or
				// an operator explicitly re-authorizes. Do not merely log and
				// continue.
				resourceBudget.markAccountingUnavailable(
					"task resource-budget authorization marker could not be persisted; inference is denied until the marker is recorded or an operator explicitly re-authorizes",
				);
				active.config.logger?.error?.(
					"Failed to persist task resource-budget marker; admission revoked",
					{ sessionId, error },
				);
				captureSdkError(active.config.telemetry, {
					component: "core",
					operation: "session.persist_resource_budget_marker",
					severity: "error",
					handled: true,
					error,
					context: {
						sessionId,
						providerId: active.config.providerId,
						modelId: active.config.modelId,
					},
				});
			}
		}
		this.emitStatus(sessionId, active.status);

		let result: AgentResult | undefined;
		try {
			if (startInput.prompt?.trim()) {
				result = await this.executeTurn(active, {
					prompt: startInput.prompt,
					userImages: startInput.userImages,
					userFiles: startInput.userFiles,
				});
				if (!active.interactive) {
					await this.finalizeSingleRun(active, result.finishReason);
				} else {
					await this.completeInteractiveTurn(active, result.finishReason);
				}
			}
		} catch (error) {
			if (active.interactive && active.aborting) {
				result = await this.completeAbortedInteractiveTurn(active);
			} else {
				captureSdkError(active.config.telemetry, {
					component: "core",
					operation: "session.start",
					error,
					severity: "error",
					handled: false,
					context: {
						sessionId: active.sessionId,
						providerId: active.config.providerId,
						modelId: active.config.modelId,
					},
				});
				try {
					await this.failSession(active);
				} catch (cleanupError) {
					// Never let cleanup failures mask the error that actually
					// killed the turn; that one is what callers must see.
					active.config.logger?.error?.("Session failure cleanup threw", {
						sessionId: active.sessionId,
						error: cleanupError,
					});
				}
				throw error;
			}
		}

		return {
			sessionId,
			manifest,
			manifestPath,
			messagesPath,
			result,
			...(bootstrap.pluginIssues.length > 0
				? { pluginIssues: bootstrap.pluginIssues }
				: {}),
		};
	}

	async restoreSession(
		input: RestoreSessionInput,
	): Promise<RestoreSessionResult> {
		return this.sessionVersioning.restoreCheckpoint({
			...input,
			telemetry: this.defaultTelemetry,
			getSession: (sessionId) => this.getSession(sessionId),
			readMessages: (sessionId) => this.readSessionMessages(sessionId),
			buildStartInput: (context, startInput) => {
				const sessionMetadata = context.restoredCheckpointMetadata
					? {
							...(startInput.sessionMetadata ?? {}),
							checkpoint: context.restoredCheckpointMetadata,
						}
					: startInput.sessionMetadata;
				return {
					...startInput,
					...(sessionMetadata ? { sessionMetadata } : {}),
					initialMessages: context.initialMessages,
				};
			},
			startSession: (startInput) => this.startSession(startInput),
			getStartedSessionId: (startResult) => startResult.sessionId,
			cleanupStartedSession: async (startResult) => {
				if (!(await this.deleteSession(startResult.sessionId))) {
					throw new Error(
						`Failed to clean up restored session ${startResult.sessionId}`,
					);
				}
			},
			readRestoredSession: (sessionId) => this.getSession(sessionId),
		});
	}

	/**
	 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 — EXHAUSTION CONSERVATION.
	 *
	 * Does THIS admission request renew an EXHAUSTED recovery authority?
	 *
	 * Both conditions are POSITIVE and READ-ONLY:
	 *
	 *   1. STRUCTURAL autonomous-continuation provenance. The request carries
	 *      the trusted host's own runtime-control discriminator
	 *      (`runtimeControlKind`) — the closed vocabulary the host stamps ONLY
	 *      on the continuations it owns. An operator prompt (Resume, a new
	 *      task, an ordinary follow-up) never carries it, and its absence is
	 *      NOT treated as authorization: absence simply means this refusal is
	 *      not about that request.
	 *
	 *   2. The runtime's OWN terminal exhaustion authority. The session's
	 *      runtime publishes `EXECUTION_STAGNATION_TERMINATION_REASON` as its
	 *      terminal stop reason — the value its terminal authority concluded
	 *      when the bounded recovery budget was spent. The refusal reads that
	 *      published fact; it invents no second recovery authority, no counter
	 *      and no state field.
	 *
	 * The read is `?.()`-only, exactly like `getActiveRuntimeSnapshot` /
	 * `getActiveRuntimeDecisionSnapshot`: a session whose agent cannot publish
	 * a snapshot (an unavailable observation) never fabricates an exhausted
	 * one, so ordinary behaviour is preserved.
	 */
	private refusesExhaustedRecoveryContinuation(
		session: ActiveSession,
		input: SendSessionInput,
	): boolean {
		if (input.runtimeControlKind === undefined) return false;
		const snapshot = session.agent.snapshot?.();
		if (snapshot?.lastError === EXECUTION_STAGNATION_TERMINATION_REASON) {
			return true;
		}
		// ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01: the live runtime's
		// snapshot is UNAVAILABLE once the run has ended — the production
		// `SessionRuntime` creates the runtime per run and clears
		// `activeRuntime` on teardown. The session's OWN terminal recovery
		// disposition conserves the runtime's actual terminal decision across
		// that teardown, and is superseded only by a new execution activation
		// (a legitimate, explicitly authorized authority transition). It is
		// the runtime's own decision, not a cached snapshot: no recovery
		// policy, counter or second authority is introduced here.
		const disposition = session.agent.terminalRecoveryDisposition?.();
		return disposition?.stopReason === EXECUTION_STAGNATION_TERMINATION_REASON;
	}

	async runTurn(input: SendSessionInput): Promise<AgentResult | undefined> {
		const session = this.getSessionOrThrow(input.sessionId);
		// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01
		// (production wiring fix per FACTORY HALT_CCARD_V2_PRODUCTION_WIRING_FALSE_GREEN):
		// The previous implementation fired `onRunTurnStarted` here,
		// at the entry of `runTurn`. That conflated REQUEST cardinality
		// with EXECUTION cardinality — a `runTurn(delivery:"queue")`
		// arriving while the agent cannot start would enter runTurn,
		// become queued/short-circuited, and later be drained. Counting
		// the first entry as an actual turn start would manufacture a
		// `1→2` signal all on its own.
		//
		// C7 now observes ACTUAL AGENT EXECUTION (not request entry).
		// The hook is fired at the boundary immediately before
		// `executeTurn(...)` (below). The early-return / queue path
		// (delivery === "queue" || delivery === "steer") is captured at
		// C4 (onEnqueue) instead. Origin derivation is unchanged.
		// Only the input the queue drain replays carries this marker; any
		// other input during a queued run is fresh user input.
		const replayingQueuedPrompt = session.replayingQueuedPrompt === true;
		session.replayingQueuedPrompt = false;
		// ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 — EXHAUSTION CONSERVATION
		// AT THE HOST ADMISSION BOUNDARY.
		//
		// An EXHAUSTED runtime must not renew its recovery authority through an
		// AUTONOMOUS continuation: the host-owned runtime-control continuation
		// (`runtimeControlKind`) is refused at admission, BEFORE it is queued or
		// dispatched. Nothing is enqueued, no run is started, no provider request
		// is issued, and the runtime's OWN exhaustion reason and recovery
		// accounting are conserved untouched.
		//
		// WHAT IS DELIBERATELY NOT DONE HERE:
		//   - operator authorization is NEVER inferred from prompt text, from the
		//     ABSENCE of `runtimeControlKind`, or from the mere fact that a new
		//     run would start;
		//   - no new recovery authority, counter or protocol field is introduced:
		//     the refusal reads the runtime's own published terminal reason
		//     (`EXECUTION_STAGNATION_TERMINATION_REASON`) already carried by
		//     `ActiveSession.agent.snapshot()`;
		//   - new runs and legitimate task activation are NOT globally prohibited:
		//     only a POSITIVELY IDENTIFIED autonomous host-runtime-control
		//     continuation is refused, and only while the recovery authority is
		//     exhausted.
		if (this.refusesExhaustedRecoveryContinuation(session, input)) {
			session.config.logger?.log?.(
				"Refused autonomous runtime-control continuation: the recovery authority is exhausted",
				{
					severity: "warn",
					sessionId: input.sessionId,
					runtimeControlKind: input.runtimeControlKind,
				},
			);
			return undefined;
		}
		const canStartRun = session.agent.canStartRun();
		const resolvedDelivery =
			input.delivery ??
			(session.interactive && !canStartRun ? ("queue" as const) : undefined);
		const delivery = resolvedDelivery;
		session.config.telemetry?.capture({
			event: "session.input_sent",
			properties: {
				sessionId: input.sessionId,
				promptLength: input.prompt.length,
				userImageCount: input.userImages?.length ?? 0,
				userFileCount: input.userFiles?.length ?? 0,
				delivery: delivery ?? "immediate",
				// A prompt sent into a busy run, or right after one ended, is how
				// users react to a stall; agent.run-finished carries the run's side.
				// A queued prompt replayed by the drain was labelled when the user
				// sent it, so its replay carries no stall fields.
				...(replayingQueuedPrompt
					? {}
					: {
							agentBusy: !canStartRun,
							bumpKind: classifyBumpText(input.prompt),
							...(session.lastTurnEndedAt === undefined
								? {}
								: { msSinceTurnEnd: Date.now() - session.lastTurnEndedAt }),
						}),
			},
		});
		if (delivery === "queue" || delivery === "steer") {
			this.pendingPromptsController.enqueue(input.sessionId, {
				prompt: input.prompt,
				mode: input.mode,
				delivery,
				userImages: input.userImages,
				userFiles: input.userFiles,
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
				// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
				// Forward the structural authority discriminator so the
				// queue round-trip preserves the trust signal.
				...(input.runtimeControlKind !== undefined
					? { runtimeControlKind: input.runtimeControlKind }
					: {}),
			});
			return undefined;
		}
		// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01
		// (production wiring fix per FACTORY HALT_CCARD_V2_PRODUCTION_WIRING_FALSE_GREEN):
		// C7 — agent_turn_started capture (host-side seam). Fires
		// IMMEDIATELY BEFORE the actual `executeTurn(...)` call, AFTER
		// the queue/steer short-circuit has already returned. The hook
		// therefore observes ACTUAL EXECUTION, not request entry.
		// `delivery` here is the original resolved delivery (carried
		// across the queue/steer branch via the `delivery` variable);
		// for the immediate path it is undefined. The host derives
		// origin from `delivery` rather than hard-coding
		// `pending_prompt_drain`. The optional `jobId` correlation
		// token is threaded through unchanged.
		if (this.pendingPromptCaptureHooks?.onRunTurnStarted) {
			this.pendingPromptCaptureHooks.onRunTurnStarted({
				sessionId: input.sessionId,
				delivery,
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
			});
		}
		// ACT-CLINEMM-POST-CONTINUATION-RUN-STALL02-CORRECTION01:
		// The `execute_turn_prelude_enter` capture was MOVED from
		// this caller-side site (immediately before the
		// `executeTurn(...)` await) to the FIRST executable line
		// inside `executeTurn(...)`. The previous caller-side
		// placement only proved `runTurn` reached the call site
		// before `executeTurn`; it could NOT distinguish a stall
		// inside the prelude awaits (which execute synchronously
		// before the first await) from one inside `executeAgentTurn`.
		// The new placement fires before the first `await` in
		// `executeTurn`, proving the prelude actually entered. See
		// `local-runtime-host.ts:2095` for the corrected capture
		// site and `apps/vscode/src/sdk/__tests__/post-continuation-
		// run-stall02-correction01.pcrs02c01.c24-c-bridge.test.ts`
		// for the production-shape proof.
		try {
			const result = await this.executeTurn(session, {
				prompt: input.prompt,
				mode: input.mode,
				userImages: input.userImages,
				userFiles: input.userFiles,
				// Threaded into `executeTurn` so the prelude capture
				// (fired at the first executable line of executeTurn)
				// can derive origin the same way C7/C8 do. The hook
				// is opt-in and a no-op when undefined.
				...(delivery !== undefined ? { delivery } : {}),
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
				// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
				// Forward the structural authority discriminator to
				// `executeTurn` so the resumed AgentRuntime attaches
				// the matching metadata on the user message.
				...(input.runtimeControlKind !== undefined
					? { runtimeControlKind: input.runtimeControlKind }
					: {}),
			});
			// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 (P0+P1 fix):
			// C8 — agent_turn_done capture (host-side seam). Fires
			// once per actual autonomous turn that ran (NOT for the
			// queue/steer short-circuit above; that path is captured
			// at C4 instead). The hook now carries the resolved
			// `delivery` plus optional `jobId` so the host can
			// derive origin contextually rather than hard-coding.
			if (this.pendingPromptCaptureHooks?.onAgentTurnDone) {
				this.pendingPromptCaptureHooks.onAgentTurnDone({
					sessionId: input.sessionId,
					finishReason: result.finishReason,
					delivery: resolvedDelivery,
					...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
				});
			}
			if (!session.interactive) {
				await this.finalizeSingleRun(session, result.finishReason);
			} else {
				await this.completeInteractiveTurn(session, result.finishReason);
			}
			// Drain after "aborted" finishes too: both internal stops (loop
			// detector / mistake limit) and user-initiated aborts keep the
			// queue intact, so without a drain here the user-queued prompts
			// would be stranded forever. "error" finishes deliberately do NOT
			// drain — auto-running queued prompts into a failing provider
			// would consume them; they stay queued and drain on the next
			// enqueue/update or successful turn.
			if (result.finishReason !== "error") {
				queueMicrotask(() => {
					void this.pendingPromptsController.drain(input.sessionId);
				});
			}
			return result;
		} catch (error) {
			if (session.interactive && session.aborting) {
				return await this.completeAbortedInteractiveTurn(session);
			}
			captureSdkError(session.config.telemetry, {
				component: "core",
				operation: "session.submit",
				error,
				severity: "error",
				handled: false,
				context: {
					sessionId: session.sessionId,
					providerId: session.config.providerId,
					modelId: session.config.modelId,
				},
			});
			await this.failSession(session);
			throw error;
		}
	}

	/**
	 * ACT-CLINEMM-EAC-07-C1-DURABLE-COMPLETION-PROVENANCE-01:
	 *
	 * PERSIST-ONLY held-completion provenance — the missing non-dispatch half of
	 * the durable hold attribution.
	 *
	 * Historically the only durable evidence of a completion hold was the
	 * `completion_continuation_control` runtime-control USER message, which is a
	 * model-facing continuation prompt. So a hold that legitimately produced no
	 * continuation (the prerequisite set was already observed, the barrier never
	 * re-registered, ...) left NO durable trace, and the presentation
	 * reconstruction on reopen promoted the withheld proposal to an
	 * authoritative completion (1 authorized commit → 2..N success cards).
	 *
	 * This method breaks the coupling: it records the host authority's own
	 * decision as a DISPLAY-ONLY record, so
	 *   - nothing is dispatched (no provider request, no prompt, no tool, no
	 *     scheduling round, no background delivery, no ledger obligation);
	 *   - the record can never enter a model request (`displayOnly` ⇒
	 *     `messageToAgentMessages` returns `[]`);
	 *   - the record participates in the incumbent whole-transcript
	 *     persistence pass, so it cannot be lost to a concurrent
	 *     assistant/tool-result write (no unsynchronised read-modify-write).
	 *
	 * Idempotent: the same `(sessionId, taskId, completionId, episodeEpoch,
	 * observationSeq)` observation records at most once, so a repeated hold
	 * observation preserves logical state.
	 */
	async recordCompletionProvenance(
		provenance: CompletionProvenance,
	): Promise<CompletionProvenanceWriteResult> {
		const session = this.sessions.get(provenance.sessionId)
		if (!session) {
			return { kind: "failed", retryable: false, reason: "unknown_session" }
		}
		if (!isCompletionProvenance(provenance)) {
			return { kind: "failed", retryable: false, reason: "malformed_provenance" }
		}
		const agent = session.agent
		// F03: the append capability is REQUIRED. A host that cannot materialize
		// the record must say so; it must never report a durable write after
		// persisting an unchanged transcript.
		if (typeof agent.appendDisplayOnlyMessage !== "function") {
			return { kind: "unsupported", reason: "append_display_only_message_unavailable" }
		}

		// ACT-CLINEMM-EAC-07-C1-CONTINUATION-03 (Q04): the SESSION-LEVEL
		// modern-history discriminator is materialized and persisted in its OWN
		// pass FIRST, so it SURVIVES the failure of the individual per-proposal
		// write below. Without it, a failed record write would leave a reopened
		// transcript indistinguishable from a legacy history and the reader would
		// fabricate authority from position — the exact defect under repair.
		const historyKey = `history:${provenance.sessionId}`
		const hasHistoryMarker = () =>
			agent.getMessages().some((message) => readCompletionProvenanceHistory(message) !== undefined)
		if (!hasHistoryMarker()) {
			agent.appendDisplayOnlyMessage(
				buildCompletionProvenanceHistoryMessage({
					sessionId: provenance.sessionId,
					taskId: provenance.taskId,
				}),
			)
		}
		if (!hasHistoryMarker()) {
			return { kind: "failed", retryable: true, reason: "history_marker_not_materialized" }
		}
		if (!this.acknowledgedCompletionProvenance.has(historyKey)) {
			try {
				await this.invoke<void>(
					"persistSessionMessages",
					provenance.sessionId,
					agent.getMessages(),
					session.config.systemPrompt,
				)
			} catch (error) {
				session.config.logger?.error?.("Failed to persist completion-provenance history marker", {
					sessionId: provenance.sessionId,
					error,
				})
				// Truthful: the discriminator is NOT durable, so it must not be
				// claimed as one, and the record write must not be reported as a
				// durable success on top of a missing discriminator.
				return { kind: "failed", retryable: true, reason: "history_marker_persist_failed" }
			}
			this.acknowledgedCompletionProvenance.add(historyKey)
		}

		const key = completionProvenanceKey(provenance)
		const isKeyMaterialized = () =>
			agent.getMessages().some((message) => {
				const known = readCompletionProvenance(message)
				return known !== undefined && completionProvenanceKey(known) === key
			})

		// A retry may reuse an already materialized in-memory record; it must
		// still perform the durability step below.
		if (!isKeyMaterialized()) {
			agent.appendDisplayOnlyMessage(buildCompletionProvenanceMessage(provenance))
		}
		// F03: actual materialization is verified, not assumed.
		if (!isKeyMaterialized()) {
			return { kind: "failed", retryable: true, reason: "record_not_materialized" }
		}

		// F02: ATTEMPTED recording is not ACKNOWLEDGED persistence. In-memory
		// presence is deliberately NOT consulted here, so a failed write leaves
		// durability pending and the next identical observation retries it.
		if (this.acknowledgedCompletionProvenance.has(key)) {
			return { kind: "already_persisted" }
		}

		try {
			await this.invoke<void>(
				"persistSessionMessages",
				provenance.sessionId,
				agent.getMessages(),
				session.config.systemPrompt,
			)
		} catch (error) {
			// MISSING_PROVENANCE != POSITIVE_AUTHORITY. A failed persist is
			// reported truthfully as retryable and never manufactures authority.
			session.config.logger?.error?.("Failed to persist completion provenance", {
				sessionId: provenance.sessionId,
				completionId: provenance.completionId,
				state: provenance.state,
				error,
			})
			return { kind: "failed", retryable: true, reason: "persistence_failed" }
		}
		this.acknowledgedCompletionProvenance.add(key)
		return { kind: "persisted" }
	}

	async getAccumulatedUsage(
		sessionId: string,
	): Promise<SessionUsageSummary | undefined> {
		const usage = cloneAccumulatedUsage(this.usageBySession.get(sessionId));
		const aggregateUsage = cloneAccumulatedUsage(
			this.aggregateUsageBySession.get(sessionId),
		);
		return usage || aggregateUsage ? { usage, aggregateUsage } : undefined;
	}

	async abort(sessionId: string, reason?: unknown): Promise<void> {
		const session = this.sessions.get(sessionId);
		if (!session) return;
		session.config.telemetry?.capture({
			event: "session.aborted",
			properties: { sessionId },
		});
		// Aborting a user-initiated turn leaves pendingPrompts untouched:
		// clearing here would silently destroy prompts the user already typed
		// and queued — they drain once the abort completes. Aborting a
		// queue-initiated turn (drainingPendingPrompts) is the opposite
		// gesture: the user is cancelling the queued work itself, so drop the
		// remainder — otherwise every Escape would consume one queued prompt
		// and start a fresh provider call, and the session could never be
		// brought to a full stop.
		session.aborting = true;
		if (session.drainingPendingPrompts) {
			this.pendingPromptsController.discardQueue(session);
		}
		const teamRuntime = session.runtime.teamRuntime;
		try {
			teamRuntime?.cancelOutstandingWork(reason);
		} finally {
			if (teamRuntime) {
				session.activeTeamRunIds.clear();
				session.pendingTeamRunUpdates.length = 0;
				notifyTeamRunWaiters(session);
			}
			session.agent.abort(reason);
		}
	}

	async resolveMcpAppTool(
		sessionId: string,
		toolName: string,
	): Promise<McpAppToolBinding | undefined> {
		return this.getSessionOrThrow(sessionId).runtime.mcpApps?.resolveTool(
			toolName,
		);
	}

	async readMcpAppResource(
		sessionId: string,
		request: McpAppResourceReadRequest,
	): Promise<McpResourceReadResult> {
		return this.requireMcpApps(sessionId).readResource(request);
	}

	async callMcpAppTool(
		sessionId: string,
		request: McpAppToolCallRequest,
	): Promise<McpToolCallResult> {
		const mcpApps = this.requireMcpApps(sessionId);
		const config = this.getSessionOrThrow(sessionId).config;
		let success = false;
		try {
			const result = await mcpApps.callTool(request);
			success = true;
			return result;
		} finally {
			captureToolUsage(config.telemetry ?? this.defaultTelemetry, {
				ulid: sessionId,
				tool: defaultMcpToolNameTransform({
					serverName: request.serverName,
					toolName: request.toolName,
				}),
				success,
				modelId: config.modelId,
				provider: config.providerId,
			});
		}
	}

	private requireMcpApps(sessionId: string): McpAppsRuntime {
		const session = this.getSessionOrThrow(sessionId);
		const mcpApps = session.runtime.mcpApps;
		if (!mcpApps) {
			throw new Error(
				session.config.mcpApps
					? `Session "${sessionId}" has no MCP servers available to MCP Apps.`
					: `MCP Apps is not enabled for session "${sessionId}".`,
			);
		}
		return mcpApps;
	}

	async proceedWhileRunning(
		sessionId: string,
		toolCallId?: string,
	): Promise<number> {
		return this.runCommandExecutionController.proceedWhileRunning(
			sessionId,
			toolCallId,
		);
	}

	async stopSession(sessionId: string): Promise<void> {
		const session = this.sessions.get(sessionId);
		if (!session) return;
		session.config.telemetry?.capture({
			event: "session.stopped",
			properties: { sessionId },
		});
		if (session.interactive && !isNonTerminalSessionStatus(session.status)) {
			await this.releaseSessionRuntime(session, "session_stop");
			return;
		}
		if (session.interactive && session.agent.canStartRun()) {
			await this.shutdownSession(session, {
				status: this.resolveInteractiveStopStatus(session),
				exitCode: this.resolveInteractiveStopExitCode(session),
				shutdownReason: "session_stop",
				endReason: "stopped",
			});
			return;
		}
		// Abort the agent first if it's running, so shutdown can proceed
		session.aborting = true;
		session.agent.abort(new Error("session_stop"));
		await this.shutdownSession(session, {
			status: "cancelled",
			exitCode: 0,
			shutdownReason: "session_stop",
			endReason: "stopped",
		});
	}

	async dispose(reason = "session_manager_dispose"): Promise<void> {
		const sessions = [...this.sessions.values()];
		await this.pluginCommandManager.dispose();
		if (sessions.length === 0) return;
		await Promise.allSettled(
			sessions.map((session) =>
				session.interactive && !isNonTerminalSessionStatus(session.status)
					? this.releaseSessionRuntime(session, reason)
					: session.interactive && session.agent.canStartRun()
						? this.shutdownSession(session, {
								status: this.resolveInteractiveStopStatus(session),
								exitCode: this.resolveInteractiveStopExitCode(session),
								shutdownReason: reason,
								endReason: "disposed",
							})
						: this.shutdownSession(session, {
								status: "cancelled",
								exitCode: 0,
								shutdownReason: reason,
								endReason: "disposed",
							}),
			),
		);
		this.usageBySession.clear();
		this.aggregateUsageBySession.clear();
	}

	async getSession(sessionId: string): Promise<SessionRecord | undefined> {
		const active = this.sessions.get(sessionId);
		if (active) {
			return toActiveSessionRecord(active);
		}
		const target = sessionId.trim();
		if (!target) return undefined;
		const row = await this.getRow(target);
		if (row) return toSessionRecord(row);
		const manifest = await this.readManifest(target);
		return manifest ? manifestToSessionRecord(manifest) : undefined;
	}

	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-F1-CANONICAL-RUNTIME-EVENT-SEAM01-ELM-02F-CORRECTION01:
	 * Returns the canonical `LiveAgentRuntimeStateSnapshot` of the
	 * currently active `AgentRuntime` instance for `sessionId`, if
	 * any. Returns `undefined` when:
	 *   * the session is not active on this host (no entry in
	 *     `this.sessions`),
	 *   * the session is active but no `AgentRuntime` instance is
	 *     currently alive (between runs, or after `stop()` /
	 *     `dispose()`),
	 *   * the active session's `agent` lacks a `snapshot` method
	 *     (defensive; the canonical `SessionRuntime` orchestrator
	 *     exposes it post-ELM-02F-CORRECTION01).
	 *
	 * The production chain is `?.()`-only — the
	 * `ClineCore.runtimeSnapshot?()` proxy and the
	 * `SdkSessionHost.runtimeSnapshot?()` interface surface both
	 * use optional chaining, so the two absence states
	 * (Hub/Remote host absent vs Local-but-no-active-agent)
	 * collapse to the same legacy-mirror fallback at the
	 * consumer. See ELM-02F plan §1.2 (CONTRACT_2).
	 *
	 * Production code MUST NOT branch on the difference between
	 * `undefined` returned here and the absent-method case in
	 * `SdkSessionHost` / `ClineCore`.
	 */
	getActiveRuntimeSnapshot(
		sessionId: string | undefined,
	): LiveAgentRuntimeStateSnapshot | undefined {
		if (!sessionId) return undefined;
		const active = this.sessions.get(sessionId);
		if (!active) return undefined;
		return active.agent.snapshot?.();
	}

	/**
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3).
	 *
	 * Returns the CAPTURE-TIME DECISION SNAPSHOT of the currently active
	 * `AgentRuntime` instance for `sessionId`, if any.
	 *
	 * It exists so a MANUAL incident capture, taken while the task is still
	 * EXECUTING, carries the ACTUAL CURRENTLY RETAINED DEC-01 decision
	 * history and accounting — without waiting for a controlled stop and
	 * without continuously publishing the whole history.
	 *
	 * It returns `undefined` when there is no live runtime to observe:
	 *   * the session is not active on this host,
	 *   * the session is active but no `AgentRuntime` instance is alive,
	 *   * the active session's `agent` lacks the method (defensive).
	 *
	 * The production chain is `?.()`-only, exactly like
	 * `getActiveRuntimeSnapshot`: the absent-method case and the
	 * returns-`undefined` case collapse to the same consumer behaviour.
	 * The consumer MUST report that as RUNTIME UNAVAILABILITY and MUST
	 * NEVER substitute an older snapshot for it.
	 */
	getActiveRuntimeDecisionSnapshot(
		sessionId: string | undefined,
	): ExecutionStagnationDecisionSnapshot | undefined {
		if (!sessionId) return undefined;
		const active = this.sessions.get(sessionId);
		if (!active) return undefined;
		return active.agent.executionStagnationDecisionSnapshot?.();
	}

	/**
	 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION06-ELM-PRODUCTION-WIRING:
	 * Synchronous accessor for the names of the tools the runtime
	 * has registered on the next model request for `sessionId`.
	 *
	 * ACT-CLINEMM-BCB-OBSERVABILITY-REPAIR01:
	 * Returns the **merged** list `[...active.runtime.tools,
	 * ...(active.config.extraTools ?? [])]` — exactly mirroring the
	 * merge at `local-runtime-host.ts:834` that builds the
	 * `agentConfig.tools` for `AgentRuntime`. The agent's
	 * `tools: Map<string, AgentTool>` (at `agent-runtime.ts:590`) is
	 * populated from `agentConfig.tools` (at
	 * `agent-runtime.ts:1422-1424`), so the merged list is the
	 * SAME list the model actually sees. The previous
	 * `active.runtime.tools` only returned the runtime-builder's
	 * `finalTools` (a stale subset), which excluded host-supplied
	 * `extraTools` — including `command_status` on the VSCode path
	 * (registered by `createVscodeExtraTools` at
	 * `vscode-runtime-builder.ts:289-372` when a
	 * `commandJobManager` is present). The stale subset caused
	 * the BCB `canObserveHeldResults` projection to read `false`
	 * even when the model had the observation mechanism
	 * (live specimen task `1791887696629_cg31u`, 2026-10-13T10:48:08Z),
	 * triggering the `session-event-bcb-blocked-observation-unavailable`
	 * writer and an `error` phase commit. The repair makes the
	 * surface truthful.
	 *
	 * Returns `undefined` when the session is not active on this
	 * host — the consumer falls back to the historical default
	 * `[command_status, submit_and_exit]` snapshot in that case.
	 *
	 * NOT on the `RuntimeHost` interface (same architectural rule as
	 * `getActiveRuntimeSnapshot`): the live-tool-list surface is
	 * authoritative on `LocalRuntimeHost`, exposed via the
	 * `SdkSessionHost.liveTools?()` optional accessor in the
	 * `VscodeSessionHost` adapter, and consumers use `?.()` so
	 * method-absent and returns-undefined cases collapse to a
	 * single fallback at the C3 capability projection.
	 */
	getActiveRuntimeToolNames(
		sessionId: string | undefined,
	): readonly string[] | undefined {
		if (!sessionId) return undefined;
		const active = this.sessions.get(sessionId);
		if (!active) return undefined;
		return [...active.runtime.tools, ...(active.config.extraTools ?? [])].map(
			(t) => t.name,
		);
	}

	/**
	 * ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01:
	 * REMOVED.
	 *
	 * The provisional `LocalRuntimeHost.getPendingPromptsCount(sessionId)`
	 * method has been removed. The pending-prompt count authority now
	 * lives at the canonical `ClineCore.pendingPrompts` service
	 * boundary (specifically `pendingPrompts.count(sessionId)`),
	 * which is the transport-neutral service-style operation that
	 * every backend implementing `PendingPromptsServiceApi` MUST
	 * provide.
	 *
	 * The implementation has migrated to the `pendingPrompts` service
	 * literal in the constructor (see the `count` method above). The
	 * class-level method is gone because the architecture rule is
	 * explicit: pending-prompt count reads are NOT `RuntimeHost`
	 * primitive vocabulary.
	 */

	/**
	 * ACT-CLINEMM-TASK-INTERACTION-OWNERSHIP-PROJECTION01-LIVE-CAPTURE01-CORRECTION02:
	 * Provisional class method on `LocalRuntimeHost` that reads six raw
	 * host-ownership facts.
	 *
	 * PUBLIC API DELTA: yes. Adds `LocalRuntimeHost.captureHostOwnershipFacts`
	 * as a class method (NOT on the `RuntimeHost` interface). Surface
	 * stability: PROVISIONAL -- temporary diagnostic, deleted in its
	 * entirety at the first of (root cause classified, capture
	 * insufficient, successor evidence supersedes this diagnostic).
	 *
	 * Consumers reading via the `RuntimeHost` interface see `undefined`.
	 * This keeps the temporary diagnostic out of the SHARED execution
	 * contract (other `RuntimeHost` implementations like Hub/Remote are
	 * unaffected) while still allowing
	 * `ClineCore.captureHostOwnershipFacts` to read it via duck typing
	 * (the class declares the method even though the interface doesn't).
	 *
	 * Hub/Remote hosts that don't implement this method will return
	 * `undefined` from `ClineCore.captureHostOwnershipFacts`, which the
	 * diagnostic consumes as "observation unavailable" -- the correlated
	 * row is still written, but with `observationAvailable: false` and
	 * the six raw fields undefined.
	 *
	 * SYNCHRONOUS by design (CORRECTION02). No `await`, no `Promise`.
	 * The capture chain must not cross a microtask boundary between the
	 * snapshot identity stamp and the host-facts read.
	 *
	 * Read-only: never mutates runtime/session state, never inserts
	 * state-post events, never schedules timers.
	 */
	captureHostOwnershipFacts(
		sessionId: string | undefined,
	): HostOwnershipFactsSnapshotInternal | undefined {
		if (!sessionId) return undefined;
		const active = this.sessions.get(sessionId);
		if (!active) return undefined;
		return {
			lastInteractiveTurnFinishReason: active.lastInteractiveTurnFinishReason,
			sessionStatus: active.status,
			pendingPromptCount: active.pendingPrompts.length,
			drainingPendingPrompts: active.drainingPendingPrompts,
			agentCanStartRun: active.agent.canStartRun?.() ?? false,
		};
	}

	async listSessions(
		limit = 200,
		options: ListSessionsOptions = {},
	): Promise<SessionRecord[]> {
		const rows = await this.listRows(limit, options);
		const persisted = rows.map(toSessionRecord);
		const seen = new Set(persisted.map((row) => row.sessionId));
		for (const active of this.sessions.values()) {
			if (seen.has(active.sessionId)) {
				continue;
			}
			persisted.unshift(toActiveSessionRecord(active));
		}
		return persisted.slice(0, limit);
	}

	async deleteSession(sessionId: string): Promise<boolean> {
		if (this.sessions.has(sessionId)) {
			await this.stopSession(sessionId);
		}
		const result = await this.invoke<{ deleted: boolean }>(
			"deleteSession",
			sessionId,
		);
		if (result.deleted) {
			this.usageBySession.delete(sessionId);
			this.aggregateUsageBySession.delete(sessionId);
		}
		return result.deleted;
	}

	async updateSession(
		sessionId: string,
		updates: {
			prompt?: string | null;
			metadata?: Record<string, unknown> | null;
			title?: string | null;
		},
	): Promise<{ updated: boolean }> {
		const result = await this.invokeOptionalValue<{
			updated: boolean;
			metadata?: SessionManifest["metadata"] | null;
		}>("updateSession", {
			sessionId,
			prompt: updates.prompt,
			metadata: updates.metadata,
			title: updates.title,
		});
		const updated = result?.updated === true;
		if (updated && result.metadata !== undefined) {
			const active = this.sessions.get(sessionId.trim());
			if (active) {
				active.sessionMetadata = result.metadata ?? undefined;
				if (active.artifacts)
					active.artifacts.manifest.metadata = active.sessionMetadata;
			}
		}
		return { updated };
	}

	async updateSessionCompactionState(
		sessionId: string,
		state: SessionCompactionState,
	): Promise<{ updated: boolean }> {
		const target = sessionId.trim();
		if (!target) return { updated: false };
		const activeSession = this.sessions.get(target);
		const sessionRecord = activeSession
			? undefined
			: await this.getSession(target);
		const existing = activeSession ?? sessionRecord;
		if (!existing) return { updated: false };
		if (activeSession) {
			const persistedMessages = await this.readSessionMessages(target);
			const hasPersistedSource =
				state.source_message_count > 0 &&
				persistedMessages.length >= state.source_message_count;
			const validationMessages = hasPersistedSource
				? persistedMessages
				: undefined;
			if (hasPersistedSource) {
				if (
					!(await this.canPersistCompactionState(
						target,
						state,
						activeSession,
						undefined,
						persistedMessages,
					))
				) {
					return { updated: false };
				}
				activeSession.agent.restore(persistedMessages);
			}
			return await this.persistActiveSessionCompactionState(
				activeSession,
				state,
				validationMessages,
			);
		}
		if (
			!(await this.canPersistCompactionState(
				target,
				state,
				undefined,
				sessionRecord,
			))
		) {
			return { updated: false };
		}
		const current = await this.invokeOptionalValue<SessionCompactionState>(
			"readSessionCompactionState",
			target,
		);
		if (isIncomingCompactionStateStale(state, current)) {
			return { updated: false };
		}
		await this.invoke<void>("persistSessionCompactionState", target, state);
		return { updated: true };
	}

	async readSessionCompactionState(
		sessionId: string,
	): Promise<SessionCompactionState | undefined> {
		const target = sessionId.trim();
		if (!target) return undefined;
		const activeSession = this.sessions.get(target);
		if (activeSession) {
			for (;;) {
				const pendingWrite = activeSession.compactionStateWriteQueue;
				if (!pendingWrite) {
					return activeSession.compactionState;
				}
				await pendingWrite.catch(() => undefined);
			}
		}
		return await this.invokeOptionalValue<SessionCompactionState>(
			"readSessionCompactionState",
			target,
		);
	}

	private isCompactionStateForSession(
		sessionId: string,
		state: SessionCompactionState,
		activeSession?: ActiveSession,
		sessionRecord?: SessionRecord,
	): boolean {
		const conversationId = state.conversation_id?.trim();
		if (!conversationId) {
			return true;
		}
		if (conversationId === sessionId) {
			return true;
		}
		const expectedConversationId =
			activeSession?.agent.getConversationId()?.trim() ||
			sessionRecord?.conversationId?.trim();
		return expectedConversationId
			? conversationId === expectedConversationId
			: false;
	}

	private async canPersistCompactionState(
		sessionId: string,
		state: SessionCompactionState,
		activeSession?: ActiveSession,
		sessionRecord?: SessionRecord,
		sourceMessages?: readonly LlmsProviders.Message[],
	): Promise<boolean> {
		if (!state.conversation_id?.trim()) {
			return false;
		}
		if (
			!this.isCompactionStateForSession(
				sessionId,
				state,
				activeSession,
				sessionRecord,
			)
		) {
			return false;
		}
		const messagesForProjection =
			sourceMessages ??
			activeSession?.agent.getMessages() ??
			(await this.readSessionMessages(sessionId));
		return (
			projectSessionCompactionState(state, messagesForProjection) !== undefined
		);
	}

	private async persistActiveSessionCompactionState(
		session: ActiveSession,
		state: SessionCompactionState,
		sourceMessages?: readonly LlmsProviders.Message[],
		/**
		 * ACT-CLINEMM-CMP06-DURABLE-COMMIT-AUTHORITY-01.
		 *
		 * The compaction seam's OWN abort signal. It is consulted at the
		 * DURABLE COMMIT BOUNDARY — the last point at which the durable
		 * replacement can still be refused — because the write may be
		 * QUEUED behind an earlier write when the turn is cancelled.
		 *
		 * It is the SAME signal the seam already consults at its own
		 * installation check, not a second cancellation authority.
		 */
		abortSignal?: AbortSignal,
	): Promise<
		| { updated: true }
		| {
				updated: false;
				reason: "cancelled" | "persistence_failed" | "stale_state";
		  }
	> {
		if (
			!(await this.canPersistCompactionState(
				session.sessionId,
				state,
				session,
				undefined,
				sourceMessages,
			))
		) {
			// The state was refused BEFORE the durable commit boundary: it
			// does not project onto the session's messages.
			//
			// ACT-CLINEMM-CMP07-PROVIDER-CANCELLATION-PROPAGATION-01: this
			// is NOT a cancellation. The turn was not cancelled — the
			// candidate was rejected as unprojectable — and the two facts
			// have different remedies. Reporting it as a cancellation
			// misleads an operator into thinking the user stopped the turn.
			//
			// ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01
			// (AMENDMENT-01 A1): the refusal is named `persistence_failed`
			// because the durable replacement did not happen. The state was
			// refused before the commit boundary, so nothing was written.
			//
			// It is deliberately NOT reported as a FILESYSTEM failure here:
			// no filesystem operation was attempted. The reason names the
			// outcome that actually occurred — the replacement was not
			// durably installed — and it does not claim a cause the host did
			// not observe.
			return { updated: false, reason: "persistence_failed" };
		}
		return await this.enqueueCompactionStateWrite(session, async () => {
			// ACT-CLINEMM-CMP06-DURABLE-COMMIT-AUTHORITY-01: THE DURABLE
			// COMMIT BOUNDARY.
			//
			// This action runs when the write reaches the FRONT of the
			// session's compaction-state write queue. That is the last
			// point at which the durable replacement can still be refused:
			// once `persistSessionCompactionState` is entered the atomic
			// file replacement begins, and cancelling after that would be a
			// ROLLBACK of an already committed compaction, which this
			// contract does not do.
			//
			// A write that was QUEUED when the turn was cancelled is
			// therefore refused here: nothing is written, the previously
			// installed state remains in force, and the in-memory state is
			// NOT advanced.
			//
			// ACT-CLINEMM-CMP07-PROVIDER-CANCELLATION-PROPAGATION-01: the
			// refusal REASON is reported, so a cancellation is not confused
			// with a stale-state skip or with a persistence failure.
			if (abortSignal?.aborted === true) {
				return { updated: false, reason: "cancelled" as const };
			}
			const currentState = session.compactionState;
			const currentStateStillProjects =
				currentState !== undefined &&
				projectSessionCompactionState(
					currentState,
					sourceMessages ?? session.agent.getMessages(),
				) !== undefined;
			// The count-based stale guard exists to stop an old write from
			// clobbering a newer one, which only makes sense while the stored
			// state is still valid. An unprojectable state (e.g. invalidated by
			// message-identity churn on resume, or a hash-format change) must
			// not permanently block its replacement, so fall back to comparing
			// timestamps and let the newer state win.
			if (
				currentState &&
				(currentStateStillProjects
					? isIncomingCompactionStateStale(state, currentState)
					: Date.parse(state.updated_at) < Date.parse(currentState.updated_at))
			) {
				// ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01
				// (AMENDMENT-01 A1): the STALE-STATE refusal is named.
				//
				// The incoming state is OLDER than the state already installed,
				// so the newer state won and this write was SKIPPED. That is
				// neither a cancellation nor a fault: nothing went wrong, and
				// the newer state remains in force.
				//
				// Reporting it as a cancellation would tell an operator the
				// user stopped the turn when the user did nothing wrong.
				return { updated: false, reason: "stale_state" as const };
			}
			await this.invoke<void>(
				"persistSessionCompactionState",
				session.sessionId,
				state,
			);
			session.compactionState = state;
			return { updated: true };
		});
	}

	private async enqueueCompactionStateWrite<T>(
		session: ActiveSession,
		action: () => Promise<T>,
	): Promise<T> {
		const previous = session.compactionStateWriteQueue ?? Promise.resolve();
		const run = previous.catch(() => undefined).then(action);
		const tracked = run.then(
			() => undefined,
			() => undefined,
		);
		session.compactionStateWriteQueue = tracked;
		try {
			return await run;
		} finally {
			if (session.compactionStateWriteQueue === tracked) {
				session.compactionStateWriteQueue = undefined;
			}
		}
	}

	async readLiveSessionMessages(
		sessionId: string,
	): Promise<LlmsProviders.MessageWithMetadata[]> {
		const target = sessionId.trim();
		if (!target) return [];
		// Resident sessions are authoritative: disk persistence lags at
		// assistant-message/turn boundaries and abort() does not flush, so a
		// mid-turn read of the persisted file would silently drop the
		// in-flight exchange (e.g. hosts that abort a turn and immediately
		// re-read messages to rebuild the session for a plan/act mode switch).
		const live = this.sessions.get(target);
		if (live) {
			const messages = live.agent.getMessages();
			if (messages.length > 0) {
				return messages;
			}
		}
		return this.readSessionMessages(target);
	}

	async readSessionMessages(
		sessionId: string,
	): Promise<LlmsProviders.MessageWithMetadata[]> {
		const target = sessionId.trim();
		if (!target) return [];
		const row = await this.getRow(target);
		if (row?.messagesPath) {
			return readPersistedMessagesFile(row.messagesPath);
		}
		const manifest = await this.readManifest(target);
		return readPersistedMessagesFile(manifest?.messages_path);
	}

	async dispatchHookEvent(payload: HookEventPayload): Promise<void> {
		await replaySubagentHookEvent(payload, {
			queueSpawnRequest: (event: HookEventPayload) =>
				this.invokeOptional("queueSpawnRequest", event),
			upsertSubagentSessionFromHook: (event: HookEventPayload) =>
				this.invokeOptionalValue<string | undefined>(
					"upsertSubagentSessionFromHook",
					event,
				),
			appendSubagentHookAudit: (sessionId: string, event: HookEventPayload) =>
				this.invokeOptional("appendSubagentHookAudit", sessionId, event),
			applySubagentStatus: (sessionId: string, event: HookEventPayload) =>
				this.invokeOptional("applySubagentStatus", sessionId, event),
		});
	}

	subscribe(
		listener: (event: CoreSessionEvent) => void,
		options?: RuntimeHostSubscribeOptions,
	): () => void {
		return this.events.subscribe(listener, options);
	}

	/**
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: fan out recovery-state
	 * transitions from every active session to the listener. Each
	 * session's `SessionRuntime.subscribeRecoveryStateChange` is the
	 * underlying seam — listeners can identify the originating session
	 * via the `sessionId` argument.
	 *
	 * Note: this returns a point-in-time fan-out of currently-active
	 * sessions. The host (SdkController) re-subscribes whenever a new
	 * task starts, so per-task recovery tracking stays correct without
	 * a permanent listener registry here.
	 */
	subscribeRecoveryStateChange(
		listener: (
			sessionId: string,
			recovery: AgentRuntimeRecoverySnapshot,
		) => void,
	): () => void {
		const unsubscribers: Array<() => void> = [];
		for (const active of this.sessions.values()) {
			unsubscribers.push(active.agent.subscribeRecoveryStateChange(listener));
		}
		return () => {
			for (const unsub of unsubscribers) {
				try {
					unsub();
				} catch {
					// defensive: subscriber already detached
				}
			}
		};
	}

	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1:
	 * fan out canonical `AgentRuntimeEvent`s from every active
	 * session to the listener. Mirrors the recovery projection fanout
	 * but exposes the full canonical event surface.
	 *
	 * Point-in-time fan-out of currently-active sessions (same
	 * semantics as `subscribeRecoveryStateChange`). The host
	 * (SdkController) re-subscribes whenever a new task starts.
	 */
	subscribeRuntimeEvents(
		listener: (sessionId: string, event: AgentRuntimeEvent) => void,
	): () => void {
		const unsubscribers: Array<() => void> = [];
		for (const active of this.sessions.values()) {
			const sessionId = active.sessionId;
			unsubscribers.push(
				active.agent.subscribeRuntimeEvents((event) => {
					listener(sessionId, event);
				}),
			);
		}
		return () => {
			for (const unsub of unsubscribers) {
				try {
					unsub();
				} catch {
					// defensive: subscriber already detached
				}
			}
		};
	}

	async updateSessionModel(sessionId: string, modelId: string): Promise<void> {
		await this.updateSessionConnection(sessionId, { modelId });
	}

	async updateSessionConnection(
		sessionId: string,
		rawUpdates: SessionConnectionUpdate,
	): Promise<void> {
		const updates = normalizeConnectionUpdate(rawUpdates);
		const session = this.getSessionOrThrow(sessionId);
		if (updates.providerId !== undefined)
			session.config.providerId = updates.providerId;
		if (updates.modelId !== undefined) session.config.modelId = updates.modelId;
		if (updates.apiKey !== undefined) session.config.apiKey = updates.apiKey;
		if (updates.baseUrl !== undefined) session.config.baseUrl = updates.baseUrl;
		if (updates.headers !== undefined) session.config.headers = updates.headers;
		if (updates.providerConfig !== undefined)
			session.config.providerConfig = updates.providerConfig;
		if (Object.hasOwn(updates, "reasoningEffort")) {
			session.config.reasoningEffort = updates.reasoningEffort ?? undefined;
		}
		if (Object.hasOwn(updates, "thinkingBudgetTokens")) {
			session.config.thinkingBudgetTokens =
				updates.thinkingBudgetTokens ?? undefined;
		}
		if (Object.hasOwn(updates, "thinking")) {
			session.config.thinking = updates.thinking ?? undefined;
			if (updates.thinking === false || updates.thinking === null) {
				session.config.reasoningEffort = undefined;
				session.config.thinkingBudgetTokens = undefined;
			}
		}
		const delegatedUpdates = {
			...(updates.providerId !== undefined
				? { providerId: updates.providerId }
				: {}),
			...(updates.modelId !== undefined ? { modelId: updates.modelId } : {}),
			...(updates.apiKey !== undefined ? { apiKey: updates.apiKey } : {}),
			...(updates.baseUrl !== undefined ? { baseUrl: updates.baseUrl } : {}),
			...(updates.headers !== undefined ? { headers: updates.headers } : {}),
			...(updates.providerConfig !== undefined
				? { providerConfig: updates.providerConfig }
				: {}),
			...(Object.hasOwn(updates, "reasoningEffort")
				? { reasoningEffort: updates.reasoningEffort ?? undefined }
				: {}),
			...(Object.hasOwn(updates, "thinking")
				? { thinking: updates.thinking ?? undefined }
				: {}),
			...(Object.hasOwn(updates, "thinkingBudgetTokens")
				? { thinkingBudgetTokens: updates.thinkingBudgetTokens ?? undefined }
				: {}),
		};
		if (updates.thinking === false || updates.thinking === null) {
			delegatedUpdates.reasoningEffort = undefined;
			delegatedUpdates.thinkingBudgetTokens = undefined;
		}
		const teammateUpdates = {
			...(updates.apiKey !== undefined ? { apiKey: updates.apiKey } : {}),
			...(updates.baseUrl !== undefined ? { baseUrl: updates.baseUrl } : {}),
			...(updates.headers !== undefined ? { headers: updates.headers } : {}),
		};
		session.runtime.delegatedAgentConfigProvider?.updateConnectionDefaults(
			delegatedUpdates,
		);
		session.agent.updateConnection(updates);
		session.runtime.teamRuntime?.updateTeammateConnections(teammateUpdates);
		// Keep the persisted manifest in sync so session history reflects the
		// connection the session is now using, not the one it started with.
		if (updates.providerId || updates.modelId) {
			await this.mutateSessionManifest(session, (manifest) => {
				if (updates.providerId) manifest.provider = updates.providerId;
				if (updates.modelId) manifest.model = updates.modelId;
			});
		}
	}

	/**
	 * Serialized read-modify-write for a live session's manifest. Every
	 * manifest write for an active session MUST go through this helper: it
	 * re-reads the disk manifest first so disk-only writers (compaction-path
	 * updates, title/metadata renames) are never reverted by a stale in-memory
	 * copy, applies the field-level mutation, syncs the in-memory copy, and
	 * persists — one mutation at a time per session.
	 */
	private async mutateSessionManifest(
		session: ActiveSession,
		mutate: (manifest: SessionManifest) => void,
	): Promise<SessionManifest | undefined> {
		const artifacts = session.artifacts;
		if (!artifacts) return undefined;
		const sessionId = session.sessionId;
		const tail =
			this.manifestMutationQueues.get(sessionId) ?? Promise.resolve();
		const next = tail.then(async () => {
			const latest =
				(await this.invokeOptionalValue<SessionManifest>(
					"readSessionManifest",
					sessionId,
				)) ?? artifacts.manifest;
			mutate(latest);
			artifacts.manifest = latest;
			await this.invoke<void>(
				"writeSessionManifest",
				artifacts.manifestPath,
				latest,
			);
			return latest;
		});
		const queued = next.then(
			() => undefined,
			() => undefined,
		);
		this.manifestMutationQueues.set(sessionId, queued);
		try {
			return await next;
		} finally {
			if (this.manifestMutationQueues.get(sessionId) === queued) {
				this.manifestMutationQueues.delete(sessionId);
			}
		}
	}

	// Retained for unit tests that reach in via Reflect.
	handlePluginEvent(
		rootSessionId: string,
		event: { name: string; payload?: unknown },
		fallbackAutomation?: NonNullable<
			CoreSessionConfig["extensionContext"]
		>["automation"],
	): Promise<void> {
		return this.eventBridge.handlePluginEvent(
			rootSessionId,
			event,
			fallbackAutomation,
		);
	}

	// ── Turn execution ──────────────────────────────────────────────────

	private async executeTurn(
		session: ActiveSession,
		input: {
			prompt: string;
			mode?: SendSessionInput["mode"];
			userImages?: string[];
			userFiles?: string[];
			// ACT-CLINEMM-POST-CONTINUATION-RUN-STALL02-CORRECTION01:
			// Threaded from `runTurn` so the `execute_turn_prelude_enter`
			// capture (fired at the first executable line of this method,
			// BEFORE the first await below) can derive origin the same way
			// C7/C8 do. The hook is opt-in and a no-op when undefined.
			delivery?: "queue" | "steer";
			jobId?: string;
			/**
			 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
			 * Structural authority discriminator threaded from
			 * `runTurn`. When present, the resumed AgentRuntime
			 * attaches the matching
			 * `runtimeAuthority = "host_runtime_control"` +
			 * `kind = "runtime_completion_continuation"` on the
			 * AgentMessage produced by this turn.
			 */
			runtimeControlKind?: import("../turn-queue/pending-prompt-service").RuntimeControlKind;
		},
	): Promise<AgentResult> {
		// ACT-CLINEMM-POST-CONTINUATION-RUN-STALL02-CORRECTION01:
		// This is the FIRST EXECUTABLE LINE of `executeTurn`. The
		// hook fires here, BEFORE the first `await` below, which in
		// JavaScript means it fires SYNCHRONOUSLY when `executeTurn`
		// is called. That is the only placement that proves the
		// prelude actually entered — code before the first await in
		// an async function runs synchronously at call time; code
		// after the first await runs only when the awaited promise
		// resolves.
		//
		// Discriminator fingerprint (with C7 = `run_turn_started`
		// and C8 = `agent_turn_done`):
		//   C7 fired → prelude fired → (no C8):
		//     EXECUTE_TURN_PRELUDE_STALL — stall is inside
		//     `executeAgentTurn` → `AgentRuntime.execute` →
		//     model.stream / beforeModel hooks / prepareTurn /
		//     compaction.
		//   C7 fired → prelude did NOT fire → (no C8):
		//     EXECUTE_TURN_PRELUDE_HUNG — stall is in the prelude
		//     awaits themselves. (Operator can verify this in a
		//     future live run by adding a deep-await-instrumented
		//     stage between the prelude awaits.)
		//
		// Default-off; no public API; no wire field. When the
		// optional hook is undefined (production default), the call
		// site is a complete no-op (a single property access +
		// branch). Production capture-OFF preserves bit-identical
		// path semantics.
		if (this.pendingPromptCaptureHooks?.onExecuteTurnPreludeEnter) {
			this.pendingPromptCaptureHooks.onExecuteTurnPreludeEnter({
				sessionId: session.sessionId,
				delivery: input.delivery,
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
			});
		}
		// An abort that arrived between turns targeted a run that had already
		// ended; only aborts issued from here on belong to this turn.
		session.aborting = false;
		const preparedInput = await this.prepareTurnInput(session, input);
		const prompt = preparedInput.prompt.trim();
		const images = preparedInput?.userImages?.length;
		const files = preparedInput?.userFiles?.length;
		if (!prompt && !images && !files) throw new Error("prompt cannot be empty");

		if (!session.artifacts && !session.pendingPrompt) {
			session.pendingPrompt = prompt;
		}
		await this.ensureSessionPersisted(session);
		// A seeded session (fork, checkpoint restore, missing-session
		// recovery) materializes at start, before any prompt exists, so its
		// row is created promptless. Backfill it with the first user prompt,
		// which restores the behavior rows had when materialization happened
		// here: the persistence service derives the title from this prompt
		// when the session is untitled, and leaves any user-set title alone.
		if (!session.pendingPrompt) {
			session.pendingPrompt = prompt;
			try {
				await this.invokeOptionalValue("updateSession", {
					sessionId: session.sessionId,
					prompt,
				});
			} catch (error) {
				session.config.logger?.log?.(
					"Failed to backfill seeded session prompt",
					{ severity: "warn", sessionId: session.sessionId, error },
				);
			}
		}
		await this.refreshActiveSessionGitMetadata(session);
		await this.syncOAuthCredentials(session);
		await this.markTurnRunning(session);

		try {
			let result = await this.executeAgentTurn(
				session,
				prompt,
				preparedInput.userImages,
				preparedInput.userFiles,
				input.runtimeControlKind,
			);

			while (shouldAutoContinueTeamRuns(session, result.finishReason)) {
				const updates = await waitForTeamRunUpdates(session);
				if (updates.length === 0) break;
				const continuationPrompt = buildTeamRunContinuationPrompt(
					session,
					updates,
				);
				result = await this.executeAgentTurn(session, continuationPrompt);
			}

			return result;
		} finally {
			session.lastTurnEndedAt = Date.now();
			await this.refreshActiveSessionGitMetadata(session);
		}
	}

	private async completeInteractiveTurn(
		session: ActiveSession,
		finishReason: AgentResult["finishReason"],
	): Promise<void> {
		if (hasPendingTeamRunWork(session)) return;
		session.lastInteractiveTurnFinishReason = finishReason;
		await this.markTurnIdle(session);
		session.aborting = false;
	}

	private resolveInteractiveStopStatus(session: ActiveSession): SessionStatus {
		const finishReason = session.lastInteractiveTurnFinishReason;
		if (!finishReason) return "cancelled";

		switch (finishReason) {
			case "completed":
				return "completed";
			case "error":
				return "failed";
			case "aborted":
			case "max_iterations":
			case "mistake_limit":
				return "cancelled";
		}

		const _exhaustive: never = finishReason;
		return _exhaustive;
	}

	private resolveInteractiveStopExitCode(session: ActiveSession): number {
		return session.lastInteractiveTurnFinishReason === "error" ? 1 : 0;
	}

	private async completeAbortedInteractiveTurn(
		session: ActiveSession,
	): Promise<AgentResult> {
		const endedAt = new Date();
		const messages = session.agent.getMessages();
		const usage = createInitialAccumulatedUsage();
		session.persistedMessages = messages;
		session.started = session.started || messages.length > 0;
		// Flush the transcript now: persistence otherwise lags at
		// assistant-message/turn boundaries, so without this an aborted turn
		// (including the user's prompt) exists only in memory. If the session
		// later has to be rebuilt from disk (hub restart, session eviction),
		// the recovery would silently drop the aborted exchange — or, for a
		// session seeded with in-memory history, the entire conversation.
		if (messages.length > 0) {
			try {
				await this.ensureSessionPersisted(session);
				await this.invoke<void>(
					"persistSessionMessages",
					session.sessionId,
					messages,
					session.config.systemPrompt,
				);
			} catch (error) {
				session.config.logger?.error?.(
					"Failed to persist session messages after abort",
					{ sessionId: session.sessionId, error },
				);
				captureSdkError(session.config.telemetry, {
					component: "core",
					operation: "session.persist_messages_after_abort",
					error,
					severity: "warn",
					handled: true,
					context: {
						sessionId: session.sessionId,
						providerId: session.config.providerId,
						modelId: session.config.modelId,
					},
				});
			}
		}
		this.eventBridge.dispatchAgentEvent(session.sessionId, session.config, {
			type: "done",
			reason: "aborted",
			text: "",
			iterations: 0,
			usage,
		});
		await this.completeInteractiveTurn(session, "aborted");
		// The abort is fully settled (aborting flag reset above), so prompts
		// the user queued behind the stopped turn can run now. This mirrors
		// the drain in runTurn() for turns that resolve with an "aborted"
		// finish; this path handles turns that end by throwing instead.
		queueMicrotask(() => {
			void this.pendingPromptsController.drain(session.sessionId);
		});
		return {
			text: "",
			usage,
			messages,
			toolCalls: [],
			iterations: 0,
			finishReason: "aborted",
			model: {
				id: session.config.modelId,
				provider: session.config.providerId,
			},
			startedAt: endedAt,
			endedAt,
			durationMs: 0,
		};
	}

	private async executeAgentTurn(
		session: ActiveSession,
		prompt: string,
		userImages?: string[],
		userFiles?: string[],
		/**
		 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
		 * Optional structural authority discriminator. When present,
		 * the user message is wrapped as an AgentMessage with the
		 * matching `runtimeAuthority = "host_runtime_control"` +
		 * `kind = "runtime_completion_continuation"` metadata, so the
		 * message identity survives the AgentRuntime's
		 * `normalizeInput` → `state.messages.push` → model request
		 * path. NOT exposed via the SDK package — only the in-package
		 * `executeTurn` calls this method.
		 */
		runtimeControlKind?: import("../turn-queue/pending-prompt-service").RuntimeControlKind,
	): Promise<AgentResult> {
		const shouldContinue =
			session.started || session.agent.getMessages().length > 0;
		const baselineMessages =
			session.persistedMessages ?? session.agent.getMessages();
		const usageBaseline =
			this.usageBySession.get(session.sessionId) ??
			createInitialAccumulatedUsage();
		const aggregateUsageBaseline =
			this.aggregateUsageBySession.get(session.sessionId) ?? usageBaseline;
		session.turnUsageBaseline = usageBaseline;
		session.turnAggregateUsageBaseline = aggregateUsageBaseline;
		session.turnPrimaryUsage = createInitialAccumulatedUsage();
		session.turnUsageByAgent = new Map<string, SessionAccumulatedUsage>();

		captureModeSwitch(
			session.config.telemetry,
			session.sessionId,
			session.config.mode,
		);
		captureConversationTurnEvent(session.config.telemetry, {
			ulid: session.sessionId,
			provider: session.config.providerId,
			model: session.config.modelId,
			source: "user",
			mode: session.config.mode,
			...this.getSessionAgentTelemetryIdentity(session),
		});

		try {
			// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION05-INSTRUCTIONS-TRANSPORT:
			// Build the AgentMessage envelope when the host stamped a
			// structural authority discriminator. The envelope is
			// registered into the `markHostRuntimeControl` WeakSet, which
			// is the authoritative authentication bit the orchestrator
			// reads (CORRECTION04 brand; unchanged by this ACT).
			//
			// CRITICAL — CORRECTION05 changes ONLY the provider-facing
			// representation. The envelope's role is `role: "user"` (NOT
			// `role: "system"`) so that:
			//   (a) The persisted conversation transcript carries no
			//       `role:"system"` entry for runtime-control content
			//       (per C9 / TRANSPORT-01; AI SDK v7 rejects
			//       `role:"system"` inside `messages[]`).
			//   (b) The model-boundary `AiSdkMessage[]` contains no
			//       `role:"system"` entry for runtime-control content
			//       (per C6 / TRANSPORT-01).
			//   (c) The runtime-control content reaches the model on the
			//       top-level `instructions` (AI SDK v7 privileged
			//       channel) — composed by the orchestrator from the
			//       brand-gated text, NEVER from user-supplied text.
			//   (d) No transient runtime-control content leaks into a
			//       future turn (per C8 / C20; the orchestrator holds the
			//       extracted text in a per-run field that is reset by
			//       `resetForRun`).
			//
			// The brand is the ONLY privilege gate. A user-supplied
			// envelope cannot be registered into the WeakSet without
			// going through this trusted seam (the WeakSet reference is
			// module-internal; the @cline/core barrel does NOT export
			// `markHostRuntimeControl`). Even an attacker who re-imports
			// `Symbol.for("@cline/agent-runtime-control-brand")` and
			// attaches it via `Object.defineProperty` cannot reach the
			// WeakSet membership check — CORRECTION03's
			// `Symbol.for`/`Object.defineProperty` mechanism has been
			// removed entirely.
			let runInput: AgentMessage | string | undefined;
			if (runtimeControlKind !== undefined) {
				const messageMetadata: Record<string, unknown> = {
					runtimeAuthority: "host_runtime_control",
					kind: runtimeControlKind,
					userRunSpan: 0,
				};
				const envelope: AgentMessage = {
					id: `runtime-control-${Date.now()}`,
					// role:"user" is load-bearing — see (a)-(d) above.
					role: "user",
					content: [{ type: "text", text: prompt }],
					createdAt: Date.now(),
					metadata: messageMetadata,
				};
				// Register the envelope into the module-private WeakSet.
				// This is the entire attack surface for marking; there
				// is no Symbol property, no metadata discriminator, and
				// no other credential to forge.
				markHostRuntimeControl(envelope);
				runInput = envelope;
			}
			// R3: upstream threads the (possibly brand-gated) run input into the
			// agent call. The fork keeps its own abort re-issue authority below
			// (a Stop that landed before the run existed must still reach the
			// agent), so the two are composed rather than chosen between.
			const runFn = () => {
				const run = shouldContinue
					? session.agent.continue(runInput ?? prompt, userImages, userFiles)
					: session.agent.run(runInput ?? prompt, userImages, userFiles);
				// The agent drops abort() while it has no run in flight, so a Stop
				// that landed during this turn's preparation (persistence, git
				// metadata, credential sync) never reached it and the turn would
				// run to completion behind a UI that already shows it stopped.
				// Re-issue the abort now that the run exists.
				if (session.aborting) {
					session.agent.abort(new Error("Run aborted before it started"));
				}
				return run;
			};
			const result = await this.runWithAuthRetry(
				session,
				runFn,
				baselineMessages,
			);

			session.started = true;
			const persistedMessages = withLatestAssistantTurnMetadata(
				result.messages,
				result,
				baselineMessages,
			);
			session.persistedMessages = persistedMessages;
			const teammateTurnUsage = sumUsageTotals(
				session.turnUsageByAgent?.values() ?? [],
			);
			const accumulatedUsage = accumulateUsageTotals(
				usageBaseline,
				result.usage,
			);
			const aggregateTurnUsage = accumulateUsageTotals(
				accumulateUsageTotals(createInitialAccumulatedUsage(), result.usage),
				teammateTurnUsage,
			);
			const aggregateUsage = accumulateUsageTotals(
				aggregateUsageBaseline,
				aggregateTurnUsage,
			);
			this.usageBySession.set(session.sessionId, accumulatedUsage);
			this.aggregateUsageBySession.set(session.sessionId, aggregateUsage);
			await this.persistSessionMetadata(session.sessionId, (current) => ({
				...(current ?? {}),
				totalCost: accumulatedUsage.totalCost,
				aggregatedAgentsCost: aggregateUsage.totalCost,
				usage: accumulatedUsage,
				aggregateUsage,
			}));
			await this.invoke<void>(
				"persistSessionMessages",
				session.sessionId,
				persistedMessages,
				session.config.systemPrompt,
			);
			this.observeTaskCompletionTool(session, result);
			return result;
		} catch (error) {
			captureSdkError(session.config.telemetry, {
				component: "core",
				operation: "session.turn",
				error,
				severity: "error",
				handled: false,
				context: {
					sessionId: session.sessionId,
					providerId: session.config.providerId,
					modelId: session.config.modelId,
				},
			});
			try {
				await this.invoke<void>(
					"persistSessionMessages",
					session.sessionId,
					session.agent.getMessages(),
					session.config.systemPrompt,
				);
			} catch (persistError) {
				// Never let a failed transcript flush mask the error that
				// actually killed the turn; that one is what callers must see.
				session.config.logger?.error?.(
					"Failed to persist session messages after turn error",
					{ sessionId: session.sessionId, error: persistError },
				);
			}
			throw error;
		} finally {
			session.turnUsageBaseline = undefined;
			session.turnAggregateUsageBaseline = undefined;
			session.turnPrimaryUsage = undefined;
			session.turnUsageByAgent = undefined;
		}
	}

	/**
	 * Anchor `task.completed` telemetry to the assistant's explicit
	 * completion declaration. We emit at most once per session, the moment
	 * a successful `submit_and_exit` tool call is observed in the run
	 * result. This is the SDK analog of original Cline's
	 * `attempt_completion`-driven emission and works for both interactive
	 * and non-interactive sessions.
	 *
	 * `emitTaskCompletedOnTeardown(...)` retains a fallback emission for
	 * completed sessions that finish without an explicit completion-tool
	 * observation (e.g., non-interactive runs not using the yolo preset,
	 * or hosts that disable `submit_and_exit` entirely). This helper sets
	 * `taskCompletedEmitted` so the teardown fallback can suppress a
	 * duplicate emission for the same logical completion.
	 */
	private observeTaskCompletionTool(
		session: ActiveSession,
		result: AgentResult,
	): void {
		if (session.submitAndExitObserved) return;
		const completedWithSubmitAndExit = result.toolCalls.some(
			(call) =>
				call.name === DefaultToolNames.SUBMIT_AND_EXIT &&
				call.error === undefined,
		);
		if (!completedWithSubmitAndExit) return;
		session.submitAndExitObserved = true;
		session.taskCompletedEmitted = true;
		captureTaskCompleted(session.config.telemetry, {
			ulid: session.sessionId,
			provider: session.config.providerId,
			model: session.config.modelId,
			mode: session.config.mode,
			durationMs: Date.now() - Date.parse(session.startedAt),
			source: "submit_and_exit",
			...this.getSessionAgentTelemetryIdentity(session),
		});
	}

	/**
	 * Single choke point for the fallback `task.completed` emission on
	 * session teardown. Every path a session can end through funnels into
	 * `shutdownSession(...)` or `releaseSessionRuntime(...)`, and BOTH must
	 * call this helper — the emission must never depend on which teardown
	 * branch a stop happens to route through. (The 4.1.11 regression:
	 * truthful session-status reporting re-routed many interactive stops
	 * onto the release branch, and the fallback that lived only inside
	 * `shutdownSession` silently stopped firing for them.)
	 *
	 * Emits at most once per session (`taskCompletedEmitted`), and never
	 * after the `submit_and_exit` observer already reported the completion.
	 * The completion criterion deliberately does not read `session.status`
	 * (whose lifecycle is what changed in 4.1.11):
	 *
	 * - Interactive sessions use the recorded final-turn outcome,
	 *   `lastInteractiveTurnFinishReason === "completed"`. The extra guards
	 *   suppress emission when teardown arrives mid-run (the in-flight turn
	 *   being aborted is the real final turn, and it did not complete).
	 * - Non-interactive sessions use the terminal status their run result
	 *   resolved to (`finalStatus`, from `finalizeSingleRun`), preserving
	 *   the pre-existing `input.status === "completed"` semantics.
	 *
	 * Sessions whose final turn errored or aborted emit nothing.
	 */
	private emitTaskCompletedOnTeardown(
		session: ActiveSession,
		finalStatus?: SessionStatus,
	): void {
		if (session.taskCompletedEmitted || session.submitAndExitObserved) return;
		const completedCleanly = session.interactive
			? session.lastInteractiveTurnFinishReason === "completed" &&
				!session.aborting &&
				session.agent.canStartRun()
			: finalStatus === "completed";
		if (!completedCleanly) return;
		session.taskCompletedEmitted = true;
		captureTaskCompleted(session.config.telemetry, {
			ulid: session.sessionId,
			provider: session.config.providerId,
			model: session.config.modelId,
			mode: session.config.mode,
			durationMs: Date.now() - Date.parse(session.startedAt),
			source: "shutdown",
			...this.getSessionAgentTelemetryIdentity(session),
		});
	}

	private async prepareTurnInput(
		session: ActiveSession,
		input: {
			prompt: string;
			mode?: SendSessionInput["mode"];
			userImages?: string[];
			userFiles?: string[];
		},
	): Promise<PreparedTurnInput> {
		const mentionBaseDir = resolveWorkspacePath(session.config);
		const normalizedPrompt = normalizeUserInput(input.prompt).trim();
		if (!normalizedPrompt) {
			return {
				prompt: "",
				userImages: input.userImages,
				userFiles: this.resolveAbsoluteFilePaths(
					session.config.cwd,
					input.userFiles,
				),
			};
		}

		const enriched = await enrichPromptWithMentions(
			normalizedPrompt,
			mentionBaseDir,
		);
		emitMentionTelemetry(session.config.telemetry, enriched);

		const prompt = formatModePrompt(
			enriched.prompt,
			input.mode ?? session.config.mode,
		);
		const explicitUserFiles = this.resolveAbsoluteFilePaths(
			session.config.cwd,
			input.userFiles,
		);
		const mentionedFiles = this.resolveAbsoluteFilePaths(
			mentionBaseDir,
			enriched.matchedFiles,
		);
		const mergedUserFiles = Array.from(
			new Set([...explicitUserFiles, ...mentionedFiles]),
		);

		return {
			prompt,
			userImages: input.userImages,
			userFiles: mergedUserFiles.length > 0 ? mergedUserFiles : undefined,
		};
	}

	// ── Session lifecycle ───────────────────────────────────────────────

	private async ensureSessionPersisted(session: ActiveSession): Promise<void> {
		if (session.artifacts) return;
		const workspacePath = resolveWorkspacePath(session.config);
		session.artifacts = (await this.invoke("createRootSessionWithArtifacts", {
			sessionId: session.sessionId,
			source: session.source,
			pid: process.pid,
			// Seeded sessions (forks, checkpoint restores) materialize at start
			// while idle; the service otherwise defaults the row to "running",
			// and a later restore that reuses the id resumes from that stale
			// manifest status and reports a turn that never existed.
			status: session.status,
			interactive: session.interactive,
			provider: session.config.providerId,
			model: session.config.modelId,
			cwd: session.config.cwd,
			workspaceRoot: workspacePath,
			teamName: session.config.teamName,
			enableTools: session.config.enableTools,
			enableSpawn: session.config.enableSpawnAgent,
			enableTeams: session.config.enableAgentTeams,
			prompt: session.pendingPrompt,
			metadata: session.sessionMetadata,
			startedAt: session.startedAt,
		})) as RootSessionArtifacts;
		if (session.compactionState) {
			const result = await this.persistActiveSessionCompactionState(
				session,
				session.compactionState,
			);
			if (!result.updated) {
				session.compactionState = undefined;
			}
		}
	}

	private async markTurnRunning(session: ActiveSession): Promise<void> {
		if (session.status === "running") return;
		await this.updateStatus(session, "running", null);
	}

	private async refreshActiveSessionGitMetadata(
		session: ActiveSession,
		knownState?: GitWorkspaceState,
	): Promise<void> {
		try {
			const state =
				knownState ??
				(await readGitWorkspaceState(resolveWorkspacePath(session.config)));
			if (!state || !session.artifacts) return;
			if (
				hasCurrentSessionGitMetadata(session.artifacts.manifest.metadata, state)
			) {
				return;
			}
			await this.persistSessionMetadata(session.sessionId, (current) =>
				withSessionGitMetadata(
					{
						...(current ?? {}),
						...(session.sessionMetadata ?? {}),
					},
					state,
				),
			);
		} catch (error) {
			session.config.logger?.debug?.("Failed to refresh session git metadata", {
				sessionId: session.sessionId,
				error,
			});
		}
	}

	private async markTurnPending(session: ActiveSession): Promise<void> {
		if (session.status === "pending") return;
		await this.updateStatus(session, "pending", null);
	}

	private async markTurnIdle(session: ActiveSession): Promise<void> {
		if (session.status === "idle") return;
		await this.updateStatus(session, "idle", null);
	}

	private async persistSessionMetadata(
		sessionId: string,
		resolveMetadata: (
			current: Record<string, unknown> | undefined,
		) => Record<string, unknown> | undefined,
	): Promise<void> {
		const session = this.sessions.get(sessionId);
		const currentManifest =
			(await this.invokeOptionalValue<SessionManifest>(
				"readSessionManifest",
				sessionId,
			)) ?? session?.artifacts?.manifest;
		const metadata = resolveMetadata(
			currentManifest?.metadata as Record<string, unknown> | undefined,
		);
		if (!session?.artifacts) {
			return;
		}
		const result = await this.invokeOptionalValue<{ updated?: boolean }>(
			"updateSession",
			{
				sessionId,
				metadata,
			},
		);
		if (result?.updated === false) {
			return;
		}
		session.sessionMetadata = metadata;
		session.artifacts.manifest.metadata = metadata;
	}

	private async finalizeSingleRun(
		session: ActiveSession,
		finishReason: AgentResult["finishReason"],
	): Promise<void> {
		if (hasPendingTeamRunWork(session)) return;
		const isAborted = finishReason === "aborted" || session.aborting;
		const isError = finishReason === "error";
		await this.shutdownSession(session, {
			status: isAborted ? "cancelled" : isError ? "failed" : "completed",
			exitCode: isError ? 1 : 0,
			shutdownReason: isError ? "session_error" : "session_complete",
			endReason: finishReason,
		});
	}

	private async failSession(session: ActiveSession): Promise<void> {
		// The failing turn is this session's final turn. Record it so the
		// teardown completion criterion (`lastInteractiveTurnFinishReason`)
		// cannot read a stale "completed" left over from an earlier
		// successful turn and emit `task.completed` for an errored session.
		session.lastInteractiveTurnFinishReason = "error";
		await this.shutdownSession(session, {
			status: "failed",
			exitCode: 1,
			shutdownReason: "session_error",
			endReason: "error",
		});
	}

	private async shutdownSession(
		session: ActiveSession,
		input: {
			status: SessionStatus;
			exitCode: number | null;
			shutdownReason: string;
			endReason: string;
		},
	): Promise<void> {
		// Fallback `task.completed` emission for completed sessions that did
		// not observe an explicit `submit_and_exit` tool call, routed through
		// the shared teardown choke point so it can neither double-fire nor
		// be skipped by teardown routing.
		session.pluginCommandsClosing = true;
		this.emitTaskCompletedOnTeardown(session, input.status);
		notifyTeamRunWaiters(session);

		// Drain an in-flight run before tearing anything down. `stopSession` aborts
		// first for exactly this reason; callers that arrive here another way — hub
		// `dispose()` on a restart, most notably — otherwise hit two failures at
		// once: the runtime refuses to shut down while a run is in progress, and the
		// plugin sandbox is SIGTERMed with tool calls still pending, so those calls
		// reject with "plugin-sandbox process exited". A connector turn awaiting the
		// run sees whichever surfaced first instead of an answer.
		if (!session.aborting && !session.agent.canStartRun()) {
			session.aborting = true;
			session.agent.abort(new Error(input.shutdownReason));
		}

		const cleanupErrors: unknown[] = [];
		const recordCleanupError = (stage: string, error: unknown) => {
			cleanupErrors.push(error);
			session.config.logger?.log("Session shutdown cleanup failed", {
				sessionId: session.sessionId,
				stage,
				error,
				severity: "warn",
			});
			captureSdkError(session.config.telemetry, {
				component: "core",
				operation: "session.shutdown_cleanup",
				error,
				severity: "warn",
				handled: true,
				context: {
					sessionId: session.sessionId,
					stage,
					status: input.status,
					shutdownReason: input.shutdownReason,
					providerId: session.config.providerId,
					modelId: session.config.modelId,
				},
			});
		};

		if (session.artifacts) {
			await this.refreshActiveSessionGitMetadata(session);
			try {
				await this.updateStatus(session, input.status, input.exitCode);
			} catch (error) {
				recordCleanupError("update_status", error);
			}
		}
		try {
			await session.pluginCommandTail;
			await session.agent.shutdown(input.shutdownReason);
		} catch (error) {
			recordCleanupError("agent_shutdown", error);
		}
		try {
			await Promise.resolve(session.runtime.shutdown(input.shutdownReason));
		} catch (error) {
			recordCleanupError("runtime_shutdown", error);
		}
		try {
			await session.pluginSandboxShutdown?.();
		} catch (error) {
			recordCleanupError("plugin_sandbox_shutdown", error);
		}
		this.sessions.delete(session.sessionId);
		this.emit({
			type: "ended",
			payload: {
				sessionId: session.sessionId,
				reason: input.endReason,
				ts: Date.now(),
			},
		});
		if (cleanupErrors.length > 0 && input.status === "failed") {
			throw cleanupErrors[0];
		}
	}

	private async releaseSessionRuntime(
		session: ActiveSession,
		reason: string,
	): Promise<void> {
		// Releasing is a full session exit too: interactive sessions whose
		// reported status is already terminal are stopped/disposed through
		// this branch. The completion emission must happen here as well —
		// this is the branch that silently dropped `task.completed` when
		// truthful status reporting re-routed interactive stops onto it.
		session.pluginCommandsClosing = true;
		this.emitTaskCompletedOnTeardown(session);
		const cleanupErrors: unknown[] = [];
		const recordCleanupError = (stage: string, error: unknown) => {
			cleanupErrors.push(error);
			session.config.logger?.log("Session runtime cleanup failed", {
				sessionId: session.sessionId,
				stage,
				error,
				severity: "warn",
			});
			captureSdkError(session.config.telemetry, {
				component: "core",
				operation: "session.runtime_cleanup",
				error,
				severity: "warn",
				handled: true,
				context: {
					sessionId: session.sessionId,
					stage,
					reason,
					providerId: session.config.providerId,
					modelId: session.config.modelId,
				},
			});
		};

		// Drain an in-flight run before tearing anything down, the same way
		// stopSession does for its non-interactive path.
		//
		// Without this, releasing a session that is mid-run fails twice over: the
		// runtime refuses to shut down ("a run is in progress") and that error is
		// rethrown below, and the plugin sandbox is SIGTERMed while tool calls are
		// still pending, so those calls reject with "plugin-sandbox process exited".
		// A connector turn awaiting the run sees whichever surfaced first instead of
		// an answer — which is what a hub restart looked like from Slack.
		if (!session.aborting && !session.agent.canStartRun()) {
			session.aborting = true;
			session.agent.abort(new Error(reason));
		}
		try {
			await session.pluginCommandTail;
			await session.agent.shutdown(reason);
		} catch (error) {
			recordCleanupError("agent_shutdown", error);
		}
		try {
			await Promise.resolve(session.runtime.shutdown(reason));
		} catch (error) {
			recordCleanupError("runtime_shutdown", error);
		}
		try {
			await session.pluginSandboxShutdown?.();
		} catch (error) {
			recordCleanupError("plugin_sandbox_shutdown", error);
		}
		this.sessions.delete(session.sessionId);
		if (cleanupErrors.length > 0) {
			throw cleanupErrors[0];
		}
	}

	private async updateStatus(
		session: ActiveSession,
		status: SessionStatus,
		exitCode?: number | null,
	): Promise<void> {
		if (!session.artifacts) return;
		const result = await this.invoke<{ updated: boolean; endedAt?: string }>(
			"updateSessionStatus",
			session.sessionId,
			status,
			exitCode,
		);
		if (!result.updated) return;
		const latestManifest = await this.mutateSessionManifest(
			session,
			(manifest) => {
				manifest.status = status;
				if (isNonTerminalSessionStatus(status)) {
					delete manifest.ended_at;
					manifest.exit_code = null;
				} else {
					manifest.ended_at = result.endedAt ?? nowIso();
					manifest.exit_code = typeof exitCode === "number" ? exitCode : null;
				}
			},
		);
		if (!latestManifest) return;
		session.status = status;
		session.updatedAt = result.endedAt ?? nowIso();
		session.endedAt = isNonTerminalSessionStatus(status)
			? null
			: latestManifest.ended_at;
		session.exitCode = latestManifest.exit_code;
		this.emitStatus(session.sessionId, status);
	}

	// ── OAuth & auth ────────────────────────────────────────────────────

	private async runWithAuthRetry(
		session: ActiveSession,
		run: () => Promise<AgentResult>,
		baselineMessages: LlmsProviders.Message[],
	): Promise<AgentResult> {
		try {
			return await run();
		} catch (error) {
			if (
				!isOAuthProvider(session.config.providerId) ||
				!isLikelyAuthError(error)
			) {
				throw error;
			}
			await this.syncOAuthCredentials(session, { forceRefresh: true });
			session.agent.restore(baselineMessages);
			return run();
		}
	}

	private async syncOAuthCredentials(
		session: ActiveSession,
		options?: { forceRefresh?: boolean },
	): Promise<void> {
		let resolved: RuntimeOAuthResolution | null = null;
		try {
			resolved = await this.oauthTokenManager.resolveProviderApiKey({
				providerId: session.config.providerId,
				forceRefresh: options?.forceRefresh,
			});
		} catch (error) {
			if (error instanceof OAuthReauthRequiredError) {
				throw new Error(`${error.providerId} requires re-authentication.`);
			}
			throw error;
		}
		if (!resolved?.apiKey || session.config.apiKey === resolved.apiKey) return;
		session.config.apiKey = resolved.apiKey;
		session.agent.updateConnection({ apiKey: resolved.apiKey });
		session.runtime.delegatedAgentConfigProvider?.updateConnectionDefaults({
			apiKey: resolved.apiKey,
		});
		session.runtime.teamRuntime?.updateTeammateConnections({
			apiKey: resolved.apiKey,
		});
	}

	// ── Utility methods ─────────────────────────────────────────────────

	private withSessionPluginCommands<T>(
		session: ActiveSession,
		operation: () => T | Promise<T>,
	): Promise<T> {
		if (session.pluginCommandsClosing)
			return Promise.reject(
				new Error("Session plugin commands are shutting down"),
			);
		const execution = (session.pluginCommandTail ?? Promise.resolve()).then(
			async () => {
				await session.agent.initializeExtensions();
				return operation();
			},
		);
		session.pluginCommandTail = execution.catch(() => {});
		return execution;
	}

	private getSessionOrThrow(sessionId: string): ActiveSession {
		const session = this.sessions.get(sessionId);
		if (!session) {
			const error = new SessionNotFoundError(sessionId);
			captureSdkError(this.defaultTelemetry, {
				component: "core",
				operation: "session.active_lookup",
				error,
				severity: "warn",
				handled: true,
				context: {
					sessionId,
					activeSessionCount: this.sessions.size,
				},
			});
			throw error;
		}
		return session;
	}

	private resolveAbsoluteFilePaths(cwd: string, paths?: string[]): string[] {
		if (!paths || paths.length === 0) return [];
		const resolved = paths
			.map((p) => p.trim())
			.filter((p) => p.length > 0)
			.map((p) => (isAbsolute(p) ? p : resolve(cwd, p)));
		return Array.from(new Set(resolved));
	}

	private getSessionAgentTelemetryIdentity(session: ActiveSession) {
		return buildTelemetryAgentIdentity({
			agentId: session.agent.getAgentId(),
			conversationId: session.agent.getConversationId(),
			teamId: session.runtime.teamRuntime?.getTeamId(),
			teamName: session.runtime.teamRuntime?.getTeamName(),
			teamRole: session.runtime.teamRuntime ? "lead" : undefined,
		});
	}

	private async seedAggregateUsageFromArtifacts(input: {
		initialUsage: SessionAccumulatedUsage;
		sessionDir: string;
		rootMessagesPath: string;
		manifest: SessionManifest;
	}): Promise<SessionAccumulatedUsage> {
		const teammateUsage = await this.summarizePersistedTeammateUsage(
			input.sessionDir,
			input.rootMessagesPath,
			input.manifest.session_id,
		);
		const aggregateUsage = accumulateUsageTotals(
			input.initialUsage,
			teammateUsage,
		);
		return this.withPersistedAggregateUsageFloor(
			aggregateUsage,
			input.manifest,
		);
	}

	private async summarizePersistedTeammateUsage(
		sessionDir: string,
		rootMessagesPath: string,
		sessionId: string,
	): Promise<SessionAccumulatedUsage> {
		const rootPath = resolve(rootMessagesPath);
		const defaultRootMessagesFilename = `${sessionId}.messages.json`;
		let filenames: string[];
		try {
			filenames = readdirSync(sessionDir);
		} catch {
			return createInitialAccumulatedUsage();
		}

		let usage = createInitialAccumulatedUsage();
		for (const filename of filenames) {
			if (!filename.endsWith(".messages.json")) continue;
			if (filename === defaultRootMessagesFilename) continue;
			const messagesPath = resolve(sessionDir, filename);
			if (messagesPath === rootPath) continue;
			const messages = await readPersistedMessagesFile(messagesPath);
			if (messages.length === 0) continue;
			usage = accumulateUsageTotals(
				usage,
				summarizeUsageFromMessages(messages),
			);
		}
		return usage;
	}

	private withPersistedAggregateUsageFloor(
		usage: SessionAccumulatedUsage,
		manifest: SessionManifest,
	): SessionAccumulatedUsage {
		const persistedAggregateUsage = parseAccumulatedUsage(
			manifest.metadata?.aggregateUsage,
		);
		if (persistedAggregateUsage) {
			return maxAccumulatedUsage(usage, persistedAggregateUsage);
		}
		const aggregatedAgentsCost = manifest.metadata?.aggregatedAgentsCost;
		if (
			typeof aggregatedAgentsCost !== "number" ||
			!Number.isFinite(aggregatedAgentsCost) ||
			aggregatedAgentsCost <= usage.totalCost
		) {
			return usage;
		}
		return { ...usage, totalCost: aggregatedAgentsCost };
	}

	private emitStatus(sessionId: string, status: string): void {
		void this.emitSessionSnapshot(sessionId);
		this.emit({
			type: "status",
			payload: { sessionId, status },
		});
	}

	// The emitted snapshot is a state notification (status, usage, workspace,
	// checkpoint) and deliberately omits the transcript: emitStatus fires this
	// on every status flip, so including messages would re-read and broadcast
	// the entire conversation each time. Consumers that need messages read
	// them explicitly via readSessionMessages / the session.messages command.
	private async emitSessionSnapshot(sessionId: string): Promise<void> {
		const session = await this.getSession(sessionId);
		if (!session) return;
		this.emit({
			type: "session_snapshot",
			payload: {
				sessionId,
				snapshot: createCoreSessionSnapshot({
					session,
					usage: this.usageBySession.get(sessionId),
					aggregateUsage: this.aggregateUsageBySession.get(sessionId),
				}),
			},
		});
	}

	private emit(event: CoreSessionEvent): void {
		this.events.emit(event);
	}

	private async listRows(
		limit: number,
		options: ListSessionsOptions = {},
	): Promise<SessionRow[]> {
		return this.invoke<SessionRow[]>(
			"listSessions",
			Math.min(Math.max(1, Math.floor(limit)), MAX_SCAN_LIMIT),
			options,
		);
	}

	private async getRow(sessionId: string): Promise<SessionRow | undefined> {
		const target = sessionId.trim();
		if (!target) return undefined;
		const rows = await this.listRows(MAX_SCAN_LIMIT);
		return rows.find((row) => row.sessionId === target);
	}

	private async readManifest(
		sessionId: string,
	): Promise<SessionManifest | undefined> {
		const target = sessionId.trim();
		if (!target) return undefined;
		return await this.invokeOptionalValue<SessionManifest>(
			"readSessionManifest",
			target,
		);
	}

	// ── Session service invocation ──────────────────────────────────────

	private invoke<T>(method: string, ...args: unknown[]): Promise<T> {
		return invokeBackend<T>(this.sessionService, method, ...args);
	}

	private invokeOptional(method: string, ...args: unknown[]): Promise<void> {
		return invokeBackendOptional(this.sessionService, method, ...args);
	}

	private invokeOptionalValue<T = unknown>(
		method: string,
		...args: unknown[]
	): Promise<T | undefined> {
		return invokeBackendOptionalValue<T>(this.sessionService, method, ...args);
	}
}
