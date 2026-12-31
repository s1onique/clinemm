// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below

import assert from "node:assert"
import { disableCurrentDirectoryExecutableSearch } from "@cline/shared"
import {
	isBcbObservationUnavailableCaptureEnabled as _isBcbObservationUnavailableCaptureEnabledForDump,
	getBcbObservationUnavailableCaptureRecords,
	isBcbObservationUnavailableCaptureEnabled,
} from "@shared/bcb-observation-unavailable-capture"
import { isCompletionIncidentFlightRecorderEnabled } from "@shared/completion-incident-flight-recorder"
import { isHostOwnershipDiagnosticEnabled } from "@shared/host-ownership-diagnostic"
import {
	getPostTerminalAuthorityDiagnosticRecords,
	isPostTerminalAuthorityDiagnosticEnabled,
} from "@shared/post-terminal-authority-diagnostic"
import { isTurnStateWriterProvenanceDiagnosticEnabled } from "@shared/turn-state-writer-provenance"
import * as vscode from "vscode"
import { openDiagnosticsQuickPick } from "@/hosts/vscode/diagnostics-quick-pick"
import { runOperatorIncidentAnalysis } from "@/hosts/vscode/incident-profiler-operator-action"
import {
	buildBuildRuntimeIdentity,
	readBuildProvenance,
	readInstalledPackageVersion,
	readOnDiskBundleSha256,
} from "@/sdk/automatic-incident-build-identity"
// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01): the
// automatic incident capture, its durable persistence, its exact
// build/runtime identity, and the one-click local export.
import {
	adoptPersistedIncident,
	getAutomaticIncidentExtensionHostInstanceId,
	getAutomaticIncidents,
	setAutomaticIncidentDurabilityHook,
	setAutomaticIncidentExtensionHostInstanceId,
} from "@/sdk/automatic-incident-capture"
import {
	deleteAllRetainedIncidents,
	readUserDetailedDiagnosticsOptIn,
	writeUserDetailedDiagnosticsOptIn,
} from "@/sdk/automatic-incident-consent"
import { runAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { persistAutomaticIncident, restoreAutomaticIncidents } from "@/sdk/automatic-incident-persistence"
import { isBackgroundJobLivenessAuthorityCaptureEnabled } from "@/sdk/background-job-liveness-authority"
import { dumpExtensionSideBackgroundJobLivenessAuthorityDiagnostic } from "@/sdk/background-job-liveness-authority-runtime"
import { setBackgroundNotifyAuthorityElmProductionKernelPath } from "@/sdk/background-notify-authority-elm"
import { isBackgroundOwnerCorrelationCaptureEnabled } from "@/sdk/background-owner-correlation"
import { dumpExtensionSideBackgroundOwnerCorrelationDiagnostic } from "@/sdk/background-owner-correlation-runtime"
import {
	dumpExtensionSideBcbObservationUnavailableCapture,
	toggleBcbObservationUnavailableCaptureWorkspaceEnabled,
} from "@/sdk/bcb-observation-unavailable-capture-runtime"
import { initializeBuildDisplayIdentity } from "@/sdk/build-display-identity"
import { isCancelLivenessDiagnosticEnabled } from "@/sdk/cancel-liveness-diagnostic"
import { dumpExtensionSideCancelLivenessDiagnostic } from "@/sdk/cancel-liveness-diagnostic-runtime"
import { dumpExtensionSideElmAuthorityCounters } from "@/sdk/completion-authority-elm-authority-runtime-host"
import { setCompletionContinuationControlElmProductionKernelPath } from "@/sdk/completion-continuation-control-elm"
import { dumpExtensionSideCompletionContinuationDeliveryCounters } from "@/sdk/completion-continuation-delivery-runtime-host"
import { dumpExtensionSideCompletionContinuationUpstreamCounters } from "@/sdk/completion-continuation-upstream-runtime-host"
import { dumpCompletionIncidentBundle, resolveSourceCommitForIncidentBundle } from "@/sdk/completion-incident-bundle-runtime"
import {
	checkpointCompletionIncidentCapsules,
	restoreCompletionIncidentCapsules,
} from "@/sdk/completion-incident-checkpoint-runtime"
import { isContinuationCardinalityAuthorityCaptureEnabled } from "@/sdk/continuation-cardinality-authority"
import { dumpExtensionSideContinuationCardinalityAuthorityDiagnostic } from "@/sdk/continuation-cardinality-authority-runtime"
import { setDeferredCompletionBarrierElmProductionKernelPath } from "@/sdk/deferred-completion-barrier-elm"
import { recordManualCaptureOutcome, registerDiagnosticArmingProbes } from "@/sdk/diagnostic-status"
import {
	applyAutomaticIncidentCaptureDiagnosticProfile,
	applyBackgroundJobLivenessAuthorityDiagnosticProfile,
	applyBackgroundOwnerCorrelationDiagnosticProfile,
	applyBcbObservationUnavailableDiagnosticProfile,
	applyCancelLivenessDiagnosticProfile,
	applyCompletionContinuationDeliveryDiagnosticProfile,
	applyCompletionContinuationUpstreamDiagnosticProfile,
	applyCompletionIncidentFlightRecorderDiagnosticProfile,
	applyContinuationCardinalityAuthorityDiagnosticProfile,
	applyExtensionHostAllocationProfilerProfile,
	applyExtensionHostCpuProfilerProfile,
	applyExtensionHostHotloopDiagnosticProfile,
	applyExtensionHostTerminationAuthorityProfile,
	applyMycEvaluationCaptureProfile,
	applyMycPrimeLiveDiagDiagnosticProfile,
	applyProviderRequestCaptureDiagnosticProfile,
	applyReconciliationDiagnosticCaptureProfile,
	// ACT-CLINEMM-ROUND-C-DOGFOOD-TRACE01: the Round C latency-trace
	// activation helper (dogfood-only).
	applyRoundcLatencyTraceDiagnosticProfile,
	applyTaskHeaderSelectorInputCaptureDiagnosticProfile,
	applyTurnStateWriterProvenanceDiagnosticProfile,
	applyWCarrierTraceDiagnosticProfile,
	initializeElmAuthorityRuntime,
} from "@/sdk/dogfood-diagnostic-profile"
import { applyDogfoodFeatureActivationProfile } from "@/sdk/dogfood-feature-activation"
import { configureDogfoodCaptureStorage } from "@/sdk/dogfood-runtime-capture-path"
import { isDogfoodRuntime } from "@/sdk/dogfood-runtime-profile"
import { getAllocationProfilerState } from "@/sdk/extension-host-allocation-profiler"
import { installExtensionHostAllocationProfilerRuntime } from "@/sdk/extension-host-allocation-profiler-runtime"
import { getCpuProfilerState } from "@/sdk/extension-host-cpu-profiler"
import { installExtensionHostCpuProfilerRuntime } from "@/sdk/extension-host-cpu-profiler-runtime"
import { isExtensionHostHotloopDiagnosticEnabled } from "@/sdk/extension-host-hotloop-diagnostic"
import { dumpExtensionSideExtensionHostHotloopDiagnostic } from "@/sdk/extension-host-hotloop-diagnostic-runtime"
import { getTerminationAuthorityState } from "@/sdk/extension-host-termination-authority"
import { installExtensionHostTerminationAuthorityRuntime } from "@/sdk/extension-host-termination-authority-runtime"
import {
	HEP_COMPACTION_SHADOW_ENV_VAR,
	resolveInstalledHepCompactionShadowAssets,
	setHepCompactionShadowAssets,
} from "@/sdk/hep-compaction-shadow"
import {
	HEP_TWL_ALLOCATION_SHADOW_ENV_VAR,
	resolveInstalledHepTwlAllocationShadowAssets,
	setHepTwlAllocationShadowAssets,
} from "@/sdk/hep-twl-allocation-shadow"
import {
	dumpExtensionSideHostOwnershipDiagnostic,
	toggleHostOwnershipDiagnosticWorkspaceEnabled,
} from "@/sdk/host-ownership-diagnostic-runtime"
import { setLearnDecisionElmProductionKernelPath } from "@/sdk/learn-decision-authority-elm"
import { dumpExtensionSideLifecycleClearSnapshot } from "@/sdk/lifecycle-clear-recorder-runtime-host"
import { adoptManualIncident, captureManualIncident } from "@/sdk/manual-incident-capture"
import {
	dumpModelBehaviorTrace,
	// ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the abnormal-terminal
	// snapshot export. It rides on the EXISTING dump command — there is no
	// new command and no new public API.
	dumpSdkAbortCauseSnapshots,
	installModelBehaviorWireReasoningObserver,
	isModelBehaviorTraceEnabled,
	syncModelBehaviorTraceEnabled,
	toggleModelBehaviorTraceWorkspaceEnabled,
} from "@/sdk/model-behavior-trace-runtime"
import { installMycEvaluationCaptureRuntime } from "@/sdk/myc-evaluation-capture-runtime"
import { installMycPrimeLiveDiagReadoutRuntime } from "@/sdk/myc-prime-live-diag-runtime"
import { dumpExtensionSideMycPrimeLiveDiag } from "@/sdk/myc-prime-live-diag-runtime-host"
import { setPauseAuthorityKernelPath } from "@/sdk/pause-authority-elm"
import {
	dumpExtensionSidePostTerminalAuthorityDiagnostic,
	togglePostTerminalAuthorityDiagnosticWorkspaceEnabled,
} from "@/sdk/post-terminal-authority-diagnostic-runtime"
import { setPromptWorkScopeAdmissionKernelPath } from "@/sdk/prompt-work-scope-admission"
// ACT-CLINEMM-ROUND-C-DOGFOOD-TRACE01: the Round C latency-trace dump
// adapter. It serializes the bounded, session-correlated trace to
// <globalStorageUri>/roundc-latency-trace.json.
import { dumpRoundcLatencyTrace, isRoundcLatencyTraceEnabled } from "@/sdk/roundc-latency-trace-runtime"
import { setTaskHeaderElmProductionKernelPath } from "@/sdk/task-header-elm-shadow"
import { isTaskHeaderSelectorInputCaptureEnabled } from "@/sdk/task-header-selector-input-capture"
import {
	clearExtensionSideTaskHeaderSelectorInputDiagnostic,
	dumpExtensionSideTaskHeaderSelectorInputDiagnostic,
} from "@/sdk/task-header-selector-input-capture-runtime"
import { setTaskWorkLedgerProductionKernelPath } from "@/sdk/task-work-ledger/kernel-path"
import {
	authorizeOperatorObligationDisposition,
	listOperatorDispositionCandidates,
} from "@/sdk/task-work-ledger/operator-disposition-ingress"
import {
	runAuthorizeTaskEvidenceViewControl,
	runRevokeTaskEvidenceViewControl,
	type TaskEvidenceViewOperatorPort,
} from "@/sdk/task-work-ledger/task-evidence-operator-surface"
import {
	dumpExtensionSideTurnStateWriterProvenanceDiagnostic,
	toggleTurnStateWriterProvenanceDiagnosticWorkspaceEnabled,
} from "@/sdk/turn-state-writer-provenance-runtime"
import { emitCaptureAttach } from "@/sdk/v2-capture"
import { dumpExtensionSideWCarrierTraceDiagnostic, getWCarrierTraceRecords } from "@/sdk/w-carrier-trace-runtime"
import { Logger } from "@/shared/services/Logger"
import { sendAccountButtonClickedEvent } from "./core/controller/ui/subscribeToAccountButtonClicked"
import { sendChatButtonClickedEvent } from "./core/controller/ui/subscribeToChatButtonClicked"
import { sendHistoryButtonClickedEvent } from "./core/controller/ui/subscribeToHistoryButtonClicked"
import { sendMarketplaceButtonClickedEvent } from "./core/controller/ui/subscribeToMarketplaceButtonClicked"
import { sendMcpButtonClickedEvent } from "./core/controller/ui/subscribeToMcpButtonClicked"
import { sendSettingsButtonClickedEvent } from "./core/controller/ui/subscribeToSettingsButtonClicked"
import { sendWorktreesButtonClickedEvent } from "./core/controller/ui/subscribeToWorktreesButtonClicked"
import { WebviewProvider } from "./core/webview"
import { createClineAPI } from "./exports"
import "./utils/path" // necessary to have access to String.prototype.toPosix
import path from "node:path"
import type { ExtensionContext } from "vscode"
import { HostProvider } from "@/hosts/host-provider"
import { vscodeHostBridgeClient } from "@/hosts/vscode/hostbridge/client/host-grpc-client"
import { createStorageContext } from "@/shared/storage/storage-context"
import { readTextFromClipboard, writeTextToClipboard } from "@/utils/env"
import { initialize, tearDown } from "./common"
import { addToCline } from "./core/controller/commands/addToCline"
import { explainWithCline } from "./core/controller/commands/explainWithCline"
import { fixWithCline } from "./core/controller/commands/fixWithCline"
import { improveWithCline } from "./core/controller/commands/improveWithCline"
import { sendAddToInputEvent } from "./core/controller/ui/subscribeToAddToInput"
import { sendShowWebviewEvent } from "./core/controller/ui/subscribeToShowWebview"
import { HookDiscoveryCache } from "./core/hooks/HookDiscoveryCache"
import { migrateOpenAiCompatibleBaseUrlToV1 } from "./core/storage/openai-base-url-migration"
import {
	cleanupMcpMarketplaceCatalogFromGlobalState,
	cleanupOldApiKey,
	migrateCustomInstructionsToGlobalRules,
	migrateTaskHistoryToFile,
	migrateWelcomeViewCompleted,
	migrateWorkspaceToGlobalStorage,
} from "./core/storage/state-migrations"
import { workspaceResolver } from "./core/workspace"
import { findMatchingNotebookCell, getContextForCommand, showWebview } from "./hosts/vscode/commandUtils"
import { abortCommitGeneration, generateCommitMsg } from "./hosts/vscode/commit-message-generator"
import { registerClineOutputChannel } from "./hosts/vscode/hostbridge/env/debugLog"
import {
	disposeVscodeCommentReviewController,
	getVscodeCommentReviewController,
} from "./hosts/vscode/review/VscodeCommentReviewController"
import { DIFF_VIEW_URI_SCHEME, diffContentProvider } from "./hosts/vscode/VscodeDiffContentProvider"
import { EDIT_PREVIEW_URI_SCHEME, editPreviewContentProvider, VscodeEditPreview } from "./hosts/vscode/VscodeEditPreview"
import { VscodeWebviewProvider } from "./hosts/vscode/VscodeWebviewProvider"
import { exportVSCodeStorageToSharedFiles } from "./hosts/vscode/vscode-to-file-migration"
import { ExtensionRegistryInfo } from "./registry"
import { AuthService, LogoutReason } from "./sdk/auth-service"
import { telemetryService } from "./services/telemetry"
import type { RolloutBundleActivation } from "./services/telemetry/rollout-metadata"
import { LG_TASK_URI_PATH, SharedUriHandler, TASK_URI_PATH } from "./services/uri/SharedUriHandler"
import { ShowMessageType } from "./shared/proto/host/window"
import { fileExistsAtPath } from "./utils/fs"

export async function reportRolloutActivation(input: RolloutBundleActivation): Promise<void> {
	await telemetryService.captureRolloutBundleActivated(input)
}

// This method is called when the VS Code extension is activated.
// NOTE: This is VS Code specific - services that should be registered
// for all-platform should be registered in common.ts.
/**
 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
 * The extension context retained for the extension-host SHUTDOWN
 * checkpoint. The `deactivate` hook has no context parameter, so the
 * context captured at activation is used to persist the completion
 * incident capsules on shutdown.
 *
 * The checkpoint is FIRE-AND-FORGET: `deactivate` never awaits it in
 * a way that could block the host, and a failure is counted and
 * reported rather than thrown.
 */
let completionIncidentCheckpointContext: { globalStorageUri: { fsPath: string } } | undefined

/**
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
 * Resolve the ACTIVE task id through the HOST's authority.
 *
 * The webview never supplies the incident identity and never supplies
 * a filesystem path: the host resolves the active task from the
 * WebviewProvider's controller.
 */
async function resolveActiveTaskIdForIncidentExport(): Promise<string | undefined> {
	try {
		const { WebviewProvider } = await import("./core/webview")
		const controller = WebviewProvider.getInstance()?.controller
		return controller?.task?.taskId
	} catch {
		return undefined
	}
}

/**
 * ACT-CLINEMM-AA-03-C1 (W1/R1) — THE VS CODE BINDING OF THE OPERATOR CONTROL PORT.
 *
 * This is a PRESENTATION port only: it renders the closed view vocabulary as a
 * quick pick and asks for a deliberate modal confirmation naming the exact task
 * and view. It decides nothing — the authority decision belongs to the trusted
 * ingress (`authorizeTaskEvidenceView`), the host grant registry and the
 * disclosure boundary in the `inspect_task_evidence` tool.
 *
 * The active task id is resolved by the HOST (`resolveActiveTaskIdForIncidentExport`)
 * and is never supplied by the model, the webview or chat text.
 */
function createTaskEvidenceViewOperatorPort(activeTaskId: string | undefined): TaskEvidenceViewOperatorPort {
	return {
		selectView: async (candidates) => {
			const chosen = await vscode.window.showQuickPick(
				candidates.map((view) => ({ label: view, picked: false })),
				{
					title: `ClineMM: authorize which read-only evidence view of task ${activeTaskId ?? "(no active task)"}?`,
					placeHolder:
						"One admitted view of THIS task only — no files, no paths, no other task, no write or execution authority",
					canPickMany: false,
				},
			)
			return chosen === undefined ? undefined : candidates.find((view) => view === chosen.label)
		},
		confirmGrant: async (request) => {
			const confirmed = await vscode.window.showWarningMessage(
				`ClineMM: authorize model READ-ONLY inspection of the "${request.view}" evidence view for task ${request.taskId}?`,
				{
					modal: true,
					detail:
						"This records a standing grant scoped to THIS task and THIS ONE view. While the capability is enabled " +
						"and the grant stands, the model may read the allowlisted summary of that one view. It grants no write, " +
						"approval, execution or settlement authority, no path or file access and no other task or view. " +
						"Revoke it at any time with the ClineMM revoke command.",
				},
				"Authorize read-only view",
			)
			return confirmed === "Authorize read-only view"
		},
		confirmRevoke: async (request) => {
			const confirmed = await vscode.window.showWarningMessage(
				`ClineMM: revoke the "${request.view}" evidence-view grant for task ${request.taskId}?`,
				{
					modal: true,
					detail: "Further model inspections of that view are refused once the grant is revoked.",
				},
				"Revoke grant",
			)
			return confirmed === "Revoke grant"
		},
		notify: (message) => {
			void vscode.window.showInformationMessage(message)
		},
	}
}

/**
 * ACT-CLINEMM-TEL-04 (W1): resolve the LIVE execution identity through
 * the HOST's authority.
 *
 * The manual capture may only bind an execution the host actually
 * holds. When no session is live the resolver returns `undefined` and
 * the capture correctly falls back to the retained historical
 * evidence — it never invents an execution.
 */
async function resolveLiveExecutionIdentityForIncidentExport(): Promise<
	| {
			readonly taskId: string | undefined
			readonly sessionId: string | undefined
			readonly epoch: number | undefined
			readonly coordinatorInstanceId: string | undefined
			readonly extensionHostInstanceId: string | undefined
	  }
	| undefined
> {
	try {
		const { WebviewProvider } = await import("./core/webview")
		return WebviewProvider.getInstance()?.controller?.getLiveExecutionIdentity()
	} catch {
		return undefined
	}
}

/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3)
 * — SUBJECT-IDENTITY AMENDMENT.
 *
 * THE CAPTURE-TIME DECISION SNAPSHOT READER.
 *
 * It reaches the REQUESTED session's runtime through the controller's own
 * host seam, so a MANUAL incident captured while the task is still
 * EXECUTING carries the ACTUAL CURRENTLY RETAINED DEC-01 decision history
 * and accounting OF THAT SESSION.
 *
 * It returns `undefined` when the requested session cannot reach a live
 * runtime — it is not the active session, it has no live `AgentRuntime`,
 * or the host cannot surface it. The capture then records an EXPLICIT
 * runtime unavailability. The currently active session's snapshot is NEVER
 * substituted for the subject's own.
 */
