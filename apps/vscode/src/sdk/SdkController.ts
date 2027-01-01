// Replaces classic src/core/controller/index.ts (see origin/main)
//
// The SDK-backed Controller. It provides the same interface as the classic
// Controller but delegates session lifecycle (initTask, askResponse,
// cancelTask, …) to the Cline SDK (@cline/core) and bridges SDK events to
// the webview's gRPC streams.

import { randomUUID } from "node:crypto"
import * as fs from "node:fs/promises"
import * as path from "node:path"
import {
	buildPathAuthorityEvidence,
	type CommandDecision,
	type CommandHostAuthorization,
	type CompareCheckpointResult,
	createRestoredCheckpointMetadata,
	createUserInstructionConfigService,
	ensureChatWorkspace,
	findCheckpointForRun,
	getProviderAuthStorageId,
	loadRulesForSystemPromptFromRecords,
	normalizeRunCommandsInput,
	type PreparedRemoteConfigCoreIntegration,
	type RuleConfig,
	readSessionCheckpointHistory,
	resolveDefaultMcpSettingsPath,
	type SandboxMode,
	type SessionHistoryRecord,
	setTelemetryOptOutGlobally,
	type UserInstructionConfigService,
	type WorkspacePathAuthorityEvidence,
} from "@cline/core"
import { loadCloudModels } from "@cline/core/cloud"
// ACT-CLINEMM-AAR-01-C1-EXACT-PARSED-OPERAND-AUTHORITY-BINDING-AND-
// REFORMULATION-FRICTION-REDUCTION-01: internal-only host evidence producer
// handoff (unlocks NO new public `@cline/core` API).
import { buildStructuredLiteralOperandEvidence } from "@cline/core/internal/command-risk-internal"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import type { ProviderConfig } from "@cline/llms"
import type { CommandExecutionPlan } from "@cline/shared"
import {
	type ExecutionStagnationDecisionSnapshot,
	formatDisplayUserInput,
	type RemoteConfig,
	type RemoteConfigBundle,
} from "@cline/shared"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import type { ApiConfiguration } from "@shared/api"
import type { ChatContent } from "@shared/ChatContent"
import { CLINE_ACCOUNT_AUTH_ERROR_MESSAGE } from "@shared/ClineAccount"
// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the host-side
// cache telemetry projection that feeds the TaskHeader's Cache section.
import { type CacheTelemetryProjection, projectCacheTelemetry } from "@shared/cacheTelemetryProjection"
import { CLOUD_CREATION_UNCONFIRMED_ERROR_CODE, CLOUD_SESSION_MODE, isCloudSessionId } from "@shared/cloud/cloud-sessions"
// ACT-CLINEMM-TEL-04 (W1): the coordinator instance that owns the
// CURRENT execution, so a live identity speaks the same vocabulary as
// the completion-incident records the resolver later reads back.
import { getCompletionIncidentCoordinatorInstanceId } from "@shared/completion-incident-flight-recorder"
import { mentionRegexGlobal } from "@shared/context-mentions"
import type {
	ClineApiReqInfo,
	ClineMessage,
	ClineTerminalTaskTiming,
	ExtensionState,
	MycTelemetrySummary,
	RuntimeErrorIncident,
	TurnPhase,
} from "@shared/ExtensionMessage"
import type { HistoryItem, TaskDurationPersistence } from "@shared/HistoryItem"
import {
	disablePostTerminalAuthorityDiagnostic,
	enablePostTerminalAuthorityDiagnostic,
	isPostTerminalAuthorityDiagnosticEnabled,
	recordPostTerminalAuthoritySnapshot,
} from "@shared/post-terminal-authority-diagnostic"
import type { SessionLearnEnvelopePreview } from "@shared/proto/cline/state"
import { DeleteAllTaskHistoryCount, type GetTaskHistoryRequest, TaskHistoryArray, TaskResponse } from "@shared/proto/cline/task"
import type { Settings } from "@shared/storage/state-keys"
import { resolveActiveTemporaryExternalCanonicalRootsFromBackingFile } from "@shared/storage/temporaryExternalPathAuthorities"
import type { Mode } from "@shared/storage/types"
import type { TelemetrySetting } from "@shared/TelemetrySetting"
import type { ClineAskResponse, ClineCheckpointRestore } from "@shared/WebviewMessage"
import { ClineEnv } from "@/config"
import { parseMentions } from "@/core/mentions"
import { ensureMcpServersDirectoryExists } from "@/core/storage/disk"
import { clearSdkRemoteConfig, refreshSdkRemoteConfig } from "@/core/storage/remote-config/sdk-refresh"
import { StateManager } from "@/core/storage/StateManager"
import { WorkspaceRootManager } from "@/core/workspace/WorkspaceRootManager"
import { HostProvider } from "@/hosts/host-provider"
import { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"
import { ExtensionRegistryInfo } from "@/registry"
import type {
	ControlSeamCancelAuthorityOutcome,
	ControlSeamFeedbackAuthorityOutcome,
} from "@/sdk/control-seam/control-seam-authority"
import { ControlSeamEventBuffer, projectControlSeamBufferedEvent } from "@/sdk/control-seam/control-seam-event-buffer"
import { CONTROL_SEAM_MAX_EVENT_TEXT_LENGTH } from "@/sdk/control-seam/control-seam-protocol"
import { ControlSeamRuntime, createControlSeamAuthority } from "@/sdk/control-seam/control-seam-runtime"
import { ControlSeamServer } from "@/sdk/control-seam/control-seam-server"
import {
	attachPublishedTaskStateIdentity,
	PublishedTaskStateStore,
	readPublishedTaskStateIdentity,
} from "@/sdk/published-task-state"
import { OcaAuthService } from "@/services/auth/oca/OcaAuthService"
import { UrlContentFetcher } from "@/services/browser/UrlContentFetcher"
import { CloudSessionsService } from "@/services/cloud/CloudSessionsService"
import { isCloudSessionsFeatureAvailable, isCloudSessionsFeatureEnabled } from "@/services/cloud/cloudSessionsFeature"
import { ClineError } from "@/services/error/ClineError"
import { McpHub } from "@/services/mcp/McpHub"
import { telemetryService } from "@/services/telemetry"
import type { ClineExtensionContext } from "@/shared/cline"
import {
	disableHostOwnershipDiagnostic,
	enableHostOwnershipDiagnostic,
	isHostOwnershipDiagnosticEnabled,
} from "@/shared/host-ownership-diagnostic"
import { toLegacyApiProvider } from "@/shared/model-catalog/provider-helpers"
import { fetch } from "@/shared/net"
import { ShowMessageRequest, ShowMessageType } from "@/shared/proto/host/window"
import { Logger } from "@/shared/services/Logger"
import { resolveDataDirFromEnv } from "@/shared/storage/storage-context"
import { isClineManagedProvider } from "@/shared/utils/cline"
import { arePathsEqual, getDesktopDir } from "@/utils/path"
import { ClineAccountService } from "./account-service"
import { buildActivityPublicationV1Record } from "./activity-publication-v1"
import {
	composeLearnAdmission,
	computeLearnEnvelopeIdentity,
	digestLearnSubject,
	type LearnAdmissionProvider,
	type LearnEnvelopeResolution,
	LearnOccurrenceRegistry,
	summarizeLearnEnvelopeScope,
} from "./alm01c1.learn-admission"
import { recordApprovalLearningOccurrence } from "./alm01c1.learning-telemetry"
import { classifyLearnParserCategory } from "./alm03.learn-decision"
import { composeLearnAdmissionViaElm } from "./alm03c2.learn-decision-cutover"
import {
	type LearnGoverningDecision,
	type LearnObservedOutcome,
	type LearnParserCategoryToken,
	projectSafeHostModeToken,
	projectSafeSourceToken,
	recordLearnCorpusObservation,
} from "./alm04.learn-corpus-telemetry"
import { isBoundApprovalDecisionResponse } from "./approval-request-identity"
import { AuthService, LogoutReason } from "./auth-service"
// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01): the
// automatic, incident-scoped capture manager. The controller uses it
// to preserve the reconciliation publication boundary.
import {
	captureAutomaticIncident,
	getAutomaticIncidentExtensionHostInstanceId,
	getAutomaticIncidentForOwnerJob,
	getAutomaticIncidents,
} from "./automatic-incident-capture"
import { persistAutomaticIncident } from "./automatic-incident-persistence"
// ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01 (CLCR01): the
// containment-ledger capture seam. Records WHY the controller
// retained a `containment_failed` terminal projection and WHICH
// owner session it was filed under, so the C10 blocker can be joined
// back to the manager's per-job root-cause record.
import {
	captureBackgroundJobLivenessAuthorityRecord,
	captureTerminalObservationPublication,
	terminalObservationActiveOwnerView,
} from "./background-job-liveness-authority"
import {
	admitDeliveredTerminalFacts,
	BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX,
	BackgroundNotifyCoordinator,
	type DeliveredTerminalFact,
	formatCompletionContinuationPromptWithFacts,
	recordTerminalReceiptFromLifecycle,
} from "./background-notify-coordinator"
// ACT-CLINEMM-P0-BLOCKED-RECOVERY-PUBLICATION-AND-UI-AUTHORITY01 — BRPU01
import { projectBlockedRecovery } from "./blocked-recovery-projection"
import { BUILTIN_SLASH_COMMANDS } from "./builtin-slash-commands"
import { CanonicalRuntimeShadowSubscription } from "./canonical-event-subscription"
import { type ActiveSession, buildStartSessionInput, createHistoryItemFromSession } from "./cline-session-factory"
import type { CommandJobLifecycleEvent, CommandJobState } from "./command-job-manager"
import * as ElmAuthorityModule from "./completion-authority-elm-authority-runtime"
import {
	type CompletionContinuationControlElmKernelInvoke,
	pickContinuationDirectiveForPublication,
} from "./completion-continuation-control-elm"
import {
	recordActiveSessionMissing,
	recordCallbackEntered,
	recordDelivered,
	recordNoHeldJobIds,
	recordSdkHostSendEntered,
	recordSendThrew,
	recordSessionIdMismatch,
} from "./completion-continuation-delivery-runtime"
import { checkpointCompletionIncidentCapsules } from "./completion-incident-checkpoint-runtime"
import { captureContinuationCardinalityAuthorityRecord } from "./continuation-cardinality-authority"
import { setAgentTurnDoneSemanticTrigger } from "./continuation-cardinality-authority.runtime-capture"
import {
	applyTurnStateWriterProvenanceDiagnosticProfile,
	composeEffectiveDiagnosticKnobs,
	resolveEffectiveDiagnosticKnobs,
} from "./dogfood-diagnostic-profile"
// TANC-01-C1-A2 TERMINAL CLEANUP: the committed-observation SUPPRESSION lever
// is resolved through the INCUMBENT dogfood feature profile — no second
// configuration framework and no per-call environment read.
import {
	resolveCommittedObservationCoalescenceEnabled,
	resolveSkillExposureObservationEnabled,
} from "./dogfood-feature-activation"
import { isDogfoodRuntime } from "./dogfood-runtime-profile"
import { filesystemPermissionObservationRuntime } from "./filesystem-permission-observation-runtime"
import { captureFromActiveSession as captureHostOwnershipFactsAtStatePost } from "./host-ownership-capture"
import { isHostOwnershipDiagnosticWorkspaceEnabled } from "./host-ownership-diagnostic-runtime"
import { MessageTranslatorState, reshapeErrorForWebview } from "./message-translator"
import { isModelBehaviorTraceEnabled } from "./model-behavior-trace-runtime"
import { createProviderCatalog, toSdkProviderConfig } from "./model-catalog/catalog"
import type { Disposable, ProviderCatalog, ProviderConfigChange, ProviderConfigStore } from "./model-catalog/contracts"
import { parseProviderId } from "./model-catalog/provider-id"
import { createProviderConfigStore } from "./model-catalog/store"
import { recordMycEvaluation, recordMycEvaluationMcpCompletion } from "./myc-evaluation-recorder"
import { getMycPrimeResult, resolveMycServerName, runMycPrimeOnSessionStart } from "./myc-prime-automation"
import { observeMcpToolCompletion, observeMycPrimeResult } from "./myc-task-observation"
import { buildExtensionSnapshotFromState } from "./post-terminal-authority-diagnostic-builder"
import { isPostTerminalAuthorityDiagnosticEffectivelyEnabled } from "./post-terminal-authority-diagnostic-runtime"
import type { ModelProfile } from "./profile-store/contracts"
import { createProductionModelProfilesOwner, type ModelProfilesOwnerDeps } from "./profile-store/owner"
import {
	PROVIDER_FAILURE_ERROR_TYPE,
	PROVIDER_FAILURE_PHASE,
	type ProviderFailureTelemetry,
	ProviderFailureTelemetryTurnGate,
} from "./provider-failure-telemetry"
import { RemoteConfigRefreshCoordinator } from "./remote-config-refresh-coordinator"
import {
	defaultSandboxBackendResolver,
	resolveActiveWorkspaceRootsForSandbox,
	resolveExperimentalSandboxMode,
	resolveSafeYoloCapabilityFromState,
} from "./sandbox-policy"
import {
	findVisibleCheckpointUserMessageByRun,
	getCheckpointRunCountForMessage,
	isVisibleCheckpointUserMessage,
} from "./sdk-checkpoints"
import { type CloudTaskInput, SdkCloudSessionCoordinator } from "./sdk-cloud-session-coordinator"
import { SdkCloudTaskTarget } from "./sdk-cloud-task-target"
import { SdkCompactionCoordinator } from "./sdk-compaction-coordinator"
import { SdkDiffEditCoordinator } from "./sdk-diff-edit-coordinator"
import { SdkFollowupCoordinator } from "./sdk-followup-coordinator"
import { SdkForegroundCommandCoordinator } from "./sdk-foreground-command-coordinator"
import { SdkInteractionCoordinator } from "./sdk-interaction-coordinator"
import { SdkMcpCoordinator } from "./sdk-mcp-coordinator"
import { SdkMessageCoordinator, type SessionEventListener } from "./sdk-message-coordinator"
import { SdkModeCoordinator } from "./sdk-mode-coordinator"
import { SdkProviderChangeCoordinator } from "./sdk-provider-change-coordinator"
import { SdkSessionAutoApprovalCoordinator } from "./sdk-session-auto-approval-coordinator"
import { SdkSessionConfigBuilder } from "./sdk-session-config-builder"
import { SdkSessionConfigChangeCoordinator } from "./sdk-session-config-change-coordinator"
import { SdkSessionEventCoordinator } from "./sdk-session-event-coordinator"
import { SdkSessionHistoryLoader } from "./sdk-session-history-loader"
import { SdkSessionLifecycle } from "./sdk-session-lifecycle"
import { SdkSessionRebuildScheduler } from "./sdk-session-rebuild-scheduler"
import { SdkTaskControlCoordinator } from "./sdk-task-control-coordinator"
import { SdkTaskHistory, sessionHistoryRecordToHistoryItem } from "./sdk-task-history"
import { SdkTaskStartCoordinator } from "./sdk-task-start-coordinator"
import { createVscodeSdkTelemetryHandle, type VscodeSdkTelemetryHandle } from "./sdk-telemetry"
import { SdkTerminalExecutionModeCoordinator } from "./sdk-terminal-execution-mode-coordinator"
import {
	applySeatbeltAuthorityEnvelope,
	evaluateCancelCommandToolApproval,
	evaluateCommandToolApprovalWithPlan,
	getCommandHostAuthorization,
	isCommandTool,
	isToolAutoApproved,
} from "./sdk-tool-policies"
import {
	extractSdkUserText,
	findSdkUserMessageIndexByOrdinal,
	getSdkCheckpointRunCountForMessageIndex,
	isSyntheticSdkUserMessage,
	type SdkUserMessage,
} from "./sdk-user-message-mapping"
import {
	isAllAuthorityOverride,
	isLearnConsentSelected,
	resolveEffectiveAutoApproval,
	resolveSessionHostAuthorization,
	type SessionAutoApprovalOverride,
	SessionAutoApprovalStore,
	stripRequiresApproval,
} from "./session-auto-approval"
import { readCurrentMessages } from "./session-host"
import { SessionListingCallerClass, withListSessionsCaller } from "./session-listing-diagnostic-runtime"
// ACT-CLINEMM-MPS-04-C3 (I4C): the host-owned TRUSTED USER-EXPANSION route
// observation for the active session.
import { beginUserExpansionSkillExposureObservation } from "./skill-exposure-report"
import { buildDisabledWorkflowNames, expandSlashCommands, nextUserExpansionOccurrenceId } from "./slash-command-expansion"
import { StatePostDebouncer } from "./state-post-debouncer"
import { pickTaskHeaderPresentationForPublication } from "./task-header-elm-authority"
import { captureTaskHeaderSelectorInput } from "./task-header-selector-input-capture"
import { TaskOperationFence } from "./task-operation-fence"
import { createTaskProxy, type TaskProxy } from "./task-proxy"
import {
	applyOperatorReviewBoundaryAction,
	type TaskResourceScopeReviewProjection,
	TaskResourceScopeReviewStore,
} from "./task-resource-scope-review"
import {
	createCanonicalRestorePhaseCallback,
	selectTaskShadowArbiterSnapshot,
	selectThinkingPresentation,
} from "./task-state-shadow-arbiter-mapper"
import {
	emitHostRecovery,
	emitSameTaskContinued,
	emitTaskCancelled,
	emitTaskRequested,
	emitTaskReset,
} from "./task-state-shadow-host-msgs"
import {
	createTaskShadowHostWiring,
	type TaskShadowHostWiring,
	type TaskShadowHostWiringWithSink,
} from "./task-state-shadow-host-wiring"
import type { ArbiterSnapshot } from "./task-state-shadow-recorder"
import { TaskTelemetryTracker } from "./task-telemetry-tracker"
import {
	setOutstandingTerminalObservationProvider,
	setTaskWorkLedgerSessionEpochResolver,
	taskWorkLedgerProgressForSession,
} from "./task-work-ledger/session-host"
import type { TWLTaskApplicabilityRequest } from "./task-work-ledger/task-applicability-intent"
import { captureTerminalTaskTimingForTracker } from "./task-work-ledger/terminal-task-timing"
import { syncTelemetrySettingFromSharedGlobalSettings } from "./telemetry-settings-sync"
// ACT-CLINEMM-TDI-01-C3 (R-C2-01): the OPERATOR-OWNED trusted toolchain
// configuration origin. The composition root reads it and forwards the
// resulting selection to the shared lifecycle, so the LIVE primary-session
// host's CommandJobManager receives the configured binding instead of an
// ambient lookup (C1 delivered the wire; nothing supplied the value).
import { resolveTrustedToolchainSelectionForHost } from "./trusted-toolchain-configuration"
import { resolvePauseCauseForWriter } from "./turn-abort-origin"
import { TurnStateTracker } from "./turn-state-tracker"
import { emitV2Capture, resolveCapturePathForProfileEffective } from "./v2-capture"
import { createWorkspaceFileReadExecutor } from "./vscode-file-read-executor"
import { VscodeSessionHost } from "./vscode-session-host"
import type { VscodeTerminalExecutionMode } from "./vscode-terminal-execution-mode"
import { installRuntimeWTraceObserverForClineMM } from "./w-carrier-runtime-trace-bridge"
// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
// (twenty-seventh-pass): optional Q1..Q4 W-carrier trace observer.
// The enablement decision is made by the central dogfood
// diagnostic profile resolver at extension activation
// (apps/vscode/src/sdk/dogfood-diagnostic-profile.ts); this
// site reads ONLY the activation-frozen module seam.
// Default OFF. See apps/vscode/src/sdk/w-carrier-trace-runtime.ts.
import {
	isWCarrierTraceEnabled as _isWCarrierTraceEnabledModule,
	recordWCarrierTrace,
	type WCarrierTraceContext,
} from "./w-carrier-trace-runtime"
import { WebviewGrpcBridge } from "./webview-grpc-bridge"
import { WorkingContextHostCapture } from "./working-context-host-capture"
import { resolveWorkspaceManagerPaths, resolveWorkspaceRootPath } from "./workspace-root"

/**
 * Log a stub warning and return undefined.
 */
function _stubWarn(name: string): void {
	Logger.warn(`[SdkController] STUB: ${name} not yet implemented`)
}

function metadataNumber(metadata: SessionHistoryRecord["metadata"] | undefined, key: string): number | undefined {
	const value = metadata?.[key]
	return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function usesClineAccountAuth(providerId: string): boolean {
	return getProviderAuthStorageId(providerId) === "cline"
}

function metadataBoolean(metadata: SessionHistoryRecord["metadata"] | undefined, key: string): boolean | undefined {
	const value = metadata?.[key]
	return typeof value === "boolean" ? value : undefined
}

function metadataString(metadata: SessionHistoryRecord["metadata"] | undefined, key: string): string | undefined {
	const value = metadata?.[key]
	return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined
}

function dateStringToTimestamp(value: string | null | undefined): number {
	if (!value) {
		return 0
	}
	const timestamp = Date.parse(value)
	return Number.isFinite(timestamp) ? timestamp : 0
}

/**
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W3):
 * the CAPTURE ORDER is the checkpoint freshness authority.
 *
 * The ACCUMULATED TOTALS are NOT an ordering token. A lifecycle change
 * that does not accrue any measurable time — an `active` -> `terminal`
 * transition, a `complete` -> `partial` coverage downgrade, or a
 * waiting-reason transition — produces an EQUAL total, so a totals
 * comparison silently DROPS a legitimate newer checkpoint.
 *
 * The capture order is the authority that actually orders the
 * observations: it is minted at the moment the projection is READ, so
 * it orders the checkpoints in the order the host observed them. It
 * reuses the EXISTING `MessageIdMinter.nextSeq()` counter — no parallel
 * counter is introduced.
 *
 * A checkpoint whose capture order is NOT strictly newer than the order
 * of the last DURABLY written checkpoint is an out-of-order or duplicate
 * observation and MUST NOT replace the newer accounting already on disk.
 */
function isDurationCaptureNewerThan(candidateSeq: number, writtenSeq: number): boolean {
	return candidateSeq > writtenSeq
}

/**
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (CORRECTION-01 / W3):
 * the BOUNDED CAPACITY of the last-written capture-order map.
 *
 * The map holds one NUMBER per task that has a durably written
 * accounting checkpoint. Without a bound it accumulates one entry per
 * task that EVER persisted — a retired task identity is never
 * re-activated, so nothing would ever remove it.
 *
 * The capacity is deliberately generous: it is a safety bound, not a
 * tuning knob. Every task that is currently active, and every task whose
 * write is still in flight, is retained regardless of the capacity (see
 * `evictRetiredDurationCaptureGenerations`).
 */
const DURATION_WRITTEN_SEQ_CAPACITY = 64

function historyItemToTaskResponse(item: HistoryItem): TaskResponse {
	return TaskResponse.create({
		id: item.id,
		task: formatDisplayUserInput(item.task),
		ts: item.ts,
		isFavorited: item.isFavorited ?? false,
		size: item.size ?? 0,
		totalCost: item.totalCost ?? 0,
		tokensIn: item.tokensIn ?? 0,
		tokensOut: item.tokensOut ?? 0,
		cacheWrites: item.cacheWrites ?? 0,
		cacheReads: item.cacheReads ?? 0,
		isLegacy: item.isLegacy ?? false,
	})
}

/**
 * A task start that failed before it had a session, kept so the footer's
 * Retry (or a prompt typed into the composer) can run it again: a local start
 * refused with "Sign in to Cline", or a cloud start whose sandbox never came
 * up. `task` is the task view that shows the error.
 */
interface StartRetry {
	task: TaskProxy
	prompt: string
	images?: string[]
	/** Set for a cloud start; the retry runs on the same repository and branch. */
	cloudTarget?: CloudTarget
	/**
	 * The error was shown on a task that already had a conversation, such as
	 * a failed edit or checkpoint restore, rather than on a new task that
	 * failed before its session was created.
	 */
	hasConversation: boolean
}

/** Where a cloud task runs; the composer submits it and a retry reuses it. */
interface CloudTarget {
	repoUrl: string
	branch?: string
}

// ---------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------

/**
 * Trusted parser helper capability (module-level singleton).
 *
 * ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-BINARY-SHIPPING01
 * (CORRECTION02 Phase 2): the VSCode host adapter invokes this
 * capability ONCE per approval request, captures the result (or `null`
 * on any failure), and threads it into the pure policy evaluator. The
 * helper is the ONLY sanctioned path to a `ParsedShell`.
 *
 * ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-BINARY-SHIPPING01
 * Phase 3: production wires the helper with `consumerRoot` set to
 * the VSCode extension's install dir (`<extension-root>/bin/`).
 * The extension ships a mirror of the parser-helper binaries at
 * `bin/parser-helper/<platform>/` (populated by
 * `scripts/sync-parser-helper.mjs` at build time). The SDK's
 * `defaultParserHelperLocator` checks the consumer mirror first
 * (so the dev-time workspace symlink layout works) and falls back
 * to the SDK package root (so the npm-published `@cline/core`
 * layout works).
 *
 * Tests can override via `setSdkControllerParserHelper(helper)` to
 * inject a fake. The default value is the production singleton.
 */
let sdkControllerParserHelper: MvdanShHelper | null = null

/**
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W3) — THE EDITOR'S OWN WORKSPACE TRUST
 * DECISION, read for the session-start composition.
 *
 * This is NOT a new trust authority. `vscode.workspace.isTrusted` is the fact the
 * editor already governs through Workspace Trust, and the session-start
 * composition needs it to decide whether an operator-authorized verification pack
 * may EXECUTE at all. It is a lazy read, exactly like `resolveExtensionRoot`
 * below, so module-level evaluation does not require the `vscode` module.
 *
 * `undefined` is the honest answer when the fact cannot be observed (the module
 * is unavailable, or the editor does not expose it). The consumer treats
 * `undefined` exactly like an UNTRUSTED workspace: absence of a trust decision
 * never authorizes execution.
 */
export function resolveEditorWorkspaceTrust(): boolean | undefined {
	try {
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const vscode = require("vscode") as typeof import("vscode")
		const trusted = vscode?.workspace?.isTrusted
		return typeof trusted === "boolean" ? trusted : undefined
	} catch {
		return undefined
	}
}

function resolveExtensionRoot(): string | undefined {
	try {
		// Lazy-require `vscode` so module-level evaluation does not
		// throw outside the extension host (e.g. in tests that
		// load this file before `vscode` is activated).
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const vscode = require("vscode") as typeof import("vscode")
		// ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-LIVE-LOCATOR-CORRECTION01:
		// Look up by canonical registry identity (`publisher.name`) so the
		// ClineMM fork (s1onique.clinemm) finds itself under its own ID
		// instead of the upstream "claude-dev" identity. The previous
		// hardcoded literal returned `undefined` for the fork and forced
		// the V1 fallback for every command — V2 stayed dormant even
		// when the helper binary was present.
		const ext = vscode?.extensions?.getExtension?.(ExtensionRegistryInfo.id)
		const resolved = ext?.extensionUri?.fsPath
		// ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-LIVE-CAPTURE01
		// CORRECTION01 — C1 is a PROCESS-SCOPE event (fires once per
		// helper construction, not per request). Explicit scope tag
		// prevents the AsyncLocalStorage request context from being
		// inherited here, which would corrupt per-request correlation.
		emitV2Capture({
			codePoint: "extensionRoot.resolve.v2",
			scope: "process",
			data: {
				resolved: typeof resolved === "string" && resolved.length > 0,
				extensionId: ExtensionRegistryInfo.id,
			},
		})
		return resolved
	} catch {
		// ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-LIVE-CAPTURE01
		// CORRECTION01 — same process-scope semantics on the failure
		// path. Capture failure honestly (best-effort; never throws).
		emitV2Capture({
			codePoint: "extensionRoot.resolve.v2",
			scope: "process",
			data: {
				resolved: false,
				extensionId: ExtensionRegistryInfo.id,
				resolveError: true,
			},
		})
		return undefined
	}
}

function buildProductionHelper(): MvdanShHelper {
	const extensionRoot = resolveExtensionRoot()
	const locator = defaultParserHelperLocator({ consumerRoot: extensionRoot })
	return new MvdanShHelper(locator)
}

export function getSdkControllerParserHelper(): MvdanShHelper {
	if (!sdkControllerParserHelper) {
		sdkControllerParserHelper = buildProductionHelper()
	}
	return sdkControllerParserHelper
}

export function setSdkControllerParserHelper(helper: MvdanShHelper | undefined): void {
	sdkControllerParserHelper = helper ?? buildProductionHelper()
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C2 (W1) — production-owned host-authorization
 * closure.
 *
 * Behavior-preserving extraction of the `resolveHostAuthorization` closure
 * body that the `Controller` constructor registers as
 * `evaluateCommandToolApproval.resolveHostAuthorization`. The controller
 * registers THIS implementation and the AA correspondence witnesses call the
 * same implementation, so the witness exercises the actual production
 * composition instead of a mirrored copy.
 *
 * The composition order is the accepted production order and is preserved
 * byte-for-byte in behavior:
 *
 *   getCommandHostAuthorization(persisted base, canonical path evidence)
 *     -> resolveSessionHostAuthorization(base, override)   (bound task ALL)
 *     -> stripRequiresApproval(toolInput)
 *     -> applySeatbeltAuthorityEnvelope(auth, sandboxMode)
 *
 * Every dependency is injected so the same function can be driven by the
 * extension host (SdkController) and by the correspondence witnesses. No
 * option carries a pre-decided verdict: the closure always runs the real
 * policy pipeline.
 */
/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C3 (W1 R11-1): the pre-override base authority
 * plus a synchronous liveness check for the bound task-scoped ALL override
 * that composed it. Consumed at the decision boundary (after the parser-helper
 * await) so a revocation that wins the ordering cannot be carried into a stale
 * automatic dispatch.
 */
export interface HostAuthorizationRevalidation {
	/** The pre-override base authorization the composition started from. */
	baseHostAuthorization: CommandHostAuthorization
	/** The original (unstripped) tool input the base authority applies to. */
	baseToolInput: unknown
	/**
	 * Synchronous re-read of the bound authority. False when the bound
	 * task-scoped ALL override is no longer the live authority for the SAME
	 * owner (revoked, re-bound to another session, or the active owner moved).
	 */
	isStillValid: () => boolean
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3 (W1 RP-06 residual):
	 * capture a synchronous admission guard bound to the CURRENT bound ALL
	 * authority at the moment the decision is composed. The returned
	 * predicate is true only while the SAME authority remains live (same
	 * owner session, override still "all", and the bound-authority write
	 * generation unchanged). A plain removal AND a loss-then-re-enable
	 * (ABA) both advance the generation and reject the stale decision, so
	 * only a genuinely fresh current-authority decision may admit.
	 */
	captureAdmissionGuard: () => () => boolean
}

/** Result of the production host-authorization resolution closure. */
export interface ResolvedHostAuthorization {
	hostAuthorization: CommandHostAuthorization
	toolInput: unknown
	/** Present only when a task-scoped ALL override was composed. */
	authorityRevalidation?: HostAuthorizationRevalidation
}

export function buildSdkControllerResolveHostAuthorization(options: {
	/** Persisted auto-approval settings source (StateManager in production). */
	getPersistedAutoApprovalSettings: () => AutoApprovalSettings | undefined
	/** Active session id source (the task binding the override is scoped to). */
	getSessionId: () => string | undefined
	/** Bound task-scoped override lookup (pure read). */
	getOverride: (sessionId: string | undefined) => SessionAutoApprovalOverride
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3 (W1): monotonic write
	 * generation of the bound task-scoped authority. Optional so older
	 * test seams keep working; when present it lets the admission guard
	 * reject a stale pre-loss decision after a loss-then-re-enable (ABA).
	 */
	getAuthorityGeneration?: () => number
	/** Fresh-read snapshot of temporary external canonical roots. */
	resolveActiveTemporaryExternalCanonicalRoots: () => ReadonlyArray<string>
	/** Host-produced canonical path authority evidence builder. */
	buildPathAuthorityEvidence: (
		toolInput: unknown,
		temporaryExternalCanonicalRoots: ReadonlyArray<string>,
	) => Promise<WorkspacePathAuthorityEvidence | undefined>
	/** MCP hub threaded to the command host authorization (non-command path). */
	mcpHub: McpHub | undefined
	/** Live experimental sandbox mode source. */
	resolveSandboxMode: () => SandboxMode | undefined
}): (toolName: string, requestInput: unknown) => Promise<ResolvedHostAuthorization> {
	return async (_toolName, requestInput) => {
		const persisted = options.getPersistedAutoApprovalSettings() ?? DEFAULT_AUTO_APPROVAL_SETTINGS
		// SINGLE SNAPSHOT — read the temporary-authority durable state ONCE and
		// thread that exact immutable snapshot into BOTH the evidence builder
		// AND the host authorization below.
		const activeTempRoots = options.resolveActiveTemporaryExternalCanonicalRoots()
		const pathAuthorityEvidence = await options.buildPathAuthorityEvidence(requestInput, activeTempRoots)
		// ACT-CLINEMM-VTK-AA-01-C3-C3-C3 (W1 R11-1): read the active session id
		// and its bound task-scoped override AFTER the async path-authority
		// boundary. Reading them at entry and composing after the await let a
		// revocation through the real host ingress that landed during the await
		// be observed as a stale "all" snapshot and compose ALL authority anyway
		// (frozen model: Compose(base, overrideValid=false) == base =>
		// OrdinaryAsk, AA01_StaleOverrideNoAuthority; AA08_PreDispatchRevokeBlocks).
		const sessionId = options.getSessionId()
		const override = options.getOverride(sessionId)
		const canonicalRoots = pathAuthorityEvidence?.roots
		const canonicalCwd = pathAuthorityEvidence?.cwd ?? undefined
		let hostAuthorization = getCommandHostAuthorization(
			_toolName,
			persisted,
			options.mcpHub,
			{
				workspaceRoots: canonicalRoots,
				cwd: canonicalCwd,
				pathAuthorityEvidence,
				temporaryExternalCanonicalRoots: activeTempRoots,
			},
			requestInput,
		)
		const baseHostAuthorization = hostAuthorization
		let toolInput = requestInput
		if (isAllAuthorityOverride(override)) {
			// Compose over the base auth we just computed; this preserves
			// explicitDenyRules.
			const sessionHostAuth = resolveSessionHostAuthorization(hostAuthorization, override)
			if (sessionHostAuth) {
				hostAuthorization = sessionHostAuth
			}
			toolInput = stripRequiresApproval(requestInput)
			hostAuthorization = applySeatbeltAuthorityEnvelope(hostAuthorization, options.resolveSandboxMode())
			return {
				hostAuthorization,
				toolInput,
				// ACT-CLINEMM-VTK-AA-01-C3-C3-C3 (W1 R11-1): ALL authority was
				// composed from a bound task-scoped override. Expose the base
				// authority plus a synchronous liveness check so the decision
				// boundary can revalidate after ITS await.
				authorityRevalidation: {
					baseHostAuthorization,
					baseToolInput: requestInput,
					isStillValid: () =>
						options.getSessionId() === sessionId && isAllAuthorityOverride(options.getOverride(sessionId)),
					// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3 (W1 RP-06 residual):
					// capture the live bound-ALL authority NOW (at decision
					// composition) and return a synchronous guard the runtime
					// invokes immediately before the executor. A removal or a
					// loss-then-re-enable (ABA) advances the store write
					// generation and the guard reads false.
					captureAdmissionGuard: () => {
						const guardSessionId = options.getSessionId()
						const guardGeneration = options.getAuthorityGeneration?.()
						return () =>
							options.getSessionId() === guardSessionId &&
							isAllAuthorityOverride(options.getOverride(guardSessionId)) &&
							(options.getAuthorityGeneration?.() ?? guardGeneration) === guardGeneration
					},
				},
			}
		}
		return { hostAuthorization, toolInput }
	}
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C2 (W1) — production-owned path-authority evidence
 * builder.
 *
 * Behavior-preserving extraction of `SdkController.buildPathAuthorityEvidence`:
 * resolve the workspace roots, anchor the cwd, and run the canonical
 * `buildPathAuthorityEvidence` producer over the real filesystem. Failures
 * return `undefined` (path authority disabled — the policy layer then fails
 * closed with `host_workspace_realpath_authority`), exactly as production.
 */
export async function buildSdkControllerPathAuthorityEvidence(options: {
	toolInput: unknown
	temporaryExternalCanonicalRoots?: ReadonlyArray<string>
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3 (W0 extraction-timing correction): the
	 * original private builder read `this.lastKnownWorkspaceRoot` AFTER
	 * awaiting the workspace paths / fallback, so the fallback branch (which
	 * mutates the field through `getWorkspaceRoot()`) was observed. Passing a
	 * captured value read at entry changed the evaluation point: a stale
	 * anchor read before the awaits would win over the freshly resolved
	 * fallback root. This is a GETTER evaluated at the original point.
	 */
	getLastKnownWorkspaceRoot?: () => string | undefined
	getWorkspacePaths: () => Promise<ReadonlyArray<string> | undefined>
	getWorkspaceRoot: () => Promise<string>
}): Promise<WorkspacePathAuthorityEvidence | undefined> {
	let workspaceRoots: string[] = []
	try {
		const paths = await options.getWorkspacePaths()
		if (paths && paths.length > 0) {
			// Filter empty paths; realpath on an empty path would resolve to
			// the host's process cwd, which is the wrong authority anchor.
			workspaceRoots = paths.filter((p) => p.trim().length > 0)
		}
	} catch (error) {
		Logger.warn("[SdkController] Failed to get workspace paths for path authority evidence:", error)
	}
	if (workspaceRoots.length === 0) {
		// Fall back to the workspace root so we have at least one anchor.
		const fallback = await options.getWorkspaceRoot()
		workspaceRoots = [fallback]
	}
	// ACT-CLINEMM-VTK-AA-01-C3-C3 (W0): evaluated at the ORIGINAL point — after
	// the workspace paths / fallback awaits — so a fallback `getWorkspaceRoot()`
	// that republishes `lastKnownWorkspaceRoot` is observed exactly as before.
	const cwd = options.getLastKnownWorkspaceRoot?.() ?? workspaceRoots[0]!
	const result = buildPathAuthorityEvidence({
		workspaceRoots,
		cwd,
		command: options.toolInput,
		temporaryExternalCanonicalRoots: options.temporaryExternalCanonicalRoots ?? [],
	})
	if (!result.ok) {
		Logger.warn(
			`[SdkController] buildPathAuthorityEvidence failed (reason=${result.reason}); path authority disabled, policy will ASK path-bearing R0 commands`,
		)
		return undefined
	}
	return result.evidence
}

/**
 * Build the SdkController-owned `evaluateCommandToolApproval` callback.
 *
 * ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-BINARY-SHIPPING01
 * CORRECTION01 (Phase 2 reviewer HALT_PHASE2_PRODUCTION_SEAM_NOT_PROVEN):
 *
 * This is the SAME callback the production `Controller` constructor
 * registers at line ~573. The callback body is identical to what the
 * `Controller` class uses, with the host-owned async boundary +
 * snapshot invariant + try/catch wrapping the helper invocation.
 *
 * Extracted into a named exported function so tests can exercise the
 * ACTUAL callback composition (not a mirrored one) by passing the
 * test's chosen helper, host authorization, and tool input. The
 * production `Controller` constructor calls this with
 * `() => sdkControllerParserHelper`; tests inject a fake via the
 * `setSdkControllerParserHelper` test seam.
 *
 * The function returns `undefined` for non-command tools (the
 * coordinator's standard ToolPolicy path handles them) and a
 * `CommandDecision`-shaped result for command tools.
 */
/**
 * ACT-CLINEMM-ALM-03-C3 (W2b, FP06): read the host-owned Learn SELECTION fact
 * tri-state. `selected`/`off` are conclusions the host actually established;
 * `unknown` means the accessor exists but did not yield a strict boolean (or
 * threw) — it is NOT "conclusively OFF" and must never fall through to an
 * approval card or to the incumbent TS selector.
 */
function readLearnSelectionFact(provider: LearnAdmissionProvider): "selected" | "off" | "unknown" {
	if (provider.isLearnSelected === undefined) return "off"
	let value: unknown
	try {
		value = provider.isLearnSelected()
	} catch {
		return "unknown"
	}
	if (value === true) return "selected"
	if (value === false) return "off"
	return "unknown"
}

export function buildSdkControllerEvaluateCommandToolApproval(options: {
	/**
	 * Resolve the host authorization. Production uses the
	 * session override path. Async so the host can build
	 * realpath evidence (see
	 * ACT-CLINEMM-COMMAND-RISK-R0-WORKSPACE-PATH-AUTHORITY01-CORRECTION01).
	 */
	resolveHostAuthorization: (
		toolName: string,
		requestInput: unknown,
	) => Promise<{
		hostAuthorization: CommandHostAuthorization
		toolInput: unknown
		/**
		 * ACT-CLINEMM-VTK-AA-01-C3-C3-C3 (W1 R11-1): present when a task-scoped
		 * ALL override was composed; revalidated at the decision boundary after
		 * the parser-helper await.
		 */
		authorityRevalidation?: HostAuthorizationRevalidation
	}>
	/** Override the helper. Production uses `() => sdkControllerParserHelper`. */
	getHelper: () => MvdanShHelper
	/**
	 * ACT-CLINEMM-AAR-01-C1: test-controlled dependency for the supplemental
	 * literal-operand evidence builder. Production (and every existing caller)
	 * uses the canonical `buildStructuredLiteralOperandEvidence`. It exists so
	 * the qualification harness can disable ONLY this handoff (ablation) and
	 * observe the pre-repair binding/refusal without touching any assertion or
	 * policy input.
	 */
	buildStructuredOperandEvidence?: typeof buildStructuredLiteralOperandEvidence
	/**
	 * ACT-CLINEMM-ALM-01-C1 (W2): capability-bound Learn admission provider.
	 * Optional — absent ⇒ no Learn intervention is composed and the callback
	 * is byte-identical to its ordinary behavior.
	 */
	learnAdmission?: LearnAdmissionProvider
	/**
	 * ACT-CLINEMM-ALM-04-C2 R1: host-authoritative TASK identity accessor.
	 * Production supplies `() => this.task?.taskId`. It is the trusted scope
	 * for the Learn corpus capture so two tasks inside one session never share
	 * counters/observations. Absent (legacy/test seams) ⇒ no task identity is
	 * attributed (the session-scoped fallback is conserved).
	 */
	getTaskId?: () => string | undefined
	/**
	 * ACT-CLINEMM-ALM-04-C2 R1: host-authoritative activation/mode GENERATION.
	 * Production supplies the live session authority generation. It replaces
	 * the hardcoded `0`, so an ABA (loss-then-re-enable) or a stale activation
	 * is distinguished rather than conflated on one generation.
	 */
	getActivationGeneration?: () => number
	/** Override cancel_command handling. Production uses `evaluateCancelCommandToolApproval`. */
	evaluateCancel?: (
		toolInput: unknown,
		hostAuthorization: CommandHostAuthorization,
	) => {
		approved: boolean
		decision: CommandDecision
	}
}) {
	return async (request: {
		/**
		 * ACT-CLINEMM-SEATBELT-YOLO-APPROVAL-FRICTION-RECON01-CORRECTION01:
		 * Optional sessionId. Production callers (the
		 * `SdkInteractionCoordinator`) pass the full
		 * `ToolApprovalRequest` shape which carries `sessionId`.
		 * Older callers / test seams that only set `toolName` + `input`
		 * continue to work — `sessionId` defaults to undefined and the
		 * `approval.sdk-controller.entry.v2` probe records it as
		 * "no-session". This is purely observational; the absence
		 * does not change approval semantics.
		 */
		sessionId?: string
		/** ACT-CLINEMM-ALM-01-C1 (W2): the occurrence identity carried by the
		 * approval request; used only to key the reserved learning record. */
		toolCallId?: string
		toolName: string
		input: unknown
	}): Promise<
		| {
				approved: boolean
				decision?: CommandDecision
				executionPlan?: CommandExecutionPlan
				// ACT-CLINEMM-COMMAND-SAFETY-REFORMULATION01:
				// The Coordinator's reformulation branch reads
				// `hostAuthorization.mode` to verify the actual
				// evaluated safe-only mode. Optional: the
				// Coordinator's safe-by-default path fires when
				// omitted (no reformulation).
				hostAuthorization?: CommandHostAuthorization
				/**
				 * ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01:
				 * Executor-side Seatbelt obligation. Set from the
				 * canonical policy chain
				 * (`evaluateCommandToolApprovalWithPlan`). The runtime
				 * stamps this into
				 * `AgentToolContext.mandatorySeatbeltExecution`; the
				 * executor (`CommandJobManager.start`) refuses
				 * host-shell fallback when `true`.
				 */
				mandatorySeatbeltExecution?: boolean
				/**
				 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3 (W1 RP-06 residual):
				 * synchronous admission guard for a decision composed under a
				 * live bound task-scoped ALL override. Absent for base-authority
				 * decisions (no ALL override composed). The coordinator composes
				 * its owner session+epoch liveness with this scope guard.
				 */
				admissionRevalidation?: () => boolean
				/**
				 * ACT-CLINEMM-ALM-01-C1 (W2): capability-bound Learn admission.
				 * Present ONLY when a genuinely discretionary ASK was admitted
				 * under an explicit, envelope-bound Learn consent with a
				 * RESERVED learning record. The shadow `decision` is preserved
				 * verbatim beside it.
				 */
				learnAdmission?: {
					admitted: true
					occurrenceId: string
					envelopeDigest: string
				}
				/** ACT-CLINEMM-ALM-01-C2 (W1b): receiving-seam binding. */
				learnReceivingBinding?: {
					authorizedCapabilityDigest: string
					revalidate: () => boolean
				}
		  }
		| undefined
	> => {
		// ACT-CLINEMM-SEATBELT-YOLO-APPROVAL-FRICTION-RECON01-CORRECTION01
		// Outer probe: fires at the EARLIEST entry of the SdkController-owned
		// callback, BEFORE the isCommandTool early return and BEFORE the
		// `await options.resolveHostAuthorization(...)`. The ambient
		// AsyncLocalStorage V2 capture context (correlationId + commandDigest)
		// is established upstream by the `SdkInteractionCoordinator` at
		// `sdk-interaction-coordinator.ts:303` so the probe inherits
		// those values automatically. If the operator sees an approval
		// card but this probe is missing for that correlationId, the
		// SdkController callback was never reached (alternative path
		// or a different code path emitted the card).
		emitV2Capture({
			codePoint: "approval.sdk-controller.entry.v2",
			data: {
				sessionId: request.sessionId ?? "no-session",
				toolName: request.toolName,
			},
		})
		if (!isCommandTool(request.toolName)) {
			return undefined
		}
		// ACT-CLINEMM-ALM-02-C1 (W2, P0-B): resolve the persistent global
		// Learn applicability for THIS request BEFORE the host authority is
		// composed. Binding the per-session envelope is what promotes the
		// pending Learn preference to the effective all-learn override, so
		// `resolveHostAuthorization` must observe that promotion on a
		// supported route; on an unsupported route nothing is promoted and the
		// ordinary policy is composed byte-identically.
		if (options.learnAdmission?.ensureCurrentLearnBinding !== undefined) {
			await options.learnAdmission.ensureCurrentLearnBinding()
		}
		const resolvedHostAuthorization = await options.resolveHostAuthorization(request.toolName, request.input)
		const { hostAuthorization, toolInput } = resolvedHostAuthorization
		// ACT-CLINEMM-SEATBELT-YOLO-APPROVAL-FRICTION-RECON01-CORRECTION01
		// Inner probe: fires immediately AFTER the production
		// `resolveHostAuthorization` closure returns and BEFORE the
		// canonical composer / parser-helper pipeline consumes the
		// authorization. Carries only values already safely observable
		// at this seam (no command text, no paths, no env dump).
		// Records the LIVE `resolveExperimentalSandboxMode()` value
		// at this request — this is the load-bearing signal that
		// distinguishes "runtime sandbox-mode divergence" from a
		// downstream composer mutation. `baseMode` is intentionally
		// omitted: it would require restructuring the host's
		// `getCommandHostAuthorization` -> override -> envelope
		// pipeline just to capture the pre-override value, and the
		// per-ACT spec explicitly forbids that.
		emitV2Capture({
			codePoint: "approval.sdk-controller.authorization.v2",
			data: {
				sessionId: request.sessionId ?? "no-session",
				resolvedMode: hostAuthorization.mode,
				sandboxMode: resolveExperimentalSandboxMode() ?? "undefined",
				mandatorySeatbelt: hostAuthorization.mandatorySeatbelt === true,
				pathAuthorityEvidenceOk: hostAuthorization.pathAuthorityEvidence !== undefined,
			},
		})
		// ACT-CLINEMM-SEATBELT-ALL-WORKSPACE-REALPATH-AUTHORITY-CORRECTION02:
		// Structural input-shape capture (default-off). Records ONLY
		// structural data: inputForm, commandsArrayLength,
		// normalizedCommandsLength, normalizedKinds. NO command text
		// is captured at this seam — the existing `commandDigest`
		// correlationId carries the verbatim content through the V2
		// capture context (operators correlate the specimen by
		// correlationId, not by replaying the text).
		//
		// Default-off: requires opt-in via
		// `CLINEMM_DIAG_INPUT_SHAPE_V2=1` (or any non-empty value).
		// This probe is the BLOCKING gate for the LIVE-failure
		// investigation (Case S1 vs S2 vs S3 classification tree):
		// the next ACT cannot proceed without this capture.
		//
		// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01:
		// Auto-enable in dogfood via the diagnostic-profile resolver.
		// The resolver's `i` knob flips ON by default when
		// `isDogfoodRuntime === true` and is honored here so a dogfood
		// install does NOT require the operator to manually export the
		// env var (the manual env var remains the public-install opt-in
		// path, preserved for the CORRECTION02 owner ACT). The gate is
		// computed once per call and consulted in place of the bare
		// `process.env` check below.
		const iProfile = resolveEffectiveDiagnosticKnobs(
			process.env,
			isDogfoodRuntime(process.env),
			resolveCapturePathForProfileEffective(process.env),
		)
		const inputShapeGate = Boolean(process.env.CLINEMM_DIAG_INPUT_SHAPE_V2) || iProfile.i
		if (inputShapeGate) {
			const toolInputRecord = toolInput && typeof toolInput === "object" ? (toolInput as Record<string, unknown>) : null
			const inputForm: "command" | "commands" | "other" = toolInputRecord
				? "commands" in toolInputRecord
					? "commands"
					: "command" in toolInputRecord
						? "command"
						: "other"
				: "other"
			const commandsArrayLength: number =
				inputForm === "commands" && Array.isArray((toolInputRecord as { commands?: unknown }).commands)
					? (toolInputRecord as { commands: unknown[] }).commands.length
					: inputForm === "command"
						? 1
						: -1
			let normalizedCommandsLength = -1
			let normalizedKinds: Array<string> = []
			try {
				const normalized = normalizeRunCommandsInput(toolInput)
				normalizedCommandsLength = normalized.length
				normalizedKinds = normalized.map((element) => (typeof element === "string" ? "string" : "structured"))
			} catch {
				// normalizer rejected the input — leave the structural
				// fields at their sentinel values so the operator can
				// correlate the failure mode by correlationId.
			}
			emitV2Capture({
				codePoint: "approval.sdk-controller.input-shape.v2",
				data: {
					sessionId: request.sessionId ?? "no-session",
					toolName: request.toolName,
					inputForm,
					commandsArrayLength,
					normalizedCommandsLength,
					normalizedKinds,
				},
			})
		}
		if (request.toolName === "cancel_command") {
			const cancelFn = options.evaluateCancel ?? evaluateCancelCommandToolApproval
			const cancelResult = cancelFn(toolInput, hostAuthorization)
			return {
				approved: cancelResult.approved,
				decision: cancelResult.decision,
				executionPlan: undefined,
			}
		}
		// ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-BINARY-SHIPPING01
		// CORRECTION02 Phase 2 (async seam + snapshot invariant):
		// the trusted parser helper is invoked EXACTLY ONCE here,
		// at the host-owned async boundary, on a frozen snapshot
		// of `toolInput`. The same captured value is then passed
		// synchronously to the pure policy evaluator. When the
		// helper is unavailable / fails / times out / returns
		// malformed response, V2 stays dormant and V1 is preserved
		// unchanged.
		const frozenToolInput = toolInput
		let parserResult: unknown
		const helper = options.getHelper()
		// ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-LIVE-CAPTURE01
		// C2_3 — observe the helper acquire+invoke boundary entirely from
		// the host side. We CANNOT distinguish "binary missing" from
		// "spawn failed" from "validate failed" with the public API; that
		// is recorded honestly as `result: "null"` so the post-mortem
		// knows the ambiguity exists (CAPTURE_INSUFFICIENT_TO_DISTINGUISH_…).
		// We deliberately do NOT add a diagnostic API to `@cline/core`
		// for this capture.
		emitV2Capture({
			codePoint: "parserHelper.acquire-invoke.v2",
			data: {
				entered: true,
			},
		})
		let invokeResult: "success" | "null" | "exception" = "null"
		try {
			parserResult = await helper.invoke(frozenToolInput)
			invokeResult = parserResult == null ? "null" : "success"
		} catch {
			// The helper is asynchronous infrastructure. ANY thrown
			// error is treated identically to V2 absence: we pass
			// `undefined` to the policy evaluator and the V1 path
			// is authoritative.
			parserResult = undefined
			invokeResult = "exception"
		}
		emitV2Capture({
			codePoint: "parserHelper.acquire-invoke.v2",
			data: {
				entered: false,
				result: invokeResult,
			},
		})
		// ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-LIVE-CAPTURE01
		// CORRECTION01 — C4 only emits on the success path. The helper
		// runtime itself already enforced digest equality upstream
		// (otherwise `MvdanShHelper.invoke` would have returned null and
		// invokeResult would not be "success"). We therefore record the
		// trust-boundary state honestly: `helperValidationPassed: true`
		// means "the result we hold passed the helper's runtime
		// checks", and `sourceDigestPresent` only confirms the digest
		// field is present (we do NOT recompute the equality here).
		if (invokeResult === "success" && parserResult && typeof parserResult === "object") {
			const validated = parserResult as Record<string, unknown>
			emitV2Capture({
				codePoint: "parserResult.validate.v2",
				data: {
					protocolVersion: validated.protocolVersion,
					parseStatus: validated.parseStatus,
					helperValidationPassed: true,
					sourceDigestPresent: typeof validated.sourceSha256 === "string",
				},
			})
		}
		// ACT-CLINEMM-VTK-AA-01-C3-C3-C3 (W1 R11-1): the composed authority
		// crossed the parser-helper await. Revalidate the bound task-scoped
		// override that justified ALL authority BEFORE the decision is made so a
		// revocation that won the ordering through the real host ingress cannot
		// be carried into a stale automatic dispatch. When the bound authority is
		// no longer live, decide against the pre-override base authority with
		// the original input (frozen model: Compose(base, false) == base).
		const authorityRevalidation = resolvedHostAuthorization.authorityRevalidation
		const authorityLost = authorityRevalidation !== undefined && !authorityRevalidation.isStillValid()
		let decisionHostAuthorization = authorityLost ? authorityRevalidation?.baseHostAuthorization : hostAuthorization
		const decisionToolInput = authorityLost ? authorityRevalidation?.baseToolInput : frozenToolInput
		// ACT-CLINEMM-AAR-01-C1-EXACT-PARSED-OPERAND-AUTHORITY-BINDING-AND-
		// REFORMULATION-FRICTION-REDUCTION-01: complete the host evidence
		// producer's operand inventory for the eligible SAME-CWD LITERAL
		// composition from the trusted constant-time-frozen parser result
		// already obtained above for THIS request. The supplemental entries are
		// resolved against the SAME evidence snapshot (roots / canonical cwd /
		// temporary roots) the incumbent producer used. The policy consumer
		// (`pathBearingOperandsBound`, promotion gates, R5 floor, explicit deny,
		// required-consent and the foreground/Seatbelt obligation) is UNCHANGED:
		// this only supplies the exact literal operand identities the trusted
		// parse projects, so the existing verbatim-identity binding can decide
		// with the canonical resolver. Applied ONLY when the bound task-scoped
		// ALL authority is still live (never after a revocation won the ordering)
		// and ONLY for the operator-owned mode ALL semantics. When no complete
		// literal inventory can be derived, the authorization is passed through
		// byte-identically (ordinary policy remains in force).
		if (
			!authorityLost &&
			decisionHostAuthorization.mode === "all" &&
			decisionHostAuthorization.pathAuthorityEvidence !== undefined
		) {
			const buildSupplementalEvidence = options.buildStructuredOperandEvidence ?? buildStructuredLiteralOperandEvidence
			const supplementedEvidence = buildSupplementalEvidence({
				evidence: decisionHostAuthorization.pathAuthorityEvidence,
				toolInput: decisionToolInput,
				parserResult,
			})
			if (supplementedEvidence !== undefined && supplementedEvidence !== decisionHostAuthorization.pathAuthorityEvidence) {
				decisionHostAuthorization = {
					...decisionHostAuthorization,
					pathAuthorityEvidence: supplementedEvidence,
				}
			}
		}
		const result = evaluateCommandToolApprovalWithPlan(decisionToolInput, decisionHostAuthorization, {
			// The trusted parser helper is the ONLY sanctioned
			// source of this value. We pass it through, cast only
			// at the trust boundary (the helper enforces the
			// runtime provenance barrier — see
			// `MvdanShHelper.invoke` and `validateResponse`).
			parserResult: parserResult as never,
		})
		// ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-LIVE-CAPTURE01
		// C7 — host composition outcome. Note that the structured
		// classifier result is observed at the SDK adapter boundary
		// (sdk-tool-policies.ts) where the V2 promotion branch is
		// reachable; here we only observe the final composed decision.
		emitV2Capture({
			codePoint: "hostDecision.compose.v2",
			data: {
				finalDecision: result.decision?.kind,
				finalSource: result.decision?.source,
			},
		})
		// ACT-CLINEMM-ALM-01-C1 (W2): capability-bound Learn admission at the
		// FINAL host decision boundary, BEFORE one-shot reformulation and
		// approval-card publication. The ordinary classifier ran ONCE above and
		// its verdict is preserved verbatim; only a positively bound Learn
		// admission (explicit current consent + reserved record) replaces the
		// discretionary interruption. Every other verdict falls through
		// byte-identically to the ordinary path below.
		const learnProvider = options.learnAdmission
		if (learnProvider !== undefined && result.decision?.kind === "ask" && !authorityLost) {
			const learnToolInput = decisionToolInput as { command?: string; cwd?: string } | undefined
			const learnSubjectDigest = digestLearnSubject({
				toolName: request.toolName,
				command: typeof learnToolInput?.command === "string" ? learnToolInput.command : undefined,
				cwd: typeof learnToolInput?.cwd === "string" ? learnToolInput.cwd : undefined,
			})
			// ACT-CLINEMM-ALM-03-C2 (W2b): resolve the host-owned Learn SELECTION
			// separately from binding readiness. `true` ⇒ the compiled Elm kernel
			// owns the effective disposition (execute/refuse/reformulate — never a
			// card); `false`/`undefined` ⇒ conclusively OFF or a legacy fixture
			// without the host selection fact, so the incumbent ordinary path is
			// conserved byte-identically with no Elm dependency.
			//
			// ACT-CLINEMM-ALM-03-C3 (W2b, FP06): the selection fact is TRI-STATE.
			// A provider that supplies the accessor but yields a non-boolean (or
			// throws) is UNKNOWN — that is NOT "conclusively OFF": it refuses
			// non-interactively and never falls through to a card or to the
			// incumbent selector. The accessor is supplied unconditionally by the
			// production provider, so its ABSENCE is restricted to legacy
			// fixtures, where the incumbent path is conserved unchanged.
			const learnSelectionFact = readLearnSelectionFact(learnProvider)
			if (learnSelectionFact === "unknown") {
				return {
					approved: false,
					decision: {
						kind: "deny",
						reason: "learn_selection_unknown",
						source: result.decision.source,
						refusalClasses: (result.decision as { refusalClasses?: readonly string[] }).refusalClasses,
					},
					executionPlan: result.executionPlan,
					hostAuthorization: decisionHostAuthorization,
					mandatorySeatbeltExecution: result.mandatorySeatbeltExecution,
				}
			}
			if (learnSelectionFact === "selected") {
				const composedViaElm = await composeLearnAdmissionViaElm({
					provider: learnProvider,
					shadow: {
						kind: result.decision.kind,
						source: result.decision.source,
						reason: result.decision.reason,
						refusalClasses: (result.decision as { refusalClasses?: readonly string[] }).refusalClasses,
					},
					hostMode: decisionHostAuthorization.mode,
					hostMandatorySeatbelt: decisionHostAuthorization.mandatorySeatbelt === true,
					hasExecutionPlan: result.executionPlan !== undefined,
					sessionId: request.sessionId,
					toolCallId: request.toolCallId,
					subjectDigest: learnSubjectDigest,
					learnSelected: true,
				})
				recordApprovalLearningOccurrence({
					sessionId: request.sessionId ?? "",
					toolCallId: request.toolCallId ?? "",
					mode: decisionHostAuthorization.mode,
					envelopeDigest: composedViaElm.envelopeDigest,
					shadowKind: result.decision.kind,
					shadowSource: result.decision.source,
					shadowReason: result.decision.reason,
					refusalClasses: (result.decision as { refusalClasses?: readonly string[] }).refusalClasses ?? [],
					subjectDigest: learnSubjectDigest,
					disposition: composedViaElm.admitted ? "learn_admitted" : "protected",
					reason: composedViaElm.reason,
					admitted: composedViaElm.admitted,
				})
				// ACT-CLINEMM-ALM-04 (W1a): OBSERVATION-ONLY capture at the
				// effective selected-Learn decision SETTLEMENT boundary. It records
				// a strict SAFE projection (closed enums + closed-vocabulary tokens
				// only) of ONE distinct occurrence, keyed by the host's own stable
				// occurrence identity (`toolCallId` when no reserved occurrence
				// exists). It CANNOT change the decision: `recordLearnCorpusObservation`
				// never throws and has no return value.
				try {
					const learnOutcome: LearnObservedOutcome =
						composedViaElm.decision.kind === "execute"
							? "execute"
							: composedViaElm.decision.kind === "refuse"
								? "refuse"
								: composedViaElm.decision.kind === "reformulate"
									? "reformulate"
									: "ordinary"
					const governingDecision: LearnGoverningDecision = "ask"
					const parserCategory: LearnParserCategoryToken = classifyLearnParserCategory(result.decision.source)
					recordLearnCorpusObservation({
						sessionId: request.sessionId ?? "",
						// ACT-CLINEMM-ALM-04-C2 R1: the host-authoritative TASK
						// identity (never a fabricated fallback) and the live
						// activation generation (never a hardcoded 0).
						taskId: options.getTaskId?.(),
						occurrenceId:
							composedViaElm.occurrence?.occurrenceId ??
							`${request.sessionId ?? ""}\u0000${request.toolCallId ?? ""}\u0000${learnSubjectDigest}`,
						activationGeneration: options.getActivationGeneration?.() ?? 0,
						learnSelected: true,
						facts: {
							governingDecision,
							governingSource: projectSafeSourceToken(result.decision.source),
							parserCategory,
							route: "command",
							hostMode: projectSafeHostModeToken(decisionHostAuthorization.mode),
							outcome: learnOutcome,
						},
					})
				} catch {
					// Observation MUST NOT change the decision.
				}
				if (
					composedViaElm.admitted &&
					composedViaElm.occurrence !== undefined &&
					composedViaElm.admissionRevalidation !== undefined
				) {
					// ACT-CLINEMM-ALM-03-C3 (W2b, FP03): a REQUIRED authority guard
					// that is lost/absent is never permission. When a task-scoped
					// bound-authority revalidation was composed and still live, its
					// admission guard MUST exist; if it cannot be captured the
					// decision is refused non-interactively (no dispatch, no card).
					const authorityGuardRequired = authorityRevalidation !== undefined && !authorityLost
					const authorityGuard = authorityGuardRequired ? authorityRevalidation?.captureAdmissionGuard() : undefined
					if (authorityGuardRequired && authorityGuard === undefined) {
						return {
							approved: false,
							decision: {
								kind: "deny",
								reason: "learn_authority_guard_absent",
								source: result.decision.source,
								refusalClasses: (result.decision as { refusalClasses?: readonly string[] }).refusalClasses,
							},
							executionPlan: result.executionPlan,
							hostAuthorization: decisionHostAuthorization,
							mandatorySeatbeltExecution: result.mandatorySeatbeltExecution,
						}
					}
					const learnGuard = composedViaElm.admissionRevalidation
					emitV2Capture({
						codePoint: "approval.learn-admission.v1",
						data: {
							occurrenceSequence: composedViaElm.occurrence.sequence,
							envelopeDigest: composedViaElm.envelopeDigest ?? "",
						},
					})
					return {
						approved: true,
						decision: result.decision,
						executionPlan: result.executionPlan,
						hostAuthorization: decisionHostAuthorization,
						mandatorySeatbeltExecution: true,
						admissionRevalidation: () => learnGuard() && (authorityGuard === undefined || authorityGuard()),
						learnAdmission: {
							admitted: true,
							occurrenceId: composedViaElm.occurrence.occurrenceId,
							envelopeDigest: composedViaElm.envelopeDigest ?? "",
						},
						learnReceivingBinding:
							composedViaElm.authorizedCapabilityDigest === undefined
								? undefined
								: {
										authorizedCapabilityDigest: composedViaElm.authorizedCapabilityDigest,
										revalidate: () => learnGuard() && (authorityGuard === undefined || authorityGuard()),
									},
					}
				}
				// Non-execute Elm directive: typed NON-INTERACTIVE refusal. The
				// coordinator's hard-deny short-circuit returns WITHOUT publishing
				// any approval card; the original shadow kind/source/classes are
				// preserved in telemetry above (never a fictitious approval).
				return {
					approved: false,
					decision: {
						kind: "deny",
						reason: composedViaElm.reason,
						source: result.decision.source,
						refusalClasses: (result.decision as { refusalClasses?: readonly string[] }).refusalClasses,
					},
					executionPlan: result.executionPlan,
					hostAuthorization: decisionHostAuthorization,
					mandatorySeatbeltExecution: result.mandatorySeatbeltExecution,
				}
			}
			const composed = await composeLearnAdmission({
				provider: learnProvider,
				shadow: {
					kind: result.decision.kind,
					source: result.decision.source,
					reason: result.decision.reason,
					refusalClasses: (result.decision as { refusalClasses?: readonly string[] }).refusalClasses,
				},
				hostMode: decisionHostAuthorization.mode,
				hostMandatorySeatbelt: decisionHostAuthorization.mandatorySeatbelt === true,
				hasExecutionPlan: result.executionPlan !== undefined,
				sessionId: request.sessionId,
				toolCallId: request.toolCallId,
				subjectDigest: learnSubjectDigest,
			})
			// ACT-CLINEMM-ALM-01-C1 (W3): bounded host-owned observation of this
			// occurrence — EVERY ASK evaluated under Learn, admitted or not, so
			// the denominator is explicit and protected refusals are preserved.
			recordApprovalLearningOccurrence({
				sessionId: request.sessionId ?? "",
				toolCallId: request.toolCallId ?? "",
				mode: decisionHostAuthorization.mode,
				envelopeDigest: composed.envelopeDigest,
				shadowKind: result.decision.kind,
				shadowSource: result.decision.source,
				shadowReason: result.decision.reason,
				refusalClasses: (result.decision as { refusalClasses?: readonly string[] }).refusalClasses ?? [],
				subjectDigest: learnSubjectDigest,
				disposition: composed.verdict.disposition,
				reason: composed.verdict.reason,
				admitted: composed.admitted,
			})
			if (composed.admitted && composed.occurrence !== undefined && composed.admissionRevalidation !== undefined) {
				const authorityGuard =
					authorityRevalidation !== undefined && !authorityLost
						? authorityRevalidation.captureAdmissionGuard()
						: undefined
				const learnGuard = composed.admissionRevalidation
				emitV2Capture({
					codePoint: "approval.learn-admission.v1",
					data: { occurrenceSequence: composed.occurrence.sequence, envelopeDigest: composed.envelopeDigest ?? "" },
				})
				return {
					approved: true,
					// The SHADOW verdict is preserved verbatim beside the admission.
					decision: result.decision,
					executionPlan: result.executionPlan,
					hostAuthorization: decisionHostAuthorization,
					// Derived from the POSITIVELY ESTABLISHED envelope binding,
					// independent of the shadow ASK's decision source.
					mandatorySeatbeltExecution: true,
					admissionRevalidation: () => learnGuard() && (authorityGuard === undefined || authorityGuard()),
					learnAdmission: {
						admitted: true,
						occurrenceId: composed.occurrence.occurrenceId,
						envelopeDigest: composed.envelopeDigest ?? "",
					},
					// ACT-CLINEMM-ALM-01-C2 (W1b): the narrow host-owned exact
					// Learn receiving binding. It carries the AUTHORIZED
					// capability-projection digest (an independent observation
					// over the operator-confirmed envelope) plus a synchronous
					// live-consent closure, and it is the ONLY thing the
					// receiving seam needs to conserve the grant. Absent unless a
					// positively-bound Learn admission exists.
					learnReceivingBinding:
						composed.authorizedCapabilityDigest === undefined
							? undefined
							: {
									authorizedCapabilityDigest: composed.authorizedCapabilityDigest,
									revalidate: () => learnGuard() && (authorityGuard === undefined || authorityGuard()),
								},
				}
			}
		}
		return {
			approved: result.approved,
			decision: result.decision,
			executionPlan: result.executionPlan,
			// ACT-CLINEMM-COMMAND-SAFETY-REFORMULATION01:
			// The Coordinator's reformulation branch reads the
			// evaluated `hostAuthorization` to verify `mode ===
			// "safe-only"` from the actual auth object (not an
			// assumed UI / config setting). When omitted the
			// Coordinator falls back to the safe-by-default path
			// (no reformulation). The Coordinator handles the
			// optional field, and the rest of the wiring is
			// unchanged.
			hostAuthorization: decisionHostAuthorization,
			// ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01:
			// Thread the executor-side Seatbelt obligation from
			// the canonical policy chain. The runtime MUST stamp
			// this into `AgentToolContext.mandatorySeatbeltExecution`
			// before invoking the tool executor.
			mandatorySeatbeltExecution: result.mandatorySeatbeltExecution,
			// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3 (W1 RP-06 residual):
			// Only an ALLOW that relied on a bound task-scoped ALL override
			// carries a synchronous admission guard. A base-authority
			// decision (or a decision composed after the override was lost
			// during THIS await) carries none, so manual / hard-deny / ask
			// paths are untouched.
			admissionRevalidation:
				authorityRevalidation !== undefined && !authorityLost && result.approved
					? authorityRevalidation.captureAdmissionGuard()
					: undefined,
		}
	}
}

/**
 * Build the SdkController-owned `enqueueTerminalWake` callback used by
 * `BackgroundNotifyCoordinator` (the host-owned notify-on-terminal
 * coordinator constructed in the `Controller` constructor at
 * `SdkController.ts:~986`).
 *
 * ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 CORRECTION03:
 *
 * Extracted into a named exported function so tests can drive the
 * ACTUAL callback composition (not a mirrored one) by passing a
 * fake `getActiveSession` and a recording `logger`. The production
 * `Controller` constructor calls this with:
 *
 *   getActiveSession: () => this.sessions?.getActiveSession()
 *   logger: Logger
 *
 * The returned callback body is identical to what the production
 * constructor used inline (before extraction). The contract is:
 *
 *   1. Look up the active session via `getActiveSession()`.
 *   2. If there is no active session, OR if the active session's
 *      sessionId does not match the wake sessionId, return early
 *      (silent drop). This is the v1 contract for cross-task /
 *      cross-session notification.
 *   3. Otherwise call `active.sdkHost.send({ sessionId, prompt,
 *      delivery: "queue" })`. A rejected promise is swallowed
 *      with a `logger.warn`; a synchronous throw is also swallowed
 *      with a `logger.warn`.
 *
 * ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01 contract:
 *   `transport = PendingPromptsController.enqueue via activeSession
 *   .sdkHost.send({ delivery: "queue" })`. This function is the
 *   single host-owned realization of that contract.
 *
 * Bridge test `background-command-notify-on-terminal01.bcnt01-wire-03-real-callback
 * .c24-c-bridge.test.ts` calls this function directly with a fake
 * session table + a recording logger to assert that the EXACT
 * production callback routes a wake into the active session's
 * `sdkHost.send({ delivery: "queue" })`.
 */
export function buildSdkControllerEnqueueTerminalWake(options: {
	/**
	 * Resolve the active session. Production uses
	 * `() => this.sessions?.getActiveSession()`. Async not
	 * needed: the lookup is in-memory.
	 */
	getActiveSession: () => ActiveSession | undefined
	/**
	 * Logger sink. Production uses the module-level `Logger`.
	 * Tests inject a recording sink to assert swallow semantics.
	 */
	logger: { warn: (message: string) => void }
}): (input: { sessionId: string; prompt: string; jobId?: string }) => Promise<{
	kind: "delivered" | "rejected" | "session_gone"
}> {
	return ({ sessionId, prompt, jobId }) => {
		const active = options.getActiveSession()
		if (!active || active.sessionId !== sessionId) {
			// Owner has been replaced between marker
			// registration and terminal completion —
			// session_gone is the documented v1 contract for
			// cross-task/cross-session notification. The
			// BackgroundNotifyCoordinator treats this as a
			// DISPATCH_FAILURE (CORRECTION03
			// HALT_WAKE_DELIVERY_ACK_PROMOTED): the wake is
			// LOST, the originator MUST be ALLOWED to commit
			// its own completion so semantic completion count
			// for J remains exactly 1 (not 0).
			return Promise.resolve({ kind: "session_gone" })
		}
		// ACT-CLINEMM-CONTINUATION-CARDINALITY-CORRELATION-LOSS01:
		// forward the originating jobId to sdkHost.send so
		// LocalRuntimeHost.runTurn receives it on
		// SendSessionInput.jobId. Without this, the wake
		// reaches PendingPromptsController but the C4/C5/C6
		// capture hooks observe jobId === undefined and
		// deriveOrigin falls through to "explicit_user" at
		// C7/C8.
		//
		// CORRECTION03 (HALT_WAKE_DELIVERY_ACK_PROMOTED): the
		// production transport at this seam is fire-and-forget
		// `void ... .catch(...)`. We now AWAIT the promise
		// and forward the ack back to the coordinator via the
		// returned Promise<EnqueueTerminalWakeOutcome>. The
		// coordinator uses the ack to drive the three-state
		// tracker (REQUESTED → DELIVERED | FAILED).
		return active.sdkHost
			.send({ sessionId, prompt, delivery: "queue", jobId })
			.then(() => ({ kind: "delivered" as const }))
			.catch((error: unknown) => {
				// ACT-CLINEMM-CONTINUATION-CARDINALITY-AUTHORITY01
				// / CORRECTION02: dispatch failure → DISPATCH_FAILED.
				// The coordinator will ALLOW the originator's
				// completion (so semantic completion count for J is
				// exactly 1, not 0).
				options.logger.warn(
					`[SdkController] enqueueTerminalWake send() rejected for sessionId=${sessionId}: ${
						error instanceof Error ? error.message : String(error)
					}`,
				)
				return { kind: "rejected" as const }
			})
	}
}

/**
 * ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01 (HOTS-01) — W2.
 *
 * Build the SdkController-owned `settleOwnedTerminalObservations`
 * callback used by `SdkSessionEventCoordinator` to let the HOST
 * reconcile held terminal observations WITHOUT any model-authored
 * `command_status`.
 *
 * WHY THIS IS AN EXTRACTED PRODUCTION BOUNDARY (and not an inline
 * closure). The composed qualification witness must exercise the
 * ACTUAL production settlement callback — a test-authored copy of it
 * would establish nothing about the shipped behaviour, because the
 * copy is free to disagree with production on every branch. This
 * builder follows the incumbent
 * `buildSdkControllerEnqueueCompletionContinuation` precedent: the
 * production composition calls it, and the composed witness calls the
 * SAME exported function, so there is exactly one implementation of
 * the settlement policy.
 *
 * THE CONTRACT.
 *   1. The reconciliation is bound to the OWNER TRIPLE: only the
 *      active session's own held identities are settled, and only
 *      against that owner's obligations. A foreign owner can never
 *      settle another owner's obligation (the coordinator enforces
 *      this independently and returns `not_owned`).
 *   2. The job's LIVENESS is answered by the REGISTRY
 *      (`VscodeSessionHost.isBackgroundJobActive` → the
 *      `CommandJobManager`'s authoritative active map), so execution
 *      terminality is NEVER inferred from result unavailability.
 *      A registry that does not know the job answers `undefined`
 *      (UNKNOWN) and the settlement fails closed on it.
 *   3. ONLY the two dispositions that mean "the terminal fact can
 *      NEVER be observed" are settled:
 *        - `terminal_with_unavailable_result` — the job terminalized
 *          with an UNPROVEN containment postcondition, so no compact
 *          terminal receipt was ever produced and the terminal fact is
 *          permanently unrecoverable. The observation credit is
 *          released, but the job-specific `containment_failed`
 *          disposition is RETAINED as the containment guard's backing.
 *        - `explicitly_authorized_abandonment` — the host recorded an
 *          explicit unavailable-evidence / capacity-refused
 *          disposition authorizing the host to settle it.
 *      A job WITH a retained terminal receipt is NEVER settled here:
 *      the model still has to observe that fact, and settling it would
 *      DISCARD an essential result.
 */
export function buildSdkControllerSettleOwnedTerminalObservations(options: {
	/** The REAL `BackgroundNotifyCoordinator` (or `undefined` before wiring). */
	getBackgroundNotifyCoordinator: () => BackgroundNotifyCoordinator | undefined
	/** The active session (or `undefined`). */
	getActiveSession: () => ActiveSession | undefined
	/** The owner's task id, or `undefined`. */
	getTaskId: () => string | undefined
	/**
	 * The job-liveness probe. Production supplies
	 * `VscodeSessionHost.isBackgroundJobActive`; a host that does not
	 * expose it answers `undefined` (UNKNOWN) and the settlement fails
	 * closed.
	 */
	isBackgroundJobActive?: (jobId: string) => boolean | undefined
}): (ownerSessionId: string, ownerTaskId: string | undefined, heldJobIds: readonly string[]) => readonly string[] {
	return (ownerSessionId, ownerTaskId, heldJobIds) => {
		const coordinator = options.getBackgroundNotifyCoordinator()
		if (!coordinator) return []
		const activeSession = options.getActiveSession()
		if (!activeSession) return []
		const host = activeSession.sdkHost as
			| (VscodeSessionHost & {
					isBackgroundJobActive?: (jobId: string) => boolean | undefined
			  })
			| undefined
		const isJobActive = (jobId: string): boolean | undefined =>
			host && typeof host.isBackgroundJobActive === "function" ? host.isBackgroundJobActive(jobId) : undefined
		const settled: string[] = []
		for (const jobId of heldJobIds) {
			const disposition = coordinator.settleTerminalObservation({
				jobId,
				sessionId: ownerSessionId,
				taskId: ownerTaskId,
				isJobActive,
			})
			if (
				disposition.kind === "terminal_with_unavailable_result" ||
				disposition.kind === "explicitly_authorized_abandonment"
			) {
				settled.push(jobId)
			}
		}
		return settled
	}
}

/**
 * ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION03:
 *
 * Build the SdkController-owned `enqueueCompletionContinuation` callback
 * used by `SdkSessionEventCoordinator` to drive EXACTLY ONE
 * coalesced-continuation turn when the BCB01 §0.1 barrier holds
 * completion against unconsumed owned terminal results.
 *
 * This is the bounded finalization-authority mechanism closing the
 * reviewer's `HALT_FINALIZATION_AUTHORITY_NOT_PROVEN` halt. The
 * runtime's `submit_and_exit` is `lifecycle.completesRun === true` —
 * the runtime calls `finishRun("completed", ...)` on first non-error
 * result and ends the agent loop. The deferred-completion-barrier
 * marker CANNOT retroactively continue the just-ended run; the only
 * bounded path back to the model is via `sdkHost.send({ delivery:
 * "queue" })` (the same transport the per-job `enqueueTerminalWake`
 * uses for notify=true wakes).
 *
 * Shape differences from `enqueueTerminalWake`:
 *   - The prompt is `formatCompletionContinuationPrompt(...)` (the
 *     COALESCED form, not per-job). The prompt lists ALL held jobIds
 *     in one message so the model can issue parallel
 *     `command_status` calls per held jobId in a single turn.
 *   - `jobId: undefined` — this is a coalesced prompt, not a per-job
 *     wake. The wake-cardinality capture (C4..C8) is N/A; the
 *     continuation is an EXPLICIT_USER prompt with a deterministic
 *     structured-prompt marker (the `COMPLETION_CONTINUATION_PROMPT_PREFIX`
 *     fingerprint).
 *   - The coordinator calls this AT MOST ONCE per session/epoch
 *     (tracked via `completionContinuationSentForEpoch`) — bounded
 *     fire rate, no per-job amplification.
 *
 * The contract is identical to `enqueueTerminalWake` from the
 * runtime's perspective:
 *   1. Look up the active session via `getActiveSession()`.
 *   2. If there is no active session, OR if the active session's
 *      sessionId does not match the wake sessionId, return early
 *      (silent drop — the `session_gone` outcome).
 *   3. Otherwise call `active.sdkHost.send({ sessionId, prompt,
 *      delivery: "queue" })`.
 */
export function buildSdkControllerEnqueueCompletionContinuation(options: {
	getActiveSession: () => ActiveSession | undefined
	/**
	 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION06-ELM-PRODUCTION-WIRING:
	 * Synchronous accessor for the names of the tools the runtime will
	 * register on the resumed turn. Derives the actual resumed-turn tool
	 * registry, NOT a configured/global/prompt-derived approximation.
	 * The capability projection (C3) maps this list to the closed
	 * `canObserveHeldResults` / `canRetryCompletion` booleans the Elm
	 * kernel consumes.
	 *
	 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION06-CAPABILITY-FAIL-CLOSED-P1:
	 * Returning `undefined` means the live registry is unknown
	 * (Hub/Remote hosts that do not surface the resumed registry).
	 * The production seam treats `undefined` as "capability unknown"
	 * and rejects the continuation rather than inventing a default.
	 * The contract is now: production seam MUST supply this and
	 * MUST return either the live tool names OR `undefined`.
	 */
	liveTools?: () => readonly string[] | undefined
	/**
	 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION06-ELM-PRODUCTION-WIRING:
	 * Optional override for the Elm kernel invocation (test seam). The
	 * production seam does NOT supply this — `pickContinuationDirectiveForPublication`
	 * uses the real Elm kernel by default. Tests inject sentinels here
	 * for the C4/C7/C8 ablation.
	 */
	invokeElmForProduction?: CompletionContinuationControlElmKernelInvoke
	/**
	 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01).
	 *
	 * CLAIM the host-collected terminal facts for the held identities so the
	 * continuation CARRIES them instead of instructing the model to poll.
	 *
	 * Production supplies the `BackgroundNotifyCoordinator`-backed claim; when
	 * absent the continuation keeps its pre-ACT poll shape byte-for-byte.
	 */
	claimDeliveredTerminalFacts?: (
		sessionId: string,
		taskId: string | undefined,
		heldJobIds: readonly string[],
	) => readonly DeliveredTerminalFact[]
	/**
	 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — FINAL CLOSURE:
	 * the independent completion-continuation SETTLEMENT seam is REMOVED.
	 *
	 * The predecessor settled the carried facts as soon as `sdkHost.send()`
	 * ACCEPTED the prompt. Enqueue acceptance is not dispatch, so that was a
	 * second, non-authoritative acknowledgement boundary that could release
	 * an observation obligation for a fact the model never received — and it
	 * duplicated the incumbent HOST-OWNED boundary (`beforeModel` claims,
	 * `afterModel` settles, after the request was actually dispatched).
	 *
	 * The host-owned `beforeModel`/`afterModel` mechanism is now the ONLY
	 * acknowledgement boundary. The continuation still CARRIES the facts
	 * (delivery is not settlement); acknowledgement happens only when a
	 * dispatched request actually carried and incorporated them.
	 */
	logger: { warn: (message: string) => void }
}): (input: { sessionId: string; taskId: string | undefined; heldJobIds: readonly string[] }) => Promise<{
	kind: "delivered" | "rejected" | "session_gone" | "no_held_job_ids"
}> {
	return async ({ sessionId, taskId, heldJobIds }) => {
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION01-LIVE-CALLBACK-OUTCOME:
		// Mark the callback body reached BEFORE any decision is made
		// so the dump can discriminate CASE A (callback never
		// entered) from every other branch (see ACT §13
		// discriminator table). Aggregate counter; no semantic
		// effect on the returned outcome.
		recordCallbackEntered()
		if (heldJobIds.length === 0) {
			// Aggregate counter.
			recordNoHeldJobIds()
			return Promise.resolve({ kind: "no_held_job_ids" })
		}
		const active = options.getActiveSession()
		if (!active) {
			// Aggregate counter.
			recordActiveSessionMissing()
			return Promise.resolve({ kind: "session_gone" })
		}
		if (active.sessionId !== sessionId) {
			// Aggregate counter.
			recordSessionIdMismatch()
			return Promise.resolve({ kind: "session_gone" })
		}
		// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION06-ELM-PRODUCTION-WIRING:
		// Consult the Elm kernel before deciding which continuation
		// prompt to render. The directive is the SOLE semantic
		// authority; the legacy 4-branch TS decision (`hasObservation`
		// × `hasCompletion`) does NOT run on the production seam.
		//
		// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION06-CAPABILITY-FAIL-CLOSED-P1:
		// When `liveTools()` returns `undefined` (Hub/Remote hosts that
		// do not surface the resumed-turn registry), production MUST
		// NOT invent a capability projection. Treating `undefined` as
		// `[command_status, submit_and_exit]` would lie about what
		// tools the resumed turn actually has; the prompt would then
		// instruct the model to call a tool that isn't registered.
		// The honest behavior is to refuse to project — return
		// `rejected` without invoking Elm. (Elm does not get
		// consulted for an unprovable fact set.)
		//
		// Honest narrowing (C9): the production seam does NOT expose
		// `stalledNoProgress`, `taskMatches`, or `alreadyCommitted`
		// as observable facts. The BCB01 §0.1 barrier has already
		// gated these: the continuation only fires when not stalled,
		// when the task matches, and when the prior submit has not
		// committed. The Elm kernel treats the absent observation as
		// `false` (a narrow input — it does not over-trigger fail-closed
		// for legitimate continuation cases).
		const liveToolsResult = options.liveTools?.()
		if (liveToolsResult === undefined) {
			recordSendThrew()
			options.logger.warn(
				`[SdkController] enqueueCompletionContinuation rejected: liveTools unavailable for sessionId=${sessionId} — capability projection not honest`,
			)
			return { kind: "rejected" as const }
		}
		const toolNames = liveToolsResult
		const directive = await pickContinuationDirectiveForPublication(
			{
				unconsumedCount: heldJobIds.length,
				capabilities: {
					canObserveHeldResults: toolNames.includes("command_status"),
					canRetryCompletion: toolNames.includes("submit_and_exit"),
				},
				// ACT-CLINEMM-ELMIZE-P1-HELD-SET-PROGRESS-AUTHORITY01 (C5 / C6 / C7):
				// The held-set progress classification is a kernel
				// concern. The SdkController call site is downstream of
				// the BCB01 §0.1 barrier and downstream of
				// `enqueueCompletionContinuationIfHeld` — the TS stall
				// guard has already been applied upstream. At this
				// seam the held-set snapshots are passed as
				// "indeterminate" / current = `heldJobIds`:
				//   - `priorHeldSetSorted: []` — no prior snapshot
				//     (this is the formatting path, not the enqueue
				//     path; the prior snapshot lives on the
				//     coordinator, not on the SdkController).
				//   - `currentHeldSetSorted: heldJobIds` (sorted
				//     inline) — the live projection.
				// The kernel classifies this as `Indeterminate`
				// (because prior is empty), the directive falls
				// through to P4/P5, and the prompt renders normally.
				// The actual stall verdict is owned by the
				// enqueue-side kernel invocation (see
				// `enqueueCompletionContinuationIfHeld` patch).
				priorHeldSetSorted: undefined,
				currentHeldSetSorted: heldJobIds.slice().sort(),
				sessionMatches: active.sessionId === sessionId,
				taskMatches: true,
				alreadyCommitted: false,
			},
			{ invokeElmForProduction: options.invokeElmForProduction },
		)
		// ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01): CLAIM the
		// host-collected terminal facts for the held identities so the
		// continuation CARRIES the evidence. Without this the continuation would
		// only instruct the model to rediscover facts the host already holds.
		const claimedFacts: readonly DeliveredTerminalFact[] =
			options.claimDeliveredTerminalFacts?.(sessionId, taskId, heldJobIds) ?? []
		const promptInput = {
			heldJobIds,
			sessionId,
			taskId,
			availableObservationMechanisms: toolNames.includes("command_status") ? ["command_status"] : [],
			availableCompletionMechanisms: toolNames.includes("submit_and_exit") ? ["submit_and_exit"] : [],
			runtimeControlDirective: directive,
			deliveredTerminalFacts: claimedFacts,
		} as const
		// ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — FINAL CLOSURE:
		// the continuation reports the identities its OWN final budget actually
		// represents, so settlement can never acknowledge a fact the model did
		// not receive. Any remaining fact stays pending and is reconciled by the
		// next request (or by the model's own `command_status`).
		//
		// The identities are derived STRUCTURALLY by the formatter (its
		// admission step), never by substring-matching the rendered prompt.
		const { prompt, includedJobIds: deliveredJobIds } = formatCompletionContinuationPromptWithFacts(promptInput)
		// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
		// Stamp the structural authority discriminator on the
		// `sdkHost.send` call so the queue round-trip preserves the
		// trust signal. The runtime tags the AgentMessage
		// produced by the resumed model turn with
		// `runtimeAuthority = "host_runtime_control"` +
		// `kind = "runtime_completion_continuation"` metadata so a
		// user cannot forge authority by replaying identical text.
		recordSdkHostSendEntered()
		try {
			await active.sdkHost.send({
				sessionId,
				prompt,
				delivery: "queue",
				runtimeControlKind: "completion_continuation_control",
			})
			// Aggregate counter.
			recordDelivered()
			// ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — FINAL CLOSURE:
			// the INDEPENDENT completion-continuation fact settlement is REMOVED.
			//
			// The predecessor settled the carried facts as soon as
			// `sdkHost.send()` ACCEPTED the prompt. That is a SECOND
			// acknowledgement boundary and it was not authoritative:
			//
			//   - ENQUEUE ACCEPTANCE is not DISPATCH. A prompt accepted by the
			//     transport may never be dispatched (the session may be gone,
			//     the run may be stopped, the request may be refused), so
			//     settling here released the observation obligation for a fact
			//     the model never received;
			//   - it duplicated the incumbent HOST-OWNED boundary. The
			//     continuation's `sdkHost.send` starts a model request, and
			//     that request runs through the host-owned
			//     `beforeModel`/`afterModel` delivery mechanism, which claims
			//     in `beforeModel` and settles in `afterModel` — after the
			//     request was ACTUALLY dispatched.
			//
			// The incumbent host-owned boundary is now the ONLY acknowledgement
			// boundary. The continuation still CARRIES the facts (delivery is
			// not settlement), and the facts stay PENDING until a dispatched
			// request actually carried them and acknowledged them through
			// `settleDeliveredNonNotifyObservations`.
			//
			// `deliveredJobIds` is therefore no longer consumed here; it is
			// still computed by the formatter because the continuation must
			// render ONLY the facts it actually represents.
			void deliveredJobIds
			return { kind: "delivered" as const }
		} catch (error: unknown) {
			// Aggregate counter.
			recordSendThrew()
			options.logger.warn(
				`[SdkController] enqueueCompletionContinuation send() rejected for sessionId=${sessionId} heldJobIds=${heldJobIds.length}: ${
					error instanceof Error ? error.message : String(error)
				}`,
			)
			return { kind: "rejected" as const }
		}
	}
}

/**
 * ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01 / CORRECTION02:
 *
 * Dual-delivery arbitration. Remove a queued wake from the active
 * session's PendingPrompts queue when the model has already observed
 * the terminal result via the OTHER delivery path
 * (`command_status` / Path B).
 *
 * Returns `{ kind: "discarded", jobId, promptId }` when an entry was
 * actually removed, `{ kind: "not_found", jobId }` otherwise (no
 * matching wake was queued — already drained, never enqueued, or the
 * sessionId doesn't match the active session).
 *
 * Implementation: list the session's pendingPrompts, find any entry
 * whose prompt starts with `BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX`
 * and contains `Job: <jobId>` on a subsequent line (the deterministic
 * `formatTerminalWakePrompt` fingerprint), and call
 * `sdkHost.pendingPrompts("delete", ...)` for it. The callback is
 * contractually non-throwing — host errors are swallowed with a
 * Logger.warn so a malformed queue state cannot corrupt the marker
 * resolution.
 *
 * Exported so production-composition tests can drive the EXACT
 * discard adapter the live `Controller` uses (the wire under test),
 * rather than re-implementing the list→delete traversal in test
 * glue. The function is pure with respect to its inputs (host +
 * sessionId + jobId + logger) and is the same code path the live
 * `Controller.discardQueuedWakeForJobId` method invokes.
 */
type DiscardQueueDecision =
	| { kind: "discarded"; jobId: string; promptId: string | undefined }
	| { kind: "not_found"; jobId: string }

/**
 * ACT-CLINEMM-BJCC-05-C1 (Q2) — STRUCTURAL READ OF THE HOST'S OWN QUEUE-ENTRY
 * DISCRIMINATORS.
 *
 * The queue-entry projection is a WIRE type (`SessionPendingPrompt`). Its
 * `jobId` / `runtimeControlKind` are forwarded verbatim by
 * `snapshotPrompt` (`sdk/packages/core/src/runtime/turn-queue/
 * pending-prompt-service.ts`), and they are the HOST's own structural markers:
 * `jobId` ⇒ enqueued by the background-command terminal-wake path,
 * `runtimeControlKind` ⇒ enqueued by a trusted host continuation.
 *
 * The fields are read STRUCTURALLY (by data shape) rather than by trusting a
 * resolved nominal declaration, so the authorization decision is identical in
 * every typecheck domain and cannot silently become a no-op if a domain
 * resolves an older declaration. This grants no new authority: it only observes
 * metadata the host already owns.
 */
function isHostOwnedQueueEntry(entry: unknown): boolean {
	if (typeof entry !== "object" || entry === null) {
		return false
	}
	const record = entry as Record<string, unknown>
	return record.jobId !== undefined || record.runtimeControlKind !== undefined
}

export function discardQueuedWakeForJobIdOnHost(
	host: { pendingPrompts: (action: "list" | "delete", input: { sessionId: string; promptId?: string }) => unknown } | undefined,
	sessionId: string,
	jobId: string,
	logger: { warn: (message: string) => void },
):
	| { kind: "discarded"; jobId: string; promptId: string | undefined }
	| { kind: "not_found"; jobId: string }
	| Promise<{ kind: "discarded"; jobId: string; promptId: string | undefined } | { kind: "not_found"; jobId: string }> {
	if (!host) {
		return { kind: "not_found", jobId }
	}
	// ACT-CLINEMM-ASYNC-TERMINAL-WAKE-RECONCILIATION-01 (ATWR-01 / W2):
	//
	// The authoritative session host exposes its listing ASYNCHRONOUSLY —
	// `pendingPrompts("list", …): Promise<SessionPendingPrompt[]>`. The
	// predecessor read the result as a plain array:
	//
	//     const list = host.pendingPrompts("list", { sessionId })
	//     entries = Array.isArray(list) ? list : []
	//
	// `Array.isArray(Promise)` is false, so the adapter ALWAYS observed an
	// empty listing and answered `not_found` for a wake that was really
	// queued. The supersession could therefore never be confirmed, the
	// obsolete wake survived to drain, and it granted a redundant model
	// request.
	//
	// The correction preserves the single authority (a definitive
	// `discarded` only after a real `delete` of a really-present entry) and
	// simply honours the listing contract actually exposed by the host:
	// a plain array is handled synchronously (unchanged behaviour for any
	// synchronous host), and a thenable is resolved before answering.
	//
	// ATWR-01/C2 (this correction): the DELETION OUTCOME is the authority.
	//
	// `PendingPromptsController.delete` answers the authoritative
	// `PendingPromptMutationResult`:
	//
	//     { removed: true,  prompt }   the entry really left the queue
	//     { removed: false, prompts }  the entry did NOT leave the queue
	//                                  (already drained into a running turn,
	//                                   already superseded, never present)
	//
	// The predecessor found the entry, REQUESTED its deletion and answered
	// `discarded` unconditionally — so a rejected, declined or
	// already-consumed deletion was still reported as a definitive
	// supersession, and the coordinator settled wake authority on the
	// strength of an acknowledgement the host never made. A definitive
	// `discarded` now requires the host's own confirmation.
	//
	// The synchronous-host contract is preserved: a host whose `delete`
	// call performs the mutation in the same turn and returns no mutation
	// result at all (the incumbent `void`-shaped stub contract) has, by
	// construction, already removed the entry — it keeps answering
	// `discarded`. Only an EXPLICIT non-removal (`removed !== true`) is
	// honoured as "the wake did not leave the queue".
	const isThenable = (value: unknown): value is Promise<unknown> =>
		typeof (value as { then?: unknown } | undefined)?.then === "function"

	const notFound = () => ({ kind: "not_found" as const, jobId })

	/** The authoritative deletion outcome, interpreted. */
	const deletionDecision = (promptId: string, outcome: unknown): DiscardQueueDecision => {
		if (outcome !== null && typeof outcome === "object" && "removed" in outcome) {
			if ((outcome as { removed?: unknown }).removed !== true) {
				logger.warn(
					`[SdkController] discardQueuedWakeForJobId: delete() did not remove sessionId=${sessionId} promptId=${promptId}`,
				)
				return notFound()
			}
		}
		return { kind: "discarded", jobId, promptId }
	}

	/**
	 * Confirm the deletion. An asynchronous deletion stays PENDING until the
	 * host answers: the caller observes a definitive decision only after the
	 * authoritative outcome, never on the strength of the request alone. A
	 * rejection is routed through the SAME non-throwing refusal path as a
	 * throw (a warn plus `not_found`), so wake authority is never settled
	 * from an unconfirmed deletion.
	 */
	const confirmDeletion = (promptId: string, deleted: unknown): DiscardQueueDecision | Promise<DiscardQueueDecision> => {
		if (!isThenable(deleted)) {
			return deletionDecision(promptId, deleted)
		}
		return deleted
			.then((outcome) => deletionDecision(promptId, outcome))
			.catch((error: unknown) => {
				logger.warn(
					`[SdkController] discardQueuedWakeForJobId: delete() rejected for sessionId=${sessionId} promptId=${promptId}: ${
						error instanceof Error ? error.message : String(error)
					}`,
				)
				return notFound()
			})
	}

	const perform = (rawEntries: unknown): DiscardQueueDecision | Promise<DiscardQueueDecision> => {
		const entries = Array.isArray(rawEntries) ? (rawEntries as Array<{ id?: string; prompt?: string }>) : []
		const jobIdLine = `Job: ${jobId}`
		const match = entries.find((entry) => {
			const prompt = entry?.prompt
			if (typeof prompt !== "string" || prompt.length === 0) {
				return false
			}
			// Deterministic fingerprint: the wake prompt always
			// starts with `BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX`
			// and carries `Job: <jobId>` as a WHOLE line.
			//
			// EXACT identity (ATWR-01/C2): the predecessor used a
			// substring test (`prompt.includes("\nJob: " + jobId)`),
			// which let the identity `job-a` match the distinct
			// identity `job-a-b` and could discard the WRONG queued
			// wake. Identity is the exact line, and no new identity
			// format is introduced — the incumbent `formatTerminalWakePrompt`
			// fingerprint is reused verbatim.
			if (!prompt.startsWith(BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX)) {
				return false
			}
			return prompt.split("\n").includes(jobIdLine)
		})
		if (!match || typeof match.id !== "string") {
			return notFound()
		}
		let deleted: unknown
		try {
			deleted = host.pendingPrompts("delete", { sessionId, promptId: match.id })
		} catch (error) {
			logger.warn(
				`[SdkController] discardQueuedWakeForJobId: delete() threw for sessionId=${sessionId} promptId=${match.id}: ${
					error instanceof Error ? error.message : String(error)
				}`,
			)
			return notFound()
		}
		return confirmDeletion(match.id, deleted)
	}

	let listed: unknown
	try {
		listed = host.pendingPrompts("list", { sessionId })
	} catch (error) {
		logger.warn(
			`[SdkController] discardQueuedWakeForJobId: list() threw for sessionId=${sessionId}: ${
				error instanceof Error ? error.message : String(error)
			}`,
		)
		return notFound()
	}
	if (isThenable(listed)) {
		return listed
			.then((resolved) => perform(resolved))
			.catch((error: unknown) => {
				logger.warn(
					`[SdkController] discardQueuedWakeForJobId: list() rejected for sessionId=${sessionId}: ${
						error instanceof Error ? error.message : String(error)
					}`,
				)
				return notFound()
			})
	}
	return perform(listed)
}

export class Controller {
	// SDK session state and the coordinators that drive it.
	private messageTranslatorState: MessageTranslatorState
	private turnStateTracker!: TurnStateTracker
	private messages: SdkMessageCoordinator
	private sessions: SdkSessionLifecycle
	private sessionRebuilds: SdkSessionRebuildScheduler
	private interactions: SdkInteractionCoordinator
	private diffEdits: SdkDiffEditCoordinator
	private sessionConfigBuilder: SdkSessionConfigBuilder
	private taskHistory: SdkTaskHistory
	/**
	 * ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: shared task-operation
	 * generation authority. One instance shared between the
	 * coordinators and the lifecycle so that "latest user intent wins"
	 * is consistent across both TaskProxy (coordinator) and
	 * activeSession (lifecycle). See `./task-operation-fence.ts`.
	 */
	private taskOperationFence: TaskOperationFence
	private mode: SdkModeCoordinator
	private mcpTools: SdkMcpCoordinator
	private terminalExecutionMode: SdkTerminalExecutionModeCoordinator
	private sessionAutoApprovalRebuild: SdkSessionAutoApprovalCoordinator

	// ACT-CLINEMM-ELM-ARCHITECTURE01-E5-E6-CORRECTION01:
	// Live shadow wiring — observation-only. The wiring is instantiated
	// in the constructor and disposed in `dispose()`. It subscribes to
	// the existing `SdkSessionLifecycle.onSessionEvent` hook, samples
	// `TurnStateTracker.currentPhase` synchronously, and feeds the
	// recorder with the classified differential records. The host-only
	// emit helpers in `task-state-shadow-host-msgs.ts` push
	// `task_requested` / `task_reset` / `task_cancelled` /
	// `same_task_continued` TaskMsgs into the shadow through this sink.
	// The shadow has no effect channel: `taskUpdate` returns state only,
	// so these TaskMsgs can never request execution.
	private taskStateShadowWiring: TaskShadowHostWiringWithSink | undefined
	private sessionConfigChanges: SdkSessionConfigChangeCoordinator
	private providerChanges: SdkProviderChangeCoordinator
	private followups: SdkFollowupCoordinator
	private taskControl: SdkTaskControlCoordinator
	private taskStart: SdkTaskStartCoordinator
	private compaction: SdkCompactionCoordinator
	// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: host-owned task telemetry
	// accumulator (elapsed / tool / recovery counters). Survives webview
	// remount; resets only on a NEW task identity.
	private taskTelemetry: TaskTelemetryTracker
	private taskTelemetryRecoveryUnsub: (() => void) | undefined
	// ACT-CLINEMM-P1-PACKAGE-TASK-TELEMETRY-UNSUB-TYPECHECK01:
	// Unsubscribe handle for the phase-transition telemetry observer
	// attached in `initTask` (line 1331). Mirrors the
	// `taskTelemetryRecoveryUnsub` pattern: re-attach is idempotent
	// (previous subscriber is detached first), and the handle is
	// invoked once in `dispose()` so the controller teardown does
	// not leak the listener.
	private taskTelemetryPhaseUnsub: (() => void) | undefined
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 / W1
	 * ordering): the per-task SERIALIZATION chain for the duration
	 * accounting writes.
	 *
	 * The accounting is written at the authoritative turn boundary, and
	 * several boundaries can be in flight at once. Without a chain, two
	 * overlapping read-modify-write cycles could complete out of order
	 * and an OLDER accounting checkpoint could replace a NEWER one.
	 *
	 * BOUNDED: one entry per task id, and the entry is removed as soon
	 * as the chain drains. There is no unbounded per-task in-memory
	 * cache of accounting state — only the pending-write chain.
	 */
	private durationPersistChains: Map<string, Promise<unknown>> | undefined
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W3
	 * ordering): the CAPTURE ORDER of the last DURABLY written accounting
	 * checkpoint for each task.
	 *
	 * Used to drop an out-of-order (older) checkpoint so it cannot roll
	 * the persisted accounting back. The stored value is the ORDER, not
	 * the accounting: the accumulated totals are not an ordering token,
	 * and an equal-duration lifecycle change must still persist.
	 *
	 * BOUNDED: the map holds only a NUMBER per task that has an
	 * outstanding write. It is pruned when a task's accounting is reset
	 * (a NEW task identity) and when the controller is disposed, so no
	 * unbounded per-task accounting cache exists.
	 */
	private durationPersistedTotals: Map<string, number> | undefined

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01):
	 * the per-task persistence chain map, created on FIRST USE.
	 *
	 * The map is created lazily rather than as a class-field initializer
	 * so the state is correct for a partially-constructed controller
	 * (the host test harnesses build a controller through the prototype
	 * without running the constructor). The maps are otherwise
	 * per-instance and never shared.
	 */
	private get durationChains(): Map<string, Promise<unknown>> {
		if (!this.durationPersistChains) {
			this.durationPersistChains = new Map<string, Promise<unknown>>()
		}
		return this.durationPersistChains
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W3):
	 * the CAPTURE ORDER of the last DURABLY written accounting checkpoint
	 * per task, created on FIRST USE. See `durationChains` for why the
	 * creation is lazy.
	 *
	 * AMENDMENT-02: this replaces the old "last written totals" map. The
	 * totals were never an ordering token, and the map held a full
	 * accounting record per task for no benefit. Only the ORDER is
	 * needed, and only for tasks whose write is still in flight.
	 */
	private get durationWrittenSeq(): Map<string, number> {
		if (!this.durationPersistedTotals) {
			this.durationPersistedTotals = new Map<string, number>()
		}
		return this.durationPersistedTotals
	}
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W3):
	 * the LOCAL capture-order fallback, used only when a caller does not
	 * supply the process-wide capture order.
	 *
	 * It is declared as `number | undefined` rather than a class-field
	 * initializer because the host test harnesses build a controller
	 * through the PROTOTYPE (without running the constructor), so a
	 * field initializer would never run and the counter would be
	 * `undefined`. The getter below initializes it lazily.
	 */
	private localDurationCaptureSeq: number | undefined
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W3):
	 * the next LOCAL capture order.
	 */
	private nextLocalDurationCaptureSeq(): number {
		const next = (this.localDurationCaptureSeq ?? 0) + 1
		this.localDurationCaptureSeq = next
		return next
	}
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
	 * host-owned opt-in notification coordinator. Constructed
	 * once per SdkController lifetime; reused across every
	 * session rebuild. Dispose drops every marker + held
	 * result (EPHEMERAL_ONLY). The coordinator's enqueue
	 * transport is a closure that reaches PendingPrompts via
	 * `activeSession.sdkHost.send({ ..., delivery: "queue" })`,
	 * which is the canonical wake path. If the active session
	 * has been replaced (different sessionId), the closure
	 * drops the prompt silently — the coordinator already
	 * enforces the lifetime guard via its own resolveActiveOwner
	 * callback, but the closure has the final say because it
	 * is the closest to the SDK queue.
	 */
	private backgroundNotifyCoordinator: BackgroundNotifyCoordinator | undefined
	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1-CORRECTION03:
	 * Owner of the canonical `AgentRuntimeEvent` subscription on the
	 * VS Code shadow boundary. The owner is the single source of
	 * truth for the unsubscribe handle; the controller does not
	 * store a raw `unsubscribe` callback. Created once per
	 * controller; attached on each new task; disposed in `dispose()`.
	 */
	private readonly taskStateRuntimeEventsSubscription: CanonicalRuntimeShadowSubscription
	// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	// (nineteenth-pass): Boundary 3 host-side W capture.
	// Lightweight in-memory store populated by the canonical
	// runtime-event subscription (every
	// `working-context-state-changed` event flow through here)
	// and read by the webview-state projection
	// (`getStateToPostToWebview`). Transport-only, no
	// estimator imports.
	private readonly workingContextHostCapture: WorkingContextHostCapture
	// ACT-CLINEMM-SESSION-AUTONOMY01:
	// Single owner of the active-session auto-approval override ("none" | "all").
	// NOT persisted; cleared by the task-clear choke-point (and by new-task init).
	private sessionAutoApproval = new SessionAutoApprovalStore()
	// ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01:
	// The host-owned operator-controlled READ-ONLY task-resource scope review.
	// Ephemeral (never persisted), bound to the incumbent active-owner identity
	// exactly like `sessionAutoApproval`. An accepted review record is NOT an
	// execution grant and NOT a resource-access grant: no permission-bearing
	// field exists, and production supplies no enforceability resolver because
	// no qualified read boundary covers a sibling-repository read (AA-05-07 /
	// AA-05-02-C2 fail-closed), so enforceability is truthfully
	// NOT_CURRENTLY_ENFORCEABLE.
	private taskResourceScopeReview = new TaskResourceScopeReviewStore({
		resolveActiveOwner: () => {
			const active = this.sessions?.getActiveSession()
			if (!active) {
				return undefined
			}
			return { sessionId: active.sessionId, taskId: this.task?.taskId }
		},
	})
	private sessionEvents: SdkSessionEventCoordinator
	private cloud!: SdkCloudSessionCoordinator
	readonly cloudSessions: CloudSessionsService
	readonly cloudTaskTarget: SdkCloudTaskTarget
	private sessionHistory: SdkSessionHistoryLoader
	private readonly sdkTelemetry: VscodeSdkTelemetryHandle
	private readonly providerFailureTelemetryTurnGate = new ProviderFailureTelemetryTurnGate()
	private readonly providerConfigStore: ProviderConfigStore
	private readonly providerCatalog: ProviderCatalog
	private readonly providerConfigStoreSubscription: Disposable
	private providerConfigStatePostScheduled = false
	// Debounces/coalesces postStateToWebview() calls — see StatePostDebouncer.
	private static readonly STATE_POST_DEBOUNCE_MS = 50
	private readonly statePostDebouncer: StatePostDebouncer
	/**
	 * ACT-CLINEMM-EMBEDDED-MCP-CONTROL-SEAM-RECON01:
	 * The embedded MCP control seam's extension-host listener.
	 *
	 * DEFAULT OFF. When off, this runtime owns NO socket, NO token
	 * file, and NO listener — the disabled path has zero
	 * task-state semantic delta by construction.
	 *
	 * The seam is READ-ONLY: it holds a projection of READ closures
	 * over the controller's own session owner. It exposes exactly two
	 * operations (`clinemm_capabilities`, `clinemm_get_run`) and has
	 * no way to start, steer, or cancel a run.
	 */
	private readonly controlSeam: ControlSeamRuntime
	/**
	 * ACT-CLINEMM-MCP-EXECUTION-CONTROL-V1-01: the bounded buffer that
	 * retains the EXISTING production events for `clinemm_read_events`.
	 *
	 * It is fed from the EXISTING `onSessionEvent` publication
	 * boundary, so the events it retains are the events the UI saw —
	 * with their REAL identity (`seq` / `epoch`) and REAL ordering.
	 * It is NOT a new event bus and NOT an event-history database.
	 */
	private readonly controlSeamEventBuffer = new ControlSeamEventBuffer()
	/**
	 * ACT-CLINEMM-MCP-EXECUTION-CONTROL-V1-01: the unsubscribe handle
	 * for the existing-publication-boundary subscription.
	 */
	private controlSeamEventSubscription: (() => void) | undefined
	/**
	 * ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: the controller-owned,
	 * bounded, immutable record of the LAST ELIGIBLE HOST-SUBMITTED
	 * TaskHeader presentation.
	 *
	 * The record is advanced ONLY at the EXISTING publication handoff
	 * (`flushStateToWebview()` -> `sendStateUpdate(state)` -> capture),
	 * from the SAME `ExtensionState` object that was submitted. It is
	 * never computed on an MCP read, never re-derived from the Elm
	 * kernel, and never inferred from `running`.
	 *
	 * Exactly ONE record per controller — no history, no diagnostic
	 * queue.
	 */
	private readonly publishedTaskState = new PublishedTaskStateStore()

	/**
	 * ACT-CLINEMM-LEGACY-TURNSTATE-WRITER-PROVENANCE01:
	 *
	 * Build a `TurnStateWriterIdentity` for an SdkController-local writer.
	 * Stamps taskId / epoch from the active session and the shared
	 * minter so the diagnostic ring carries the same identity the
	 * `stateVersion`/`_ptadPushId` carry. Falls back to undefined for
	 * either field when the active session is absent or the minter
	 * epoch is unavailable — the record stays valid (the fields are
	 * optional). Never throws.
	 */
	private writerIdentity(
		writerId: import("@shared/turn-state-writer-provenance").TurnStateWriterId,
		overrideTaskId?: string,
		interruptionOccurrence?: string,
		holdReason?: string,
		terminalOutcome?: import("@shared/ExtensionMessage").TerminalOutcome,
	): import("@shared/turn-state-writer-provenance").TurnStateWriterIdentity {
		const sessionId = overrideTaskId ?? this.sessions.getActiveSession()?.sessionId
		const epoch = this.messageTranslatorState.getMinter().epoch
		return {
			writerId,
			taskId: sessionId,
			epoch,
			// ACT-CLINEMM-OPD-01-C3: the accepted interruption's expected
			// execution occurrence, when the accepted transition supplied one.
			...(interruptionOccurrence !== undefined ? { interruptionOccurrence } : {}),
			// ACT-CLINEMM-OPD-02: the committing route's canonical HOLD reason,
			// when the route is a host-owned hold. Propagated as a closed token.
			...(holdReason !== undefined ? { holdReason } : {}),
			// ACT-CLINEMM-OPD-03-C1: the CLOSED typed terminal outcome, supplied
			// ONLY for a `terminal_non_success` commit. It travels with the
			// committed phase and writer identity in ONE mutation.
			...(terminalOutcome !== undefined ? { terminalOutcome } : {}),
		}
	}

	/**
	 * ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: resolve the session
	 * id used as the myc evaluation capture bundle key.
	 *
	 * The capture bundle is keyed by the ClineMM host session id so
	 * sequential sessions produce DISTINCT bundles. When the active
	 * session is not yet installed (e.g. a very early MCP call during
	 * activation), the empty string is returned; the recorder treats an
	 * empty session id as a no-op (no bundle is created for it).
	 */
	private getEvaluationSessionId(): string {
		return this.sessions?.getActiveSession()?.sessionId ?? ""
	}

	/**
	 * ACT-CLINEMM-TEL-04 (W1): the LIVE execution identity the host
	 * actually holds RIGHT NOW.
	 *
	 * A manual incident capture may bind this as the CURRENT execution
	 * authority — and it is supplied ONLY when the host genuinely holds
	 * an active session. Without one there is no execution to name, so
	 * the capture must fall back to the retained historical evidence
	 * (or to a truthfully task-scoped subject) instead of inventing
	 * one.
	 *
	 * The dimensions are the SAME ones the completion-incident
	 * recorder stamps on its own records — `sessionId`, the shared
	 * minter `epoch`, the coordinator instance and the extension-host
	 * instance — so a live binding and a historical binding speak one
	 * identity vocabulary and can never be confused for each other.
	 *
	 * `taskId` is the task the host currently presents. That is the
	 * only task this identity may ever be attributed to: the capture
	 * refuses to bind it to a different subject.
	 */
	getLiveExecutionIdentity():
		| {
				readonly taskId: string | undefined
				readonly sessionId: string | undefined
				readonly epoch: number | undefined
				readonly coordinatorInstanceId: string | undefined
				readonly extensionHostInstanceId: string | undefined
		  }
		| undefined {
		const sessionId = this.sessions?.getActiveSession()?.sessionId
		if (!sessionId) {
			// No active session: there is no current execution to name.
			return undefined
		}
		const epoch = this.messageTranslatorState?.getMinter().epoch
		return {
			taskId: this.task?.taskId,
			sessionId,
			epoch: typeof epoch === "number" && Number.isFinite(epoch) ? epoch : undefined,
			coordinatorInstanceId: getCompletionIncidentCoordinatorInstanceId(),
			extensionHostInstanceId: getAutomaticIncidentExtensionHostInstanceId(),
		}
	}

	/**
	 * ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01.
	 *
	 * THE OPERATOR-TRIGGERED TOOLCHAIN VERIFICATION, reached from the operator
	 * control surface only. The active session's host owns the bounded producer
	 * and the host-owned observation provider; this method is a thin
	 * pass-through so the registered command can drive it. The model has no
	 * tool that reaches this and cannot supply the authorization.
	 *
	 * Returns `undefined` when there is no active session host carrying a live
	 * producer, so the caller reports an honest unavailable state rather than
	 * pretending a verification happened.
	 */
	async verifyConfiguredToolchain(options?: {
		readonly signal?: AbortSignal
	}): Promise<import("./toolchain-verification-producer").ToolchainVerificationResult | undefined> {
		const activeSession = this.sessions?.getActiveSession()
		const host = activeSession?.sdkHost as
			| { verifyConfiguredToolchain?: (options?: { readonly signal?: AbortSignal }) => Promise<unknown> }
			| undefined
		if (!host || typeof host.verifyConfiguredToolchain !== "function") return undefined
		return (await host.verifyConfiguredToolchain(options)) as
			| import("./toolchain-verification-producer").ToolchainVerificationResult
			| undefined
	}

	/**
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3)
	 * — SUBJECT-IDENTITY AMENDMENT.
	 *
	 * THE CAPTURE-TIME DECISION SNAPSHOT READER.
	 *
	 * It returns the incumbent DEC-01 decision history and accounting of
	 * the REQUESTED session's runtime, read at the moment of the call.
	 *
	 * It exists so a MANUAL incident capture, taken while the task is
	 * still EXECUTING, carries the ACTUAL CURRENTLY RETAINED decision
	 * evidence — without waiting for a controlled stop and without
	 * continuously publishing the whole history.
	 *
	 * SUBJECT BINDING (the amendment).
	 *
	 * The reader resolves the REQUESTED session and ONLY that session. It
	 * never falls back to the currently active session: the active session
	 * may be a DIFFERENT execution, and its decision history must never
	 * enter this incident.
	 *
	 * It returns `undefined` when the requested session cannot reach a
	 * live runtime — no such session, no live `AgentRuntime`, or a host
	 * that cannot surface it. The caller MUST report that as RUNTIME
	 * UNAVAILABILITY and MUST NEVER substitute an older snapshot for the
	 * current one.
	 */
	getExecutionStagnationDecisionSnapshot(sessionId: string | undefined): ExecutionStagnationDecisionSnapshot | undefined {
		if (!sessionId) {
			// No requested session: there is no subject to observe.
			return undefined
		}
		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03
		// (DEC-01-C3) — SUBJECT-IDENTITY AMENDMENT: the REQUESTED
		// session is resolved, never the currently active one.
		//
		// The session must still be the ACTIVE one to own a live
		// runtime: the host holds one live runtime per active session.
		// When the requested session is NOT the active session, there is
		// no authorized live runtime to observe, and the result is an
		// EXPLICIT unavailability — never the active session's evidence.
		const activeSession = this.sessions?.getActiveSession()
		if (!activeSession || activeSession.sessionId !== sessionId) {
			return undefined
		}
		return activeSession.sdkHost?.executionStagnationDecisionSnapshot?.(sessionId)
	}

	// Bridges SDK events to the webview's gRPC streams.
	private grpcBridge: WebviewGrpcBridge

	// Presents the Task interface that gRPC handlers expect, delegating to the
	// active SDK session.
	task?: TaskProxy

	mcpHub: McpHub
	accountService: ClineAccountService
	authService: AuthService
	ocaAuthService: OcaAuthService
	readonly stateManager: StateManager

	/**
	 * ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01:
	 * Production owner for ModelProfile state. Lazy-initialized in the
	 * constructor (after `sessions`, `providerChanges`, `taskHistory`,
	 * and `sessionRebuilds` are constructed). gRPC handlers read this
	 * field; if undefined they fall back to a defensive empty result.
	 */
	modelProfilesOwner?: ModelProfilesOwnerDeps

	// Lazy terminal manager for foreground (VS Code terminal) command execution.
	// Created on first use; shared across all sessions in this Controller's lifetime.
	// Only used in the `vscodeTerminal` execution mode — `backgroundExec` and the
	// standalone (JetBrains/CLI) host use the custom tool's SDK shell executor.
	private _terminalManager?: VscodeTerminalManager

	// Registry of in-flight foreground (VS Code terminal) command executions.
	// Owned here — not by the session — so it survives session rebuilds, which
	// recreate the tool set. Drives the "Proceed While Running" button.
	private readonly foregroundCommands = new SdkForegroundCommandCoordinator({
		onRunningChanged: () => {
			void this.postStateToWebview()
		},
	})

	// Private state kept for stub compatibility
	private backgroundCommandRunning = false
	private backgroundCommandTaskId?: string
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01:
	 * Per-job lifecycle projection. The chat-row consults this map
	 * to flip its "Backgrounded" + Cancel affordance to terminal /
	 * hidden when the authoritative CommandJob has finalized. Lives
	 * alongside the scalar `backgroundCommandRunning` /
	 * `backgroundCommandTaskId` (which drive the TaskHeader gauge).
	 *
	 * Invariant: `Object.values(this.backgroundCommandJobStates)
	 * .includes("running") === backgroundCommandRunning` (both are
	 * maintained by the same `updateBackgroundCommandState` seam).
	 */
	private backgroundCommandJobStates: Record<
		string,
		"running" | "exited" | "cancelled" | "deadline_exceeded" | "spawn_failed" | "containment_failed" | "terminal"
	> = {}
	/**
	 * ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
	 * (PHCF01 / PHCF17 -- OWNER ISOLATION):
	 *
	 * The LAUNCH-TIME OWNER SESSION ID of each job described by
	 * `backgroundCommandJobStates`.
	 *
	 * `backgroundCommandJobStates` is CONTROLLER-LEVEL and
	 * session-LESS, and it is NOT reset on task/session
	 * replacement. A job that failed containment in session S1
	 * therefore leaves a PERMANENT `containment_failed` entry
	 * behind. Consulting that map UNSCOPED lets S1's failure
	 * poison S2: a perfectly clean terminal in S2 would be
	 * misreported as `resumable` and the user's legitimate
	 * handoff denied.
	 *
	 * This map supplies the MISSING DISCRIMINATOR: the real
	 * job-owner identity (`CommandJob.ownerSessionId`, captured at
	 * job construction from the launching session). It is NOT a
	 * new global map of job STATES -- it is the owner identity of
	 * the SAME jobs the state map already describes -- and it is
	 * NOT published to the webview (no protocol field added).
	 */
	private backgroundCommandJobOwners: Record<string, string | undefined> = {}
	/**
	 * ACT-CLINEMM-TRANSIENT-CONTAINMENT-RECONCILIATION-REPAIR01
	 * (TCRR01): the jobs whose containment failure has been
	 * RECONCILED by a later authoritative `gone` observation.
	 *
	 * This is NOT a second job-state map - it is a causal
	 * ORDERING marker. It answers exactly one question:
	 * "has a LATER authoritative fact already superseded this
	 * job's terminal projection?"
	 *
	 * It exists so a DELAYED, STALE `containment_failed`
	 * publication (the runner's terminal-promise microtask,
	 * or any other late writer) CANNOT overwrite the newer
	 * reconciled projection and resurrect a containment
	 * obligation that has already been authoritatively
	 * resolved.
	 *
	 * Entries are removed when the job's projection is
	 * overwritten by a NEWER terminal publication for the same
	 * job, so the set cannot grow without bound across a long
	 * session.
	 */
	private readonly reconciledBackgroundCommandJobs = new Set<string>()
	private pendingClineAuthRetryPrompt?: string
	private pendingStartRetry?: StartRetry
	checkpointRestoreInput?: ExtensionState["checkpointRestoreInput"]

	// Timer for periodic remote config fetching (enterprise policy enforcement)
	private remoteConfigTimer?: NodeJS.Timeout
	private remoteConfigCoreIntegration?: PreparedRemoteConfigCoreIntegration
	private remoteConfigRevision = 0
	private remoteConfigAvailable = false
	private readonly remoteConfigRefreshCoordinator = new RemoteConfigRefreshCoordinator<boolean>((isCurrent) =>
		this.performRemoteConfigRefresh(isCurrent),
	)
	private resolveInitialRemoteConfigReady!: () => void
	private readonly initialRemoteConfigReady = new Promise<void>((resolve) => {
		this.resolveInitialRemoteConfigReady = resolve
	})

	// Watches user-instruction files (workflows/skills/rules), including those
	// materialized by remote config under `.cline/remote-config/`. Used to expand
	// `/workflow` and `/skill` slash commands into their instruction bodies before
	// the prompt reaches the model — the same mechanism the CLI uses in
	// `buildUserInputMessage`. The agent loop never auto-expands commands, so this
	// host-side expansion is required. Created lazily (memoized as a promise to be
	// race-free under concurrent first sends) and rebuilt if the workspace root
	// changes.
	private userInstructionService?: Promise<UserInstructionConfigService>
	private userInstructionServiceRoot?: string
	/**
	 * ACT-CLINEMM-MPS-04-C5 (W2/E03): the monotonic, bounded, observation-only
	 * occurrence sequence for trusted user-only slash expansion. Used solely to
	 * mint a scoped occurrence identity at the real expansion decision; it never
	 * enters the expanded text, a provider payload or any message.
	 */
	private userExpansionOccurrenceSeq = 0
	private isDisposed = false

	// Synchronous snapshot of getWorkspaceRoot()'s latest result, for the message
	// translator (which runs synchronously and relativizes the tool paths shown in
	// the chat view). Warmed in the constructor and refreshed on every call.
	private lastKnownWorkspaceRoot?: string
	/**
	 * ACT-CLINEMM-ALM-01-C1 (W2): bounded host-owned registry of Learn
	 * occurrences, reserved BEFORE any discretionary suppression.
	 */
	private readonly learnOccurrenceRegistry = new LearnOccurrenceRegistry()

	/**
	 * ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01:
	 * The Q5 guard chain reads pending-prompt count AUTHORITATIVELY
	 * from the canonical `ClineCore.pendingPrompts` service boundary
	 * (via `activeSession.sdkHost.pendingPrompts("count", { sessionId })`),
	 * NOT from a `RuntimeHost` primitive or any cached projection.
	 * The service operation is synchronous and is implemented by every
	 * backend that exposes `pendingPrompts` (Local, Hub, Remote).
	 *
	 * NO cache is needed and NO cache is maintained here — a wake
	 * enqueued into the queue at time T is observable to the Q5 writer
	 * at time T (same JavaScript turn), regardless of whether
	 * `getStateToPostToWebview` has run.
	 *
	 * The pre-ACT wiring went through
	 * `activeSession.sdkHost.pendingPromptsCount?.()`, which has been
	 * removed from `RuntimeHost`/`SdkSessionHost`/`VscodeSessionHost`
	 * per the upstream architecture rule that pending-prompt query/
	 * mutation semantics belong OUTSIDE the minimal `RuntimeHost`
	 * primitive vocabulary (ARCHITECTURE.md lines 454-460).
	 */
	get remoteConfig(): RemoteConfig | undefined {
		return this.remoteConfigCoreIntegration?.prepared.bundle?.remoteConfig
	}

	get remoteConfigBundle(): RemoteConfigBundle | undefined {
		return this.remoteConfigCoreIntegration?.prepared.bundle
	}

	get isRemoteConfigAvailable(): boolean {
		return this.remoteConfigAvailable
	}

	get currentRemoteConfigRevision(): number {
		return this.remoteConfigRevision
	}

	constructor(readonly context: ClineExtensionContext) {
		// StateManager must be initialized before creating the Controller
		this.stateManager = StateManager.get()
		// ACT-CLINEMM-ALM-02 (W1c): hydrate the operator's PERSISTENT GLOBAL
		// Learn preference from the durable global setting into the live
		// session-approval store. Absent/false stays the incumbent ordinary
		// behaviour; a malformed/missing value is never treated as enabled.
		this.sessionAutoApproval.setGlobalLearnPreference(
			this.stateManager.getGlobalSettingsKey("clinemmApprovalLearningEnabled") === true,
		)
		syncTelemetrySettingFromSharedGlobalSettings(this.stateManager)
		this.sdkTelemetry = createVscodeSdkTelemetryHandle()
		this.statePostDebouncer = new StatePostDebouncer({
			debounceMs: Controller.STATE_POST_DEBOUNCE_MS,
			flush: () => this.flushStateToWebview(),
		})
		this.providerConfigStore = createProviderConfigStore()
		this.providerCatalog = createProviderCatalog(this.providerConfigStore)
		this.providerConfigStoreSubscription = this.providerConfigStore.subscribe((event) => {
			this.handleProviderConfigChange(event)
		})

		// IMPORTANT: Use ~/.cline/data/settings/ for the settings directory,
		// NOT ensureSettingsDirectoryExists() which returns the VSCode extension
		// storage path (HostProvider.globalStorageFsPath/settings/). The MCP
		// settings file lives at ~/.cline/data/settings/cline_mcp_settings.json
		// (shared across VSCode, CLI, and JetBrains clients).
		this.mcpHub = new McpHub(
			() => ensureMcpServersDirectoryExists(),
			async () => {
				const settingsDir = path.dirname(resolveDefaultMcpSettingsPath())
				await fs.mkdir(settingsDir, { recursive: true })
				return settingsDir
			},
			ExtensionRegistryInfo.version,
			telemetryService,
		)
		// ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01: wire the
		// canonical MCP completion seam into the per-task tracker.
		// Outcome-aware accounting (success/error) lives at the
		// completion boundary, NOT at the pre-execution
		// `content_start(tool)` boundary (which has no outcome).
		// The observer slot is single-arity: ONE McpHub
		// `callTool()` resolution ⇒ ONE completion event ⇒ ONE
		// potential `recordMycToolCall` (filtered by toolName
		// prefix inside `observeMcpToolCompletion`).
		//
		// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: the myc
		// evaluation capture is COMPOSED into this SAME observer at
		// this SAME production owner. There is NO competing observer
		// and NO second completion event — the cardinality invariant
		// (ONE `callTool()` resolution ⇒ ONE completion observation)
		// is preserved for BOTH consumers. The capture side is a
		// strict no-op when the capture is disabled (public builds),
		// so the existing task telemetry is bit-identical.
		this.mcpHub.setMcpToolObserver((event) => {
			observeMcpToolCompletion(this.taskTelemetry, {
				// ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01
				// CORRECTION03: thread the McpHub-provided
				// serverName through to the tracker so its
				// `MYC_SERVER_NAMES` guard can reject non-myc
				// servers (e.g. a `github` server exposing a
				// `myc_recall` tool would otherwise poison the
				// counter). The SdkController does NOT pre-filter
				// here — the tracker's guard is the load-bearing
				// defense and the helper's responsibility is to
				// preserve the identity that McpHub provided.
				serverName: event.serverName,
				toolName: event.toolName,
				outcome: event.outcome,
				hasNonEmptyContent: event.hasNonEmptyContent,
			})
			// The evaluation capture observes the SAME event. The
			// session id used for the bundle key is the bound
			// session when the call was session-scoped; otherwise
			// the currently active session. The capture recorder
			// never throws and never blocks the caller's response.
			recordMycEvaluationMcpCompletion(event.sessionId ?? this.getEvaluationSessionId(), {
				...(event.callId !== undefined ? { callId: event.callId } : {}),
				toolName: event.toolName,
				...(event.durationMs !== undefined ? { durationMs: event.durationMs } : {}),
				...(event.resultCount !== undefined ? { resultCount: event.resultCount } : {}),
				...(event.outputBytes !== undefined ? { outputBytes: event.outputBytes } : {}),
				resultClass: event.outcome,
			})
		})

		// Initialize SDK-backed auth and account services.
		this.authService = AuthService.getInstance(this, this.sdkTelemetry.telemetry)
		this.ocaAuthService = OcaAuthService.initialize(this)
		this.accountService = ClineAccountService.getInstance()

		// Initialize message translator state. The mode getter styles the inferred turn-final
		// completion row (plan → yellow plan box, act → green completion box).
		this.messageTranslatorState = new MessageTranslatorState(
			undefined,
			// Provider backing the active turn — error reshaping branches on it
			// (BYOK credential guidance vs the cline sign-in card). Prefer the
			// active session's start metadata over the current settings
			// selection: a provider/mode switch made while a turn is in flight
			// changes the settings selection immediately, but the failing turn
			// still belongs to the session's provider. Provider switches always
			// start a new session, so start metadata never goes stale the way
			// a mid-task model-only switch does for models below.
			() => this.getSessionProviderId() ?? this.getActiveProviderId(),
			() => this.getDisplayedTaskMode(),
			() => this.lastKnownWorkspaceRoot,
			// Model backing the active turn — lets error reshaping recognize
			// retired cline-free/ models (the error payload itself never names one).
			// The task shim is preferred over session-start metadata: a mid-task
			// model-only switch updates the running session's model in place
			// (updateActiveSessionModel) and refreshes the shim, but never touches
			// startConfig/manifest, which would otherwise report the stale model.
			// The shim starts as "unknown" (filtered out by getTaskModelId), so
			// fresh sessions still resolve through their start metadata.
			() => this.getTaskModelId() ?? this.getSessionModelId(),
			// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
			// AUTHORITATIVE session/task identity of the active task.
			//
			// The usage observation's identity is bound at the producer seam so
			// the incident export can join the usage to its incident by
			// IDENTITY and fail closed when the identity is insufficient. The
			// ACTIVE SESSION's id is the session identity; the active task's
			// id is the task identity. Both are the incumbent authorities.
			() => ({
				sessionId: this.sessions.getActiveSession()?.sessionId,
				taskId: this.task?.taskId,
			}),
		)
		// Warm the synchronous workspace-root snapshot used for display-path
		// relativization (getWorkspaceRoot never rejects — it falls back internally).
		void this.getWorkspaceRoot()
		// Authoritative UI-mode tracker, sharing the one id/seq/epoch authority.
		//
		// ACT-CLINEMM-OPD-01: the tracker's optional pause-cause resolver is
		// wired to the host's OWN applied-stop evidence reader
		// (`resolvePauseCauseForWriter`), which reads the retained
		// abnormal-terminal snapshot of the ACTIVE session at the moment of
		// the committed write. A writer identity that alone establishes an
		// operator interruption short-circuits; every other `resumable`
		// transition either resolves an APPLIED stagnation stop or degrades
		// explicitly to `unavailable`.
		this.turnStateTracker = new TurnStateTracker(
			this.messageTranslatorState.getMinter(),
			(writerId, expectedOccurrence, holdReason) =>
				resolvePauseCauseForWriter(writerId, this.sessions.getActiveSession()?.sessionId, expectedOccurrence, holdReason),
		)
		// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION01:
		// Canonical terminal-phase observer: every transition the
		// turn-state tracker publishes is forwarded to the telemetry
		// tracker's `observeTurnPhase`, which freezes the elapsed clock
		// exactly once on `error` / `resumable` / `completed`. This is
		// the single canonical seam — sprinkling `endTask()` calls
		// through SdkController risks forgetting one terminal path.
		//
		// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION03:
		// DEFENSE-IN-DEPTH observer wrap. TurnStateTracker.set()
		// isolates listener throws internally (they cannot veto the
		// authoritative phase transition), but we ALSO wrap this
		// subscriber so any future bug in observeTurnPhase or any
		// caller-side hook added here stays contained. Telemetry must
		// remain removable without affecting task execution.
		this.attachPhaseTelemetrySubscription()
		// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: cumulative task telemetry
		// (elapsed / tool / recovery counters). Lives across the controller
		// lifetime so webview reconnect / React remount does not reset.
		// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 /
		// F5): the tracker READS the EXISTING conversation/replica epoch
		// fence (`MessageIdMinter.epoch`) so it can reject a phase write
		// that belongs to a SUPERSEDED execution epoch. This is a READ of
		// the authority the runtime already owns - no second epoch
		// counter is introduced.
		this.taskTelemetry = new TaskTelemetryTracker(
			undefined,
			() => this.messageTranslatorState.getMinter().epoch,
			// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 /
			// W3): the CAPTURE ORDER reuses the EXISTING process-wide
			// `MessageIdMinter` sequence that already orders every other
			// host-side observation. No parallel counter is introduced.
			() => this.messageTranslatorState.getMinter().nextSeq(),
		)
		// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
		// construct the host-owned notify-on-terminal coordinator.
		// The transport closure routes through
		// `activeSession.sdkHost.send({ ..., delivery: "queue" })`
		// which is the canonical PendingPromptsController.enqueue
		// path. The resolveActiveOwner closure reads the active
		// session/task from `this.sessions` (the
		// SdkSessionLifecycle instance). The coordinator is
		// disposed in `dispose()` so EPHEMERAL_ONLY is enforced
		// on extension shutdown.
		this.backgroundNotifyCoordinator = new BackgroundNotifyCoordinator({
			// ACT-CLINEMM-DJO-01 (PRODUCTION ISOLATION): the DURABLE job
			// lifecycle store is deliberately left UNBOUND in production.
			//
			// The reduced disposition HOST_CONTAINMENT_QUALIFIED_
			// DURABLE_RECOVERY_DEFERRED is accepted: recovery is disabled, and
			// with it the store's persistence serialization, delivery
			// evidence retention and bounded guard retirement all remain
			// UNQUALIFIED. Activating an unqualified persistence authority in
			// the production host would publish a durable settlement the
			// incumbent mechanisms do not enforce.
			//
			// The dependency is OPTIONAL and the coordinator's incumbent
			// behaviour is unchanged when it is absent: the containment guard
			// (`recordTerminalDisposition({ kind: "containment_failed" })`) and
			// the host completion-stop / normal result delivery
			// (`recordTerminalReceipt`) are BOTH incumbent paths that never
			// consult the store. `settleDurableReceipt` returns immediately
			// when the store is absent, so no durable-only side effect is lost.
			//
			// The implementation (`durable-job-lifecycle-store.ts`) and its
			// witnesses are PRESERVED for future development. Re-activating it
			// requires the recovery qualification this disposition defers.
			resolveActiveOwner: () => {
				const active = this.sessions?.getActiveSession()
				if (!active) {
					return undefined
				}
				return {
					sessionId: active.sessionId,
					taskId: this.task?.taskId,
				}
			},
			enqueueTerminalWake: buildSdkControllerEnqueueTerminalWake({
				getActiveSession: () => this.sessions?.getActiveSession(),
				logger: Logger,
			}),
			// ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01
			// / CORRECTION02: dual-delivery arbitration. When
			// `resolveObligation` supersedes an already-enqueued
			// wake for the same (sessionId, jobId) triple, the
			// coordinator calls this callback to remove the wake
			// from the active session's PendingPrompts queue
			// BEFORE runTurn consumes it.
			//
			// The host (this SdkController) holds the canonical
			// queue reference via the active session's sdkHost.
			// We list the session's pendingPrompts, find any
			// entry whose prompt is a wake for the target jobId
			// (parsed from the deterministic prompt prefix), and
			// call `pendingPrompts("delete", ...)` to remove it.
			discardQueuedWake: ({ sessionId, jobId }) => {
				return this.discardQueuedWakeForJobId(sessionId, jobId)
			},
			// ACT-CLINEMM-P0-POST-TERMINAL-LIFECYCLE-LIVENESS01 (PTLL01-L1):
			// Causal drain trigger. Draining the LAST owned terminal
			// obligation is the event that can satisfy every predicate the
			// deferred-completion barrier consults. Before this wiring the
			// barrier was re-evaluated from only two sites (`notifyAgentTurnDone`
			// and the background-command-state terminal-idle transition), so a
			// final `agent_turn_done` that landed while the Elm authority still
			// held on `scheduled_continuation` / `pending_prompt` re-registered
			// the marker and C10 was never attempted — the task stranded in
			// `streaming` with Working + Cancel offered indefinitely.
			//
			// This re-enters the SAME public reevaluation entry point, so the
			// full TS conservation chain still runs and the Elm completion
			// authority is still the FINAL gate. No guard is bypassed, no
			// obligation is manufactured or cleared, and there is no polling or
			// timer. Fire-and-forget: the reevaluation is async and must not
			// convert a successful `command_status` drain into an error.
			onOwnedTerminalSetDrained: () => {
				void this.sessionEvents?.reevaluateDeferredCompletionBarrier().catch((error) => {
					Logger.warn(
						`[SdkController] BCB drain-triggered completion re-evaluation failed: ${
							error instanceof Error ? error.message : String(error)
						}`,
					)
				})
			},
			// TANC-01-C1-A2 TERMINAL CLEANUP — THE PRODUCTION CONSTRUCTION SEAM.
			//
			// SDK_DEFAULT=OFF: the coordinator's intrinsic default withdrew the
			// optional suppression (`DEFERRED_NO_INCREMENTAL_BENEFIT_ESTABLISHED`).
			// DOGFOOD_DEFAULT=ON: the incumbent dogfood feature profile explicitly
			// enables it here, so an ordinary dogfood launch keeps the delivered
			// optimization reachable with NO environment variable of its own.
			// EXPLICIT_OPERATOR_OVERRIDE=RESPECTED: the registry's frozen
			// precedence means an explicit operator token — including one that
			// DISABLES suppression during dogfood — wins over the profile default.
			// Unresolved (pre-activation) resolves to OFF, i.e. the intrinsic
			// default, never to a silently enabled optimization.
			//
			// COMMITTED_HANDOFF_SETTLEMENT=ENABLED: authenticated
			// committed-tool-result settlement is NOT gated by this lever — it is
			// wired unconditionally through `onToolResultCommitted` →
			// `commitDeferredCanonicalObservations`, and every incumbent
			// settlement / discard authority stays in force in either state.
			// ACT-CLINEMM-EAC-11 (W2) — TERMINAL OBSERVATION CAUSAL CAPTURE.
			//
			// The coordinator's optional `recordNotifyDecision` sink had NO
			// production subscriber (re-verified on this HEAD): the publication
			// boundary was therefore invisible in every incident archive, and the
			// next live completion hold could only be shown to still exist — never
			// WHY a legitimate terminal observation failed to become a settled
			// obligation.
			//
			// This subscribes the sink to the INCUMBENT bounded diagnostic ring
			// (`background-job-liveness-authority`), which the incumbent dogfood
			// diagnostic profile already arms at activation. Properties:
			//   - DEFAULT_OFF / EXPLICIT_OPT_IN: the ring's own `captureEnabled`
			//     seam is the only switch. No new environment variable, no new
			//     workspace setting, no new export member.
			//   - ZERO_DISABLED_STATE_SEMANTIC_DELTA: when the ring is disarmed
			//     this callback returns immediately and allocates nothing, so the
			//     production control path is bit-for-bit unchanged.
			//   - PRIVACY_SAFE: the free-form `reason` is projected onto a bounded
			//     allowlist by `classifyTerminalObservationDecision` and the raw
			//     string is DROPPED. No commands, tool arguments, terminal output,
			//     provider payloads, task text or secrets are exported.
			//   - NO AWAITED WORK: entirely synchronous and error-isolated, so a
			//     diagnostic failure cannot alter a settlement, notification or
			//     completion outcome.
			//   - NO NEW OWNERSHIP SCHEMA: the owner relation is derived from the
			//     identities read AT this boundary and the coordinator's existing
			//     owner triple. The execution epoch is recorded as null because no
			//     authoritative epoch exists here — it is never synthesised.
			// ACT-CLINEMM-EAC-11-C1 (W2): the projection itself moved OUT of this
			// closure into the shared adapter
			// `captureTerminalObservationPublication`, which is the SAME
			// projection the executable publication witness drives real EAC-10
			// W3.1a/W3.1b `NotifyDecisionRecord` emissions through. One
			// implementation, so a witness can never qualify a classifier
			// production does not actually run.
			recordNotifyDecision: (record) => {
				const sessionAuthority = this.sessions
				const active = sessionAuthority?.getActiveSession()
				captureTerminalObservationPublication(
					record,
					terminalObservationActiveOwnerView({
						// ACT-CLINEMM-EAC-11-C1 (W2): availability is whether the
						// SESSION AUTHORITY answered, not whether a session is live.
						// An answered "no active session" is a KNOWN ABSENCE (the
						// owner-lifecycle restoration class); only an unwired host is
						// `unavailable`.
						sessionAuthorityAvailable: sessionAuthority !== undefined,
						activeSessionId: active?.sessionId ?? null,
						activeTaskId: this.task?.taskId ?? null,
					}),
				)
			},
			coalesceCommittedCanonicalObservations: resolveCommittedObservationCoalescenceEnabled(),
		})
		// ACT-CLINEMM-TERMINAL-COMPLETION-DRAIN-01 (W1) — REGISTER THE
		// OUTSTANDING-TERMINAL-OBSERVATION PROVIDER.
		//
		// The task-work-ledger module owns NO new authority: it only ASKS the
		// host which owned terminal observations are still outstanding, and
		// refuses to release a completion hold while the host reports any.
		//
		// The answer comes from the EXISTING runtime-owned authority — the same
		// `BackgroundNotifyCoordinator` providers the deferred-completion
		// barrier already consults
		// (`sdk-session-event-coordinator.ts:2898-2933`). Registering it here
		// (rather than importing the coordinator into the ledger module) keeps
		// the dependency direction one-way and leaves the ledger module
		// agnostic of the notification authority.
		//
		// The provider is OWNER-SCOPED: it answers for the exact
		// `(sessionId, taskId)` triple the ledger is bound to, so a foreign
		// owner's held observations can never hold THIS session's completion.
		setOutstandingTerminalObservationProvider((sessionId) => {
			const coordinator = this.backgroundNotifyCoordinator
			if (!coordinator) return []
			// The RUNTIME's owner triple is resolved HERE, by the host that owns
			// it: the ledger binds `taskId: sessionId`, so the ledger module
			// cannot supply the notification authority's task identity.
			const active = this.sessions?.getActiveSession()
			if (!active || active.sessionId !== sessionId) return []
			return coordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, this.task?.taskId)
		})
		// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W0): wire the
		// AUTHORITATIVE execution epoch for the TWL allocation shadow.
		//
		// The shadow's receipt is scoped to the epoch it was OBSERVED in, and
		// the consolidated Flight Recorder refuses to record a receipt whose
		// epoch was not resolved — it never records a receipt under a
		// stand-in epoch. So the epoch resolver must be wired here, by the
		// host that owns the epoch authority, exactly as the compaction
		// shadow's epochProvider is wired.
		//
		// It is resolved AT OBSERVATION TIME, inside the runtime, so a late
		// receipt is scoped to the epoch it was observed in.
		setTaskWorkLedgerSessionEpochResolver(() => this.messageTranslatorState.getMinter().epoch)
		// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01: debug-only hook
		// for the live-ext-host qualification harness. Mirrors the
		// `__clineHandleUri` precedent in extension.ts:270-272. Lets the
		// harness synthesize a structured RuntimeErrorIncident from
		// `ext.evaluate` so the wire / webview path can be exercised
		// without a real chat-driven EPERM. Gated on CLINE_CAPTURE_BROWSER
		// so it never ships in production. The hook calls the SAME
		// `handleTaskRuntimeError` closure the production
		// `VscodeSessionHost.onRuntimeError` is wired to, so it exercises
		// the exact same code path a real EPERM would.
		if (process.env.CLINE_CAPTURE_BROWSER === "1" || process.env.CLINE_CAPTURE_BROWSER === "true") {
			;(globalThis as Record<string, unknown>).__clineRecordRuntimeError = (incident: RuntimeErrorIncident) =>
				this.handleTaskRuntimeError(incident)
		}
		// ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: construct the shared
		// task-operation fence BEFORE any coordinator that consumes it.
		// One instance is shared across all participating owners.
		this.taskOperationFence = new TaskOperationFence()
		this.messages = new SdkMessageCoordinator({
			getTask: () => this.task,
			// Stamp seq/epoch on every message flowing to the webview from the shared authority.
			getMinter: () => this.messageTranslatorState.getMinter(),
		})
		this.sessionHistory = new SdkSessionHistoryLoader()
		this.sessionConfigBuilder = new SdkSessionConfigBuilder({
			stateManager: this.stateManager,
			emitHookMessage: (msg) => this.messages.emitHookMessage(msg),
			onConsecutiveMistakeLimitReached: (context) => this.interactions.handleConsecutiveMistakeLimitReached(context),
			// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01
			// (TES-OUT-01): the host's read-only observer of the runtime's
			// authoritative typed tool outcome. The identity used for the
			// join is the runtime's own `AgentToolCallPart.toolCallId` —
			// the same id the host counts on `content_start(tool)`.
			onToolRuntimeOutcome: (ctx) => {
				this.taskTelemetry.recordToolRuntimeOutcome(ctx.outcome, ctx.toolCall.toolCallId)
			},
			// ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01): the incumbent
			// observation authority, wired so the terminal facts of DEFAULT
			// (non-notify) background jobs are transported into the next model
			// request instead of requiring a model-originated `command_status`.
			// A RESOLVER is passed because this builder is constructed BEFORE the
			// coordinator exists.
			getBackgroundNotifyCoordinator: () => this.backgroundNotifyCoordinator,
			resolveObservationTaskId: () => this.task?.taskId,
		})
		this.diffEdits = new SdkDiffEditCoordinator({
			getCwd: () => this.getWorkspaceRoot(),
			isBackgroundEditEnabled: () => !!this.stateManager.getGlobalSettingsKey("backgroundEditEnabled"),
		})
		this.interactions = new SdkInteractionCoordinator({
			messages: this.messages,
			getSessionId: () => this.sessions.getActiveSession()?.sessionId ?? "",
			postStateToWebview: () => this.postStateToWebview(),
			// Share the single id/seq/epoch authority so interaction-minted ids (tool-approval
			// asks, ask_question, user_feedback) never collide with translator-minted ids.
			getMinter: () => this.messageTranslatorState.getMinter(),
			setTurnPhase: (phase, anchorTs, writerId) =>
				this.turnStateTracker.setWithWriter(phase, anchorTs, this.writerIdentity(writerId ?? "unknown-legacy-writer")),
			onToolApprovalAsk: (request) => this.diffEdits.openForApproval(request.toolCallId, request.toolName, request.input),
			// ACT-CLINEMM-ALM-03-C3 (W3): host-owned Learn SELECTION fact for
			// the PUBLICATION closure. A selected-Learn occurrence may never
			// reach the card publisher; selection is resolved from the SAME
			// host facts the effective Learn decision uses (persistent global
			// preference or an explicit per-task Learn override).
			isLearnSelected: () =>
				this.sessionAutoApproval.isGlobalLearnEnabled() ||
				isLearnConsentSelected(this.sessionAutoApproval.getOverride(this.sessions.getActiveSession()?.sessionId)),
			recordApprovedToolMessage: (toolCallId, messageTs) =>
				this.messageTranslatorState.recordApprovedToolMessageTs(toolCallId, messageTs),
			recordDeniedToolApproval: (toolCallId, toolName, reason) => {
				this.messageTranslatorState.recordDeniedToolApproval(toolCallId, toolName, reason)
				// A denied edit's executor never runs, so close its diff preview here. Covers
				// manual Reject and clearPending (task cancel/abort) in one place.
				void this.diffEdits.discardPreview(toolCallId)
			},
			// ACT-CLINEMM-EDITOR-EFFECTIVE-DESTINATION-APPROVAL01 PHASE 2:
			// Snapshot the LIVE AutoApproveBar settings for the editor +
			// apply_patch target-aware composition. Reads the same
			// persisted + session-override resolved snapshot as
			// shouldAutoApproveTool below so the toggle state matches
			// across the legacy and target-aware paths. The workspace
			// root is already wired via the existing `getCwd` option
			// below; do NOT re-declare it.
			getAutoApprovalSettings: () => {
				const persisted = this.stateManager.getGlobalSettingsKey("autoApprovalSettings") ?? DEFAULT_AUTO_APPROVAL_SETTINGS
				const sessionId = this.sessions.getActiveSession()?.sessionId
				const override = this.sessionAutoApproval.getOverride(sessionId)
				const effective = resolveEffectiveAutoApproval(persisted, override)
				return {
					editFiles: !!effective.actions.editFiles,
					editFilesExternally: !!effective.actions.editFilesExternally,
				}
			},
			// ACT-CLINEMM-UPSTREAM-SETTINGS-AUTHORITY-PARITY01:
			// Non-command tools (read/edit/browser/mcp) consult the live user
			// settings via isToolAutoApproved, matching upstream's
			// shouldAutoApproveTool wiring (v4.1.10). Command tools continue
			// to route through the canonical policy lattice via
			// evaluateCommandToolApproval below.
			//
			// ACT-CLINEMM-SESSION-AUTONOMY01:
			// The non-command path now reads the EFFECTIVE settings
			// (persisted + ephemeral session override). The override only
			// projects ordinary categories — it never bypasses hard DENY,
			// and it never mutates the persisted object.
			shouldAutoApproveTool: (request) => {
				if (isCommandTool(request.toolName)) {
					// Command tools go through evaluateCommandToolApproval
					// (canonical policy lattice) below; this hook is the
					// non-command fast path.
					return false
				}
				const autoApprovalSettings = this.stateManager.getGlobalSettingsKey("autoApprovalSettings")
				const persisted = autoApprovalSettings ?? DEFAULT_AUTO_APPROVAL_SETTINGS
				const sessionId = this.sessions.getActiveSession()?.sessionId
				const override = this.sessionAutoApproval.getOverride(sessionId)
				const effective = resolveEffectiveAutoApproval(persisted, override)
				// ACT-CLINEMM-SESSION-AUTONOMY01-CORRECTION03: project the
				// override into the MCP branch of isToolAutoApproved so a
				// task-scoped "ALL" lifts the per-tool autoApprove gate for
				// ordinary MCP tools (e.g. figma-desktop__get_metadata). The
				// global useMcp toggle is already projected true via
				// `effective`; the override now closes the per-tool gap.
				return isToolAutoApproved(request.toolName, effective, this.mcpHub, override)
			},
			// CORRECTION04 TOCTOU fix: read settings ONCE and produce one
			// atomic evaluation that carries both authority and execution constraints.
			// This eliminates the race between shouldAutoApproveTool (authority)
			// and buildCommandExecutionPlan (constraints) across the approval UI.
			evaluateCommandToolApproval: buildSdkControllerEvaluateCommandToolApproval({
				// ACT-CLINEMM-VTK-AA-01-C3-C2 (W1): the production registration
				// selects the extracted, production-owned authorization closure
				// (behavior-preserving extraction of the previous inline body).
				resolveHostAuthorization: buildSdkControllerResolveHostAuthorization({
					getPersistedAutoApprovalSettings: () => this.stateManager.getGlobalSettingsKey("autoApprovalSettings"),
					getSessionId: () => this.sessions.getActiveSession()?.sessionId,
					getOverride: (sessionId) => this.sessionAutoApproval.getOverride(sessionId),
					getAuthorityGeneration: () => this.sessionAutoApproval.getAuthorityGeneration(),
					resolveActiveTemporaryExternalCanonicalRoots: () => this.resolveActiveTemporaryExternalCanonicalRoots(),
					buildPathAuthorityEvidence: (toolInput, temporaryExternalCanonicalRoots) =>
						this.buildPathAuthorityEvidence(toolInput, temporaryExternalCanonicalRoots),
					mcpHub: this.mcpHub,
					resolveSandboxMode: resolveExperimentalSandboxMode,
				}),
				getHelper: () => sdkControllerParserHelper ?? buildProductionHelper(),
				// ACT-CLINEMM-ALM-04-C2 R1: host-authoritative task identity for
				// the Learn corpus capture scope.
				getTaskId: () => this.task?.taskId,
				getActivationGeneration: () => this.sessionAutoApproval.getAuthorityGeneration(),
				// ACT-CLINEMM-ALM-01-C1 (W2): capability-bound Learn admission
				// provider. It exposes ONLY host-owned facts: the explicit
				// Learn consent token, the envelope binding the operator's
				// selection was bound to, the currently-resolved EFFECTIVE
				// envelope (built from the SAME incumbent resolution inputs the
				// receiving CommandJobManager uses) and the
				// reserve-before-suppression occurrence registry.
				learnAdmission: {
					getLearnConsentToken: () =>
						this.sessionAutoApproval.getLearnConsentToken(this.sessions.getActiveSession()?.sessionId),
					isLearnConsentTokenValid: (token) => this.sessionAutoApproval.isLearnConsentTokenValid(token),
					getLearnEnvelopeBinding: () =>
						this.sessionAutoApproval.getLearnEnvelopeBinding(this.sessions.getActiveSession()?.sessionId),
					resolveEffectiveEnvelope: () => this.resolveLearnEffectiveEnvelope(),
					reserveOccurrence: (draft) => this.learnOccurrenceRegistry.reserve(draft),
					// ACT-CLINEMM-ALM-02 (W1c): narrow host-owned bridge from the
					// persistent global Learn consent to the per-task internal
					// binding. Awaitable readiness boundary on the positive
					// discretionary path only — no operator confirmation.
					ensureCurrentLearnBinding: () => this.ensureGlobalLearnBinding(),
					// ACT-CLINEMM-ALM-03-C2 (W2b): host-owned SELECTION fact,
					// resolved SEPARATELY from binding readiness. Learn is
					// selected when the persistent global preference is on
					// (pre-armed before task creation) or the effective
					// override is an explicit per-task Learn selection. When
					// false the seam conserves the incumbent ordinary path
					// with no Elm dependency.
					isLearnSelected: () =>
						this.sessionAutoApproval.isGlobalLearnEnabled() ||
						isLearnConsentSelected(this.sessionAutoApproval.getOverride(this.sessions.getActiveSession()?.sessionId)),
					// ACT-CLINEMM-ALM-03-C3 (W2b, FP01): the AUTHORITATIVE owner
					// the consent token / envelope binding are read for. The
					// effective Learn decision compares this against the
					// request's own session, so a stale/foreign request owner
					// never borrows the current selection.
					getLearnOwnerSessionId: () => this.sessions.getActiveSession()?.sessionId,
					// ACT-CLINEMM-ALM-03-C3 (W2b, FP05): read-only view of the
					// incumbent occurrence registry for the bounded
					// reformulation-budget truth (no new storage).
					getLearnPriorOccurrences: () => this.learnOccurrenceRegistry.all(),
				},
			}),
			getCwd: () => this.lastKnownWorkspaceRoot,
		})
		// ACT-CLINEMM-ELM-ARCHITECTURE01-E5-E6-CORRECTION01:
		// Instantiate the live shadow wiring BEFORE `new SdkSessionLifecycle`
		// because the wiring wraps `onSessionEvent` by mutating the
		// session-options object. The lifecycle reads `options.onSessionEvent`
		// lazily inside `ensureSharedHostSubscription`, so wrapping here
		// takes effect at the first event.
		this.taskStateRuntimeEventsSubscription = new CanonicalRuntimeShadowSubscription()
		this.workingContextHostCapture = new WorkingContextHostCapture()
		// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
		// (twenty-seventh-pass): wire the optional Q1..Q4 W-carrier
		// trace observer when the activation-frozen module seam
		// is ON (decision made by the central dogfood diagnostic
		// profile at extension activation; default dogfood ON,
		// default public OFF). The observer is a pure side-channel;
		// the carrier assignment semantics are unchanged.
		// See apps/vscode/src/sdk/w-carrier-trace-runtime.ts.
		if (_isWCarrierTraceEnabledModule() && typeof this.context.globalStorageUri?.fsPath === "string") {
			const traceCtx: WCarrierTraceContext = {
				workspaceState: this.context.workspaceState,
				globalStorageUri: this.context.globalStorageUri,
				subscriptions: this.context.subscriptions,
			}
			this.workingContextHostCapture.setTraceObserver((info) => {
				recordWCarrierTrace(traceCtx, {
					t: Date.now(),
					kind: "carrier_observe",
					sessionId: this.sessions?.getActiveSession()?.sessionId,
					carrierW: info.carrierW,
					eventType: info.eventType,
					snapshotW: info.snapshotW,
				})
			})
		}
		// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
		// (thirty-third-pass, attempt 2) — install the ClineMM-private
		// runtime trace observer at the Symbol.for-keyed singleton
		// slot. The Symbol identity is stable across module loads,
		// so the runtime (which reads from this slot via its
		// `notifyRuntimeWTraceObserver` method) and the bridge
		// (which writes via this helper) ALWAYS hit the SAME slot
		// regardless of how Bun's separate-entry bundling splits
		// the source graph. PROVEN by the durable built-artifact
		// regression test at
		// `sdk/packages/agents/src/agent-runtime.w-trace-built-artifact.test.ts`.
		// When the diagnostic is OFF, the install is a strict no-op.
		installRuntimeWTraceObserverForClineMM(() => this.getWCarrierTraceContext())
		this.taskStateShadowWiring = createTaskShadowHostWiring({
			// Pass a self-reference so the wiring can reach back through
			// `this.sessions` after the lifecycle is constructed. The
			// wiring calls `lifecycle.getActiveSession()` only lazily
			// (inside `observeLegacyEvent`), so the closure is safe.
			lifecycle: {
				getActiveSession: () => this.sessions?.getActiveSession(),
				setRunning: (flag) => this.sessions?.setRunning(flag),
			},
			sessionOptions: {
				mcpHub: this.mcpHub,
				telemetry: this.sdkTelemetry.telemetry,
				requestToolApproval: (request) => this.interactions.handleRequestToolApproval(request),
				askQuestion: (question, options, context) => this.interactions.handleAskQuestion(question, options, context),
				editorExecutor: (input, cwd, context) => this.diffEdits.executeEditorTool(input, cwd, context),
				applyPatchExecutor: (input, cwd, context) => this.diffEdits.executeApplyPatchTool(input, cwd, context),
				readFileExecutor: createWorkspaceFileReadExecutor(() => this.getWorkspaceRoot()),
				onSessionEvent: (event) => {
					this.sessionEvents.handleSessionEvent(event).catch((err) => {
						Logger.error("[SdkController] Failed to handle session event:", err)
					})
				},
				onSendComplete: () => undefined,
				onSendError: () => undefined,
			},
			getLegacyPhase: () => this.turnStateTracker.currentPhase,
			// ACT-CLINEMM-RUNTIME-TASK-HEADER-PROJECTION-COHERENCE-REPAIR01-CORRECTION02:
			// Sample the TurnStateTracker.seq at the moment the wiring
			// observes an event. The comparator stamps this seq on the
			// observation so the publication selectors can compare
			// within the SAME TurnState sequence domain.
			getTurnSeq: () => this.turnStateTracker.get().seq,
			getArbiterSnapshot: () => {
				// ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-F1-CANONICAL-RUNTIME-EVENT-SEAM01-ELM-02F-CORRECTION01:
				// Canonical arbiter source. The legacy mirror that
				// derived `execution` from `turnStateTracker.currentPhase`
				// is preserved as the FALLBACK only.
				//
				// Source selection (CONTRACT_2 — `?.()` only):
				//   * `this.sessions?.getActiveSession()?.sdkHost`
				//     may be absent (no active session) — no-op
				//   * `.runtimeSnapshot?.()` may be absent on
				//     Hub/Remote hosts — same path as returns-undefined
				//   * the function call may return `undefined` even
				//     when present (Local active but no
				//     `AgentRuntime` instance yet, or between runs)
				//
				// All three converge to the legacy fallback
				// (CANONICAL_MAPPER_ACCEPTS_TURN_PHASE = false, §3.2).
				//
				// The legacy phase is read ONLY in the fallback
				// branch. The canonical mapper reads ONLY from the
				// snapshot — by construction, T2_LEGACY_INDEPENDENCE
				// holds. T8_NECESSITY holds because the canonical
				// mapper is a real `AgentRuntime.snapshot()`
				// projection (not a constant/dead function).
				//
				// ACT-CLINEMM-ELM-ARCHITECTURE01-E7-LOCAL-BACKEND-ACTIVATION01-CORRECTION01 R1:
				// The selection expression is delegated to
				// `selectTaskShadowArbiterSnapshot` so the E7-PRE1
				// integration witness and the production
				// `SdkController.getArbiterSnapshot` closure share
				// the SAME selection function. There is no
				// test-side re-implementation of the selection.
				const sdkHost = this.sessions?.getActiveSession()?.sdkHost
				const sessionId = this.sessions?.getActiveSession()?.sessionId
				const canonicalSnapshot = sdkHost?.runtimeSnapshot?.(sessionId)
				return selectTaskShadowArbiterSnapshot({
					canonicalSnapshot,
					currentLegacyPhase: this.turnStateTracker.currentPhase,
				})
			},
			getRuntimeStatus: () => "running",
			now: () => Date.now(),
			onInvariantViolation: (record) => {
				Logger.error(`[SdkController] TaskStateShadow invariant violation: ${JSON.stringify(record)}`)
			},
		})
		this.sessions = new SdkSessionLifecycle({
			mcpHub: this.mcpHub,
			// ACT-CLINEMM-TDI-01-C3 (R-C2-01): THE OPERATOR-OWNED TRUSTED TOOLCHAIN
			// SELECTION from the host configuration origin.
			//
			// The lifecycle forwards it verbatim to `VscodeSessionHost.create`,
			// which is the ONE place that decides whether the ordinary admitted
			// command launch is bound to a trusted pinned toolchain.
			//
			//   configured   -> the pinned selection (version + exact identity)
			//   invalid      -> the FAIL-CLOSED selection, so the receiving
			//                   seam refuses prelaunch instead of inheriting
			//                   ambient lookup
			//   unconfigured -> undefined: the intentional legacy ambient lane
			//
			// The selection is read ONCE at composition time, so a configuration
			// revision change is observed by a fresh composition rather than
			// leaking a stale provider across revisions.
			trustedToolchainSelection: resolveTrustedToolchainSelectionForHost(),
			telemetry: this.sdkTelemetry.telemetry,
			requestToolApproval: (request) => this.interactions.handleRequestToolApproval(request),
			askQuestion: (question, options, context) => this.interactions.handleAskQuestion(question, options, context),
			// ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: consult the shared
			// task-operation fence before installing activeSession. This is
			// the load-bearing check that closes the parent race window.
			isOperationCurrent: (token) => this.taskOperationFence.isCurrent(token),
			// ACT-CLINEMM-ELM-PENDING-PROMPT-CORRELATION-REPAIR01 / CPR01:
			// Rebind the canonical runtime-event subscription when the
			// lifecycle REPLACES the active session.
			//
			// Every mode / terminal-mode / provider / MCP / auto-approval
			// rebuild flows through `SdkSessionLifecycle.replaceActiveSession`,
			// which installs a NEW `SessionRuntime`. The canonical
			// subscription is POINT_IN_TIME, so the listener attached to the
			// previous runtime goes stale and every subsequent turn's
			// `run-started` is lost -- which starves the
			// `continuation_started(promptId, runId)` join and leaves the Elm
			// completion authority holding on `pending_prompt` forever
			// (proven at the production seam by
			// `apps/vscode/src/sdk/__tests__/elm-pending-prompt-correlation-repair01.cpr01.c24-c-bridge.test.ts`).
			//
			// The identity fence is the SAME one the follow-up-resume rebind
			// uses: re-attach only if the replaced session is STILL the
			// active one at call time. A concurrent user intent that took
			// over the active slot owns the subscription; attaching here
			// would steal its listener pool.
			//
			// This is a REBIND of an observation-only seam. It changes no
			// run-whether / run-completion / continuation / queueing /
			// presentation / MCP / myc decision.
			onCanonicalRuntimeRebind: (replacedSessionId: string) => {
				const activeSessionId = this.sessions?.getActiveSession()?.sessionId
				if (activeSessionId && activeSessionId === replacedSessionId) {
					this.attachCanonicalRuntimeEventSubscription(activeSessionId)
				}
			},
			// ACT-MYC-CLINEMM02-C: session-start prime trigger. Fires
			// AFTER `activeSession` is installed by
			// `SdkSessionLifecycle.startNewSession`. Fire-and-forget —
			// the lifecycle does NOT await the returned Promise, so
			// the callTool round-trip never delays initTask/reinit.
			// Failures are recorded on the module-level recorder
			// (`myc-prime-automation.ts`) and surfaced via
			// ACT-MYC-CLINEMM02-C-CORRECTION01: RETURN the
			// `runMycPrimeOnSessionStart(...)` promise (do NOT
			// discard it via `void`) so the lifecycle's
			// `await this.options.onMycPrimeRequested?.({...})`
			// actually waits for the prime round-trip to complete
			// before returning `started`. Under the prior ACT code
			// the callback discarded the promise (`void ...`) and
			// `await undefined` returned synchronously — leaving
			// the race the reviewer flagged. Failures are recorded
			// on the module-level recorder and surfaced via
			// `ExtensionState.mycPrimeAutomation` for observability.
			onMycPrimeRequested: async ({ sessionId, cwd }) => {
				const result = await runMycPrimeOnSessionStart({
					sessionId,
					cwd,
					mcpHub: this.mcpHub,
				})
				// ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01: feed the
				// prime outcome into the per-task tracker. ONE prime
				// ⇒ ONE recordMycToolCall + ONE recordMycPrimeStatus.
				// The generic McpHub observer does NOT additionally
				// count the prime (ACT §17).
				observeMycPrimeResult(this.taskTelemetry, result)
				return result
			},
			editorExecutor: (input, cwd, context) => this.diffEdits.executeEditorTool(input, cwd, context),
			applyPatchExecutor: (input, cwd, context) => this.diffEdits.executeApplyPatchTool(input, cwd, context),
			// The SDK's built-in reader resolves relative paths against the extension
			// host's process.cwd() (usually "/"); resolve them against the workspace instead.
			readFileExecutor: createWorkspaceFileReadExecutor(() => this.getWorkspaceRoot()),
			// ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01: lifecycle callback for the
			// background `run_commands` path. Forwarded to the active session's
			// host so the run_commands tool can flip the projection when it
			// returns RUNNING / reaches a terminal state.
			//
			// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
			// (correction01 / Factory
			// HALT_MULTI_JOB_START_SIGNAL_DROPPED): the runner now fires
			// the start signal PER RUNNING job (no longer gated on
			// aggregate 0->1 cardinality) AND threads the per-job
			// terminal reason on the terminal callback. Both signatures
			// are forwarded as-is so the controller can keep its
			// per-job projection map and reason-pill rendering in sync.
			onBackgroundStateChange: (running, jobId, terminalState, _evidence, ownerSessionId) =>
				this.updateBackgroundCommandState(running, jobId, terminalState, undefined, ownerSessionId),
			// ACT-CLINEMM-ACTIVE-COMMAND-GAUGE-LIVE-PROJECTION-DISCRIMINATOR01:
			// forward the CommandJob lifecycle sink to the shared host. The
			// shared host is the live primary-session host; without this
			// wire every production CommandJob lifecycle event silently
			// drops (manager.emitCommandJobLifecycle no-ops when the sink
			// is undefined), leaving the live ⎇ N gauge hidden for the
			// entire useful lifetime of a long-running command. The 6
			// temp-host callsites at SdkController.ts:1575/1731/1768/2116/
			// 3430/3690 already wire this — closing the gap for the shared
			// host keeps the live primary-session path consistent.
			onCommandJobLifecycle: this.handleCommandJobLifecycle,
			// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
			// thread the host-owned opt-in coordinator + active
			// owner resolver through to the run_commands tool.
			backgroundNotifyCoordinator: this.backgroundNotifyCoordinator,
			resolveActiveOwner: () => {
				const active = this.sessions?.getActiveSession()
				if (!active) return undefined
				return { sessionId: active.sessionId, taskId: this.task?.taskId }
			},
			// ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
			// Per-turn ownership-recording hook. The run_commands tool
			// calls this at the same seam as
			// `backgroundNotifyCoordinator.registerMarker` (the C9
			// -> marker seam at
			// `vscode-run-commands-tool.ts:768-816`); the host
			// forwards the `jobId` to
			// `MessageTranslatorState.recordLaunchedBackgroundJob` so
			// the C10 completion-result filter can narrow the
			// over-broad `activeNotifyCount > 0` aggregate to per-job
			// ownership.
			recordLaunchedBackgroundJob: (jobId: string) => {
				this.messageTranslatorState.recordLaunchedBackgroundJob(jobId)
			},
			// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01: mirror the
			// runtime-error sink through to the shared host so the live
			// primary-session CommandJobManager surfaces structured EPERM /
			// command_containment_failed incidents to the host-owned
			// TaskTelemetryTracker (matching the 6 temp-host callsites).
			onRuntimeError: this.handleTaskRuntimeError,
			// ACT-CLINEMM-HEP-LIVE-EPOCH-PROPAGATION-01 (W1): the
			// AUTHORITATIVE execution epoch for the LIVE
			// primary-session host.
			//
			// The six temp-host callsites already forward the SAME
			// authority (the message translator's minter epoch). The
			// shared host — the host every active task runs on — did
			// not, so every live HEP compaction observation was
			// classified EPOCH_UNRESOLVED and was therefore excluded
			// from the epoch-scoped Flight Recorder.
			//
			// It is read AT OBSERVATION TIME by the shadow runtime, so a
			// receipt is scoped to the epoch the decision was observed in
			// and never to the epoch that happened to be current when the
			// evaluation finished.
			currentEpoch: () => this.messageTranslatorState.getMinter().epoch,
			onSessionEvent: (event) => {
				this.sessionEvents.handleSessionEvent(event).catch((err) => {
					Logger.error("[SdkController] Failed to handle session event:", err)
				})
			},
			// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: feed canonical
			// `tool-started` events (post chat-translation: `content_start(tool)`)
			// into the cumulative tool-call counter.
			//
			// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-IMPLEMENTATION01 (TES-IMPL-01):
			// forward the canonical `toolName` from the
			// `AgentContentStartEvent` so the tracker can fold each
			// invocation into the matching mechanism bucket
			// (`edit` / `command` / `search` / `read` / `mcp` /
			// `other`). The classification is mechanism-only — the
			// command TEXT never reaches the classifier, by
			// construction.
			//
			// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01
			// (TES-OUT-01): ALSO forward the canonical `toolCallId`
			// from the same event. That identity is the ONLY join key
			// against the typed terminal `ToolRuntimeOutcome` produced
			// by the runtime's `onToolRuntimeOutcome` hook — the tracker
			// never joins chronologically.
			//
			// CORRECTION of a stale comment: the previous revision
			// claimed that "control-plane DENY/REJECT/UNKNOWN_TOOL never
			// emit this event". That was empirically FALSE — the real
			// `AgentRuntime.executePreparedTool` emits `tool-started`
			// for EVERY prepared tool call, including the
			// pre-execution control-plane paths (policy-disabled, host
			// DENY, user reject). The counted `toolCalls` therefore
			// DOES include those calls. The V2 outcome projection
			// handles them correctly by classifying a `control_plane`
			// terminal as `unknown` (neither success nor failure) —
			// it never counts a pre-execution denial as a successful or
			// failed tool execution.
			onToolStarted: (event) => {
				this.taskTelemetry.recordToolStartedWithIdentity(event.toolName, event.toolCallId)
				// ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01
				// CORRECTION01: the previous
				// `observeMycToolStart(this.taskTelemetry,
				// event.toolName)` was removed. Outcome-aware
				// accounting moved to the canonical MCP
				// completion seam (`McpHub.setMcpToolObserver`
				// above). The pre-execution `content_start(tool)`
				// hook has no outcome; counting it as
				// `successful` made the wire read `myc 1/1` for
				// a `myc_recall` that later errored (reviewer P1
				// wrong-capture-boundary defect). The
				// `recordToolStartedWithIdentity` call above is
				// preserved — it feeds the existing
				// `mechanism` projection (cumulative counter
				// not tied to outcomes) AND the V2 runtime-outcome
				// projection (joinable by `toolCallId`).
			},
			onDidBecomeIdle: () => this.handleSessionBecameIdle(),
			beforeStartSession: () => this.ensureRemoteConfigForSessionStart(),
			getRemoteConfigIntegration: () => this.remoteConfigCoreIntegration,
			// ACT-CLINEMM-SEATBELT-NETWORK-LIVE-DOWNSTREAM-RECON01:
			// Forward the production-safeYoloCapabilitySource closure
			// (verbatim shape used by the 5 SdkController.ts
			// createTempSessionHost callsites at 1216/1324/1350/2660/2907)
			// to the shared VscodeSessionHost. Without this the live
			// primary session host swallows UI=true into the env-only
			// path and yields network="deny" regardless of the persisted
			// opt-in.
			safeYoloCapabilitySource: () => ({
				network: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowNetwork"),
				sshAgent: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowSshAgent"),
			}),
			foregroundCommands: this.foregroundCommands,
			getTerminalManager: () => {
				// Guarded by getEffectiveTerminalExecutionMode() at the read sites
				// (vscode-session-host.ts, sdk-session-config-change-coordinator.ts):
				// this factory itself is only invoked when a caller has already
				// resolved to "vscodeTerminal" mode on a real VS Code host, but
				// VscodeTerminalManager's constructor still assumes
				// vscode.window.onDidStartTerminalShellExecution exists, which the
				// standalone (JetBrains/CLI) stub does not provide.
				if (!this._terminalManager) {
					this._terminalManager = new VscodeTerminalManager()
					this.applyTerminalSettings(this._terminalManager)
					Logger.log("[SdkController] Created VscodeTerminalManager for foreground terminal execution")
				}
				return this._terminalManager
			},
			onSendStart: () => {
				this.beginProviderFailureTelemetryTurn()
			},
			// this.mode is assigned later in this constructor; the closure only
			// runs at send time, long after construction completes.
			consumeModeSwitchNotice: (sessionId) => this.mode.consumeModeSwitchNotice(sessionId),
			// ACT-CLINEMM-SESSION-AUTONOMY01-CORRECTION02: consume the user-armed
			// pre-arm at the authoritative session-id allocation site.
			consumePendingOverride: (sessionId) => this.sessionAutoApproval.consumePendingOverride(sessionId),
			onSendComplete: async () => {
				// Normal flows close their diff sessions inline; anything left here is orphaned.
				void this.diffEdits.discardAllPreviews("turn complete")

				this.postStateToWebview().catch((err) => {
					Logger.error("[SdkController] Failed to post state after turn:", err)
				})
			},
			onSendError: async (error, sessionId) => {
				// A turn failed — the UI shows error recovery (Retry / Sign In / Add Credits).
				void this.diffEdits.discardAllPreviews("turn error")
				this.turnStateTracker.setWithWriter(
					"error",
					undefined,
					this.writerIdentity("controller-on-send-error", sessionId),
				)
				const errorMessage = error instanceof Error ? error.message : String(error)
				const providerId = this.getSessionProviderId(sessionId) ?? this.getActiveProviderId()
				const isClineAuthError =
					isClineManagedProvider(providerId) &&
					(errorMessage.includes(CLINE_ACCOUNT_AUTH_ERROR_MESSAGE) ||
						errorMessage.toLowerCase().includes("missing api key") ||
						errorMessage.toLowerCase().includes("unauthorized"))

				if (isClineAuthError) {
					this.captureProviderFailure({
						sessionId,
						error,
						providerId,
						errorType: PROVIDER_FAILURE_ERROR_TYPE.AUTH,
						failurePhase: PROVIDER_FAILURE_PHASE.PREFLIGHT,
					})
					this.emitClineAuthError()
				} else if (isClineManagedProvider(providerId) && this.isClineBalanceError(errorMessage)) {
					this.captureProviderFailure({
						sessionId,
						error,
						providerId,
						errorType: PROVIDER_FAILURE_ERROR_TYPE.BALANCE,
						failurePhase: PROVIDER_FAILURE_PHASE.PREFLIGHT,
					})
					this.emitClineBalanceError(errorMessage)
				} else {
					this.captureProviderFailure({
						sessionId,
						error,
						providerId,
						errorType: PROVIDER_FAILURE_ERROR_TYPE.SEND_ERROR,
						failurePhase: PROVIDER_FAILURE_PHASE.STREAMING,
					})
					this.messages.emitSessionEvents(
						[
							{
								ts: Date.now(),
								type: "say",
								say: "error",
								text: `Agent error: ${errorMessage}`,
								partial: false,
							},
						],
						{ type: "status", payload: { sessionId, status: "error" } },
					)
				}
				this.postStateToWebview().catch(() => {})
			},
		})
		this.sessionRebuilds = new SdkSessionRebuildScheduler({ sessions: this.sessions })
		this.taskHistory = new SdkTaskHistory({
			mcpHub: this.mcpHub,
			sessions: this.sessions,
			legacyExtensionStorageDir: this.context.globalStorageUri.fsPath,
			telemetry: telemetryService,
			// History rendering mints ids from the shared authority so regenerated history ids
			// never overlap live-session ids.
			getMinter: () => this.messageTranslatorState.getMinter(),
			// Resolved lazily: the cloud coordinator is constructed after the task coordinators it depends on.
			cloud: {
				isCloudSessionId: (id) => this.cloud.isCloudSessionId(id),
				list: () => this.cloud.listHistoryRecords(),
				find: (id) => this.cloud.findHistoryRecord(id),
				delete: (id) => this.cloud.deleteSession(id),
			},
		})
		this.mode = new SdkModeCoordinator({
			stateManager: this.stateManager,
			sessions: this.sessions,
			interactions: this.interactions,
			messages: this.messages,
			sessionConfigBuilder: this.sessionConfigBuilder,
			// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
			// mode-rebuild reads the bound override from the canonical store.
			resolveSessionAutoApprovalOverride: (sessionId) => this.sessionAutoApproval.getOverride(sessionId),
			getTask: () => this.task,
			getWorkspaceRoot: () => this.getWorkspaceRoot(),
			loadInitialMessages: async (sdkHost, sessionId) =>
				(await this.sessionHistory.loadInitialMessages(sdkHost, sessionId)) ?? [],
			buildStartSessionInput,
			emitClineAuthError: () => this.emitClineAuthErrorWithTelemetry(),
			resetMessageTranslator: () => this.resetMessageTranslatorAndFence(),
			postStateToWebview: () => this.postStateToWebview(),
			getTurnPhase: () => this.turnStateTracker.currentPhase,
			setTurnPhase: (phase, anchorTs, writerId) =>
				this.turnStateTracker.setWithWriter(phase, anchorTs, this.writerIdentity(writerId ?? "unknown-legacy-writer")),
			resolveContextMentions: (text) => this.resolveContextMentions(text),
			rebuilds: this.sessionRebuilds,
			onAutoContinueStarting: () => {
				this.turnStateTracker.setWithWriter(
					"streaming",
					undefined,
					this.writerIdentity("followup-auto-continue-starting"),
				)
				this.messageTranslatorState.clearTurnOutcome()
			},
			onAutoContinueFailed: () => {
				this.turnStateTracker.setWithWriter("error", undefined, this.writerIdentity("followup-auto-continue-failed"))
			},
		})
		this.mcpTools = new SdkMcpCoordinator({
			stateManager: this.stateManager,
			sessions: this.sessions,
			messages: this.messages,
			sessionConfigBuilder: this.sessionConfigBuilder,
			getWorkspaceRoot: () => this.getWorkspaceRoot(),
			loadInitialMessages: async (sdkHost, sessionId) =>
				(await this.sessionHistory.loadInitialMessages(sdkHost, sessionId)) ?? [],
			buildStartSessionInput,
			postStateToWebview: () => this.postStateToWebview(),
			rebuilds: this.sessionRebuilds,
		})
		this.sessionAutoApprovalRebuild = new SdkSessionAutoApprovalCoordinator({
			stateManager: this.stateManager,
			sessions: this.sessions,
			messages: this.messages,
			sessionConfigBuilder: this.sessionConfigBuilder,
			sessionAutoApproval: this.sessionAutoApproval,
			getWorkspaceRoot: () => this.getWorkspaceRoot(),
			loadInitialMessages: async (sdkHost, sessionId) =>
				(await this.sessionHistory.loadInitialMessages(sdkHost, sessionId)) ?? undefined,
			buildStartSessionInput,
			postStateToWebview: () => this.postStateToWebview(),
			rebuilds: this.sessionRebuilds,
		})
		// Upstream's session-config-change coordinator (upstream-only seam).
		// It rebuilds the session through the same target-aware composition as
		// the fork's terminal-mode coordinator, so it reads the bound
		// auto-approval override from the canonical store.
		this.sessionConfigChanges = new SdkSessionConfigChangeCoordinator({
			stateManager: this.stateManager,
			sessions: this.sessions,
			messages: this.messages,
			sessionConfigBuilder: this.sessionConfigBuilder,
			// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
			// rebuild reads the bound override from the canonical store.
			resolveSessionAutoApprovalOverride: (sessionId) => this.sessionAutoApproval.getOverride(sessionId),
			getWorkspaceRoot: () => this.getWorkspaceRoot(),
			loadInitialMessages: async (sdkHost, sessionId) =>
				(await this.sessionHistory.loadInitialMessages(sdkHost, sessionId)) ?? [],
			buildStartSessionInput,
			postStateToWebview: () => this.postStateToWebview(),
			rebuilds: this.sessionRebuilds,
		})
		// The fork's terminal-execution-mode coordinator (fork-owned seam; the
		// upstream 316-line session coordinator does NOT replace it).
		this.terminalExecutionMode = new SdkTerminalExecutionModeCoordinator({
			stateManager: this.stateManager,
			sessions: this.sessions,
			messages: this.messages,
			sessionConfigBuilder: this.sessionConfigBuilder,
			// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
			// terminal-mode rebuild reads the bound override from the canonical store.
			resolveSessionAutoApprovalOverride: (sessionId) => this.sessionAutoApproval.getOverride(sessionId),
			getWorkspaceRoot: () => this.getWorkspaceRoot(),
			loadInitialMessages: async (sdkHost, sessionId) =>
				(await this.sessionHistory.loadInitialMessages(sdkHost, sessionId)) ?? [],
			buildStartSessionInput,
			postStateToWebview: () => this.postStateToWebview(),
			rebuilds: this.sessionRebuilds,
		})
		this.providerChanges = new SdkProviderChangeCoordinator({
			stateManager: this.stateManager,
			sessions: this.sessions,
			messages: this.messages,
			sessionConfigBuilder: this.sessionConfigBuilder,
			getTask: () => this.task,
			getWorkspaceRoot: () => this.getWorkspaceRoot(),
			loadInitialMessages: async (sdkHost, sessionId) =>
				(await this.sessionHistory.loadInitialMessages(sdkHost, sessionId)) ?? [],
			buildStartSessionInput,
			postStateToWebview: () => this.postStateToWebview(),
			rebuilds: this.sessionRebuilds,
		})

		// ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01:
		// Initialize the ModelProfilesOwner — the SINGLE composition
		// authority that the gRPC handlers delegate to. The owner
		// owns the lifetime of `ProfilesStore` and wires together:
		//   - ProfilesStore (durable definitions)
		//   - InstancesStore (Foundation; lazily constructed below)
		//   - SdkProviderChangeCoordinator (typed apply seam)
		//   - SdkSessionLifecycle (idle check + reconstruction)
		//   - SdkSessionConfigBuilder (typed projector lives here)
		//   - SdkSessionRebuildScheduler (fast-lane update)
		//   - StateManager.getInstanceSecret (physical secret)
		this.modelProfilesOwner = createProductionModelProfilesOwner({
			stateManager: this.stateManager,
			sessions: this.sessions,
			providerChange: this.providerChanges,
			sessionConfigBuilder: this.sessionConfigBuilder,
			sessionRebuilds: this.sessionRebuilds,
			taskHistory: this.taskHistory,
			task: () => this.task,
			getWorkspaceRoot: () => this.getWorkspaceRoot(),
			getMode: () => (this.stateManager.getGlobalSettingsKey("mode") === "plan" ? "plan" : "act"),
			getCurrentTaskProviderInstanceId: () => this.getCurrentTaskProviderInstanceId(),
			postStateToWebview: () => this.postStateToWebview(),
		})
		this.followups = new SdkFollowupCoordinator({
			stateManager: this.stateManager,
			interactions: this.interactions,
			sessions: this.sessions,
			messages: this.messages,
			taskHistory: this.taskHistory,
			sessionConfigBuilder: this.sessionConfigBuilder,
			runExclusive: (operation) => this.sessionRebuilds.runExclusive(operation),
			getTask: () => this.task,
			createTempSessionHost: () =>
				VscodeSessionHost.create({
					mcpHub: this.mcpHub,
					// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): the CURRENT execution
					// epoch, read from the SAME authority the runtime already owns. The
					// consolidated Flight Recorder scopes a record to its epoch, so the
					// shadow receipt is attributed to the epoch it was observed in.
					currentEpoch: () => this.messageTranslatorState.getMinter().epoch,
					safeYoloCapabilitySource: () => ({
						network: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowNetwork"),
						sshAgent: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowSshAgent"),
					}),
					// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
					// mirror the production wiring — every temp
					// session host should still surface runtime
					// incidents so the user-visible ⚠ N does not
					// silently reset under tool rebuild.
					onRuntimeError: this.handleTaskRuntimeError,
					onCommandJobLifecycle: this.handleCommandJobLifecycle,
					// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
					// thread the host-owned opt-in coordinator + active
					// owner resolver through to the run_commands tool.
					backgroundNotifyCoordinator: this.backgroundNotifyCoordinator,
					resolveActiveOwner: () => {
						const active = this.sessions?.getActiveSession()
						if (!active) return undefined
						return { sessionId: active.sessionId, taskId: this.task?.taskId }
					},
				}),
			getWorkspaceRoot: () => this.getWorkspaceRoot(),
			loadInitialMessages: (sessionHost, taskId) => this.sessionHistory.loadInitialMessages(sessionHost, taskId),
			buildStartSessionInput,
			resolveContextMentions: (text) => this.resolveContextMentions(text),
			isClineManagedProviderActive: () => this.isClineManagedProviderActive(),
			emitClineAuthError: () => this.emitClineAuthErrorWithTelemetry(),
			// ACT-CLINEMM-RUNTIME-EPOCH-TRANSITION-ACTIVE-TURNSTATE-REPAIR01 Strategy-B:
			// this is the ACTUAL active ask-response seam. SdkFollowupCoordinator
			// invokes this callback at `continueIdleSession()` (the post-ask-response
			// active-continuation path) and `resumeSessionFromTask()` (the resume path).
			// Both are preceded by the `controller-ask-response` `streaming` write in
			// SdkController.askResponse, so the fence must preserve `streaming` across
			// the epoch transition.
			resetMessageTranslator: () => this.resetMessageTranslatorAndFence("streaming"),
			postStateToWebview: () => this.postStateToWebview(),
			onResumeFailed: () => {
				this.turnStateTracker.setWithWriter("error", undefined, this.writerIdentity("followup-on-resume-failed"))
			},
			onFollowUpAbandoned: () => {
				// Settle the streaming phase askResponse pre-set, unless a turn
				// (for example on the newly displayed task) has actually started.
				if (this.turnStateTracker.currentPhase === "streaming" && !this.sessions.getActiveSession()?.isRunning) {
					this.turnStateTracker.setWithWriter("idle", undefined, this.writerIdentity("followup-on-follow-up-abandoned"))
				}
			},
			// ACT-CLINEMM-FOLLOWUP-RESUME-SUBSCRIPTION-PARITY01-CORRECTION02:
			// Close D2c_PATH_ASYMMETRY with the real identity fence.
			//
			// The follow-up resume seam
			// (`SdkFollowupCoordinator.resumeSessionFromTask`) creates a
			// new `SessionRuntime` under the same logical session id via
			// `sessions.startNewSession(...)`. The lifecycle disposes the
			// previous agent's listeners as part of that call, so the
			// canonical subscription's listener pool — last attached at
			// the prior session's start — becomes stale. Re-attach via
			// the same seam used by `reinitExistingTaskFromId`.
			//
			// CORRECTION02 contract (replaces the earlier "attach whoever
			// is currently active" no-arg callback): the coordinator
			// passes the RESUMED session id; this body re-attaches only
			// if `getActiveSession().sessionId` AT CALL TIME still
			// matches that resumed id. If a concurrent user intent has
			// taken over the active session between `startNewSession`
			// resolving and the callback firing, the ids will disagree
			// and we skip the re-attach (the new intent owns the active
			// slot — attaching here would steal its listener pool).
			onCanonicalRuntimeRebind: (resumedSessionId) => {
				const activeSessionId = this.sessions.getActiveSession()?.sessionId
				if (activeSessionId && activeSessionId === resumedSessionId) {
					this.attachCanonicalRuntimeEventSubscription(activeSessionId)
				}
			},
			// ACT-CLINEMM-OPD-01-C9-C2 — TRUSTED SAME-TASK RESUME ACTIVATION.
			//
			// The same-task Resume/follow-up routes
			// (`SdkFollowupCoordinator.continueIdleSession` in-place continuation
			// and `resumeSessionFromTask` history rebuild) dispatch the successor
			// directly and never emit `pending_prompt_submitted`. Without this
			// supersession the predecessor run's accepted-owner authority survived
			// into the successor, so its own independently identified
			// `iteration_start` could not bind and its authentic terminal was
			// rejected at the admission fence (the incident post-terminal Working).
			// Reuses the SAME trusted-activation authority kernel as the C9
			// task-start writers — no new store, counter or epoch-derived binding.
			onTrustedTaskActivation: () => this.sessionEvents?.notifyTrustedTaskActivation(),
		})
		this.taskControl = new SdkTaskControlCoordinator({
			sessions: this.sessions,
			interactions: this.interactions,
			messages: this.messages,
			taskHistory: this.taskHistory,
			taskOperationFence: this.taskOperationFence,
			// ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01: the read-only,
			// subject-checked TASK-timing capture for the CANCELLED subject.
			captureTerminalTaskTiming: (subjectSessionId) => this.captureTerminalTaskTimingForSubject(subjectSessionId),
			getTask: () => this.task,
			setTask: (task) => {
				this.task = task
			},
			onAskResponse: (text, images, files, approvalRequestId) => this.askResponse(text, images, files, approvalRequestId),
			resetMessageTranslator: () => this.resetMessageTranslatorAndFence(),
			// Bump the epoch synchronously before abort so straggler events from the cancelled
			// turn carry the old epoch and are dropped by the webview. The resumable phase is set
			// in SdkController.cancelTask before this runs.
			raiseCancelFence: () => {
				this.messageTranslatorState.clearApprovedToolMessageTs()
				this.messageTranslatorState.getMinter().bumpEpoch()
			},
			setTurnPhase: (phase, anchorTs, writerId) =>
				this.turnStateTracker.setWithWriter(phase, anchorTs, this.writerIdentity(writerId ?? "unknown-legacy-writer")),
			// ACT-CLINEMM-P0-POST-TERMINAL-LIFECYCLE-LIVENESS01 (PTLL01-L2): read the
			// committed phase so the Cancel recovery transition can tell a truthful
			// `resumable` recovery apart from an ALREADY-committed terminal phase.
			getTurnPhase: () => this.turnStateTracker.currentPhase,
			postStateToWebview: () => this.postStateToWebview(),
			rebuilds: this.sessionRebuilds,
			clearTaskSettings: () => this.stateManager.clearTaskSettings(),
		})
		this.taskStart = new SdkTaskStartCoordinator({
			stateManager: this.stateManager,
			sessions: this.sessions,
			messages: this.messages,
			taskHistory: this.taskHistory,
			sessionConfigBuilder: this.sessionConfigBuilder,
			// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (F2
			// continuation): the AUTHORIZED task-admission lifecycle the
			// observation runtime is re-opened through. `initTask` is the only
			// place that mints/adopts the session id a task runs under, so it
			// is the seam that pairs with `clearTask` (the retirement seam
			// wired below in `clearTask`).
			beginTaskObservationLifecycle: (taskId) => filesystemPermissionObservationRuntime.beginTask(taskId),
			// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
			// CAI-01B production seam — peek the armed override so the
			// capability derivation sees the user's "ALL — this task" intent.
			// The peek happens BEFORE consumePendingOverride at session-id
			// allocation; both peek and consume go through the canonical
			// SessionAutoApprovalStore (this.sessionAutoApproval).
			resolveSessionAutoApprovalOverride: () => this.sessionAutoApproval.peekArmed(),
			// ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01-CORRECTION01
			// (C4 FACTORY_RESUME_EFFECTIVE_CONNECTION):
			// Production owner resolves the typed
			// `ProviderConfigurationInstance` from the active profile
			// binding (resume precedence: task binding > default; new
			// task precedence: default only). When the owner returns
			// a typed instance, `SdkSessionConfigBuilder.build`
			// routes through the typed projector — the legacy
			// StateManager.getApiConfiguration() path is BYPASSED.
			resolveProviderInstanceTyped: ({ historyItem, isResume, modelProfileId }) => {
				// ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01-CORRECTION02
				// (C6 BOUND_PROFILE_MISSING_INSTANCE_FAIL_CLOSED):
				// When no owner is wired, treat as NONE_BOUND (legacy
				// fallback to ApiConfiguration is correct). The factory
				// handles the NONE_BOUND case via the
				// `resolveProviderInstanceTyped` discriminated result.
				//
				// ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01: an EXPLICIT
				// run-scoped selection is resolved even when the owner is
				// absent — it MUST fail CLOSED (an explicit
				// `unknown_profile`), never silently fall back to the
				// default profile, because that would start the run on a
				// model the caller did not ask for.
				if (!this.modelProfilesOwner) {
					return modelProfileId !== undefined
						? ({
								kind: "BOUND_BUT_BROKEN",
								reason: "unknown_profile",
								profileId: modelProfileId,
								profileName: modelProfileId,
								referencedInstanceId: undefined,
							} as const)
						: ({ kind: "NONE_BOUND" } as const)
				}
				const defaultProfileId = this.modelProfilesOwner.getDefaultProfileId?.()
				return (
					this.modelProfilesOwner.resolveActiveInstanceTyped?.({
						historyItem,
						isResume,
						defaultProfileId,
						...(modelProfileId !== undefined ? { modelProfileId } : {}),
					}) ?? ({ kind: "NONE_BOUND" } as const)
				)
			},
			// ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: share the same
			// task-operation fence with SdkTaskControlCoordinator and
			// SdkSessionLifecycle so the latest-user-intent-wins invariant
			// spans all three owners.
			taskOperationFence: this.taskOperationFence,
			buildStartSessionInput,
			createHistoryItemFromSession,
			clearTask: async () => {
				this.pendingStartRetry = undefined
				await this.taskControl.clearTask()
			},
			// ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: internal clearTask
			// performed under the operation's token. Used by
			// SdkTaskStartCoordinator.initTask's internal clear step so
			// it does NOT self-supersede.
			clearTaskForOperation: async (token: number) => {
				this.pendingClineAuthRetryPrompt = undefined
				await this.taskControl.clearTaskForOperation(token)
			},
			setTask: (task) => {
				this.task = task
			},
			onAskResponse: (text, images, files, approvalRequestId) => this.askResponse(text, images, files, approvalRequestId),
			onCancelTask: () => this.cancelTask(),
			getWorkspaceRoot: () => this.getWorkspaceRoot(),
			createTempSessionHost: () =>
				VscodeSessionHost.create({
					mcpHub: this.mcpHub,
					// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): the CURRENT execution
					// epoch, read from the SAME authority the runtime already owns. The
					// consolidated Flight Recorder scopes a record to its epoch, so the
					// shadow receipt is attributed to the epoch it was observed in.
					currentEpoch: () => this.messageTranslatorState.getMinter().epoch,
					safeYoloCapabilitySource: () => ({
						network: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowNetwork"),
						sshAgent: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowSshAgent"),
					}),
					// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
					// mirror the production wiring.
					onRuntimeError: this.handleTaskRuntimeError,
					onCommandJobLifecycle: this.handleCommandJobLifecycle,
					// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
					// thread the host-owned opt-in coordinator + active
					// owner resolver through to the run_commands tool.
					backgroundNotifyCoordinator: this.backgroundNotifyCoordinator,
					resolveActiveOwner: () => {
						const active = this.sessions?.getActiveSession()
						if (!active) return undefined
						return { sessionId: active.sessionId, taskId: this.task?.taskId }
					},
				}),
			loadInitialMessages: (reader, taskId) => this.sessionHistory.loadInitialMessages(reader, taskId),
			resolveContextMentions: (text) => this.resolveContextMentions(text),
			isClineManagedProviderActive: () => this.isClineManagedProviderActive(),
			emitClineAuthError: (task) => this.emitClineAuthErrorWithTelemetry(task),
			// ACT-CLINEMM-DOGFOOD-CORRECTION04-CORRECTION02: the canonical
			// new-task → streaming writer is `SdkTaskStartCoordinator`,
			// which calls this callback at the lifecycle boundary (after
			// the inner `clearTask()` ran and after `startNewSession`
			// resolves). We inject it here so the coordinator writes
			// through this controller's shared `turnStateTracker` — no
			// other site in this controller writes "streaming" for the
			// new-task or resume lifecycle.
			setTurnPhase: (phase, anchorTs, writerId) =>
				this.turnStateTracker.setWithWriter(phase, anchorTs, this.writerIdentity(writerId ?? "unknown-legacy-writer")),
			// ACT-CLINEMM-OPD-01-C9 — TRUSTED ACTIVATION BOUNDARY: a genuine
			// new-task or resume activation supersedes any predecessor
			// accepted-owner authority in the session-event coordinator BEFORE
			// the successor's own runtime start identity binds. Closes the
			// reused-controller / fresh-task route (writers
			// `task-start-init-task` / `task-start-reinit-existing-task`) that
			// never emits `pending_prompt_submitted`.
			onTrustedTaskActivation: () => this.sessionEvents?.notifyTrustedTaskActivation(),
			captureProviderApiError: (event) => this.captureProviderFailure(event),
			postStateToWebview: () => this.postStateToWebview(),
		})
		this.cloudSessions = new CloudSessionsService({
			getAuthToken: () => this.authService.getAuthToken(),
			getActiveOrganizationId: () => this.authService.getActiveOrganizationId(),
		})
		const getAccountScope = () => {
			const userId = this.authService.getInfo().user?.uid
			return userId ? `${userId}:${this.authService.getActiveOrganizationId() ?? ""}` : undefined
		}
		this.cloudTaskTarget = new SdkCloudTaskTarget({
			cloudSessions: this.cloudSessions,
			stateManager: this.stateManager,
			getAccountScope,
			getWorkspaceRoot: () => this.lastKnownWorkspaceRoot,
			postStateToWebview: () => this.postStateToWebview(),
		})
		this.cloud = new SdkCloudSessionCoordinator({
			cloudSessions: this.cloudSessions,
			stateManager: this.stateManager,
			sessions: this.sessions,
			sessionConfigBuilder: this.sessionConfigBuilder,
			messages: this.messages,
			getMinter: () => this.messageTranslatorState.getMinter(),
			getTask: () => this.task,
			setTask: (task) => {
				this.task = task
			},
			onAskResponse: (text, images, files, approvalRequestId) => this.askResponse(text, images, files, approvalRequestId),
			onCancelTask: () => this.cancelTask(),
			clearTask: async () => {
				this.pendingStartRetry = undefined
				return this.taskControl.clearTaskWithFence()
			},
			onStartFailed: (task, input) => this.offerCloudStartRetry(task, input),
			claimTaskViewGeneration: () => this.taskControl.claimTaskViewGeneration(),
			requestToolApproval: (request) => this.interactions.handleRequestToolApproval(request),
			getAuthToken: () => this.authService.getAuthToken(),
			isSignedIn: () => !!this.authService.getInfo().user?.uid,
			isEnabled: () => isCloudSessionsFeatureEnabled(),
			resetMessageTranslator: () => this.resetMessageTranslatorAndFence(),
			setTurnPhase: (phase, anchorTs) => this.turnStateTracker.set(phase, anchorTs),
			clearTurnOutcome: () => this.messageTranslatorState.clearTurnOutcome(),
			postStateToWebview: () => this.postStateToWebview(),
			showChatView: async () => {
				const { sendChatButtonClickedEvent } = await import("@core/controller/ui/subscribeToChatButtonClicked")
				await sendChatButtonClickedEvent()
			},
			invalidateHistoryCache: () => this.taskHistory.invalidateCache(),
			resolveContextMentions: (text) => this.resolveContextMentions(text),
			telemetry: this.sdkTelemetry.telemetry,
			pendingStartsDir: path.join(resolveDataDirFromEnv(), "cloud-pending-starts"),
			getAccountScope,
			loadCloudModels: () =>
				loadCloudModels(ClineEnv.config().apiBaseUrl, {
					isOrganizationSession: !!this.authService.getActiveOrganizationId(),
					fetchImpl: fetch,
				}),
			// ClinePass bills the personal account; organization cloud sessions don't get it.
			checkClinePassSubscription: async () =>
				this.authService.getActiveOrganizationId() ? false : this.accountService.fetchClinePassSubscribedRPC(),
		})
		// Every account change, whichever path requests it, tears down the
		// previous account's cloud task and connections first and holds cloud
		// reads until the change has settled.
		this.accountService.onAccountChange((change) => this.cloud.reset(change))
		this.compaction = new SdkCompactionCoordinator({
			stateManager: this.stateManager,
			sessions: this.sessions,
			rebuilds: this.sessionRebuilds,
			messages: this.messages,
			taskHistory: this.taskHistory,
			sessionConfigBuilder: this.sessionConfigBuilder,
			getDisplayedTaskId: () => this.task?.taskId,
			createTempSessionHost: () =>
				VscodeSessionHost.create({
					mcpHub: this.mcpHub,
					// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): the CURRENT execution
					// epoch, read from the SAME authority the runtime already owns. The
					// consolidated Flight Recorder scopes a record to its epoch, so the
					// shadow receipt is attributed to the epoch it was observed in.
					currentEpoch: () => this.messageTranslatorState.getMinter().epoch,
					safeYoloCapabilitySource: () => ({
						network: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowNetwork"),
						sshAgent: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowSshAgent"),
					}),
					// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
					// mirror the production wiring.
					onRuntimeError: this.handleTaskRuntimeError,
					onCommandJobLifecycle: this.handleCommandJobLifecycle,
					// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
					// thread the host-owned opt-in coordinator + active
					// owner resolver through to the run_commands tool.
					backgroundNotifyCoordinator: this.backgroundNotifyCoordinator,
					resolveActiveOwner: () => {
						const active = this.sessions?.getActiveSession()
						if (!active) return undefined
						return { sessionId: active.sessionId, taskId: this.task?.taskId }
					},
				}),
			loadInitialMessages: (reader, taskId) => this.sessionHistory.loadInitialMessages(reader, taskId),
			getWorkspaceRoot: () => this.getWorkspaceRoot(),
			postStateToWebview: () => this.postStateToWebview(),
			// ACT-CLINEMM-POST-COMPACTION-W-BAR-REFRESH-RECON01
			// (PASS POST_COMPACTION_PUBLICATION_REPAIRED):
			// Surface the post-compaction W through the
			// already-wired `WorkingContextHostCapture` carrier
			// using the transport-only `setLatest` seam added to
			// the carrier as part of this ACT. Carrier assignment
			// semantics (UNDEFINED_W_STALE_REUSE = FORBIDDEN) are
			// preserved verbatim — no event synthesis, no
			// estimator recompute; the carrier's fail-closed
			// assignment handles publication.
			//
			// This closes the live-UI gap where the persistent
			// top bar stays at ≈412.7k after a manual compaction
			// that produces a 29.6k divider.
			publishPostCompactionW: (w: number) => {
				this.workingContextHostCapture.setLatest(w)
			},
			// ACT-CLINEMM-COMPACTION-STATE-AUTHORITY01: the compaction
			// coordinator drives the SAME canonical turn-phase tracker
			// every other coordinator uses — no second authority.
			getTurnState: () => this.turnStateTracker.get(),
			setTurnPhase: (phase, anchorTs, writerId) =>
				this.turnStateTracker.setWithWriter(phase, anchorTs, this.writerIdentity(writerId ?? "unknown-legacy-writer")),
			// ACT-CLINEMM-COMPACTION-LEGACY-TURNSTATE-COHERENCE01-CORRECTION02:
			// the bounded restore policy delegates to the canonical
			// authority composition via `createCanonicalRestorePhaseCallback`
			// (frozen by CLTCC13). The composition mirrors
			// `selectTaskHeaderPresentation` (the existing architectural
			// precedent for resolving `compacting` + `awaiting_followup`)
			// but returns just the phase value for the legacy writer.
			//
			// Why this composition (not the bare
			// `taskStateShadowWiring?.getLastObservedShadowPhase()`):
			//
			//   `TaskState.projectTurnState(model)` is NOT host-aware. The
			//   canonical shadow's projection collapses
			//   `idle + awaitingFollowup=true` to `"idle"`, losing the
			//   user-owned `awaiting_followup` distinction the LIVE bug
			//   family depends on. The
			//   `selectTaskHeaderPresentation` helper at
			//   `task-state-shadow-arbiter-mapper.ts` already documents
			//   and applies the same fix for TaskHeader; the compaction
			//   restore needs the same override.
			//
			// The composition reads the legacy `turnStateTracker.currentPhase`
			// for the two host-owned phases (`compacting` /
			// `awaiting_followup`) and falls back to the canonical shadow
			// projection for the other six. When the canonical shadow is
			// absent (Hub/Remote hosts without a shadow wiring, fresh
			// install before the first runtime event), the helper returns
			// `undefined`; the coordinator's `unavailable != idle` policy
			// preserves the entry phase in that branch.
			getCanonicalRestorePhase: createCanonicalRestorePhaseCallback({
				getCanonicalShadowPhase: () => this.taskStateShadowWiring?.getLastObservedShadowPhase(),
				getCurrentLegacyPhase: () => this.turnStateTracker.currentPhase,
			}),
		})
		this.sessionEvents = new SdkSessionEventCoordinator({
			messageTranslatorState: this.messageTranslatorState,
			sessions: this.sessions,
			messages: this.messages,
			taskHistory: this.taskHistory,
			stateManager: this.stateManager,
			// ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01: the read-only,
			// subject-checked TASK-timing capture for the completed / failed report.
			captureTerminalTaskTiming: (subjectSessionId) => this.captureTerminalTaskTimingForSubject(subjectSessionId),
			getTask: () => this.task,
			postStateToWebview: () => this.postStateToWebview(),
			// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the
			// host-owned duration accounting persistence seam. The
			// coordinator READS the tracker's persistence projection
			// only — the accounting authority is the `TurnStateTracker`
			// phase stream, and the coordinator never mutates it.
			persistDurationAccounting: (taskId, record, captureSeq) => this.persistDurationAccounting(taskId, record, captureSeq),
			// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
			// make the captured incident DURABLE at the authoritative
			// boundary that produced it — not only at a task switch or a
			// deactivation.
			//
			// The write is FIRE-AND-FORGET: a slow or failing disk can
			// NEVER block task execution, and a failure is counted rather
			// than thrown.
			persistIncident: (incident) => {
				void persistAutomaticIncident(this.context, incident).catch((error) => {
					Logger.warn(
						`[AICE01] could not persist the incident ${incident.incidentId}: ${error instanceof Error ? error.message : String(error)}`,
					)
				})
			},
			setTurnPhase: (phase, anchorTs, writerId, interruptionOccurrence, holdReason, terminalOutcome) => {
				this.turnStateTracker.setWithWriter(
					phase,
					anchorTs,
					this.writerIdentity(
						writerId ?? "unknown-legacy-writer",
						undefined,
						interruptionOccurrence,
						holdReason,
						terminalOutcome,
					),
				)
				// ACT-CLINEMM-OPD-03-C3 — W2c: make the TERMINAL disposition
				// DURABLE so the host Resume guard can reject a same-occurrence
				// resume after a restart / history reopen (the committed phase
				// itself is process-local). Fire-and-forget and REPORTED: a
				// failing disk must never block the lifecycle commit, and a
				// failure is logged rather than represented as a persist.
				if (phase === "terminal_non_success" && terminalOutcome !== undefined) {
					this.persistTerminalDisposition(terminalOutcome, interruptionOccurrence)
				}
			},
			getTurnPhase: () => this.turnStateTracker.currentPhase,
			// ACT-CLINEMM-EAC-07-C1-CONTINUATION-02 (W1): CONNECT the coordinator's
			// own completion-authority decision to the production durable recorder.
			//
			// The coordinator OBSERVES a hold (the marker it registers) or a commit
			// (the promotion it performs) and asks the ACTIVE session host to make
			// that decision durable. This is the smallest typed integration: the
			// coordinator does NOT depend on the whole controller — only on this
			// purpose-bound callback — and the recorder observes authority decisions
			// without creating them.
			recordCompletionProvenance: (provenance) => {
				const sdkHost = this.sessions?.getActiveSession()?.sdkHost
				const recorder = sdkHost?.recordCompletionProvenance?.bind(sdkHost)
				if (!recorder) {
					// A host that cannot make the decision durable must SAY SO — never
					// report a fabricated durable success.
					return Promise.resolve({ kind: "unsupported", reason: "host_record_completion_provenance_unavailable" })
				}
				return recorder(provenance)
			},
			// ACT-CLINEMM-P0-POST-TERMINAL-WORKING-CANCEL-REPRO01-CORRECTION01-PROMPT-ORIGIN01
			// / B2PO01: the writer identity of the CURRENTLY COMMITTED phase.
			//
			// The turn-complete straggler guard must distinguish a CANCEL's
			// `resumable` (which it preserves) from a BCB-hold `resumable`
			// (which it yields to). The predecessor carried that distinction
			// in a coordinator-private boolean, which the production CANCEL
			// path — which writes the tracker DIRECTLY, never through the
			// coordinator — left stale. Reading the fact from the committed
			// writer identity makes the classification self-consistent: the
			// cancel's write replaces the identity in the SAME mutation as
			// the phase, so the guard reactivates immediately.
			getTurnPhaseWriterId: () => this.turnStateTracker.currentWriterId,
			// ACT-CLINEMM-ELMIZE-P1-COMPLETION-TERMINAL-QUEUE-CONVERGENCE01:
			// CTQC01 bounded host correlation accessor. The same
			// `liveTools` projection that the
			// `buildSdkControllerEnqueueCompletionContinuation`
			// callback uses for the capability projection is also
			// exposed at the SdkSessionEventCoordinator level so
			// the bounded correlation guard at the BCB
			// re-registration site can consult the live tool
			// registry. When the registry does not include
			// `command_status`, the guard publishes a SINGLE typed
			// blocked outcome (`reason: "observation_unavailable"`)
			// and stops re-firing the coalesced continuation.
			liveTools: () => {
				const active = this.sessions?.getActiveSession()
				const sid = active?.sessionId
				return sid ? active?.sdkHost?.liveTools?.(sid) : undefined
			},
			captureProviderApiError: (event) => this.captureProviderFailure(event),
			beginProviderFailureTelemetryTurn: () => this.beginProviderFailureTelemetryTurn(),
			// ACT-CLINEMM-RUNTIME-TASK-PROGRESSION-RECON01 / Q5
			// composition seam (resume Waiting Q5 RED/repair):
			// thread the per-owner background-job liveness query
			// through to the coordinator so the `done-without-
			// completion` branch can suppress `awaiting_followup`
			// when the active session still owns a RUNNING job.
			// Reaches the host-only `VscodeSessionHost` method via
			// the same duck-typed cast pattern used for
			// `cancelBackgroundCommand` (see cancelBackgroundCommand
			// at SdkController.ts:2794). Returns `false` when the
			// active session host does not implement the method
			// (Hub/Remote omit it by design - same absence semantic
			// as `cancelBackgroundCommand`).
			hasRunningBackgroundJobForOwner: (ownerSessionId) => {
				const activeSession = this.sessions.getActiveSession()
				if (!activeSession) return false
				const host = activeSession.sdkHost as
					| (VscodeSessionHost & {
							hasRunningBackgroundJobForOwner?: (sessionId: string | undefined) => boolean
					  })
					| undefined
				if (!host || typeof host.hasRunningBackgroundJobForOwner !== "function") {
					return false
				}
				return host.hasRunningBackgroundJobForOwner(ownerSessionId)
			},
			// ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
			// (PHCF01): thread the host-owned PER-JOB background-command
			// terminal projection into the coordinator so the
			// deferred-handoff decision can distinguish a clean
			// terminal from a FAILED CONTAINMENT.
			//
			// The `hasRunningBackgroundJobForOwner` query is an
			// ACTIVE-MAP CARDINALITY question: it answers "is the
			// active map empty?" but CANNOT answer "was the process
			// group reaped?" -- the `CommandJobManager` removes a
			// job from the active map on BOTH the clean path AND
			// the containment-failure path. This adapter returns the
			// EXISTING per-job projection map (already maintained by
			// `updateBackgroundCommandState` and already published to
			// the webview), so the coordinator can read the exact
			// terminal reason (`containment_failed` vs the clean
			// classes) at the decision boundary.
			//
			// NO new state and NO new protocol field: this is the
			// same map the host already owns.
			getBackgroundCommandJobStates: () => this.backgroundCommandJobStates,
			// ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
			// (PHCF01 / PHCF17 -- OWNER ISOLATION): thread the
			// OWNER SESSION ID of each job so the deferred-handoff
			// decision can scope the containment check to the jobs
			// OWNED BY THE ACTIVE SESSION.
			//
			// `backgroundCommandJobStates` is CONTROLLER-LEVEL and
			// session-LESS and is NOT reset on task/session
			// replacement, so a `containment_failed` entry left
			// behind by a PREVIOUS session would otherwise poison
			// the NEXT session's deferred handoff (a clean terminal
			// misreported as `resumable`, denying the user their
			// legitimate handoff).
			//
			// This is the real job-owner identity
			// (`CommandJob.ownerSessionId`) captured at launch time.
			// NO new global map of job STATES and NO new protocol
			// field is introduced.
			getBackgroundCommandJobOwners: () => this.backgroundCommandJobOwners,
			// ACT-CLINEMM-BACKGROUND-COMMAND-OWNER-CORRELATION-CAPTURE01:
			// thread the INTERNAL read-only ownership-snapshot accessor
			// into the coordinator so the Q5 BOCOR diagnostic can
			// mechanically classify the LIVE owner correlation as
			// OC1 / OC2 / OC3 / contradiction. Returns `[]` when the
			// active session host does not implement the method
			// (Hub/Remote omit it by design - same absence semantic as
			// `cancelBackgroundCommand`).
			getActiveJobOwnershipSnapshot: () => {
				const activeSession = this.sessions.getActiveSession()
				if (!activeSession) return []
				const host = activeSession.sdkHost as
					| (VscodeSessionHost & {
							getActiveJobOwnershipSnapshot?: () => ReadonlyArray<{
								readonly jobId: string
								readonly state: import("./command-job-manager").CommandJobState
								readonly ownerSessionId: string | undefined
							}>
					  })
					| undefined
				if (!host || typeof host.getActiveJobOwnershipSnapshot !== "function") {
					return []
				}
				return host.getActiveJobOwnershipSnapshot()
			},
			// ACT-CLINEMM-BACKGROUND-COMMAND-LIVENESS-AUTHORITY-SPLIT01:
			// thread the active session's `sdkHost` instance into the
			// coordinator so the BJLA diagnostic can derive the
			// managerInstance / hostInstance correlation tokens at
			// the Q5 boundary. Returns `undefined` when no active
			// session host is wired (test paths).
			getActiveSessionHost: () => {
				const activeSession = this.sessions.getActiveSession()
				if (!activeSession) return undefined
				return { sdkHost: activeSession.sdkHost }
			},
			// ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01:
			// Thread the canonical autonomous-work projection into the
			// coordinator's Q5 guard chain.
			//
			// `getPendingPromptCount` reads the AUTHORITATIVE count
			// directly from the `ClineCore.pendingPrompts` service
			// boundary (via
			// `activeSession.sdkHost.pendingPrompts("count", { sessionId })`),
			// which every backend implementing `PendingPromptsServiceApi`
			// provides as a synchronous operation. The synchronous
			// authoritative accessor eliminates the historical race
			// (CORRECTION01 cache-based implementation populated by
			// `getStateToPostToWebview` was racy: a `done` event that
			// reached Q5 immediately after a wake enqueue could see
			// `pendingPromptCount = 0` because the webview-state-push
			// had not yet converged).
			//
			// The pre-ACT wiring went through
			// `activeSession.sdkHost.pendingPromptsCount?.()`, which
			// has been removed per the upstream architecture rule that
			// pending-prompt query/mutation semantics belong OUTSIDE
			// the minimal `RuntimeHost` primitive vocabulary
			// (ARCHITECTURE.md lines 454-460).
			getPendingPromptCount: (ownerSessionId) => {
				const activeSession = this.sessions.getActiveSession()
				if (!activeSession) return { available: false }
				// ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01-CORRECTION01:
				// Defensive: if the active session's `sdkHost` does not
				// expose the `pendingPrompts` service (e.g. legacy host
				// bridge fixtures, AOPC02 bridge tests that install a
				// minimal `sdkHost: {}` stub, or pre-ACT hosts), return
				// `{ available: false }` — the same fail-closed semantics
				// the Q5 seam uses when no adapter is wired. The Q5
				// consumer then treats this as "authority unavailable"
				// and does NOT authorize operator handoff, matching
				// PROVISIONAL_FAIL_OPEN_RISK fix.
				if (typeof activeSession.sdkHost.pendingPrompts !== "function") {
					return { available: false }
				}
				return activeSession.sdkHost.pendingPrompts("count", {
					sessionId: ownerSessionId ?? "",
				})
			},
			// `getActiveNotifyCount` delegates to the existing
			// BackgroundNotifyCoordinator (constructed in this
			// constructor above). Returns 0 when the coordinator is
			// not yet wired (early lifecycle) or when the active
			// session does not match.
			getActiveNotifyCount: (ownerSessionId, taskId) =>
				this.backgroundNotifyCoordinator?.activeNotifyCountForOwner(ownerSessionId ?? "", taskId) ?? 0,
			// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION01:
			// Unconsumed terminal-result counter consumed by both
			// the re-evaluation seam
			// (`sdk-session-event-coordinator.ts:reevaluateDeferredCompletionBarrier`)
			// and the C10 completion-commit barrier. Returns 0
			// when the coordinator is not yet wired (early
			// lifecycle) or when no owned terminal identities are
			// outstanding for the owner. Production MUST wire this
			// to maintain the BCB01 §0.1 second conjunct
			// (`unconsumed_owned_terminal_results == 0`).
			getUnconsumedOwnedTerminalResultCount: (ownerSessionId) => {
				const activeSession = this.sessions.getActiveSession()
				if (!activeSession) return 0
				const taskId = this.task?.taskId
				return (
					this.backgroundNotifyCoordinator?.unconsumedTerminalCountForOwner(
						ownerSessionId ?? activeSession.sessionId,
						taskId,
					) ?? 0
				)
			},
			// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION03:
			// List-form sibling of `getUnconsumedOwnedTerminalResultCount`.
			// Used by the completion-continuation enqueue trigger to
			// build the coalesced prompt's held-jobIds list.
			getUnconsumedOwnedTerminalJobIds: (ownerSessionId, taskId) => {
				const activeSession = this.sessions.getActiveSession()
				if (!activeSession) return []
				return (
					this.backgroundNotifyCoordinator?.unconsumedOwnedTerminalJobIdsForOwner(
						ownerSessionId ?? activeSession.sessionId,
						taskId,
					) ?? []
				)
			},
			// ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01 (HOTS-01) — W2.
			//
			// THE HOST-OWNED RECONCILIATION OF HELD TERMINAL
			// OBSERVATIONS, wired to the production composition.
			//
			// The completion barrier consults this BEFORE it enqueues any
			// continuation prompt. The host reconciles each held identity
			// against the existing authoritative job state and the
			// job-specific terminal dispositions, and settles ONLY the
			// obligations whose terminal fact can NEVER be observed.
			//
			// A job WITH a retained terminal receipt is NEVER settled here:
			// the model still has to observe that fact, and settling it
			// would DISCARD an essential result.
			//
			// The job's LIVENESS is answered by the registry
			// (`VscodeSessionHost.isBackgroundJobActive` → the
			// `CommandJobManager`'s authoritative active map), so execution
			// terminality is never inferred from result unavailability.
			//
			// The implementation lives in the exported production boundary
			// `buildSdkControllerSettleOwnedTerminalObservations` so the
			// composed qualification witness exercises THE SAME function
			// production runs, instead of a test-authored copy.
			settleOwnedTerminalObservations: buildSdkControllerSettleOwnedTerminalObservations({
				getBackgroundNotifyCoordinator: () => this.backgroundNotifyCoordinator,
				getActiveSession: () => this.sessions.getActiveSession(),
				getTaskId: () => this.task?.taskId,
			}),
			// ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-04 /
			// OOA-01) -- W1: IRRECOVERABLE OBSERVATION AUTHORITY.
			//
			// Returns the owned job identities whose terminal fact can
			// NEVER be observed (the job terminalized with an UNPROVEN
			// containment postcondition and its registry backing was
			// reclaimed). The completion barrier consults this to
			// publish an EXPLICIT failed/blocked quiescence instead of
			// enqueueing another continuation prompt against an
			// irrecoverable condition.
			//
			// The read does NOT consume the disposition: the unresolved
			// containment evidence stays conserved and explicit operator
			// recovery remains available.
			getIrrecoverableOwnedTerminalJobIds: (ownerSessionId, taskId) => {
				const activeSession = this.sessions.getActiveSession()
				if (!activeSession) return []
				return (
					this.backgroundNotifyCoordinator?.irrecoverableObservationJobIdsForOwner(
						ownerSessionId ?? activeSession.sessionId,
						taskId,
					) ?? []
				)
			},
			// ACT-CLINEMM-HOST-OWNED-TERMINAL-SETTLEMENT-01-CORRECTION-01
			// (HOTS-01-C01) — C2 REPAIR: the owner's UNRECOVERABLE
			// SETTLED terminal observations.
			//
			// The terminal facts the host-owned settlement released
			// because they could NEVER be delivered (the
			// `capacity_refused` branch with no capacity-drop receipt).
			// The held obligation is already released, so the
			// held-obligation conjunct does NOT hold the completion
			// commit; WITHOUT this read the run would complete
			// SUCCESSFULLY while the owner's terminal fact was
			// permanently unrecoverable.
			//
			// The read does NOT consume the disposition: the per-job
			// verdict stays retained and explicit operator recovery
			// remains available.
			getUnrecoverableSettledOwnedTerminalJobIds: (ownerSessionId, taskId) => {
				const activeSession = this.sessions.getActiveSession()
				if (!activeSession) return []
				return (
					this.backgroundNotifyCoordinator?.unrecoverableSettledObservationJobIdsForOwner(
						ownerSessionId ?? activeSession.sessionId,
						taskId,
					) ?? []
				)
			},
			// ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
			// Per-job liveness probe consumed by the C10
			// completion-result filter (the message-level filter at
			// `sdk-session-event-coordinator.ts:514-535`). Returns
			// false when the coordinator is not yet wired (early
			// lifecycle) or when the marker map is empty.
			hasActiveNotify: (jobId: string) => this.backgroundNotifyCoordinator?.hasActiveNotify(jobId) ?? false,
			// ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01:
			// Per-job wake-delivered probe consumed by the C10
			// completion-commit barrier
			// (`sdk-session-event-coordinator.ts:691-733`). Returns
			// false when the coordinator is not yet wired (early
			// lifecycle).
			wasWakeDelivered: (jobId: string) => this.backgroundNotifyCoordinator?.wasWakeDelivered(jobId) ?? false,
			// ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01 /
			// CORRECTION03 (HALT_WAKE_DELIVERY_ACK_PROMOTED):
			// Per-job wake-dispatch-requested probe consumed by
			// the C10 barrier. Returns true iff the wake callback
			// was invoked but the async ack has NOT YET resolved.
			wasWakeDispatchRequested: (jobId: string) =>
				this.backgroundNotifyCoordinator?.wasWakeDispatchRequested(jobId) ?? false,
			// ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01 /
			// CORRECTION03 (HALT_WAKE_DELIVERY_ACK_PROMOTED):
			// Per-job wake-dispatch-failed probe consumed by the
			// C10 barrier. Returns true iff the wake is LOST
			// (transport rejection or session gone). When true,
			// the C10 barrier ALLOWS the originating turn's
			// completion so semantic completion count for J is 1.
			wasWakeDispatchFailed: (jobId: string) => this.backgroundNotifyCoordinator?.wasWakeDispatchFailed(jobId) ?? false,
			// ACT-CLINEMM-BACKGROUND-NOTIFY-COMPLETION-AUTHORITY-REPAIR01:
			// Per-job wake-authority settled probe consumed by the
			// C10 completion-commit barrier. Returns false when the
			// coordinator is not yet wired (early lifecycle).
			isWakeAuthoritySettled: (jobId: string) => this.backgroundNotifyCoordinator?.isWakeAuthoritySettled(jobId) ?? false,
			// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION03:
			// Bounded finalization-authority mechanism. When the
			// BCB01 §0.1 barrier holds completion against unconsumed
			// owned terminal results, the coordinator calls this
			// AT MOST ONCE per session/epoch to enqueue a coalesced
			// continuation turn via `sdkHost.send({ delivery:
			// "queue" })`. The prompt instructs the model to call
			// `command_status` for each held jobId and re-issue
			// `submit_and_exit`.
			enqueueCompletionContinuation: buildSdkControllerEnqueueCompletionContinuation({
				getActiveSession: () => this.sessions?.getActiveSession(),
				// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION06-ELM-PRODUCTION-WIRING:
				// Read the actual resumed-turn tool registry from the
				// `LocalRuntimeHost` via `SdkSessionHost.liveTools?(sessionId)`.
				// The C3 capability projection derives booleans from this
				// list (closed schema: `command_status`, `submit_and_exit`).
				//
				// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION06-CAPABILITY-FAIL-CLOSED-P1:
				// When the host does not surface a live registry
				// (Hub/Remote), we return `undefined`. The production
				// seam treats `undefined` as "unknown capability state"
				// and refuses to enqueue — never invents the historical
				// `[command_status, submit_and_exit]` default (that
				// would lie about what tools the resumed turn actually
				// has). Hub/Remote are therefore out of scope for the
				// CORRECTION06 production-authority qualification until
				// a follow-up ACT supplies a real liveTools accessor.
				liveTools: () => {
					const active = this.sessions?.getActiveSession()
					const sid = active?.sessionId
					return sid ? active?.sdkHost?.liveTools?.(sid) : undefined
				},
				// ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01): when
				// completion is proposed while default (non-notify) terminal facts
				// are still outstanding, the continuation CARRIES the actual facts
				// the host already collected instead of instructing the model to
				// poll for them. Claim and settlement both go through the incumbent
				// coordinator; settlement happens only on the DELIVERED arm.
				claimDeliveredTerminalFacts: (sessionId, taskId, heldJobIds) => {
					const coordinator = this.backgroundNotifyCoordinator
					if (!coordinator) return []
					const held = new Set(heldJobIds)
					// Non-destructive read: a continuation that is rejected or
					// abandoned cannot suppress the facts. The held identities are
					// filtered BEFORE anything is claimed, so the continuation can
					// never name a job the barrier does not hold.
					const pending = coordinator
						.pendingNonNotifyDeliveriesForOwner(sessionId, taskId)
						.filter((fact) => held.has(fact.jobId))
					// The SAME real budget as the ordinary delivery path, applied to
					// the FACTS: settlement later names exactly the identities the
					// continuation actually carries, so a fact that does not fit
					// stays pending and is reconciled by the next request.
					return admitDeliveredTerminalFacts(pending).admitted
				},
				logger: Logger,
			}),
			// ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY:
			// wire the SYNCHRONOUS REAL Elm authority runtime into
			// the production seam. `initializeElmAuthorityRuntime`
			// runs in extension.ts:activate BEFORE SdkController
			// construction and arms the runtime unconditionally.
			// The provider and flush helper exposed by the runtime
			// are the same instances the production coordinator
			// consults at the `checkElmCompletionAuthority` seam.
			// There is no OFF mode and no silent default-Authorize
			// fallback. If the runtime asset is missing from the
			// VSIX, `getElmAuthorityCompletionDecision` returns a
			// fail-closed `failure` decision.
			getElmCompletionAuthorityDecision: (sessionId?: string) =>
				ElmAuthorityModule.getElmAuthorityCompletionDecision(sessionId ?? ""),
			flushElmAuthorityForSession: (sessionId: string) => ElmAuthorityModule.flushElmAuthorityForSession(sessionId),
			// ACT-CLINEMM-P0-BLOCKED-COMPLETION-LIFECYCLE-MAPPING01 / MAPPING01-CORRECTION01:
			// Wire the existing `TaskTelemetryTracker.recordRuntimeError`
			// sink into the shared-host coordinator. The coordinator
			// invokes it from `applyBlockedCompletionContinuationOutcome`
			// AFTER the C4 adversarial guards pass and AFTER the marker
			// stamp, for the closed-enum set
			// `{ "stalled_no_progress", "rejected" }` of non-delivered
			// enqueue outcomes.
			//
			// The sink is the same `handleTaskRuntimeError` closure the
			// production `VscodeSessionHost.onRuntimeError` is wired
			// to (the V1 EPERM / `command_containment_failed` path
			// established by ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01).
			// The closure delegates straight to
			// `this.taskTelemetry.recordRuntimeError` so the same
			// cumulative `TaskHeaderTelemetryStrip.runtimeErrorCount`
			// wire field renders the user-visible `⚠ N` glyph.
			taskTelemetry: {
				recordRuntimeError: (incident) => this.handleTaskRuntimeError(incident),
			},
			// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01
			// / F1): the LAZY read of the host-owned duration accounting.
			//
			// The accounting exists only once a task is active. The
			// previous wiring captured the projection EAGERLY here, at
			// coordinator-construction time, when NO task was active —
			// so the captured value was permanently `undefined` and the
			// persistence seam never fired.
			//
			// The read is therefore performed AT the persistence boundary.
			// The record and the task identity it is bound to are
			// returned TOGETHER so the coordinator can never derive a
			// destination identity independently of an unbound record.
			readDurationPersistence: () => this.readBoundDurationPersistence(),
		})
		// ACT-CLINEMM-COMPLETION-AUTHORITY-POST-RUN-REEVALUATION01:
		// Wire the post-run liveness seam. When the host's
		// `LocalRuntimeHost.runTurn` post-resolution
		// `onAgentTurnDone` callback fires (via `recordAgentTurnDone`
		// in continuation-cardinality-authority.runtime-capture.ts),
		// the trigger invokes `this.sessionEvents.notifyAgentTurnDone`
		// which:
		//   1. flushes Elm authority so the `agent_turn_done` record
		//      is processed (activeRun cleared) before the consult
		//   2. re-evaluates the deferred-completion barrier
		// The trigger is a SEMANTIC event (independent of the
		// CCARD diagnostic `captureEnabled` flag). It fires only
		// after the `agent_turn_done` capture is acknowledged by
		// the production capture path - no timing or polling.
		// ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY:
		// the post-run liveness seam is now unconditional — there is no
		// OFF mode to gate against. The Elm authority is the sole completion
		// authority; the trigger always fires; the consult site
		// (`checkElmCompletionAuthority`) fail-closes on kernel miss / decode
		// error. The legacy P1 guard `if (!isElmAuthorityEnabled()) return`
		// is REMOVED — it was a no-op-discrimination when an OFF mode
		// existed; with no OFF mode, the discrimination is unnecessary.
		setAgentTurnDoneSemanticTrigger((sessionId) => {
			void this.sessionEvents.notifyAgentTurnDone(sessionId)
		})
		// ACT-CLINEMM-COMPLETION-AUTHORITY-SESSION-LIFECYCLE01-CORRECTION03-MCP-TOOL-RESTART-CAUSAL-REPRODUCTION:
		// Wire the rebuild scheduler's `isDeferredCompletionOutstanding`
		// predicate to the live `SdkSessionEventCoordinator` marker.
		// The marker is registered by the BCB01 §0.1 conservation
		// predicates when the deferred-completion obligation is held,
		// and cleared only when all four conservation checks pass
		// (or the relevant failure branch). The scheduler's drain
		// MUST hold passive rebuilds (provider / MCP / terminal
		// mode / auto-approval) until the marker is cleared —
		// otherwise `replaceActiveSession` would clear
		// `activeSession = undefined` mid-flight, the post-run
		// reevaluation would observe the missing-session branch,
		// and the deferred marker would be destroyed before the
		// terminal-accounting branch could drain it.
		//
		// Wiring is installed AFTER `sessionEvents` is constructed
		// (line 2557) so the closure can capture the live reference.
		// The `sessionRebuilds` instance was constructed earlier at
		// line 1909 without the predicate (preserves legacy OFF
		// behavior). This wiring is additive — the OFF path falls
		// back to `isDeferredCompletionOutstanding === false`
		// (the scheduler's default), and the legacy `!isRunning`
		// predicate still gates all drains.
		// (Done lazily — no public SdkSessionRebuildScheduler setter
		// is added; the scheduler reads the option once at
		// construction. To avoid reconstructing the scheduler, expose
		// a setter that mutates the live predicate reference.)
		if (
			typeof (this.sessionRebuilds as { setIsDeferredCompletionOutstanding?: (p: () => boolean) => void })
				.setIsDeferredCompletionOutstanding === "function"
		) {
			;(
				this.sessionRebuilds as { setIsDeferredCompletionOutstanding: (p: () => boolean) => void }
			).setIsDeferredCompletionOutstanding(() => this.sessionEvents.isDeferredCompletionBarrierOutstandingForTesting())
		}
		// Subscribe to MCP tool list changes so we can restart the SDK session
		// when servers are added/removed/reconnected. The SDK's DefaultSessionBuilder
		// does not support dynamic MCP tools, so we must restart the session.
		this.mcpHub.setToolListChangeCallback(() => this.mcpTools.handleToolListChanged())

		// Initialize gRPC bridge
		this.grpcBridge = new WebviewGrpcBridge(this.messageTranslatorState)

		// Wire the bridge to the controller's getStateToPostToWebview()
		// so state updates include messages, currentTaskItem, and task history
		this.grpcBridge.setGetStateFn(() => this.getStateToPostToWebview())

		// Register the bridge as a session event listener
		this.onSessionEvent(this.grpcBridge.createListener())

		// ACT-CLINEMM-EMBEDDED-MCP-CONTROL-SEAM-RECON01:
		// arm the embedded MCP control seam.
		//
		// The seam is DEFAULT OFF. When off, `start()` resolves the
		// enablement bit and returns WITHOUT creating a socket, a
		// token file, or a listener — so the disabled path has zero
		// task-state semantic delta.
		//
		// The authority is a projection of READ closures over this
		// controller's OWN session owner (`this.sessions`) and the
		// canonical runtime snapshot chain. It creates no session, no
		// runtime, and no second `ClineCore`.
		this.controlSeam = new ControlSeamRuntime(
			new ControlSeamServer({
				authority: createControlSeamAuthority({
					readActiveSessionId: () => this.sessions?.getActiveSession()?.sessionId,
					readActiveTaskId: () => this.task?.taskId,
					readIsRunning: () => this.sessions?.getActiveSession()?.isRunning ?? false,
					readQueuedPromptCount: () => this.sessions?.getActiveSession()?.queuedPromptCount ?? 0,
					readRuntimeSnapshot: () => {
						const active = this.sessions?.getActiveSession()
						if (!active) {
							return undefined
						}
						// The canonical chain: VscodeSessionHost.runtimeSnapshot()
						// -> ClineCore.getActiveRuntimeSnapshot() ->
						// LocalRuntimeHost.getActiveRuntimeSnapshot() ->
						// AgentRuntime.snapshot().
						const snapshot = active.sdkHost?.runtimeSnapshot?.(active.sessionId)
						if (!snapshot) {
							return undefined
						}
						return { status: snapshot.status, runId: snapshot.runId }
					},
					// ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: the READ of
					// the bounded published-task-state record. This is a
					// pure read of an EXISTING record — it never
					// evaluates the Elm kernel, never builds a snapshot,
					// never posts state, and never touches the runtime.
					readPublishedTaskState: () => this.publishedTaskState.read(),
					readCurrentEpoch: () => this.messageTranslatorState.getMinter().epoch,
					// ACT-CLINEMM-MCP-SUPERVISION-V2-01: the CURRENT
					// authoritative turn phase — the EXISTING
					// `TurnStateTracker.currentPhase`, the same phase the
					// TaskHeader renders. A pure READ of an existing
					// controller-owned record.
					readCurrentTurnPhase: () => this.turnStateTracker.currentPhase,
					// ACT-CLINEMM-MCP-EXECUTION-CONTROL-V1-01: the
					// controller's OWN installed-workspace owner. The
					// client may only ASSERT a workspace; it can never
					// select one.
					readWorkspaceRoot: () => this.getWorkspaceRoot(),
					// ACT-CLINEMM-MCP-EXECUTION-CONTROL-V1-01: route the
					// start through the EXISTING `initTask()` lifecycle.
					//
					// This is the SAME method the webview's "New Task"
					// button reaches. It allocates the session id, runs
					// the EXISTING `SdkTaskStartCoordinator`, and returns
					// the REAL accepted session id. It creates NO second
					// `ClineCore` / `LocalRuntimeHost` / `SessionRuntime`
					// and NO second execution loop, and it preserves the
					// native editor and approval authority.
					startAct: async (input) => {
						// ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01: the
						// OPTIONAL run-scoped model profile is threaded
						// into the EXISTING `initTask()` lifecycle. It is
						// scoped to THIS call only — the global default
						// profile id, the persisted task binding and every
						// other profile are left untouched.
						const sessionId = await this.initTask(
							input.prompt,
							undefined,
							undefined,
							undefined,
							undefined,
							undefined,
							input.modelProfileId,
							// ACT-CLINEMM-TWL-TAC-01-C4 (R01a) — THE REAL HOST/ACT
							// ENGINEERING AUTHORITY PRODUCER.
							//
							// This surface is the ACT execution-control start
							// (`clinemm_start_act`), which requires its own separate
							// mutation grant: starting an ACT IS the host's own
							// positive authorization that this task is engineering
							// work. It is supplied for THIS start request only, on
							// the request that travels to the authoritative
							// session-id allocation point, so a cancelled, competing,
							// delayed or replayed start can never consume it.
							//
							// It is NOT derivable from the prompt text, a skill, the
							// repository, a capability, a selection, a model identity
							// or a mode, and it grants no execution permission.
							{ hostEngineeringAuthorization: true },
						)
						if (!sessionId) {
							// `initTask` returned no session id. The start
							// did NOT complete — no execution is running
							// under a session this client owns.
							return { outcome: "rejected", reason: "task-init-did-not-start" }
						}
						return {
							outcome: "accepted",
							sessionId,
							...(this.task?.taskId !== undefined ? { taskId: this.task.taskId } : {}),
						}
					},
					// ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01: the
					// CONFIGURED model profiles, projected as identity +
					// name + model id ONLY. The projection drops the
					// profile's provider instance id, so no
					// credential-bearing configuration can reach the MCP
					// surface.
					readModelProfiles: () => {
						const owner = this.modelProfilesOwner
						if (!owner) return []
						return Object.values(owner.profilesStore.list() as Record<string, ModelProfile>)
							.map((profile) => ({
								profileId: profile.profileId,
								name: profile.name,
								modelId: profile.modelId,
							}))
							.filter((profile) => profile.profileId.length > 0)
					},
					// ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01: the model
					// identity of the ACTIVE session, read from the
					// controller's own session state — never a
					// reconstruction, never a credential.
					readModelIdentity: () => ({
						...(this.getSessionModelId() !== undefined ? { effectiveModelId: this.getSessionModelId() } : {}),
						...(this.getSessionProviderId() !== undefined
							? { effectiveProviderId: this.getSessionProviderId() }
							: {}),
					}),
					// ACT-CLINEMM-MCP-SUPERVISION-V2-01: send ONE ordinary
					// TEXT feedback message to the owned session.
					//
					// The route is the EXISTING follow-up authority
					// (`SdkFollowupCoordinator`), NOT
					// `SdkController.askResponse()`. The reason is the
					// APPROVAL FENCE:
					//
					//   `SdkController.askResponse()` forwards
					//   `this.task?.taskState?.askResponse` into the
					//   follow-up coordinator, and
					//   `TaskProxy.handleWebviewAskResponse` PERSISTS the
					//   response type on the task proxy. After a UI
					//   "Approve" click, that stored value is
					//   `"yesButtonClicked"`, and
					//   `SdkInteractionCoordinator.resolvePendingToolApproval`
					//   would then APPROVE the NEXT pending tool.
					//
					// So the MCP feedback path calls
					// `SdkFollowupCoordinator.askResponse()` DIRECTLY with
					// NO response-type argument. The coordinator's own
					// approval resolver then receives `undefined` as the
					// response type — which never approves and never
					// denies a pending approval — and the message is
					// routed as ordinary follow-up text.
					sendFeedback: (input) => this.sendSupervisionFeedback(input),
					// ACT-CLINEMM-MCP-SUPERVISION-V2-01: cancel the owned
					// session through the EXISTING `cancelTask()`
					// lifecycle. It is the SAME method the webview's
					// Cancel button reaches, so the cancel fence, the
					// interaction cleanup, the background-job containment
					// and the terminal-phase authority are all preserved.
					cancelRun: (input) => this.cancelSupervisionRun(input),
				}),
				extensionVersion: ExtensionRegistryInfo.version,
				platform: process.platform,
				// ACT-CLINEMM-MCP-EXECUTION-CONTROL-V1-01: the bounded
				// buffer that retains the EXISTING production events for
				// `clinemm_read_events`.
				eventBuffer: this.controlSeamEventBuffer,
			}),
		)
		// ACT-CLINEMM-MCP-EXECUTION-CONTROL-V1-01: subscribe to the
		// EXISTING session-event publication boundary so the buffer
		// retains the REAL emitted events, with their REAL identity and
		// ordering. This is a READER of the existing publication point,
		// NOT a new event bus.
		//
		// ACT-CLINEMM-MCP-EVENT-SESSION-ISOLATION01: the retained event
		// is attributed to the session that PRODUCED it. The identity
		// comes from the `CoreSessionEvent.payload.sessionId` — the
		// runtime's OWN session identity, which EVERY variant of
		// `CoreSessionEvent` carries. It is NOT an observation of
		// "whatever session happens to be active now": the controller
		// publishes events for sessions that are no longer active (a
		// mode-switch's cancel row names the session it replaced), and
		// attributing those to the current session would place another
		// task's transcript in the wrong session's view.
		this.controlSeamEventSubscription = this.onSessionEvent((messages, event) => {
			// The producing session id. `CoreSessionEvent.payload` carries
			// `sessionId` on every variant; a malformed event without one
			// is DROPPED (fail closed) rather than attributed to a
			// guessed session.
			const sessionId = event?.payload?.sessionId
			if (typeof sessionId !== "string" || sessionId.length === 0) {
				return
			}
			for (const message of messages) {
				const projected = projectControlSeamBufferedEvent(message, {
					sessionId,
					allowContentRead: true,
					maxTextLength: CONTROL_SEAM_MAX_EVENT_TEXT_LENGTH,
				})
				if (projected) {
					this.controlSeamEventBuffer.append(projected)
				}
			}
		})
		void this.controlSeam.start()

		// Restore auth state from secrets on startup, then start the remote
		// config polling timer (enterprise policy enforcement). The timer must
		// start after auth is restored so remote config can identify the user's
		// organization and apply org-level policies.
		this.authService
			.restoreRefreshTokenAndRetrieveAuthInfo()
			.then(async () => {
				try {
					await this.refreshRemoteConfig()
				} catch (err) {
					Logger.error("[SdkController] Initial remote config refresh failed:", err)
				}
				this.startRemoteConfigTimer()
			})
			.catch((err) => {
				Logger.error("[SdkController] Failed to restore auth state:", err)
			})
			.finally(() => {
				this.resolveInitialRemoteConfigReady()
			})

		Logger.log("[SdkController] Initialized with SDK adapter layer + gRPC bridge + auth services")
	}

	getProviderConfigStore(): ProviderConfigStore {
		return this.providerConfigStore
	}

	getProviderCatalog(): ProviderCatalog {
		return this.providerCatalog
	}

	/**
	 * ACT-CLINEMM-NEWTASK-DISTILLATION-HANDOFF-ARCHITECTURE01-CORRECTION01:
	 * resolve the active session's `ProviderConfig` (in SDK shape) so the
	 * `/newtask` handoff distillation LLM call can drive the same handler
	 * the active session is using. Returns undefined if there is no active
	 * session or no configured provider.
	 *
	 * The conversion uses the existing `toSdkProviderConfig` helper, which
	 * is the canonical host->SDK adapter (used by `cline-session-factory.ts`
	 * to construct session start configs). The selection (modelId) is
	 * resolved for the current chat mode.
	 */
	getActiveSessionProviderConfig(): ProviderConfig | undefined {
		const providerId = this.getSessionProviderId()
		if (!providerId) {
			return undefined
		}
		const effectiveConfig = this.providerConfigStore.read(parseProviderId(providerId))
		const mode = this.getCurrentMode()
		const selection = this.providerConfigStore.readSelection(parseProviderId(providerId), mode)
		return toSdkProviderConfig(effectiveConfig, selection)
	}

	private getCurrentMode(): "plan" | "act" {
		const modeValue = this.stateManager.getGlobalSettingsKey("mode")
		return modeValue === "plan" ? "plan" : "act"
	}

	invalidateProviderListings(): void {
		this.providerCatalog.invalidateProviderListings()
	}

	private handleProviderConfigChange(event: ProviderConfigChange): void {
		this.scheduleProviderConfigStatePost()

		if (event.kind === "selection" && this.isSelectionForActiveModeProvider(event)) {
			this.sessions
				?.updateActiveSessionModel(event.selection.modelId)
				.catch((error) => Logger.error("[SdkController] Failed to update active session model:", error))
		}
	}

	handleApiConfigurationChanged(previous: ApiConfiguration, next: ApiConfiguration): void {
		this.providerChanges.handleApiConfigurationChanged(previous, next)
	}

	handleTerminalExecutionModeChanged(previous: VscodeTerminalExecutionMode, next: VscodeTerminalExecutionMode): void {
		this.sessionConfigChanges.handleTerminalExecutionModeChanged(previous, next)
	}

	handleCheckpointsSettingChanged(previous: boolean, next: boolean): void {
		this.sessionConfigChanges.handleCheckpointsSettingChanged(previous, next)
	}

	private handleSessionBecameIdle(): void {
		this.sessionRebuilds?.sessionBecameIdle()
	}

	private isSelectionForActiveModeProvider(event: Extract<ProviderConfigChange, { kind: "selection" }>): boolean {
		try {
			const modeValue = this.stateManager.getGlobalSettingsKey("mode")
			const mode = modeValue === "plan" ? "plan" : "act"
			if (event.mode !== mode) {
				return false
			}

			const apiConfig = this.stateManager.getApiConfiguration()
			const activeProvider = mode === "plan" ? apiConfig.planModeApiProvider : apiConfig.actModeApiProvider
			if (activeProvider === undefined) {
				return false
			}
			// Normalize both sides so stale SDK spellings in cached state
			// (e.g. `openai-compatible`) still match the parse-normalized
			// event id and model-only commits keep the lightweight
			// in-session update path.
			return toLegacyApiProvider(activeProvider) === toLegacyApiProvider(event.providerId.toString())
		} catch {
			return false
		}
	}

	private scheduleProviderConfigStatePost(): void {
		if (this.providerConfigStatePostScheduled) {
			return
		}

		this.providerConfigStatePostScheduled = true
		queueMicrotask(() => {
			this.providerConfigStatePostScheduled = false
			this.postStateToWebview().catch((error) => {
				Logger.error("[SdkController] Failed to post state after provider config change:", error)
			})
		})
	}

	/**
	 * Starts the periodic remote config fetching timer. Fetches immediately
	 * and then every hour, to enforce enterprise policy (provider lockdown,
	 * MCP server management, OpenTelemetry, etc.).
	 */
	private startRemoteConfigTimer(): void {
		// Set up 1-hour interval
		this.remoteConfigTimer = setInterval(() => {
			this.refreshRemoteConfig().catch((err) => Logger.error("[SdkController] Remote config timer failed:", err))
		}, 3600000) // 1 hour
	}

	async refreshRemoteConfig(options: { force?: boolean } = {}): Promise<boolean> {
		const userId = this.authService.getInfo().user?.uid ?? "signed-out"
		const organizationId = this.authService.getActiveOrganizationId() ?? "no-org"
		return this.remoteConfigRefreshCoordinator.refresh(`${userId}:${organizationId}`, options)
	}

	async waitForInitialRemoteConfig(): Promise<void> {
		await this.initialRemoteConfigReady
	}

	async rematerializeRemoteConfig(): Promise<void> {
		// force: this runs right after a toggle/opt-out mutation; coalescing onto
		// an in-flight refresh that sampled the pre-mutation state would report
		// success while applying the old configuration.
		const refreshed = await this.refreshRemoteConfig({ force: true })
		if (!refreshed) {
			throw new Error("Could not apply managed configuration change. Check your connection and try again.")
		}
		await this.sessions.endActiveSession("remoteConfigToggle", { awaitStop: true })
		await this.postStateToWebview()
	}

	/**
	 * Creates a temporary session host that is aware of the remote-config
	 * integration.
	 *
	 * Upstream introduced this seam so every temporary host honours the
	 * remote-config preparation that runs before a session starts. The fork's
	 * richer host options (safe-Yolo capability source, runtime-error
	 * counter, command-job lifecycle, background-command notify coordinator)
	 * are composed on top so the temp host behaves like the production host.
	 */
	private createRemoteConfigAwareSessionHost(): Promise<VscodeSessionHost> {
		return VscodeSessionHost.create({
			mcpHub: this.mcpHub,
			// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): the CURRENT execution
			// epoch, read from the SAME authority the runtime already owns. The
			// consolidated Flight Recorder scopes a record to its epoch, so the
			// shadow receipt is attributed to the epoch it was observed in.
			currentEpoch: () => this.messageTranslatorState.getMinter().epoch,
			beforeStartSession: () => this.ensureRemoteConfigForSessionStart(),
			getRemoteConfigIntegration: () => this.remoteConfigCoreIntegration,
			// ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W3) — THE INCUMBENT TRUST FACT,
			// HANDED TO THE SESSION-START COMPOSITION.
			//
			// `vscode.workspace.isTrusted` is the editor's own Workspace Trust
			// decision. Nothing here creates a trust authority; it is the SAME fact
			// the editor already governs, read lazily (the SDK adapter must not
			// depend on the `vscode` module at compile time). An unresolved or
			// throwing read yields `undefined`, which the session-start composition
			// treats exactly like an UNTRUSTED workspace — absence of an answer never
			// authorizes executing an operator-authorized verification pack.
			resolveWorkspaceTrust: () => resolveEditorWorkspaceTrust(),
			safeYoloCapabilitySource: () => ({
				network: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowNetwork"),
				sshAgent: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowSshAgent"),
			}),
			// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
			// mirror the production wiring — every temp session host
			// should still surface runtime incidents so the user-visible
			// ⚠ N does not silently reset under tool rebuild.
			onRuntimeError: this.handleTaskRuntimeError,
			onCommandJobLifecycle: this.handleCommandJobLifecycle,
			// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
			// thread the host-owned opt-in coordinator + active owner
			// resolver through to the run_commands tool.
			backgroundNotifyCoordinator: this.backgroundNotifyCoordinator,
			resolveActiveOwner: () => {
				const active = this.sessions?.getActiveSession()
				if (!active) return undefined
				return { sessionId: active.sessionId, taskId: this.task?.taskId }
			},
		})
	}

	private async ensureRemoteConfigForSessionStart(): Promise<void> {
		const startedAt = Date.now()
		await this.waitForInitialRemoteConfig()
		let refreshed = false
		try {
			refreshed = await this.refreshRemoteConfig()
		} catch (error) {
			// A rejected refresh must degrade to the same fallback logic as a
			// false return: otherwise a filesystem error on the clear path (e.g.
			// EACCES on the remote-config workspace) blocks even unmanaged users
			// from starting sessions with a raw fs error.
			Logger.error("[SdkController] Remote config refresh threw during session gate:", error)
		}
		const activeOrganizationId = this.authService.getActiveOrganizationId()
		if (refreshed) {
			void telemetryService.captureRemoteConfigSessionGate({
				outcome: "refreshed",
				durationMs: Date.now() - startedAt,
				managed: Boolean(activeOrganizationId),
			})
			return
		}

		if (!activeOrganizationId) {
			if (this.stateManager.getGlobalStateKey("lastManagedOrganizationId")) {
				// This install last ran under organization policy, but the current
				// identity could not be resolved (refresh failed and no org was
				// restored — e.g. the API is unreachable). Fail closed rather than
				// starting an unpoliced session.
				void telemetryService.captureRemoteConfigSessionGate({
					outcome: "blocked",
					durationMs: Date.now() - startedAt,
					managed: true,
				})
				throw new Error("Could not verify organization policy. Check your connection and try again.")
			}
			// No organization policy applies to personal or signed-out use; a
			// failed refresh must not block local work.
			void telemetryService.captureRemoteConfigSessionGate({
				outcome: "unmanaged",
				durationMs: Date.now() - startedAt,
				managed: false,
			})
			return
		}

		const bundleOrganizationId = this.remoteConfigBundle?.metadata?.organizationId
		if (bundleOrganizationId === activeOrganizationId) {
			Logger.warn("[SdkController] Remote config refresh failed; starting with last known-good organization policy")
			void telemetryService.captureRemoteConfigSessionGate({
				outcome: "last_known_good",
				durationMs: Date.now() - startedAt,
				managed: true,
			})
			return
		}
		void telemetryService.captureRemoteConfigSessionGate({
			outcome: "blocked",
			durationMs: Date.now() - startedAt,
			managed: true,
		})
		throw new Error("Could not verify organization policy. Check your connection and try again.")
	}

	private async performRemoteConfigRefresh(isCurrent: () => boolean): Promise<boolean> {
		const refreshed = await refreshSdkRemoteConfig(this, {
			workspacePath: await this.getRemoteConfigWorkspacePath(),
			isCurrent,
		})
		if (!isCurrent()) {
			return false
		}
		// Remote config may have materialized new workflows/skills/rules under
		// `.cline/remote-config/`. Refresh the watcher so slash-command expansion
		// sees them without waiting on filesystem events.
		await this.refreshUserInstructionWatchers()
		return refreshed
	}

	setRemoteConfigAvailable(available: boolean): void {
		this.remoteConfigAvailable = available
	}

	async setRemoteConfigCoreIntegration(integration: PreparedRemoteConfigCoreIntegration | undefined): Promise<void> {
		const previous = this.remoteConfigCoreIntegration
		this.remoteConfigCoreIntegration = integration
		if (previous !== integration) {
			this.remoteConfigRevision += 1
		}
		if (previous && previous !== integration) {
			try {
				await previous.dispose()
			} catch (error) {
				Logger.error("[SdkController] Failed to dispose previous remote config integration:", error)
			}
		}
	}

	async invalidateUserInstructionService(): Promise<void> {
		const userInstructionServicePromise = this.userInstructionService
		this.userInstructionService = undefined
		this.userInstructionServiceRoot = undefined
		if (userInstructionServicePromise) {
			await userInstructionServicePromise.then((service) => service.stop()).catch(() => {})
		}
	}

	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E7-LOCAL-BACKEND-ACTIVATION01:
	 *
	 * Local-consumer advisory accessor. Returns the LAST canonical
	 * `ArbiterSnapshot` the shadow wiring recorded via its
	 * coordinator — i.e. the canonical projection the wiring just
	 * observed for the active task identity, or `undefined` when
	 * no observation has happened yet (no active task, the wiring
	 * was disabled by env flag, etc.).
	 *
	 * This is the E7-T2 LOCAL_CONSUMER_CUTOVER seam. The Local
	 * consumer (any Local-only diagnostic / assertion / future
	 * authority decision) reads the qualified backend through this
	 * accessor. Hub/Remote hosts do not have a
	 * `taskStateShadowWiring` — production code uses `?.()` so the
	 * absence state collapses to the legacy observation path.
	 *
	 * This accessor is read-only and advisory; it does NOT mutate Task /
	 * control state. There is no pending effect-execution cutover: the
	 * dormant task-state effect algebra was retired
	 * (ACT-CLINEMM-E9-DORMANT-EFFECT-ALGEBRA-RETIREMENT-01).
	 */
	getLocalShadowProjection(): ArbiterSnapshot | undefined {
		return this.taskStateShadowWiring?.getLastObservedArbiter()
	}

	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E7-LOCAL-BACKEND-ACTIVATION01:
	 *
	 * Local-consumer advisory accessor. Returns the LAST
	 * shadow-side `TurnPhase` projection the wiring recorded, or
	 * `undefined`. Non-mutating; same `?.()` collapse contract as
	 * `getLocalShadowProjection()`.
	 */
	getLocalShadowPhase(): TurnPhase | undefined {
		return this.taskStateShadowWiring?.getLastObservedShadowPhase()
	}

	/**
	 * ACT-CLINEMM-RUNTIME-TASK-HEADER-PROJECTION-COHERENCE-REPAIR01-CORRECTION03:
	 *
	 * Returns the TurnStateTracker.seq value the canonical
	 * shadow had stamped on its last observation yielding the
	 * SPECIFIC projected phase `phase`. The phase-keyed stamp
	 * collapses the unbounded observation-count stamp into a
	 * per-projection invariant: a noop observation that yields
	 * the same projection as the prior observation does NOT
	 * bypass the staleness gate.
	 *
	 * **DOMAIN IDENTITY (CORRECTION02):** the returned value
	 * is in the **TurnState sequence domain** — same domain as
	 * the publication's `turnState.seq`. Both sides of the
	 * selector's staleness gate are now in the same domain;
	 * the cross-domain numeric comparison CORRECTION01
	 * attempted has been removed.
	 *
	 * **PROJECTION BINDING (CORRECTION03):** `phase` MUST be
	 * the SAME phase the shadow is currently projecting
	 * (`getLocalShadowPhase()`); the accessor asks "for the
	 * phase the shadow is currently projecting, when was that
	 * phase last established in the TurnState domain?".
	 *
	 * Non-mutating advisory accessor.
	 */
	getLocalShadowTurnSeqForPhase(phase: TurnPhase): number | undefined {
		if (!this.taskStateShadowWiring) return undefined
		return this.taskStateShadowWiring.getLastObservedTurnSeqForPhase(phase)
	}

	async dispose(): Promise<void> {
		// ACT-CLINEMM-P1-PACKAGE-TASK-TELEMETRY-UNSUB-TYPECHECK01:
		// Detach the phase-telemetry observer FIRST so no further
		// phase transitions are observed during the rest of the
		// teardown. Mirrors the order used for the recovery-state
		// observer (detach BEFORE dependent resource disposal).
		this.taskTelemetryPhaseUnsub?.()
		this.taskTelemetryPhaseUnsub = undefined
		// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
		// dispose the opt-in notify-on-terminal coordinator FIRST
		// so no further consumeTerminal calls can race the
		// shutdown. dispose() is synchronous and idempotent; it
		// drops every marker + held result without persisting.
		this.backgroundNotifyCoordinator?.dispose()
		this.backgroundNotifyCoordinator = undefined
		// ACT-CLINEMM-ELM-ARCHITECTURE01-E5-E6-CORRECTION01: dispose the
		// live shadow wiring first so no further events are observed.
		this.taskStateShadowWiring?.dispose()
		this.taskStateShadowWiring = undefined
		// ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1-CORRECTION03:
		// delegate to the subscription owner, which disposes the
		// active listener (if any). The controller does NOT store
		// a raw unsubscribe callback anywhere.
		this.taskStateRuntimeEventsSubscription.dispose()
		this.providerConfigStoreSubscription.dispose()
		// ACT-CLINEMM-EMBEDDED-MCP-CONTROL-SEAM-RECON01:
		// stop the embedded MCP control seam BEFORE the session
		// lifecycle is torn down below. The seam's dispose removes the
		// AF_UNIX socket file and the bearer token file, so a
		// deactivated extension host leaves NO reachable listener and
		// NO credential on disk.
		await this.controlSeam.dispose()
		// ACT-CLINEMM-MCP-EXECUTION-CONTROL-V1-01: drop the existing-
		// publication-boundary subscription and clear the bounded event
		// buffer. A disposed controller must not retain events, and it
		// must not keep appending to a buffer nobody can read.
		this.controlSeamEventSubscription?.()
		this.controlSeamEventSubscription = undefined
		this.controlSeamEventBuffer.clear()
		// ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: drop the bounded
		// published-task-state record on controller disposal. A disposed
		// controller must not expose a stale projection.
		this.publishedTaskState?.invalidate()
		// Clear the remote config timer to prevent stale fetches
		if (this.remoteConfigTimer) {
			clearInterval(this.remoteConfigTimer)
			this.remoteConfigTimer = undefined
		}
		await this.setRemoteConfigCoreIntegration(undefined)
		this.isDisposed = true
		// Tear down the debounced state-post machinery before downstream resources
		// are disposed below — see StatePostDebouncer.dispose().
		await this.statePostDebouncer.dispose()
		await this.invalidateUserInstructionService()
		this.messages.cancelPendingSave()
		// Clear MCP tool list change callback before disposing McpHub
		this.mcpHub?.clearToolListChangeCallback()
		await this.diffEdits.discardAllPreviews("controller dispose")
		await this.clearTask()
		await this.cloud.dispose()
		await this.sessions.dispose("SdkController.dispose")
		await this.taskHistory.dispose()
		this.mcpHub?.dispose?.()
		this.messages.dispose()
		await this.sdkTelemetry.dispose()
		Logger.log("[SdkController] Disposed")
	}

	// ---- Slash command + context mention resolution ----

	/**
	 * Lazily create (or rebuild on workspace-root change) the user-instruction
	 * watcher. Pointed at the workspace root so it discovers both local config
	 * (`.clinerules/workflows`, `.cline/workflows`, …) and remote-config files
	 * materialized under `<root>/.cline/remote-config/{workflows,skills,rules}`.
	 *
	 * `workspaceRoot` is resolved by the caller so the memoization check below runs
	 * synchronously on entry — there is no `await` before the assignment, so
	 * concurrent callers cannot create two competing watchers.
	 */
	private ensureUserInstructionService(workspaceRoot: string): Promise<UserInstructionConfigService> {
		// dispose() may have run during an awaited gap in the caller. Don't
		// resurrect a watcher the dispose path will never stop again.
		if (this.isDisposed) {
			return Promise.reject(new Error("Controller disposed"))
		}
		if (this.userInstructionService && this.userInstructionServiceRoot === workspaceRoot) {
			return this.userInstructionService
		}
		// Workspace root changed: stop the previous watcher once it settles.
		const previous = this.userInstructionService
		if (previous) {
			previous.then((service) => service.stop()).catch(() => {})
		}
		this.userInstructionServiceRoot = workspaceRoot
		this.userInstructionService = (async () => {
			const service = createUserInstructionConfigService({
				workflows: { workspacePath: workspaceRoot },
				skills: {
					workspacePath: workspaceRoot,
					includePluginSkills: true,
					cwd: workspaceRoot,
				},
				rules: { workspacePath: workspaceRoot },
			})
			// start() runs the initial scan; await so the snapshot is populated
			// before the first resolveRuntimeSlashCommand call.
			await service.start().catch((error) => {
				Logger.warn("[SdkController] Failed to start user instruction watcher:", error)
			})
			return service
		})()
		return this.userInstructionService
	}

	/**
	 * The user's enabled rules rendered as the SDK renders them into a session's
	 * system prompt, for standalone utility requests (commit message generation)
	 * that don't run through a session. Empty when no rule is enabled or the
	 * rules can't be read — a utility request should still go out without them.
	 *
	 * "Enabled" means what the SDK means by it: the rule file has no
	 * `disabled: true` frontmatter. The Rules panel's on/off toggles are stored
	 * in extension state that the SDK does not read (CLINE-3120), so a rule
	 * switched off there is still sent here — exactly as it is still sent to
	 * chat. Fixing that in one place fixes both.
	 */
	async getRulesForSystemPrompt(): Promise<string> {
		if (this.isDisposed) {
			return ""
		}
		try {
			const workspaceRoot = await this.getWorkspaceRoot()
			const service = await this.ensureUserInstructionService(workspaceRoot)
			return loadRulesForSystemPromptFromRecords(service.listRecords<RuleConfig>("rule"))
		} catch (error) {
			Logger.warn("[SdkController] Failed to load rules for system prompt:", error)
			return ""
		}
	}

	/**
	 * Expand a `/workflow` or `/skill` slash command into its instruction body.
	 * Serves the same purpose as the CLI's `buildUserInputMessage`, but is more
	 * permissive than the SDK's leading-only resolver: it accepts the legacy
	 * `/my-workflow.md` spelling the webview autocomplete inserts, matches
	 * commands mid-message (anything the chat input highlights as a command),
	 * and honors the user's workflow enable/disable toggles. Returns the input
	 * unchanged if no known command matches or expansion fails.
	 */
	private async resolveSlashCommands(text: string): Promise<string> {
		if (this.isDisposed) {
			return text
		}
		// ACT-CLINEMM-MPS-04-C3 (I4C): the observation scope is captured
		// SYNCHRONOUSLY here, before any await, so a mutable "current session"
		// is never read after an awaited gap.
		const skillExposureScope = this.sessions?.getActiveSession()?.sessionId
		try {
			const workspaceRoot = await this.getWorkspaceRoot()
			const service = await this.ensureUserInstructionService(workspaceRoot)
			const remoteWorkflows = this.stateManager.getRemoteConfigSettings()?.remoteGlobalWorkflows ?? []
			const workflowRecords = service.listRecords("workflow").map((record) => ({
				id: record.id,
				name: record.item.name,
				filePath: record.filePath,
			}))
			const disabledWorkflowNames = buildDisabledWorkflowNames({
				records: workflowRecords,
				globalToggles: this.stateManager.getGlobalSettingsKey("globalWorkflowToggles"),
				workspaceToggles: this.stateManager.getWorkspaceStateKey("workflowToggles"),
				remoteToggles: this.stateManager.getGlobalStateKey("remoteWorkflowToggles"),
				remoteAlwaysEnabledNames: remoteWorkflows.filter((workflow) => workflow.alwaysEnabled).map((w) => w.name),
			})
			// ACT-CLINEMM-MPS-04-C3 (I4C): attach the TRUSTED USER-EXPANSION route
			// observer for THIS scope. Gated by the centralized dogfood registry
			// (observational, authority-free); when the bit is off, the registry
			// has not spoken, or there is no scope, this is `undefined` and the
			// incumbent expansion path is byte-identical.
			const userExpansionObserver =
				skillExposureScope && resolveSkillExposureObservationEnabled()
					? beginUserExpansionSkillExposureObservation(skillExposureScope)
					: undefined
			// ACT-CLINEMM-MPS-04-C5 (W2/E03): mint a bounded, scoped, observation-only
			// occurrence identity ONCE at this real expansion decision. Without it a
			// trusted-user expansion would have no stable identity and a repeated
			// notification would inflate a count that could then not be claimed exact.
			const userExpansionId = userExpansionObserver
				? nextUserExpansionOccurrenceId(skillExposureScope, ++this.userExpansionOccurrenceSeq)
				: undefined
			return expandSlashCommands(text, [...service.listRuntimeCommands(), ...BUILTIN_SLASH_COMMANDS], {
				disabledWorkflowNames,
				workflowRecords,
				skillInvocationObserver: userExpansionObserver,
				...(userExpansionId ? { userExpansionId } : {}),
			})
		} catch (error) {
			Logger.warn("[SdkController] Slash command resolution failed, using raw text:", error)
			return text
		}
	}

	/**
	 * Refresh the user-instruction watcher after remote config is (re)materialized
	 * so newly written workflows/skills/rules are picked up immediately rather than
	 * waiting on filesystem watch events.
	 */
	private async refreshUserInstructionWatchers(): Promise<void> {
		const servicePromise = this.userInstructionService
		if (!servicePromise) {
			return
		}
		try {
			const service = await servicePromise
			await Promise.all([service.refreshType("workflow"), service.refreshType("skill"), service.refreshType("rule")])
		} catch (error) {
			Logger.warn("[SdkController] Failed to refresh user instruction watchers:", error)
		}
	}

	/**
	 * Expand slash commands, then resolve `@` context mentions in user text
	 * before sending to the SDK.
	 *
	 * `parseMentions()` inlines file content (`@/path`), URL content
	 * (`@https://...`), diagnostics (`@problems`), git state (`@git-changes`),
	 * and commit info (`@hash`) into the prompt text. We do this here because
	 * the SDK's own mention enricher only handles simple `@path` file mentions
	 * and does not understand the webview's `@/path` format or special
	 * mentions, so the LLM would otherwise never see the referenced content.
	 */
	private async resolveContextMentions(text: string): Promise<string> {
		const withCommands = await this.resolveSlashCommands(text)

		// Quick check: skip mention parsing if there are no @ mentions
		if (!mentionRegexGlobal.test(withCommands)) {
			return withCommands
		}
		// Reset lastIndex since RegExp.test() advances it for global regexes
		mentionRegexGlobal.lastIndex = 0

		try {
			const cwd = await this.getWorkspaceRoot()
			const urlContentFetcher = new UrlContentFetcher()
			const workspaceManager = await this.ensureWorkspaceManager()
			const resolved = await parseMentions(withCommands, cwd, urlContentFetcher, undefined, workspaceManager)
			Logger.log(`[SdkController] Resolved context mentions (${withCommands.length} → ${resolved.length} chars)`)
			return resolved
		} catch (error) {
			Logger.error("[SdkController] Failed to resolve context mentions, using raw text:", error)
			return withCommands
		}
	}

	// ---- Workspace root resolution ----

	/**
	 * Get the user's workspace root directory.
	 *
	 * In VSCode this resolves to `vscode.workspace.workspaceFolders[0]` via
	 * `HostProvider.workspace.getWorkspacePaths()`. If no workspace folder is
	 * open, it falls back to the SDK's shared chat workspace (see
	 * getNoWorkspaceFallback).
	 * This avoids using the VS Code extension host's `process.cwd()` (often `/`),
	 * which produces invalid SDK workspace metadata with an empty hint.
	 */
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the HOST-SIDE
	 * cache telemetry projection for the state publication.
	 *
	 * This is the MISSING PRODUCTION LINK. The webview's TaskHeader already
	 * consumed a `cacheTelemetry` projection (and the accounting module already
	 * computed it), but no producer ever published the field on the wire — so
	 * the Cache section was permanently absent in the installed build.
	 *
	 * The projection is a PURE read over the incumbent message stream:
	 *   - it reads the SAME usage-bearing message kinds the incumbent
	 *     `getApiMetrics` reads, so the cache numbers and the token numbers
	 *     cannot drift apart;
	 *   - it performs NO polling, NO provider request and NO diagnostic side
	 *     effect — it is recomputed once per state publication;
	 *   - it establishes NO accounting authority in the webview: the webview
	 *     renders the host's section string verbatim.
	 *
	 * The projection is bound to the CURRENT task's message stream, so a
	 * session replacement publishes the new task's accounting rather than
	 * retaining the previous session's.
	 */
	private projectCacheTelemetryForPublication(snapshotTask: TaskProxy | undefined): CacheTelemetryProjection | undefined {
		const messages = snapshotTask?.messageStateHandler.getClineMessages()
		if (!messages || messages.length === 0) {
			// No usage observation for this task. An absent projection is an
			// absent OBSERVATION — never a zero — so the header renders
			// nothing rather than a fabricated "Cache 0%".
			return undefined
		}
		return projectCacheTelemetry(messages)
	}

	private async getWorkspaceRoot(): Promise<string> {
		try {
			const { paths } = await HostProvider.workspace.getWorkspacePaths({})
			const workspaceRoot = paths?.find((workspacePath) => workspacePath.trim().length > 0)
			if (workspaceRoot) {
				this.lastKnownWorkspaceRoot = workspaceRoot
				return workspaceRoot
			}
		} catch (error) {
			Logger.warn("[SdkController] Failed to get workspace paths, using the no-workspace fallback:", error)
		}
		this.lastKnownWorkspaceRoot = await this.getNoWorkspaceFallback()
		return this.lastKnownWorkspaceRoot
	}

	private noWorkspaceFallbackPromise?: Promise<string>

	/**
	 * Directory used when no workspace folder is open: the SDK's shared chat
	 * workspace (`~/.cline/data/workspaces/chat`, seeded with an AGENTS.md
	 * etiquette file), matching how the desktop app and CLI host sessions
	 * started without a project. Desktop is only a last resort when the chat
	 * workspace cannot be created. Memoized so repeated no-workspace calls
	 * don't re-touch the filesystem.
	 */
	private getNoWorkspaceFallback(): Promise<string> {
		this.noWorkspaceFallbackPromise ??= (async () => {
			try {
				return await ensureChatWorkspace()
			} catch (error) {
				Logger.warn("[SdkController] Failed to prepare the chat workspace, falling back to Desktop:", error)
				// Don't memoize the degraded result; retry the chat workspace next time.
				this.noWorkspaceFallbackPromise = undefined
				return getDesktopDir()
			}
		})()
		return this.noWorkspaceFallbackPromise
	}

	private async getRemoteConfigWorkspacePath(): Promise<string | undefined> {
		try {
			const { paths } = await HostProvider.workspace.getWorkspacePaths({})
			if (!paths.length) {
				return undefined
			}
			return resolveWorkspaceRootPath(paths, paths[0])
		} catch (error) {
			Logger.warn("[SdkController] Failed to get workspace paths for remote config, using global fallback:", error)
			return undefined
		}
	}

	/**
	 * ACT-CLINEMM-COMMAND-RISK-R0-WORKSPACE-PATH-AUTHORITY01-CORRECTION01
	 * REALPATH_WORKSPACE_CONFINEMENT:
	 *
	 * Build host-produced realpath evidence for a path-bearing
	 * tool call. The VS Code host calls `fs.realpathSync` on the
	 * workspace roots AND on every path operand in the command;
	 * the policy layer consumes the evidence to test
	 * containment on canonical pathnames.
	 *
	 * Multi-root: ALL open workspace folders are passed as
	 * roots (the reviewer flagged this as cheap to wire once
	 * the seam is open). Virtual workspaces (non-`file` URI
	 * schemes) are filtered out — realpath cannot follow them,
	 * so they fail closed naturally.
	 *
	 * Returns `undefined` when the host has no workspace
	 * authority configured (e.g. no folders open, no chat
	 * workspace available). The policy layer then falls back
	 * to the V1 lexical-only check, which already rejects
	 * any path-bearing R0 command (no implicit "any path is
	 * safe" default).
	 */
	/**
	 * ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01:
	 *
	 * Read the persisted `clinemmTemporaryExternalPathAuthorities`
	 * Settings list, filter expired entries, realpath-canonicalize
	 * the surviving paths, and return the canonical paths that the
	 * policy's R0 path-authority gate may treat as containing roots.
	 *
	 * Filtering is structural — a stale persisted entry whose
	 * `expiresAt` is in the past is INACTIVE regardless of UI cleanup.
	 * Realpath-canonicalization closes the symlink-escape attack: a
	 * symlink at a temporary-root path resolves to its target, and
	 * if that target is not inside the temporary root, the operand
	 * is NOT contained.
	 *
	 * Failure modes (each INACTIVE, never throwing):
	 *   - persisted list missing or malformed → []
	 *   - entry with `now >= expiresAt` → dropped
	 *   - entry whose `expiresAt` exceeds now + 24h (tampered persisted
	 *     state that bypassed the write-time validator) → dropped
	 *   - entry whose `expiresAt` is unparseable → dropped
	 *   - entry whose `fs.realpathSync` throws → dropped
	 *
	 * ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01-CORRECTION01:
	 * The 24h hard ceiling is enforced TWICE:
	 *   1. At WRITE time by `validateTemporaryExternalPathAuthorities`
	 *      (the UI and CLI both call this before persisting). Write
	 *      requests with >24h expiry are rejected with a typed error.
	 *   2. At CONSUMPTION time here — even old or tampered persisted
	 *      state cannot create effective >24h authority. If an entry's
	 *      `expiresAt` exceeds `now + 24h`, this function drops it.
	 *
	 * ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01-CORRECTION03:
	 * This is the load-bearing cross-instance seam. The full pipeline
	 * (read raw from backing JSON file → filter by temporal + 24h
	 * ceiling invariants → realpath-canonicalize) is performed in
	 * ONE production function call to
	 * `resolveActiveTemporaryExternalCanonicalRootsFromBackingFile`.
	 * No StateManager cache is consulted. No chokidar watcher, no
	 * debounce, no chronology-based self-write heuristic, no
	 * cross-instance cache-coherence protocol. Whatever is on disk
	 * at this moment is what the policy sees — regardless of which
	 * Codium window wrote it, when, or whether anyone flushed a
	 * cache. Five running instances therefore converge without
	 * restart.
	 */
	private resolveActiveTemporaryExternalCanonicalRoots(): string[] {
		// ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01-CORRECTION03:
		// Fresh-read from the authoritative backing file. The path is
		// resolved through StorageContext (so `CLINE_DATA_DIR`,
		// `CLINE_DIR`, and the JetBrains workspace-storage override
		// all resolve identically to the writer side, ENG-2332).
		const backingFilePath = path.join(this.stateManager.getStorageDataDir(), "globalState.json")
		return resolveActiveTemporaryExternalCanonicalRootsFromBackingFile({
			backingFilePath,
			onRealpathFailure: (entry, err) =>
				Logger.warn(
					`[SdkController] Temporary external path "${entry.path}" failed realpath resolution; treating as INACTIVE.`,
					err,
				),
		})
	}

	private async buildPathAuthorityEvidence(
		toolInput: unknown,
		// ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01-CORRECTION05:
		// The same immutable snapshot the caller will hand to
		// `getCommandHostAuthorization` MUST be threaded into the
		// evidence here.
		//
		// ACT-CLINEMM-VTK-AA-01-C3-C2 (W1): delegates to the extracted,
		// production-owned `buildSdkControllerPathAuthorityEvidence` so the
		// correspondence witnesses exercise the SAME implementation.
		temporaryExternalCanonicalRoots: ReadonlyArray<string> = [],
	): Promise<WorkspacePathAuthorityEvidence | undefined> {
		return buildSdkControllerPathAuthorityEvidence({
			toolInput,
			temporaryExternalCanonicalRoots,
			// ACT-CLINEMM-VTK-AA-01-C3-C3 (W0): GETTER — the field is read at
			// the original post-await evaluation point so the fallback branch's
			// `getWorkspaceRoot()` mutation of the field is observed.
			getLastKnownWorkspaceRoot: () => this.lastKnownWorkspaceRoot,
			getWorkspacePaths: async () => (await HostProvider.workspace.getWorkspacePaths({})).paths,
			getWorkspaceRoot: () => this.getWorkspaceRoot(),
		})
	}

	// ---- Session event subscription ----

	/**
	 * Subscribe to session events translated to ClineMessages.
	 * Returns an unsubscribe function.
	 */
	onSessionEvent(listener: SessionEventListener): () => void {
		return this.messages.onSessionEvent(listener)
	}

	/**
	 * Get the active API provider for the current mode.
	 */
	private getActiveProviderId(): string | undefined {
		try {
			const apiConfig = this.stateManager.getApiConfiguration()
			const modeValue = this.stateManager.getGlobalSettingsKey("mode")
			const mode = modeValue === "plan" ? "plan" : "act"
			return mode === "plan" ? apiConfig.planModeApiProvider : apiConfig.actModeApiProvider
		} catch {
			return undefined
		}
	}

	private getTaskModelId(): string | undefined {
		const modelId = this.task?.api?.getModel?.().id?.trim()
		return modelId && modelId !== "unknown" ? modelId : undefined
	}

	/**
	 * ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01
	 * (CORRECTION01: C3 SAVE_CURRENT_IDENTITY_INVERSION):
	 *
	 * Get the providerInstanceId currently driving the active task.
	 * Resolves from the task's bound ModelProfile ONLY.
	 *
	 * The previous implementation also fell back to "look up an
	 * instance whose providerId matches" (providerId-matching
	 * fallback). That was INVALID under the Foundation contract:
	 * two same-provider instances A and B exist, and the lookup
	 * would always pick the first same-provider instance, returning
	 * the wrong identity for a session running on B. The repair
	 * fails closed: when no bound profile exists, return
	 * `undefined` and let the caller decide what to do (e.g. the
	 * RPC handlers reject the save-current / update-from-current
	 * with an explicit error). The user must bind a profile first.
	 *
	 * Used by the model-profile application coordinator to decide
	 * between the same-instance fast path and full Strategy B
	 * reconstruction.
	 */
	getCurrentTaskProviderInstanceId(): string | undefined {
		if (!this.modelProfilesOwner) return undefined
		// 1. Try the task's bound profile first.
		const task = this.task
		if (task?.taskId) {
			const item = this.modelProfilesOwner.getCurrentTaskHistoryItem()
			const profileId = item?.activeProfileId
			if (profileId) {
				const profile = this.modelProfilesOwner.profilesStore.read(profileId)
				if (profile?.providerInstanceId) return profile.providerInstanceId
			}
		}
		// 2. No bound profile: fail closed. Never guess via providerId
		//    matching — that recreates the providerId-collapse bug.
		return undefined
	}

	private getSessionProviderId(sessionId?: string): string | undefined {
		const activeSession = this.sessions.getActiveSession()
		if (sessionId && activeSession?.sessionId !== sessionId) {
			return undefined
		}
		const providerId =
			activeSession?.startResult?.manifest?.provider?.trim() || activeSession?.startConfig?.providerId?.trim()
		return providerId && providerId !== "unknown" ? providerId : undefined
	}

	private getSessionModelId(sessionId?: string): string | undefined {
		const activeSession = this.sessions.getActiveSession()
		if (sessionId && activeSession?.sessionId !== sessionId) {
			return undefined
		}
		const modelId = activeSession?.startResult?.manifest?.model?.trim() || activeSession?.startConfig?.modelId?.trim()
		return modelId && modelId !== "unknown" ? modelId : undefined
	}

	private beginProviderFailureTelemetryTurn(): void {
		this.providerFailureTelemetryTurnGate.beginTurn()
	}

	/**
	 * Check if the active API provider uses Cline account auth for the current mode.
	 */
	private isClineManagedProviderActive(): boolean {
		return isClineManagedProvider(this.getActiveProviderId())
	}

	private captureProviderFailure(event: ProviderFailureTelemetry): void {
		const ulid = event.sessionId ?? this.task?.taskId ?? this.sessions.getActiveSession()?.sessionId
		if (!ulid) {
			return
		}
		if (
			event.failurePhase === PROVIDER_FAILURE_PHASE.STREAMING &&
			!this.providerFailureTelemetryTurnGate.shouldCaptureStreamingFailure()
		) {
			return
		}

		const provider = event.providerId ?? this.getSessionProviderId(event.sessionId) ?? "unknown"
		const model = event.modelId ?? this.getSessionModelId(event.sessionId) ?? this.getTaskModelId() ?? "unknown"
		const clineError = ClineError.transform(event.error, model, provider)

		telemetryService.captureProviderApiError({
			ulid,
			model,
			provider,
			errorMessage: clineError.message || String(event.error),
			errorStatus: clineError.status,
			requestId: clineError.requestId,
			errorType: event.errorType,
			failurePhase: event.failurePhase,
			// Every event here is a failure the user actually saw: transient
			// errors are retried inside the provider layer before any event
			// reaches this adapter, and recoverable in-run notices are filtered
			// out upstream. The legacy extension applies the same
			// surfaced-failures-only rule at its emission sites, so the A/B
			// cohorts compare directly with no query-side filtering.
		})
	}

	private emitClineAuthErrorWithTelemetry(task?: string, sessionId?: string): void {
		this.emitClineAuthError(task)
		this.captureProviderFailure({
			sessionId: sessionId ?? this.task?.taskId,
			error: CLINE_ACCOUNT_AUTH_ERROR_MESSAGE,
			providerId: this.getActiveProviderId(),
			errorType: PROVIDER_FAILURE_ERROR_TYPE.AUTH,
			failurePhase: PROVIDER_FAILURE_PHASE.PREFLIGHT,
		})
	}

	/** A cloud start failed before it had a session; the footer's Retry runs the same input again. */
	private offerCloudStartRetry(task: TaskProxy, input: CloudTaskInput): void {
		this.pendingStartRetry = {
			task,
			prompt: input.prompt,
			images: input.images,
			cloudTarget: { repoUrl: input.repoUrl, branch: input.branch },
			hasConversation: false,
		}
	}

	/**
	 * Emit a proper auth error for the 'cline' provider when the user is not
	 * logged in. The message sequence drives ErrorRow to render the
	 * "Sign in to Cline" button.
	 *
	 * Message sequence:
	 *   1. say:'task'           – the user's message text
	 *   2. say:'api_req_started' – opens the API request row
	 *   3. ask:'api_req_failed'  – ClineError JSON → ErrorRow renders auth UI
	 */
	private emitClineAuthError(task?: string): void {
		const ts = Date.now()
		const hasConversation = this.task !== undefined
		if (!this.task) {
			this.task = createTaskProxy(
				`auth-error-${ts}`,
				(text?: string, images?: string[], files?: string[], approvalRequestId?: string) =>
					this.askResponse(text, images, files, approvalRequestId),
				() => this.cancelTask(),
			)
		}
		this.pendingStartRetry = task === undefined ? undefined : { task: this.task, prompt: task, hasConversation }

		const clineError = new ClineError(
			{ message: CLINE_ACCOUNT_AUTH_ERROR_MESSAGE, status: 401 },
			undefined, // modelId
			"cline",
		)
		const serializedError = clineError.serialize()

		const failedAskTs = ts + 2
		const messages: ClineMessage[] = [
			{
				ts,
				type: "say",
				say: "task",
				text: task ?? "",
				partial: false,
			},
			{
				ts: ts + 1,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({
					streamingFailedMessage: serializedError,
				} satisfies ClineApiReqInfo),
				partial: false,
			},
			{
				ts: failedAskTs,
				type: "ask",
				ask: "api_req_failed",
				text: serializedError,
				partial: false,
			},
		]

		this.turnStateTracker.setWithWriter("error", failedAskTs, this.writerIdentity("controller-emit-cline-auth-error"))

		this.messages.appendAndEmit(messages, {
			type: "status",
			payload: {
				sessionId: this.sessions.getActiveSession()?.sessionId ?? "",
				status: "error",
			},
		})

		this.postStateToWebview().catch(() => {})
	}

	/**
	 * Check if an error message indicates an insufficient credits / balance error
	 * by reshaping it into ClineError format and inspecting the result.
	 */
	private isClineBalanceError(errorMessage: string): boolean {
		try {
			const shaped = JSON.parse(reshapeErrorForWebview({ message: errorMessage }))
			return shaped.code === "insufficient_credits"
		} catch {
			return false
		}
	}

	/**
	 * Emit a balance error for the 'cline' provider when the user has insufficient
	 * credits. Produces the same message sequence as emitClineAuthError so the
	 * webview renders the "Buy Credits" button via CreditLimitError.
	 *
	 * Message sequence:
	 *   1. say:'api_req_started' – streamingFailedMessage holds the ClineError JSON
	 *   2. ask:'api_req_failed'  – ClineError JSON → ErrorRow renders balance UI
	 */
	private emitClineBalanceError(rawErrorMessage: string): void {
		const ts = Date.now()

		// reshapeErrorForWebview extracts structured fields from the SDK error
		// message (which may be plain text or embedded JSON) and produces the
		// ClineError-serialized JSON that the webview's ErrorRow expects.
		const serializedError = reshapeErrorForWebview({
			message: rawErrorMessage,
		})

		const failedAskTs = ts + 1
		const messages: ClineMessage[] = [
			{
				ts,
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({
					streamingFailedMessage: serializedError,
				} satisfies ClineApiReqInfo),
				partial: false,
			},
			{
				ts: failedAskTs,
				type: "ask",
				ask: "api_req_failed",
				text: serializedError,
				partial: false,
			},
		]

		this.turnStateTracker.setWithWriter("error", failedAskTs, this.writerIdentity("controller-emit-cline-balance-error"))

		this.messages.appendAndEmit(messages, {
			type: "status",
			payload: {
				sessionId: this.sessions.getActiveSession()?.sessionId ?? "",
				status: "error",
			},
		})

		this.postStateToWebview().catch(() => {})
	}

	// ---- Task lifecycle ----

	async initTask(
		prompt?: string,
		images?: string[],
		files?: string[],
		historyItem?: HistoryItem,
		taskSettings?: Partial<Settings>,
		cloudTarget?: CloudTarget,
		/**
		 * ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01: the OPTIONAL,
		 * RUN-SCOPED model profile selection.
		 *
		 * It is threaded into the coordinator's incumbent typed-instance
		 * resolution seam, so the selected profile's provider instance
		 * and credential are resolved exactly as the default profile's
		 * are. It NEVER mutates the global default profile id, the
		 * persisted task binding, or any other run's profile.
		 */
		modelProfileId?: string,
		/**
		 * ACT-CLINEMM-TWL-TAC-01-C3 (R01a, P0) — THE TRUSTED PER-REQUEST TASK
		 * APPLICABILITY SCOPE.
		 *
		 * The operator's own per-task scope choice (or an explicitly authorized
		 * host engineering/ACT initiation) for THIS start request only, threaded
		 * into the task-start coordinator where the shared resolver consumes it
		 * at the authoritative session-id allocation point. It is never latched
		 * between requests, never derived from a prompt, skill, directory,
		 * capability, selection, model identity or mode, and it grants no
		 * execution permission.
		 */
		taskApplicability?: TWLTaskApplicabilityRequest,
	): Promise<string | undefined> {
		// Fire-and-forget: ensure we have the latest remote config (enterprise
		// policies like allowedMCPServers, provider lockdown, etc.) without
		// blocking the UI.
		this.refreshRemoteConfig().catch((err) => Logger.error("[SdkController] Remote config refresh before task failed:", err))
		// ACT-CLINEMM-DOGFOOD-CORRECTION04-CORRECTION02: clear the previous
		// turn's completion signal so this turn's phase is computed fresh.
		// The canonical "streaming" transition is asserted by
		// `SdkTaskStartCoordinator` at the lifecycle boundary (after the
		// inner `clearTask()` ran, and after `startNewSession` resolves).
		// We deliberately do NOT call `turnStateTracker.set("streaming")`
		// here — a previous design tried to defend against the inner
		// `clearTask()` clobbering the streaming set by re-asserting it
		// after the coordinator init returned, but that produced TWO
		// writers at the same logical transition (`startNewSession` would
		// assert streaming, then this controller would assert it again).
		// That violates the canonical-authority invariant: ONE writer,
		// ONE lifecycle transition, downstream observation. The
		// coordinator is the owner; the controller only injects the
		// shared tracker via the `setTurnPhase` callback in its
		// constructor options.
		if (cloudTarget) {
			// Register the cloud start before the first await so a Cancel that
			// arrives while remote config is still loading finds it and stops it.
			// The coordinator moves the turn phase to streaming only once the
			// start is still current and its task view is installed.
			const startCloudTask = this.cloud.beginCloudTask({
				prompt: prompt ?? "",
				images,
				repoUrl: cloudTarget.repoUrl,
				branch: cloudTarget.branch,
			})
			await this.waitForInitialRemoteConfig()
			this.pendingStartRetry = undefined
			return startCloudTask()
		}
		await this.waitForInitialRemoteConfig()
		// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the merge reintroduced
		// `this.turnStateTracker.set("streaming")` here, directly
		// contradicting the comment above ("We deliberately do NOT call
		// `turnStateTracker.set("streaming")` here").
		//
		// The fork's single-writer invariant is load-bearing: the
		// canonical new-task → streaming transition has exactly ONE
		// writer — `SdkTaskStartCoordinator`, which asserts it at the
		// lifecycle boundary (after the inner `clearTask()` ran and
		// after `startNewSession` resolves). A controller-side write
		// would produce TWO writers at the same logical transition and
		// could clobber a newer phase (e.g. a superseding clear's
		// "idle"), which is precisely the race the coordinator's
		// post-`startNewSession` fence check exists to prevent.
		//
		// The structural witness
		// `sdk-task-start-coordinator.test.ts > CORRECTION02-6` pins
		// this. The upstream write is removed here so the fork's
		// authority is conserved.
		//
		// Clear the previous turn's completion signal so this turn's phase is computed fresh.
		this.messageTranslatorState.clearTurnOutcome()
		const sessionId = await this.taskStart.initTask(
			prompt,
			images,
			files,
			historyItem,
			taskSettings,
			modelProfileId,
			taskApplicability,
		)
		// ACT-CLINEMM-COMPLETION-AUTHORITY-TRACE-CAPTURE-EXTENSION01 §21-B:
		// Emit `task_started` to CCARD immediately after the
		// `taskStart.initTask` returns its sessionId. The
		// `taskId === sessionId` equivalence is already proven by
		// the canonical task identity pipeline (the resume seam
		// uses the same id the new-task seam did), so we thread
		// both without inventing a second task identity. MUST
		// precede the first `run_turn_started` capture to keep
		// the chronology `task_started < first run_turn_started`.
		// Capture seam OFF → complete no-op.
		if (sessionId) {
			captureContinuationCardinalityAuthorityRecord({
				stage: "task_started",
				origin: "explicit_user",
				sessionId,
				taskId: sessionId,
			})
			// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: record the
			// TASK START at the canonical task owner. The recorder is
			// dogfood-only (a strict no-op when disabled), so the task
			// lifecycle is unaffected. The task id IS the session id
			// (the canonical task identity pipeline), so the event
			// correlates with its real session.
			recordMycEvaluation(sessionId, "task_started", {
				taskId: sessionId,
				detail: "explicit_user",
			})
		}
		// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: start (or re-start) the
		// host-owned task-telemetry window for the new task identity, and
		// (re-)subscribe to canonical recovery-state transitions for the
		// newly-active session.
		if (sessionId) {
			// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: stamp the new task's
			// start epoch from the canonical `HistoryItem.ts` slot written
			// by `createHistoryItemFromSession` (also the persisted
			// wall-clock that survives resume). Falls back to `Date.now()`
			// if the history item is not yet present (the very first frame
			// before the history write completes).
			const historyItem = this.stateManager.getGlobalStateKey("taskHistory")?.find((item) => item.id === sessionId)
			const persistedTs = historyItem?.ts
			this.taskTelemetry.startTask(
				sessionId,
				typeof persistedTs === "number" && Number.isFinite(persistedTs) ? persistedTs : undefined,
			)
			// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 /
			// W3): a NEW activation starts a NEW capture generation, so the
			// task's freshness bookkeeping is dropped. Without this the map
			// would keep one entry per task that ever persisted — an
			// unbounded last-written cache.
			this.forgetDurationCaptureGeneration?.(sessionId)
			// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: restore the
			// persisted ACTIVE / WAITING / UNKNOWN accounting for this task
			// identity, from the SAME `HistoryItem` slot that carries the
			// wall-clock epoch. A legacy task with no record leaves the
			// accounting absent (the UI renders "unavailable", never a
			// fabricated zero).
			this.restoreDurationAccountingSafely?.(sessionId, historyItem)
			this.attachRecoveryTelemetrySubscription(sessionId)
			// ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1:
			// also attach the canonical runtime-event seam so the shadow
			// comparator receives real `execution-state-changed` and
			// `recovery-state-changed` events. Idempotent on re-init.
			this.attachCanonicalRuntimeEventSubscription(sessionId)
			// ACT-CLINEMM-ELM-ARCHITECTURE01-E5-E6-CORRECTION01:
			// Reset the shadow recorder for the new task identity and push
			// `task_requested(taskId)` into the shadow. The reset clears
			// the previous session's classifications / counts; the task
			// message seeds `TaskModel.identity.taskId`. Both are
			// observation-only (no legacy writes).
			if (this.taskStateShadowWiring) {
				this.taskStateShadowWiring.resetForNewTask()
				emitTaskRequested(
					{
						coordinator: this.taskStateShadowWiring.coordinator,
						now: this.taskStateShadowWiring.now,
					},
					sessionId,
				)
			}
		}
		return sessionId
	}

	/**
	 * ACT-CLINEMM-P1-PACKAGE-TASK-TELEMETRY-UNSUB-TYPECHECK01:
	 * Subscribe to phase transitions emitted by `turnStateTracker`
	 * and feed them into the `TaskTelemetryTracker`. Idempotent:
	 * re-calling detaches the previous subscription before attaching
	 * a new one (covers the new-task case where `initTask` is invoked
	 * again — the tracker survives across task boundaries, but the
	 * observer binding is per-task).
	 *
	 * Mirrors the `attachRecoveryTelemetrySubscription` shape.
	 * Observation-only: nothing on the phase-transition policy path
	 * reads from the telemetry counter.
	 */
	private attachPhaseTelemetrySubscription(): void {
		this.taskTelemetryPhaseUnsub?.()
		this.taskTelemetryPhaseUnsub = undefined
		this.taskTelemetryPhaseUnsub = this.turnStateTracker.subscribe((phase, anchorTs, epoch) => {
			try {
				// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01
				// (AMENDMENT-01 / F5): the committed epoch travels with
				// the phase so the accounting can reject a stale-epoch
				// write using the EXISTING fence authority.
				this.taskTelemetry.observeTurnPhase(phase, anchorTs, epoch)
			} catch (error) {
				Logger.error("[SdkController] TaskTelemetryTracker.observer threw; isolated.", error)
			}
		})
	}

	/**
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: subscribe to canonical
	 * recovery-state transitions for the active session and feed them
	 * into the `TaskTelemetryTracker`. Idempotent: re-calling detaches
	 * the previous subscription before attaching a new one (covers the
	 * new-task case where `initTask` is invoked again).
	 *
	 * Observation-only: nothing on the recovery-policy path reads from
	 * the telemetry counter.
	 */
	private attachRecoveryTelemetrySubscription(sessionId: string): void {
		this.taskTelemetryRecoveryUnsub?.()
		this.taskTelemetryRecoveryUnsub = undefined
		const sdkHost = this.sessions.getActiveSession()?.sdkHost
		if (!sdkHost?.subscribeRecoveryStateChange) {
			return
		}
		this.taskTelemetryRecoveryUnsub = sdkHost.subscribeRecoveryStateChange((evtSessionId, recovery) => {
			if (evtSessionId && evtSessionId !== sessionId) {
				// Stale session — ignore.
				return
			}
			this.taskTelemetry.observeRecovery(recovery)
			// ACT-CLINEMM-ELM-ARCHITECTURE01-E5-E6-CORRECTION01:
			// Mirror the recovery-state change into the shadow as a
			// HOST_RECOVERY observation. The canonical recovery
			// event is delivered separately via
			// `attachCanonicalRuntimeEventSubscription` through
			// `observeCanonicalRuntimeEvent` (RUNTIME_CANONICAL
			// origin). The host projection is DIAGNOSTIC_ONLY
			// under canonicalAvailable=true (Policy A) — canonical
			// recovery owns the actual shadow mutation. Going
			// through `emitHostRecovery` (the production ingress)
			// ensures HOST_RECOVERY never double-mutates the
			// shadow against canonical recovery.
			const shadow = this.taskStateShadowWiring
			if (shadow) {
				// ACT-CLINEMM-ELM-ARCHITECTURE01-E5-E6-SHADOW-DIFFERENTIAL01-CORRECTION02-C3.CONT.3-W10:
				// Mirror the recovery-state change into the shadow
				// as a HOST_RECOVERY observation via the
				// production ingress `emitHostRecovery`. The
				// canonical recovery-state-changed event is
				// delivered separately through
				// `attachCanonicalRuntimeEventSubscription` via
				// `observeCanonicalRuntimeEvent` —
				// RUNTIME_CANONICAL origin, APPLYs under the
				// canonical path. The host projection is
				// DIAGNOSTIC_ONLY under canonicalAvailable=true
				// (Policy A) — canonical recovery owns the
				// actual shadow mutation. Going through
				// `emitHostRecovery` ensures HOST_RECOVERY
				// never double-mutates the shadow against
				// canonical recovery. R8 carry-forward closed.
				emitHostRecovery({ coordinator: shadow.coordinator, now: shadow.now }, sessionId, recovery, true, Date.now())
			}
		})
	}

	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1:
	 * subscribe to canonical `AgentRuntimeEvent`s for the active session
	 * and deliver them read-only to the TaskState shadow comparator.
	 *
	 * Idempotent on re-init (covers the new-task case where
	 * `initTask` is invoked again): the previous unsubscribe is
	 * invoked before a new subscription is attached.
	 *
	 * Observation-only: nothing on the recovery-policy, task-control,
	 * or tool-execution path reads from this stream. The shadow
	 * comparator receives the canonical event verbatim; existing
	 * C2.1/C2.2 work decides whether and how to dedupe against the
	 * host-computed recovery projection (see
	 * `attachRecoveryTelemetrySubscription`).
	 */
	private attachCanonicalRuntimeEventSubscription(sessionId: string): void {
		// ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1-CORRECTION03:
		// delegate the full subscribe cycle (dispose previous, attach
		// new) to the production-grade owner. The controller does
		// NOT manage an unsubscribe callback directly. The owner is
		// the single source of truth for the canonical subscription
		// state, exercised by both the controller and the lifecycle
		// qualification test.
		//
		// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
		// (nineteenth-pass): wrap the existing wiring's
		// `observeCanonicalRuntimeEvent` so the canonical event
		// stream ALSO populates the host-side W carrier before
		// reaching the shadow wiring. Two reads of the same event:
		//   1. capture.observe(event)
		//      -> workingContextHostCapture._latest updated
		//         (assignment semantics — see
		//          working-context-host-capture.ts).
		//   2. wiring.observeCanonicalRuntimeEvent(input)
		//      -> shadow coordinator receives the event
		//         (unchanged from previous behavior).
		// Wrapping (rather than mutating the wiring type) keeps
		// the change Boundary-3-local; TaskShadowHostWiring
		// itself is not modified.
		const baseWiring = this.taskStateShadowWiring
		const capture = this.workingContextHostCapture
		const wrappedWiring: TaskShadowHostWiring | undefined = baseWiring
			? {
					...baseWiring,
					observeCanonicalRuntimeEvent(input) {
						capture.observe(input.event)
						baseWiring.observeCanonicalRuntimeEvent(input)
					},
				}
			: undefined
		const sdkHost = this.sessions.getActiveSession()?.sdkHost
		this.taskStateRuntimeEventsSubscription.attach(sdkHost, wrappedWiring, sessionId)
	}

	/**
	 * Plan/act mode governing the displayed task. A cloud task always runs in
	 * Act, so its completion rows render as Act output even while the user's
	 * saved local mode is Plan.
	 */
	private getDisplayedTaskMode(): Mode {
		if (this.task && isCloudSessionId(this.task.taskId)) {
			return CLOUD_SESSION_MODE
		}
		return this.stateManager.getGlobalSettingsKey("mode") === "plan" ? "plan" : "act"
	}

	/**
	 * ACT-CLINEMM-OPD-03-C3 — W2c: persist the DURABLE terminal non-success
	 * disposition on the task's history record.
	 *
	 * The committed turn phase is process-local, so this durable record is what
	 * the host Resume guard (`SdkTaskStartCoordinator.reinitExistingTaskFromId`)
	 * consults after a restart / history reopen. It carries the SAME typed
	 * facts as the live `TerminalOutcome` commit (disposition, cause,
	 * occurrence) — never a lossy label.
	 *
	 * FIRE-AND-FORGET and REPORTED: a failing disk must never block the
	 * lifecycle commit, and a failure is logged rather than represented as a
	 * successful persist.
	 */
	private persistTerminalDisposition(
		outcome: import("@shared/ExtensionMessage").TerminalOutcome,
		interruptionOccurrence: string | undefined,
	): void {
		const taskId = this.task?.taskId ?? this.sessions.getActiveSession()?.sessionId
		if (taskId === undefined) return
		const historyItem = this.stateManager.getGlobalStateKey("taskHistory")?.find((item) => item.id === taskId)
		if (historyItem === undefined) return
		const occurrence = outcome.occurrence ?? interruptionOccurrence
		const next: import("@shared/HistoryItem").HistoryItem = {
			...historyItem,
			terminalDisposition: {
				kind: "terminal_non_success",
				disposition: outcome.disposition,
				cause: outcome.cause,
				...(occurrence !== undefined ? { occurrence } : {}),
				recordedAt: Date.now(),
			},
		}
		void this.taskHistory.updateTaskHistoryItem(next).catch((error) => {
			Logger.warn(
				`[OPD-03-C3] could not persist the terminal disposition for ${taskId}: ${error instanceof Error ? error.message : String(error)}`,
			)
		})
	}

	async reinitExistingTaskFromId(taskId: string): Promise<void> {
		// ACT-CLINEMM-DOGFOOD-CORRECTION04-CORRECTION02: the canonical
		// "streaming" transition for the resume path is asserted by
		// `SdkTaskStartCoordinator.reinitExistingTaskFromId` AFTER the
		// inner `clearTask()` ran and AFTER `startNewSession` resolves.
		// We deliberately do NOT call `turnStateTracker.set("streaming")`
		// here — that would produce two writers at the same logical
		// transition (this controller + the coordinator). The coordinator
		// is the sole writer; the controller only injects the shared
		// tracker via the `setTurnPhase` callback in its constructor
		// options.
		this.messageTranslatorState.clearTurnOutcome()
		await this.taskStart.reinitExistingTaskFromId(taskId)
		// ACT-CLINEMM-TASKHEADER-LIVE-TIMER-ZERO-RESET01: anchor the
		// host-owned task telemetry tracker for the resumed task
		// identity. Mirrors the initTask anchor at line 1666. Without
		// this, the resume seam left taskTelemetry undefined (fresh
		// controller / host reload) or stale (existing controller),
		// which manifested as `00:00` or the prior task's elapsed
		// value on the TaskHeader for an actively-running task.
		//
		// The session id is the resumed task's id (the coordinator's
		// `createAndSetTask(startResult.sessionId)` at line 347 uses
		// the same id the resume was requested with). If a newer
		// intent superseded this op while `startNewSession` was
		// awaiting, `getActiveSession()` returns undefined or the
		// newer session id — in either case we must not anchor the
		// telemetry for the wrong task.
		const sessionId = this.sessions.getActiveSession()?.sessionId
		if (sessionId && sessionId === taskId) {
			const historyItem = this.stateManager.getGlobalStateKey("taskHistory")?.find((item) => item.id === sessionId)
			const persistedTs = historyItem?.ts
			this.taskTelemetry.startTask(
				sessionId,
				typeof persistedTs === "number" && Number.isFinite(persistedTs) ? persistedTs : undefined,
			)
			// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 /
			// W3): a RESUME starts a NEW capture generation too, so the
			// task's freshness bookkeeping is dropped here as well.
			this.forgetDurationCaptureGeneration?.(sessionId)
			// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: restore the
			// persisted accounting on the RESUME seam too. A supported
			// nonterminal recovery therefore preserves the known
			// accumulated durations, and the interval spanning the
			// restart is NOT claimed — the restored accounting re-opens
			// an interval in the recorded category from the CURRENT
			// monotonic clock.
			this.restoreDurationAccountingSafely?.(sessionId, historyItem)
			// ACT-CLINEMM-RESUME-SUBSCRIPTION-PARITY01: attach the
			// canonical runtime-event subscription and the recovery
			// telemetry subscription on the resume seam so a resumed
			// task receives the SAME authoritative subscription set as
			// a freshly-created task. Mirrors `initTask`'s post-
			// coordinator block (lines 1670-1675). Both attach helpers
			// are idempotent on re-init (they dispose the previous
			// listener before attaching a new one), so the cardinality
			// invariant holds across repeated resumes. The
			// `sessionId === taskId` fence above already protects
			// against superseding intents. This closes the LTZ01 P2
			// residue and makes the
			// `canonical-event-subscription.ts:35-39` doc-comment
			// accurate.
			this.attachRecoveryTelemetrySubscription(sessionId)
			this.attachCanonicalRuntimeEventSubscription(sessionId)
		}
	}

	/**
	 * ACT-CLINEMM-MCP-SUPERVISION-V2-01: send ONE ordinary TEXT feedback
	 * message to the session the MCP mutation client owns.
	 *
	 * WHY THIS IS NOT `SdkController.askResponse()`
	 *
	 * `SdkController.askResponse()` forwards `this.task?.taskState?.askResponse`
	 * into the follow-up coordinator, and
	 * `TaskProxy.handleWebviewAskResponse` PERSISTS that response type on
	 * the task proxy (`state.askResponse = askResponse`). After a UI
	 * "Approve" click the stored value is `"yesButtonClicked"`, and
	 * `SdkFollowupCoordinator.askResponse` forwards it into
	 * `SdkInteractionCoordinator.resolvePendingToolApproval`, which
	 * APPROVES the pending tool.
	 *
	 * An MCP text message must never be able to answer an approval. So
	 * this method calls the follow-up coordinator DIRECTLY, with NO
	 * response-type argument: the coordinator's approval resolver then
	 * receives `undefined`, which approves nothing and denies nothing,
	 * and the message is routed as ordinary follow-up text.
	 *
	 * THE FENCES, IN ORDER
	 *
	 *   1. The session MUST be the ACTIVE session (the seam enforces
	 *      ownership; this method re-checks it at the boundary).
	 *   2. The epoch MUST equal the CURRENT conversation epoch.
	 *   3. The run identity MUST match when the runtime reports one.
	 *   4. The phase MUST be one the production follow-up path supports.
	 *   5. The session identity is RE-CHECKED AFTER the dispatch await,
	 *      so a task switch that happened while the message was in
	 *      flight yields `superseded` and the replacement task is
	 *      untouched.
	 */
	private async sendSupervisionFeedback(input: {
		readonly sessionId: string
		readonly expectedEpoch: number
		readonly expectedRunId?: string
		readonly text: string
	}): Promise<ControlSeamFeedbackAuthorityOutcome> {
		const activeSession = this.sessions.getActiveSession()
		if (!activeSession || activeSession.sessionId !== input.sessionId) {
			// The owned session is no longer the active one — a task
			// switch or a session replacement happened.
			return { outcome: "superseded", reason: "session-is-not-active" }
		}
		const currentEpoch = this.messageTranslatorState.getMinter().epoch
		if (currentEpoch !== input.expectedEpoch) {
			return { outcome: "rejected", reason: "epoch-mismatch" }
		}
		const phase = this.turnStateTracker.currentPhase
		// THE PHASE POLICY, derived from the production follow-up
		// semantics — NOT invented to satisfy a table.
		//
		//   - `awaiting_approval`: the follow-up coordinator's
		//     `resolvePendingToolApproval` would be consulted with an
		//     UNDEFINED response type, which leaves the approval
		//     pending and routes the text as a queued follow-up. That is
		//     safe in itself, but the approval interaction and the
		//     feedback would then COMPETE for the same interaction
		//     slot. The approval fence wins: feedback is REJECTED while
		//     an approval is pending.
		//   - `compacting`: an internal SYSTEM transition owns the next
		//     step; no user action is actionable while it runs.
		//   - `error`: there is no proven ordinary-message recovery path
		//     that is safe to assert from here.
		if (phase === "awaiting_approval") {
			return { outcome: "rejected", reason: "approval-pending", phase }
		}
		if (phase === "compacting") {
			return { outcome: "rejected", reason: "compaction-in-progress", phase }
		}
		if (phase === "error") {
			return { outcome: "rejected", reason: "task-in-error-state", phase }
		}

		// THE RUN IDENTITY FENCE. When the runtime reports a run id, it
		// MUST match the one the client asserted. An absent expected run
		// id does NOT widen the fence: the session + epoch fences still
		// apply, and a supplied-but-different run id is a rejection.
		const snapshot = activeSession.sdkHost?.runtimeSnapshot?.(activeSession.sessionId)
		if (input.expectedRunId !== undefined && snapshot?.runId !== input.expectedRunId) {
			return { outcome: "rejected", reason: "run-mismatch", phase }
		}

		// THE DISPATCH BOUNDARY. The message is delivered through the
		// EXISTING follow-up authority. When the session's turn is still
		// running, that authority routes the message into the EXISTING
		// pending-prompt queue with `delivery: "queue"` — the queue
		// acknowledges it with its OWN prompt id, which is the
		// correlatable identity the `queued` outcome reports.
		//
		// ACT-CLINEMM-MCP-SUPERVISION-V2-CORR01: the delivery goes
		// through the CANONICAL turn-start prelude — the SAME method
		// the ordinary UI route uses. The V2 implementation called the
		// follow-up coordinator DIRECTLY, which skipped:
		//
		//   - the `same_task_continued` emission (the only accepted
		//     exit from `resumable` in the shadow's lifecycle),
		//   - the fence of the PREVIOUS canonical run (so a late
		//     terminal event from the retired run cannot poison the
		//     resumed task),
		//   - the turn phase write to `streaming`,
		//   - the clearing of the previous turn's completion signal,
		//   - the publication of the updated state to the webview.
		//
		// Those are LIFECYCLE operations, not UI conveniences: without
		// them a completed or resumable task does not re-enter the
		// correct Elm / C9 / C10 lifecycle.
		//
		// THE RESPONSE TYPE IS `undefined`. The canonical prelude takes
		// the response type as an EXPLICIT parameter, so this route can
		// never forward the persisted `taskState.askResponse` — the
		// value the UI's "Approve" click leaves behind, which would
		// APPROVE the next pending tool.
		const wasRunning = activeSession.isRunning
		try {
			await this.performCanonicalTurnStart({
				prompt: input.text,
				responseType: undefined,
				writerId: "controller-ask-response",
			})
		} catch (error) {
			Logger.error("[SdkController] supervision feedback failed:", error)
			return { outcome: "unknown_outcome", reason: "host-failure", phase }
		}

		// RE-CHECK THE OWNERSHIP AT THE ACTUAL DISPATCH BOUNDARY. A
		// task switch during the dispatch must NOT deliver the message
		// to the replacement task.
		const afterSession = this.sessions.getActiveSession()
		if (!afterSession || afterSession.sessionId !== input.sessionId) {
			return { outcome: "superseded", reason: "session-changed-during-dispatch", phase }
		}

		if (wasRunning) {
			// The message went into the EXISTING queue. Read the queue's
			// OWN state to obtain the correlatable identity of the item
			// that was just enqueued.
			const queuedPromptId = await this.findQueuedPromptId(input.sessionId, input.text)
			if (!queuedPromptId) {
				// The queue did not acknowledge the item with a
				// correlatable identity. Reporting `queued` without one
				// would violate the contract, so the outcome is
				// `unknown_outcome` — the client must reconcile rather
				// than blindly repeat the prompt.
				return { outcome: "unknown_outcome", reason: "queue-acknowledgement-unavailable", phase }
			}
			return { outcome: "queued", queuedPromptId, phase }
		}
		return { outcome: "accepted", phase }
	}

	/**
	 * ACT-CLINEMM-MCP-SUPERVISION-V2-01: read the EXISTING pending-prompt
	 * queue and return the id of the item that carries `prompt`.
	 *
	 * The id is the QUEUE'S OWN identity (`SessionPendingPrompt.id`) — the
	 * seam never mints one. The item is bound to `sessionId`, so a
	 * replacement session's queue can never be matched by mistake.
	 *
	 * Returns `undefined` when the queue does not (yet) carry the item —
	 * the caller then reports `unknown_outcome` rather than a `queued`
	 * outcome without a correlatable identity.
	 */
	private async findQueuedPromptId(sessionId: string, prompt: string): Promise<string | undefined> {
		const activeSession = this.sessions.getActiveSession()
		if (!activeSession || activeSession.sessionId !== sessionId) {
			return undefined
		}
		const host = activeSession.sdkHost
		if (typeof host?.pendingPrompts !== "function") {
			return undefined
		}
		try {
			const prompts = await host.pendingPrompts("list", { sessionId })
			// The queue dedupes by prompt text, so the LAST matching entry
			// is the one this dispatch created.
			for (let index = prompts.length - 1; index >= 0; index--) {
				const entry = prompts[index]
				if (entry?.prompt === prompt) {
					return entry.id
				}
			}
		} catch (error) {
			Logger.warn("[SdkController] failed to read the pending-prompt queue for a supervision feedback:", error)
		}
		return undefined
	}

	/**
	 * ACT-CLINEMM-MCP-SUPERVISION-V2-01: cancel the session the MCP
	 * mutation client owns, through the EXISTING `cancelTask()` lifecycle.
	 *
	 * It is the SAME method the webview's Cancel button reaches, so the
	 * cancel fence, the interaction cleanup, the background-job
	 * containment and the terminal-phase authority are all preserved. No
	 * PID is killed and no independent SDK abort path is used.
	 *
	 * THE FENCES, IN ORDER
	 *
	 *   1. The session MUST be the ACTIVE session (the seam enforces
	 *      ownership; this method re-checks it).
	 *   2. The epoch MUST equal the CURRENT conversation epoch.
	 *   3. The run identity MUST match when the runtime reports one.
	 *   4. A session that already reached a TERMINAL phase yields
	 *      `already_terminal` — the cancellation is a no-op and must NOT
	 *      overwrite the committed terminal completion.
	 *   5. The session identity is RE-CHECKED at the dispatch boundary,
	 *      so a late cancellation never stops a replacement task.
	 */
	private async cancelSupervisionRun(input: {
		readonly sessionId: string
		readonly expectedEpoch: number
		readonly expectedRunId?: string
	}): Promise<ControlSeamCancelAuthorityOutcome> {
		const activeSession = this.sessions.getActiveSession()
		if (!activeSession || activeSession.sessionId !== input.sessionId) {
			return { outcome: "superseded", reason: "session-is-not-active" }
		}
		const currentEpoch = this.messageTranslatorState.getMinter().epoch
		if (currentEpoch !== input.expectedEpoch) {
			return { outcome: "rejected", reason: "epoch-mismatch" }
		}
		const snapshot = activeSession.sdkHost?.runtimeSnapshot?.(activeSession.sessionId)
		if (input.expectedRunId !== undefined && snapshot?.runId !== input.expectedRunId) {
			return { outcome: "rejected", reason: "run-mismatch" }
		}
		const phaseBefore = this.turnStateTracker.currentPhase
		// A session that already reached an authoritative terminal
		// outcome keeps that outcome. Cancelling it must NOT publish a
		// `resumable` phase over a committed `completed`.
		if (phaseBefore === "completed" || phaseBefore === "error" || phaseBefore === "resumable") {
			return { outcome: "already_terminal", phase: phaseBefore }
		}
		try {
			await this.cancelTask()
		} catch (error) {
			Logger.error("[SdkController] supervision cancellation failed:", error)
			return { outcome: "unknown_outcome", reason: "host-failure", phase: phaseBefore }
		}
		// RE-CHECK THE OWNERSHIP AT THE ACTUAL DISPATCH BOUNDARY. A
		// replacement task must never be cancelled by a late request.
		const afterSession = this.sessions.getActiveSession()
		if (afterSession && afterSession.sessionId !== input.sessionId) {
			return { outcome: "superseded", reason: "session-changed-during-cancellation", phase: phaseBefore }
		}
		return { outcome: "accepted", phase: this.turnStateTracker.currentPhase }
	}

	async cancelTask(): Promise<void> {
		// Fence first: mark resumable before aborting so any straggler events from the aborted
		// turn land on the wrong side of the UI mode. (Full fence-before-abort epoch bump lands
		// in S6; this sets the authoritative phase now.)
		this.turnStateTracker.setWithWriter("resumable", undefined, this.writerIdentity("controller-cancel-task"))
		// ACT-CLINEMM-SESSION-AUTONOMY01 + CORRECTION02: cancellation of the
		// currently-running task destroys only the bound override. A pre-armed
		// intent for the next task SURVIVES this cancellation — the user may have
		// explicitly armed a follow-up task before cancelling the current one.
		// Cancellation of the current task means "stop this one", not "abort my
		// plans for the next one".
		this.sessionAutoApproval.clearActiveOverride()
		// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: freeze the elapsed clock at
		// the moment of cancellation so the header shows the task duration
		// at interruption, not a perpetually-ticking value.
		this.taskTelemetry.endTask()
		// ACT-CLINEMM-ELM-ARCHITECTURE01-E5-E6-CORRECTION01:
		// Emit `task_cancelled` into the shadow so the host-initiated
		// cancellation path is observed. The shadow's reducer transitions
		// the lifecycle to `cancelled`, which projects to `resumable`
		// (matching the legacy `turnStateTracker.set("resumable")` above).
		if (this.taskStateShadowWiring) {
			emitTaskCancelled(
				{ coordinator: this.taskStateShadowWiring.coordinator, now: this.taskStateShadowWiring.now },
				this.turnStateTracker.currentPhase,
			)
		}
		// Upstream: a sandbox start that never produced a record must be
		// cancelled too — there is nothing to resume in that case.
		if (this.cloud.cancelPendingStartFor(this.task)) {
			// The sandbox never started and its record is being deleted, so there is
			// nothing to resume: return to the home view instead of offering Resume Task.
			await this.clearTask()
			return
		}
		await this.taskControl.cancelTask()
	}

	/**
	 * ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01: cancel the in-flight
	 * background command (if any) for the active session. Called by the
	 * webview's Cancel button via the gRPC `cancelBackgroundCommand`
	 * handler (see `cancelBackgroundCommand.ts`). The handler's job is
	 * to terminate the running `run_commands` BEFORE the rest of the
	 * task is cancelled, so the user always sees the runtime actually
	 * settle the in-flight command rather than racing it.
	 *
	 * ACT-CLINEMM-BACKGROUND-COMMAND-LIFECYCLE-OWNERSHIP01:
	 * When `jobId` is provided, the cancel is scoped to a single
	 * backgrounded CommandJob (multi-job sessions preserve
	 * independent cancellation targets — see BGCARD-05). When
	 * omitted, falls back to the legacy session-wide cancel for
	 * back-compat with callers that have not yet been updated.
	 */
	async cancelBackgroundCommand(jobId?: string): Promise<void> {
		const activeSession = this.sessions.getActiveSession()
		if (!activeSession) {
			Logger.debug("[SdkController] cancelBackgroundCommand: no active session")
			return
		}
		// ACT-CLINEMM-BJCC-04-C1 (W1) — OWNERSHIP VERIFICATION AT THE HOST
		// MUTATION BOUNDARY.
		//
		// `backgroundCommandJobStates` is CONTROLLER-LEVEL and session-LESS, so
		// an identity published to the webview is NOT evidence that it belongs
		// to the task the operator is looking at. Before this correction the
		// ONLY thing standing between a rendered row and a cancellation request
		// was React (`canCancel: isRunning`), which is not an authority.
		//
		// The refusal below uses the owner metadata the controller ALREADY owns
		// (`backgroundCommandJobOwners`, the launch-time
		// `CommandJob.ownerSessionId` recorded by PHCF01/PHCF17). It introduces
		// NO new registry and NO new state:
		//
		//   - owner RECORDED and different from the active session ⇒ the request
		//     targets a job this session does not own ⇒ REFUSED. This is the
		//     unauthorized-cancellation boundary.
		//   - owner ABSENT ⇒ unknown provenance. The request is ALLOWED: the
		//     incumbent session-scoped cancel contract is preserved for hosts
		//     and callers that never supplied an owner, and the targeted
		//     `CommandJobManager` still authorizes it (a job that is not live in
		//     this session's manager is a no-op, never a cross-session kill).
		if (jobId !== undefined) {
			const recordedOwner = this.backgroundCommandJobOwners[jobId]
			if (recordedOwner !== undefined && recordedOwner !== activeSession.sessionId) {
				Logger.warn(
					`[SdkController] cancelBackgroundCommand REFUSED: job ${jobId} is owned by session ${recordedOwner}, not the active session ${activeSession.sessionId}`,
				)
				return
			}
		}
		// The active session's host is a `VscodeSessionHost` (the only
		// client that owns a `CommandJobManager`). Cast at the seam —
		// `SdkSessionHost` doesn't expose this method because it's
		// host-specific to VS Code.
		const host = activeSession.sdkHost as VscodeSessionHost & {
			cancelBackgroundCommand?: (jobId?: string) => Promise<number>
		}
		if (typeof host.cancelBackgroundCommand !== "function") {
			Logger.debug(
				"[SdkController] cancelBackgroundCommand: active session host does not support background command cancellation",
			)
			return
		}
		await host.cancelBackgroundCommand(jobId)
		// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
		// (correction01): the cancel RPC no longer pre-emptively
		// flips the scalar `backgroundCommandRunning = false`. The
		// scalar is now DERIVED from the per-job projection map;
		// when the cancel-target job settles, the runner fires
		// `onBackgroundStateChange(false, jobId, "cancelled")` and
		// the controller recomputes the scalar correctly
		// (preserving any other running siblings in a multi-job
		// session). The previous code silently flipped the scalar
		// to false even when a sibling job was still running.
		//
		// We still mirror the per-job projection update here so
		// the next `getStateToPostToWebview` doesn't return stale
		// state if the post runs before the runner's
		// `terminalPromise` settles. The cancel-target job is
		// stamped with `"cancelled"`; siblings stay
		// `"running"`. The legacy session-wide cancel (jobId
		// undefined) marks every currently-running entry, matching
		// the pre-correction01 contract for callers that have not
		// been updated.
		if (jobId && this.backgroundCommandJobStates[jobId] === "running") {
			this.backgroundCommandJobStates[jobId] = "cancelled"
		} else if (!jobId) {
			for (const k of Object.keys(this.backgroundCommandJobStates)) {
				if (this.backgroundCommandJobStates[k] === "running") {
					this.backgroundCommandJobStates[k] = "cancelled"
				}
			}
		}
		// Recompute the scalar from the (updated) projection map.
		// If a sibling is still running, the scalar stays true.
		const previousRunning = this.backgroundCommandRunning
		const anyRunning = Object.values(this.backgroundCommandJobStates).some((s) => s === "running")
		this.backgroundCommandRunning = anyRunning
		this.backgroundCommandTaskId = anyRunning ? this.backgroundCommandTaskId : undefined
		// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
		// (correction01): best-effort post so the optimistic
		// cancel-projection stamp is visible in the webview
		// before the runner's `terminalPromise` settles. The
		// eventual `updateBackgroundCommandState` call from the
		// runner will reconcile to the same state (idempotent).
		// Mirrors the same pattern used elsewhere in the
		// lifecycle callback wiring.
		if (previousRunning !== anyRunning) {
			await Controller.maybeReevaluateDeferredContinuation(
				previousRunning,
				anyRunning,
				anyRunning ? this.backgroundCommandTaskId : undefined,
				this.sessionEvents,
			)
		}
		this.postStateToWebview().catch((error) => {
			Logger.warn(
				`[SdkController] Failed to post state after cancel (jobId=${jobId ?? "session-wide"}, anyRunning=${anyRunning}): ${error instanceof Error ? error.message : String(error)}`,
			)
		})
	}

	/**
	 * "Proceed While Running": detach every in-flight foreground terminal
	 * command. Each pending run_commands call returns its partial output plus
	 * the log file path the remaining output is redirected to, and the agent
	 * turn continues while the commands keep running in their terminals.
	 */
	async proceedWhileRunningCommand(): Promise<void> {
		const detached = this.foregroundCommands.proceedWhileRunning()
		if (detached === 0) {
			Logger.warn("[SdkController] proceedWhileRunningCommand: No foreground command is running")
		}
	}

	async cancelQueuedPrompt(promptId: string): Promise<void> {
		const trimmedPromptId = promptId.trim()
		if (!trimmedPromptId) {
			Logger.warn("[SdkController] cancelQueuedPrompt: Missing prompt id")
			return
		}

		const activeSession = this.sessions.getActiveSession()
		if (!activeSession) {
			Logger.warn("[SdkController] cancelQueuedPrompt: No active session")
			return
		}

		// ACT-CLINEMM-BJCC-05-C1 (Q2) — HOST-OWNED AUTHORITY AT THE MUTATION
		// BOUNDARY.
		//
		// RED (reproduced by
		// `src/sdk/__tests__/queue-mutation-authorization.bjcc05c1.test.ts`):
		// this handler deleted ANY entry whose id the caller supplied, so a
		// REQUIRED background terminal wake (`jobId` set) and a TRUSTED RUNTIME
		// CONTINUATION (`runtimeControlKind` set) could be suppressed by naming
		// their ids. The webview hides the cancel affordance for those entries,
		// but a hidden control is not authorization: the transport accepts the
		// request from any client.
		//
		// The discriminators below are the HOST's own structural markers —
		// exactly the ones the queue projection already publishes — so
		// eligibility is decided by host-owned metadata, never by prompt text
		// and never by a UI state. The removal of a host-owned obligation stays
		// with its owner: the queue consumer drains it (shift/coalesce) and
		// `discardQueuedWakeForJobId` reconciles it, both of which are untouched
		// by this refusal.
		const pendingEntries = await activeSession.sdkHost.pendingPrompts("list", {
			sessionId: activeSession.sessionId,
		})
		const targetEntry = (pendingEntries ?? []).find((entry) => entry.id === trimmedPromptId)
		if (targetEntry && isHostOwnedQueueEntry(targetEntry)) {
			Logger.warn(
				`[SdkController] cancelQueuedPrompt: refused — entry ${trimmedPromptId} is host-owned (background terminal wake or trusted runtime continuation)`,
			)
			return
		}

		const result = await activeSession.sdkHost.pendingPrompts("delete", {
			sessionId: activeSession.sessionId,
			promptId: trimmedPromptId,
		})
		if (!result.removed) {
			Logger.warn(`[SdkController] cancelQueuedPrompt: Prompt not found: ${trimmedPromptId}`)
		}
		await this.postStateToWebview()
	}

	/**
	 * ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01 / CORRECTION02:
	 *
	 * Dual-delivery arbitration: discard a queued terminal-wake
	 * prompt for a specific jobId. Used by
	 * `BackgroundNotifyCoordinator.resolveObligation` when Path B
	 * (command_status observation) supersedes Path A's already-
	 * enqueued wake for the same (sessionId, jobId) triple.
	 *
	 * The wake prompt carries `Job: <jobId>` on a deterministic
	 * line (see `formatTerminalWakePrompt`). We list the session's
	 * pendingPrompts, locate the entry whose prompt starts with
	 * `BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX` and contains the
	 * target jobId, and delete it.
	 *
	 * Idempotent: returns `{ kind: "not_found" }` when no matching
	 * wake is queued (already drained, never enqueued, or another
	 * path already discarded it). Non-throwing — host errors are
	 * swallowed with a Logger.warn.
	 */
	discardQueuedWakeForJobId(
		sessionId: string,
		jobId: string,
	):
		| { kind: "discarded"; jobId: string; promptId: string | undefined }
		| { kind: "not_found"; jobId: string }
		| Promise<{ kind: "discarded"; jobId: string; promptId: string | undefined } | { kind: "not_found"; jobId: string }> {
		const active = this.sessions?.getActiveSession()
		if (!active || active.sessionId !== sessionId) {
			// Owner isolation: the wake was enqueued for a
			// different session; do not touch its queue.
			return { kind: "not_found", jobId }
		}
		return discardQueuedWakeForJobIdOnHost(
			active.sdkHost as unknown as Parameters<typeof discardQueuedWakeForJobIdOnHost>[0],
			sessionId,
			jobId,
			Logger,
		)
	}

	/**
	 * Manually compact (condense) the active task's conversation. Triggered by
	 * the compact button and the `/compact` (alias `/smol`) slash command.
	 * Mirrors the CLI's `/compact` local command: runs an SDK manual compaction
	 * and persists the compaction sidecar so the model's working context is
	 * reduced on the next turn and later resumes.
	 */
	async compactTask(): Promise<void> {
		await this.compaction.compactTask()
	}

	async clearTask(): Promise<void> {
		this.pendingClineAuthRetryPrompt = undefined
		// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2):
		// RECLAIM the task-scoped filesystem-permission observation state
		// through the EXISTING task lifecycle.
		//
		// `clearTask` is the universal task-terminating choke-point, so it
		// is the correct place to drop the previous task's observations. The
		// observation set is task-scoped and in-process; without this the
		// set would survive the task that produced it.
		//
		// The task id is captured BEFORE the task is torn down.
		const clearedTaskId = this.task?.taskId
		if (clearedTaskId) {
			filesystemPermissionObservationRuntime.clearTask(clearedTaskId)
		}
		// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: record the TASK
		// END at the canonical task owner (`clearTask` is the universal
		// choke-point for every task-terminating path). The recorder is
		// dogfood-only (a strict no-op when disabled), so the task
		// lifecycle is unaffected. The active session id is captured
		// BEFORE the task is torn down.
		const clearedSessionId = this.sessions.getActiveSession()?.sessionId
		if (clearedSessionId) {
			recordMycEvaluation(clearedSessionId, "task_ended", {
				taskId: clearedSessionId,
				detail: "clear_task",
			})
		}
		// No active task — UI returns to idle (input enabled, no buttons/thinking).
		this.turnStateTracker.setWithWriter("idle", undefined, this.writerIdentity("controller-clear-task"))
		// ACT-CLINEMM-SESSION-AUTONOMY01 + CORRECTION02: clearTask is the
		// universal choke-point that covers (a) the user clicking "New Task",
		// (b) initTask calling clearTask() before starting a new session,
		// (c) any controller-driven reset. It destroys ONLY the bound override;
		// a pre-armed intent for the next task SURVIVES clearTask (it is
		// consumed later by consumePendingOverride at the new session-id
		// allocation site). This is the property the user expects when they
		// arm a follow-up task before clearing the current one.
		this.sessionAutoApproval.clearActiveOverride()
		// ACT-CLINEMM-ELM-ARCHITECTURE01-E5-E6-CORRECTION01:
		// Emit `task_reset` into the shadow so the host-initiated reset
		// path is observed. The shadow's reducer transitions the lifecycle
		// back to `idle`. Observation-only.
		if (this.taskStateShadowWiring) {
			emitTaskReset(
				{ coordinator: this.taskStateShadowWiring.coordinator, now: this.taskStateShadowWiring.now },
				this.turnStateTracker.currentPhase,
			)
		}
		this.pendingStartRetry = undefined
		// ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: `clearTask` is the
		// universal task-terminating choke-point. Drop the bounded
		// published-task-state record so the previous task's TaskHeader
		// projection cannot be returned for the next active task.
		//
		// The optional call keeps this method executable against the
		// plain-object harnesses that invoke
		// `SdkController.prototype.clearTask` with a hand-built `this`
		// (they bypass the constructor's field initializers). In a real
		// controller the store ALWAYS exists.
		this.publishedTaskState?.invalidate()
		// A cloud task still provisioning has no SDK session for taskControl to end;
		// stop it here so it cannot re-install its view after the user left.
		this.cloud.cancelPendingStart()
		await this.taskControl.clearTask()
		await this.postStateToWebview()
	}

	/**
	 * ACT-CLINEMM-SESSION-AUTONOMY01: Activate or deactivate the
	 * session-scoped auto-approval override for the current task.
	 *
	 * The override is bound to the active SDK session id. Activating it
	 * ("all") projects ordinary AutoApprove categories enabled AND routes
	 * commands through the canonical policy lattice in `"all"` host mode.
	 * Hard DENY / execution_plan_invalid still DENY (the override does
	 * not bypass the policy).
	 *
	 * The override is EPHEMERAL — it never touches global settings and is
	 * destroyed by clearTask/cancelTask. Activating without an active
	 * session is a no-op (the toggle will be inert until a task starts).
	 *
	 * ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
	 * The store mutation is the SOURCE OF TRUTH for the override value,
	 * but the runtime's tool registry (`CoreSessionConfig.enableSubmitAndExit`
	 * → `submit_and_exit` registered + `completionPolicy.requireCompletionTool`)
	 * is frozen at session construction time. When the bound override
	 * changes for an already-active session, we MUST request a bounded
	 * rebuild so the new toolset reaches the model. The coordinator
	 * `sessionAutoApprovalRebuild` handles that path via the standard
	 * `SdkSessionRebuildScheduler` (idle-deferred, silent).
	 */
	/**
	 * ACT-CLINEMM-ALM-01-C1 (W2): resolve the currently EFFECTIVE Learn
	 * envelope through the incumbent resolution inputs the receiving
	 * CommandJobManager uses. Unknown ⇒ no supported route / no identity.
	 */
	private async resolveLearnEffectiveEnvelope(): Promise<LearnEnvelopeResolution | undefined> {
		const sandboxMode = resolveExperimentalSandboxMode()
		if (sandboxMode !== "seatbelt-experimental") {
			return { supportedRoute: false, backendAvailable: false }
		}
		const backend = await defaultSandboxBackendResolver(sandboxMode)
		const cwd = this.lastKnownWorkspaceRoot
		if (typeof cwd !== "string" || cwd.length === 0) {
			return { supportedRoute: true, backendAvailable: backend !== undefined }
		}
		const workspaceRoots = await resolveActiveWorkspaceRootsForSandbox()
		const snapshot = resolveSafeYoloCapabilityFromState({
			network: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowNetwork"),
			sshAgent: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowSshAgent"),
		})
		const identity = computeLearnEnvelopeIdentity({
			cwd,
			workspaceRoots,
			networkOverride: snapshot.network,
			sshAgentOverride: snapshot.sshAgent,
		})
		return {
			supportedRoute: true,
			backendAvailable: backend !== undefined,
			identity,
			summary: summarizeLearnEnvelopeScope(identity),
		}
	}

	/**
	 * ACT-CLINEMM-ALM-02 (W1b): operator settings boundary for the ONE
	 * persistent global Learn preference. Called ONLY by the operator
	 * `updateSettings` RPC handler AFTER the durable StateManager write is
	 * acknowledged. Mirrors the acknowledged value into the live store
	 * (enable → next supported task binds automatically; disable → immediate
	 * revocation of the Learn-generated binding and any stale in-flight
	 * admission, restoring the legitimate ordinary override). Never cancels an
	 * already-started process and never mutates category settings.
	 */
	async applyGlobalApprovalLearningPreference(enabled: boolean): Promise<void> {
		const next = enabled === true
		const confirmed = this.stateManager.getGlobalSettingsKey("clinemmApprovalLearningEnabled") === true
		// Fail closed: mirror only the DURABLE acknowledged value.
		this.sessionAutoApproval.setGlobalLearnPreference(confirmed === next ? next : confirmed)
		// ACT-CLINEMM-ALM-03-C4 (W1.A / A1): on Learn ACTIVATION, settle any
		// already-pending approval occurrence as a typed refusal through the
		// incumbent lifecycle. A card published while OFF is a stale occurrence
		// the moment Learn is selected — no active approval/pending/wait, no
		// new card, no republish, no approval.
		if (this.sessionAutoApproval.isGlobalLearnEnabled()) {
			this.interactions.settlePendingToolApprovalForLearnActivation()
		}
		this.sessionAutoApprovalRebuild?.handleOverrideChanged("none")
		await this.postStateToWebview()
	}

	/**
	 * ACT-CLINEMM-ALM-02 (W1c): automatic per-task internal binding under the
	 * explicit persistent global Learn preference, with no per-task
	 * confirmation. Resolves the CURRENT independently authorized envelope
	 * (same incumbent resolver the receiver uses), revalidates owner/session/
	 * generation across the await, and binds it to the live session. No
	 * token/envelope ever transfers across tasks/owners/epochs: a new task
	 * derives its own binding, and a changed scope re-binds with a fresh
	 * generation (invalidating every captured token/plan).
	 */
	private async ensureGlobalLearnBinding(): Promise<void> {
		if (!this.sessionAutoApproval.isGlobalLearnEnabled()) {
			return
		}
		const sessionId = this.sessions.getActiveSession()?.sessionId
		if (!sessionId) {
			return
		}
		if (!this.sessionAutoApproval.isGlobalLearnSelectedForSession(sessionId)) {
			return
		}
		const generation = this.sessionAutoApproval.getAuthorityGeneration()
		const envelope = await this.resolveLearnEffectiveEnvelope()
		// Revalidate across the await: the same session, the same generation,
		// the same still-selected global preference. Anything else fails
		// closed (ordinary policy).
		if (!this.sessionAutoApproval.isGlobalLearnEnabled()) {
			return
		}
		if (this.sessions.getActiveSession()?.sessionId !== sessionId) {
			return
		}
		if (this.sessionAutoApproval.getAuthorityGeneration() !== generation) {
			return
		}
		if (!this.sessionAutoApproval.isGlobalLearnSelectedForSession(sessionId)) {
			return
		}
		const digest = envelope?.identity?.digest
		if (
			envelope?.supportedRoute !== true ||
			envelope?.backendAvailable !== true ||
			typeof digest !== "string" ||
			digest.length === 0
		) {
			// ACT-CLINEMM-ALM-02-C1 (P0-E): a NON-APPLICABLE route (unsupported
			// route or unavailable backend) must never bind or promote the
			// effective Learn override. The incumbent selector refuses Learn on
			// those routes, so an effective all-learn override would grant ALL
			// host authority with no Learn record (implicit ALL). Nothing is
			// bound; the ordinary policy stays in force.
			return
		}
		this.sessionAutoApproval.rebindGlobalLearnEnvelope(sessionId, digest, envelope?.summary ?? "")
	}

	async setSessionAutoApprovalOverride(override: SessionAutoApprovalOverride, learnProposalId?: string): Promise<void> {
		const sessionId = this.sessions.getActiveSession()?.sessionId
		const prev = sessionId ? this.sessionAutoApproval.getOverride(sessionId) : "none"
		if (isLearnConsentSelected(override)) {
			// ACT-CLINEMM-ALM-01-C2 (W2): a Learn selection is accepted ONLY
			// against a host-issued proposal the operator explicitly
			// confirmed. A legacy/direct `all-learn` (no proposal id) mints
			// nothing: it neither selects Learn nor binds an envelope.
			// The captured generation/subject is revalidated AFTER the awaits
			// so a change during envelope resolution cannot bind stale consent.
			const proposal = this.sessionAutoApproval.getLearnEnvelopeProposal(sessionId, learnProposalId)
			if (proposal === undefined) {
				Logger.warn(
					"[SessionAutoApproval] refusing a Learn selection without a current confirmed proposal (stale/unknown/foreign/replayed)",
				)
				this.sessionAutoApprovalRebuild.handleOverrideChanged(prev)
				await this.postStateToWebview()
				return
			}
			const generationAtConfirm = proposal.generation
			const envelope = await this.resolveLearnEffectiveEnvelope()
			const sessionAfterAwait = this.sessions.getActiveSession()?.sessionId
			if (
				sessionAfterAwait !== sessionId ||
				this.sessionAutoApproval.getAuthorityGeneration() !== generationAtConfirm ||
				envelope?.identity === undefined ||
				envelope.identity.digest !== proposal.envelopeDigest
			) {
				this.sessionAutoApprovalRebuild.handleOverrideChanged(prev)
				await this.postStateToWebview()
				return
			}
			if (!this.sessionAutoApproval.consumeLearnEnvelopeProposal(learnProposalId)) {
				this.sessionAutoApprovalRebuild.handleOverrideChanged(prev)
				await this.postStateToWebview()
				return
			}
			this.sessionAutoApproval.setOverride(sessionId, override)
			this.sessionAutoApproval.bindLearnEnvelope(sessionId, envelope.identity.digest, envelope.summary ?? "")
			// ACT-CLINEMM-ALM-03-C4 (W1.A / A1): Learn is now selected for this
			// task — settle any already-pending approval occurrence as a typed
			// refusal through the incumbent lifecycle (no active
			// approval/pending/wait, no new card, no approval).
			this.interactions.settlePendingToolApprovalForLearnActivation()
		} else {
			this.sessionAutoApproval.setOverride(sessionId, override)
		}
		this.sessionAutoApprovalRebuild.handleOverrideChanged(prev)
		await this.postStateToWebview()
	}

	/**
	 * ACT-CLINEMM-ALM-01-C2 (W2): NON-AUTHORIZING preview of the currently
	 * effective Learn envelope. Resolves the concrete effective capability
	 * through the incumbent inputs, mints a host-issued proposal identity
	 * bound to the live session + current bound-authority generation, and
	 * returns the operator-visible safe projection. It selects NOTHING and
	 * binds NOTHING: only a separate explicit confirmation carrying the
	 * proposal id while the session and generation are still current can
	 * bind consent.
	 */
	async previewSessionLearnEnvelope(): Promise<SessionLearnEnvelopePreview> {
		const sessionId = this.sessions.getActiveSession()?.sessionId
		const generation = this.sessionAutoApproval.getAuthorityGeneration()
		const envelope = await this.resolveLearnEffectiveEnvelope()
		const base = {
			proposalId: "",
			sessionId: sessionId ?? "",
			generation,
			supportedRoute: envelope?.supportedRoute ?? false,
			backendAvailable: envelope?.backendAvailable ?? false,
			envelopeDigest: envelope?.identity?.digest ?? "",
			scopeSummary: envelope?.summary ?? "",
			writableRoots: [...(envelope?.identity?.writableRoots ?? [])],
			createOnlyRoots: [...(envelope?.identity?.createOnlyRoots ?? [])],
			readonlyRoots: [...(envelope?.identity?.readonlyRoots ?? [])],
			denyReadSubpaths: [...(envelope?.identity?.denyReadSubpaths ?? [])],
			network: envelope?.identity?.network ?? "deny",
			sshAgent: envelope?.identity?.sshAgent ?? "deny",
			environmentMode: envelope?.identity?.environmentMode ?? "unknown",
			environmentAllow: [...(envelope?.identity?.environmentAllow ?? [])],
			broadReadNotice:
				"Learn only observes DISCRETIONARY approvals for this task. The background Seatbelt profile keeps a BROAD read scope; explicit denials, never-auto-approve rules, ungranted resources and mandatory containment requirements are unchanged.",
			containmentNotice:
				"Ordinary mandatory consents/refusals remain in force and the existing sandbox bounds execution. Nothing runs outside the sandbox.",
		}
		if (envelope?.identity === undefined || !sessionId) {
			return base
		}
		// Only mint a proposal while the observed state is stable across the
		// await — a change during resolution yields no proposal (fail closed).
		if (
			this.sessions.getActiveSession()?.sessionId !== sessionId ||
			this.sessionAutoApproval.getAuthorityGeneration() !== generation
		) {
			return base
		}
		const proposalId = randomUUID()
		const proposal = this.sessionAutoApproval.proposeLearnEnvelope(
			sessionId,
			envelope.identity.digest,
			envelope.summary ?? "",
			proposalId,
		)
		if (proposal === undefined) {
			return base
		}
		return { ...base, proposalId: proposal.proposalId }
	}

	/**
	 * ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01
	 *
	 * The OPERATOR review boundary for a read-only task-resource scope.
	 *
	 * This is the ONLY entry into the review lifecycle, and it is reached only
	 * from the operator (webview) RPC. It returns the operator-visible
	 * projection and NOTHING ELSE: no execution grant, no access grant, no
	 * change to any approval, shell verdict, root set or containment state.
	 *
	 * `propose` records a proposal (never consent). `accept` / `decline` /
	 * `withdraw` apply the operator's explicit decision against the identity
	 * the operator saw. Anything else reads the current state back.
	 */
	async reviewTaskResourceScope(input: {
		readonly action: string
		readonly proposalId?: string
		readonly taskId?: string
		readonly ownerId?: string
		readonly repositoryLabel?: string
		readonly operation?: string
		readonly expectedEpoch?: number
	}): Promise<TaskResourceScopeReviewProjection> {
		return applyOperatorReviewBoundaryAction(this.taskResourceScopeReview, input)
	}

	async handleTaskCreation(prompt: string): Promise<void> {
		await this.initTask(prompt)
	}

	/**
	 * Send a follow-up message to the active session.
	 * This is the "askResponse" equivalent — continues the conversation.
	 *
	 * Like initTask(), this is fire-and-forget: core.send() blocks until
	 * the agent turn completes, but events stream in real-time via the
	 * subscription. We do NOT await the send — the gRPC handler needs to
	 * return immediately so the webview stays responsive.
	 */
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1: capture the identity of the CURRENTLY
	 * pending approval occurrence, if any.
	 *
	 * ONLY for a genuinely synchronous trusted invocation explicitly authorized
	 * to act on the current pending (`pressPrimaryButton`/`pressSecondaryButton`,
	 * `reportBug`). The captured identity is carried through the SAME validated
	 * consume path; nothing is stamped from the then-current slot at delayed
	 * delivery.
	 */
	capturePendingApprovalRequestId(): string | undefined {
		return this.interactions.capturePendingApprovalRequestId()
	}

	async askResponse(prompt?: string, images?: string[], files?: string[], approvalRequestId?: string): Promise<void> {
		// ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2 (F03b): a bound approval decision
		// (YES/NO carrying an occurrence identity) may settle ONLY its matching
		// LIVE pending command approval. When no matching pending owner exists
		// (stale/foreign/after settlement) it is a consumed no-op BEFORE any
		// phase publication, retry, follow-up queue or resume — never a fresh
		// decision. Validation and capture happen synchronously at entry.
		if (
			isBoundApprovalDecisionResponse(this.task?.taskState?.askResponse, approvalRequestId) &&
			!(this.interactions?.hasMatchingPendingToolApproval(approvalRequestId) ?? false)
		) {
			Logger.warn(
				`[SdkController] Refusing stale/unbound approval decision response (responseType=${this.task?.taskState?.askResponse}); no matching pending approval; no state change`,
			)
			return
		}
		// A start retry answers only the next response to the task that showed
		// the error; a task opened since then does not inherit it.
		const retry = this.pendingStartRetry
		this.pendingStartRetry = undefined
		if (retry && retry.task === this.task) {
			const askResponse = this.task.taskState.askResponse
			if (askResponse === "yesButtonClicked") {
				// A Retry click carries no attachments of its own (protobuf decodes the
				// omitted field as an empty list), so the failed start's attachments stand.
				await this.initTask(
					retry.prompt,
					images?.length ? images : retry.images,
					files,
					undefined,
					undefined,
					retry.cloudTarget,
				)
				return
			}
			// A task that failed before it had a session has nothing to
			// continue, so a prompt typed in the composer starts it again. With
			// attachments but no text, the original prompt is kept.
			if (askResponse === "messageResponse" && !retry.hasConversation) {
				await this.initTask(
					prompt?.trim() ? prompt : retry.prompt,
					images,
					files,
					undefined,
					undefined,
					retry.cloudTarget,
				)
				return
			}
		}

		if (this.task && this.cloud.isCloudSessionId(this.task.taskId) && !this.sessions.getActiveSession()) {
			// No sandbox to send to: still provisioning (only reachable through the
			// extension API, the composer is disabled), expired, or unconfirmed. Refusing the
			// response is itself a turn outcome: the footer holds its Retry claim
			// until the turn phase advances, so set the phase even though it does
			// not change.
			const provisioning = this.cloud.getCurrentTaskInfo()?.status === "provisioning"
			const anchorTs = this.turnStateTracker.get().anchorTs
			const anchor = this.task.messageStateHandler.getClineMessages().find((message) => message.ts === anchorTs)
			const anchoredError =
				anchor?.type === "ask" && anchor.ask === "api_req_failed" ? ClineError.parse(anchor.text) : undefined
			const guidance =
				anchoredError?._error.code === CLOUD_CREATION_UNCONFIRMED_ERROR_CODE ? anchoredError.message : undefined
			this.messages.appendAndEmit(
				[
					{
						ts: Math.max(Date.now(), (anchorTs ?? 0) + 1),
						type: "say",
						say: "error",
						text:
							guidance ??
							(provisioning
								? "The cloud sandbox is still starting. Send your message again once it is running."
								: "This cloud session is no longer running. Start a new cloud task to continue."),
						partial: false,
					},
				],
				{ type: "status", payload: { sessionId: this.task.taskId, status: "error" } },
			)
			if (guidance) this.turnStateTracker.set("error", anchorTs)
			else this.turnStateTracker.set("error")
			await this.postStateToWebview()
			return
		}

		const _turnStateBefore = this.turnStateTracker.get()

		// ACT-CLINEMM-MCP-SUPERVISION-V2-CORR01: the canonical turn-start
		// prelude lives in ONE place now - `performCanonicalTurnStart` -
		// and BOTH the ordinary UI route and the MCP supervision route
		// call it. The two routes differ ONLY in the response type they
		// forward to the follow-up coordinator: the UI route forwards the
		// persisted `taskState.askResponse` (it IS the approval answer),
		// the MCP route forwards `undefined` (it MUST NOT be able to
		// answer an approval).
		await this.performCanonicalTurnStart({
			prompt,
			images,
			files,
			responseType: this.task?.taskState?.askResponse,
			approvalRequestId,
			writerId: "controller-ask-response",
		})
	}

	/**
	 * ACT-CLINEMM-MCP-SUPERVISION-V2-CORR01: THE CANONICAL TURN-START
	 * PRELUDE.
	 *
	 * Answering an ask, continuing after completion and resuming a
	 * cancelled task all kick off a NEW agent turn. This method performs
	 * the lifecycle work that MUST happen before the follow-up
	 * coordinator is reached:
	 *
	 *   1. emit `same_task_continued` into the shadow when the previous
	 *      turn was already terminal - the ONLY accepted exit from
	 *      `resumable` in the shadow's lifecycle,
	 *   2. fence the PREVIOUS canonical run, so a late terminal event
	 *      from the retired run cannot poison the resumed task,
	 *   3. move the authoritative phase to `streaming`,
	 *   4. clear the previous turn's completion signal so this turn's
	 *      phase is computed fresh,
	 *   5. publish the updated state to the webview,
	 *   6. hand the text to the follow-up coordinator.
	 *
	 * THE RESPONSE TYPE IS A PARAMETER, NOT AN IMPLICIT READ. The
	 * ordinary UI route passes the persisted `taskState.askResponse`,
	 * because the UI IS the approval authority. The MCP supervision route
	 * passes `undefined`, because MCP feedback must NEVER be able to
	 * answer a tool approval. Reading the persisted value implicitly (as
	 * the V2 implementation did) is exactly what made the two routes
	 * diverge.
	 */
	private async performCanonicalTurnStart(input: {
		readonly prompt?: string
		readonly images?: string[]
		readonly files?: string[]
		/**
		 * The webview interaction enum to forward to the follow-up
		 * coordinator, or `undefined` when the caller is NOT an
		 * approval authority.
		 *
		 * It is TYPED as `ClineAskResponse`, so a route cannot smuggle
		 * an arbitrary string into the approval resolver.
		 */
		readonly responseType?: ClineAskResponse
		/**
		 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1: the immutable approval identity the
		 * emitter captured for THIS response. Forwarded verbatim to the
		 * follow-up coordinator so `resolvePendingToolApproval` can compare it
		 * with the live pending owner before any settlement.
		 */
		readonly approvalRequestId?: string
		/** The turn-state writer id recorded for the phase write. */
		readonly writerId: import("@shared/turn-state-writer-provenance").TurnStateWriterId
	}): Promise<void> {
		const turnStateBefore = this.turnStateTracker.get()

		// ACT-CLINEMM-ELM-ARCHITECTURE01-E5-E6-CORRECTION01:
		// Emit `same_task_continued` into the shadow when the previous turn
		// was already terminal (the user is continuing the SAME visible task
		// after a completed / awaiting_followup / resumable / error phase).
		// This is the only accepted exit from `resumable` in the shadow's
		// lifecycle. Observation-only.
		if (
			this.taskStateShadowWiring &&
			(turnStateBefore.phase === "completed" ||
				turnStateBefore.phase === "error" ||
				turnStateBefore.phase === "resumable" ||
				turnStateBefore.phase === "awaiting_followup")
		) {
			emitSameTaskContinued(
				{ coordinator: this.taskStateShadowWiring.coordinator, now: this.taskStateShadowWiring.now },
				turnStateBefore.phase,
			)
			// ACT-CLINEMM-ELM-ARCHITECTURE01-E5-E6-SHADOW-DIFFERENTIAL01-CORRECTION02-C3.CONT.2-CORRECTION04 R2:
			// Fence the canonical run-epoch terminal gate so that
			// any canonical run-finished/run-failed arriving for the
			// retired run identity (run-A) BEFORE the next accepted
			// canonical run-started (run-B) is SUPPRESSED. Until
			// run-B announces itself, the resumed task's lifecycle
			// stays "running" and cannot be poisoned by a late
			// terminal from run-A.
			this.taskStateShadowWiring.fenceCanonicalRunForContinuation()
		}
		// Answering an ask / continuing after completion / resuming a cancelled task all kick off a
		// new agent turn — move the authoritative phase to "streaming" so the footer shows
		// Thinking + Cancel (and not the stale resumable/completed/awaiting_followup buttons or the
		// scroll-arrow default). Mirrors initTask(). The webview gates turnState by seq, and the
		// session-event coordinator will set the terminal phase (completed/awaiting_followup/error)
		// when this turn ends.
		this.turnStateTracker.setWithWriter("streaming", undefined, this.writerIdentity(input.writerId))
		// Clear the previous turn's completion signal so this new turn's phase is computed fresh.
		this.messageTranslatorState.clearTurnOutcome()
		// The webview only learns the phase through a full state post. Without one here it would
		// keep the stale terminal phase (and hide the thinking indicator) until the first session
		// event of the new turn posts state — a visible delay after every follow-up/approval.
		this.postStateToWebview().catch((error) => {
			Logger.error("[SdkController] Failed to post state after the canonical turn start phase change:", error)
		})
		await this.followups.askResponse(
			input.prompt,
			input.images,
			input.files,
			input.responseType,
			turnStateBefore.phase,
			input.approvalRequestId,
		)
	}

	async editMessageAndRegenerate(input: {
		messageTs: number
		text: string
		images?: string[]
		files?: string[]
		restoreWorkspace?: boolean
	}): Promise<void> {
		// Reads the mode setting and replaces the session outside the rebuild
		// lock; tracking it makes a concurrent mode toggle wait for the result.
		await this.sessions.trackSessionStart(() => this.performEditMessageAndRegenerate(input))
	}

	private async performEditMessageAndRegenerate(input: {
		messageTs: number
		text: string
		images?: string[]
		files?: string[]
		restoreWorkspace?: boolean
	}): Promise<void> {
		const editedText = input.text.trim()
		if (!editedText && (input.images?.length ?? 0) === 0 && (input.files?.length ?? 0) === 0) {
			throw new Error("Edited message cannot be empty")
		}

		const activeSession = this.sessions.getActiveSession()
		const currentTask = this.task
		if (!currentTask) {
			throw new Error("No active task to edit")
		}
		// The rebuilt conversation below is a local session on this machine's
		// workspace. A cloud task's transcript lives in its sandbox, so rebuilding
		// it here would silently move the task out of the cloud.
		if (isCloudSessionId(currentTask.taskId)) {
			throw new Error("Editing an earlier message is not available for cloud tasks yet.")
		}

		const clineMessages = currentTask.messageStateHandler.getClineMessages()
		const targetIndex = clineMessages.findIndex((message) => message.ts === input.messageTs)
		if (targetIndex === -1) {
			throw new Error("Message to edit was not found")
		}
		const targetMessage = clineMessages[targetIndex]
		if (targetMessage.type !== "say" || (targetMessage.say !== "task" && targetMessage.say !== "user_feedback")) {
			throw new Error("Only user messages can be edited")
		}

		const userOrdinal = clineMessages.slice(0, targetIndex + 1).filter(isVisibleCheckpointUserMessage).length
		const canRestoreWorkspace = getCheckpointRunCountForMessage(clineMessages, targetIndex) !== undefined
		const sourceSessionId = activeSession?.sessionId ?? currentTask.taskId
		let sdkMessages: SdkUserMessage[]
		let tempHost: VscodeSessionHost | undefined
		let sessionHost = activeSession?.sdkHost
		if (!sessionHost) {
			tempHost = await VscodeSessionHost.create({
				mcpHub: this.mcpHub,
				// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): the CURRENT execution
				// epoch, read from the SAME authority the runtime already owns. The
				// consolidated Flight Recorder scopes a record to its epoch, so the
				// shadow receipt is attributed to the epoch it was observed in.
				currentEpoch: () => this.messageTranslatorState.getMinter().epoch,
				safeYoloCapabilitySource: () => ({
					network: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowNetwork"),
					sshAgent: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowSshAgent"),
				}),
				// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
				// mirror the production wiring — message-edit
				// rebuilds create a temp host with its own
				// CommandJobManager, so the runtime-error sink must
				// follow.
				onRuntimeError: this.handleTaskRuntimeError,
				onCommandJobLifecycle: this.handleCommandJobLifecycle,
				// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
				// thread the host-owned opt-in coordinator + active
				// owner resolver through to the run_commands tool.
				backgroundNotifyCoordinator: this.backgroundNotifyCoordinator,
				resolveActiveOwner: () => {
					const active = this.sessions?.getActiveSession()
					if (!active) return undefined
					return { sessionId: active.sessionId, taskId: this.task?.taskId }
				},
			})
			sessionHost = tempHost
		}
		try {
			sdkMessages = (await readCurrentMessages(sessionHost, sourceSessionId)) as SdkUserMessage[]
			const sdkTargetIndex = findSdkUserMessageIndexByOrdinal(sdkMessages, userOrdinal)
			if (sdkTargetIndex === -1) {
				throw new Error("Could not map edited message to the conversation history")
			}
			const checkpointRunCount = getSdkCheckpointRunCountForMessageIndex(sdkMessages, sdkTargetIndex)

			const initialMessages = sdkMessages.slice(0, sdkTargetIndex) as Parameters<
				VscodeSessionHost["start"]
			>[0]["initialMessages"]
			const firstUserMessage = sdkMessages.find(
				(message) => message.role === "user" && !!extractSdkUserText(message) && !isSyntheticSdkUserMessage(message),
			)
			const historyTitle =
				userOrdinal === 1
					? editedText
					: extractSdkUserText(firstUserMessage ?? {}) || clineMessages[0]?.text || editedText
			const fallbackCwd = await this.getWorkspaceRoot()
			const [sessionRecord, historyItem] = await Promise.all([
				sessionHost.get(sourceSessionId).catch(() => undefined),
				this.taskHistory.findHistoryItem(currentTask.taskId).catch(() => undefined),
			])
			const workspaceCheckpoint =
				checkpointRunCount === undefined
					? undefined
					: findCheckpointForRun(readSessionCheckpointHistory(sessionRecord), checkpointRunCount)
			if (input.restoreWorkspace && !workspaceCheckpoint) {
				throw new Error("No workspace checkpoint is available for this message")
			}
			const cwd =
				sessionRecord?.cwd?.trim() ||
				sessionRecord?.workspaceRoot?.trim() ||
				historyItem?.cwdOnTaskInitialization?.trim() ||
				fallbackCwd
			const mode = this.stateManager.getGlobalSettingsKey("mode") === "plan" ? "plan" : "act"
			const config = await this.sessionConfigBuilder.build({
				cwd,
				mode,
				prompt: historyTitle,
				// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
				// edit-and-regenerate rebuilds under the same session id —
				// preserve the bound override via the getOverride read.
				sessionAutoApprovalOverride: this.sessionAutoApproval.getOverride(sourceSessionId),
			})
			if (usesClineAccountAuth(config.providerId) && !config.apiKey) {
				this.emitClineAuthErrorWithTelemetry(editedText)
				return
			}

			const resolvedPrompt = await this.resolveContextMentions(editedText)
			const startInput = {
				...buildStartSessionInput(config, { prompt: historyTitle, cwd, mode }),
				initialMessages,
				sessionMetadata: {
					title: historyTitle,
					modelId: config.modelId,
					...(checkpointRunCount
						? { checkpoint: createRestoredCheckpointMetadata(sessionRecord, checkpointRunCount) }
						: {}),
				},
			}

			if (input.restoreWorkspace) {
				if (activeSession?.isRunning) {
					throw new Error("Wait for the current run to finish before restoring workspace changes")
				}
				if (!canRestoreWorkspace || checkpointRunCount === undefined) {
					throw new Error("Workspace restore is only available for messages that started an agent run")
				}
				await sessionHost.restore({
					sessionId: sourceSessionId,
					checkpointRunCount,
					cwd,
					restore: {
						messages: false,
						workspace: true,
						omitCheckpointMessageFromSession: true,
					},
				})
			}

			// The edit supersedes the old session — settle any pending tool
			// approval / ask_question exactly like cancelTask does. Without this,
			// the old run stays suspended forever on a promise nothing can
			// resolve, and the stale parked resolver intercepts later responses.
			this.interactions.clearPending("Superseded by an edited message")

			const startOutcome = await this.sessions.startNewSession(startInput)
			// The fork's lifecycle reports supersession explicitly: the start was
			// abandoned because a newer intent won, so there is no session to
			// regenerate into. Bail out without mutating shared state.
			if (startOutcome.status === "superseded") {
				return
			}
			const { startResult, sdkHost } = startOutcome

			this.turnStateTracker.setWithWriter(
				"streaming",
				undefined,
				this.writerIdentity("controller-edit-message-and-regenerate"),
			)
			this.messageTranslatorState.clearTurnOutcome()
			this.resetMessageTranslatorAndFence("streaming")

			const task = createTaskProxy(
				startResult.sessionId,
				(text?: string, images?: string[], files?: string[], approvalRequestId?: string) =>
					this.askResponse(text, images, files, approvalRequestId),
				() => this.cancelTask(),
			)
			this.task = task

			const newHistoryItem = createHistoryItemFromSession(startResult.sessionId, historyTitle, config.modelId, cwd)
			await this.taskHistory.updateTaskHistoryItem(newHistoryItem)

			const visibleMessages = clineMessages.slice(0, targetIndex)
			if (visibleMessages.length > 0) {
				task.messageStateHandler.addMessages(visibleMessages)
			}
			task.messageStateHandler.addMessages([
				{
					ts: Date.now(),
					type: "say",
					say: userOrdinal === 1 ? "task" : "user_feedback",
					text: editedText,
					images: input.images,
					files: input.files,
					partial: false,
				},
			])
			await this.postStateToWebview()

			this.sessions.fireAndForgetSend(sdkHost, startResult.sessionId, resolvedPrompt, input.images, input.files)
		} finally {
			await tempHost?.dispose("editMessageAndRegenerate")
		}
	}

	async restoreCheckpoint(input: { checkpointRunCount: number; restoreType: ClineCheckpointRestore }): Promise<void> {
		// Reads the mode setting and swaps the session outside the rebuild lock;
		// tracking it makes a concurrent mode toggle wait for the result.
		await this.sessions.trackSessionStart(() => this.performRestoreCheckpoint(input))
	}

	private async performRestoreCheckpoint(input: {
		checkpointRunCount: number
		restoreType: ClineCheckpointRestore
	}): Promise<void> {
		const restoreMessages = input.restoreType === "task" || input.restoreType === "taskAndWorkspace"
		const restoreWorkspace = input.restoreType === "workspace" || input.restoreType === "taskAndWorkspace"
		const checkpointRunCount = Number(input.checkpointRunCount)
		if (!Number.isInteger(checkpointRunCount) || checkpointRunCount < 1) {
			throw new Error("checkpointRunCount must be a positive integer")
		}

		const activeSession = this.sessions.getActiveSession()
		const currentTask = this.task
		if (!activeSession || !currentTask) {
			throw new Error("No active task to restore")
		}
		if (activeSession.isRunning) {
			await this.cancelTask()
		}

		const currentMessages = currentTask.messageStateHandler.getClineMessages()
		const target = restoreMessages ? findVisibleCheckpointUserMessageByRun(currentMessages, checkpointRunCount) : undefined
		if (restoreMessages && !target) {
			throw new Error(`Could not find user message for checkpoint run ${checkpointRunCount}`)
		}

		const cwd = await this.getWorkspaceRoot()
		const mode = this.stateManager.getGlobalSettingsKey("mode") === "plan" ? "plan" : "act"
		const firstUserMessage = currentMessages.find(isVisibleCheckpointUserMessage)
		const restoredText = target?.message.text ?? ""
		const historyTitle = checkpointRunCount === 1 ? restoredText : firstUserMessage?.text || restoredText
		const config = restoreMessages
			? await this.sessionConfigBuilder.build({
					cwd,
					mode,
					prompt: historyTitle,
					// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
					// checkpoint restore preserves the bound override for the
					// active session id (same semantics as edit-and-regenerate).
					sessionAutoApprovalOverride: this.sessionAutoApproval.getOverride(activeSession.sessionId),
				})
			: undefined
		if (config && usesClineAccountAuth(config.providerId) && !config.apiKey) {
			this.emitClineAuthErrorWithTelemetry(restoredText)
			return
		}

		const startInput = config
			? {
					...buildStartSessionInput(config, { prompt: historyTitle, cwd, mode }),
					sessionMetadata: {
						title: historyTitle,
						modelId: config.modelId,
					},
				}
			: undefined

		const restored = await this.sessions.restoreActiveSession({
			sessionId: activeSession.sessionId,
			checkpointRunCount,
			cwd,
			restore: {
				messages: restoreMessages,
				workspace: restoreWorkspace,
				omitCheckpointMessageFromSession: true,
			},
			...(startInput ? { start: startInput } : {}),
		})

		if (!restoreMessages) {
			await this.postStateToWebview()
			return
		}

		if (!restored.sessionId || !restored.startResult || !target) {
			throw new Error("Checkpoint restore did not return a new session")
		}

		this.turnStateTracker.setWithWriter("idle", undefined, this.writerIdentity("controller-restore-checkpoint"))
		this.messageTranslatorState.clearTurnOutcome()
		this.resetMessageTranslatorAndFence()

		const task = createTaskProxy(
			restored.sessionId,
			(text?: string, images?: string[], files?: string[], approvalRequestId?: string) =>
				this.askResponse(text, images, files, approvalRequestId),
			() => this.cancelTask(),
		)
		this.task = task

		const newHistoryItem = createHistoryItemFromSession(restored.sessionId, historyTitle, config?.modelId ?? "", cwd)
		await this.taskHistory.updateTaskHistoryItem(newHistoryItem)

		const visibleMessages = currentMessages.slice(0, target.index)
		if (visibleMessages.length > 0) {
			this.messages.replaceMessages(visibleMessages)
		}

		this.checkpointRestoreInput = {
			text: restoredText,
			images: target.message.images ?? [],
			files: target.message.files ?? [],
			sessionId: restored.sessionId,
		}
		await this.postStateToWebview()
	}

	/**
	 * Diffs the latest checkpoint — snapshotted when the user's last message
	 * started a run — against the current working tree. Returns undefined when
	 * no checkpoint exists (e.g. the workspace is not a git repository).
	 * Throws when there is no task at all.
	 */
	private async computeLatestCheckpointChanges(): Promise<CompareCheckpointResult["diffs"] | undefined> {
		const activeSession = this.sessions.getActiveSession()
		const sessionId = activeSession?.sessionId ?? this.task?.taskId
		if (!sessionId) {
			throw new Error("No active task to show changes for")
		}
		// After a window reload the latest task is shown from history without a
		// live session, so fall back to a temporary host for the comparison.
		let tempHost: VscodeSessionHost | undefined
		let sessionHost = activeSession?.sdkHost
		if (!sessionHost) {
			tempHost = await VscodeSessionHost.create({
				mcpHub: this.mcpHub,
				// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): the CURRENT execution
				// epoch, read from the SAME authority the runtime already owns. The
				// consolidated Flight Recorder scopes a record to its epoch, so the
				// shadow receipt is attributed to the epoch it was observed in.
				currentEpoch: () => this.messageTranslatorState.getMinter().epoch,
				safeYoloCapabilitySource: () => ({
					network: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowNetwork"),
					sshAgent: this.stateManager.getGlobalSettingsKey("clinemmSafeYoloAllowSshAgent"),
				}),
				// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
				// mirror the production wiring — checkpoint
				// comparison on a stale session creates a temp host
				// with its own CommandJobManager.
				onRuntimeError: this.handleTaskRuntimeError,
				onCommandJobLifecycle: this.handleCommandJobLifecycle,
				// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
				// thread the host-owned opt-in coordinator + active
				// owner resolver through to the run_commands tool.
				backgroundNotifyCoordinator: this.backgroundNotifyCoordinator,
				resolveActiveOwner: () => {
					const active = this.sessions?.getActiveSession()
					if (!active) return undefined
					return { sessionId: active.sessionId, taskId: this.task?.taskId }
				},
			})
			sessionHost = tempHost
		}
		try {
			if (!sessionHost.compareCheckpoint) {
				throw new Error("This session host does not support checkpoint comparison")
			}

			const sessionRecord = await sessionHost.get(sessionId)
			const latestCheckpoint = readSessionCheckpointHistory(sessionRecord).reduce(
				(latest, entry) => (!latest || entry.runCount > latest.runCount ? entry : latest),
				undefined as ReturnType<typeof readSessionCheckpointHistory>[number] | undefined,
			)
			if (!latestCheckpoint) {
				return undefined
			}

			const cwd = sessionRecord?.cwd?.trim() || sessionRecord?.workspaceRoot?.trim() || (await this.getWorkspaceRoot())
			const { diffs } = await sessionHost.compareCheckpoint({
				sessionId,
				checkpointRunCount: latestCheckpoint.runCount,
				cwd,
			})
			return diffs
		} finally {
			await tempHost?.dispose("viewLatestCheckpointChanges")
		}
	}

	/**
	 * Whether Reset Code can restore the workspace from the user message with
	 * the given ts. Answered when the user opens the message for editing, so
	 * the checkpoint written for the latest turn is visible. The message is
	 * mapped to its run the same way editMessageAndRegenerate maps it, so a
	 * positive answer means that edit will find the checkpoint too.
	 *
	 * After a window reload the latest task is shown from history without a
	 * live session; then, as in editMessageAndRegenerate, a temporary host is
	 * created for the read and disposed afterwards.
	 */
	async hasWorkspaceCheckpointForMessage(messageTs: number): Promise<boolean> {
		const activeSession = this.sessions.getActiveSession()
		const currentTask = this.task
		if (!currentTask) {
			return false
		}
		const clineMessages = currentTask.messageStateHandler.getClineMessages()
		const targetIndex = clineMessages.findIndex((message) => message.ts === messageTs)
		if (targetIndex === -1 || getCheckpointRunCountForMessage(clineMessages, targetIndex) === undefined) {
			return false
		}
		const userOrdinal = clineMessages.slice(0, targetIndex + 1).filter(isVisibleCheckpointUserMessage).length
		const sessionId = activeSession?.sessionId ?? currentTask.taskId
		let tempHost: VscodeSessionHost | undefined
		try {
			const sessionHost = activeSession?.sdkHost ?? (tempHost = await this.createRemoteConfigAwareSessionHost())
			const [sessionRecord, sdkMessages] = await Promise.all([
				sessionHost.get(sessionId),
				readCurrentMessages(sessionHost, sessionId) as Promise<SdkUserMessage[]>,
			])
			const sdkIndex = findSdkUserMessageIndexByOrdinal(sdkMessages, userOrdinal)
			if (sdkIndex === -1) {
				return false
			}
			const runCount = getSdkCheckpointRunCountForMessageIndex(sdkMessages, sdkIndex)
			return (
				runCount !== undefined &&
				findCheckpointForRun(readSessionCheckpointHistory(sessionRecord), runCount) !== undefined
			)
		} catch (error) {
			Logger.debug(`[SdkController] Failed to resolve workspace checkpoint for message ${messageTs}: ${error}`)
			return false
		} finally {
			try {
				await tempHost?.dispose("workspaceCheckpointForMessage")
			} catch (error) {
				Logger.debug(`[SdkController] Failed to dispose workspace checkpoint host: ${error}`)
			}
		}
	}

	/**
	 * Gates the "View Changes" button on the completion row: the number of
	 * files changed since the latest checkpoint, or 0 when nothing can be
	 * compared (no task, no checkpoint, comparison failure).
	 */
	async getLatestCheckpointChangesCount(): Promise<number> {
		try {
			return (await this.computeLatestCheckpointChanges())?.length ?? 0
		} catch (error) {
			Logger.debug(`[SdkController] Failed to count latest checkpoint changes: ${error}`)
			return 0
		}
	}

	/**
	 * "View Changes" on the completion row: opens a multi-file diff of
	 * everything that changed between the latest checkpoint — snapshotted when
	 * the user's last message started this run — and the current working tree.
	 */
	async viewLatestCheckpointChanges(): Promise<void> {
		const diffs = await this.computeLatestCheckpointChanges()
		if (diffs === undefined) {
			HostProvider.window.showMessage({
				type: ShowMessageType.INFORMATION,
				message: "No checkpoint was taken for this task. Checkpoints require the workspace to be a git repository.",
			})
			return
		}
		if (diffs.length === 0) {
			HostProvider.window.showMessage({
				type: ShowMessageType.INFORMATION,
				message: "No file changes found since your last message.",
			})
			return
		}

		await HostProvider.diff.openMultiFileDiff({
			title: "Changes since your last message",
			diffs: diffs.map((diff) => ({
				filePath: diff.filePath,
				leftContent: diff.leftContent,
				rightContent: diff.rightContent,
			})),
		})
	}

	/**
	 * Show a task from history by loading its messages.
	 * This does NOT start inference — it just loads the task for viewing.
	 *
	 * IMPORTANT: We do NOT call clearTask() here because clearTask() sets
	 * this.task = undefined and may trigger async operations (session stop/dispose)
	 * that race with the new task proxy creation. If any of those async operations
	 * trigger postStateToWebview() while this.task is undefined, the webview
	 * receives a state with no currentTaskItem/clineMessages and flashes back
	 * to the welcome screen (S6-6/S6-23 fix).
	 *
	 * Instead, we:
	 * 1. Silently tear down the active session (unsubscribe + stop in background)
	 * 2. Create the new task proxy with loaded messages BEFORE any state push
	 * 3. Only then push state to the webview
	 *
	 * Delegates straight to the coordinator (including the history lookup) so
	 * the "latest selection wins" generation is allocated synchronously at the
	 * moment of the request — awaiting the lookup here first would let a
	 * stalled older request grab a NEWER generation than a later selection and
	 * replace it.
	 */
	async showTaskWithId(taskId: string): Promise<TaskResponse> {
		// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01: checkpoint the
		// completion-incident capsules on a TASK SWITCH, so the
		// evidence of the task the user is LEAVING is persisted before
		// the new task becomes active.
		//
		// The write is FIRE-AND-FORGET: it is never awaited on the
		// task-switch path, so a slow or failing disk can NEVER block
		// the switch. A failure is counted and reported in the bundle
		// manifest rather than thrown.
		void checkpointCompletionIncidentCapsules(this.context).catch(() => {
			// The runtime already records the failure; the task switch
			// MUST NOT be affected by a checkpoint problem.
		})
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
		// persist the incident-scoped artifacts on a TASK SWITCH, so the
		// incident the user is LEAVING is preserved before the new task
		// becomes active.
		//
		// The writes are FIRE-AND-FORGET and are serialized PER INCIDENT
		// by the persistence layer, so an older snapshot can never
		// overwrite a newer one. A failure is counted and reported; it
		// NEVER blocks the switch.
		for (const incident of getAutomaticIncidents()) {
			void persistAutomaticIncident(this.context, incident).catch(() => {
				// The runtime already records the failure; the task
				// switch MUST NOT be affected by a persistence problem.
			})
		}
		const historyItem = this.cloud.isCloudSessionId(taskId)
			? await this.cloud.openCloudTask(taskId)
			: await this.taskControl.showTaskWithId(taskId)
		if (!historyItem) {
			throw new Error(`Task not found in history: ${taskId}`)
		}
		return historyItemToTaskResponse(historyItem)
	}

	// ---- Mode switching ----

	async togglePlanActMode(modeToSwitchTo: Mode, chatContent?: ChatContent): Promise<boolean> {
		return this.mode.togglePlanActMode(modeToSwitchTo, chatContent)
	}

	// ---- Telemetry ----

	async updateTelemetrySetting(telemetrySetting: TelemetrySetting): Promise<void> {
		setTelemetryOptOutGlobally(telemetrySetting === "disabled", { telemetry: this.sdkTelemetry.telemetry })
		// Mirror to StateManager for existing VS Code services during the transition.
		this.stateManager.setGlobalState("telemetrySetting", telemetrySetting)
		await this.postStateToWebview()
	}

	// ---- Auth callbacks ----

	async handleSignOut(): Promise<void> {
		const sessionProviderId = this.getSessionProviderId() ?? this.getActiveProviderId()
		// Capture before deauth nulls the auth info, so the per-org config cache
		// (which can hold enterprise secrets) is actually deleted on sign-out.
		const organizationId = this.authService.getActiveOrganizationId() ?? undefined
		await this.taskControl.cancelClineTaskOnSignOut(isClineManagedProvider(sessionProviderId))
		if (this.task && this.cloud.isCloudSessionId(this.task.taskId)) {
			await this.clearTask()
		}
		await this.cloud.reset(() => this.authService.handleDeauth(LogoutReason.USER_INITIATED))
		// Invalidate BEFORE clearing: a refresh that already fetched under the
		// signed-in identity must not republish the policy (and re-create the
		// secret-bearing caches) after the clear. The clear itself runs under the
		// same publication lock refreshes use, so it cannot interleave either.
		this.remoteConfigRefreshCoordinator.invalidate()
		await clearSdkRemoteConfig(this, {
			workspacePath: await this.getRemoteConfigWorkspacePath(),
			organizationId,
		})
		await this.postStateToWebview()
	}

	async handleOcaSignOut(): Promise<void> {
		await this.ocaAuthService.handleDeauth(LogoutReason.USER_INITIATED)
		await this.postStateToWebview()
	}

	async handleAuthCallback(customToken: string, provider: string | null = null): Promise<void> {
		await this.authService.handleAuthCallback(customToken, provider ?? "cline")
		// Fetch remote config immediately after login so enterprise policies
		// (provider lockdown, MCP servers, OTel, etc.) are applied right away.
		await this.refreshRemoteConfig()
		await this.postStateToWebview()
	}

	async handleOcaAuthCallback(code: string, state: string): Promise<void> {
		await this.ocaAuthService.handleAuthCallback(code, state)
		await this.postStateToWebview()
	}

	// ---- Provider auth callbacks ----

	private persistProviderApiKeyFromState(provider: string): void {
		const providerId = parseProviderId(provider)
		const apiKey = this.providerConfigStore.read(providerId).apiKey

		if (!apiKey) {
			Logger.warn(`[SdkController] No API key found after ${provider} auth callback`)
			return
		}

		this.providerConfigStore.write(providerId, { apiKey })
	}

	async handleOpenRouterCallback(code: string): Promise<void> {
		await this.authService.handleOpenRouterCallback(code)
		this.persistProviderApiKeyFromState("openrouter")
		await this.postStateToWebview()
	}

	async handleRequestyCallback(code: string): Promise<void> {
		await this.authService.handleRequestyCallback(code)
		this.persistProviderApiKeyFromState("requesty")
		await this.postStateToWebview()
	}

	async handleHicapCallback(code: string): Promise<void> {
		await this.authService.handleHicapCallback(code)
		this.persistProviderApiKeyFromState("hicap")
		await this.postStateToWebview()
	}

	async getTaskHistory(request: GetTaskHistoryRequest): Promise<TaskHistoryArray> {
		const { favoritesOnly, currentWorkspaceOnly, searchQuery, sortBy, cloudOnly } = request
		const limit = request.limit > 0 ? Math.min(request.limit, 100) : 50
		const offset = request.offset > 0 ? request.offset : 0
		const workspacePath = currentWorkspaceOnly ? await this.getWorkspaceRoot() : undefined
		// ACT-CLINEMM-EXTENSION-HOST-SESSION-LISTING-ALLOCATION-CAUSALITY01:
		// Wrap the listHistory call with a SESSION_LIST_RPC attribution
		// so the diagnostic can distinguish this RPC-driven call from
		// the unconditional webview_state_projection callsite above.
		// Cloud tasks are a small minority of the merged list, so page them after
		// filtering: a page cut from the merged list first can hold none of them
		// while cloud tasks exist further down. Other filters keep the cheaper
		// pre-filter pagination the local-only history has always used.
		const paginateAfterFilter = !!cloudOnly
		const sessionHistory = await withListSessionsCaller(SessionListingCallerClass.SESSION_LIST_RPC, () =>
			this.taskHistory.listHistory(paginateAfterFilter ? { hydrate: false } : { hydrate: false, limit: limit + 1, offset }),
		)

		let filteredTasks = sessionHistory.filter((item) => {
			const ts = dateStringToTimestamp(item.updatedAt ?? item.endedAt ?? item.startedAt)
			const task = metadataString(item.metadata, "title") ?? item.prompt ?? ""

			if (!ts || !task) {
				return false
			}

			const isFavorited =
				metadataBoolean(item.metadata, "isFavorited") ?? metadataBoolean(item.metadata, "is_favorited") ?? false
			if (favoritesOnly && !isFavorited) {
				return false
			}

			if (cloudOnly && metadataString(item.metadata, "executionTarget") !== "cloud") {
				return false
			}

			if (currentWorkspaceOnly && workspacePath) {
				const sessionWorkspacePath = item.cwd ?? item.workspaceRoot
				if (!sessionWorkspacePath || !arePathsEqual(sessionWorkspacePath, workspacePath)) {
					return false
				}
			}

			return true
		})

		if (searchQuery) {
			const query = searchQuery.toLowerCase()
			filteredTasks = filteredTasks.filter((item) => {
				const task = metadataString(item.metadata, "title") ?? item.prompt ?? ""
				return task.toLowerCase().includes(query)
			})
		}

		filteredTasks.sort((a, b) => {
			switch (sortBy) {
				case "oldest":
					return (
						dateStringToTimestamp(a.updatedAt ?? a.endedAt ?? a.startedAt) -
						dateStringToTimestamp(b.updatedAt ?? b.endedAt ?? b.startedAt)
					)
				case "mostExpensive":
					return (metadataNumber(b.metadata, "totalCost") ?? 0) - (metadataNumber(a.metadata, "totalCost") ?? 0)
				case "mostTokens":
					return (
						(metadataNumber(b.metadata, "tokensIn") ?? 0) +
						(metadataNumber(b.metadata, "tokensOut") ?? 0) +
						(metadataNumber(b.metadata, "cacheWrites") ?? 0) +
						(metadataNumber(b.metadata, "cacheReads") ?? 0) -
						((metadataNumber(a.metadata, "tokensIn") ?? 0) +
							(metadataNumber(a.metadata, "tokensOut") ?? 0) +
							(metadataNumber(a.metadata, "cacheWrites") ?? 0) +
							(metadataNumber(a.metadata, "cacheReads") ?? 0))
					)
				default:
					return (
						dateStringToTimestamp(b.updatedAt ?? b.endedAt ?? b.startedAt) -
						dateStringToTimestamp(a.updatedAt ?? a.endedAt ?? a.startedAt)
					)
			}
		})

		if (paginateAfterFilter) {
			filteredTasks = filteredTasks.slice(offset)
		}
		const hasMore = paginateAfterFilter ? filteredTasks.length > limit : sessionHistory.length > limit
		const tasks = filteredTasks.slice(0, limit).map((item) => {
			const metadata = item.metadata
			return {
				id: item.sessionId,
				task: formatDisplayUserInput(metadataString(metadata, "title") ?? item.prompt ?? ""),
				ts: dateStringToTimestamp(item.updatedAt ?? item.endedAt ?? item.startedAt),
				isFavorited: metadataBoolean(metadata, "isFavorited") ?? metadataBoolean(metadata, "is_favorited") ?? false,
				size: metadataNumber(metadata, "size") ?? 0,
				totalCost: metadataNumber(metadata, "totalCost") ?? 0,
				tokensIn: metadataNumber(metadata, "tokensIn") ?? 0,
				tokensOut: metadataNumber(metadata, "tokensOut") ?? 0,
				cacheWrites: metadataNumber(metadata, "cacheWrites") ?? 0,
				cacheReads: metadataNumber(metadata, "cacheReads") ?? 0,
				modelId: item.model || metadataString(metadata, "modelId") || "",
				apiProvider: item.provider ?? "",
				isLegacy:
					metadataBoolean(metadata, "legacyTask") === true ||
					metadataBoolean(metadata, "migratedFromLegacyTask") === true,
				executionTarget: metadataString(metadata, "executionTarget") ?? "",
				cloudStatus: metadataString(metadata, "cloudStatus") ?? "",
				cloudRepoUrl: metadataString(metadata, "repoUrl") ?? "",
				cloudBranch: metadataString(metadata, "branch") ?? "",
				cloudUsageAvailable: metadataBoolean(metadata, "usageAvailable") ?? false,
			}
		})

		if (offset === 0 && !favoritesOnly && this.task?.taskId && !tasks.some((task) => task.id === this.task?.taskId)) {
			const taskMessage = this.task.messageStateHandler
				.getClineMessages()
				.find((message) => message.type === "say" && message.say === "task" && message.text)
			const matchesSearch = !searchQuery || taskMessage?.text?.toLowerCase().includes(searchQuery.toLowerCase())
			const currentCloudTask = this.cloud.getCurrentTaskInfo()
			if (taskMessage?.text && matchesSearch && (!cloudOnly || currentCloudTask)) {
				tasks.unshift({
					id: this.task.taskId,
					task: formatDisplayUserInput(taskMessage.text),
					ts: taskMessage.ts || Date.now(),
					isFavorited: false,
					size: 0,
					totalCost: 0,
					tokensIn: 0,
					tokensOut: 0,
					cacheWrites: 0,
					cacheReads: 0,
					modelId: this.task.api?.getModel?.().id ?? "",
					apiProvider: "",
					isLegacy: false,
					executionTarget: currentCloudTask ? "cloud" : "",
					cloudStatus: currentCloudTask?.status ?? "",
					cloudRepoUrl: currentCloudTask?.repoUrl ?? "",
					cloudBranch: currentCloudTask?.branch ?? "",
					cloudUsageAvailable: false,
				})
			}
		}

		return TaskHistoryArray.create({ tasks: tasks.slice(0, limit), hasMore })
	}

	resolveCloudSessionStatuses(sessionIds: Iterable<string>) {
		return this.cloud.resolveStatuses(sessionIds)
	}

	refreshClinePassSubscription(): Promise<void> {
		return this.cloud.refreshClinePassSubscription()
	}

	invalidateTaskHistoryCache(): void {
		this.taskHistory.invalidateCache()
	}

	async exportTaskWithId(id: string): Promise<void> {
		const taskDirPath = await this.taskHistory.getTaskDirPath(id)
		if (!taskDirPath) {
			throw new Error(`Task not found in history: ${id}`)
		}

		await fs.access(taskDirPath)
		Logger.log(`[EXPORT] Opening task directory: ${taskDirPath}`)
		const open = (await import("open")).default
		await open(taskDirPath)
	}

	async deleteTaskFromState(id: string): Promise<HistoryItem[]> {
		return this.taskHistory.deleteTaskFromState(id)
	}

	async deleteAllTaskHistory(): Promise<DeleteAllTaskHistoryCount> {
		await this.clearTask()

		const taskHistory = await this.taskHistory.listHistory({ hydrate: false })

		const userChoice = (
			await HostProvider.window.showMessage(
				ShowMessageRequest.create({
					type: ShowMessageType.WARNING,
					message: "What would you like to delete?",
					options: {
						modal: true,
						items: ["Delete All Except Favorites", "Delete Everything"],
					},
				}),
			)
		).selectedOption

		if (userChoice === undefined) {
			return DeleteAllTaskHistoryCount.create({ tasksDeleted: 0 })
		}

		if (userChoice === "Delete All Except Favorites") {
			const hasFavoritedTasks = taskHistory.some(
				(task) =>
					metadataBoolean(task.metadata, "isFavorited") ?? metadataBoolean(task.metadata, "is_favorited") ?? false,
			)

			if (hasFavoritedTasks) {
				const tasksDeleted = await this.taskHistory.deleteAllTaskHistory({
					preserveFavorites: true,
				})
				await this.postStateToWebview()
				return DeleteAllTaskHistoryCount.create({ tasksDeleted })
			}

			const answer = (
				await HostProvider.window.showMessage({
					type: ShowMessageType.WARNING,
					message: "No favorited tasks found. Would you like to delete all tasks anyway?",
					options: {
						modal: true,
						items: ["Delete All Tasks"],
					},
				})
			).selectedOption

			if (answer === undefined) {
				return DeleteAllTaskHistoryCount.create({ tasksDeleted: 0 })
			}
		}

		const tasksDeleted = await this.taskHistory.deleteAllTaskHistory()
		await this.postStateToWebview()
		return DeleteAllTaskHistoryCount.create({ tasksDeleted })
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 / F1):
	 * the LAZY, IDENTITY-BOUND read of the host-owned duration accounting.
	 *
	 * WHY A METHOD AND NOT THE TRACKER GETTER DIRECTLY:
	 *   The accounting exists only once a task is active, so the read
	 *   MUST happen at the persistence boundary — not at coordinator
	 *   construction. This method is the seam the coordinator's
	 *   `readDurationPersistence` callback invokes.
	 *
	 * IDENTITY BINDING:
	 *   The task identity, the accounting record AND the capture order
	 *   are returned TOGETHER, straight from the tracker that owns them.
	 *   The destination identity is therefore NEVER derived independently
	 *   of the record, which makes a cross-task misattribution
	 *   structurally impossible.
	 *
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W3):
	 *   The CAPTURE ORDER travels with the pair. It is the checkpoint
	 *   freshness authority: the accumulated totals are not an ordering
	 *   token, so an equal-duration lifecycle change must still persist.
	 */
	private readBoundDurationPersistence(): { taskId: string; record: TaskDurationPersistence; captureSeq: number } | undefined {
		return this.taskTelemetry?.boundDurationPersistence
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: persist the
	 * duration accounting into the task's EXISTING `HistoryItem` slot.
	 *
	 * The task's durable record already carries the wall-clock epoch
	 * (`ts`), so the accounting record lives beside it — no separate
	 * database, heartbeat journal or timing service is introduced.
	 *
	 * The persisted form carries the accumulated TOTALS and the phase.
	 * Process-local MONOTONIC timestamps are deliberately NOT persisted:
	 * they are not transferable across processes and would fabricate
	 * continuity across a restart.
	 *
	 * The write is idempotent: the record REPLACES the stored totals
	 * rather than adding to them, so a repeated persist at the same
	 * boundary cannot double-count.
	 *
	 * AMENDMENT-02 (W3 ordering): the writes for ONE task are SERIALIZED
	 * through a per-task promise chain, and a write is DROPPED when its
	 * CAPTURE ORDER is not strictly newer than the order of the last
	 * DURABLY written checkpoint for that task. Without this, two
	 * overlapping read-modify-write cycles could complete out of order
	 * and an OLDER accounting checkpoint could replace a NEWER one.
	 *
	 * The guard compares the CAPTURE ORDER (the existing process-wide
	 * `MessageIdMinter` sequence minted when the projection was read),
	 * NOT the accumulated totals: the totals are NOT an ordering token.
	 * A lifecycle change that does not accrue measurable time (an
	 * `active` -> `terminal` transition, a `complete` -> `partial`
	 * coverage downgrade, a waiting-reason transition) has an EQUAL
	 * total, and a totals comparison silently drops it.
	 *
	 * AMENDMENT-02 (W3 durability): a write whose `HistoryItem` does not
	 * exist yet is NOT marked durable — the checkpoint stays eligible for
	 * a later retry. The bookkeeping records the order of the last
	 * DURABLE write only.
	 *
	 * The chain is bounded: one pending write per task id, and the map
	 * entry is removed once the chain drains.
	 */
	private async persistDurationAccounting(
		taskId: string | undefined,
		record: TaskDurationPersistence | undefined,
		captureSeq?: number,
	): Promise<void> {
		if (!taskId || !record) {
			return
		}
		// AMENDMENT-02 (W3): the capture order is minted at the READ
		// boundary, so it orders the checkpoints in the order the host
		// observed them. When the caller did not supply one (a partial
		// harness), fall back to a LOCAL monotonic counter on the
		// controller so the ordering authority is always present.
		const seq = captureSeq ?? this.nextLocalDurationCaptureSeq()
		// AMENDMENT-02 (W3 ordering): serialize the writes for this task
		// and drop a checkpoint whose capture order is not newer than the
		// one already durably written.
		const previous = this.durationChains.get(taskId)
		const next = (previous ?? Promise.resolve()).then(async () => {
			const writtenSeq = this.durationWrittenSeq.get(taskId)
			if (writtenSeq !== undefined && !isDurationCaptureNewerThan(seq, writtenSeq)) {
				// An OLDER (or duplicate) accounting checkpoint — the
				// out-of-order completion case. Writing it would roll
				// the persisted accounting BACK to a stale value.
				return
			}
			const durable = await this.writeDurationAccountingRecord(taskId, record)
			if (durable) {
				// Only a DURABLE write advances the freshness bookkeeping.
				// A skipped write (the `HistoryItem` does not exist yet)
				// leaves the checkpoint eligible for a later retry.
				this.durationWrittenSeq.set(taskId, seq)
				// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01
				// (CORRECTION-01 / W3): the map is BOUNDED. A retired task
				// identity is never re-activated, so nothing else would
				// ever remove its entry and the map would accumulate one
				// entry per task that ever persisted. The eviction never
				// touches the active task or an in-flight write, so the
				// checkpoint-ordering authority is preserved.
				this.evictRetiredDurationCaptureGenerations()
			}
		})
		// The chain's TAIL is the CATCHED promise that is stored in the
		// map. The cleanup check below compares against THIS promise.
		const chainTail = next.catch(() => undefined)
		this.durationChains.set(taskId, chainTail)
		try {
			await next
		} catch (error) {
			// A persistence failure MUST NOT break task execution. The
			// accounting simply remains unpersisted for this task.
			Logger.warn(
				`[OBS05] could not persist the task duration accounting: ${error instanceof Error ? error.message : String(error)}`,
			)
		} finally {
			// Drop the chain entry once THIS write is the tail, so the
			// map does not grow without bound.
			//
			// AMENDMENT-02 (W3): the map stores the CATCHED promise
			// (`next.catch(...)`), so the tail check must compare against
			// THAT promise — comparing against `next` never matched and
			// the chain entry LEAKED for every task that ever persisted.
			const tail = this.durationChains.get(taskId)
			if (tail === undefined || tail === chainTail) {
				// This write IS the tail of the chain: drop the entry so
				// the map does not grow without bound.
				this.durationChains.delete(taskId)
				// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01
				// (CORRECTION-01 / W3): with the chain drained, the task
				// is no longer "in flight" and is therefore ELIGIBLE for
				// the bounded eviction of retired identities.
				this.evictRetiredDurationCaptureGenerations()
			}
		}
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01):
	 * the single read-modify-write cycle of the duration accounting.
	 *
	 * The task identity and the accounting record travel together: the
	 * record is written into the history slot of EXACTLY the task it is
	 * bound to. A record is never written into a different task's slot.
	 *
	 * AMENDMENT-02 (W3): returns whether the write was DURABLE. A
	 * missing `HistoryItem` is NOT durable — the caller must not mark
	 * the checkpoint as written, so a later retry can still write it.
	 *
	 * AMENDMENT-02 (W3): the write REPLACES the stored record rather
	 * than merging it, so a concurrent writer of OTHER `HistoryItem`
	 * fields is not silently overwritten beyond the duration slot that
	 * this seam owns.
	 */
	private async writeDurationAccountingRecord(taskId: string, record: TaskDurationPersistence): Promise<boolean> {
		const historyItem = await this.taskHistory.findHistoryItem(taskId)
		if (!historyItem) {
			// The `HistoryItem` does not exist yet (the task's first turn
			// boundary can precede the history write). The checkpoint is
			// NOT durable and stays eligible for a later retry.
			return false
		}
		historyItem.duration = record
		await this.taskHistory.updateTaskHistoryItem(historyItem)
		return true
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: restore the
	 * persisted duration accounting for a task identity.
	 *
	 * Called when an existing task is re-activated. The restore is
	 * idempotent (the record REPLACES the totals), so a repeated
	 * activation cannot double-count.
	 */
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-02 / W3):
	 * drop a task's checkpoint-freshness bookkeeping.
	 *
	 * A NEW activation starts a NEW capture generation, so the previous
	 * generation's order must not suppress the new one. Without this the
	 * map would keep one entry per task that ever persisted — an
	 * unbounded last-written cache.
	 *
	 * It is an arrow-function class field (and the call sites use `?.`)
	 * for the same reason as `restoreDurationAccountingSafely`: the host
	 * test harnesses invoke the production methods through a partial
	 * controller object, and the pruning must not break task startup.
	 */
	private forgetDurationCaptureGeneration = (taskId: string): void => {
		this.durationPersistedTotals?.delete(taskId)
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (CORRECTION-01 /
	 * W3): the BOUNDED EVICTION of retired task identities from the
	 * last-written capture-order map.
	 *
	 * WHY THIS IS NEEDED
	 *
	 *   The map holds one entry per task that has a durably written
	 *   accounting checkpoint. `forgetDurationCaptureGeneration` removes
	 *   an entry when its task is (re)activated — but a RETIRED task
	 *   identity is never re-activated, so nothing ever removed it. The
	 *   map therefore accumulated one entry per task that ever
	 *   persisted, for the lifetime of the extension host.
	 *
	 * WHAT IS PRESERVED (the checkpoint-ordering authority)
	 *
	 *   The eviction is deliberately CONSERVATIVE. It NEVER removes:
	 *
	 *   - the CURRENTLY ACTIVE task's entry — its ordering authority
	 *     must survive, or a legitimate newer checkpoint could be
	 *     compared against a forgotten value;
	 *   - a task whose write is still IN FLIGHT — its chain is pending
	 *     and its entry is the comparison basis of that write.
	 *
	 *   Everything else is RETIRED: its task is neither active nor
	 *   writing. A retired task's checkpoint cannot be written again
	 *   (the host only writes the ACTIVE task's accounting), so
	 *   forgetting its comparison value cannot cause an out-of-order
	 *   write to be accepted.
	 *
	 *   The eviction order is the map's INSERTION order, so the oldest
	 *   retired identity is dropped first.
	 *
	 * It is a PROTOTYPE METHOD (not an arrow-function class field) on
	 * purpose: the host test harnesses build a controller through the
	 * PROTOTYPE without running the constructor, so an arrow-function
	 * field would never be initialized there and the eviction would
	 * silently never run.
	 */
	private evictRetiredDurationCaptureGenerations(): void {
		const written = this.durationWrittenSeq
		if (written.size <= DURATION_WRITTEN_SEQ_CAPACITY) {
			return
		}
		const activeTaskId = this.taskTelemetry?.currentTask
		// `Map` preserves INSERTION order, so the first key is the
		// OLDEST entry. Deleting during iteration is safe for `Map`.
		for (const taskId of [...written.keys()]) {
			if (written.size <= DURATION_WRITTEN_SEQ_CAPACITY) {
				break
			}
			if (taskId === activeTaskId) {
				// The active task's ordering authority is retained.
				continue
			}
			if (this.durationChains.has(taskId)) {
				// A write is still in flight for this task: its entry is
				// the comparison basis of that write.
				continue
			}
			written.delete(taskId)
		}
	}

	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the guarded
	 * restore entry point.
	 *
	 * The restore is an OBSERVATION-side effect: it must never be able
	 * to break task startup. The wrapper therefore swallows a missing
	 * method (a partial controller harness) and any failure, so a
	 * restore problem degrades to "no accounting restored" instead of
	 * aborting the task.
	 */
	private restoreDurationAccountingSafely = (taskId: string, historyItem: HistoryItem | undefined): void => {
		try {
			this.restoreDurationAccounting(taskId, historyItem)
		} catch (error) {
			Logger.warn(
				`[OBS05] could not restore the task duration accounting: ${error instanceof Error ? error.message : String(error)}`,
			)
		}
	}

	/**
	 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01 — the production source of
	 * the host-observed TASK timing at a terminal-report boundary.
	 *
	 * It reads the EXISTING authoritative OBS05 accounting through the tracker's
	 * READ-ONLY, SUBJECT-CHECKED accessor (never `get()`, which would mint a
	 * header publication identity as a side effect), and reads the injectable
	 * wall clock exactly ONCE. A mismatched / stale subject, absent accounting,
	 * a throwing clock or a throwing reader all degrade to explicit
	 * unavailability — never a fabricated zero and never another subject's
	 * snapshot. Never throws.
	 */
	private captureTerminalTaskTimingForSubject(subjectSessionId: string): ClineTerminalTaskTiming | undefined {
		try {
			// ACT-…-C1 (W2): the ONE shared production composition — the same
			// function the real-seam witnesses call, so no witness can
			// reimplement the timing test-side.
			return captureTerminalTaskTimingForTracker(this.taskTelemetry, subjectSessionId, () => Date.now())
		} catch (error) {
			Logger.warn(
				`[SdkController] TASK timing capture failed at a terminal publication seam; the outcome is unaffected: ${
					error instanceof Error ? error.message : String(error)
				}`,
			)
			return undefined
		}
	}

	private restoreDurationAccounting(taskId: string, historyItem: HistoryItem | undefined): void {
		const record = historyItem?.duration
		if (!record) {
			// A legacy task with no accounting record: the accounting
			// stays absent, and the UI renders "unavailable" — never a
			// fabricated zero.
			//
			// ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01
			// (CORRECTION-01 / W1): the task DOES have a history (the
			// `HistoryItem` exists), so that history was never observed
			// by the accounting. The tracker is told the fact through the
			// SAME restore seam, so the coverage of a resumed legacy task
			// is PARTIAL rather than a silent "complete".
			if (historyItem) {
				this.taskTelemetry.restoreDurationAccounting(taskId, undefined, true)
			}
			return
		}
		this.taskTelemetry.restoreDurationAccounting(taskId, record)
	}

	async updateTaskHistory(item: HistoryItem): Promise<HistoryItem[]> {
		return this.taskHistory.updateTaskHistory(item)
	}

	async toggleTaskFavorite(taskId: string, isFavorited: boolean): Promise<void> {
		const historyItem = await this.taskHistory.findHistoryItem(taskId)
		if (!historyItem) {
			Logger.log(`[toggleTaskFavorite] Task not found in history: ${taskId}`)
			return
		}

		await this.taskHistory.updateTaskHistory({
			...historyItem,
			isFavorited,
		})
		await this.postStateToWebview()
	}

	// ---- Background command state ----

	/**
	 * ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01: set the background command
	 * projection. Called by the `onBackgroundStateChange` callback wired
	 * to the `run_commands` background path. Posts the state to the
	 * webview when the projection flips so the user-visible TaskHeader
	 * (and the Cancel button's gating) reflects the in-flight command.
	 * Idempotent: a no-op transition does NOT trigger a post.
	 */
	async updateBackgroundCommandState(
		running: boolean,
		taskId?: string,
		/**
		 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
		 * (correction01): per-job terminal reason. Forwarded by
		 * `vscode-run-commands-tool.ts` from the host's
		 * `CommandJobManager.finalize()` (one of
		 * `exited`/`cancelled`/`deadline_exceeded`/
		 * `spawn_failed`/`containment_failed`). The chat row
		 * renders the EXACT pill reason instead of collapsing
		 * every terminal into "Completed".
		 *
		 * Backward-compat: when omitted (e.g. legacy callers, the
		 * single-job cancel RPC fast-path, or the
		 * `cancelBackgroundCommand()` invocation), the controller
		 * falls back to `"terminal"` for the cancelled/legacy
		 * pathway and preserves the existing BTCONT-conservation
		 * semantics (BCTCP-CTL-02, BTCONT-CTL-04).
		 */
		terminalState?: Exclude<CommandJobState, "running">,
		/**
		 * ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01
		 * (RCNC02-05/06): the monotonicity evidence for `running`
		 * reconciliation writes. When set, `evidence.isLiveInManager
		 * === true` authorizes the controller to OVERWRITE a
		 * terminal projection with `"running"` — the bounded fix's
		 * load-bearing path (RCNC02-03 reconciles a stale
		 * `containment_failed` back to `"running"` while the job
		 * is still alive in the manager). When undefined (legacy
		 * callers, the runner's terminal publication, the test
		 * seam), the controller refuses to overwrite a terminal
		 * projection — a stale-by-causal-ordering observation
		 * must NOT silently revoke a genuine terminal publication
		 * (RCNC02-05/06). The runner's start-side call carries
		 * `evidence = undefined` because the projection for a
		 * fresh jobId is `undefined` (the gate below only
		 * fires when the projection is already terminal, so the
		 * runner's calls are unaffected).
		 */
		evidence?: { isLiveInManager?: boolean },
		/**
		 * ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
		 * (PHCF01 / PHCF17 -- OWNER ISOLATION): the LAUNCH-TIME
		 * OWNER SESSION ID of the job
		 * (`CommandJob.ownerSessionId`).
		 *
		 * Recorded in `backgroundCommandJobOwners` so the
		 * deferred-handoff decision can scope the containment
		 * check to the jobs OWNED BY THE ACTIVE SESSION. Without
		 * it, a previous session's containment failure poisons a
		 * later session's handoff.
		 *
		 * When undefined (legacy callers), the owner is recorded
		 * as UNKNOWN, and the coordinator treats an unknown owner
		 * as fail-closed (the obligation is retained) -- the same
		 * conservative posture as the unscoped check.
		 */
		ownerSessionId?: string,
	): Promise<void> {
		// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
		// (correction01): the scalar `backgroundCommandRunning` is
		// now DERIVED from the per-job projection map. The new
		// invariant (BCTCP-CTL-07):
		//   backgroundCommandRunning === Object.values(map).includes("running")
		// The runner fires per-job; the controller recomputes the
		// scalar on every callback. This keeps the TaskHeader
		// gauge (`activeCommandJobs`) coherent with the row
		// projection without coupling the runner's callback
		// cardinality to the BTCONT `>0->0` predicate.
		const previousRunning = this.backgroundCommandRunning
		// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
		// (correction01): per-job lifecycle projection maintenance.
		// The contract:
		//   (true,  jobId)                 → map[jobId] = "running"
		//   (false, jobId, terminalState)  → map[jobId] = terminalState
		//                                     (e.g. "exited",
		//                                     "cancelled",
		//                                     "deadline_exceeded")
		//   (false, undefined, terminalState) → legacy BTCONT pathway:
		//                                     every currently-"running"
		//                                     entry becomes "terminal"
		//                                     (the >0->0 cardinal
		//                                     transition observation).
		//                                     Kept for callers that
		//                                     still send the legacy
		//                                     (false, undefined) shape.
		if (running && taskId) {
			// ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01
			// (RCNC02-05/06 — terminal monotonicity guard): the
			// publication boundary refuses to overwrite a terminal
			// projection with a `running` value UNLESS the bounded
			// fix's `onRunningObserved(jobId, { isLiveInManager: true
			// })` evidence is present. The bounded fix's callback is
			// fired from `command-status-tool.ts:262-264` ONLY when
			// the manager snapshot's `state === "running"` — i.e. the
			// job is alive in the manager. A genuine terminal
			// publication (runner or manual desync) places the job
			// in `this.terminal` (or removes it entirely), so a
			// subsequent `command_status` would observe a terminal
			// snapshot and the callback would NOT fire. Defense in
			// depth: a stale-by-causal-ordering direct invocation
			// (e.g. a future caller, or the test seam at
			// `rcnc02.test.ts:RCNC02-05`) carries no evidence, so
			// the guard refuses to overwrite. A real `containment_
			// failed` (a safety failure the model needs to know
			// about) is not silently revoked by a merely-running
			// snapshot. The runner's start-side call carries
			// `evidence = undefined` (a fresh jobId has no prior
			// projection, so the guard below does not fire); the
			// runner's terminal publication sets `running = false`
			// and lands in the per-job terminal branch below.
			if (
				evidence?.isLiveInManager !== true &&
				this.backgroundCommandJobStates[taskId] !== undefined &&
				this.backgroundCommandJobStates[taskId] !== "running"
			) {
				// Terminal monotonicity: do not overwrite. The
				// projection stays terminal. The chat row's pill
				// keeps the genuine terminal reason.
				return
			}
			this.backgroundCommandJobStates[taskId] = "running"
			// A fresh start for this jobId restarts the causal
			// ordering: any prior reconciliation marker is stale.
			// The marker set is READ/WRITTEN defensively so a host that
			// does not install the TCRR01 reconciliation marker is
			// unaffected (the optional-chaining keeps the pre-TCRR01
			// behaviour exactly).
			this.reconciledBackgroundCommandJobs?.delete(taskId)
			// ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
			// (PHCF17): record the launch-time owner of the job.
			// The start-side publication is the EARLIEST point at
			// which the owner is known, so the owner is captured
			// here and PRESERVED across the terminal publication
			// (the terminal publication carries the same owner).
			if (ownerSessionId !== undefined) {
				this.backgroundCommandJobOwners[taskId] = ownerSessionId
			}
		} else if (!running && taskId !== undefined) {
			// ACT-CLINEMM-TRANSIENT-CONTAINMENT-RECONCILIATION-REPAIR01
			// (TCRR01 -- CAUSAL ORDERING / G11): a DELAYED, STALE
			// terminal publication must NOT overwrite a newer
			// reconciled projection.
			//
			// The reconciliation is the LATER authoritative fact, so
			// when this job has already been reconciled, a late
			// `containment_failed` publication is REFUSED. Without this
			// guard the projection could flip back to
			// `containment_failed` and re-block the completion that the
			// reconciliation had already released.
			//
			// The guard is NARROW: it only refuses a publication for a
			// job that is already marked reconciled AND whose
			// publication carries the pre-reconciliation containment
			// class.
			//
			// The reconciled marker is RETAINED (not cleared) by a
			// reconciled publication: it is the causal-ordering proof
			// that the LATER authoritative fact has already superseded
			// this job's pre-reconciliation containment class. Clearing
			// it on the reconciled write would re-open the exact hole
			// the guard exists to close: a DELAYED stale
			// `containment_failed` publication could then land and
			// overwrite the reconciled projection.
			//
			// The marker is dropped only when a job is REUSED for a
			// fresh start (the running publication), which is the only
			// way the causal ordering can legitimately restart.
			const publishedTerminalState = terminalState ?? "terminal"
			if (
				publishedTerminalState === "containment_failed" &&
				// The marker set is READ defensively: a host that does not
				// install the TCRR01 reconciliation marker simply has no
				// reconciled job to protect, so the guard is inert rather
				// than throwing.
				this.reconciledBackgroundCommandJobs?.has(taskId) === true
			) {
				return
			}
			// Per-job terminal — the runner's load-bearing signal
			// for multi-job sessions. The value of
			// `terminalState` is the exact reason; if absent
			// (legacy caller), fall back to "terminal" (the
			// pre-correction01 projection value).
			this.backgroundCommandJobStates[taskId] = publishedTerminalState
			// ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
			// (PHCF17): the terminal publication carries the same
			// launch-time owner as the start publication. A job
			// whose owner was never recorded stays UNKNOWN, which
			// the coordinator treats fail-closed.
			if (ownerSessionId !== undefined) {
				this.backgroundCommandJobOwners[taskId] = ownerSessionId
			}
			// ACT-CLINEMM-CONTAINMENT-LEDGER-CAUSAL-RECON01 (CLCR01):
			// Capture the TERMINAL-STATE PUBLICATION — the exact seam
			// that writes `containment_failed` into the per-job map the
			// C10 classifier reads. This is the LINK between the
			// manager's root-cause record and the C10 blocker: it
			// establishes WHY the controller retained the entry and
			// WHICH owner session it was filed under.
			//
			// The capture reuses the ALREADY-EVALUATED published state
			// and owner — no state mutation, no extra read of the
			// authority input, no protocol field.
			captureBackgroundJobLivenessAuthorityRecord({
				event: "containment_terminal_state_published",
				capturedAt: Date.now(),
				managerInstance: null,
				hostInstance: null,
				jobId: taskId,
				publishedState: publishedTerminalState,
				ownerSessionId: ownerSessionId ?? null,
				isContainmentFailure: publishedTerminalState === "containment_failed",
			})
		} else if (!running && taskId === undefined) {
			for (const k of Object.keys(this.backgroundCommandJobStates)) {
				if (this.backgroundCommandJobStates[k] === "running") {
					this.backgroundCommandJobStates[k] = terminalState ?? "terminal"
				}
			}
		}
		// Recompute the scalar AND the active taskId from the
		// projection. The scalar stays in lockstep with the
		// per-job map; the active taskId is the LAST key whose
		// value is "running" (insertion order is preserved by
		// `Object.keys`, so the most-recently-started still-
		// running job wins). When all jobs are terminal, the
		// active taskId is undefined.
		const runningEntries = Object.entries(this.backgroundCommandJobStates).filter(([, v]) => v === "running")
		const anyRunning = runningEntries.length > 0
		const newActiveTaskId = anyRunning ? runningEntries[runningEntries.length - 1][0] : undefined
		if (
			this.backgroundCommandRunning === anyRunning &&
			this.backgroundCommandTaskId === newActiveTaskId &&
			!this.didProjectionChange(terminalState)
		) {
			return
		}
		this.backgroundCommandRunning = anyRunning
		this.backgroundCommandTaskId = newActiveTaskId
		// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CONTINUATION01:
		// The `>0->0` cardinal transition (the derived scalar
		// flipping from `true` to `false`) is the re-evaluation
		// trigger for any deferred Q5 completion. The argument
		// `taskId === undefined` matches the legacy contract that
		// BTCONT-01 was built against — `maybeReevaluateDeferredContinuation`
		// gates on `previousRunning && !running && taskId ===
		// undefined`, which fires EXACTLY once per session when the
		// last running job transitions to terminal. The runner
		// now fires the callback per-job (carrying jobId), but
		// when the LAST job goes terminal the controller derives
		// the >0->0 flip and forwards the predicate-shaped
		// signal to BTCONT.
		await Controller.maybeReevaluateDeferredContinuation(
			previousRunning,
			anyRunning,
			anyRunning ? taskId : undefined,
			this.sessionEvents,
		)
		// best-effort post — the StatePostDebouncer coalesces bursts.
		this.postStateToWebview().catch((error) => {
			Logger.warn(
				`[SdkController] Failed to post state after background command state change (running=${anyRunning}, taskId=${taskId}, terminalState=${terminalState ?? "n/a"}): ${error instanceof Error ? error.message : String(error)}`,
			)
		})
	}

	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
	 * (correction01): detect a terminal-reason change in the
	 * projection (e.g. a still-"running" sibling later transitions
	 * to "cancelled" instead of "exited"). Used to invalidate the
	 * no-op short-circuit when only the projection reason changes
	 * (the scalar stays the same but the row pill text changes).
	 */
	private didProjectionChange(_terminalState?: Exclude<CommandJobState, "running">): boolean {
		// Conservative: any explicit terminalState invalidates
		// the no-op. The scalar-flavor equality above is the
		// primary short-circuit; this is the secondary gate for
		// reason-pill updates within an existing >0 or 0 epoch.
		return _terminalState !== undefined
	}

	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CONTINUATION01:
	 * the production bridge from `updateBackgroundCommandState` to
	 * `SdkSessionEventCoordinator.reevaluateDeferredContinuation()`.
	 * Exposed as a `static` method so the BTCONT01 focused test
	 * family can drive the REAL production condition
	 * (previousRunning && !running && taskId === undefined) end-to-end
	 * without needing to construct the full `Controller` (whose
	 * constructor pulls in McpHub, StateManager, AuthService, etc.
	 * that are out of scope for this unit-level bridge verification).
	 *
	 * The BTCONT-BRIDGE-01 test calls THIS method with the real
	 * production condition and the real production coordinator
	 * instance — exactly the same arguments
	 * `updateBackgroundCommandState` would compute and pass.
	 * The only thing that differs from a real dogfood run is the
	 * absence of `postStateToWebview()` (the projection-side effect,
	 * not the canonical turn-state writer).
	 *
	 * Production wiring (this file, updateBackgroundCommandState):
	 *   this.maybeReevaluateDeferredContinuation(
	 *     previousRunning, running, taskId, this.sessionEvents,
	 *   )
	 */
	static async maybeReevaluateDeferredContinuation(
		previousRunning: boolean,
		running: boolean,
		taskId: string | undefined,
		sessionEvents: SdkSessionEventCoordinator,
	): Promise<void> {
		if (previousRunning && !running && taskId === undefined) {
			sessionEvents.reevaluateDeferredContinuation()
		}
		// ACT-CLINEMM-LONG-HORIZON-TASK-QUIESCENCE-COMPLETION-BARRIER01:
		// the terminal-idle event is the canonical hook to release the
		// held completion when outstanding autonomous obligations
		// resolve. Re-evaluation consults the same
		// outstandingAutonomousWork predicate as the original
		// barrier (RUNNING job + queued prompt + active notify
		// marker); the barrier fires the held `completed` phase
		// transition exactly once when all three are zero.
		await sessionEvents.reevaluateDeferredCompletionBarrier()
	}

	/**
	 * ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02-CORRECTION-01
	 * (EOC02-C01 -- FINAL ADVERSARIAL DISCHARGE WITNESS):
	 * the AUTHORITATIVE terminal-settlement re-drive boundary.
	 *
	 * The BTCONT bridge (`maybeReevaluateDeferredContinuation`) is
	 * gated on the CONTROLLER's per-job projection flipping
	 * `>0 -> 0`. That projection is LOSSY: a job whose start
	 * publication never reached it is invisible to the derivation,
	 * so the LAST job's settlement arrives on a `false -> false`
	 * projection transition and the bridge never fires. A deferred
	 * responsibility retained across that transition is then never
	 * re-driven: a livelock, not a deferral.
	 *
	 * The manager ALREADY publishes the authoritative terminal
	 * fact (`command_job_terminal_committed` /
	 * `command_job_containment_failed`) with the post-delete
	 * active-map gauge (`activeCommandJobs`). This method uses
	 * that EXISTING notification as the re-drive trigger and hands
	 * the DECISION to the coordinator's existing authority (the
	 * owner-scoped running lookup, the unattributable-job
	 * fail-closed rule, the containment classifier and the
	 * epoch/task/session invalidations). No new state, no new
	 * mechanism, no polling, no timer, no forced provider request.
	 *
	 * IDEMPOTENCY: the re-drive is a RE-EVALUATION, not a commit.
	 * The coordinator clears the deferred marker when it commits,
	 * so a duplicate terminal event (or a second re-drive in the
	 * same settlement) observes no marker and changes nothing.
	 */
	static maybeReevaluateDeferredContinuationOnTerminalSettlement(
		event: CommandJobLifecycleEvent,
		sessionEvents: SdkSessionEventCoordinator | undefined,
	): void {
		// ONLY the CLEAN terminal fact re-drives. The manager emits
		// `command_job_terminal_committed` exclusively when the
		// containment invariant was PROVEN (`postcondition === "gone"`).
		// The containment-FAILURE path is deliberately NOT a re-drive
		// trigger: at that instant the controller's per-job projection
		// has not yet been told that the job failed containment, so the
		// coordinator's owner-scoped containment classifier could not
		// block the release. Retaining the marker (the fail-closed
		// posture) is correct there; the later reconciliation
		// publication drives the disposition.
		if (event.event !== "command_job_terminal_committed") {
			return
		}
		// The re-drive is attempted for EVERY terminal settlement of
		// the manager's active map. It is NOT gated on the aggregate
		// gauge being zero: the gauge is MANAGER-wide, while the
		// deferred responsibility is OWNER-scoped. Gating on the
		// gauge would strand a session whose own jobs are all done
		// while a foreign session still holds a job. The
		// coordinator's owner-scoped authority decides, and it
		// fails CLOSED (retains the marker) whenever an owned or
		// unattributable job is still running.
		sessionEvents?.reevaluateDeferredContinuation()
	}

	/**
	 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
	 *
	 * Closure passed to `VscodeSessionHost.create({ onRuntimeError })`
	 * at every call site. Delegates straight to the host-owned
	 * `TaskTelemetryTracker.recordRuntimeError()` so structured
	 * incidents reported by the `CommandJobManager` (and any future
	 * host subsystem) flow through the canonical task-scoped counter.
	 *
	 * The tracker owns the "ONE INCIDENT → ONE COUNT" invariant:
	 *   - it latches on new task identity (the `clear()` reset on
	 *     `startTask` with a different id)
	 *   - it saturates at `Number.MAX_SAFE_INTEGER`
	 *   - it logs each event at INFO for forensic trace
	 *
	 * The SdkController only owns the wiring — it does NOT maintain
	 * its own counter, parse error strings, or increment inside a
	 * React-side functional updater. Every increment routes through
	 * the tracker so the webview reads a single source of truth.
	 *
	 * Best-effort post to the webview so the user-visible ⚠ N glyph
	 * flips promptly after each incident; mirrors the
	 * `updateBackgroundCommandState` post pattern.
	 */
	private readonly handleTaskRuntimeError = (incident: RuntimeErrorIncident): void => {
		this.taskTelemetry.recordRuntimeError(incident)
		this.postStateToWebview().catch((error) => {
			Logger.warn(
				`[SdkController] Failed to post state after runtime error (class=${incident.errorClass}, source=${incident.source}): ${error instanceof Error ? error.message : String(error)}`,
			)
		})
	}

	/**
	 * ACT-CLINEMM-COMMANDJOB-DESCENDANT-CONSERVATION-TELEMETRY01
	 * (correction07 / Factory
	 * HALT_ACTIVE_COMMAND_GAUGE_START_DELTA_NOT_OBSERVED):
	 *
	 * Closure passed to `VscodeSessionHost.create({ onCommandJobLifecycle })`.
	 * Forwards every lifecycle event to the host-owned
	 * `TaskTelemetryTracker`. The tracker is updated by the
	 * `event.activeCommandJobs` value carried on every event
	 * (single semantic authority — `manager.activeCount`).
	 *
	 * The gauge moves on:
	 *   - `command_job_process_started`            — POST `active.set`  (correction07)
	 *   - `command_job_terminal_committed`         — POST `active.delete` (correction07, clean path)
	 *   - `command_job_containment_failed`         — POST `active.delete` (correction06, failure path)
	 *
	 * correction05 / Factory P0 follow-up: under the new
	 * `gone`-gating, `terminal_committed` only fires on a clean
	 * kernel postcondition. Jobs whose postcondition is
	 * `alive`/`eperm`/`unknown` (REFUSED / UNPROVEN / fail-closed)
	 * emit `command_job_residual_detected` instead AND have their
	 * `terminationFailed` flag latched on the CommandJob. The job
	 * still moves from `active` → `terminal` (memory hygiene), so
	 * the gauge decrements regardless — the residual event is the
	 * explicit verdict the host can surface as a runtime incident
	 * and `terminationFailed` carries the postcondition verdict
	 * out-of-band.
	 *
	 * correction07 / Factory P1 follow-up:
	 * `command_job_containment_failed` also fires on the
	 * `pgid_unset` branch (no numeric PGID resolvable from the
	 * supervisor). The event's `pgid` field is now optional on
	 * the type so `pgid_unset` reaches the tracker without
	 * coercion to a fake 0.
	 *
	 * All other events are acknowledged but do NOT move the gauge
	 * (they're observational). Errors thrown by the tracker are
	 * caught + logged so a tracker bug cannot poison the manager's
	 * runtime path. The post-to-webview is throttled by the
	 * existing `postStateToWebview` flush semantics so a burst of
	 * events produces a bounded number of state posts.
	 */
	private readonly handleCommandJobLifecycle = (event: CommandJobLifecycleEvent): void => {
		try {
			// Every event carries the live gauge (`event.activeCommandJobs`)
			// injected by the CommandJobManager's emitter. We forward it
			// unconditionally so the tracker always reflects the latest
			// post-delta state. This is O(1) per event.
			this.taskTelemetry.recordActiveCommandJobs(event.activeCommandJobs)
			this.scheduleGaugePost()
			// ACT-CLINEMM-P0-HELD-TERMINAL-EVICTION-CONSERVATION01:
			// at the manager's `command_job_terminal_committed`
			// event seam, record a compact terminal receipt in
			// the BCB. The receipt's purpose is to allow a LATER
			// `command_status` call to drain the held obligation
			// when the manager has evicted the heavy terminal
			// snapshot from its bounded FIFO.
			//
			// Owner-identity invariant: the BCB's
			// `recordTerminalReceipt` resolves the owner triple
			// from its own held-obligation maps (marker or
			// non-notify observation), NOT from the caller's
			// sessionId/taskId. The marker was registered at
			// `vscode-run-commands-tool.ts:804` with the
			// launch-time `(sessionId, taskId)`; the BCB consults
			// THAT triple. The free function
			// `recordTerminalReceiptFromLifecycle` performs this
			// recording so the production-reach test
			// (`htec01.test.ts:PRD-01/02`) can exercise the EXACT
			// same code path the SdkController uses, without
			// reaching into the private SdkController class.
			// VTK-05-C4 (W2.1) — THE RECEIPT SEAM RETURNS THE VERDICT.
			//
			// `recordTerminalReceiptFromLifecycle` is the production
			// consumer that consults the ONLY authority allowed to retire
			// a containment requirement (`resolveContainmentRequirement`).
			// Its verdict is captured here so the projection publication
			// below is gated by the SAME decision — a REFUSED recovery
			// must not rewrite the controller projection either.
			const receipt = recordTerminalReceiptFromLifecycle(this.backgroundNotifyCoordinator, event)
			// ACT-CLINEMM-EXECUTION-OWNERSHIP-CONTINUITY-02-CORRECTION-01
			// (EOC02-C01): the AUTHORITATIVE terminal-settlement
			// re-drive. The manager's terminal fact is the only signal
			// that is NOT derived from the lossy controller-side
			// projection, so it is the only trigger that can re-drive a
			// deferred responsibility whose last job settled on a
			// `false -> false` projection transition. The DECISION
			// remains entirely with the coordinator's existing
			// owner-scoped authority.
			Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement(event, this.sessionEvents)
			// ACT-CLINEMM-TRANSIENT-CONTAINMENT-RECONCILIATION-REPAIR01
			// (TCRR01): the LATER, AUTHORITATIVE reconciliation.
			if (event.event === "command_job_containment_reconciled") {
				this.publishContainmentReconciliation(event, receipt)
			}
		} catch (e) {
			Logger.warn(
				`[SdkController] Failed to forward lifecycle event ${event.event} (jobId=${event.jobId}): ${e instanceof Error ? e.message : String(e)}`,
			)
		}
	}

	/**
	 * ACT-CLINEMM-TRANSIENT-CONTAINMENT-RECONCILIATION-REPAIR01
	 * (TCRR01): publish the LATER, AUTHORITATIVE reconciliation.
	 *
	 * The manager proved the ORIGINAL owned PGID `gone` with a
	 * fresh production postcondition probe. That is a NEW
	 * authoritative fact - it does NOT erase the historical
	 * `containment_failed` observation, but it DOES resolve the
	 * CURRENT containment obligation.
	 *
	 * The publication goes through the EXISTING per-job
	 * projection path (`updateBackgroundCommandState`), which
	 * preserves the launch-time owner identity and calls
	 * `maybeReevaluateDeferredContinuation` ->
	 * `reevaluateDeferredCompletionBarrier()`. The shared
	 * owner-scoped containment classifier then observes a
	 * non-`containment_failed` projection for this job and
	 * stops blocking on it. Every OTHER completion gate is
	 * untouched.
	 *
	 * The job is marked as reconciled BEFORE the publication so a
	 * DELAYED, STALE `containment_failed` publication for the same
	 * job cannot overwrite this newer authoritative state (G11).
	 */
	private publishContainmentReconciliation(
		event: Extract<CommandJobLifecycleEvent, { event: "command_job_containment_reconciled" }>,
		receipt: ReturnType<typeof recordTerminalReceiptFromLifecycle>,
	): void {
		// VTK-05-C4 (W2.1) — A REFUSED RECOVERY MUST NOT REACH THE PROJECTION.
		//
		// THE DEFECT THIS REPAIRS. The receipt consumer validated the
		// recovery against the retained containment authority and REFUSED a
		// foreign / stale / insufficient one (non-mutating, requirement
		// retained) — but this publication ran unconditionally, so the SAME
		// refused event still rewrote the controller projection to the
		// reconciled state and latched the job against the legitimate
		// `containment_failed` projection. The completion barrier reads that
		// projection, so a REFUSED recovery could make a job eligible for
		// completion while its containment requirement was still
		// UNRESOLVED: the two authorities disagreeing is exactly the
		// fail-open VTK-05 forbids.
		//
		// The gate reuses the verdict the receipt seam already produced. It
		// introduces no second authority, no parallel identity check and no
		// new state: publication happens iff the containment authority
		// actually RESOLVED the requirement.
		const resolution = receipt.kind === "ignored" ? receipt.containmentResolution : undefined
		if (resolution?.kind !== "resolved") {
			Logger.warn(
				`[SdkController] Refused containment reconciliation publication for job ${event.jobId}: ${resolution?.kind ?? "no_authority_verdict"}`,
			)
			return
		}
		this.reconciledBackgroundCommandJobs?.add(event.jobId)
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
		// (P0-1 — PUBLICATION ORDERING):
		//
		// The pre-correction code captured the reconciliation
		// publication BEFORE the asynchronous state update was even
		// issued, and the capture therefore asserted
		// `controller_reconciliation_published` regardless of whether
		// the update succeeded. A failed update left the diagnostic
		// claiming a publication that never happened.
		//
		// The capture now happens AT the authoritative publication
		// boundary: after `updateBackgroundCommandState` resolves
		// successfully, or after it rejects (in which case the
		// FAILURE is recorded instead of the success).
		//
		// The production semantics are UNCHANGED: the reconciled job is
		// still marked before the publication so a DELAYED, STALE
		// `containment_failed` publication cannot overwrite this newer
		// authoritative state (G11), and the publication is still
		// fire-and-forget from the lifecycle handler's perspective.
		void this.updateBackgroundCommandState(false, event.jobId, event.reconciledState, undefined, event.ownerSessionId).then(
			() => {
				// The reconciled projection REACHED the controller state.
				this.captureControllerReconciliationPublication(event, "controller_reconciliation_published")
			},
			(error) => {
				Logger.warn(
					`[SdkController] Failed to publish containment reconciliation for job ${event.jobId}: ${
						error instanceof Error ? error.message : String(error)
					}`,
				)
				// The publication FAILED. The diagnostic records the
				// failure — it never records a successful publication
				// for a state update that did not commit.
				this.captureControllerReconciliationPublication(
					event,
					"controller_reconciliation_publication_failed",
					error instanceof Error ? error.message : String(error),
				)
			},
		)
	}

	/**
	 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
	 * (P0-1 — PUBLICATION IDENTITY AND ORDERING):
	 *
	 * Capture the controller publication of a reconciliation.
	 *
	 * The publication is observed at the controller boundary, which is
	 * the ONLY place that knows whether the reconciled projection
	 * actually reached the controller state.
	 *
	 * IDENTITY: the incident is resolved from the ORIGINAL event's
	 * owner session id and job id — NEVER from the ACTIVE task. The
	 * pre-correction code resolved the incident with
	 * `getAutomaticIncidentForTask(this.task?.taskId)`, so a
	 * reconciliation for task A that arrived while task B was active
	 * was attributed to task B's incident. That silently corrupted
	 * the evidence of whichever task happened to be in the foreground.
	 *
	 * ORDERING: this method is called AFTER the authoritative
	 * publication boundary — with `outcome` describing what actually
	 * happened. A failed publication records the FAILURE, never a
	 * successful publication.
	 */
	private captureControllerReconciliationPublication(
		event: Extract<CommandJobLifecycleEvent, { event: "command_job_containment_reconciled" }>,
		outcome: "controller_reconciliation_published" | "controller_reconciliation_publication_failed",
		failureReason?: string,
	): void {
		try {
			const ownerSessionId = event.ownerSessionId
			const incident = getAutomaticIncidentForOwnerJob({ ownerSessionId, jobId: event.jobId })
			if (!incident) {
				// No incident owns this job under this owner session.
				// The observation is DROPPED rather than attributed to
				// an unrelated task's incident.
				return
			}
			const _published = outcome === "controller_reconciliation_published"
			const captured = captureAutomaticIncident({
				identity: {
					sessionId: incident.identity.sessionId,
					taskId: incident.identity.taskId,
					epoch: incident.identity.epoch,
					barrierId: incident.identity.barrierId,
					coordinatorInstanceId: incident.identity.coordinatorInstanceId,
					extensionHostInstanceId: getAutomaticIncidentExtensionHostInstanceId(),
				},
				stage: "controller_reconciliation_published",
				outcome,
				detail: {
					jobId: event.jobId,
					originalPgid: event.pgid,
					originalFailure: event.containmentFailed,
					restoredTerminalClass: event.reconciledState,
					attempt: event.attempt,
					osErrorCode: event.osErrorCode ?? "none",
					stateBefore: "containment_failed",
					stateAfter: event.reconciledState,
					// The publication verdict is carried explicitly so the
					// exported report can distinguish "published" from
					// "publication failed".
					publicationOutcome: outcome,
					...(failureReason !== undefined ? { publicationFailureReason: failureReason } : {}),
				},
			})
			// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
			// make the incident DURABLE at this authoritative boundary.
			// The write is FIRE-AND-FORGET.
			//
			// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
			// (P0-4 — DURABILITY): the persistence layer reports failures
			// through `{ succeeded: false }` and NEVER rejects. The
			// pre-correction code only handled the REJECTED promise, so
			// a `{ succeeded: false }` result was silently ignored and
			// the loss was never accounted for.
			if (captured) {
				void persistAutomaticIncident(this.context, captured)
					.then((result) => {
						if (!result.succeeded) {
							Logger.warn(
								`[AICE01] could not persist the incident ${captured.incidentId}: ${result.error ?? "unknown error"}`,
							)
						}
					})
					.catch((error) => {
						Logger.warn(
							`[AICE01] could not persist the incident ${captured.incidentId}: ${
								error instanceof Error ? error.message : String(error)
							}`,
						)
					})
			}
		} catch {
			// A diagnostic capture failure MUST NOT interrupt task
			// execution.
		}
	}

	/**
	 * ACT-CLINEMM-COMMANDJOB-DESCENDANT-CONSERVATION-TELEMETRY01:
	 *
	 * Schedule a single post-to-webview for the next tick. Multiple
	 * lifecycle events within the same tick coalesce into a single
	 * state post, preventing an event burst from saturating the
	 * message channel. Mirrors the existing `postStateToWebview`
	 * throttling semantics on the SdkController.
	 */
	private gaugePostScheduled = false
	private scheduleGaugePost(): void {
		if (this.gaugePostScheduled) return
		this.gaugePostScheduled = true
		setImmediate(() => {
			this.gaugePostScheduled = false
			this.postStateToWebview().catch((error) => {
				Logger.warn(
					`[SdkController] Failed to post state after gauge update: ${error instanceof Error ? error.message : String(error)}`,
				)
			})
		})
	}

	// ---- State management ----

	/**
	 * Request a webview state update.
	 *
	 * Callers fire this very frequently (notably the session event coordinator,
	 * once per streamed message/turn boundary), and each rebuild walks the full
	 * task history. StatePostDebouncer coalesces bursts into a single trailing
	 * rebuild to avoid hammering the extension host. The returned promise
	 * resolves once a snapshot reflecting this request has been shipped, or
	 * rejects if that rebuild failed.
	 */
	postStateToWebview(): Promise<void> {
		if (this.isDisposed) {
			return Promise.resolve()
		}
		return this.statePostDebouncer.post()
	}

	/** Build the current ExtensionState and push it to the webview immediately. */
	private async flushStateToWebview(): Promise<void> {
		// Import dynamically to avoid circular deps
		const { sendStateUpdate } = await import("@core/controller/state/subscribeToState")
		const state = await this.getStateToPostToWebview()
		const handedOff = await sendStateUpdate(state)
		// ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: capture the published
		// TaskHeader projection ONLY AFTER the publication handoff
		// succeeded, from the SAME `ExtensionState` object that was
		// submitted.
		//
		// - A FAILED publication does NOT advance the record.
		// - The phase is the EXACT value the Elm authority selected and
		//   placed on the submitted state — MCP never re-derives it.
		// - `stateVersion` / `epoch` come from the SAME submitted object,
		//   so the record is bound to that publication's identity.
		// - `taskHeaderPresentation.seq` is the presentation/turn-state
		//   sequence domain; it is carried through verbatim and is NEVER
		//   compared against `stateVersion`.
		//
		// ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01 — IDENTITY-BOUNDARY
		// CORRECTION01:
		//
		//   The `sessionId` / `taskId` used by the capture also come from
		//   the SAME submitted object — they ride along on the snapshot's
		//   publication-identity carrier, stamped at construction time.
		//
		//   They are NOT re-read from the live controller here. This await
		//   is a real suspension point, and the active session can change
		//   while the publication is in flight; a live read would bind the
		//   OLD session's projection to the NEW session's identity.
		//
		// A snapshot that was merely CONSTRUCTED (e.g. by
		// `getStateToPostToWebview()` called outside the regular
		// state-push path) never reaches this code and is therefore
		// never observable.
		if (handedOff) {
			this.capturePublishedTaskState(state)
		}
	}

	/**
	 * ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: advance the bounded
	 * published-task-state record from a SUBMITTED `ExtensionState`.
	 *
	 * The record is only accepted when the submission carries a
	 * `taskHeaderPresentation`, a `stateVersion`, an `epoch`, and an
	 * active session + task identity. Otherwise the previous record (if
	 * any) stands — the store's own generation fence rejects an older
	 * or out-of-order publication.
	 *
	 * ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01 — IDENTITY-BOUNDARY
	 * CORRECTION01:
	 *
	 *   The identity is read from the PUBLICATION IDENTITY CARRIER that
	 *   travelled WITH the submitted snapshot — it is NEVER re-read from
	 *   the live controller state.
	 *
	 *   Reading it live (the pre-correction behavior) was a race: the
	 *   `await sendStateUpdate(state)` is a real suspension point, and
	 *   the active session can change while the publication is in
	 *   flight. The live read would then return the NEW session's
	 *   identity and the OLD session's projection would be captured
	 *   under the NEW session's identity.
	 *
	 *   The carrier is attached at snapshot CONSTRUCTION time, where the
	 *   controller already samples the task and the active session and
	 *   already consistency-checks them. So the captured `sessionId`,
	 *   `taskId`, `epoch` and `stateVersion` all originate from ONE
	 *   consistent publication identity.
	 *
	 *   A snapshot that carries NO carrier (e.g. one built by a path
	 *   that does not stamp the identity) is REJECTED rather than bound
	 *   to a guessed identity. The control-seam read path fences the
	 *   record against the CURRENT active session/task/epoch, so a
	 *   record bound to a now-superseded identity is simply not
	 *   projected — it is never mis-attributed to the new owner.
	 */
	private capturePublishedTaskState(state: ExtensionState): void {
		const projection = state.taskHeaderPresentation
		if (!projection) {
			return
		}
		const stateVersion = state.stateVersion
		const epoch = state.epoch
		if (typeof stateVersion !== "number" || typeof epoch !== "number") {
			return
		}
		// IDENTITY-BOUNDARY CORRECTION01: the identity comes from the
		// carrier attached to the SUBMITTED snapshot, never from a live
		// read of the active session / task.
		const identity = readPublishedTaskStateIdentity(state)
		if (!identity) {
			return
		}
		this.publishedTaskState.capture({
			sessionId: identity.sessionId,
			taskId: identity.taskId,
			epoch,
			stateVersion,
			projection: {
				phase: projection.phase,
				source: projection.source,
				seq: projection.seq,
			},
		})
	}

	/**
	 * Reset the message translator's streaming state AND bump the conversation/replica fence
	 * (epoch). Called at every conversation boundary (task start/clear, history open, reinit,
	 * mode rebuild, new-session follow-up). Bumping the epoch BEFORE the new state is pushed
	 * means any straggler message/state from the previous task or render carries an older epoch
	 * and is dropped by the webview. Order matters: bump synchronously here, before any await.
	 *
	 * ACT-CLINEMM-ASK-RESPONSE-EPOCH-TURNSTATE-COHERENCE01 (CASE_B):
	 *
	 * The legacy TurnStateTracker does NOT track epoch internally. Without a
	 * coordinated reseed here, a `streaming` phase minted in epoch E by any
	 * legitimate writer (controller-ask-response, controller-edit-message-and-
	 * regenerate, task-start-init-task, ...) would survive into epoch E+1 and
	 * be published to the webview alongside the canonical `idle` runtime/shadow
	 * state — exactly the LIVE contradiction captured at taskId=1787358662798_o2lwn
	 * (PTAD stale legacySeq=3878, writerId=controller-ask-response, writerEpoch=2,
	 * bad_state_epoch=3). The reseed writes `idle` to the tracker with a
	 * dedicated writer identity so the post-boundary tracker phase agrees with
	 * the canonical state. The reseed is intentionally a one-shot invalidation
	 * (not a fence that compares epochs per read); the next conversation writer
	 * (task-start-init-task, etc.) will re-assert whatever phase is appropriate.
	 *
	 * ACT-CLINEMM-RUNTIME-EPOCH-TRANSITION-ACTIVE-TURNSTATE-REPAIR01 Strategy-B:
	 * callers that have just established an active turn (the
	 * `controller-ask-response` and `controller-edit-message-and-regenerate`
	 * writers at sites 2 and 4) pass `requestedPhase: "streaming"` so the
	 * fence preserves the active phase across the epoch transition. The
	 * other three call sites (1, 3, 5) — mode reset, session rebuild, and
	 * checkpoint restore — are not preceded by an active-prior write and
	 * continue to default to `"idle"`; this preserves the PTAD
	 * 1787358662798_o2lwn negative-control invariant.
	 */
	resetMessageTranslatorAndFence(requestedPhase: TurnPhase = "idle"): void {
		this.messageTranslatorState.reset()
		this.messageTranslatorState.getMinter().bumpEpoch()
		// ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01: an epoch transition
		// is an ownership change. Drop the published-task-state record so
		// the previous epoch's TaskHeader projection cannot be returned
		// for the new conversation. The next eligible publication
		// re-establishes it.
		//
		// The optional call keeps this method executable against the
		// plain-object harnesses that invoke
		// `SdkController.prototype.resetMessageTranslatorAndFence` with a
		// hand-built `this` (they bypass the constructor's field
		// initializers). In a real controller the store ALWAYS exists.
		this.publishedTaskState?.invalidate()
		this.turnStateTracker.setWithWriter(requestedPhase, undefined, this.writerIdentity("controller-epoch-transition-reseed"))
	}

	/**
	 * ACT-MYC-CLINEMM02-C: pure projection of the latest recorded
	 * `myc prime` result for the active session. Returns the result
	 * untouched when present; returns undefined when no prime has
	 * run for the active session yet (or when no session is
	 * active). Never throws; never awaits.
	 */
	private computeMycPrimeAutomationProjection(): ExtensionState["mycPrimeAutomation"] {
		const active = this.sessions.getActiveSession()
		if (!active) {
			return undefined
		}
		const result = getMycPrimeResult(active.sessionId)
		if (!result) {
			return undefined
		}
		return {
			sessionId: result.sessionId,
			status: result.status,
			text: result.text,
			error: result.error,
			ts: result.ts,
		}
	}

	/**
	 * ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01: build the wire
	 * projection of the per-task myc telemetry summary. The host is
	 * the single authority — this projection is read-only and feeds
	 * the webview TaskHeader. Returns `undefined` when no task is
	 * active (the strip falls back to em-dash in that case, exactly
	 * like the existing `taskTelemetry` field). Re-affirms the
	 * `configured` bit on every state push via `resolveMycServerName`
	 * so a server-add / server-remove event flips the chip without
	 * requiring a tool call.
	 */
	private computeMycTelemetryProjection(): MycTelemetrySummary | undefined {
		const strip = this.taskTelemetry.get()
		if (!strip) {
			return undefined
		}
		const summary = strip.myc
		if (!summary) {
			return undefined
		}
		const serverName = this.mcpHub ? resolveMycServerName(this.mcpHub) : undefined
		// Re-affirm `configured` on every state push. The tracker's
		// observation-time flag would lag a server removal; the
		// canonical `resolveMycServerName` is always current.
		this.taskTelemetry.setMycConfigured(Boolean(serverName))
		const refreshed = this.taskTelemetry.get()
		return refreshed?.myc ?? summary
	}

	async getStateToPostToWebview(snapshotAttempt = 0): Promise<ExtensionState> {
		// Build the base ExtensionState from StateManager, then layer the SDK's
		// task history on top.
		try {
			// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C1-CORRECTION01:
			// Sync the extension-side diagnostic enable with the workspace-state
			// flag. The toggle command flips the workspace state; the sync here
			// ensures every getStateToPostToWebview call observes the latest value
			// without requiring a SdkController restart.
			//
			// ACT-CLINEMM-PTAD-ENV-OPTIN01:
			// The check is now the MERGED predicate (workspace toggle OR
			// CLINEMM_PTAD env var) so the env opt-in arms the recorder from
			// extension startup. The env contribution is additive — see
			// isPostTerminalAuthorityDiagnosticEffectivelyEnabled for the full
			// truth table. When the env var is unset, this branch is
			// semantically identical to the pre-CLINEMM-PTAD-OPTIN01 behavior.
			if (isPostTerminalAuthorityDiagnosticEffectivelyEnabled(this.context)) {
				if (!isPostTerminalAuthorityDiagnosticEnabled("extension")) {
					enablePostTerminalAuthorityDiagnostic("extension")
				}
			} else {
				if (isPostTerminalAuthorityDiagnosticEnabled("extension")) {
					disablePostTerminalAuthorityDiagnostic("extension")
				}
			}
			// ACT-CLINEMM-TASK-INTERACTION-OWNERSHIP-PROJECTION01-LIVE-CAPTURE01-CORRECTION01:
			// Sync the extension-side host-ownership diagnostic enable with the
			// workspace-state flag, mirroring the PTAD pattern above.
			if (isHostOwnershipDiagnosticWorkspaceEnabled(this.context)) {
				if (!isHostOwnershipDiagnosticEnabled()) {
					enableHostOwnershipDiagnostic()
				}
			} else {
				if (isHostOwnershipDiagnosticEnabled()) {
					disableHostOwnershipDiagnostic()
				}
			}
			const snapshotTask = this.task
			const snapshotSession = this.sessions.getActiveSession()
			const snapshotEpoch = this.messageTranslatorState.getMinter().epoch
			syncTelemetrySettingFromSharedGlobalSettings(this.stateManager)
			const { getStateToPostToWebview: buildBaseState } = await import("@core/controller/state/getStateToPostToWebview")
			// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
			// (twenty-sixth-pass): compute the Q4 trace enablement once
			// BEFORE the producer call. Default OFF. See
			// apps/vscode/src/sdk/w-carrier-trace-runtime.ts.
			const wTraceEnabled = _isWCarrierTraceEnabledModule()
			const sessionIdForTrace = wTraceEnabled ? this.sessions?.getActiveSession()?.sessionId : undefined
			const state = await buildBaseState({
				task: snapshotTask,
				stateManager: this.stateManager,
				mcpHub: this.mcpHub,
				backgroundCommandRunning: this.backgroundCommandRunning,
				backgroundCommandTaskId: this.backgroundCommandTaskId,
				// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01:
				// Per-job lifecycle projection. Spread a shallow copy
				// so the wire payload is immutable per-snapshot.
				backgroundCommandJobStates: { ...this.backgroundCommandJobStates },
				// ACT-CLINEMM-BJCC-04-C1 (W1): READ-ONLY projection of the
				// launch-time owner identities the controller already
				// records (PHCF01/PHCF17). The webview needs them to scope
				// rows by ACTUAL ownership instead of treating `running` as
				// ownership. No new map, no new authority: the same jobIds
				// the state map already describes, plus the session each
				// was launched from.
				backgroundCommandJobOwners: { ...this.backgroundCommandJobOwners },
				backgroundCommandActiveSessionId: snapshotSession?.sessionId,
				foregroundCommandRunning: this.foregroundCommands.isRunning,
				isRemoteConfigAvailable: this.isRemoteConfigAvailable,
				currentRemoteConfigRevision: this.currentRemoteConfigRevision,
				// Without this the webview always receives workspaceRoots: [] on the
				// SDK path (classic Controller exposes a public workspaceManager;
				// SdkController builds one lazily). The task-header working-directory
				// badge and anything else keyed on workspaceRoots depend on it.
				workspaceManager: await this.ensureWorkspaceManager(),
				// ACT-CLINEMM-MODEL-PROFILES-FIRST-RUN-BOOTSTRAP01 / CORRECTION06:
				// Thread the production `modelProfilesOwner` into the base
				// state builder so `ExtensionState.modelProfiles` /
				// `defaultModelProfileId` / `activeModelProfileId` are
				// projected from the freshly-written `profiles.json`
				// after a bootstrap or CRUD RPC. Without this, the
				// projection at `getStateToPostToWebview.ts:192-194`
				// sees `controller.modelProfilesOwner === undefined` and
				// the webview gets `modelProfiles: []` even though the
				// durable write succeeded (live dogfood
				// HALT_MODEL_PROFILE_POST_CREATE_STATE_NOT_PUBLISHED).
				modelProfilesOwner: this.modelProfilesOwner,
				// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
				// (nineteenth-pass): Boundary 3 -> 4 carrier. The
				// host-side W capture is populated by the
				// canonical runtime-event subscription
				// (`attachCanonicalRuntimeEventSubscription`); this
				// projection reader transports the captured value
				// into the `ExtensionState.currentWorkingContext
				// Estimate` payload that ChatView will consume.
				workingContextHostCapture: this.workingContextHostCapture,
				// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
				// (twenty-sixth-pass): optional Q4 state_publish
				// trace hook. The trace context is only forwarded
				// when the diagnostic is enabled. See
				// apps/vscode/src/sdk/w-carrier-trace-runtime.ts.
				...(wTraceEnabled
					? {
							wCarrierTrace: {
								workspaceState: this.context.workspaceState,
								globalStorageUri: this.context.globalStorageUri,
								subscriptions: this.context.subscriptions,
							} as WCarrierTraceContext,
							sessionIdForTrace,
						}
					: {}),
			})
			// ACT-CLINEMM-EXTENSION-HOST-SESSION-LISTING-ALLOCATION-CAUSALITY01:
			// Wrap the listHistory call with a caller-class attribution so
			// the diagnostic can attribute listSessions counts to this entry
			// point. The wrapper is allocation-light and short-circuits when
			// the diagnostic is not enabled (per ACT section 12).
			const sdkTaskHistory = await withListSessionsCaller(SessionListingCallerClass.WEBVIEW_STATE_PROJECTION, () =>
				this.taskHistory.listHistory({ limit: 100, hydrate: false }),
			)
			const sdkTaskHistoryMapped = sdkTaskHistory
				.map(sessionHistoryRecordToHistoryItem)
				.filter((item) => item.ts && item.task)
				.sort((a, b) => b.ts - a.ts)
			const legacyTaskHistory = state.taskHistory ?? []
			const mergedTaskHistoryById = new Map<string, HistoryItem>()

			// Keep the SDK records authoritative for migrated/new tasks, but append
			// legacy persisted history so pre-migration tasks still appear in the UI.
			for (const item of legacyTaskHistory) {
				mergedTaskHistoryById.set(item.id, item)
			}
			for (const item of sdkTaskHistoryMapped) {
				mergedTaskHistoryById.set(item.id, item)
			}

			// A just-started task may not be visible in SDK persisted history yet (the
			// history adapter can lag behind the active in-memory TaskProxy). Classic
			// state included the current task immediately, and the testing platform
			// asserts that taskHistory reflects newTask before the model turn completes.
			if (snapshotTask?.taskId && !mergedTaskHistoryById.has(snapshotTask.taskId)) {
				const taskMessage = snapshotTask.messageStateHandler
					.getClineMessages()
					.find((message) => message.type === "say" && message.say === "task" && message.text)
				if (taskMessage?.text) {
					const currentCloudTask = this.cloud.getCurrentTaskInfo()
					mergedTaskHistoryById.set(snapshotTask.taskId, {
						id: snapshotTask.taskId,
						ts: taskMessage.ts || Date.now(),
						task: taskMessage.text,
						tokensIn: 0,
						tokensOut: 0,
						cacheWrites: 0,
						cacheReads: 0,
						totalCost: 0,
						modelId: snapshotTask.api?.getModel?.().id,
						cwdOnTaskInitialization: await this.getWorkspaceRoot(),
						...(currentCloudTask
							? {
									executionTarget: "cloud" as const,
									cloudStatus: currentCloudTask.status,
									cloudRepoUrl: currentCloudTask.repoUrl,
									cloudBranch: currentCloudTask.branch,
								}
							: {}),
					})
				}
			}

			const processedTaskHistory = Array.from(mergedTaskHistoryById.values())
				.filter((item) => item.ts && item.task)
				.sort((a, b) => b.ts - a.ts)
				.slice(0, 100)

			// ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01:
			// No cache write needed — the Q5 guard chain now reads
			// the authoritative count directly from the canonical
			// `ClineCore.pendingPrompts.count(sessionId)` service
			// operation (via
			// `activeSession.sdkHost.pendingPrompts("count", ...)`).
			// The previous cache-based implementation was racy; see
			// the adapter comment for the full causal analysis.
			//
			// Upstream reads the queue from the SNAPSHOT session (the same
			// session the snapshot is built for) so the published queue and
			// the published transcript come from one identity.
			let queuedPrompts: ExtensionState["queuedPrompts"] = []
			if (snapshotSession) {
				try {
					queuedPrompts = await snapshotSession.sdkHost.pendingPrompts("list", { sessionId: snapshotSession.sessionId })
				} catch (error) {
					Logger.error("[SdkController] Failed to list pending prompts for webview state:", error)
				}
			}

			// Stamp the snapshot with the current epoch and a fresh monotonic version, sampled
			// from the SAME counter that stamps messages. This lets the webview ignore stale
			// out-of-order state pushes and fence traffic from a previous task/render. Sampled
			// synchronously here (no await between sampling and return).
			//
			// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-W1-EPOCH-DOMAIN-MISMATCH-RED-FIX01:
			// Stamp the W1 (full-state) snapshot with the SAME minter authority the
			// W2 (incremental partial-message) path stamps. Without these two fields,
			// the webview reducer's older-epoch fence (`snapshotEpoch < state.epoch`)
			// sees `snapshotEpoch=0` (from `state.epoch ?? 0`) for every state push,
			// and drops the snapshot wholesale — including its `turnState` — once
			// any newer-epoch W2 traffic has advanced the replica fence. Reproduced
			// by `w1-epoch-domain-mismatch-red-fix01.test.tsx` (R0/R2 RED, R1 GREEN).
			const minter = this.messageTranslatorState.getMinter()
			// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C2-CORRECTION01-REPLICA-TRUTH:
			// Diagnostic-only monotonic push ID. Mints a fresh value (from the shared
			// MessageIdMinter counter) on every ExtensionState push. The push ID is
			// stamped into the wire payload as a private `_ptadPushId` field ONLY when
			// the workspace-state PTAD toggle is ON; in production (toggle OFF) the
			// field is undefined and the wire shape is byte-for-byte identical to C0.
			// The webview propagates the same value into its diagnostic records — it
			// never derives the push ID independently. `_ptadPushId` equality across
			// records proves they refer to the same ExtensionState push, regardless
			// of the wire `stateVersion` (which is no longer the diagnostic correlation
			// authority; see
			// `docs/architecture/elm/task-state-e71-c2-live-replica-truth-evidence.md`).
			//
			// ACT-CLINEMM-PTAD-ENV-OPTIN01:
			// Wire-bit stamping reads the MERGED predicate (workspace toggle OR
			// CLINEMM_PTAD env var) so the webview's first state push picks up
			// the env opt-in just like it picks up a persisted `true`. The wire
			// shape is unchanged: when neither source is on, the field is
			// absent (byte-for-byte identical to C1).
			const ptadEnabled = isPostTerminalAuthorityDiagnosticEffectivelyEnabled(this.context)

			// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-DIAGNOSABILITY01:
			// Resolve the EFFECTIVE D knob (env > workspace toggle >
			// profile default) using the SAME production helper that
			// arms the ring in `extension.ts:activate`. This is the
			// SINGLE source of truth for the wire `diagnosticKnobs.d`
			// field — it cannot disagree with the actual ring state.
			// The helper is idempotent so calling it here on every state
			// push incurs only the cost of one env read + one
			// workspaceState.get + a single boolean compare (the ring
			// flip is skipped because the post-activate ring state
			// already matches).
			const _tswpdEffective = applyTurnStateWriterProvenanceDiagnosticProfile(
				process.env,
				isDogfoodRuntime(process.env),
				this.context,
			)
			// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-W1-EPOCH-DOMAIN-MISMATCH-RED-FIX01:
			//
			// The single `nextSeq()` value is reused as `stateVersion` (the wire
			// monotonic version the reducer gates same-epoch snapshots by) AND as the
			// diagnostic `_ptadPushId` when the PTAD toggle is on, so the two stay
			// aligned and `_ptadPushId` equality across records still correlates to
			// the same ExtensionState push.
			const sharedSeq = minter.nextSeq()
			const ptadPushId = ptadEnabled ? sharedSeq : undefined
			// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C1:
			// Capture the just-built snapshot for the post-terminal authority diagnostic.
			// The capture is OPT-IN: when isPostTerminalAuthorityDiagnosticEnabled("extension")
			// is false (the default in production), the if-branch is skipped and the production
			// path semantics are byte-for-byte unchanged.
			// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-DIAGNOSABILITY01 (Round 2 fix):
			// Compose the 5-knob wire shape via composeEffectiveDiagnosticKnobs:
			//   - 4-knob { v, i, a, p } from resolveEffectiveDiagnosticKnobs
			//   - 1-knob { d } from resolveEffectiveTurnStateWriterProvenanceD
			//     (workspace-toggle precedence: env > workspace > profile).
			// The workspace toggle read MUST match the one the activation
			// helper used (single workspaceState.get per state push), so
			// the wire `d` cannot disagree with the actual ring state.
			// ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01:
			// The `t` knob is the OBSERVATIONAL live recorder state, read
			// from `isModelBehaviorTraceEnabled()`. It is NEVER recomputed
			// from the dogfood profile here: the profile only decides the
			// STARTUP default, while the header must describe the ACTIVE
			// recorder (which a manual live toggle can change at any
			// moment). This publication path stays purely observational —
			// it never activates or deactivates the recorder.
			const diagnosticKnobsResolved = composeEffectiveDiagnosticKnobs(
				process.env,
				isDogfoodRuntime(process.env),
				resolveCapturePathForProfileEffective(process.env),
				this.context.workspaceState.get<boolean>("tswpdEnabled"),
				isModelBehaviorTraceEnabled(),
			)
			// The transcript was copied before the awaits above. A snapshot stamped with a
			// newer epoch than its messages replaces the webview's transcript wholesale, and
			// messages appended at the old epoch after the copy would never arrive: the
			// webview drops their partial-stream copies as stale and a later snapshot only
			// merges. Rebuild once so the transcript and the stamp come from the same epoch.
			if (
				this.task !== snapshotTask ||
				this.sessions.getActiveSession() !== snapshotSession ||
				minter.epoch !== snapshotEpoch
			) {
				if (snapshotAttempt === 0) {
					return this.getStateToPostToWebview(1)
				}
				throw new Error("Task changed while building webview state")
			}
			const currentCloudTask = this.cloud.getCurrentTaskInfo()
			const snapshot = {
				...state,
				currentTaskItem: snapshotTask?.taskId
					? processedTaskHistory.find((item) => item.id === snapshotTask.taskId)
					: undefined,
				taskHistory: processedTaskHistory,
				turnState: this.turnStateTracker.get(),
				// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-W1-EPOCH-DOMAIN-MISMATCH-RED-FIX01:
				// Stamp the W1 (full-state) snapshot with the canonical minter sequence +
				// epoch (see the rationale at the call site above). The webview reducer's
				// older-epoch fence (`snapshotEpoch < state.epoch`) depends on this.
				stateVersion: sharedSeq,
				queuedPrompts,
				cloudSessionsAvailable: isCloudSessionsFeatureAvailable(),
				cloudSessionsEnabled: isCloudSessionsFeatureEnabled(),
				cloudTaskTarget: isCloudSessionsFeatureEnabled() ? this.cloudTaskTarget.view() : undefined,
				currentCloudTask,
				cloudModelId: isCloudSessionsFeatureEnabled() || currentCloudTask ? this.cloud.getCloudModelId() : undefined,
				nextCloudModelId: isCloudSessionsFeatureEnabled() || currentCloudTask ? this.cloud.nextCloudModelId() : undefined,
				clinePassSubscribed: isCloudSessionsFeatureEnabled() ? this.cloud.clinePassSubscribed() : undefined,
				epoch: minter.epoch,
				// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A + CORRECTION02 +
				// ACT-CLINEMM-DOGFOOD-CORRECTION04: project the host-owned
				// task telemetry (elapsed / toolCalls /
				// recoveryBudgetFailures) to the webview. When the tracker
				// has no active task, the field is undefined and the
				// TaskHeader renders em-dash rather than fabricating values
				// from chat prose. CORRECTION01 collapsed the three-counter
				// additive recovery metric to a single canonical authority
				// (episodeFailures). CORRECTION02 renamed the wire field to
				// recoveryBudgetFailures to reflect the underlying
				// bounded-recovery semantics (the counter only grows while
				// the recovery second stage is idle).
				//
				// C04 root cause: getStateToPostToWebview() projected
				// `turnState` but omitted `taskTelemetry`, so the webview
				// always received `undefined` for the telemetry strip even
				// though the tracker was alive and accumulating. Fix is the
				// single line below — the tracker's `get()` is the
				// canonical projection (it already returns the strip-or-
				// undefined shape the wire field expects).
				taskTelemetry: this.taskTelemetry.get(),
				// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01):
				// the HOST-PROJECTED cache telemetry.
				//
				// C01 root cause: the webview's TaskHeader already CONSUMED a
				// `cacheTelemetry` projection and rendered a Cache section from
				// it, but NO producer ever published that field — the host's
				// state publication omitted it, so the section was
				// permanently absent. The accounting module and the webview
				// renderer were both independently qualified; the missing
				// link was the HOST -> WIRE -> WEBVIEW publication.
				//
				// The projection is a PURE function of the incumbent message
				// stream: it reads the SAME usage-bearing message kinds the
				// incumbent `getApiMetrics` reads, so the cache numbers and the
				// token numbers cannot drift apart. It is recomputed at
				// publication time — no polling, no provider call, no
				// diagnostic side effect, and no second accounting authority
				// in the webview.
				//
				// The projection is bound to the CURRENT task's message stream,
				// so a session replacement publishes the new task's accounting
				// rather than retaining the previous session's.
				cacheTelemetry: this.projectCacheTelemetryForPublication(snapshotTask),
				// ACT-CLINEMM-TWL-HEADER-PROGRESS-01: the TASK WORK LEDGER
				// progress projection for the active task.
				//
				// This is a PURE DERIVED VIEW of the ledger's committed model,
				// recomputed at publication time from the live binding. It is
				// ephemeral: never persisted, never independently
				// synchronized, never the source of an engineering decision.
				//
				// It rides the EXISTING state-publication boundary — no new
				// channel, no new effect, no polling and no timer. When there
				// is no ledger for the active session the field is
				// undefined and the task header renders NOTHING rather than a
				// fabricated zero.
				twlProgress: taskWorkLedgerProgressForSession(this.sessions.getActiveSession()?.sessionId),
				// ACT-CLINEMM-P0-BLOCKED-RECOVERY-PUBLICATION-AND-UI-AUTHORITY01 — BRPU01:
				// Pure read-only projection of the host's current recovery-control
				// state. The BCB barrier in `SdkSessionEventCoordinator` is the
				// single source of truth; this read NEVER mutates the barrier,
				// NEVER increments `runtimeErrorCount`, and NEVER recomputes the
				// held set. The field is set ONLY when the barrier is present
				// AND its `reason === "observation_unavailable"`. See
				// `projectBlockedRecovery` for the projection contract and
				// C5.1 invariants.
				//
				// CORRECTION01: the production accessor is now
				// `getCurrentDeferredCompletionBarrier` (the test-only
				// `*ForTesting` alias is retained for existing test sites but
				// must not be the production read path).
				blockedRecovery: projectBlockedRecovery(this.sessionEvents?.getCurrentDeferredCompletionBarrier?.()),
				// ACT-MYC-CLINEMM02-C: session-start prime automation
				// projection. Read the latest recorded prime result for
				// the active session id (the module-level singleton in
				// `./myc-prime-automation.ts`). Pure read; never awaited
				// (prime runs in the background; the state push observes
				// whatever has been recorded so far).
				mycPrimeAutomation: this.computeMycPrimeAutomationProjection(),
				// ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01: per-task myc
				// operational telemetry summary. The host is the single
				// authority — the webview NEVER recomputes myc counts.
				// Dogfood-only projection: when `isDogfoodRuntime` is
				// false, the field is omitted so the webview renders
				// nothing (the public profile never sees the chip).
				// `resolveMycServerName` is the canonical detection;
				// re-affirms `configured` on every state push so a
				// server-add / server-remove event flips the chip
				// without requiring a tool call.
				myc: isDogfoodRuntime(process.env) ? this.computeMycTelemetryProjection() : undefined,
				// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01:
				// Project the EFFECTIVE diagnostic-knob state to the
				// webview. The TaskHeader indicator renders the active
				// letters (e.g. `"VIP"` for the dogfood initial render).
				// In public all four are false and the field is still
				// emitted (so the UI's optional-chain check is stable),
				// but the indicator itself hides when no letters are
				// active (see TaskHeaderTelemetry).
				//
				// V gating: V is only ON when dogfood AND a resolvable
				// capture path exists. The path preference order is:
				//   1. user-set CLINEMM_CAPTURE_V2_PATH (via
				//      resolveCapturePathForProfile)
				//   2. auto-resolved
				//      <dataDir>/runtime-diag/<id>.jsonl (via
				//      resolveAutoV2CapturePath; identity-gated)
				//
				// We feed `resolveCapturePathForProfileEffective` (the
				// emitter's full precedence) into the resolver so V in
				// the wire payload MIRRORS the writer's effective state
				// (per ACT followup review: header must never lie about
				// whether the writer is active). The other knobs (I, P,
				// D) still gate on identity + per-knob env vars as
				// before.
				//
				// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-DIAGNOSABILITY01 (Round 2 fix):
				// `diagnosticKnobsResolved` is the COMPOSED 5-knob shape
				// from composeEffectiveDiagnosticKnobs(...) above; the D
				// knob reflects the workspace-toggle-aware precedence
				// (env > workspace > profile). The wire field is the
				// single source of truth for the UI's VIAPD indicator.
				diagnosticKnobs: diagnosticKnobsResolved,
				// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-WEBVIEW-SHADOW-PROJECTION-CUTOVER01:
				//
				// The webview-facing Thinking/presentation projection. LOCAL
				// qualified path uses the canonical TaskState shadow
				// (`getLocalShadowProjection()`); the legacy fallback uses
				// `TurnStateTracker.phase === "streaming"` (Hub/Remote hosts
				// and Local sessions with no canonical snapshot yet — both
				// collapse per CONTRACT_2 in `task-state-shadow-arbiter-mapper.ts`).
				//
				// The three webview Thinking consumers actually migrated by E7.1
				// (ChatRow `case "reasoning"`, RequestStartRow inline shimmer,
				// useThinkingLoaderRow loader row — threaded via MessagesArea)
				// consume this field instead of `turnState.phase` directly.
				//
				// The TaskHeader state label
				// (`apps/vscode/webview-ui/src/components/chat/task-header/TaskHeaderTelemetry.tsx`)
				// is explicitly NOT migrated by E7.1 — its `taskHeaderStateLabel`
				// helper consumes the full multi-phase `turnState.phase` vocabulary
				// ("Working" / "Approval" / "Complete" / "Error" / "Paused" /
				// "Your turn"). The TaskHeader is left for an E7.1-2 slice.
				//
				// ACT-CLINEMM-AWAITING-FOLLOWUP-USER-ACTION-SEMANTICS01: the
				// `awaiting_followup` projection at `stateLabel` was changed from
				// "Waiting" to "Your turn" — user-owned action language. The wire
				// `TurnPhase` and the state-machine contracts are unchanged.
				//
				// The legacy `turnState` field is retained for non-thinking
				// presentation concepts (button set, composer lockout, follow-up
				// routing) that E7.1 explicitly does not migrate.
				thinkingPresentation: selectThinkingPresentation({
					canonicalShadow: this.getLocalShadowProjection(),
					currentLegacyPhase: this.turnStateTracker.currentPhase,
					seq: this.turnStateTracker.get().seq,
					// ACT-CLINEMM-RUNTIME-TASK-HEADER-PROJECTION-COHERENCE-REPAIR01-CORRECTION03:
					// Pass the TurnState-domain seq the shadow had stamped
					// on its LAST observation yielding the phase the
					// shadow is currently projecting (via
					// `getLocalShadowPhase()`). The phase-keyed stamp
					// collapses the unbounded observation-count stamp
					// into a per-projection invariant: a noop observation
					// that yields the same projection does NOT bypass
					// the staleness gate.
					canonicalShadowObservedTurnSeq: (() => {
						const currentShadowPhase = this.getLocalShadowPhase()
						return currentShadowPhase !== undefined
							? this.getLocalShadowTurnSeqForPhase(currentShadowPhase)
							: undefined
					})(),
				}),
				// ACT-CLINEMM-TASKHEADER-CANONICAL-PROJECTION-MIGRATION01:
				// The webview-facing TaskHeader state projection. The
				// TaskHeader state label consumer
				// (apps/vscode/webview-ui/src/components/chat/task-header/TaskHeaderTelemetry.tsx)
				// consumes this projection (via
				// `taskHeaderStateLabel(taskHeaderPresentation, turnState)`)
				// instead of `turnState.phase` directly.
				//
				// ACT-CLINEMM-ELMIZE-P1-TASK-HEADER-ORCHESTRATION03-AUTHORITY:
				// The Elm kernel is the SOLE production authority for the
				// projection. The four-rule precedence (host compaction
				// override / canonical shadow with UNBOUND demotion /
				// host awaiting_followup override / absence fallback) is
				// implemented in `apps/vscode/elm/task-header-orchestration/`
				// and projected via
				// `pickTaskHeaderPresentationForPublication` in
				// `apps/vscode/src/sdk/task-header-elm-authority.ts`. The
				// legacy TS selector
				// (`selectTaskHeaderPresentation` in
				// `task-state-shadow-arbiter-mapper.ts`) is retained as a
				// reference helper for invariant fixtures; it is NOT a
				// production TaskHeader presentation authority.
				//
				// `seq` is the legacy `TurnStateTracker.seq` for transport-
				// level stale-push fencing (same domain as
				// `thinkingPresentation.seq`).
				taskHeaderPresentation: await (async () => {
					const taskHeaderInputs = {
						canonicalShadowPhase: this.getLocalShadowPhase(),
						currentLegacyPhase: this.turnStateTracker.currentPhase,
						seq: this.turnStateTracker.get().seq,
						canonicalShadowObservedTurnSeq: (() => {
							const currentShadowPhase = this.getLocalShadowPhase()
							return currentShadowPhase !== undefined
								? this.getLocalShadowTurnSeqForPhase(currentShadowPhase)
								: undefined
						})(),
					}
					// ACT-CLINEMM-ELMIZE-P1-TASK-HEADER-ORCHESTRATION03-AUTHORITY:
					// ACT-CLINEMM-ELMIZE-P1-TASK-HEADER-ORCHESTRATION03-CORRECTION01-FAILURE-CACHE-SCOPE:
					// The Elm kernel is the SOLE production authority for the
					// TaskHeader presentation projection. The legacy TS selector
					// (selectTaskHeaderPresentation) and the runtime-shadow
					// observer (observeTaskHeaderElmRuntimeShadow) have been
					// removed. seq remains the legacy TurnStateTracker.seq for
					// transport-level stale-push fencing.
					//
					// CORRECTION01: on any Elm failure, the helper returns the
					// bounded sentinel `{ phase: "idle", source: "host", seq }`
					// using the CURRENT input.seq. No hold-last-good, no
					// cross-task state leakage, no stale seq publication.
					return await pickTaskHeaderPresentationForPublication(taskHeaderInputs)
				})(),
				// ephemeral session override state. The store is the host-owned
				// authority; this is a read-only mirror for the webview.
				// Both legacy keys (sessionAutoApproval + sessionAutonomy) carry
				// the bound-state payload; a third key carries the armed intent
				// for the UI to render "Armed for next task".
				...(() => {
					const snap = this.sessionAutoApproval.snapshot()
					// ACT-CLINEMM-ALM-01-C1 (W2): when the operator's explicit Learn
					// selection is bound to an effective envelope, publish the bounded,
					// privacy-safe human-readable scope summary so the operator can
					// identify what the selected envelope permits. Absent when unbound
					// (an unbound Learn selection admits nothing).
					// Fail closed: a partial store (or a legacy/fixture store without
					// the binding accessor) publishes NO scope summary. Absence of the
					// accessor is treated exactly like an absent binding — the
					// presentation mirror can never widen authority.
					const learnBinding =
						typeof this.sessionAutoApproval.getLearnEnvelopeBinding === "function"
							? this.sessionAutoApproval.getLearnEnvelopeBinding(snap.sessionId)
							: undefined
					return {
						sessionAutoApproval: { override: snap.override, sessionId: snap.sessionId },
						sessionAutonomy: { override: snap.override, sessionId: snap.sessionId },
						sessionAutoApprovalArmed: snap.armed,
						// ACT-CLINEMM-ALM-02 (W1b): the operator's persistent
						// GLOBAL Learn preference, mirrored straight from the
						// host-owned store (itself hydrated from the durable
						// global setting). The webview is a pure mirror.
						clinemmApprovalLearningEnabled:
							typeof this.sessionAutoApproval.isGlobalLearnEnabled === "function"
								? this.sessionAutoApproval.isGlobalLearnEnabled()
								: false,
						...(learnBinding !== undefined
							? {
									sessionAutoApprovalLearnScope: learnBinding.envelopeSummary,
									sessionAutoApprovalLearnScopeDigest: learnBinding.envelopeDigest,
								}
							: {}),
					}
				})(),
				// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C1-CORRECTION01:
				// Wire-bit stamp. When the workspace-state toggle is ON, set the
				// `_ptadEnabled` field so the webview's first state push enables its
				// own side of the recorder. When OFF (the default), the field is
				// undefined and the wire shape is byte-for-byte identical to C0.
				// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C2-CORRECTION01-REPLICA-TRUTH:
				// Companion wire-bit stamp: `_ptadPushId` carries the same monotonic
				// counter the extension diagnostic records use, so the webview can
				// propagate it without ever deriving it locally. When the toggle is OFF
				// the field is undefined and the wire shape is unchanged.
				...(ptadEnabled ? { _ptadEnabled: true, _ptadPushId: ptadPushId } : {}),
			}
			// ACT-CLINEMM-MCP-TASK-STATE-PROJECTION01 — IDENTITY-BOUNDARY
			// CORRECTION01:
			//
			// Attach the PUBLICATION IDENTITY to this exact snapshot object,
			// using the task / active session that were sampled at the TOP of
			// this method and VERIFIED by the consistency check above. The
			// carrier is a non-enumerable own property, so the serialized
			// webview payload is byte-for-byte unchanged.
			//
			// The carrier travels WITH the submitted snapshot, so the capture
			// at the publication handoff binds the published projection to the
			// identity that PRODUCED it — even when the active session
			// changes while the publication await is in flight.
			//
			// When there is no active session or no task, NO carrier is
			// attached: such a publication is not identity-bound and must
			// never be captured.
			if (snapshotSession?.sessionId && snapshotTask?.taskId) {
				attachPublishedTaskStateIdentity(snapshot, {
					sessionId: snapshotSession.sessionId,
					taskId: snapshotTask.taskId,
				})
			}
			if (isPostTerminalAuthorityDiagnosticEnabled("extension")) {
				recordPostTerminalAuthoritySnapshot(
					buildExtensionSnapshotFromState({
						state: {
							stateVersion: snapshot.stateVersion,
							_ptadPushId: ptadPushId,
							epoch: snapshot.epoch,
							taskId: snapshot.currentTaskItem?.id,
							sessionId: undefined,
							turnState: snapshot.turnState,
							thinkingPresentation: snapshot.thinkingPresentation,
							taskHeaderPresentation: snapshot.taskHeaderPresentation,
							taskTelemetry: snapshot.taskTelemetry,
						},
						shadow: this.getLocalShadowProjection(),
						// ACT-CLINEMM-COMPLETION-PTAD-EXTEND01:
						// Pull the canonical turn-outcome booleans from the
						// same `MessageTranslatorState` that gates the
						// canonical `done` seam in
						// `message-translator.ts:1959-1963`. Read-only via
						// public accessors; no new state plumbing, no new
						// wire field. The capture is gated by the outer
						// `if (isPostTerminalAuthorityDiagnosticEnabled(...))`,
						// so when PTAD is disabled no method is invoked.
						messageTranslatorState: this.messageTranslatorState,
					}),
				)
			}
			// ACT-CLINEMM-CANCEL-AFFORDANCE-AUTHORITY-RECON:
			// Synchronized runtime-activity / TurnPhase / publication-identity
			// capture. ONE `activity.publication.v1` JSONL record per
			// ExtensionState publication. The GATE is the EFFECTIVE A knob
			// (resolved by the diagnostic-profile resolver at the call
			// site, NOT by the PTAD workspace-state toggle). Emits via the
			// existing V2 capture sink so no new file format, no new env
			// var ceremony, no new wire field, no new public setting.
			//
			// All payload construction is delegated to a pure builder
			// (`./activity-publication-v1`) so the exact shape is
			// exercisable from a unit test without instantiating the
			// controller. The builder records `shadowPublicationBinding`
			// honestly: "MISSING" when the shadow was undefined at the
			// seam, "UNBOUND" otherwise (because ArbiterSnapshot carries
			// no generation identity — see
			// task-state-shadow-recorder.ts:153-158). The shadow-derived
			// fields (hostStatus, modelStreaming, toolActive) are emitted
			// as observed; callers and post-capture analysis MUST NOT
			// treat them as proven same-generation without independent
			// corroboration.
			//
			// Webview-side fields (cancelVisible, cancelEnabled,
			// cancelAuthority, composerEnabled, lastMessage*) are
			// LIVE_UNOBSERVABLE from the extension-side seam; the
			// webview-side PTAD ring buffer captures them under the same
			// `stateVersion`, deterministic post-capture join.
			//
			// Contract (per ACT section 10):
			//   A1 dogfood + capture on  -> A=true (header "VIAP")
			//   A2 public  + capture on  -> A=false
			//   A3 header canonical order = VIAP
			//   A4 one publication produces one activity record (PRODUCTION-SEAM TEST)
			//   A5 all snapshot-derived fields share the publication identity;
			//      shadow-derived fields are recorded as shadowPublicationBinding="UNBOUND"
			//   A6 capture disabled/public -> zero activity records (sink test)
			//   A7 writer failure -> zero state-semantic delta (sink test)
			//   A8 existing V/I/P behavior unchanged (regression)
			{
				const activityKnobs = resolveEffectiveDiagnosticKnobs(
					process.env,
					isDogfoodRuntime(process.env),
					resolveCapturePathForProfileEffective(process.env),
				)
				const built = buildActivityPublicationV1Record({
					snapshot,
					shadow: this.getLocalShadowProjection(),
					knobs: activityKnobs,
					ptadPushId,
				})
				if (built.kind === "emit") {
					emitV2Capture({
						codePoint: "activity.publication.v1",
						scope: "request",
						data: built.data,
					})
				}
			}
			// ACT-CLINEMM-TASKHEADER-UNBOUND-SHADOW-AUTHORITY-RECON01-CORRECTION01:
			// Synchronized selector-input capture at the SAME `stateVersion`
			// identity as the activity.publication.v1 emission above. The
			// capture reads the four selector-input fields the bounded guard
			// inspects (canonicalShadowPhase, localShadowTurnSeq,
			// currentLegacyPhase, seq) PLUS the post-selection
			// phase/source. Gated by
			// CLINEMM_DIAG_TASKHEADER_SELECTOR_INPUT_V1=<truthy>; default
			// off. No-op when disabled. Read-only: no mutation, no wire
			// field, no state-post event.
			{
				const localShadowPhase = this.getLocalShadowPhase()
				const localShadowTurnSeq =
					localShadowPhase !== undefined ? this.getLocalShadowTurnSeqForPhase(localShadowPhase) : undefined
				const shadowForBinding = this.getLocalShadowProjection()
				const publicationShadowBinding: "MISSING" | "UNBOUND" = shadowForBinding === undefined ? "MISSING" : "UNBOUND"
				captureTaskHeaderSelectorInput({
					stateVersion: snapshot.stateVersion,
					publicationShadowBinding,
					canonicalShadowPhase: localShadowPhase,
					localShadowTurnSeq,
					currentLegacyPhase: this.turnStateTracker.currentPhase,
					seq: this.turnStateTracker.get().seq,
					selectedPhase: snapshot.taskHeaderPresentation?.phase ?? this.turnStateTracker.currentPhase,
					selectedSource: snapshot.taskHeaderPresentation?.source ?? "legacy",
				})
			}
			// ACT-CLINEMM-TASK-INTERACTION-OWNERSHIP-PROJECTION01-LIVE-CAPTURE01-CORRECTION02:
			// Synchronized host-ownership capture at the SAME `stateVersion` +
			// `_ptadPushId` + `taskId` + `epoch` identity as the PTAD snapshot
			// above. SYNCHRONOUS end-to-end (no `await` boundary between
			// identity stamp and host-facts read).
			// No-op when the diagnostic is disabled. Read-only: no
			// mutation, no message/wire field, no state-post event. The
			// captured snapshot lives in the diagnostic ring buffer only.
			captureHostOwnershipFactsAtStatePost(
				snapshot.stateVersion,
				ptadPushId,
				snapshot.currentTaskItem?.id,
				snapshot.epoch,
				this.sessions.getActiveSession(),
			)
			return snapshot
		} catch (error) {
			Logger.error("[SdkController] Failed to get state for webview:", error)
			throw error
		}
	}

	// ---- Terminal settings ----

	/**
	 * Apply the user's terminal settings from StateManager to a terminal manager.
	 * Called once when the lazy terminal manager is first created, and can be
	 * called again when settings change at runtime.
	 */
	applyTerminalSettings(terminalManager: VscodeTerminalManager): void {
		const shellIntegrationTimeout = this.stateManager.getGlobalSettingsKey("shellIntegrationTimeout")
		if (shellIntegrationTimeout !== undefined) {
			terminalManager.setShellIntegrationTimeout(Number(shellIntegrationTimeout))
		}

		const terminalReuseEnabled = this.stateManager.getGlobalStateKey("terminalReuseEnabled")
		if (terminalReuseEnabled !== undefined) {
			terminalManager.setTerminalReuseEnabled(!!terminalReuseEnabled)
		}

		const defaultTerminalProfile = this.stateManager.getGlobalSettingsKey("defaultTerminalProfile")
		if (defaultTerminalProfile !== undefined && defaultTerminalProfile !== "") {
			terminalManager.setDefaultTerminalProfile(String(defaultTerminalProfile))
		}

		Logger.log(
			`[SdkController] Applied terminal settings: profile=${defaultTerminalProfile ?? "default"}, ` +
				`timeout=${shellIntegrationTimeout ?? 4000}, reuse=${terminalReuseEnabled ?? true}`,
		)
	}

	/**
	 * Get the terminal manager instance (if created).
	 * Used by updateSettings handlers to apply runtime changes.
	 */
	get terminalManager(): VscodeTerminalManager | undefined {
		return this._terminalManager
	}

	// ---- Workspace (kept from classic) ----

	private _workspaceManager?: WorkspaceRootManager
	private _workspaceManagerPathsKey?: string

	async ensureWorkspaceManager(): Promise<WorkspaceRootManager | undefined> {
		try {
			const { paths } = await HostProvider.workspace.getWorkspacePaths({})
			// When no workspace folder is open, fall back to the active session's
			// working directory (if known) or the shared chat workspace, the same
			// root getWorkspaceRoot() gives sessions. The legacy Controller always
			// seeded its manager with a fallback root (setupWorkspaceManager →
			// getCwd(getDesktopDir())), so @-mention file search kept working in
			// an empty window; returning undefined here instead made searchFiles
			// emit task.mention_failed (workspace_unavailable) with zero results.
			const validPaths = resolveWorkspaceManagerPaths(
				paths,
				this.lastKnownWorkspaceRoot ?? (await this.getNoWorkspaceFallback()),
			)
			if (validPaths.length === 0) {
				return undefined
			}
			// Rebuild only when the set of workspace folders changes
			const pathsKey = JSON.stringify(validPaths)
			if (!this._workspaceManager || this._workspaceManagerPathsKey !== pathsKey) {
				this._workspaceManager = await WorkspaceRootManager.fromPaths(validPaths)
				this._workspaceManagerPathsKey = pathsKey
			}
			return this._workspaceManager
		} catch (error) {
			Logger.warn("[SdkController] Failed to build workspace manager:", error)
			return undefined
		}
	}

	/**
	 * ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	 * (thirty-third-pass, attempt 2) — lazy accessor for the
	 * W-carrier trace context. Used by the ClineMM-private
	 * diagnostic bridge as the `getTraceContext` callback.
	 * The bridge consults the frozen `isWCarrierTraceEnabled`
	 * seam and only calls this when the diagnostic is ON.
	 * Returns `undefined` when storage is not yet initialized
	 * (no JSONL target).
	 *
	 * Pure side-channel: no runtime state is read or mutated.
	 */
	private getWCarrierTraceContext(): WCarrierTraceContext | undefined {
		if (typeof this.context.globalStorageUri?.fsPath !== "string") {
			return undefined
		}
		return {
			workspaceState: this.context.workspaceState,
			globalStorageUri: this.context.globalStorageUri,
			subscriptions: this.context.subscriptions,
		}
	}
}
