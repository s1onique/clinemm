import type { TemporaryExternalPathAuthority } from "@cline/core"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { DEFAULT_BROWSER_SETTINGS } from "@shared/BrowserSettings"
import { DEFAULT_PLATFORM, type ExtensionState } from "@shared/ExtensionMessage"
import {
	disablePostTerminalAuthorityDiagnostic,
	enablePostTerminalAuthorityDiagnostic,
	getPostTerminalAuthorityDiagnosticRecords,
	isPostTerminalAuthorityDiagnosticEnabled,
	type PostTerminalAuthorityCaptureKind,
	type PostTerminalAuthoritySnapshot,
	recordPostTerminalAuthoritySnapshot,
} from "@shared/post-terminal-authority-diagnostic"

// ============================================================================
// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C1
//
// Pure helper that builds a PostTerminalAuthoritySnapshot for the webview side.
// The webview does NOT have the `ArbiterSnapshot` shape on the wire (the
// shadow lives only in the extension host), so the shadow-derived fields
// are simply absent on the webview side. The legacy turnStateTracker,
// thinkingPresentation, taskHeaderPresentation, taskTelemetry, and the
// post-reducer `newState` are captured here.
//
// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C2-CORRECTION01-REPLICA-TRUTH:
// The webview NEVER derives the push ID independently. It reads
// `rawStateData._ptadPushId` (the extension's monotonic push counter
// stamped into the wire payload) and propagates it verbatim into the
// diagnostic record so `_ptadPushId` equality proves same-push
// correlation across the realm boundary. When PTAD is disabled the
// field is undefined on the wire and the diagnostic record carries
// `undefined`.
//
// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-POST-TERMINAL-AUTHORITY-SPLIT-C2-CORRECTION02-RAW-INCOMING-TRUTH:
// This helper is the SINGLE capture-site factory. It stamps
// `rawIncoming*` from `rawStateData` and `applied*` (and the existing
// `legacyPhase`/`legacySeq` / `thinkingPresentation` /
// `taskHeaderPresentation` / `taskTelemetry`)
// from `newState` so a single dump correlates raw + applied truth on
// the same `_ptadPushId`. For captureKinds where one side is not
// meaningful (e.g. `webview-raw-incoming` has no `applied*` because the
// reducer has not run yet), the corresponding fields are simply absent.
//
// The capture is OPT-IN: the diagnostic is a complete no-op when
// isPostTerminalAuthorityDiagnosticEnabled("webview") === false.
// ============================================================================
function buildWebviewSnapshot(
	newState: ExtensionState,
	rawStateData: ExtensionState,
	captureKind: PostTerminalAuthorityCaptureKind,
): PostTerminalAuthoritySnapshot {
	// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-POST-TERMINAL-AUTHORITY-SPLIT-C2-CORRECTION02-RAW-INCOMING-TRUTH:
	// Raw incoming payload fields, read from `rawStateData` BEFORE the
	// reducer mutates it. These are stamped on BOTH the raw and the
	// applied capture so a single dump correlates them.
	const rawIncomingLegacyPhase = rawStateData.turnState?.phase
	const rawIncomingLegacySeq = rawStateData.turnState?.seq
	const rawIncomingThinkingPresentation = rawStateData.thinkingPresentation
	const rawIncomingTaskHeaderPresentation = rawStateData.taskHeaderPresentation
	const rawIncomingTaskTelemetry = rawStateData.taskTelemetry

	// The `webview-raw-incoming` capture is stamped BEFORE the reducer
	// runs, so `newState` is the same `rawStateData` we already received
	// and the post-reducer `applied*` aliases are meaningless on this
	// record. We still emit `legacyPhase`/`legacySeq` as `undefined` so
	// the type stays uniform; the explicit `appliedLegacyPhase` /
	// `appliedLegacySeq` fields are omitted on the raw capture.
	const isRaw = captureKind === "webview-raw-incoming"

	return {
		origin: "webview",
		captureKind,
		stateVersion: newState.stateVersion ?? rawStateData.stateVersion ?? 0,
		_ptadPushId: newState._ptadPushId ?? rawStateData._ptadPushId,
		capturedAt: Date.now(),
		epoch: newState.epoch ?? rawStateData.epoch,
		sessionId: undefined,
		taskId: newState.currentTaskItem?.id,
		// Post-reducer applied values (the legacy contract).
		legacyPhase: isRaw ? undefined : newState.turnState?.phase,
		legacySeq: isRaw ? undefined : newState.turnState?.seq,
		legacyAnchorTs: isRaw ? undefined : newState.turnState?.anchorTs,
		// Explicit applied view, identical to legacyPhase / legacySeq
		// but self-documenting for forensic analysis.
		appliedLegacyPhase: isRaw ? undefined : newState.turnState?.phase,
		appliedLegacySeq: isRaw ? undefined : newState.turnState?.seq,
		thinkingPresentation: isRaw ? undefined : newState.thinkingPresentation,
		taskHeaderPresentation: isRaw ? undefined : newState.taskHeaderPresentation,
		taskTelemetry: isRaw ? undefined : newState.taskTelemetry,
		// Raw incoming view (always stamped on both raw and applied records).
		rawIncomingLegacyPhase,
		rawIncomingLegacySeq,
		rawIncomingThinkingPresentation,
		rawIncomingTaskHeaderPresentation,
		rawIncomingTaskTelemetry,
		// ACT-CLINEMM-APPLICATION-OWNERSHIP-CONTROL-COHERENCE01-LIVE-CAPTURE01:
		// Tail-identity capture on the webview-committed record (the
		// AUTHORITATIVE React-committed view). Identity only — no bodies.
		// Pairs with the action-buttons / input-section captures so a
		// single dump correlates the message tail with TaskHeader /
		// Thinking / button config at the SAME committed identity.
		messageTail:
			Array.isArray(newState.clineMessages) && newState.clineMessages.length > 0
				? ((m) => ({
						ts: m.ts,
						type: m.type,
						ask: m.type === "ask" ? m.ask : undefined,
						say: m.type === "say" ? m.say : undefined,
						partial: m.partial,
						seq: m.seq,
						epoch: m.epoch,
					}))(newState.clineMessages[newState.clineMessages.length - 1])
				: undefined,
	}
}

import { DEFAULT_MCP_DISPLAY_MODE } from "@shared/McpDisplayMode"
import type { UserInfo } from "@shared/proto/cline/account"
import { EmptyRequest } from "@shared/proto/cline/common"
import type { OpenRouterCompatibleModelInfo, ProviderModelsResponse } from "@shared/proto/cline/models"
import { OnboardingModelGroup, type TerminalProfile } from "@shared/proto/cline/state"
import { convertProtoToClineMessage } from "@shared/proto-conversions/cline-message"
import { convertProtoMcpServersToMcpServers } from "@shared/proto-conversions/mcp/mcp-server-conversion"
import { fromProtobufModels } from "@shared/proto-conversions/models/typeConversion"
import type React from "react"
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import {
	type ModelInfo,
	openRouterDefaultModelId,
	openRouterDefaultModelInfo,
	requestyDefaultModelId,
	requestyDefaultModelInfo,
} from "../../../src/shared/api"
import { Environment } from "../../../src/shared/config-types"
import type { McpServer, McpViewTab } from "../../../src/shared/mcp"
import {
	applyPresentationProjections,
	createReplicaState,
	type ReplicaState,
	applyMessage as reducerApplyMessage,
	applyStateSnapshot as reducerApplyStateSnapshot,
} from "../components/chat/chat-view/messageReducer"
import {
	createSettingsNavigationRequest,
	type SettingsNavigationRequest,
	type SettingsNavigationTarget,
} from "../components/settings/settingsTargets"
import { McpServiceClient, ModelsServiceClient, StateServiceClient, UiServiceClient } from "../services/grpc-client"

export type ProviderId = string

interface ProviderModelsState {
	providerId: ProviderId
	models: Record<string, ModelInfo>
	defaultModelId: string
	configFingerprint: string
	requestId: string
	source?: string
	fetchedAt: number
	isLoading: boolean
	isStale: boolean
	error?: string
}