function readExecutionStagnationDecisionSnapshotForIncidentExport(
	sessionId: string | undefined,
): import("@cline/shared").ExecutionStagnationDecisionSnapshot | undefined {
	try {
		const { WebviewProvider } = require("./core/webview") as typeof import("./core/webview")
		return WebviewProvider.getInstance()?.controller?.getExecutionStagnationDecisionSnapshot(sessionId)
	} catch {
		return undefined
	}
}

/**
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
 * Resolve the EXACT build and runtime identity of the running code.
 *
 * The provenance artifact is generated by the packaging pipeline from
 * the committed source. When it is absent, the identity is reported
 * as `UNOBSERVED` — it is NEVER promoted to `VERIFIED`.
 */
async function resolveBuildIdentityForIncidentExport(extensionPath: string | undefined) {
	const provenance = extensionPath ? await readBuildProvenance(extensionPath) : undefined
	const onDiskBundleSha256 = extensionPath ? await readOnDiskBundleSha256(extensionPath) : undefined
	const installedPackageVersion = extensionPath ? await readInstalledPackageVersion(extensionPath) : undefined
	return buildBuildRuntimeIdentity({
		provenance,
		installedPackageVersion,
		runtime: {
			runtimeInstanceId: getAutomaticIncidentExtensionHostInstanceId(),
			extensionVersion: ExtensionRegistryInfo.version,
			hostPlatform: process.platform,
			hostArchitecture: process.arch,
			onDiskBundleSha256,
		},
	})
}

/**
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
 * Persist every retained incident.
 *
 * The write is FIRE-AND-FORGET: a slow or failing disk can NEVER
 * block task execution. A failure is counted and reported rather than
 * thrown.
 */
function persistRetainedAutomaticIncidents(context: { globalStorageUri: { fsPath: string } }): void {
	for (const incident of getAutomaticIncidents()) {
		void persistAutomaticIncident(context, incident).catch(() => {
			// The runtime already records the failure; persistence
			// MUST NOT affect the task path.
		})
	}
}