export interface ExtensionStateContextType extends ExtensionState {
	didHydrateState: boolean
	showWelcome: boolean
	onboardingModels: OnboardingModelGroup | undefined
	openRouterModels: Record<string, ModelInfo>
	vercelAiGatewayModels: Record<string, ModelInfo>
	hicapModels: Record<string, ModelInfo>
	liteLlmModels: Record<string, ModelInfo>
	openAiModels: string[]
	requestyModels: Record<string, ModelInfo>
	groqModels: Record<string, ModelInfo>
	basetenModels: Record<string, ModelInfo>
	huggingFaceModels: Record<string, ModelInfo>
	providerModelsByProvider: Partial<Record<ProviderId, ProviderModelsState>>
	latestModelRequestIdByProvider: Partial<Record<ProviderId, string>>
	mcpServers: McpServer[]
	totalTasksSize: number | null
	lastDismissedCliBannerVersion: number
	dismissedBanners?: Array<{ bannerId: string; dismissedAt: number }>

	availableTerminalProfiles: TerminalProfile[]

	// View state
	showMarketplace: boolean
	showMcp: boolean
	mcpTab?: McpViewTab
	showSettings: boolean
	settingsNavigationRequest?: SettingsNavigationRequest
	settingsInitialModelTab?: "recommended" | "free"
	showHistory: boolean
	showAccount: boolean
	showWorktrees: boolean
	showAnnouncement: boolean
	expandTaskHeader: boolean

	// Setters
	setShowAnnouncement: (value: boolean) => void
	setShouldShowAnnouncement: (value: boolean) => void
	setMcpServers: (value: McpServer[]) => void
	setRequestyModels: (value: Record<string, ModelInfo>) => void
	setGroqModels: (value: Record<string, ModelInfo>) => void
	setBasetenModels: (value: Record<string, ModelInfo>) => void
	setHuggingFaceModels: (value: Record<string, ModelInfo>) => void
	setGlobalClineRulesToggles: (toggles: Record<string, boolean>) => void
	setLocalClineRulesToggles: (toggles: Record<string, boolean>) => void
	setLocalCursorRulesToggles: (toggles: Record<string, boolean>) => void
	setLocalWindsurfRulesToggles: (toggles: Record<string, boolean>) => void
	setLocalAgentsRulesToggles: (toggles: Record<string, boolean>) => void
	setLocalWorkflowToggles: (toggles: Record<string, boolean>) => void
	setGlobalWorkflowToggles: (toggles: Record<string, boolean>) => void
	setGlobalSkillsToggles: (toggles: Record<string, boolean>) => void
	setLocalSkillsToggles: (toggles: Record<string, boolean>) => void
	setRemoteRulesToggles: (toggles: Record<string, boolean>) => void
	setRemoteWorkflowToggles: (toggles: Record<string, boolean>) => void
	setTotalTasksSize: (value: number | null) => void
	setExpandTaskHeader: (value: boolean) => void
	setShowWelcome: (value: boolean) => void
	setOnboardingModels: (value: OnboardingModelGroup | undefined) => void
	startProviderModelsRequest: (providerId: ProviderId, requestId: string) => void
	applyProviderModelsResponse: (response: ProviderModelsResponse) => void

	// Refresh functions
	refreshOpenRouterModels: () => void
	refreshVercelAiGatewayModels: () => void
	refreshHicapModels: () => void
	refreshLiteLlmModels: () => Promise<void>
	setUserInfo: (userInfo?: UserInfo) => void

	// Navigation state setters
	setShowMarketplace: (value: boolean) => void
	setShowMcp: (value: boolean) => void
	setMcpTab: (tab?: McpViewTab) => void

	// Navigation functions
	navigateToMarketplace: () => void
	navigateToMcp: (tab?: McpViewTab) => void
	navigateToSettings: (targetSection?: SettingsNavigationTarget) => void
	navigateToSettingsModelPicker: (opts: {
		targetSection?: SettingsNavigationTarget
		initialModelTab?: "recommended" | "free"
	}) => void
	navigateToHistory: () => void
	navigateToAccount: () => void
	navigateToWorktrees: () => void
	navigateToChat: () => void

	// Hide functions
	hideSettings: () => void
	hideHistory: () => void
	hideAccount: () => void
	hideWorktrees: () => void
	hideAnnouncement: () => void
	closeMarketplaceView: () => void
	closeMcpView: () => void

	// Event callbacks
}

export const ExtensionStateContext = createContext<ExtensionStateContextType | undefined>(undefined)