export async function activate(context: vscode.ExtensionContext) {
	const activationStartTime = performance.now()

	// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01: resolve the installed
	// build identity ONCE per activation from the packaged build-provenance
	// artifact. The promise is cached so repeated state publications await ONE
	// resolution (no per-render file reads, Git processes or bundle hashing).
	void initializeBuildDisplayIdentity(context.extensionPath)

	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W5.2):
	// publish the arming probes of the OPTIONAL collectors.
	//
	// The probes are registered HERE, at the extension host, because the
	// host already owns the collector imports. The status module stays
	// dependency-free, so the state path never pulls a collector's
	// dependencies (including `@cline/core`) into the module graph it
	// observes on every state post.
	registerDiagnosticArmingProbes([
		{ sourceId: "completion_incident_flight_recorder", isArmed: isCompletionIncidentFlightRecorderEnabled },
		{ sourceId: "turn_state_writer_provenance", isArmed: isTurnStateWriterProvenanceDiagnosticEnabled },
		{ sourceId: "bcb_observation_unavailable_capture", isArmed: isBcbObservationUnavailableCaptureEnabled },
		{ sourceId: "continuation_cardinality_authority", isArmed: isContinuationCardinalityAuthorityCaptureEnabled },
		{ sourceId: "task_header_selector_input", isArmed: isTaskHeaderSelectorInputCaptureEnabled },
		{ sourceId: "model_behavior_trace", isArmed: isModelBehaviorTraceEnabled },
		{ sourceId: "roundc_latency_trace", isArmed: isRoundcLatencyTraceEnabled },
		{ sourceId: "host_ownership_diagnostic", isArmed: isHostOwnershipDiagnosticEnabled },
		{ sourceId: "post_terminal_authority_diagnostic", isArmed: () => isPostTerminalAuthorityDiagnosticEnabled("extension") },
		{ sourceId: "background_job_liveness_authority", isArmed: isBackgroundJobLivenessAuthorityCaptureEnabled },
		{ sourceId: "background_owner_correlation", isArmed: isBackgroundOwnerCorrelationCaptureEnabled },
		{ sourceId: "cancel_liveness_diagnostic", isArmed: isCancelLivenessDiagnosticEnabled },
		{ sourceId: "extension_host_hotloop_diagnostic", isArmed: isExtensionHostHotloopDiagnosticEnabled },
	])

	// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01
	// (CORRECTION02): bind the extension-owned storage root for the
	// dogfood auto capture sink BEFORE any capture-path query runs.
	// `globalStorageUri.fsPath` is the canonical, platform-managed
	// writable location for extension-owned diagnostic files. The
	// prior implementation rooted the auto sink in
	// `<~/.cline>/data/runtime-diag/`, which proved untrustworthy
	// under the dogfood launcher (mkdirSync returned EPERM on a
	// sealed user-data tree); see CORRECTION02 live investigation.
	// The low-level capture modules consume only an opaque path,
	// never the `vscode` API, so `vscode` is not imported into the
	// SDK capture code.
	configureDogfoodCaptureStorage(context.globalStorageUri.fsPath)

	// ACT-MYC-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE01: arm the MYC
	// prime live diagnostic (M knob) at the EARLIEST initialization
	// seam, BEFORE SdkController construction. Mirrors the BJLA /
	// BOCOR / CCARD pattern: dogfood default ON, public default
	// OFF, explicit operator override always wins. The helper sets
	// the module-level boolean in `./myc-prime-live-diag.ts` ONCE,
	// so the recorder hot path reads a single boolean — no per-call
	// `process.env` lookup. Explicit `CLINEMM_MYC_PRIME_DIAG=0`
	// overrides the dogfood auto-on default down. Explicit
	// `CLINEMM_MYC_PRIME_DIAG=1` honors the legacy operator opt-in
	// in either profile (but is ignored in public unless the
	// profile default is also enabled, per the §18 invariant — see
	// `resolveEffectiveMycPrimeLiveDiag`).
	applyMycPrimeLiveDiagDiagnosticProfile(isDogfoodRuntime(process.env), process.env)

	// ACT-MYC-CLINEMM-PRIME-LIVE-DIAG-READOUT01: bind the JSONL
	// readout sink (data-root resolver + append-only writer) at
	// the SAME EARLIEST initialization seam, AFTER the M knob is
	// armed. The sink remains a no-op while the diagnostic is OFF
	// (the in-module `appendReadoutLine` short-circuits on the
	// `isMycPrimeLiveDiagEnabled()` gate before doing any IO), so
	// the public path is bit-identical to the pre-ACT path. When
	// the diagnostic is ON in dogfood, every BIND / ENTER /
	// ACQUISITION / LOOKUP / INJECTION / CAPTURE event appends one
	// bounded JSON object to
	// `<dataRoot>/diagnostics/myc-prime-live-diag/events.jsonl`
	// (the data root is `resolveDataDirFromEnv()`). Mirrors the
	// `installExtensionHostTerminationAuthorityRuntime` activation
	// sibling. No new env flag; no gRPC; no Command Palette; no MCP
	// tool; no protocol change.
	installMycPrimeLiveDiagReadoutRuntime()

	// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: arm the
	// automatic myc evaluation capture (E knob) at the SAME EARLIEST
	// initialization seam, AFTER the M knob is armed. The EXISTING
	// ClineMM dogfood runtime profile is the SOLE activation
	// authority:
	//
	//     mycEvaluationCaptureEnabled = isDogfoodRuntime()
	//
	// There is NO new environment variable, NO new workspace setting,
	// NO additional runtime profile, and NO Command Palette
	// prerequisite. In public/release builds the capture is ALWAYS
	// OFF and the disabled path is a ZERO state-semantic delta (the
	// recorder short-circuits on the module boolean before any IO).
	//
	// When the capture is ON in dogfood, the recorder writes bounded
	// metadata only to
	// `<dataRoot>/diagnostics/myc-evaluation/<session-id>/` with
	// `events.jsonl`, `summary.json`, and `evaluation.md`. The bundle
	// is produced AUTOMATICALLY — no manual Dump, no session ids, no
	// timestamps to transcribe, no transcripts to copy.
	applyMycEvaluationCaptureProfile(isDogfoodRuntime(process.env))

	// Bind the evaluation capture filesystem seams (data-root
	// resolver + append-only JSONL writer + whole-file writer +
	// retention pruner) at the SAME seam, AFTER the E knob is armed.
	// Mirrors the `installMycPrimeLiveDiagReadoutRuntime` activation
	// sibling.
	installMycEvaluationCaptureRuntime()

	// ACT-MYC-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE01: arm the
	// provider-request AI-SDK prompt capture (R knob) at the SAME
	// EARLIEST initialization seam, BEFORE the first provider
	// request flows. Mirrors the BJLA / BOCOR / CCARD pattern with
	// a bounded env adapter (Option B — upstream provider capture
	// exposes ONLY env-backed configuration; ACT §32 forbids
	// modifying upstream). In dogfood, the helper writes
	//   CLINE_CAPTURE_PROVIDER_REQUEST=summary
	//   CLINE_CAPTURE_WIRE=false
	//   CLINE_CAPTURE_CLEANUP=on
	//   CLINE_DATA_DIR=<context.globalStorageUri.fsPath>
	// ONCE so the upstream fallback path resolver materializes
	// captures under `<dataDir>/provider-request-captures/`
	// (NEVER in the repository). Public installs are untouched
	// (capture remains off, no `CLINE_DATA_DIR` injection). Explicit
	// operator values for any of those env vars WIN — the adapter
	// only writes when the operator did NOT set the var.
	applyProviderRequestCaptureDiagnosticProfile(isDogfoodRuntime(process.env), process.env, context.globalStorageUri.fsPath)

	// ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01 — PROFILE DEFAULT.
	//
	// Make the PRIVATE compaction candidate capture ON BY DEFAULT in the
	// dogfood profile.
	//
	// The capture is gated by TWO independent conditions inside the SDK
	// (`isCompactionCandidateCaptureArmed()` in
	// `sdk/packages/core/src/runtime/observability/compaction-candidate-capture.ts`):
	//
	//   1. `CLINE_PRIVATE_COMPACTION_CANDIDATE_CAPTURE` === "1"  (exact), AND
	//   2. `CLINEMM_RUNTIME_PROFILE` === "dogfood"                 (exact).
	//
	// This block supplies condition (1) as the DOGFOOD PROFILE DEFAULT so the
	// operator no longer has to remember to export it before every launch.
	// Condition (2) is NEVER touched here: it is launcher-owned, exact-match
	// and fail-closed, so a PUBLIC install can never arm the capture no matter
	// how the environment is set. The public privacy gate is therefore
	// preserved intact.
	//
	// Precedence (frozen):
	//
	//   - UNSET   -> dogfood default ON, public OFF
	//   - "1"     -> ON in dogfood; STILL OFF in public (the SDK's own
	//                profile gate decides)
	//   - "0"     -> OFF everywhere (an explicit operator opt-out is NEVER
	//                overridden)
	//
	// The write is a ONE-TIME profile default, applied ONCE at the EARLIEST
	// initialization seam — BEFORE the first SDK session — so the capture is
	// armed for the very first compaction decision of the process.
	//
	// Privacy / fail-closed notes:
	//
	//   - The SDK's private storage resolver still FAILS CLOSED: without an
	//     explicit `CLINE_DATA_DIR` (or `CLINE_DIR`) there is no isolated
	//     storage root, so NOTHING is written. The provider-capture
	//     activation above already binds `CLINE_DATA_DIR` to
	//     `context.globalStorageUri.fsPath` in dogfood mode.
	//   - The capture store's retention cap (12 candidates), total byte
	//     budget (64 MiB) and restrictive POSIX permissions (0700 dir /
	//     0600 files) are UNCHANGED by this block.
	//   - The captured snapshots may contain prompts, tool results and
	//     credentials. They stay in the private store, OUTSIDE Git and
	//     OUTSIDE diagnostic exports.
	//
	// Idempotence: the block writes only when the operator left the var
	// UNSET, so repeated activation is a no-op.
	if (isDogfoodRuntime(process.env) && process.env.CLINE_PRIVATE_COMPACTION_CANDIDATE_CAPTURE === undefined) {
		process.env.CLINE_PRIVATE_COMPACTION_CANDIDATE_CAPTURE = "1"
	}

	// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-DIAGNOSABILITY01:
	// Arm the legacy TSWPD ring at the EARLIEST initialization seam,
	// BEFORE SdkController construction. The helper composes the
	// effective D knob (env > workspace toggle > dogfood default)
	// and flips the ring idempotently. Calling this here — at
	// extension activation, not at state publication — guarantees
	// the ring is armed BEFORE the first TurnState mutation so
	// the bounded buffer captures the writer identity from the
	// first observation. Verified by
	// `order_diagnostic_armed_before_first_writer.test.ts`.
	applyTurnStateWriterProvenanceDiagnosticProfile(process.env, isDogfoodRuntime(process.env), context)

	// ACT-CLINEMM-BCB-CAPTURE-ACTIVATION01: arm the BCB
	// observation-unavailable capture diagnostic at the SAME
	// EARLIEST initialization seam, BEFORE SdkController construction
	// (sibling to the TSWPD activation above; both are
	// workspace-state-aware). The helper composes the effective
	// capture state using the minimum necessary precedence (see
	// dogfood-diagnostic-profile.ts BCB section): the operator
	// toggle (`cline.debug.toggleBcbObservationUnavailableCapture`)
	// ALWAYS wins over the dogfood profile; the profile only fills
	// in the fresh-install `undefined` case so a `dogfood` install
	// is auto-enabled without operator action. The capture is at
	// the BCB decision boundary in
	// `sdk-session-event-coordinator.ts:3146-3194`, so running this
	// BEFORE SdkController construction guarantees the seam is
	// armed BEFORE the first
	// `SdkSessionEventCoordinator` BCB writer. The
	// `effectiveEnabled` post-call state is the single source of
	// truth for the on-host diagnostic status; the dump command
	// + Logger channel reflect that state without new public APIs.
	// Verified by
	// `bcb-observation-unavailable-dogfood-profile-activation.bcbcap01.test.ts`.
	const bcbObsCapActivation = applyBcbObservationUnavailableDiagnosticProfile(isDogfoodRuntime(process.env), context)
	Logger.log(
		`[BCBOBSCAP] profile activation: enabled=${bcbObsCapActivation.enabled} ` +
			`flipped=${bcbObsCapActivation.flipped} source=${bcbObsCapActivation.source}`,
	)

	// ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-TASKHEADER-CAPTURE01:
	// Arm the TaskHeader selector-input capture (THSICAP) at the SAME
	// EARLIEST initialization seam, BEFORE SdkController construction.
	// The helper composes the effective capture state (explicit env
	// override > dogfood profile default ON > public default OFF) and
	// flips the module seam idempotently. The capture is at the
	// publication seam (`SdkController.getStateToPostToWebview`), so
	// running this BEFORE SdkController construction guarantees the
	// seam is armed BEFORE the first publication. Verified by
	// `dogfood-diagnostic-profile-thsicap-activation.test.ts`.
	applyTaskHeaderSelectorInputCaptureDiagnosticProfile(process.env, isDogfoodRuntime(process.env))

	// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	// (twenty-seventh-pass): arm the W carrier trace (Q1..Q4) seam
	// at the SAME EARLIEST initialization seam, BEFORE SdkController
	// construction. The helper composes the effective trace state
	// (explicit env override `CLINEMM_W_TRACE` > dogfood profile
	// default ON > public default OFF) and flips the module seam
	// idempotently. Dogfood default ON means live qualification
	// does not require the operator to remember to set
	// `CLINEMM_W_TRACE=1`; explicit `=0` flips the auto-on default
	// off (preserved-over-override semantic). The trace is at
	// the carrier_observe + state_publish seams, so running this
	// BEFORE SdkController construction guarantees the seam is
	// armed BEFORE the first observer / producer call. See
	// `dogfood-diagnostic-profile-w-carrier-activation.test.ts`.
	applyWCarrierTraceDiagnosticProfile(process.env, isDogfoodRuntime(process.env))

	// ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01:
	// Resolve the EFFECTIVE model-behavior-trace state into the live
	// recorder. Precedence (frozen): explicit workspace override
	// (`modelBehaviorTraceEnabled`: true/false/undefined) > dogfood profile
	// default (ON) > public profile default (OFF).
	//
	// ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: the closed dogfood
	// runtime profile (`CLINEMM_RUNTIME_PROFILE=dogfood`) now starts with the
	// recorder ARMED, so the dogflight behavior is instrumented without any
	// extra launcher env var and without a manual toggle after every restart.
	// The public profile remains DEFAULT OFF.
	//
	// The implicit dogfood default is NOT written into workspace
	// persistence: the absence of an override must stay meaningful, so the
	// first live toggle in a dogfood session switches the recorder OFF.
	//
	// The recorder is consulted at observation time, so the toggle affects
	// already-running sessions for subsequent events without a reload.
	await syncModelBehaviorTraceEnabled(context, { isDogfood: isDogfoodRuntime(process.env) })

	// ACT-CLINEMM-MODEL-BEHAVIOR-WIRE-REASONING-TRACE01:
	// install the wire-reasoning observer that records the SERIALIZED
	// provider wire controls. It is installed UNCONDITIONALLY and
	// idempotently: the recorder itself decides whether the evidence is
	// retained, so the persisted trace toggle remains the ONLY thing that
	// arms evidence retention — and the observer must already be armed
	// before the first model request so the FIRST request's wire controls
	// are not missed. The observer never enables the full
	// provider-request capture and never writes a capture file.
	installModelBehaviorWireReasoningObserver()

	// ACT-CLINEMM-BACKGROUND-COMMAND-OWNER-CORRELATION-CAPTURE01:
	// arm the BOCOR (Background Owner Correlation) capture seam at
	// the SAME EARLIEST initialization seam, BEFORE SdkController
	// construction. The helper arms the module seam idempotently
	// based STRICTLY on the dogfood identity bit (CORRECTION01 -
	// no env var, no override matrix). The capture is at the Q5
	// done-without-completion decision boundary in
	// sdk-session-event-coordinator.ts, so running this BEFORE
	// SdkController construction guarantees the seam is armed
	// BEFORE the first composition-seam evaluation. See
	// `background-owner-correlation-dogfood-profile.test.ts`.
	applyBackgroundOwnerCorrelationDiagnosticProfile(isDogfoodRuntime(process.env))

	// ACT-CLINEMM-BACKGROUND-COMMAND-LIVENESS-AUTHORITY-SPLIT01:
	// arm the BJLA (Background Job Liveness Authority) capture
	// seam at the SAME EARLIEST initialization seam, BEFORE
	// SdkController construction. The helper arms the module seam
	// idempotently based STRICTLY on the dogfood identity bit
	// (mirrors BOCOR — no env var, no override matrix). The
	// capture is at the load-bearing CommandJob lifecycle seams
	// (manager construction, job active-insert / active-remove,
	// status lookup, cancel lookup, dispose, lifecycle publish,
	// background-state publish). Running this BEFORE SdkController
	// construction guarantees the seam is armed BEFORE the first
	// `new CommandJobManager({...})` inside `VscodeSessionHost.create`.
	applyBackgroundJobLivenessAuthorityDiagnosticProfile(isDogfoodRuntime(process.env))

	// ACT-CLINEMM-ROUND-C-DOGFOOD-TRACE01:
	// arm the Round C latency trace at the SAME EARLIEST initialization
	// seam, BEFORE SdkController construction. The helper arms the module
	// seam idempotently based STRICTLY on the dogfood identity bit
	// (mirrors BOCOR / BJLA — no env var, no override matrix, no new
	// workspace setting, no public configuration surface).
	//
	// The sink itself is installed LATER, at the REAL SDK runtime
	// construction seam (`VscodeSessionHost.prepareStartSessionInput`),
	// for the selected session only. Arming it HERE guarantees the seam
	// is armed BEFORE the first session is prepared.
	applyRoundcLatencyTraceDiagnosticProfile(isDogfoodRuntime(process.env))

	// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01:
	// arm the CCARD (Continuation Cardinality Authority) capture
	// seam at the SAME EARLIEST initialization seam, BEFORE
	// SdkController construction. The helper arms the module seam
	// idempotently based STRICTLY on the dogfood identity bit
	// (mirrors BJLA / BOCOR — no env var, no override matrix). The
	// capture is at the C1..C10 production seams capable of
	// starting another model turn. Running this BEFORE
	// SdkController construction guarantees the seam is armed
	// BEFORE the first CommandJobManager.finalize /
	// BackgroundNotifyCoordinator.consumeTerminal / etc.
	// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01:
	// Arm the completion-incident causal flight recorder at the SAME
	// EARLIEST initialization seam, BEFORE SdkController construction.
	// The helper flips the module seam idempotently based STRICTLY on
	// the dogfood profile: dogfood -> ON, public -> OFF. There is NO
	// env override and NO workspace toggle — the recorder is a
	// dogfood-only diagnostic whose evidence is exported by the
	// `cline.debug.dumpCompletionIncidentBundle` command.
	const completionIncidentActivation = applyCompletionIncidentFlightRecorderDiagnosticProfile(isDogfoodRuntime(process.env))
	Logger.log(
		`[CIFR] profile activation: enabled=${completionIncidentActivation.enabled} ` +
			`flipped=${completionIncidentActivation.flipped} source=${completionIncidentActivation.source}`,
	)
	// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01: restore the
	// capsules checkpointed by the previous session (task switch /
	// shutdown) so an anomalous capsule the operator was still
	// investigating survives the extension-host restart. The restore
	// is bounded by the recorder's own caps and NEVER throws.
	void restoreCompletionIncidentCapsules(context).then((restored) => {
		if (restored) {
			Logger.log("[CIFR] restored the completion-incident checkpoint")
		}
	})
	completionIncidentCheckpointContext = context

	// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
	// arm the AUTOMATIC INCIDENT CAPTURE seam and restore the
	// incidents the previous extension host persisted.
	//
	// The capture is ALWAYS armed: the ACT requires the PUBLIC build
	// to "automatically preserve a minimal local incident summary".
	// The DEPTH is what differs:
	//
	//   - PUBLIC (no dogfood, no opt-in) -> `minimal`: the causal
	//     identity, the stage/outcome verdicts, the blocking-set
	//     identity, the counters and the per-job coverage verdicts.
	//   - DEVELOPER (dogfood, or the user's explicit opt-in to
	//     detailed local diagnostics) -> `detailed`: additionally the
	//     per-key detail map and the reconciliation timeline.
	//
	// There is NO new env var and NO override matrix.
	//
	// The restore reads the incident-scoped artifacts so an incident
	// the user was still investigating survives the extension-host
	// restart. A corrupt artifact is reported honestly and skipped.
	const isDogfood = isDogfoodRuntime(process.env)
	setAutomaticIncidentExtensionHostInstanceId(`extension-host-${process.pid}-${Date.now().toString(36)}`)
	const userDetailedDiagnosticsOptIn = await readUserDetailedDiagnosticsOptIn(context)
	const automaticIncidentActivation = applyAutomaticIncidentCaptureDiagnosticProfile({
		isDogfood,
		userOptedIn: userDetailedDiagnosticsOptIn,
	})
	Logger.log(
		`[AICE01] automatic incident capture: enabled=${automaticIncidentActivation.enabled} ` +
			`mode=${automaticIncidentActivation.mode} flipped=${automaticIncidentActivation.flipped} ` +
			`source=${automaticIncidentActivation.source}`,
	)
	// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
	// (P1 — PUBLIC OPT-IN): the reconciliation diagnostic sink is armed
	// by the dogfood profile OR by the user's EXPLICIT opt-in to
	// detailed local diagnostics. The pre-correction call considered
	// only `isDogfood`, so a public user who opted in to the detailed
	// depth got an incident with an EMPTY reconciliation timeline —
	// the opt-in contradicted the advertised behaviour.
	applyReconciliationDiagnosticCaptureProfile(isDogfood, userDetailedDiagnosticsOptIn)
	// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
	// (P0-4 — DURABILITY): install the durability hook so EVERY
	// incident mutation — including the ASYNCHRONOUS reconciliation
	// join — is made durable at the boundary that observed it. The
	// pre-correction join updated only the in-memory incident, so a
	// reconciliation exhaustion that was the last relevant event
	// before an extension-host crash was LOST from the persisted
	// artifact (which is the export source).
	setAutomaticIncidentDurabilityHook((incident) => {
		void persistAutomaticIncident(context, incident)
			.then((result) => {
				if (!result.succeeded) {
					Logger.warn(
						`[AICE01] could not persist the incident ${incident.incidentId}: ${result.error ?? "unknown error"}`,
					)
				}
			})
			.catch((error) => {
				Logger.warn(
					`[AICE01] could not persist the incident ${incident.incidentId}: ${
						error instanceof Error ? error.message : String(error)
					}`,
				)
			})
	})
	void restoreAutomaticIncidents(context).then(({ incidents, corruptIncidentIds }) => {
		let manualCount = 0
		for (const incident of incidents) {
			// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02): a
			// MANUAL incident is restored into the MANUAL store. Its
			// identity is deliberately UNOBSERVED on the epoch and the
			// barrier, so two manual incidents for the same task would
			// COLLIDE in the automatic store's identity index.
			if (incident.trigger === "manual_operator_report") {
				adoptManualIncident(incident)
				manualCount += 1
				continue
			}
			adoptPersistedIncident(incident)
		}
		if (incidents.length > 0 || corruptIncidentIds.length > 0) {
			Logger.log(
				`[AICE01] restored ${incidents.length} retained incident(s) (${manualCount} manual); ${corruptIncidentIds.length} corrupt artifact(s) were skipped`,
			)
		}
	})

	applyContinuationCardinalityAuthorityDiagnosticProfile(isDogfoodRuntime(process.env))

	// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION02-DOGFOOD-DIAGNOSTIC-GATE-AND-ARTIFACT-BINDING:
	// arm the CCDCO (Completion Continuation DELivery Outcome)
	// counter seam at the SAME EARLIEST initialization seam,
	// BEFORE SdkController construction. The helper arms the
	// module seam idempotently based STRICTLY on the dogfood
	// identity bit (mirrors CCARD — no env var, no override
	// matrix). The diagnostic is default-OFF; in dogfood the
	// production callback body records the discriminated
	// first-divergence counters (CASE A..H from the LIVE
	// discriminator table §13). Outside dogfood the record
	// functions short-circuit, so the callback body is bit-identical
	// to the pre-instrumentation path. The dump command remains
	// unconditional (dump != enable, dump != clear). Running this
	// BEFORE SdkController construction guarantees the counter
	// seam is armed BEFORE the first
	// buildSdkControllerEnqueueCompletionContinuation invocation.
	applyCompletionContinuationDeliveryDiagnosticProfile(isDogfoodRuntime(process.env))

	// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
	// arm the CCUD (Completion Continuation Upstream Discriminator)
	// counter seam at the SAME EARLIEST initialization seam,
	// BEFORE SdkController construction. The helper arms the
	// module seam idempotently based STRICTLY on the dogfood
	// identity bit (mirrors CCDO / CCARD — no env var, no override
	// matrix). The diagnostic is default-OFF; in dogfood the
	// production coordinator records the discriminated
	// first-divergence counters (U0..U11 from the LIVE
	// discriminator table §16). Outside dogfood the record
	// functions short-circuit, so the coordinator's evaluation
	// order is bit-identical to the pre-instrumentation path
	// (§11 invariant — predicates are evaluated exactly once,
	// record*() runs AFTER the production const is known). The
	// dump command remains unconditional (dump != enable,
	// dump != clear). Running this BEFORE SdkController
	// construction guarantees the counter seam is armed BEFORE
	// the first SdkSessionEventCoordinator.notifyAgentTurnDone /
	// reevaluateDeferredCompletionBarrier /
	// enqueueCompletionContinuationIfHeld invocation.
	applyCompletionContinuationUpstreamDiagnosticProfile(isDogfoodRuntime(process.env))

	// ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-DEFAULT01-REMOVE-LEGACY-TS-AUTHORITY:
	// initialize the Elm authority runtime UNCONDITIONALLY at the
	// earliest initialization seam, BEFORE SdkController construction.
	// There is NO env gate, NO opt-in/opt-out, NO silent default-
	// Authorize fallback. The Elm kernel is the sole completion
	// authority. The legacy CLINEMM_COMPLETION_AUTHORITY_ELM and
	// CLINEMM_COMPLETION_AUTHORITY_ELM_SHADOW env vars have been
	// removed. If the canonical runtime asset is missing from the
	// VSIX, the activation helper emits a console.error and the
	// runtime refuses every completion commit (fail-closed).
	//
	// Kernel-path resolution (carried over from the predecessor ACT):
	// the kernel is NOT loaded from
	// `elm/completion-authority/vendor/completion-authority.js`
	// anymore — that source path is filtered out by the nested
	// `apps/vscode/elm/completion-authority/.gitignore` during
	// `vsce`'s discovery step. The dogfood VSIX builder
	// (scripts/build_dogfood_vsix_lib.py > stage_elm_kernel_runtime_asset)
	// copies the kernel into `runtime-assets/completion-authority.js`
	// inside the temporary worktree immediately before `vsce package`,
	// and the runtime loads it from there. The path is resolved from
	// `context.extensionUri.fsPath` (the authoritative installed
	// extension root, which is the directory containing
	// `dist/extension.js` AND `runtime-assets/completion-authority.js`
	// in the packaged VSIX).
	const elmAuthorityKernelPath = path.join(context.extensionUri.fsPath, "runtime-assets", "completion-authority.js")
	const elmAuthorityActivation = initializeElmAuthorityRuntime(elmAuthorityKernelPath)
	// ACT-CLINEMM-ELMIZE-P1-TASK-HEADER-ORCHESTRATION02-CORRECTION03-KERNEL-OFFLINE-DISCRIMINATOR:
	// Wire the TaskHeader Elm kernel path through the SAME production
	// resolver seam that the completion-authority kernel uses. The
	// packaged extension ships the kernel at
	// `runtime-assets/task-header-orchestration.js` (mirrors the
	// `stage_elm_kernel_runtime_asset` build-script contract); the
	// in-source-tree path
	// `apps/vscode/elm/task-header-orchestration/vendor/task-header-orchestration.js`
	// is filtered out by `apps/vscode/elm/task-header-orchestration/.gitignore`
	// and the `.vscodeignore` discovery interaction, so without
	// this wire the loader would resolve to a non-shipped path and
	// the runtime would report `kernel_offline` for every Facts
	// quadruple (the LIVE 512/512 failure this ACT repairs).
	//
	// Setting the resolver BEFORE the first
	// `pickTaskHeaderPresentationForPublication` call guarantees the
	// FIRST loader attempt reads from the staged runtime asset. The
	// diagnostic captures the exact stage so any future regression (a
	// missing staging, a wrong filename) surfaces as
	// `KERNEL_FILE_MISSING` / `KERNEL_READ_FAILED` instead of an
	// opaque `kernel_offline` counter.
	setTaskHeaderElmProductionKernelPath(path.join(context.extensionUri.fsPath, "runtime-assets", "task-header-orchestration.js"))

	// ACT-CLINEMM-ELMIZE-P1-COMPLETION-CONTINUATION-CONTROL-AUTHORITY02:
	// pin the production kernel path for the completion-continuation-control
	// Elm kernel. Mirrors the TaskHeader activation wiring above (same
	// `runtime-assets/` directory, same activation seam). The third row
	// of `_ELM_KERNELS` in `scripts/build_dogfood_vsix_lib.py` stages this
	// kernel into the VSIX alongside `completion-authority.js` and
	// `task-header-orchestration.js`.
	setCompletionContinuationControlElmProductionKernelPath(
		path.join(context.extensionUri.fsPath, "runtime-assets", "completion-continuation-control.js"),
	)

	// ACT-CLINEMM-ELM-SEAM04-BACKGROUND-NOTIFY-AUTHORITY-CUTOVER (C11):
	// pin the production kernel path for the background-notify-authority
	// Elm kernel. The fourth row of `_ELM_KERNELS` in
	// `scripts/build_dogfood_vsix_lib.py` stages this kernel into
	// the VSIX at `extension/runtime-assets/background-notify-authority.js`.
	// The pin is set BEFORE the first `BackgroundNotifyCoordinator.consumeTerminal`
	// call so the loader reads the staged runtime asset, not a
	// non-shipped source-tree path.
	setBackgroundNotifyAuthorityElmProductionKernelPath(
		path.join(context.extensionUri.fsPath, "runtime-assets", "background-notify-authority.js"),
	)
	// ACT-CLINEMM-ALM-03-C2 (W2b): pin the production kernel path for the
	// learn-decision-authority Elm kernel (the ALM-03 authoritative Learn
	// decision boundary). Mirrors the activation wiring of the other kernels:
	// the loader reads the staged runtime asset, not a non-shipped source-tree
	// path. Fail-closed: if the asset is absent the kernel reports `offline`
	// and the seam refuses non-interactively (never an approval card).
	setLearnDecisionElmProductionKernelPath(
		path.join(context.extensionUri.fsPath, "runtime-assets", "learn-decision-authority.js"),
	)
	// ACT-CLINEMM-ELM-SEAM08.2-E3.1-PRODUCTION-CUTOVER:
	// pin the production kernel path for the deferred-completion-
	// barrier Elm kernel. Mirrors the activation wiring of the
	// other four kernels (the 5th row of `_ELM_KERNELS` in
	// `scripts/build_dogfood_vsix_lib.py` stages this kernel
	// into the VSIX at
	// `extension/runtime-assets/deferred-completion-barrier.js`).
	// The pin is set BEFORE the first consult so the loader
	// reads the staged runtime asset, not a non-shipped
	// source-tree path.
	setDeferredCompletionBarrierElmProductionKernelPath(
		path.join(context.extensionUri.fsPath, "runtime-assets", "deferred-completion-barrier.js"),
	)
	// ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01: pin the production
	// kernel path for the prompt-work-scope-admission Elm kernel (the
	// deterministic Prompt Admission Gate consulted at fresh local task
	// ingress). The staged runtime asset is `runtime-assets/prompt-work-scope-admission.js`
	// (see `_ELM_KERNELS` in `scripts/build_dogfood_vsix_lib.py`).
	setPromptWorkScopeAdmissionKernelPath(
		path.join(context.extensionUri.fsPath, "runtime-assets", "prompt-work-scope-admission.js"),
	)
	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W6): wire the PACKAGED
	// compaction shadow assets from the INSTALLED extension.
	//
	// The paths are resolved from the installed extension's own asset
	// directory, so the extension never loads an evaluator, a policy or an
	// approval record from the workspace.
	//
	// When the packaged assets are absent, the resolver returns
	// `undefined`: HEP is then simply UNAVAILABLE, and ClineMM is
	// unaffected. Nothing is constructed and no evaluator child starts.
	setHepCompactionShadowAssets(resolveInstalledHepCompactionShadowAssets(context.extensionUri.fsPath))
	// ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W0): wire the PACKAGED TWL
	// ALLOCATION shadow's assets the same way.
	//
	// The packaged assets are resolved from the extension's OWN installed
	// asset directory, never from the workspace and never from a
	// checkout-relative path. When they are absent, the resolver returns
	// `undefined`: the shadow is then simply UNAVAILABLE, and the
	// production path is unaffected.
	setHepTwlAllocationShadowAssets(resolveInstalledHepTwlAllocationShadowAssets(context.extensionUri.fsPath))
	// ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W2): resolve the CENTRALIZED
	// feature-default registry ONCE, here, at extension activation.
	//
	// This is the seam that removes the per-launch environment-variable
	// friction: an ordinary dogfood launch
	// (`CLINEMM_RUNTIME_PROFILE=dogfood`) now arms the qualified
	// observational shadows WITHOUT the operator exporting
	// `CLINEMM_EXPERIMENTAL_HEP_SHADOW` or
	// `CLINEMM_EXPERIMENTAL_HEP_TWL_ALLOCATION_SHADOW`.
	//
	// The registry resolves the effective state from the TRUSTED profile
	// identity plus any EXPLICIT operator override — including an explicit
	// DISABLING, which still wins over the dogfood default.
	//
	// It runs HERE, before any session is created, so every session installs
	// its shadows from the SAME resolved decision.
	//
	// `process.env` is NEVER mutated: the decision is published into the
	// activation seam and read by the existing installation paths. No
	// environment variable is written to simulate activation.
	const dogfoodFeatureActivation = applyDogfoodFeatureActivationProfile(process.env)
	Logger.log(
		`[DOGFOOD-FEATURE-PROFILE] profile=${dogfoodFeatureActivation.profile} ` +
			`hepCompactionShadowArmed=${dogfoodFeatureActivation.hepCompactionShadowArmed} ` +
			`hepTwlAllocationShadowArmed=${dogfoodFeatureActivation.hepTwlAllocationShadowArmed} ` +
			`(operator overrides: ${HEP_COMPACTION_SHADOW_ENV_VAR}, ${HEP_TWL_ALLOCATION_SHADOW_ENV_VAR})`,
	)
	// ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01:
	// pin the production kernel path for the Task Work Ledger transition
	// kernel. Mirrors the activation wiring of the other kernels (the last
	// row of `_ELM_KERNELS` in `scripts/build_dogfood_vsix_lib.py` stages it
	// into the VSIX at `extension/runtime-assets/task-work-ledger.js`). The
	// pin is set BEFORE any ledger can be opened, so the loader reads the
	// staged runtime asset rather than a non-shipped source-tree path.
	// TWL itself stays OFF unless the operator opts in
	// (`CLINEMM_TASK_WORK_LEDGER`).
	setTaskWorkLedgerProductionKernelPath(path.join(context.extensionUri.fsPath, "runtime-assets", "task-work-ledger.js"))
	// ACT-CLINEMM-OPD-02:
	// pin the production kernel path for the pause-authority kernel — the SOLE
	// classification authority for the pause diagnosis published with every
	// committed `resumable` phase. Mirrors the activation wiring of the other
	// kernels (the last row of `_ELM_KERNELS` in
	// `scripts/build_dogfood_vsix_lib.py` stages it into the VSIX at
	// `extension/runtime-assets/pause-authority.js`). The pin is set BEFORE any
	// resumable phase can be committed, so the loader reads the staged runtime
	// asset rather than a non-shipped source-tree path. Without the pin the
	// bridge would fail closed to `kernel_execution_failure` for every pause.
	setPauseAuthorityKernelPath(path.join(context.extensionUri.fsPath, "runtime-assets", "pause-authority.js"))
	if (elmAuthorityActivation.enabled) {
		Logger.log(`[ELM-AUTHORITY] enabled=true kernelPath=${elmAuthorityActivation.kernelPath}`)
	} else {
		Logger.error(
			`[ELM-AUTHORITY] runtime asset missing from VSIX (kernelPath=${elmAuthorityKernelPath}); every completion commit will be refused until the asset is restored.`,
		)
	}

	// ACT-CLINEMM-EXTENSION-HOST-SESSION-EVENT-HOTLOOP01:
	// arm the EHLOOP01 (Extension Host Hotloop) counter seam at
	// the SAME EARLIEST initialization seam, BEFORE SdkController
	// construction. The helper arms the module seam idempotently
	// based STRICTLY on the dogfood identity bit (mirrors BJLA /
	// BOCOR / CCARD — no env var, no override matrix). The
	// counters are at the load-bearing session-event / state-write
	// / log-amplification production seams that consumed the
	// extension host in the LIVE failure captured by
	// exthost-66cdb2.cpuprofile. Running this BEFORE SdkController
	// construction guarantees the seam is armed BEFORE the first
	// handleSessionEvent / setTurnPhase / logQueueEvents call.
	applyExtensionHostHotloopDiagnosticProfile(isDogfoodRuntime(process.env))

	// ACT-CLINEMM-CANCEL-LIVENESS-DISCRIMINATOR01: arm the
	// cancel-liveness counter diagnostic at the SAME EARLIEST
	// initialization seam, BEFORE SdkController construction. The
	// helper arms the module seam idempotently based STRICTLY on
	// the dogfood identity bit (mirrors EHLOOP / BJLA / BOCOR /
	// CCARD / TSWPD / THSICAP — no env var, no override matrix).
	// The counters pin the load-bearing witnesses for the H-A vs
	// H-B vs H-C vs Healthy discriminator inside
	// SdkTaskControlCoordinator.cancelTask(). Running this BEFORE
	// SdkController construction guarantees the seam is armed
	// BEFORE the first cancelTask() call.
	applyCancelLivenessDiagnosticProfile(isDogfoodRuntime(process.env))

	// ACT-CLINEMM-EXTENSION-HOST-ALLOCATION-AUTHORITY01:
	// arm the ALLOCAUTH01 (Extension Host Allocation Profiler) seam
	// at the SAME EARLIEST initialization seam, BEFORE SdkController
	// construction. The helper transitions the profiler to "armed"
	// if and only if dogfood is true AND the operator has set
	// CLINEMM_DIAG_ALLOCATION_PROFILE=<truthy>. Public installs
	// never arm the profiler regardless of the env knob (fail-closed).
	// Running this BEFORE SdkController construction guarantees the
	// profiler is armed BEFORE the first run_commands invocation
	// reaches the trigger seam at vscode-run-commands-tool.ts:754.
	applyExtensionHostAllocationProfilerProfile(isDogfoodRuntime(process.env), process.env)
	// Wire the production seams (inspector session, fs/promises,
	// data root resolver, identity binding) ONLY when the profiler
	// actually armed. This keeps the cold-start cost at zero for
	// public installs and for dogfood installs without the env knob.
	if (getAllocationProfilerState() === "armed") {
		installExtensionHostAllocationProfilerRuntime()
	}

	// ACT-CLINEMM-EXTENSION-HOST-CONTINUOUS-CPU-SAMPLING01:
	// arm the CPUCAP01 (Extension Host Continuous CPU Profiler) seam
	// at the SAME EARLIEST initialization seam, BEFORE SdkController
	// construction. The helper transitions the profiler to "armed" if
	// and only if dogfood is true AND the operator has set
	// CLINEMM_DIAG_CPU_PROFILE=<truthy>. Public installs never arm
	// the profiler regardless of the env knob (fail-closed). The CPU
	// profiler is INDEPENDENT of the allocation profiler — both can
	// be armed at once, or neither, or just one. Running this BEFORE
	// SdkController construction guarantees the profiler is armed
	// BEFORE the first run_commands invocation reaches the trigger
	// seam at vscode-run-commands-tool.ts:765.
	applyExtensionHostCpuProfilerProfile(isDogfoodRuntime(process.env), process.env)
	if (getCpuProfilerState() === "armed") {
		installExtensionHostCpuProfilerRuntime()
	}

	// ACT-CLINEMM-EXTENSION-HOST-TERMINATION-AUTHORITY01: arm the
	// Extension Host termination witness seam at the SAME EARLIEST
	// initialization seam, BEFORE SdkController construction. The
	// helper transitions the witness to "armed" if and only if
	// dogfood is true AND the operator has set
	// CLINEMM_DIAG_TERMINATION_AUTHORITY=<truthy>. Public installs
	// never arm the witness regardless of the env knob
	// (fail-closed). The termination witness is INDEPENDENT of the
	// CPU + allocation profilers -- all three can be armed at once,
	// or none, or just one. Running this BEFORE SdkController
	// construction guarantees the witness installs passive process
	// listeners BEFORE the first run_commands invocation reaches
	// the trigger seam at vscode-run-commands-tool.ts:765. Per ACT
	// §5: the witness installs ONLY observational listeners
	// (process.on exit/uncaughtExceptionMonitor/warning only — safe-list per CORRECTION01+02);
	// it does NOT alter command / continuation / completion
	// semantics; it does NOT call process.exit().
	applyExtensionHostTerminationAuthorityProfile(isDogfoodRuntime(process.env), process.env)
	if (getTerminationAuthorityState() === "armed") {
		installExtensionHostTerminationAuthorityRuntime()
		void import("@/sdk/extension-host-termination-authority").then((mod) => {
			// Fire-and-forget install; never throws; never awaits.
			// The activation helper is sync-bound; install() is async
			// only because it does mkdir + writeFile. We deliberately
			// do NOT await here -- the activation helper returns
			// immediately so the activation path stays unobstructed.
			void mod.installTerminationAuthorityWitness()
		})
	}

	// ACT-CLINEMM-APPROVAL-SPECIMEN-CAPTURE-TOOL01-CORRECTION01
	// Fire the capture.attach.v1 marker FIRST so the capture tool
	// can independently prove the collector sees the live extension
	// host, independent of any subsequent approval transaction.
	// The call is a no-op when CLINEMM_CAPTURE_V2_PATH is unset
	// (DEFAULT_OFF preserved).
	emitCaptureAttach()
	// Before anything spawns with the workspace as cwd (rg, git, hooks, MCP).
	disableCurrentDirectoryExecutableSearch()

	// 1. Set up HostProvider for VSCode
	// IMPORTANT: This must be done before any service can be registered
	setupHostProvider(context)

	// 2. Clean up legacy data patterns within VSCode's native storage.
	// Moves workspace→global keys, task history→file, custom instructions→rules, etc.
	// Must run BEFORE the file export so we copy clean state.
	await cleanupLegacyVSCodeStorage(context)

	// 3. One-time export of VSCode's native storage to shared file-backed stores.
	// After this, all platforms (VSCode, CLI, JetBrains) read from ~/.cline/data/.
	const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath
	const storageContext = createStorageContext({ workspacePath })
	await exportVSCodeStorageToSharedFiles(context, storageContext)
	migrateOpenAiCompatibleBaseUrlToV1(storageContext)

	// 4. Register services and perform common initialization
	// IMPORTANT: Must be done after host provider is setup and migrations are complete
	const webview = (await initialize(storageContext)) as VscodeWebviewProvider

	// 5. Register services and commands specific to VS Code
	// Initialize hook discovery cache for performance optimization
	HookDiscoveryCache.getInstance().initialize(
		// biome-ignore lint/suspicious/noExplicitAny: Adapt VSCode ExtensionContext to generic interface
		context as any,
		(dir: string) => {
			try {
				const pattern = new vscode.RelativePattern(dir, "*")
				const watcher = vscode.workspace.createFileSystemWatcher(pattern)
				// Ensure watcher is disposed when extension is deactivated
				context.subscriptions.push(watcher)
				// Adapt VSCode FileSystemWatcher to generic interface
				return {
					onDidCreate: (listener: () => void) => watcher.onDidCreate(listener),
					onDidChange: (listener: () => void) => watcher.onDidChange(listener),
					onDidDelete: (listener: () => void) => watcher.onDidDelete(listener),
					dispose: () => watcher.dispose(),
				}
			} catch {
				return null
			}
		},
		(callback: () => void) => {
			// Adapt VSCode Disposable to generic interface
			const disposable = vscode.workspace.onDidChangeWorkspaceFolders(callback)
			context.subscriptions.push(disposable)
			return disposable
		},
	)

	context.subscriptions.push(
		vscode.window.registerWebviewViewProvider(VscodeWebviewProvider.SIDEBAR_ID, webview, {
			webviewOptions: { retainContextWhenHidden: true },
		}),
	)

	// NOTE: Commands must be added to the internal registry before registering them with VSCode
	const { commands } = ExtensionRegistryInfo

	context.subscriptions.push(
		vscode.commands.registerCommand(commands.PlusButton, async () => {
			const sidebarInstance = WebviewProvider.getInstance()
			telemetryService.captureNewTaskClicked("activity_bar_plus", !!sidebarInstance.controller.task)
			await sidebarInstance.controller.clearTask()
			await sidebarInstance.controller.postStateToWebview()
			await sendChatButtonClickedEvent()
		}),
	)
	context.subscriptions.push(vscode.commands.registerCommand(commands.McpButton, () => sendMcpButtonClickedEvent()))
	context.subscriptions.push(
		vscode.commands.registerCommand(commands.MarketplaceButton, () => sendMarketplaceButtonClickedEvent()),
	)
	context.subscriptions.push(vscode.commands.registerCommand(commands.SettingsButton, () => sendSettingsButtonClickedEvent()))
	context.subscriptions.push(vscode.commands.registerCommand(commands.HistoryButton, () => sendHistoryButtonClickedEvent()))
	context.subscriptions.push(vscode.commands.registerCommand(commands.AccountButton, () => sendAccountButtonClickedEvent()))
	context.subscriptions.push(vscode.commands.registerCommand(commands.WorktreesButton, () => sendWorktreesButtonClickedEvent()))

	context.subscriptions.push(vscode.workspace.registerTextDocumentContentProvider(DIFF_VIEW_URI_SCHEME, diffContentProvider))

	// Edit previews use a separate, mutable provider (content set programmatically and
	// re-rendered via onDidChange) so the diff's right side can play the simulated
	// streaming animation. See VscodeEditPreview.
	context.subscriptions.push(
		vscode.workspace.registerTextDocumentContentProvider(EDIT_PREVIEW_URI_SCHEME, editPreviewContentProvider),
	)

	const handleUri = async (uri: vscode.Uri) => {
		const url = decodeURIComponent(uri.toString())
		const uriPath = getUriPath(url)
		const isTaskUri = uriPath === TASK_URI_PATH || uriPath === LG_TASK_URI_PATH

		if (isTaskUri) {
			await openClineSidebarForTaskUri()
		}

		let success = await SharedUriHandler.handleUri(url)

		// Task deeplinks can race with first-time sidebar initialization.
		if (!success && isTaskUri) {
			await openClineSidebarForTaskUri()
			success = await SharedUriHandler.handleUri(url)
		}

		if (!success) {
			Logger.warn("Extension URI handler: Failed to process URI:", uri.toString())
		}
	}
	context.subscriptions.push(vscode.window.registerUriHandler({ handleUri }))

	// Debug-harness affordance: VSCode only delivers real vscode:// URIs to the
	// registered handler above, which the harness can't synthesize. When running
	// under browser-capture (debug harness) mode, expose the same handler on
	// globalThis so the harness can deliver simulated OAuth callbacks via
	// `ext.evaluate`. Gated on CLINE_CAPTURE_BROWSER so it never ships in prod.
	if (process.env.CLINE_CAPTURE_BROWSER === "1" || process.env.CLINE_CAPTURE_BROWSER === "true") {
		;(globalThis as Record<string, unknown>).__clineHandleUri = (url: string) => SharedUriHandler.handleUri(url)
	}

	// Register size testing commands in development mode
	if (IS_DEV) {
		vscode.commands.executeCommand("setContext", "cline.isDevMode", IS_DEV)
		// Use dynamic import to avoid loading the module in production
		import("./dev/commands/tasks")
			.then((module) => {
				const devTaskCommands = module.registerTaskCommands(webview.controller)
				context.subscriptions.push(...devTaskCommands)
				Logger.log("[Cline Dev] Dev mode activated & dev commands registered")
			})
			.catch((error) => {
				Logger.log(`[Cline Dev] Failed to register dev commands: ${error}`)
			})
	}

	context.subscriptions.push(
		vscode.commands.registerCommand(commands.TerminalOutput, async () => {
			const terminal = vscode.window.activeTerminal
			if (!terminal) {
				return
			}

			// Save current clipboard content
			const tempCopyBuffer = await readTextFromClipboard()

			try {
				// Copy the *existing* terminal selection (without selecting all)
				await vscode.commands.executeCommand("workbench.action.terminal.copySelection")

				// Get copied content
				const terminalContents = (await readTextFromClipboard()).trim()

				// Restore original clipboard content
				await writeTextToClipboard(tempCopyBuffer)

				if (!terminalContents) {
					// No terminal content was copied (either nothing selected or some error)
					return
				}
				// Ensure the sidebar view is visible but preserve editor focus
				await showWebview(true)

				await sendAddToInputEvent(`Terminal output:\n\`\`\`\n${terminalContents}\n\`\`\``)

				Logger.log("addSelectedTerminalOutputToChat", terminalContents, terminal.name)
			} catch (error) {
				// Ensure clipboard is restored even if an error occurs
				await writeTextToClipboard(tempCopyBuffer)
				Logger.error("Error getting terminal contents:", error)
				HostProvider.window.showMessage({
					type: ShowMessageType.ERROR,
					message: "Failed to get terminal contents",
				})
			}
		}),
	)

	// Register code action provider
	context.subscriptions.push(
		vscode.languages.registerCodeActionsProvider(
			"*",
			new (class implements vscode.CodeActionProvider {
				public static readonly providedCodeActionKinds = [vscode.CodeActionKind.QuickFix, vscode.CodeActionKind.Refactor]

				provideCodeActions(
					_document: vscode.TextDocument,
					_range: vscode.Range,
					context: vscode.CodeActionContext,
				): vscode.CodeAction[] {
					// NOTE: These commands must NOT carry `arguments`. Commands with arguments are
					// routed through VS Code's CommandsConverter cache, whose entries are disposed
					// when the code action list is disposed - executing the action then fails with
					// "Actual command not found, wanted to execute ...". The handlers recover the
					// range (selection, expanded around the cursor when empty) and intersecting
					// diagnostics themselves via getContextForCommand.
					const actions: vscode.CodeAction[] = []

					// Add to Cline (Always available)
					const addAction = new vscode.CodeAction("Add to Cline", vscode.CodeActionKind.QuickFix)
					addAction.command = {
						command: commands.AddToChat,
						title: "Add to Cline",
					}
					actions.push(addAction)

					// Explain with Cline (Always available)
					const explainAction = new vscode.CodeAction("Explain with Cline", vscode.CodeActionKind.RefactorExtract) // Using a refactor kind
					explainAction.command = {
						command: commands.ExplainCode,
						title: "Explain with Cline",
					}
					actions.push(explainAction)

					// Improve with Cline (Always available)
					const improveAction = new vscode.CodeAction("Improve with Cline", vscode.CodeActionKind.RefactorRewrite) // Using a refactor kind
					improveAction.command = {
						command: commands.ImproveCode,
						title: "Improve with Cline",
					}
					actions.push(improveAction)

					// Fix with Cline (Only if diagnostics exist)
					if (context.diagnostics.length > 0) {
						const fixAction = new vscode.CodeAction("Fix with Cline", vscode.CodeActionKind.QuickFix)
						fixAction.isPreferred = true
						fixAction.command = {
							command: commands.FixWithCline,
							title: "Fix with Cline",
						}
						actions.push(fixAction)
					}
					return actions
				}
			})(),
			{
				providedCodeActionKinds: [
					vscode.CodeActionKind.QuickFix,
					vscode.CodeActionKind.RefactorExtract,
					vscode.CodeActionKind.RefactorRewrite,
				],
			},
		),
	)

	// Register the command handlers
	context.subscriptions.push(
		vscode.commands.registerCommand(commands.AddToChat, async (range?: vscode.Range, diagnostics?: vscode.Diagnostic[]) => {
			const context = await getContextForCommand(range, diagnostics)
			if (!context) {
				return
			}
			await addToCline(context.controller, context.commandContext)
		}),
	)
	context.subscriptions.push(
		vscode.commands.registerCommand(commands.FixWithCline, async (range: vscode.Range, diagnostics: vscode.Diagnostic[]) => {
			const context = await getContextForCommand(range, diagnostics)
			if (!context) {
				return
			}
			await fixWithCline(context.controller, context.commandContext)
		}),
	)
	context.subscriptions.push(
		vscode.commands.registerCommand(commands.ExplainCode, async (range: vscode.Range) => {
			const context = await getContextForCommand(range)
			if (!context) {
				return
			}
			await explainWithCline(context.controller, context.commandContext)
		}),
	)
	context.subscriptions.push(
		vscode.commands.registerCommand(commands.ImproveCode, async (range: vscode.Range) => {
			const context = await getContextForCommand(range)
			if (!context) {
				return
			}
			await improveWithCline(context.controller, context.commandContext)
		}),
	)

	context.subscriptions.push(
		vscode.commands.registerCommand(commands.FocusChatInput, async (preserveEditorFocus = false) => {
			const webview = WebviewProvider.getInstance() as VscodeWebviewProvider

			// Show the webview
			const webviewView = webview.getWebview()
			if (webviewView) {
				if (preserveEditorFocus) {
					// Only make webview visible without forcing focus
					webviewView.show(false)
				} else {
					// Show and force focus (default behavior for explicit focus actions)
					webviewView.show(true)
				}
			}

			// Send show webview event with preserveEditorFocus flag
			sendShowWebviewEvent(preserveEditorFocus)
			telemetryService.captureButtonClick("command_focusChatInput", webview.controller?.task?.ulid)
		}),
	)

	// Register Jupyter Notebook command handlers
	const NOTEBOOK_EDIT_INSTRUCTIONS = `Special considerations for using replace_in_file on *.ipynb files:
* Jupyter notebook files are JSON format with specific structure for source code cells
* Source code in cells is stored as JSON string arrays ending with explicit \\n characters and commas
* Always match the exact JSON format including quotes, commas, and escaped newlines.`

	// Helper to get notebook context for Jupyter commands
	async function getNotebookCommandContext(range?: vscode.Range, diagnostics?: vscode.Diagnostic[]) {
		const activeNotebook = vscode.window.activeNotebookEditor
		if (!activeNotebook) {
			HostProvider.window.showMessage({
				type: ShowMessageType.ERROR,
				message: "No active Jupyter notebook found. Please open a .ipynb file first.",
			})
			return null
		}

		const ctx = await getContextForCommand(range, diagnostics)
		if (!ctx) {
			return null
		}

		const filePath = ctx.commandContext.filePath || ""
		let cellJson: string | null = null
		if (activeNotebook.notebook.cellCount > 0) {
			const cellIndex = activeNotebook.notebook.cellAt(activeNotebook.selection.start).index
			cellJson = await findMatchingNotebookCell(filePath, cellIndex)
		}

		return { ...ctx, cellJson }
	}

	context.subscriptions.push(
		vscode.commands.registerCommand(
			commands.JupyterGenerateCell,
			async (range?: vscode.Range, diagnostics?: vscode.Diagnostic[]) => {
				const userPrompt = await showJupyterPromptInput(
					"Generate Notebook Cell",
					"Enter your prompt for generating notebook cell (press Enter to confirm & Esc to cancel)",
				)
				if (!userPrompt) return

				const ctx = await getNotebookCommandContext(range, diagnostics)
				if (!ctx) return

				const notebookContext = `User prompt: ${userPrompt}
Insert a new Jupyter notebook cell above or below the current cell based on user prompt.
${NOTEBOOK_EDIT_INSTRUCTIONS}

Current Notebook Cell Context (JSON, sanitized of image data):
\`\`\`json
${ctx.cellJson || "{}"}
\`\`\``

				await addToCline(ctx.controller, ctx.commandContext, notebookContext)
			},
		),
	)

	context.subscriptions.push(
		vscode.commands.registerCommand(
			commands.JupyterExplainCell,
			async (range?: vscode.Range, diagnostics?: vscode.Diagnostic[]) => {
				const ctx = await getNotebookCommandContext(range, diagnostics)
				if (!ctx) return

				const notebookContext = ctx.cellJson
					? `\n\nCurrent Notebook Cell Context (JSON, sanitized of image data):\n\`\`\`json\n${ctx.cellJson}\n\`\`\``
					: undefined

				await explainWithCline(ctx.controller, ctx.commandContext, notebookContext)
			},
		),
	)

	context.subscriptions.push(
		vscode.commands.registerCommand(
			commands.JupyterImproveCell,
			async (range?: vscode.Range, diagnostics?: vscode.Diagnostic[]) => {
				const userPrompt = await showJupyterPromptInput(
					"Improve Notebook Cell",
					"Enter your prompt for improving the current notebook cell (press Enter to confirm & Esc to cancel)",
				)
				if (!userPrompt) return

				const ctx = await getNotebookCommandContext(range, diagnostics)
				if (!ctx) return

				const notebookContext = `User prompt: ${userPrompt}
${NOTEBOOK_EDIT_INSTRUCTIONS}

Current Notebook Cell Context (JSON, sanitized of image data):
\`\`\`json
${ctx.cellJson || "{}"}
\`\`\``

				await improveWithCline(ctx.controller, ctx.commandContext, notebookContext)
			},
		),
	)

	// Register the openWalkthrough command handler
	context.subscriptions.push(
		vscode.commands.registerCommand(commands.Walkthrough, async () => {
			await vscode.commands.executeCommand("workbench.action.openWalkthrough", `${context.extension.id}#ClineWalkthrough`)
			telemetryService.captureButtonClick("command_openWalkthrough")
		}),
	)

	// Register the generateGitCommitMessage command handler
	context.subscriptions.push(
		vscode.commands.registerCommand(commands.GenerateCommit, async (scm) => {
			generateCommitMsg(webview.controller, scm)
		}),
		vscode.commands.registerCommand(commands.AbortCommit, () => {
			abortCommitGeneration()
		}),
		// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C1-CORRECTION01:
		// Debug commands for the post-terminal authority diagnostic. Default off;
		// the toggle command flips a workspace-state flag and the dump command
		// flushes both ring buffers to JSONL files under globalStorageUri.
		vscode.commands.registerCommand(commands.TogglePostTerminalAuthorityDiagnostic, async () => {
			const next = await togglePostTerminalAuthorityDiagnosticWorkspaceEnabled(context)
			const status = next ? "ENABLED" : "DISABLED"
			Logger.log(`[PTAD] Workspace toggle → ${status}`)
			void vscode.window.showInformationMessage(
				`Post-terminal authority diagnostic: ${status}. Re-open or refresh the webview to pick up the wire bit.`,
			)
		}),
		vscode.commands.registerCommand(commands.DumpPostTerminalAuthorityDiagnostic, async () => {
			try {
				const extPath = await dumpExtensionSidePostTerminalAuthorityDiagnostic(context)
				const activeWebview = WebviewProvider.getVisibleInstance()
				const extCount = getPostTerminalAuthorityDiagnosticRecords("extension").length
				if (activeWebview) {
					// VscodeWebviewProvider exposes getWebview(); the returned
					// WebviewView carries the actual vscode.Webview we postMessage
					// to. The cast is the same shape used by the existing
					// MCP/settings registration paths (extension.ts:386).
					const vscodeProvider = activeWebview as unknown as {
						getWebview(): { webview: { postMessage(m: unknown): Thenable<boolean | undefined> } }
					}
					const view = vscodeProvider.getWebview()
					if (view?.webview) {
						await view.webview.postMessage({
							type: "clinemm.dumpPostTerminalAuthorityDiagnostic",
						})
					}
				}
				void vscode.window.showInformationMessage(
					`Post-terminal diagnostic: extension records (${extCount}) → ${extPath}. ` +
						`Webview records (after flush) → ${path.join(context.globalStorageUri.fsPath, "post-terminal-authority-diagnostic-webview.jsonl")}.`,
				)
			} catch (err) {
				Logger.error("[PTAD] dump failed", err)
				void vscode.window.showErrorMessage(
					`Post-terminal diagnostic dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01:
		// Debug commands for the bounded, model-agnostic model behavior
		// flight recorder. Default OFF in public builds; the closed dogfood
		// profile starts ON (see the activation seam above).
		//
		// ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: the toggle
		// inverts the EFFECTIVE state, so a dogfood session that started
		// with the implicit default ON switches OFF on its FIRST toggle.
		// The toggle flips the workspace-state flag AND updates the live
		// recorder immediately, so already-running sessions are affected for
		// subsequent events — no extension reload and no task restart.
		// The dump writes the centralized ring to
		// <globalStorageUri>/model-behavior-trace.jsonl, never clears the
		// evidence, and works after tracing has been disabled.
		vscode.commands.registerCommand(commands.ToggleModelBehaviorTrace, async () => {
			const wasEnabled = isModelBehaviorTraceEnabled()
			const next = await toggleModelBehaviorTraceWorkspaceEnabled(context, {
				isDogfood: isDogfoodRuntime(process.env),
			})
			const status = next ? "ENABLED" : "DISABLED"
			// ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: publish the
			// updated host state so the TaskHeader's `T` knob reflects the live
			// recorder state right away — no new task, no extension restart,
			// no webview reload, and no additional model request. The
			// publication is skipped when the effective state did not change.
			if (next !== wasEnabled) {
				try {
					await WebviewProvider.getInstance().controller.postStateToWebview()
				} catch (err) {
					Logger.error("[MBT] failed to publish state after toggle", err)
				}
			}
			Logger.log(`[MBT] Model behavior trace \u2192 ${status}`)
			void vscode.window.showInformationMessage(
				`Model behavior trace: ${status}. Already-running sessions are affected for subsequent events.`,
			)
		}),
		vscode.commands.registerCommand(commands.DumpModelBehaviorTrace, async () => {
			try {
				const result = await dumpModelBehaviorTrace(context)
				// ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the abnormal-terminal
				// snapshots are written by the SAME command and land next to the
				// trace dump, so the operator finds both artifacts in one place
				// and does NOT have to reconstruct the event chronology by hand
				// from the flat trace ring.
				//
				// There is NO new command and NO new public API: the retention
				// rides on the EXISTING operator surface.
				const abortCause = await dumpSdkAbortCauseSnapshots(context)
				const abortCauseNote = abortCause
					? ` | ${abortCause.snapshotCount} abnormal-terminal snapshot(s) -> ${abortCause.filePath}`
					: ""
				if (result.recordCount === 0) {
					void vscode.window.showInformationMessage(
						`Model behavior trace: NO_CAPTURE \u2192 ${result.filePath}${abortCauseNote}`,
					)
					return
				}
				const truncation = result.truncated ? ` (TRUNCATED: ${result.droppedCount} record(s) dropped from the ring)` : ""
				void vscode.window.showInformationMessage(
					`Model behavior trace: ${result.recordCount} record(s)${truncation} \u2192 ${result.filePath}${abortCauseNote}`,
				)
			} catch (err) {
				Logger.error("[MBT] dump failed", err)
				void vscode.window.showErrorMessage(
					`Model behavior trace dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-ROUND-C-DOGFOOD-TRACE01:
		// Debug command for the Round C latency trace. The trace is
		// armed AUTOMATICALLY for the closed dogfood runtime profile (no
		// toggle command, no env var, no workspace setting); this command
		// is the READ side only.
		//
		// The dump works WHILE the task is still running (the trace is a
		// snapshot of the live sink) and it never clears the captured
		// trace.
		vscode.commands.registerCommand(commands.DumpRoundcLatencyTrace, async () => {
			try {
				const result = await dumpRoundcLatencyTrace(context)
				if (!result.captured) {
					void vscode.window.showInformationMessage(`Round C latency trace: NO_CAPTURE \u2192 ${result.file}`)
					return
				}
				void vscode.window.showInformationMessage(
					`Round C latency trace: ${result.eventCount} event(s) \u2192 ${result.file}`,
				)
			} catch (err) {
				Logger.error("[ROUNDC] dump failed", err)
				void vscode.window.showErrorMessage(
					`Round C latency trace dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-TURNSTATE-WRITER-PROVENANCE-COMMAND-SURFACE01:
		// Debug commands for the legacy TurnState writer-provenance
		// diagnostic. Default off. The toggle flips a workspace-state
		// flag and the dump flushes the bounded ring to a single JSONL
		// file under globalStorageUri (the contract path is
		// <globalStorageUri.fsPath>/turn-state-writer-provenance.jsonl,
		// NOT a hard-coded ~/.cline/data path — see the runtime
		// docstring for the actual on-disk resolution). No webview
		// counterpart — the tracked state is host-only.
		vscode.commands.registerCommand(commands.ToggleTurnStateWriterProvenanceDiagnostic, async () => {
			const next = await toggleTurnStateWriterProvenanceDiagnosticWorkspaceEnabled(context)
			const status = next ? "ENABLED" : "DISABLED"
			Logger.log(`[TSWPD] Workspace toggle → ${status}`)
			void vscode.window.showInformationMessage(
				`Turn-state writer-provenance diagnostic: ${status}. Legacy TurnStateTracker mutations will ${
					next ? "now be recorded" : "stop being recorded (existing records preserved)"
				}.`,
			)
		}),
		vscode.commands.registerCommand(commands.DumpTurnStateWriterProvenanceDiagnostic, async () => {
			try {
				const filePath = await dumpExtensionSideTurnStateWriterProvenanceDiagnostic(context)
				void vscode.window.showInformationMessage(`Turn-state writer-provenance diagnostic: → ${filePath}.`)
			} catch (err) {
				Logger.error("[TSWPD] dump failed", err)
				void vscode.window.showErrorMessage(
					`Turn-state writer-provenance dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-BCB-CAPTURE01: debug commands for the BCB
		// observation-unavailable decision-boundary capture. Default
		// off. The toggle flips a workspace-state flag and the dump
		// flushes the bounded ring to
		// <globalStorageUri>/bcb-observation-unavailable-capture.jsonl.
		// REMOVAL_TRIGGER: see registry.ts.
		vscode.commands.registerCommand(commands.ToggleBcbObservationUnavailableCapture, async () => {
			const next = await toggleBcbObservationUnavailableCaptureWorkspaceEnabled(context)
			const status = next ? "ENABLED" : "DISABLED"
			Logger.log(`[BCBOBSCAP] Workspace toggle → ${status}`)
			void vscode.window.showInformationMessage(
				`BCB observation-unavailable capture: ${status}. Future BCB decisions will ${
					next ? "now be recorded" : "stop being recorded (existing records preserved)"
				}.`,
			)
		}),
		// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01: the ONE-command
		// incident-bundle export. Writes manifest.json + the per-source
		// JSONL files + summary.json into
		// <globalStorageUri>/completion-incident-<timestamp>/.
		// Unconditional (an operator must always be able to inspect
		// whatever was captured); dump != clear (the recorders are NOT
		// reset by this command).
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
		// the ONE-CLICK LOCAL EXPORT. The user clicks "Report Task
		// Problem" (or runs the command), sees a concise privacy-safe
		// preview, chooses a destination in the NATIVE Save dialog, and
		// receives a single diagnostic ZIP.
		//
		// NOTHING is transmitted. The command NEVER claims success
		// unless the ZIP write actually succeeded.
		// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W5):
		// the TWO PRIMARY diagnostic commands.
		//
		// `ClineMM: Capture Task Incident` captures and PERSISTS a
		// manual incident for the active task. It opens NO destination
		// dialog: the single click preserves the evidence, and the
		// export is a separate, later action.
		vscode.commands.registerCommand(commands.CaptureTaskIncident, async () => {
			try {
				const activeTaskId = await resolveActiveTaskIdForIncidentExport()
				// ACT-CLINEMM-TEL-04 (W1): the LIVE execution authority,
				// resolved through the host. `undefined` when no session is
				// live — the capture then binds the retained historical
				// evidence instead of inventing an execution.
				const liveIdentity = await resolveLiveExecutionIdentityForIncidentExport()
				const result = await captureManualIncident({
					operatorObservedTaskId: activeTaskId,
					hostResolvedTaskId: activeTaskId,
					liveIdentity,
					// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03
					// (DEC-01-C3) — SUBJECT-IDENTITY AMENDMENT: the
					// CAPTURE-TIME DECISION SNAPSHOT reader.
					//
					// It reaches the REQUESTED session's runtime, so a
					// manual incident taken while the task is still
					// EXECUTING carries the ACTUAL CURRENTLY RETAINED
					// DEC-01 decision history and accounting OF THAT
					// SESSION. When the requested session cannot reach
					// a live runtime, the capture records an EXPLICIT
					// unavailability — the currently active session's
					// evidence is NEVER substituted for the subject's
					// own.
					readExecutionStagnationDecisionSnapshot: (sessionId) =>
						readExecutionStagnationDecisionSnapshotForIncidentExport(sessionId),
					persist: async (incident) => {
						const persisted = await persistAutomaticIncident(context, incident)
						return { succeeded: persisted.succeeded, bytes: persisted.bytes, error: persisted.error }
					},
				})
				recordManualCaptureOutcome({
					outcome:
						result.stage === "partial_capture"
							? "partial_capture"
							: result.stage === "persistence_failed"
								? "persistence_failed"
								: "persisted",
					incidentId: result.incident?.incidentId ?? "",
					message: result.message,
				})
				Logger.log(`[TEL02] capture task incident: ${result.stage}`)
				if (result.stage === "persistence_failed") {
					void vscode.window.showErrorMessage(`ClineMM: ${result.message}`)
					return
				}
				void vscode.window.showInformationMessage(`ClineMM: ${result.message}`)
			} catch (err) {
				Logger.error("[TEL02] capture task incident failed", err)
				void vscode.window.showErrorMessage(
					`ClineMM: the incident could not be captured: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// `ClineMM: Open Diagnostics` opens the native Quick Pick that
		// exposes the retained incidents, the export, the evidence
		// availability, the specialized traces, the activation settings
		// and the EXPLICIT deletion.
		vscode.commands.registerCommand(commands.OpenDiagnostics, async () => {
			try {
				await openDiagnosticsQuickPick(
					context,
					() =>
						resolveBuildIdentityForIncidentExport(context.extensionPath) as unknown as Promise<
							Record<string, unknown>
						>,
				)
			} catch (err) {
				Logger.error("[TEL02] open diagnostics failed", err)
				void vscode.window.showErrorMessage(
					`ClineMM: the diagnostics panel could not be opened: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		vscode.commands.registerCommand(commands.ReportTaskProblem, async () => {
			try {
				const activeTaskId = await resolveActiveTaskIdForIncidentExport()
				const buildIdentity = await resolveBuildIdentityForIncidentExport(context.extensionPath)
				const outcome = await runAutomaticIncidentExport({
					context,
					activeTaskId,
					buildIdentity,
					dialogs: {
						confirm: async (message, confirmLabel) =>
							await vscode.window.showInformationMessage(message, { modal: true }, confirmLabel),
						chooseDestination: async (options) => {
							const destination = await vscode.window.showSaveDialog({
								title: options.title,
								filters: { "Diagnostic ZIP": ["zip"] },
								defaultUri: vscode.Uri.file(options.defaultPath),
							})
							return destination?.fsPath
						},
						reportError: (message) => {
							Logger.warn(`[AICE01] report task problem: ${message}`)
							void vscode.window.showErrorMessage(`ClineMM: ${message}`)
						},
						reportSuccess: (message) => {
							Logger.log(`[AICE01] report task problem: ${message}`)
							void vscode.window.showInformationMessage(`ClineMM: ${message}`)
						},
					},
				})
				if (outcome.status === "saved") {
					Logger.log(`[AICE01] report task problem: saved → ${outcome.destinationPath}`)
				}
			} catch (err) {
				Logger.error("[AICE01] report task problem failed", err)
				void vscode.window.showErrorMessage(
					`ClineMM: the incident report could not be produced: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-TDP-04-UI: the operator-facing "ClineMM: Analyze
		// Incident…" command. It is the SAME host action as the task-header
		// button (no separate analysis implementation): native single-file
		// Open dialog -> bounded local read -> qualified TDP-04 profiler ->
		// literal Markdown report in an editor. No model, no network, no
		// shell and no task/ledger/incident mutation. It also makes the
		// action reachable while the task header is collapsed.
		vscode.commands.registerCommand(commands.AnalyzeIncident, async () => {
			await runOperatorIncidentAnalysis()
		}),
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
		// the user's EXPLICIT opt-in to DETAILED local diagnostics.
		//
		// The MINIMAL capture is ALWAYS armed (the public build must
		// preserve a minimal local incident summary automatically). This
		// command only raises the DEPTH to `detailed`, which additionally
		// retains the per-key detail map and the reconciliation timeline.
		vscode.commands.registerCommand(commands.ToggleDetailedLocalDiagnostics, async () => {
			const current = await readUserDetailedDiagnosticsOptIn(context)
			const next = !current
			await writeUserDetailedDiagnosticsOptIn(next)
			// Re-apply the capture profile so the depth takes effect
			// IMMEDIATELY, not only on the next activation.
			const activation = applyAutomaticIncidentCaptureDiagnosticProfile({
				isDogfood: isDogfoodRuntime(process.env),
				userOptedIn: next,
			})
			Logger.log(`[AICE01] detailed local diagnostics: ${next ? "ENABLED" : "DISABLED"} (mode=${activation.mode})`)
			void vscode.window.showInformationMessage(
				next
					? "ClineMM: detailed local diagnostics ENABLED. Future incident reports will retain the detailed local timeline. Minimal capture remains active either way."
					: "ClineMM: detailed local diagnostics DISABLED. Incident capture continues at the minimal depth.",
			)
		}),
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
		// DELETE every retained incident, from memory AND from disk.
		//
		// This is the explicit user action. The EXPORT never deletes
		// (dump != clear), but this command does.
		vscode.commands.registerCommand(commands.DeleteRetainedIncidents, async () => {
			const confirmed = await vscode.window.showInformationMessage(
				"ClineMM: delete every retained incident report? This removes the local artifacts and cannot be undone.",
				{ modal: true },
				"Delete",
			)
			if (confirmed !== "Delete") {
				return
			}
			try {
				const result = await deleteAllRetainedIncidents(context)
				Logger.log(`[AICE01] retained incidents deleted: ${result.deletedCount} removed, ${result.failedCount} failed`)
				void vscode.window.showInformationMessage(
					`ClineMM: removed ${result.deletedCount} retained incident report(s).` +
						(result.failedCount > 0 ? ` ${result.failedCount} could not be removed.` : ""),
				)
			} catch (err) {
				Logger.error("[AICE01] deleting the retained incidents failed", err)
				void vscode.window.showErrorMessage(
					`ClineMM: the retained incidents could not be deleted: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (W1) — THE TRUSTED
		// OPERATOR AUTHORIZATION INGRESS.
		//
		// This is the PRODUCTION PRODUCER the model-facing `withdraw` operation
		// requires. It exists because the withdrawal affordance A1 delivered had
		// no lawful way for an ACTUAL operator to authorize anything: the only
		// caller of the host authorization registry was a test.
		//
		// It is a DELIBERATE, STRUCTURED operator control:
		//   - it resolves the ACTIVE task's own committed ledger;
		//   - it presents the EXACT outstanding obligations (no blanket scope,
		//     no inferred selection);
		//   - it requires a MODAL confirmation naming the task and the exact
		//     obligations, and a DECLINED dialog authorizes nothing;
		//   - it never reads authority from chat text, workspace content, tool
		//     output, a model assertion or another tool's auto-approval.
		//
		// The model cannot invoke it and cannot answer its dialog, so the
		// authorization remains HOST-RECORDED and operator-granted.
		vscode.commands.registerCommand(commands.AuthorizeObligationDisposition, async () => {
			try {
				const activeTaskId = await resolveActiveTaskIdForIncidentExport()
				if (!activeTaskId) {
					void vscode.window.showInformationMessage(
						"ClineMM: no active task. Open the task whose inapplicable obligations you want to authorize, then run this command again.",
					)
					return
				}
				const candidates = listOperatorDispositionCandidates(activeTaskId)
				if (candidates === undefined) {
					void vscode.window.showInformationMessage(
						"ClineMM: this task has no committed work ledger, so there is no obligation to authorize disposition of.",
					)
					return
				}
				if (candidates.length === 0) {
					void vscode.window.showInformationMessage(
						"ClineMM: this task has no outstanding obligation that a disposition could apply to.",
					)
					return
				}
				const chosen = await vscode.window.showQuickPick(
					candidates.map((candidate) => ({
						label: candidate.itemId,
						description: candidate.state,
						detail: candidate.verificationCondition ?? undefined,
						picked: false,
					})),
					{
						title: "ClineMM: authorize disposition of which obligations?",
						placeHolder: "Select the EXACT obligations whose acceptance condition does not apply",
						canPickMany: true,
					},
				)
				const itemIds = (chosen ?? []).map((entry) => entry.label)
				if (itemIds.length === 0) return
				const outcome = await authorizeOperatorObligationDisposition({
					decision: {
						sessionId: activeTaskId,
						itemIds,
						disposition: "withdraw_inapplicable",
						reason: "operator-authorized: the acceptance condition does not apply to these obligations",
					},
					control: {
						confirm: async (request) => {
							const confirmed = await vscode.window.showWarningMessage(
								`ClineMM: authorize withdrawal of ${request.obligations.length} obligation(s) in task ${request.sessionId}?\n\n` +
									request.obligations
										.map((obligation) => `  • ${obligation.itemId} (${obligation.state})`)
										.join("\n") +
									"\n\nThis SETTLES them as inapplicable. It does not verify, attest or execute them, and the obligations are conserved.",
								{ modal: true },
								"Authorize withdrawal",
							)
							return confirmed === "Authorize withdrawal"
						},
					},
				})
				if (outcome.kind === "authorized") {
					void vscode.window.showInformationMessage(
						`ClineMM: authorized withdrawal of ${outcome.itemIds.join(", ")}. The model may now settle them through the work-ledger tool.`,
					)
					return
				}
				void vscode.window.showInformationMessage(`ClineMM: nothing was authorized — ${outcome.detail}`)
			} catch (err) {
				Logger.error("[CTC01-C1] the operator disposition authorization failed", err)
				void vscode.window.showErrorMessage(
					`ClineMM: the authorization could not be recorded: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-AA-03-C1 (W1/R1) — THE OPERATOR CONTROL for the task-scoped
		// read-only evidence view (`inspect_task_evidence`).
		//
		// AA-03 delivered the grant ingress, the host-owned grant registry and the
		// model-facing tool, but NOTHING in production could reach the ingress: the
		// only caller of `authorizeTaskEvidenceView` was the AA-03 test. These two
		// ordinary commands close that PRODUCER gap.
		//
		// They name the ACTIVE task through HOST authority (never model input),
		// offer ONLY the closed view vocabulary, and require a deliberate MODAL
		// confirmation naming the exact task and view. A cancelled or declined
		// dialog records nothing. The model cannot invoke a command and cannot
		// answer its dialog, so every grant stays operator-granted and host-recorded.
		vscode.commands.registerCommand(commands.AuthorizeTaskEvidenceView, async () => {
			try {
				const activeTaskId = await resolveActiveTaskIdForIncidentExport()
				await runAuthorizeTaskEvidenceViewControl({
					activeTaskId,
					operator: createTaskEvidenceViewOperatorPort(activeTaskId),
				})
			} catch (err) {
				Logger.error("[AA03-C1] the operator evidence-view authorization failed", err)
				void vscode.window.showErrorMessage(
					`ClineMM: the evidence-view authorization could not be recorded: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		vscode.commands.registerCommand(commands.RevokeTaskEvidenceView, async () => {
			try {
				const activeTaskId = await resolveActiveTaskIdForIncidentExport()
				await runRevokeTaskEvidenceViewControl({
					activeTaskId,
					operator: createTaskEvidenceViewOperatorPort(activeTaskId),
				})
			} catch (err) {
				Logger.error("[AA03-C1] the operator evidence-view revocation failed", err)
				void vscode.window.showErrorMessage(
					`ClineMM: the evidence-view grant could not be revoked: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01:
		// THE OPERATOR-TRIGGERED TOOLCHAIN VERIFICATION.
		//
		// The operator uses this to verify the EXPLICITLY CONFIGURED toolchain of
		// the SELECTED execution context and see the resulting context-bound
		// readiness status. It is a COMMAND, never a tool: the model cannot
		// invoke it and cannot supply its authorization.
		//
		// The action:
		//   - requires a DELIBERATE modal confirmation naming the closed catalog
		//     of trusted tool identities (bun, bunx, node, npx); a declined
		//     dialog authorizes nothing;
		//   - runs ONLY the fixed, benign check per identity, through the bounded
		//     producer bound to the active session's host-owned observation
		//     provider — no arbitrary shell text, no arbitrary arguments, no
		//     package install and no network request;
		//   - never runs automatically on activation, on an agent failure or on a
		//     read/status lookup; and
		//   - reports the truthful per-tool outcome and shows the resulting
		//     context-bound readiness status.
		vscode.commands.registerCommand(commands.VerifyConfiguredToolchain, async () => {
			try {
				const { WebviewProvider } = await import("./core/webview")
				const controller = WebviewProvider.getInstance()?.controller
				if (!controller || typeof controller.verifyConfiguredToolchain !== "function") {
					void vscode.window.showInformationMessage(
						"ClineMM: no active session host is available to verify the configured toolchain in. Start a task in this window and run this command again.",
					)
					return
				}
				// ACT-CLINEMM-AA-05-27-C1-NIX-TOOLCHAIN-VERIFICATION-CLOSURE-01:
				// the consented roster is DERIVED from the closed catalog, so the
				// identities named in this disclosure are exactly the identities the
				// session host will mint for the current verification (five: the four
				// incumbents plus `nix`). The consent mechanism and its authority are
				// unchanged; only its disclosure is extended.
				const { TOOLCHAIN_VERIFICATION_CATALOG } = await import("./sdk/toolchain-verification-producer")
				const consentedRoster = TOOLCHAIN_VERIFICATION_CATALOG.map((entry) => entry.tool).join(", ")
				const confirmed = await vscode.window.showWarningMessage(
					"ClineMM: verify the configured toolchain?",
					{
						modal: true,
						detail: `This runs ONE fixed, benign version check for each trusted tool identity (${consentedRoster}) in the selected execution context and records the observed result as a context-bound readiness status. It installs nothing, makes no network request and grants no execution authority. It is refused when this workspace is not trusted.`,
					},
					"Verify",
				)
				if (confirmed !== "Verify") return
				const result = await controller.verifyConfiguredToolchain()
				const { formatToolchainVerificationReportLines } = await import("./sdk/toolchain-verification-producer")
				if (result === undefined) {
					void vscode.window.showInformationMessage(
						"ClineMM: the toolchain verification could not run — this session host has no live verification producer.",
					)
					return
				}
				const report = formatToolchainVerificationReportLines(result)
				Logger.log(report)
				void vscode.window.showInformationMessage(report)
			} catch (err) {
				Logger.error("[AA05-24-C2] the operator toolchain verification failed", err)
				void vscode.window.showErrorMessage(
					`ClineMM: the toolchain verification could not run: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		vscode.commands.registerCommand(commands.DumpCompletionIncidentBundle, async () => {
			try {
				const bundleDir = await dumpCompletionIncidentBundle(context, {
					extensionVersion: ExtensionRegistryInfo.version,
					sourceCommit: await resolveSourceCommitForIncidentBundle(),
					captureProfiles: [isDogfoodRuntime(process.env) ? "dogfood" : "public"],
				})
				Logger.log(`[CIFR] completion incident bundle: ${bundleDir}`)
				void vscode.window.showInformationMessage(`Completion incident bundle: → ${bundleDir}.`)
			} catch (err) {
				Logger.error("[CIFR] completion incident bundle dump failed", err)
				void vscode.window.showErrorMessage(
					`Completion incident bundle dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		vscode.commands.registerCommand(commands.DumpBcbObservationUnavailableCapture, async () => {
			try {
				// ACT-CLINEMM-BCB-CAPTURE-ACTIVATION01: surface the
				// diagnostic status (enabled / record count) via the
				// Logger channel BEFORE writing the JSONL so an
				// operator can confirm whether the diagnostic was
				// actually enabled at the time of the dump. An empty
				// JSONL is no longer ambiguous: it is now annotated
				// with the reason (DISABLED | ENABLED-NO-CAPTURES-YET
				// | ENABLED-AND-CAPTURED-N). No new wire field; no new
				// public API. The existing JSONL schema is unchanged.
				const enabledAtDump = _isBcbObservationUnavailableCaptureEnabledForDump()
				const recordsAtDump = getBcbObservationUnavailableCaptureRecords()
				const filePath = await dumpExtensionSideBcbObservationUnavailableCapture(context)
				const statusMsg = `enabled=${enabledAtDump} recordsAtDump=${recordsAtDump.length} file=${filePath}`
				Logger.log(`[BCBOBSCAP] dump: ${statusMsg}`)
				void vscode.window.showInformationMessage(`BCB observation-unavailable capture: → ${filePath} (${statusMsg}).`)
			} catch (err) {
				Logger.error("[BCBOBSCAP] dump failed", err)
				void vscode.window.showErrorMessage(
					`BCB observation-unavailable capture dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
		// (twenty-ninth-pass): debug dump command for the temporary
		// Q1..Q4 W-carrier trace observer. Mirrors the TSWPD dump
		// pattern: unconditional flush of the in-memory buffer to
		// `<globalStorageUri>/w-carrier-trace.jsonl` so the operator
		// can inspect whatever was captured even when the diagnostic
		// was disabled (e.g. via `CLINEMM_W_TRACE=0` between runs).
		// No toggle command — the diagnostic is controlled by the
		// central dogfood profile + `CLINEMM_W_TRACE` env override.
		// REMOVAL_TRIGGER (mirrors THSICAP): when the live Q1..Q4
		// capture identifies the missing-gauge boundary and the
		// proper repair lands, remove this command + the trace
		// module + the profile resolver + the wiring in
		// `extension.ts:activate` TOGETHER.
		vscode.commands.registerCommand(commands.DumpWCarrierTrace, async () => {
			try {
				const records = getWCarrierTraceRecords()
				const filePath = await dumpExtensionSideWCarrierTraceDiagnostic(context)
				const count = records.length
				const first = records[0]
				const last = records[count - 1]
				const ack =
					count === 0
						? `W carrier trace: buffer is empty (recorder was silent this session). File written → ${filePath}.`
						: `W carrier trace: ${count} record(s) dumped. first t=${first?.t} last t=${last?.t}. File → ${filePath}.`
				Logger.log(`[WTRACE] ${ack}`)
				void vscode.window.showInformationMessage(ack)
			} catch (err) {
				Logger.error("[WTRACE] dump failed", err)
				void vscode.window.showErrorMessage(
					`W carrier trace dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-TASK-INTERACTION-OWNERSHIP-PROJECTION01-LIVE-CAPTURE01-CORRECTION01:
		// Debug commands for the host-ownership diagnostic. Default off;
		// toggle flips workspace-state flag, dump flushes the ring to
		// JSONL under globalStorageUri.
		vscode.commands.registerCommand(commands.ToggleHostOwnershipDiagnostic, async () => {
			const next = await toggleHostOwnershipDiagnosticWorkspaceEnabled(context)
			const status = next ? "ENABLED" : "DISABLED"
			Logger.log(`[HOHOD] Workspace toggle → ${status}`)
			void vscode.window.showInformationMessage(
				`Host-ownership diagnostic: ${status}. Host-side observation will ${
					next ? "now be captured at the state-post boundary" : "stop being captured (existing records preserved)"
				}.`,
			)
		}),
		vscode.commands.registerCommand(commands.DumpHostOwnershipDiagnostic, async () => {
			try {
				const filePath = await dumpExtensionSideHostOwnershipDiagnostic(context)
				void vscode.window.showInformationMessage(`Host-ownership diagnostic: → ${filePath}.`)
			} catch (err) {
				Logger.error("[HOHOD] dump failed", err)
				void vscode.window.showErrorMessage(
					`Host-ownership dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-TASKHEADER-UNBOUND-SHADOW-AUTHORITY-RECON01-CORRECTION01-FIX01:
		// Debug commands for the bounded TaskHeader selector-input
		// diagnostic. Env-var gated (CLINEMM_DIAG_TASKHEADER_SELECTOR_INPUT_V1
		// = <truthy>); the dump command is ALWAYS reachable regardless
		// of the gate so an operator can inspect an existing ring even
		// after the diagnostic is disabled.
		//
		// REMOVAL_TRIGGER: first successful LIVE binding of
		// PUBLICATION_SHADOW_BINDING + LOCAL_SHADOW_TURNSEQ for a
		// recurrence, OR CAPTURE_INSUFFICIENT.
		vscode.commands.registerCommand(commands.DumpTaskHeaderSelectorInputDiagnostic, async () => {
			try {
				const { file, recordCount } = await dumpExtensionSideTaskHeaderSelectorInputDiagnostic(context)
				void vscode.window.showInformationMessage(
					`TaskHeader selector-input diagnostic: ${recordCount} record${recordCount === 1 ? "" : "s"} → ${file}.`,
				)
			} catch (err) {
				Logger.error("[THSICAP] dump failed", err)
				void vscode.window.showErrorMessage(
					`TaskHeader selector-input dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		vscode.commands.registerCommand(commands.ClearTaskHeaderSelectorInputDiagnostic, async () => {
			try {
				const file = await clearExtensionSideTaskHeaderSelectorInputDiagnostic(context)
				void vscode.window.showInformationMessage(`TaskHeader selector-input diagnostic: cleared → ${file}.`)
			} catch (err) {
				Logger.error("[THSICAP] clear failed", err)
				void vscode.window.showErrorMessage(
					`TaskHeader selector-input clear failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-BACKGROUND-COMMAND-OWNER-CORRELATION-CAPTURE01:
		// Debug dump command for the bounded Background Owner
		// Correlation (BOCOR) diagnostic at the Q5
		// done-without-completion decision boundary.
		// Dogfood-only (controlled by the central dogfood profile
		// resolver - no separate env-var toggle, no workspace
		// toggle). The dump command is ALWAYS reachable so an
		// operator can inspect whatever was captured even after
		// the diagnostic is disabled. The dump is unconditional
		// (does not clear the ring; matches the TSWPD / W carrier
		// / THSICAP dump != clear contract).
		//
		// REMOVAL_TRIGGER: first successful LIVE binding of the
		// LIVE cause (OC1 / OC2 / OC3) AND qualification of the
		// bounded repair, OR CAPTURE_INSUFFICIENT. Once the
		// trigger fires this command + the registry entry + the
		// package.json declaration + the dogfood-profile helper
		// + the ring module MUST be removed TOGETHER.
		vscode.commands.registerCommand(commands.DumpBackgroundOwnerCorrelation, async () => {
			try {
				const { file, recordCount } = await dumpExtensionSideBackgroundOwnerCorrelationDiagnostic(context)
				void vscode.window.showInformationMessage(
					`Background owner correlation diagnostic: ${recordCount} record${recordCount === 1 ? "" : "s"} → ${file}.`,
				)
			} catch (err) {
				Logger.error("[BOCOR] dump failed", err)
				void vscode.window.showErrorMessage(
					`Background owner correlation dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-BACKGROUND-COMMAND-LIVENESS-AUTHORITY-SPLIT01:
		// Dump command for the BJLA diagnostic. Mirrors the BOCOR
		// dump pattern: unconditional (operator can always inspect
		// captured records), dump != clear (no ring mutation).
		// REMOVAL_TRIGGER: first successful LIVE classification AND
		// qualification of the bounded repair, OR
		// CAPTURE_INSUFFICIENT.
		vscode.commands.registerCommand(commands.DumpBackgroundJobLivenessAuthority, async () => {
			try {
				const { file, recordCount, provenanceFile } =
					await dumpExtensionSideBackgroundJobLivenessAuthorityDiagnostic(context)
				void vscode.window.showInformationMessage(
					`Background job liveness authority diagnostic: ${recordCount} record${recordCount === 1 ? "" : "s"} → ${file} (+ ${provenanceFile}).`,
				)
			} catch (err) {
				Logger.error("[BJLA] dump failed", err)
				void vscode.window.showErrorMessage(
					`Background job liveness authority dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01:
		// Dump command for the CCARD diagnostic. Mirrors the BJLA /
		// BOCOR dump pattern: unconditional (operator can always
		// inspect captured records), dump != clear (no ring
		// mutation). REMOVAL_TRIGGER: first 1 -> 2 cardinality seam
		// mechanically identified AND ablation returns cardinality
		// to 1, OR CAPTURE_INSUFFICIENT, OR HALT_RED_NOT_REPRODUCED.
		vscode.commands.registerCommand(commands.DumpContinuationCardinalityAuthority, async () => {
			try {
				const { ringFile, countersFile, recordCount, totalCaptured } =
					await dumpExtensionSideContinuationCardinalityAuthorityDiagnostic(context)
				void vscode.window.showInformationMessage(
					`Continuation cardinality authority diagnostic: ${recordCount} record${recordCount === 1 ? "" : "s"} (${totalCaptured} captured across stages) → ${ringFile} (+ ${countersFile}).`,
				)
			} catch (err) {
				Logger.error("[CCARD] dump failed", err)
				void vscode.window.showErrorMessage(
					`Continuation cardinality authority dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-AUTHORITY-COUNTER-DUMP01:
		// Dump command for the SYNCHRONOUS REAL Elm authority counter
		// snapshot. Mirrors the SHADOW dump pattern: unconditional
		// (operator can always inspect whatever the runtime captured),
		// dump != clear (no counter mutation). The dump serializes
		// `getElmAuthorityCounters()` to
		// <globalStorageUri>/completion-authority-elm-authority.counters.json.
		// No toggle command — enablement is owned by
		// `initializeElmAuthorityRuntime` in dogfood-diagnostic-profile.ts
		// (UNCONDITIONAL, no env gate). The
		// message shows the same diagnostic fields a 1:1 review needs
		// (total / authorize / hold / failure / fallbackUsed /
		// decodeErrors / kernelErrors / lastDecision) so the operator
		// can tell whether the failure is provider-not-armed,
		// record-not-ingested, HOLD-observed-but-ignored, or
		// fallback/default authorize — without opening the JSON.
		// REMOVAL_TRIGGER: PASS_LIVE_ELM_AUTHORITY with
		// operator-rendered 1:1 live correspondence AND the cause is
		// RED on HOLD/FAILURE for operator review, OR successor
		// evidence supersedes.
		vscode.commands.registerCommand(commands.DumpCompletionAuthorityElmAuthority, async () => {
			try {
				const { countersFile, counters } = await dumpExtensionSideElmAuthorityCounters(context)
				void vscode.window.showInformationMessage(
					`Completion authority Elm authority: total=${counters.total} authorize=${counters.authorize} hold=${counters.hold} failure=${counters.failure} fallbackUsed=${counters.fallbackUsed} decodeErrors=${counters.decodeErrors} kernelErrors=${counters.kernelErrors} lastDecision=${counters.lastDecision ?? "null"} → ${countersFile}.`,
				)
			} catch (err) {
				Logger.error("[ELM-AUTHORITY] dump failed", err)
				void vscode.window.showErrorMessage(
					`Completion authority Elm authority dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION01-LIVE-CALLBACK-OUTCOME:
		// Dump command for the LIVE callback-outcome counter diagnostic.
		// Mirrors the CCARD / SHADOW / ELM-AUTHORITY dump pattern:
		// unconditional (operator can always inspect whatever the
		// runtime captured), dump != clear (no counter mutation).
		// The dump serializes the LIVE callback-outcome counter
		// snapshot to
		// <globalStorageUri>/completion-continuation-delivery.counters.json.
		// REMOVAL_TRIGGER: first of (a) root cause isolated, (b)
		// capture insufficient, (c) successor evidence supersedes.
		vscode.commands.registerCommand(commands.DumpCompletionContinuationDelivery, async () => {
			try {
				const { countersFile, counters } = await dumpExtensionSideCompletionContinuationDeliveryCounters(context)
				void vscode.window.showInformationMessage(
					`Completion continuation delivery: callbackEntered=${counters.callbackEntered} activeSessionMissing=${counters.activeSessionMissing} sessionIdMismatch=${counters.sessionIdMismatch} sdkHostSendEntered=${counters.sdkHostSendEntered} delivered=${counters.delivered} rejected=${counters.rejected} sessionGone=${counters.sessionGone} noHeldJobIds=${counters.noHeldJobIds} sendThrew=${counters.sendThrew} lastOutcome=${counters.lastOutcome ?? "null"} lastRequestedSessionMatched=${counters.lastRequestedSessionMatched === null ? "null" : counters.lastRequestedSessionMatched} pendingPromptEnqueuedObserved=${counters.pendingPromptEnqueuedObserved === null ? "null" : counters.pendingPromptEnqueuedObserved} → ${countersFile}.`,
				)
			} catch (err) {
				Logger.error("[CONT-CONT-DELIVERY] dump failed", err)
				void vscode.window.showErrorMessage(
					`Completion continuation delivery dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-COMPLETION-CONTINUATION-DELIVERY-SEAM01-CORRECTION03-LIVE-UPSTREAM-CALLBACK-DISCRIMINATOR:
		// Dump command for the LIVE upstream-discriminator counter
		// (U0..U11). Mirrors the CCARD / CCDO / SHADOW /
		// ELM-AUTHORITY dump pattern: unconditional (operator can
		// always inspect whatever the runtime captured),
		// dump != clear (no counter mutation). The dump
		// serializes the LIVE upstream-discriminator counter
		// snapshot to
		// <globalStorageUri>/completion-continuation-upstream.counters.json.
		// REMOVAL_TRIGGER: first of (a) root cause isolated (LIVE
		// classifies an exact U<n>), (b) capture insufficient,
		// (c) successor evidence supersedes.
		vscode.commands.registerCommand(commands.DumpCompletionContinuationUpstream, async () => {
			try {
				const { countersFile, counters } = await dumpExtensionSideCompletionContinuationUpstreamCounters(context)
				void vscode.window.showInformationMessage(
					`Completion continuation upstream: totalAgentTurnDoneNotifications=${counters.totalAgentTurnDoneNotifications} notifyAgentTurnDoneEntered=${counters.notifyAgentTurnDoneEntered} reevaluateEntered=${counters.reevaluateEntered} markerMissing=${counters.markerMissing} markerPresent=${counters.markerPresent} sessionMismatch=${counters.sessionMismatch} taskMismatch=${counters.taskMismatch} epochMismatch=${counters.epochMismatch} outstandingAutonomousWork=${counters.outstandingAutonomousWork} ownerStillRunning=${counters.ownerStillRunning} unconsumedTerminalCountPositive=${counters.unconsumedTerminalCountPositive} unconsumedTerminalCountLast=${counters.unconsumedTerminalCountLast === null ? "null" : counters.unconsumedTerminalCountLast} enqueueIfHeldEntered=${counters.enqueueIfHeldEntered} heldJobIdsEmpty=${counters.heldJobIdsEmpty} heldJobIdsNonEmpty=${counters.heldJobIdsNonEmpty} heldJobIdsCountLast=${counters.heldJobIdsCountLast === null ? "null" : counters.heldJobIdsCountLast} dedupeSuppressed=${counters.dedupeSuppressed} dedupePermitted=${counters.dedupePermitted} enqueueCompletionContinuationInvoked=${counters.enqueueCompletionContinuationInvoked} lastStopReason=${counters.lastStopReason ?? "null"} lastRequestedSessionMatched=${counters.lastRequestedSessionMatched === null ? "null" : counters.lastRequestedSessionMatched} → ${countersFile}.`,
				)
			} catch (err) {
				Logger.error("[CONT-CONT-UPSTREAM] dump failed", err)
				void vscode.window.showErrorMessage(
					`Completion continuation upstream dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-EXTENSION-HOST-SESSION-EVENT-HOTLOOP01:
		// Dump command for the EHLOOP01 counter diagnostic. Mirrors
		// the BJLA / BOCOR / CCARD dump pattern: unconditional
		// (operator can always inspect captured counters), dump !=
		// clear (no counter mutation). REMOVAL_TRIGGER: extension-host
		// hot-loop repair GREEN on LIVE qualification, OR
		// CAPTURE_INSUFFICIENT, OR HALT_CAUSE_NOT_ESTABLISHED.
		vscode.commands.registerCommand(commands.DumpExtensionHostHotloopDiagnostic, async () => {
			try {
				const { file } = await dumpExtensionSideExtensionHostHotloopDiagnostic(context)
				void vscode.window.showInformationMessage(`Extension host hotloop diagnostic counters dumped to ${file}.`)
			} catch (err) {
				Logger.error("[EHLOOP] dump failed", err)
				void vscode.window.showErrorMessage(
					`Extension host hotloop diagnostic dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-CANCEL-LIVENESS-DISCRIMINATOR01: dump command
		// for the cancel-liveness counter diagnostic. Mirrors the
		// EHLOOP / BJLA / BOCOR / CCARD / TSWPD / THSICAP dump
		// pattern: unconditional (operator can always inspect
		// captured counters), dump != clear (no counter mutation).
		// REMOVAL_TRIGGER: discriminated boundary confirmed + fix
		// GREEN on LIVE qualification, OR CAPTURE_INSUFFICIENT.
		vscode.commands.registerCommand(commands.DumpCancelLivenessDiagnostic, async () => {
			try {
				const { file } = await dumpExtensionSideCancelLivenessDiagnostic(context)
				void vscode.window.showInformationMessage(`Cancel liveness diagnostic counters dumped to ${file}.`)
			} catch (err) {
				Logger.error("[CANCELLIVENESS] dump failed", err)
				void vscode.window.showErrorMessage(
					`Cancel liveness diagnostic dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-CLINEMM-COMPLETION-AUTHORITY-SESSION-LIFECYCLE01 — CALLER-REASON DISCRIMINATOR.
		// Dump command for the lifecycle-clear recorder. Mirrors the
		// CCARD / CCDO / CCDSO / CCNTUP / EHLOOP / ELM-SHADOW /
		// ELM-AUTHORITY dump pattern: unconditional (operator can
		// always inspect whatever the recorder captured), dump != clear
		// (no snapshot mutation). The dump serializes the lifecycle
		// clear snapshot (getLifecycleClearSnapshot) to
		// <globalStorageUri>/lifecycle-clear.counters.json.
		// REMOVAL_TRIGGER: first of (a) root cause isolated (LIVE
		// classifies an exact lastClearReason), (b) capture insufficient
		// (successor counter design required), (c) successor evidence
		// supersedes. Once the trigger fires this adapter + the
		// registry entry + the package.json declaration + the
		// extension.ts handler + the production recorder MUST be
		// removed TOGETHER.
		vscode.commands.registerCommand(commands.DumpLifecycleClear, async () => {
			try {
				const { countersFile, snapshot } = await dumpExtensionSideLifecycleClearSnapshot(context)
				void vscode.window.showInformationMessage(
					`Lifecycle clear: enabled=${snapshot.enabled} total=${snapshot.total} lastClearReason=${snapshot.lastClearReason ?? "null"} lastUnrecognizedReason=${snapshot.lastUnrecognizedReason ?? "null"} → ${countersFile}.`,
				)
			} catch (err) {
				Logger.error("[LIFECYCLE-CLEAR] dump failed", err)
				void vscode.window.showErrorMessage(
					`Lifecycle clear dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
		// ACT-MYC-CLINEMM-PRIME-LIVE-DIAG-DUMP-COMMAND-SURFACE01:
		// Debug dump command for the MYC prime live diagnostic. Mirrors
		// the CCARD / CCDO / CCDSO / CCNTUP / EHLOOP / ELM-SHADOW /
		// ELM-AUTHORITY / Lifecycle-Clear dump pattern: unconditional
		// (operator can always inspect whatever the recorder captured,
		// even after the diagnostic was disabled), dump != clear (no
		// snapshot mutation). The dump serializes the existing
		// `getMycPrimeLiveDiag(sessionId)` snapshot for the currently
		// ACTIVE ClineMM session to
		// <globalStorageUri>/myc-prime-live.counters.json. The sessionId
		// is resolved from the active webview's controller task so the
		// dump binds the operator's "task I just ran" to the diagnostic
		// snapshot — manually typing the session id would weaken the
		// exact identity proof MYC03 needs. The recorder gates
		// internally via `isMycPrimeLiveDiagEnabled()` (set by
		// `applyMycPrimeLiveDiagDiagnosticProfile` from the central
		// dogfood profile resolver at activation) — no toggle / enable
		// command. REMOVAL_TRIGGER: first successful LIVE binding of
		// MYC03, OR CAPTURE_INSUFFICIENT, OR successor evidence
		// supersedes. Once the trigger fires this handler + the
		// registry entry + the package.json declaration + the host dump
		// runtime MUST be removed TOGETHER.
		vscode.commands.registerCommand(commands.DumpMycPrimeLiveDiagnostic, async () => {
			try {
				const activeWebview = WebviewProvider.getVisibleInstance()
				const sessionId = activeWebview?.controller?.task?.taskId
				const { countersFile, result } = await dumpExtensionSideMycPrimeLiveDiag(context, sessionId)
				const status = result.sessionIdPresent
					? result.snapshotPresent
						? "snapshot_present"
						: "snapshot_absent"
					: "no_active_session"
				const sessionLabel = sessionId ?? "none"
				void vscode.window.showInformationMessage(
					`MYC prime live diag: sessionId=${sessionLabel} status=${status} → ${countersFile}.`,
				)
			} catch (err) {
				Logger.error("[MYC-PRIME-LIVE-DIAG] dump failed", err)
				void vscode.window.showErrorMessage(
					`MYC prime live diag dump failed: ${err instanceof Error ? err.message : String(err)}`,
				)
			}
		}),
	)

	// Listen for secrets changes (cross-window login/logout sync).
	// NOTE: Credentials now live in providers.json (single source of truth).
	// This listener catches legacy secrets.json writes from older windows and
	// triggers a re-read from providers.json via restoreRefreshTokenAndRetrieveAuthInfo().
	const unsubSecrets = storageContext.secrets.onDidChange((event) => {
		if (event.key === "cline:clineAccountId") {
			const secretValue = storageContext.secrets.get<string>(event.key)
			const activeWebview = WebviewProvider.getVisibleInstance()
			const controller = activeWebview?.controller

			const authService = AuthService.getInstance(controller)
			if (secretValue) {
				// Secret was added or updated - restore auth info (login from another window)
				authService?.restoreRefreshTokenAndRetrieveAuthInfo()
			} else {
				// Secret was removed - handle logout for all windows
				authService?.handleDeauth(LogoutReason.CROSS_WINDOW_SYNC)
			}
		}
	})
	context.subscriptions.push({ dispose: unsubSecrets })

	Logger.log(`[Cline] extension activated in ${performance.now() - activationStartTime} ms`)

	return createClineAPI(webview.controller)
}

async function showJupyterPromptInput(title: string, placeholder: string): Promise<string | undefined> {
	return new Promise((resolve) => {
		const quickPick = vscode.window.createQuickPick()
		quickPick.title = title
		quickPick.placeholder = placeholder
		quickPick.ignoreFocusOut = true

		// Allow free text input
		quickPick.canSelectMany = false

		let userInput = ""

		quickPick.onDidChangeValue((value) => {
			userInput = value
			// Update items to show the current input
			if (value) {
				quickPick.items = [
					{
						label: "$(check) Use this prompt",
						detail: value,
						alwaysShow: true,
					},
				]
			} else {
				quickPick.items = []
			}
		})

		quickPick.onDidAccept(() => {
			if (userInput) {
				resolve(userInput)
				quickPick.hide()
			}
		})

		quickPick.onDidHide(() => {
			if (!userInput) {
				resolve(undefined)
			}
			quickPick.dispose()
		})

		quickPick.show()
	})
}

function setupHostProvider(context: ExtensionContext) {
	const outputChannel = registerClineOutputChannel(context)
	outputChannel.appendLine("[Cline] Setting up VS Code host...")

	const createWebview = () => new VscodeWebviewProvider(context)
	const createEditPreview = () => new VscodeEditPreview()
	const createCommentReview = () => getVscodeCommentReviewController()

	const getCallbackUrl = async (path: string, _preferredPort?: number) => {
		const scheme = vscode.env.uriScheme || "vscode"
		const callbackUri = vscode.Uri.parse(`${scheme}://${context.extension.id}${path}`)

		if (vscode.env.uiKind === vscode.UIKind.Web) {
			// In VS Code Web (Codespaces, code serve-web), vscode:// URIs redirect to the
			// desktop app instead of staying in the browser. Use asExternalUri to convert
			// to a web-reachable HTTPS URL that routes back to the extension's URI handler.
			const externalUri = await vscode.env.asExternalUri(callbackUri)
			return externalUri.toString(true)
		}

		// In regular desktop VS Code, use the vscode:// URI protocol handler directly.
		return callbackUri.toString(true)
	}
	HostProvider.initialize(
		createWebview,
		createEditPreview,
		createCommentReview,
		vscodeHostBridgeClient,
		() => {}, // No-op logger, logging is handled via HostProvider.env.debugLog
		getCallbackUrl,
		getBinaryLocation,
		context.extensionUri.fsPath,
		context.globalStorageUri.fsPath,
	)
}

function getUriPath(url: string): string | undefined {
	try {
		return new URL(url).pathname
	} catch {
		return undefined
	}
}

async function openClineSidebarForTaskUri(): Promise<void> {
	const sidebarWaitTimeoutMs = 3000
	const sidebarWaitIntervalMs = 50

	await vscode.commands.executeCommand(`${ExtensionRegistryInfo.views.Sidebar}.focus`)

	const startedAt = Date.now()
	while (Date.now() - startedAt < sidebarWaitTimeoutMs) {
		if (WebviewProvider.getVisibleInstance()) {
			return
		}
		await new Promise((resolve) => setTimeout(resolve, sidebarWaitIntervalMs))
	}

	Logger.warn("Task URI handling timed out waiting for Cline sidebar visibility")
}

async function getBinaryLocation(name: string): Promise<string> {
	// The only binary currently supported is the rg binary from the VSCode installation.
	if (!name.startsWith("rg")) {
		throw new Error(`Binary '${name}' is not supported`)
	}

	const checkPath = async (pkgFolder: string) => {
		const fullPathResult = workspaceResolver.resolveWorkspacePath(
			vscode.env.appRoot,
			path.join(pkgFolder, name),
			"Services.ripgrep.getBinPath",
		)
		const fullPath = typeof fullPathResult === "string" ? fullPathResult : fullPathResult.absolutePath
		return (await fileExistsAtPath(fullPath)) ? fullPath : undefined
	}

	// VS Code 1.122.0 (microsoft/vscode#317978 et al.) migrated from @vscode/ripgrep
	// to @vscode/ripgrep-universal, which ships per-platform/arch subdirectories.
	// Probe the new layout first; fall back to the legacy paths for ≤1.121.x.
	const platformArch = `${process.platform}-${process.arch}`
	const binPath =
		(await checkPath(`node_modules/@vscode/ripgrep-universal/bin/${platformArch}/`)) ||
		(await checkPath(`node_modules.asar.unpacked/@vscode/ripgrep-universal/bin/${platformArch}/`)) ||
		(await checkPath("node_modules/@vscode/ripgrep/bin/")) ||
		(await checkPath("node_modules/vscode-ripgrep/bin")) ||
		(await checkPath("node_modules.asar.unpacked/vscode-ripgrep/bin/")) ||
		(await checkPath("node_modules.asar.unpacked/@vscode/ripgrep/bin/"))
	if (!binPath) {
		throw new Error("Could not find ripgrep binary")
	}
	return binPath
}

// This method is called when your extension is deactivated
export async function deactivate() {
	// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01: checkpoint the
	// completion-incident capsules on extension-host shutdown so an
	// anomalous capsule survives the restart. The write is
	// FIRE-AND-FORGET and its failure is counted (and reported in the
	// bundle manifest), never thrown into the shutdown path.
	if (completionIncidentCheckpointContext) {
		void checkpointCompletionIncidentCapsules(completionIncidentCheckpointContext).then((result) => {
			if (!result.succeeded) {
				Logger.warn(`[CIFR] completion-incident checkpoint failed: ${result.error ?? "unknown"}`)
			}
		})
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
		// persist the incident-scoped artifacts on extension-host
		// shutdown so an incident survives the restart. The write is
		// FIRE-AND-FORGET and its failure is counted, never thrown into
		// the shutdown path.
		persistRetainedAutomaticIncidents(completionIncidentCheckpointContext)
	}
	// Dispose Non-VSCode-specific services
	try {
		await tearDown()
	} finally {
		// VSCode-specific services
		disposeVscodeCommentReviewController()
	}
}

// TODO: Find a solution for automatically removing DEV related content from production builds.
//  This type of code is fine in production to keep. We just will want to remove it from production builds
//  to bring down built asset sizes.
//
// This is a workaround to reload the extension when the source code changes
// since vscode doesn't support hot reload for extensions
const IS_DEV = process.env.IS_DEV === "true"
const DEV_WORKSPACE_FOLDER = process.env.DEV_WORKSPACE_FOLDER

// Set up development mode file watcher
if (IS_DEV) {
	assert(DEV_WORKSPACE_FOLDER, "DEV_WORKSPACE_FOLDER must be set in development")
	const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(DEV_WORKSPACE_FOLDER, "src/**/*"))

	watcher.onDidChange(({ scheme, path }) => {
		Logger.info(`${scheme} ${path} changed. Reloading VSCode...`)

		vscode.commands.executeCommand("workbench.action.reloadWindow")
	})
}

// VSCode-specific storage migrations
async function cleanupLegacyVSCodeStorage(context: ExtensionContext): Promise<void> {
	try {
		await cleanupOldApiKey(context)
		// Migrate is not done if the new storage does not have the lastShownAnnouncementId flag
		const hasMigrated = context.globalState.get("lastShownAnnouncementId")
		if (hasMigrated !== undefined) {
			return
		}

		Logger.info("[VS Code Storage Migrations] Starting")

		// Migrate custom instructions to global Cline rules (one-time cleanup)
		await migrateCustomInstructionsToGlobalRules(context)

		// Migrate welcomeViewCompleted setting based on existing API keys (one-time cleanup)
		await migrateWelcomeViewCompleted(context)

		// Migrate workspace storage values back to global storage (reverting previous migration)
		await migrateWorkspaceToGlobalStorage(context)

		// Ensure taskHistory.json exists and migrate legacy state (runs once)
		await migrateTaskHistoryToFile(context)

		// Clean up MCP marketplace catalog from global state (moved to disk cache)
		await cleanupMcpMarketplaceCatalogFromGlobalState(context)

		// lastShownAnnouncementId will be set when announcement is shown
		// after activation so we don't need to set it here.

		Logger.info("[VS Code Storage Migrations] Completed")
	} catch (error) {
		Logger.warn(`[VS Code Storage Migrations] Failed${error instanceof Error ? `: ${error.message}` : ""}`)
	}
}