export const ExtensionStateContextProvider: React.FC<{
	children: React.ReactNode
}> = ({ children }) => {
	// UI view state
	const [showMarketplace, setShowMarketplace] = useState(false)
	const [showMcp, setShowMcp] = useState(false)
	const [mcpTab, setMcpTab] = useState<McpViewTab | undefined>(undefined)
	const [showSettings, setShowSettings] = useState(false)
	const [settingsNavigationRequest, setSettingsNavigationRequest] = useState<SettingsNavigationRequest | undefined>(undefined)
	const [settingsInitialModelTab, setSettingsInitialModelTab] = useState<"recommended" | "free" | undefined>(undefined)
	const [showHistory, setShowHistory] = useState(false)
	const [showAccount, setShowAccount] = useState(false)
	const [showWorktrees, setShowWorktrees] = useState(false)
	const [showAnnouncement, setShowAnnouncement] = useState(false)

	// Helper for MCP view
	const closeMcpView = useCallback(() => {
		setShowMcp(false)
		setMcpTab(undefined)
	}, [setShowMcp, setMcpTab])
	const closeMarketplaceView = useCallback(() => {
		setShowMarketplace(false)
	}, [])

	// Hide functions
	const hideSettings = useCallback(() => {
		setShowSettings(false)
		setSettingsNavigationRequest(undefined)
		setSettingsInitialModelTab(undefined)
	}, [])
	const hideHistory = useCallback(() => setShowHistory(false), [setShowHistory])
	const hideAccount = useCallback(() => setShowAccount(false), [setShowAccount])
	const hideWorktrees = useCallback(() => setShowWorktrees(false), [setShowWorktrees])
	const hideAnnouncement = useCallback(() => setShowAnnouncement(false), [setShowAnnouncement])

	// Navigation functions
	const navigateToMcp = useCallback(
		(tab?: McpViewTab) => {
			setShowSettings(false)
			setShowHistory(false)
			setShowAccount(false)
			setShowWorktrees(false)
			closeMcpView()
			if (tab) {
				setMcpTab(tab)
			}
			setShowMarketplace(true)
		},
		[closeMcpView, setMcpTab, setShowSettings, setShowHistory, setShowAccount, setShowWorktrees],
	)

	const navigateToMarketplace = useCallback(() => {
		setShowSettings(false)
		closeMcpView()
		setShowHistory(false)
		setShowAccount(false)
		setShowWorktrees(false)
		setShowMarketplace(true)
	}, [closeMcpView])

	const navigateToSettings = useCallback(
		(targetSection?: SettingsNavigationTarget) => {
			closeMarketplaceView()
			setShowHistory(false)
			closeMcpView()
			setShowAccount(false)
			setShowWorktrees(false)
			setSettingsNavigationRequest(targetSection ? createSettingsNavigationRequest(targetSection) : undefined)
			setSettingsInitialModelTab(undefined)
			setShowSettings(true)
		},
		[closeMarketplaceView, closeMcpView],
	)

	const navigateToSettingsModelPicker = useCallback(
		(opts: { targetSection?: SettingsNavigationTarget; initialModelTab?: "recommended" | "free" }) => {
			closeMarketplaceView()
			setShowHistory(false)
			closeMcpView()
			setShowAccount(false)
			setShowWorktrees(false)
			setSettingsNavigationRequest(opts.targetSection ? createSettingsNavigationRequest(opts.targetSection) : undefined)
			setSettingsInitialModelTab(opts.initialModelTab)
			setShowSettings(true)
		},
		[closeMarketplaceView, closeMcpView],
	)

	const navigateToHistory = useCallback(() => {
		closeMarketplaceView()
		setShowSettings(false)
		closeMcpView()
		setShowAccount(false)
		setShowWorktrees(false)
		setShowHistory(true)
	}, [closeMarketplaceView, setShowSettings, closeMcpView, setShowAccount, setShowWorktrees, setShowHistory])

	const navigateToAccount = useCallback(() => {
		closeMarketplaceView()
		setShowSettings(false)
		closeMcpView()
		setShowHistory(false)
		setShowWorktrees(false)
		setShowAccount(true)
	}, [closeMarketplaceView, setShowSettings, closeMcpView, setShowHistory, setShowWorktrees, setShowAccount])

	const navigateToWorktrees = useCallback(() => {
		closeMarketplaceView()
		setShowSettings(false)
		closeMcpView()
		setShowHistory(false)
		setShowAccount(false)
		setShowWorktrees(true)
	}, [closeMarketplaceView, setShowSettings, closeMcpView, setShowHistory, setShowAccount, setShowWorktrees])

	const navigateToChat = useCallback(() => {
		closeMarketplaceView()
		setShowSettings(false)
		closeMcpView()
		setShowHistory(false)
		setShowAccount(false)
		setShowWorktrees(false)
	}, [closeMarketplaceView, setShowSettings, closeMcpView, setShowHistory, setShowAccount, setShowWorktrees])

	const [state, setState] = useState<ExtensionState>({
		version: "",
		clineMessages: [],
		queuedPrompts: [],
		taskHistory: [],
		shouldShowAnnouncement: false,
		autoApprovalSettings: DEFAULT_AUTO_APPROVAL_SETTINGS,
		browserSettings: DEFAULT_BROWSER_SETTINGS,
		preferredLanguage: "English",
		mode: "act",
		platform: DEFAULT_PLATFORM,
		environment: Environment.production,
		telemetrySetting: "unset",
		distinctId: "",
		planActSeparateModelsSetting: true,
		enableCheckpointsSetting: true,
		mcpDisplayMode: DEFAULT_MCP_DISPLAY_MODE,
		globalClineRulesToggles: {},
		localClineRulesToggles: {},
		localCursorRulesToggles: {},
		localWindsurfRulesToggles: {},
		localAgentsRulesToggles: {},
		localWorkflowToggles: {},
		globalWorkflowToggles: {},
		shellIntegrationTimeout: 4000,
		terminalReuseEnabled: true,
		vscodeTerminalExecutionMode: "vscodeTerminal",
		defaultTerminalProfile: "default",
		isNewUser: false,
		welcomeViewCompleted: false,
		onboardingModels: undefined,
		mcpResponsesCollapsed: false, // Default value (expanded), will be overwritten by extension state
		useAutoCondense: true,
		compactionStrategy: "basic",
		// ACT-CLINEMM-USER-CONTEXT-CEILING01: undefined = Auto (canonical
		// model/provider effective input capacity).
		userContextCeiling: undefined,
		webSearchEnabled: false,
		subagentsEnabled: false,
		worktreesEnabled: { user: true, featureFlag: false },
		cloudSessionsAvailable: false,
		cloudSessionsEnabled: false,
		favoritedModelIds: [],
		lastDismissedInfoBannerVersion: 0,
		lastDismissedModelBannerVersion: 0,
		optOutOfRemoteConfig: false,
		remoteConfigAvailable: false,
		remoteConfigSettings: {},
		backgroundCommandRunning: false,
		backgroundCommandTaskId: undefined,
		// ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01:
		// Per-job lifecycle projection. Default empty object so the
		// chat-row's `liveJobStates[jobId] === "terminal"` check is
		// well-defined for the never-published case (treated as
		// "absent projection", preserving historical behavior).
		backgroundCommandJobStates: {},
		foregroundCommandRunning: false,
		lastDismissedCliBannerVersion: 0,
		backgroundEditEnabled: false,
		showFeatureTips: false,
		// ACT-CLINEMM-SETTINGS-SANDBOX-CAPABILITIES-IMPLEMENTATION01:
		// Defaults to false — the pre-ACT behaviour treats absent / false
		// as "no opt-in" → deny (network) / deny (ssh-agent). The author-
		// itative state is pushed by getStateToPostToWebview; these values
		// are the initial values used until the first state push lands.
		clinemmSafeYoloAllowNetwork: false,
		clinemmSafeYoloAllowSshAgent: false,
		// ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01:
		// Default empty (the pre-ACT contract;
		// MIGRATION_OR_DEFAULT_AUTHORITY_DELTA = 0 for the absent-key
		// category). The authoritative state is pushed by
		// getStateToPostToWebview; this is the initial value used
		// until the first state push lands.
		clinemmTemporaryExternalPathAuthorities: [] as TemporaryExternalPathAuthority[],
		// ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01:
		// Default false (the pre-ACT contract). The authoritative durable
		// value is pushed by getStateToPostToWebview; this is the initial
		// value used until the first state push lands.
		clinemmAlwaysAllowPrivateTmpR0: false,
		// ACT-MYC-CLINEMM02-C: session-start prime automation.
		// Default absent until the first state push from the host
		// projects the active session's recorded prime result.
		mycPrimeAutomation: undefined,
		globalSkillsToggles: {},
		localSkillsToggles: {},

		// NEW: Add workspace information with defaults
		workspaceRoots: [],
		primaryRootIndex: 0,
		isMultiRootWorkspace: false,
		multiRootSetting: { user: false, featureFlag: false },
		// ACT-CLINEMM-SESSION-AUTONOMY01:
		// Webview is a pure mirror of the host-owned session override state.
		// Default is inactive; the host pushes the real snapshot.
		sessionAutoApproval: { override: "none", sessionId: undefined },
		sessionAutonomy: { override: "none", sessionId: undefined },
		// CORRECTION01: one-shot pre-arm intent. Default inactive.
		sessionAutoApprovalArmed: "none",
		// ACT-CLINEMM-ALM-02: the operator's PERSISTENT GLOBAL Learn
		// preference, mirrored from the host-owned durable setting. Default OFF.
		clinemmApprovalLearningEnabled: false,
		hooksEnabled: false,
		// ACT-CLINEMM-BEFOREMODEL-OPERATOR-CHECKPOINT-01: the operator-
		// configurable `beforeModel` completion checkpoint. The defaults
		// mirror the persisted state-key defaults: OFF, empty text, and an
		// interval of 4 completed tool-using turns.
		beforeModelCheckpointEnabled: false,
		beforeModelCheckpointText: "",
		beforeModelCheckpointInterval: 4,
	})
	const [expandTaskHeader, setExpandTaskHeader] = useState(true)
	const [didHydrateState, setDidHydrateState] = useState(false)

	const [showWelcome, setShowWelcome] = useState(false)
	const [onboardingModels, setOnboardingModels] = useState<OnboardingModelGroup | undefined>(undefined)

	const [openRouterModels, setOpenRouterModels] = useState<Record<string, ModelInfo>>({
		[openRouterDefaultModelId]: openRouterDefaultModelInfo,
	})
	const [vercelAiGatewayModels, setVercelAiGatewayModels] = useState<Record<string, ModelInfo>>({})
	const [hicapModels, setHicapModels] = useState<Record<string, ModelInfo>>({})
	const [liteLlmModels, setLiteLlmModels] = useState<Record<string, ModelInfo>>({})
	const [totalTasksSize, setTotalTasksSize] = useState<number | null>(null)
	const [availableTerminalProfiles, setAvailableTerminalProfiles] = useState<TerminalProfile[]>([])

	const [openAiModels, _setOpenAiModels] = useState<string[]>([])
	const [requestyModels, setRequestyModels] = useState<Record<string, ModelInfo>>({
		[requestyDefaultModelId]: requestyDefaultModelInfo,
	})
	// Groq and Baseten model lists start empty. The pickers populate them
	// from two sources: the SDK catalog over gRPC (`useProviderModels`)
	// for the curated set, and the host-side refresh RPCs
	// (`ModelsServiceClient.refreshGroqModelsRpc`,
	// `ModelsServiceClient.refreshBasetenModels`) for any models the
	// live API exposes on top of the SDK catalog.
	const [groqModelsState, setGroqModels] = useState<Record<string, ModelInfo>>({})
	const [basetenModelsState, setBasetenModels] = useState<Record<string, ModelInfo>>({})
	const [huggingFaceModels, setHuggingFaceModels] = useState<Record<string, ModelInfo>>({})
	const [providerModelsByProvider, setProviderModelsByProvider] = useState<Partial<Record<ProviderId, ProviderModelsState>>>({})
	const [latestModelRequestIdByProvider, setLatestModelRequestIdByProvider] = useState<Partial<Record<ProviderId, string>>>({})
	const latestModelRequestIdByProviderRef = useRef<Partial<Record<ProviderId, string>>>({})
	const [mcpServers, setMcpServers] = useState<McpServer[]>([])

	const startProviderModelsRequest = useCallback((providerId: ProviderId, requestId: string) => {
		latestModelRequestIdByProviderRef.current = { ...latestModelRequestIdByProviderRef.current, [providerId]: requestId }
		setLatestModelRequestIdByProvider((prev) => ({ ...prev, [providerId]: requestId }))
		setProviderModelsByProvider((prev) => ({
			...prev,
			[providerId]: {
				...(prev[providerId] ?? {
					providerId,
					models: {},
					defaultModelId: "",
					configFingerprint: "",
					fetchedAt: 0,
					isStale: false,
				}),
				providerId,
				requestId,
				isLoading: true,
				error: undefined,
			},
		}))
	}, [])

	const applyProviderModelsResponse = useCallback((response: ProviderModelsResponse) => {
		setProviderModelsByProvider((prevModels) => {
			const latestRequestId = latestModelRequestIdByProviderRef.current[response.providerId]
			if (latestRequestId !== response.requestId) {
				console.debug("Dropping stale provider models response", {
					providerId: response.providerId,
					requestId: response.requestId,
					latestRequestId,
				})
				return prevModels
			}

			return {
				...prevModels,
				[response.providerId]: {
					providerId: response.providerId,
					models: response.ok ? fromProtobufModels(response.models) : {},
					defaultModelId: response.defaultModelId ?? "",
					configFingerprint: response.configFingerprint,
					requestId: response.requestId,
					source: response.source,
					fetchedAt: response.fetchedAt,
					isLoading: false,
					isStale: false,
					error: response.ok ? undefined : response.error?.message,
				},
			}
		})
	}, [])

	// References to store subscription cancellation functions
	const stateSubscriptionRef = useRef<(() => void) | null>(null)

	const marketplaceButtonUnsubscribeRef = useRef<(() => void) | null>(null)
	const mcpButtonUnsubscribeRef = useRef<(() => void) | null>(null)
	const historyButtonClickedSubscriptionRef = useRef<(() => void) | null>(null)
	const chatButtonUnsubscribeRef = useRef<(() => void) | null>(null)
	const accountButtonClickedSubscriptionRef = useRef<(() => void) | null>(null)
	const settingsButtonClickedSubscriptionRef = useRef<(() => void) | null>(null)
	const worktreesButtonClickedSubscriptionRef = useRef<(() => void) | null>(null)
	const partialMessageUnsubscribeRef = useRef<(() => void) | null>(null)
	const openRouterModelsUnsubscribeRef = useRef<(() => void) | null>(null)
	const liteLlmModelsUnsubscribeRef = useRef<(() => void) | null>(null)
	const workspaceUpdatesUnsubscribeRef = useRef<(() => void) | null>(null)
	const mcpServersSubscriptionRef = useRef<(() => void) | null>(null)
	// Convergent-replica state for clineMessages. The partial-message stream and the full state
	// snapshots both feed this reducer so the transcript converges correctly regardless of
	// arrival order, duplication, or loss. See messageReducer.ts.
	const replicaRef = useRef<ReplicaState>(createReplicaState())

	// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-C2-CORRECTION02-FIXUP04-PURE-UPDATER-EVIDENCE:
	// FIXUP03 introduced a per-pushId reducer-output queue
	// (`pendingAppliedByPushRef`) and a drain effect that emitted
	// `webview-reducer-output` captures. The functional updater wrote
	// to this ref map, which is an externally observable side effect
	// inside what React's contract requires to be a pure calculate-and-
	// return function. The reviewer (R9) flagged this as a React
	// contract violation.
	//
	// FIXUP04 removes the queue and the drain effect entirely. The W1
	// updater is now a pure calculate-and-return function. No PTAD or
	// diagnostic side effects inside the updater body.
	//
	// The diagnostic now captures only two observable boundaries on the
	// webview side:
	//   - webview-raw-incoming : wire-side arrival (per onResponse call)
	//   - webview-committed    : React-committed state (per commit,
	//                            keyed on the LATEST pushId)
	//
	// Intermediate reducer outputs are no longer captured. Reasoning
	// about them in the live walk uses the offline-qualified C2R pure
	// reducer replay.

	// Subscribe to state updates and UI events using the gRPC streaming API
	useEffect(() => {
		// Set up state subscription
		stateSubscriptionRef.current = StateServiceClient.subscribeToState(EmptyRequest.create({}), {
			onResponse: (response: any) => {
				if (response.stateJson) {
					try {
						const stateData = JSON.parse(response.stateJson) as ExtensionState
						// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C1-CORRECTION02:
						// Toggle symmetry fix: enable when `_ptadEnabled === true`,
						// disable when the bit is missing or false. The wire bit is
						// undefined in production (no toggle ever fired), so the
						// default-off path is the no-op path.
						const ptadEnabled = stateData._ptadEnabled === true
						const webviewRecorderOn = isPostTerminalAuthorityDiagnosticEnabled("webview")
						if (ptadEnabled && !webviewRecorderOn) {
							enablePostTerminalAuthorityDiagnostic("webview")
						} else if (!ptadEnabled && webviewRecorderOn) {
							disablePostTerminalAuthorityDiagnostic("webview")
						}

						// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-C2-CORRECTION02-FIXUP04-PURE-UPDATER-EVIDENCE:
						// RAW capture + R5 fail-closed pushId check. The capture is
						// OPT-IN: when the workspace-state PTAD toggle is OFF
						// (production default), this if-branch is skipped and the
						// wire shape and production path semantics are byte-for-byte
						// unchanged.
						//
						// R5 (FAIL CLOSED): if `_ptadPushId` is undefined, the diagnostic
						// cannot correlate the capture to any push id, so we log and
						// emit the RAW capture (with `_ptadPushId = undefined`).
						// There is no reducer-output capture to fail-close on
						// (FIXUP04 removed that intermediate kind); the forensic
						// chain is preserved as "raw only" with an explicit log
						// entry.
						if (isPostTerminalAuthorityDiagnosticEnabled("webview")) {
							const pushId = stateData._ptadPushId
							if (pushId === undefined) {
								console.error(
									"[PTAD] webview raw capture without _ptadPushId — failing closed; correlation will be missing",
								)
							}
							recordPostTerminalAuthoritySnapshot(
								buildWebviewSnapshot(stateData, stateData, "webview-raw-incoming"),
							)
						}

						// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-C2-CORRECTION02-FIXUP04-PURE-UPDATER-EVIDENCE:
						// R9 (PURE UPDATER): the snapshot reducer is now invoked from
						// inside a FUNCTIONAL UPDATER that contains NO PTAD or
						// diagnostic side effects. The updater body:
						//   1. reads `prevState` (React-authoritative, satisfies R6)
						//   2. calls the reducer (pure derive-next-state)
						//   3. [REMOVED in PURITY-REPAIR01] previously called
						//      setShowWelcome / setOnboardingModels / setDidHydrateState
						//      setters as PRE_EXISTING residue (these were out of
						//      FIXUP04 scope but are in scope of PURITY-REPAIR01 —
						//      they are now driven from a post-commit useEffect below)
						//   4. returns newState
						// Nothing else. The reducer output is NOT captured; the
						// committed-state capture (webview-committed) is emitted
						// from a separate post-commit useEffect keyed on [state].
						//
						// R6 (REACT AUTHORITY): the functional updater receives
						// React-authoritative prevState. W1 (snapshot), W2 (partial
						// message), and W3 (local setters) all use the
						// functional-updater form. React's documented queue
						// semantics ensure each queued updater receives the prior
						// queued result. No parallel authority.
						setState((prevState) => {
							// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REACT-UPDATER-PURITY-REPAIR01:
							// PURE functional updater — calculate-and-return only.
							// React's updater contract: the updater must be a pure
							// function of (prevState, immutable input). No ref writes,
							// no nested setState calls.
							//
							// The snapshot's transcript is routed through the convergent
							// replica reducer, which is itself pure. The reducer's inputs
							// are reconstructed from prevState + stateData — NOT from the
							// mutable replicaRef. This guarantees the updater can be
							// evaluated multiple times (or discarded by React) without
							// observable side effects.
							//
							// FUNCTIONAL_UPDATER_EXTERNAL_WRITES = 0.

							// Versioning logic for autoApprovalSettings
							const incomingVersion = stateData.autoApprovalSettings?.version ?? 1
							const currentVersion = prevState.autoApprovalSettings?.version ?? 1
							const shouldUpdateAutoApproval = incomingVersion > currentVersion

							// Build the prevReplica from prevState (the canonical React-
							// authoritative source). This replaces the prior pattern of
							// threading replicaRef.current through the updater, which
							// violated updater purity.
							//
							// seqByTs is reconstructed from prevState.clineMessages (which
							// already carries the highest-seq copy per ts — that's an
							// invariant the reducer maintains). This preserves the
							// stale-partial rejection guarantee without threading the
							// replicaRef through the updater.
							const prevMessages = prevState.clineMessages ?? []
							const prevSeqByTs = new Map<number, number>()
							for (const m of prevMessages) {
								prevSeqByTs.set(m.ts, m.seq ?? 0)
							}
							const prevReplica: ReplicaState = {
								messages: prevMessages,
								epoch: prevState.epoch ?? 0,
								seqByTs: prevSeqByTs,
								stateVersion: prevState.stateVersion ?? 0,
								turnState: prevState.turnState,
							}

							const nextReplica = reducerApplyStateSnapshot(
								prevReplica,
								stateData.clineMessages ?? [],
								stateData.epoch ?? 0,
								stateData.stateVersion ?? 0,
								stateData.turnState,
							)

							// ACT-CLINEMM-APPLICATION-OWNERSHIP-PROJECTION-COHERENCE01-AOPC02-PHASE-B-REPAIR01+CORRECTION01:
							// Two-layer fence for `taskHeaderPresentation` / `thinkingPresentation`:
							//   (1) Per-field monotonic `.seq` gate via `applyPresentationProjections`
							//       -- mirrors `applyTurnState` (messageReducer.ts:72-80) and stops a
							//       later-arriving same-epoch straggler from downgrading the projection.
							//   (2) Publication-ordering backstop (CORRECTION01): when the incoming
							//       snapshot carries an older `stateVersion` than committed, the seq
							//       domain alone cannot disambiguate chronology (PBR04), so we preserve
							//       the committed projections wholesale.
							//
							// Epoch policy (CTRL-E / task-reset contract): when the replica wholesale-reset
							// via `resetTo`, the incoming projections are the new authoritative truth and we
							// bypass both fences -- mirrors the standard reducer same-epoch-vs-new-epoch split.
							// CTRL-E in aopc02-phase-b-straggler-replay.test.tsx pins this.
							const replicaAdvance = (nextReplica.epoch ?? 0) > (prevReplica.epoch ?? 0)
							const incomingStateVersion = stateData.stateVersion ?? 0
							const prevCommittedStateVersion = prevState.stateVersion ?? 0
							const incomingIsStaleSameEpochPublication =
								!replicaAdvance &&
								incomingStateVersion !== 0 &&
								prevCommittedStateVersion !== 0 &&
								incomingStateVersion < prevCommittedStateVersion
							// ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 (W3):
							// the TWL progress projection is TASK-SCOPED, so it
							// obeys the SAME publication fences as the other
							// task-scoped projections (taskHeaderPresentation /
							// thinkingPresentation / blockedRecovery).
							//
							// A STALE publication — an older `stateVersion` at the
							// same epoch, or an OLDER EPOCH — must not
							// re-establish the previous task's progress over
							// the committed state. Without this fence a delayed
							// publication carrying task A's progress resurrects
							// it in task B's view: task A's progress appears in
							// task B, and an absent authority resurrects a stale
							// context value.
							//
							// A FRESH publication adopts the incoming value
							// wholesale, so switching to a task WITHOUT a ledger
							// CLEARS the committed progress (the field is absent
							// -> the task header renders nothing).
							const incomingIsStalePublication =
								incomingIsStaleSameEpochPublication ||
								((stateData.epoch ?? 0) !== 0 &&
									(prevState.epoch ?? 0) !== 0 &&
									(stateData.epoch ?? 0) < (prevState.epoch ?? 0))
							// Bypass the helper when the replica wholesale-reset (CTRL-E) or when
							// the publication is stale at the same-epoch backstop (PBR04). In both
							// cases we want prevState projections preserved UNLESS the reducer itself
							// advanced the epoch, in which case stateData projections are the new
							// authoritative truth.
							const gatedProjections = incomingIsStaleSameEpochPublication
								? {
										taskHeaderPresentation: prevState.taskHeaderPresentation,
										thinkingPresentation: prevState.thinkingPresentation,
									}
								: replicaAdvance
									? {
											taskHeaderPresentation: stateData.taskHeaderPresentation,
											thinkingPresentation: stateData.thinkingPresentation,
										}
									: applyPresentationProjections(
											{
												taskHeaderPresentation: prevState.taskHeaderPresentation,
												thinkingPresentation: prevState.thinkingPresentation,
											},
											{
												taskHeaderPresentation: stateData.taskHeaderPresentation,
												thinkingPresentation: stateData.thinkingPresentation,
											},
										)

							const newState: ExtensionState = {
								...stateData,
								clineMessages: nextReplica.messages,
								turnState: nextReplica.turnState,
								epoch: nextReplica.epoch,
								stateVersion: nextReplica.stateVersion,
								taskHeaderPresentation: gatedProjections.taskHeaderPresentation,
								thinkingPresentation: gatedProjections.thinkingPresentation,
								// ACT-CLINEMM-P0-BLOCKED-RECOVERY-PUBLICATION-AND-UI-AUTHORITY01 — BRPU01
								// BRPU-12 / BRPU-13 (stale-publication conservation):
								// when the incoming snapshot is stale at the same
								// epoch (older stateVersion than committed, see the
								// `incomingIsStaleSameEpochPublication` predicate
								// above), preserve the committed `blockedRecovery`
								// wholesale. This stops a delayed K snapshot from
								// re-establishing a cleared blocked state (a stale
								// blocked snapshot must not reinstate disabled
								// Retry after a newer clearing publication has
								// committed). On a non-stale or replica-advance
								// publication, the spread above already adopts
								// `stateData.blockedRecovery` (undefined for
								// clearing, present for setting).
								blockedRecovery: incomingIsStaleSameEpochPublication
									? prevState.blockedRecovery
									: stateData.blockedRecovery,
								// ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01 (W3):
								// the TWL progress projection is task-scoped, so it
								// obeys the SAME stale-publication conservation as
								// the other task-scoped projections: a stale
								// publication must not re-establish the previous
								// task's progress over the committed state. A fresh
								// publication adopts the incoming value wholesale,
								// so switching to a task WITHOUT a ledger CLEARS the
								// committed progress (the field is absent -> the task
								// header renders nothing).
								twlProgress: incomingIsStalePublication ? prevState.twlProgress : stateData.twlProgress,
								autoApprovalSettings: shouldUpdateAutoApproval
									? stateData.autoApprovalSettings
									: prevState.autoApprovalSettings,
							}

							// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REACT-UPDATER-PURITY-REPAIR01:
							// Pure return. setShowWelcome / setOnboardingModels /
							// setDidHydrateState are now driven from a post-commit
							// useEffect below (NOT from inside the updater).
							return newState
						})
					} catch (error) {
						console.error("Error parsing state JSON:", error)
						console.log("[DEBUG] ERR getting state", error)
					}
				}
				console.log('[DEBUG] ended "got subscribed state"')
			},
			onError: (error: any) => {
				console.error("Error in state subscription:", error)
			},
			onComplete: () => {
				console.log("State subscription completed")
			},
		})

		// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C1-CORRECTION01:
		// Listen for the extension-side dump trigger. The extension posts
		// `{type: "clinemm.dumpPostTerminalAuthorityDiagnostic"}` to the webview;
		// on receipt, the webview flushes its ring buffer back via
		// `{type: "clinemm.appendPostTerminalAuthorityDiagnostic", ...records}`.
		// We read the records from the module-level ring buffer (which is
		// opt-in only — so in production this listener never produces
		// outgoing traffic).
		const dumpMessageHandler = (event: MessageEvent) => {
			const data = event.data as { type?: string } | undefined
			if (!data || data.type !== "clinemm.dumpPostTerminalAuthorityDiagnostic") {
				return
			}
			const records = getPostTerminalAuthorityDiagnosticRecords("webview")
			const api = (window as unknown as { __clineVsCodeApi?: { postMessage: (m: unknown) => void } }).__clineVsCodeApi
			if (!api) {
				console.error("[PTAD] webview flush skipped: __clineVsCodeApi not available")
				return
			}
			api.postMessage({
				type: "clinemm.appendPostTerminalAuthorityDiagnostic",
				clinemm_postTerminalAuthorityDiagnosticRecords: records,
			})
		}
		window.addEventListener("message", dumpMessageHandler)
		// Cleanup: the listener is removed in the useEffect cleanup
		// below. React Strict Mode deliberately re-runs Effects with
		// an extra setup->cleanup->setup cycle in development; without
		// explicit removal, a StrictMode remount would leave multiple
		// dump handlers alive and one dump request could cause multiple
		// webview->extension flushes. The cleanup also fires on a real
		// webview teardown so it covers the production case too.

		// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-LIVE-CONTEXT-DIMENSIONS01-C1-FIXUP01:
		// Same cleanup story as PTAD: see the cleanup block below.

		// Subscribe to MCP button clicked events with webview type
		mcpButtonUnsubscribeRef.current = UiServiceClient.subscribeToMcpButtonClicked(
			{},
			{
				onResponse: () => {
					console.log("[DEBUG] Received mcpButtonClicked event from gRPC stream")
					navigateToMarketplace()
				},
				onError: (error: any) => {
					console.error("Error in mcpButtonClicked subscription:", error)
				},
				onComplete: () => {
					console.log("mcpButtonClicked subscription completed")
				},
			},
		)

		marketplaceButtonUnsubscribeRef.current = UiServiceClient.subscribeToMarketplaceButtonClicked(EmptyRequest.create({}), {
			onResponse: () => {
				console.log("[DEBUG] Received marketplaceButtonClicked event from gRPC stream")
				navigateToMarketplace()
			},
			onError: (error: any) => {
				console.error("Error in marketplaceButtonClicked subscription:", error)
			},
			onComplete: () => {
				console.log("marketplaceButtonClicked subscription completed")
			},
		})

		// Set up history button clicked subscription with webview type
		historyButtonClickedSubscriptionRef.current = UiServiceClient.subscribeToHistoryButtonClicked(
			{},
			{
				onResponse: () => {
					// When history button is clicked, navigate to history view
					console.log("[DEBUG] Received history button clicked event from gRPC stream")
					navigateToHistory()
				},
				onError: (error: any) => {
					console.error("Error in history button clicked subscription:", error)
				},
				onComplete: () => {
					console.log("History button clicked subscription completed")
				},
			},
		)

		// Subscribe to chat button clicked events with webview type
		chatButtonUnsubscribeRef.current = UiServiceClient.subscribeToChatButtonClicked(
			{},
			{
				onResponse: () => {
					// When chat button is clicked, navigate to chat
					console.log("[DEBUG] Received chat button clicked event from gRPC stream")
					navigateToChat()
				},
				onError: (error: any) => {
					console.error("Error in chat button subscription:", error)
				},
				onComplete: () => {},
			},
		)

		// Subscribe to MCP servers updates
		mcpServersSubscriptionRef.current = McpServiceClient.subscribeToMcpServers(EmptyRequest.create(), {
			onResponse: (response: any) => {
				console.log("[DEBUG] Received MCP servers update from gRPC stream")
				if (response.mcpServers) {
					setMcpServers(convertProtoMcpServersToMcpServers(response.mcpServers))
				}
			},
			onError: (error: any) => {
				console.error("Error in MCP servers subscription:", error)
			},
			onComplete: () => {
				console.log("MCP servers subscription completed")
			},
		})

		// Set up settings button clicked subscription
		settingsButtonClickedSubscriptionRef.current = UiServiceClient.subscribeToSettingsButtonClicked(EmptyRequest.create({}), {
			onResponse: () => {
				// When settings button is clicked, navigate to settings
				navigateToSettings()
			},
			onError: (error: any) => {
				console.error("Error in settings button clicked subscription:", error)
			},
			onComplete: () => {
				console.log("Settings button clicked subscription completed")
			},
		})

		// Set up worktrees button clicked subscription
		worktreesButtonClickedSubscriptionRef.current = UiServiceClient.subscribeToWorktreesButtonClicked(
			EmptyRequest.create({}),
			{
				onResponse: () => {
					// When worktrees button is clicked, navigate to worktrees
					navigateToWorktrees()
				},
				onError: (error: any) => {
					console.error("Error in worktrees button clicked subscription:", error)
				},
				onComplete: () => {
					console.log("Worktrees button clicked subscription completed")
				},
			},
		)

		// Subscribe to partial message events
		partialMessageUnsubscribeRef.current = UiServiceClient.subscribeToPartialMessage(EmptyRequest.create({}), {
			onResponse: (protoMessage: any) => {
				try {
					// Validate critical fields
					if (!protoMessage.ts || protoMessage.ts <= 0) {
						console.error("Invalid timestamp in partial message:", protoMessage)
						return
					}

					const partialMessage = convertProtoToClineMessage(protoMessage)
					// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-LIVE-CONTEXT-DIMENSIONS01-C1:
					// Per-boundary W2 capture. Emitted BEFORE the queued
					// functional updater is constructed (R18 purity).
					//
					// - webview-w2-request            : native W2 identity only; the W2
					//                                    wire does NOT carry _ptadPushId
					//                                    (R19, R21); correlation is NONE
					//                                    because the bracketing push IDs
					//                                    are not observable at this call
					//                                    site (any pre-emptive bookkeeping
					//                                    would require writing inside the
					//                                    updater; forbidden by R20 purity).
					// - webview-w2-request-q           : writer identity only
					// - webview-w2-request-replica     : B0, replicaRef.current.turnState
					//                                    sampled at the request site
					setState((prevState) => {
						// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REACT-UPDATER-PURITY-REPAIR01:
						// PURE functional updater — calculate-and-return only.
						//
						// The convergent-replica reducer is invoked with inputs
						// reconstructed from prevState (NOT from replicaRef). seqByTs
						// is rebuilt from prevState.clineMessages, preserving the
						// stale-partial rejection invariant without requiring
						// updater-time ref mutation.
						//
						// FUNCTIONAL_UPDATER_EXTERNAL_WRITES = 0.
						const prevMessages = prevState.clineMessages ?? []
						const prevSeqByTs = new Map<number, number>()
						for (const m of prevMessages) {
							prevSeqByTs.set(m.ts, m.seq ?? 0)
						}
						const prevReplica: ReplicaState = {
							messages: prevMessages,
							epoch: prevState.epoch ?? 0,
							seqByTs: prevSeqByTs,
							stateVersion: prevState.stateVersion ?? 0,
							turnState: prevState.turnState,
						}
						const nextReplica = reducerApplyMessage(prevReplica, partialMessage)
						if (nextReplica === prevReplica) {
							// Stale/ignored — return prevState identity (no change).
							return prevState
						}
						return { ...prevState, clineMessages: nextReplica.messages }
					})
				} catch (error) {
					console.error("Failed to process partial message:", error, protoMessage)
				}
			},
			onError: (error: any) => {
				console.error("Error in partialMessage subscription:", error)
			},
			onComplete: () => {
				console.log("[DEBUG] partialMessage subscription completed")
			},
		})

		// Subscribe to OpenRouter models updates
		openRouterModelsUnsubscribeRef.current = ModelsServiceClient.subscribeToOpenRouterModels(EmptyRequest.create({}), {
			onResponse: (response: OpenRouterCompatibleModelInfo) => {
				const models = fromProtobufModels(response.models)
				setOpenRouterModels({
					[openRouterDefaultModelId]: openRouterDefaultModelInfo, // in case the extension sent a model list without the default model
					...models,
				})
			},
			onError: (error: any) => {
				console.error("Error in OpenRouter models subscription:", error)
			},
			onComplete: () => {
				console.log("OpenRouter models subscription completed")
			},
		})

		// Subscribe to LiteLLM models updates
		liteLlmModelsUnsubscribeRef.current = ModelsServiceClient.subscribeToLiteLlmModels(EmptyRequest.create({}), {
			onResponse: (response: OpenRouterCompatibleModelInfo) => {
				const models = fromProtobufModels(response.models)
				setLiteLlmModels(models)
			},
			onError: (error: any) => {
				console.error("Error in LiteLLM models subscription:", error)
			},
			onComplete: () => {
				console.log("LiteLLM models subscription completed")
			},
		})

		// Initialize webview using gRPC
		UiServiceClient.initializeWebview(EmptyRequest.create({}))
			.then(() => {
				console.log("[DEBUG] Webview initialization completed via gRPC")
			})
			.catch((error) => {
				console.error("Failed to initialize webview via gRPC:", error)
			})

		// Set up account button clicked subscription
		accountButtonClickedSubscriptionRef.current = UiServiceClient.subscribeToAccountButtonClicked(EmptyRequest.create(), {
			onResponse: () => {
				// When account button is clicked, navigate to account view
				console.log("[DEBUG] Received account button clicked event from gRPC stream")
				navigateToAccount()
			},
			onError: (error: any) => {
				console.error("Error in account button clicked subscription:", error)
			},
			onComplete: () => {
				console.log("Account button clicked subscription completed")
			},
		})

		// Fetch available terminal profiles on launch
		StateServiceClient.getAvailableTerminalProfiles(EmptyRequest.create({}))
			.then((response) => {
				setAvailableTerminalProfiles(response.profiles)
			})
			.catch((error) => {
				console.error("Failed to fetch available terminal profiles:", error)
			})

		// Clean up subscriptions when component unmounts
		return () => {
			if (stateSubscriptionRef.current) {
				stateSubscriptionRef.current()
				stateSubscriptionRef.current = null
			}
			if (mcpButtonUnsubscribeRef.current) {
				mcpButtonUnsubscribeRef.current()
				mcpButtonUnsubscribeRef.current = null
			}
			if (marketplaceButtonUnsubscribeRef.current) {
				marketplaceButtonUnsubscribeRef.current()
				marketplaceButtonUnsubscribeRef.current = null
			}
			if (historyButtonClickedSubscriptionRef.current) {
				historyButtonClickedSubscriptionRef.current()
				historyButtonClickedSubscriptionRef.current = null
			}
			if (chatButtonUnsubscribeRef.current) {
				chatButtonUnsubscribeRef.current()
				chatButtonUnsubscribeRef.current = null
			}
			if (accountButtonClickedSubscriptionRef.current) {
				accountButtonClickedSubscriptionRef.current()
				accountButtonClickedSubscriptionRef.current = null
			}
			if (settingsButtonClickedSubscriptionRef.current) {
				settingsButtonClickedSubscriptionRef.current()
				settingsButtonClickedSubscriptionRef.current = null
			}
			if (worktreesButtonClickedSubscriptionRef.current) {
				worktreesButtonClickedSubscriptionRef.current()
				worktreesButtonClickedSubscriptionRef.current = null
			}
			if (partialMessageUnsubscribeRef.current) {
				partialMessageUnsubscribeRef.current()
				partialMessageUnsubscribeRef.current = null
			}
			if (openRouterModelsUnsubscribeRef.current) {
				openRouterModelsUnsubscribeRef.current()
				openRouterModelsUnsubscribeRef.current = null
			}
			if (liteLlmModelsUnsubscribeRef.current) {
				liteLlmModelsUnsubscribeRef.current()
				liteLlmModelsUnsubscribeRef.current = null
			}
			if (workspaceUpdatesUnsubscribeRef.current) {
				workspaceUpdatesUnsubscribeRef.current()
				workspaceUpdatesUnsubscribeRef.current = null
			}
			if (mcpServersSubscriptionRef.current) {
				mcpServersSubscriptionRef.current()
				mcpServersSubscriptionRef.current = null
			}
			// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-LIVE-CONTEXT-DIMENSIONS01-C1-FIXUP02:
			// Remove the dump-trigger window listeners. Without this,
			// React StrictMode's setup->cleanup->setup cycle would
			// leave multiple handlers alive and a single dump request
			// would trigger N webview->extension flushes.
			window.removeEventListener("message", dumpMessageHandler)
		}
	}, [])

	// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-C2-CORRECTION02-FIXUP04-PURE-UPDATER-EVIDENCE:
	// REMOVED in FIXUP04: the post-commit drain effect that emptied
	// `pendingAppliedByPushRef.current` and emitted
	// `webview-reducer-output` captures. This drained queue
	// represented reducer outputs that may have been discarded by
	// React (e.g., higher-priority updates superseding the render).
	// The diagnostic was therefore emitting forensic evidence for
	// transforms the user never observed.
	//
	// FIXUP04 captures only the two observable boundaries:
	//   - webview-raw-incoming  (per onResponse call, at inbound)
	//   - webview-committed     (per React commit, the true
	//                            downstream / context consumer view)
	// Intermediate reducer outputs are not captured.

	// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-C2-CORRECTION02-FIXUP04-PURE-UPDATER-EVIDENCE:
	// Post-commit capture of React's AUTHORITATIVE committed state.
	// This is the true downstream / context consumer view — the state
	// the React tree actually renders from. Fires once per commit;
	// under React 18+ automatic batching, the committed state is the
	// result of the LAST queued functional updater, so this capture
	// corresponds to the LATEST `_ptadPushId` only.
	//
	// R7 (VOCABULARY): the two webview capture kinds are
	//   - webview-raw-incoming : wire-side arrival (per push)
	//   - webview-committed    : React-committed state (per commit;
	//                            corresponds to the LATEST pushId)
	// The webview-reducer-output capture kind is REMOVED from the
	// PostTerminalAuthorityCaptureKind enum entirely.
	useEffect(() => {
		if (!isPostTerminalAuthorityDiagnosticEnabled("webview")) {
			return
		}
		recordPostTerminalAuthoritySnapshot(buildWebviewSnapshot(state, state, "webview-committed"))
	}, [state])

	// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REACT-UPDATER-PURITY-REPAIR01:
	// Post-commit side effects. The pre-repair code fired
	// setShowWelcome / setOnboardingModels / setDidHydrateState INSIDE
	// the W1 functional updater, which violated React's updater
	// purity contract. These setters are now driven from this
	// post-commit useEffect, keyed on the relevant state fields.
	//
	// FUNCTIONAL_UPDATER_EXTERNAL_WRITES = 0.
	useEffect(() => {
		if (!state.welcomeViewCompleted && !showWelcome) {
			setShowWelcome(true)
			setOnboardingModels(state.onboardingModels)
		} else if (state.welcomeViewCompleted) {
			setShowWelcome(false)
			setOnboardingModels(undefined)
		}
		setDidHydrateState(true)
	}, [state.welcomeViewCompleted, state.onboardingModels, showWelcome])

	// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REACT-UPDATER-PURITY-REPAIR01:
	// Render-cache sync: keeps `replicaRef.current` in lockstep with the
	// just-committed React state. This is a downstream-of-commit effect
	// (NOT an updater-time mutation), so it preserves React purity.
	useEffect(() => {
		const prevSeqByTs = new Map<number, number>()
		for (const m of state.clineMessages ?? []) {
			prevSeqByTs.set(m.ts, m.seq ?? 0)
		}
		replicaRef.current = {
			messages: state.clineMessages ?? [],
			epoch: state.epoch ?? 0,
			seqByTs: prevSeqByTs,
			stateVersion: state.stateVersion ?? 0,
			turnState: state.turnState,
		}
	}, [state])

	// ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-LIVE-CONTEXT-DIMENSIONS01-C1:
	// webview-committed-c: per-React-commit observation of the
	// committed state. Parallel to the existing webview-committed

	// associationQuality and the C-only committedTurnState field).
	//
	// Cardinality: per React commit, NOT per request. React 18+
	// automatic batching coalesces multiple queued updates into
	// one commit, so the committed-c record count can be strictly
	// less than the request count. That is the intended semantics.
	//
	// Purity (R20): this useEffect runs AFTER React commit, never
	// inside the queued functional updater. It is an external
	// observer only.

	const refreshOpenRouterModels = useCallback(() => {
		ModelsServiceClient.refreshOpenRouterModelsRpc(EmptyRequest.create({}))
			.then((response: OpenRouterCompatibleModelInfo) => {
				const models = fromProtobufModels(response.models)
				setOpenRouterModels({
					[openRouterDefaultModelId]: openRouterDefaultModelInfo, // in case the extension sent a model list without the default model
					...models,
				})
			})
			.catch((error: Error) => console.error("Failed to refresh OpenRouter models:", error))
	}, [])

	const refreshHicapModels = useCallback(() => {
		ModelsServiceClient.refreshHicapModels(EmptyRequest.create({}))
			.then((response: OpenRouterCompatibleModelInfo) => {
				const models = response.models
				setHicapModels({
					...models,
				})
			})
			.catch((error: Error) => console.error("Failed to refresh Hicap models:", error))
	}, [])

	const refreshLiteLlmModels = useCallback(() => {
		return ModelsServiceClient.refreshLiteLlmModelsRpc(EmptyRequest.create({}))
			.then((response: OpenRouterCompatibleModelInfo) => {
				const models = fromProtobufModels(response.models)
				setLiteLlmModels(models)
			})
			.catch((error: Error) => console.error("Failed to refresh LiteLLM models:", error))
	}, [])

	const refreshBasetenModels = useCallback(() => {
		ModelsServiceClient.refreshBasetenModelsRpc(EmptyRequest.create({}))
			.then((response) => {
				// Live-fetched Baseten models. The SDK-curated catalog is
				// pulled separately by BasetenModelPicker via
				// `useProviderModels("baseten")` and merged on top of this
				// dynamic slice at render time.
				setBasetenModels(fromProtobufModels(response.models))
			})
			.catch((err) => console.error("Failed to refresh Baseten models:", err))
	}, [])

	const refreshVercelAiGatewayModels = useCallback(() => {
		ModelsServiceClient.refreshVercelAiGatewayModelsRpc(EmptyRequest.create({}))
			.then((response: OpenRouterCompatibleModelInfo) => {
				const models = fromProtobufModels(response.models)
				setVercelAiGatewayModels(models)
			})
			.catch((error: Error) => console.error("Failed to refresh Vercel AI Gateway models:", error))
	}, [])

	// Auto-refresh model lists on API key availability
	useEffect(() => {
		if (!openRouterModels || Object.keys(openRouterModels).length <= 1) {
			refreshOpenRouterModels()
		}
		if (!vercelAiGatewayModels || Object.keys(vercelAiGatewayModels).length === 0) {
			refreshVercelAiGatewayModels()
		}
		if (state.apiConfiguration?.basetenApiKey) {
			refreshBasetenModels()
		}
		if (state.apiConfiguration?.liteLlmApiKey) {
			refreshLiteLlmModels()
		}
	}, [
		refreshOpenRouterModels,
		refreshVercelAiGatewayModels,
		state?.apiConfiguration?.basetenApiKey,
		refreshBasetenModels,
		state?.apiConfiguration?.liteLlmApiKey,
		refreshLiteLlmModels,
	])

	const contextValue: ExtensionStateContextType = {
		...state,
		didHydrateState,
		showWelcome,
		onboardingModels,
		openRouterModels,
		vercelAiGatewayModels,
		hicapModels,
		liteLlmModels,
		openAiModels,
		requestyModels,
		groqModels: groqModelsState,
		basetenModels: basetenModelsState,
		huggingFaceModels,
		providerModelsByProvider,
		latestModelRequestIdByProvider,
		mcpServers,
		totalTasksSize,
		availableTerminalProfiles,
		showMarketplace,
		showMcp,
		mcpTab,
		showSettings,
		settingsNavigationRequest,
		settingsInitialModelTab,
		showHistory,
		showAccount,
		showWorktrees,
		showAnnouncement,
		globalClineRulesToggles: state.globalClineRulesToggles || {},
		localClineRulesToggles: state.localClineRulesToggles || {},
		localCursorRulesToggles: state.localCursorRulesToggles || {},
		localWindsurfRulesToggles: state.localWindsurfRulesToggles || {},
		localAgentsRulesToggles: state.localAgentsRulesToggles || {},
		localWorkflowToggles: state.localWorkflowToggles || {},
		globalWorkflowToggles: state.globalWorkflowToggles || {},
		remoteRulesToggles: state.remoteRulesToggles || {},
		remoteWorkflowToggles: state.remoteWorkflowToggles || {},
		enableCheckpointsSetting: state.enableCheckpointsSetting,

		// Navigation functions
		navigateToMarketplace,
		navigateToMcp,
		navigateToSettings,
		navigateToSettingsModelPicker,
		navigateToHistory,
		navigateToAccount,
		navigateToWorktrees,
		navigateToChat,

		// Hide functions
		hideSettings,
		hideHistory,
		hideAccount,
		hideWorktrees,
		hideAnnouncement,
		closeMarketplaceView,
		setShowAnnouncement,
		setShowWelcome,
		setOnboardingModels,
		startProviderModelsRequest,
		applyProviderModelsResponse,
		setShouldShowAnnouncement: (value) =>
			setState((prevState) => ({
				...prevState,
				shouldShowAnnouncement: value,
			})),
		setMcpServers,
		setRequestyModels,
		setGroqModels,
		setBasetenModels,
		setHuggingFaceModels,
		setShowMarketplace,
		setShowMcp,
		closeMcpView,
		setGlobalClineRulesToggles: (toggles) =>
			setState((prevState) => ({
				...prevState,
				globalClineRulesToggles: toggles,
			})),
		setLocalClineRulesToggles: (toggles) =>
			setState((prevState) => ({
				...prevState,
				localClineRulesToggles: toggles,
			})),
		setLocalCursorRulesToggles: (toggles) =>
			setState((prevState) => ({
				...prevState,
				localCursorRulesToggles: toggles,
			})),
		setLocalWindsurfRulesToggles: (toggles) =>
			setState((prevState) => ({
				...prevState,
				localWindsurfRulesToggles: toggles,
			})),
		setLocalAgentsRulesToggles: (toggles) =>
			setState((prevState) => ({
				...prevState,
				localAgentsRulesToggles: toggles,
			})),
		setLocalWorkflowToggles: (toggles) =>
			setState((prevState) => ({
				...prevState,
				localWorkflowToggles: toggles,
			})),
		setGlobalWorkflowToggles: (toggles) =>
			setState((prevState) => ({
				...prevState,
				globalWorkflowToggles: toggles,
			})),
		setGlobalSkillsToggles: (toggles) =>
			setState((prevState) => ({
				...prevState,
				globalSkillsToggles: toggles,
			})),
		setLocalSkillsToggles: (toggles) =>
			setState((prevState) => ({
				...prevState,
				localSkillsToggles: toggles,
			})),
		setRemoteRulesToggles: (toggles) =>
			setState((prevState) => ({
				...prevState,
				remoteRulesToggles: toggles,
			})),
		setRemoteWorkflowToggles: (toggles) =>
			setState((prevState) => ({
				...prevState,
				remoteWorkflowToggles: toggles,
			})),
		setMcpTab,
		setTotalTasksSize,
		refreshOpenRouterModels,
		refreshVercelAiGatewayModels,
		refreshHicapModels,
		refreshLiteLlmModels,
		setUserInfo: (userInfo?: UserInfo) => setState((prevState) => ({ ...prevState, userInfo })),
		expandTaskHeader,
		setExpandTaskHeader,
	}

	return <ExtensionStateContext.Provider value={contextValue}>{children}</ExtensionStateContext.Provider>
}

export const useExtensionState = () => {
	const context = useContext(ExtensionStateContext)
	if (context === undefined) {
		throw new Error("useExtensionState must be used within an ExtensionStateContextProvider")
	}
	return context
}
