// type that represents json data that is sent from extension to webview, called ExtensionMessage and has 'type' enum which can be 'plusButtonClicked' or 'settingsButtonClicked' or 'hello'

import type { TemporaryExternalPathAuthority } from "@cline/core"
import type { GeneratedMedia } from "@cline/shared"
import { WorkspaceRoot } from "@shared/multi-root/types"
import { RemoteConfigFields } from "@shared/storage/state-keys"
import type { Environment } from "../config"
import { AutoApprovalSettings } from "./AutoApprovalSettings"
import { ApiConfiguration } from "./api"
import type { PauseReasonProjection } from "./pause-reason"

/**
 * ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01:
 * Webview-safe summary shape for a ModelProfile. Defined here (in
 * the shared module that both host and webview import) so the wire
 * contract has a single source of truth. Mirrors the canonical
 * `ModelProfileSummary` produced by
 * `apps/vscode/src/sdk/profile-store/webview-summary.ts`.
 */
export interface ModelProfileSummary {
	profileId: string
	name: string
	providerId: string
	modelId: string
	isActive: boolean
	isDefault: boolean
}

/**
 * ACT-CLINEMM-SESSION-AUTONOMY01:
 * Runtime mirror of the host-owned session auto-approval override.
 * The webview MUST NOT use this as the security authority — it is a
 * read-only render target.
 */
export type SessionAutoApprovalOverride = "none" | "all" | "all-learn"

export interface SessionAutoApprovalState {
	override: SessionAutoApprovalOverride
	/**
	 * The active SDK session id when the override is bound. Undefined
	 * when inactive. The webview uses this to render "active for current task".
	 */
	sessionId?: string
}

/**
 * CORRECTION01:
 * Ephemeral pre-arm intent. When this is "all", the next task that
 * obtains its session id will be bound to the override automatically
 * (one-shot consumption). The webview renders "Armed for next task"
 * when armed !== "none".
 */
export type SessionAutoApprovalArmedState = SessionAutoApprovalOverride

import { BrowserSettings } from "./BrowserSettings"
import { ClineFeatureSetting } from "./ClineFeatureSetting"
// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the host-side
// cache telemetry projection published on the wire for the TaskHeader.
import type { CacheTelemetryProjection } from "./cacheTelemetryProjection"
import { BannerCardData } from "./cline/banner"
import { ClineRulesToggles } from "./cline-rules"
import type { CloudTaskTargetView, CurrentCloudTaskInfo } from "./cloud/cloud-sessions"
import { HistoryItem } from "./HistoryItem"
import { McpDisplayMode } from "./McpDisplayMode"
import { ClineMessageModelInfo } from "./messages"
import { OnboardingModelGroup } from "./proto/cline/state"
import { Mode } from "./storage/types"
import { TelemetrySetting } from "./TelemetrySetting"
import type { TwlProgress } from "./twl-progress"
import { UserInfo } from "./UserInfo"
// webview will hold state
export interface ExtensionMessage {
	type: "grpc_response" // New type for gRPC responses
	grpc_response?: GrpcResponse
}

export type GrpcResponse = {
	message?: any // JSON serialized protobuf message
	request_id: string // Same ID as the request
	error?: string // Optional error message
	is_streaming?: boolean // Whether this is part of a streaming response
	sequence_number?: number // For ordering chunks in streaming responses
}

export type Platform = "aix" | "darwin" | "freebsd" | "linux" | "openbsd" | "sunos" | "win32" | "unknown"

export const DEFAULT_PLATFORM = "unknown"

export const COMMAND_CANCEL_TOKEN = "__cline_command_cancel__"

/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W5.2).
 *
 * The COMPACT, TRUTHFUL diagnostic status of the recording surface.
 *
 * It carries NO content, NO command output and NO user text: it is a
 * data projection of the recording state only.
 */
export interface DiagnosticStatus {
	/** The local incident capture is armed and recording. */
	readonly recordingActive: boolean
	/**
	 * Only SOME of the applicable diagnostic sources are armed.
	 *
	 * In a public build the base capture is armed and the optional
	 * lifecycle collectors are not, so the state is PARTIAL; in the
	 * dogfood profile the optional collectors are armed too, so it is
	 * FULL.
	 */
	readonly partialAvailability: boolean
	/** How many of the applicable diagnostic sources are armed. */
	readonly armedSourceCount: number
	/** How many diagnostic sources are applicable in total. */
	readonly applicableSourceCount: number
	/** The outcome of the most recent manual capture, when there was one. */
	readonly lastCapture?: {
		readonly outcome: "capture_in_progress" | "persisted" | "partial_capture" | "persistence_failed"
		readonly incidentId: string
		readonly message: string
		readonly at: number
	}
}

export interface ExtensionState {
	/**
	 * ACT-CLINEMM-SESSION-AUTONOMY01:
	 * Ephemeral session-scoped auto-approval override. Never persisted.
	 * Lifecycle is owned by SdkController (cleared on clearTask/cancelTask).
	 * The webview is a pure mirror of this state — the host is the security authority.
	 */
	sessionAutoApproval?: SessionAutoApprovalState
	/**
	 * Backwards-compatible alias used by some webview consumers; same payload.
	 */
	sessionAutonomy?: SessionAutoApprovalState
	/**
	 * ACT-CLINEMM-SESSION-AUTONOMY01-CORRECTION01:
	 * One-shot pre-arm intent. When this is "all", the next task starts
	 * already bound to the session override (the arm is consumed at first
	 * session id read). The webview uses this to render "Armed for next task".
	 */
	sessionAutoApprovalArmed?: SessionAutoApprovalArmedState
	/**
	 * ACT-CLINEMM-ALM-02: the operator's PERSISTENT GLOBAL Learn preference.
	 * One boolean, mirrored from the host-owned durable global setting. The
	 * webview is a pure mirror: the toggle writes through the operator
	 * settings RPC and reflects the acknowledged host state.
	 */
	clinemmApprovalLearningEnabled?: boolean
	isNewUser: boolean
	welcomeViewCompleted: boolean
	onboardingModels: OnboardingModelGroup | undefined
	apiConfiguration?: ApiConfiguration
	autoApprovalSettings: AutoApprovalSettings
	browserSettings: BrowserSettings
	remoteBrowserHost?: string
	preferredLanguage?: string
	mode: Mode
	clineMessages: ClineMessage[]
	checkpointRestoreInput?: {
		text: string
		images?: string[]
		files?: string[]
		sessionId: string
	}
	/**
	 * The single authoritative UI mode for the current turn, owned by the extension. The webview
	 * renders the footer/buttons/thinking indicator from this, NOT from the tail of clineMessages.
	 * Optional for classic/legacy (absent => webview falls back to legacy tail heuristics).
	 */
	turnState?: TurnState
	/**
	 * ACT-CLINEMM-P0-BLOCKED-RECOVERY-PUBLICATION-AND-UI-AUTHORITY01 — BRPU01
	 *
	 * The host's current recovery-control projection (see
	 * {@link BlockedRecoveryProjection}). When present with
	 * `reason: "observation_unavailable"`, the webview's button selector
	 * MUST suppress the ordinary Retry affordance and surface Start New
	 * Task as the only supported recovery action.
	 *
	 * Optional and additive. Absent when no eligible active recovery
	 * restriction exists. Lifetime: stamped on every
	 * `getStateToPostToWebview` push; cleared when the BCB barrier is
	 * released.
	 */
	blockedRecovery?: BlockedRecoveryProjection
	/**
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: cumulative runtime-derived task
	 * metrics, owned by the host-side {@link TaskTelemetryTracker} and surfaced
	 * to the Task Header as a read-only projection.
	 *
	 * Intentionally NOT a context/token/compaction surface — that accounting
	 * stays isolated in `CONTEXT-ACCOUNTING-TRUTH01`. The webview renders
	 * "—" for the strip when this field is undefined (no canonical authority
	 * on the wire) rather than reconstructing telemetry from message prose.
	 *
	 * Lifetime: bound to a single task identity. Reset on new task. Cumulative
	 * across the visible task's multiple turns/follow-ups.
	 */
	taskTelemetry?: TaskHeaderTelemetryStrip
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the
	 * HOST-PROJECTED cache telemetry for the current task.
	 *
	 * The host projects this at the state-publication boundary from the
	 * incumbent message stream (see
	 * `SdkController.projectCacheTelemetryForPublication`). The webview
	 * renders the projection's section string VERBATIM and never computes a
	 * cache-read share itself, so there is exactly ONE accounting authority.
	 *
	 * Absent means "no cache observation for this task" and the header renders
	 * NOTHING — an absent projection is an absent observation, never a zero.
	 */
	cacheTelemetry?: CacheTelemetryProjection
	/**
	 * ACT-CLINEMM-TWL-HEADER-PROGRESS-01 — the host-published TASK WORK
	 * LEDGER progress projection for the active task.
	 *
	 * It is EPHEMERAL derived data: a pure projection of the committed TWL
	 * model, recomputed by the host at publication time. It is never
	 * persisted, never independently synchronized, and never the source of an
	 * engineering decision — the ledger's own committed model is.
	 *
	 * Present only when a ledger is bound to the active session. When it is
	 * absent the task header renders NOTHING (an empty bar would read as
	 * "0% complete", which is a fabricated measurement).
	 */
	twlProgress?: TwlProgress
	/**
	 * ACT-MYC-CLINEMM02-C: session-start `myc prime` automation
	 * projection. Read-only mirror of the latest recorded prime
	 * result for the active session (see
	 * `apps/vscode/src/sdk/myc-prime-automation.ts`).
	 *
	 * Wire contract: present iff a session is active AND a prime has
	 * been recorded for it. Statuses:
	 *   - `"pending"`  reserved (not currently emitted by any path)
	 *   - `"ok"`       prime returned a non-empty text result
	 *   - `"failed"`   prime threw / returned empty / non-text content
	 *                   (with `error` carrying the underlying message)
	 *   - `"skipped"`  no `myc` MCP server configured (with `error`
	 *                   explaining why)
	 *
	 * The prime result is NOT injected into the model's initial
	 * context in this ACT (that requires a `StartSessionBootstrap`
	 * shape change — `REQUIRES_SEPARATE_DESIGN`). It is exposed
	 * purely for diagnostic observability on the wire.
	 */
	mycPrimeAutomation?: {
		sessionId: string
		status: "pending" | "ok" | "failed" | "skipped"
		text?: string
		error?: string
		ts: number
	}
	/**
	 * ACT-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE-AND-APPROVAL-LIVE-CAPTURE01:
	 * effective diagnostic-knob state for the current extension host
	 * runtime. Computed host-side by
	 * {@link resolveEffectiveDiagnosticKnobs} from
	 * `isDogfoodRuntime()` + env overrides + the resolved V2 capture
	 * path. The webview TaskHeader indicator renders the letters V / I
	 * / A / P / D / T in canonical order (e.g. `"VIAPDT"` for the dogfood
	 * initial render once T landed via
	 * `ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01`; `"VIAPD"` was
	 * the pre-T historical value; `"VIAP"` was the pre-D historical value;
	 * `"VIP"` was the pre-A historical value). Hidden entirely in public
	 * (when `isDogfood === false` all six are false and the field is
	 * omitted from the UI).
	 *
	 * Wire contract: always present. Each knob is a boolean. `a`
	 * follows the same identity+env-var precedence as `i` and `p`
	 * (identity-gated, `CLINEMM_DIAG_ACTIVITY_STATE_V1` overridable,
	 * default-on in dogfood). `d` is the TSWPD gate, identity-gated
	 * and overridable via
	 * `CLINEMM_DIAG_TURNSTATE_WRITER_PROVENANCE=<truthy>` (default-on
	 * in dogfood).
	 *
	 * ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: `t` is the
	 * centralized model-behavior flight-recorder enable bit. It is the
	 * OBSERVATIONAL live recorder state (`isModelBehaviorTraceEnabled()`),
	 * NOT a recomputation of the dogfood profile default — the profile
	 * only decides the STARTUP default, so a manual live toggle is
	 * reflected truthfully.
	 */
	diagnosticKnobs?: {
		readonly v: boolean
		readonly i: boolean
		readonly a: boolean
		readonly p: boolean
		readonly d: boolean
		/**
		 * ACT-CLINEMM-DOGFOOD-MODEL-BEHAVIOR-TRACE-VIAPDT01: the live
		 * model-behavior flight-recorder enable bit.
		 */
		readonly t: boolean
	}
	/**
	 * ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01:
	 *
	 * The webview-facing projection of defined ModelProfiles, computed
	 * host-side by `SdkController.modelProfilesOwner`. The shape is
	 * the canonical `ModelProfileSummary` (no secret material — see
	 * `apps/vscode/src/sdk/profile-store/webview-summary.ts`).
	 *
	 * Webview consumers:
	 *   - `ModelProfileQuickSwitch` (chat footer) — list + selection
	 *   - `ModelProfilesSection` (Settings) — list + CRUD
	 *
	 * Source authority: `projectModelProfilesForWebview` in
	 * `apps/vscode/src/sdk/profile-store/owner.ts`. The webview MUST
	 * NOT recompute `isActive`/`isDefault` — these flags are baked in
	 * by the host projection.
	 *
	 * Empty array is a valid state (no profiles defined yet — legacy
	 * behavior preserved).
	 */
	modelProfiles?: ModelProfileSummary[]
	/**
	 * ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01:
	 *
	 * The globally-bound default ModelProfile id. New tasks created
	 * without an `activeProfileId` HistoryItem binding inherit this
	 * profile.
	 *
	 * `null` (NOT undefined) is the explicit "no default set" state.
	 * The Settings UI uses this to render the "Set as default" toggle
	 * correctly.
	 */
	defaultModelProfileId?: string | null
	/**
	 * ACT-CLINEMM-MODEL-PROFILES-PRODUCTION-WIRING01:
	 *
	 * The currently-active ModelProfile id for the current task,
	 * sourced from `HistoryItem.activeProfileId`. `null` when no
	 * profile is bound.
	 *
	 * The chat footer quick-switch uses this to render the
	 * "current profile" affordance.
	 */
	activeModelProfileId?: string | null
	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-WEBVIEW-SHADOW-PROJECTION-CUTOVER01:
	 *
	 * The webview-facing projection of the canonical TaskState shadow for
	 * Thinking/presentation. Source authority:
	 *
	 *   - LOCAL + qualified shadow available → projected from
	 *     `SdkController.getLocalShadowProjection().execution.modelStreaming`
	 *     (the same canonical mapper the wiring already produces for the
	 *     arbiter differential). Source = `"shadow"`.
	 *   - LOCAL qualified shadow absent → falls back to the legacy
	 *     `TurnStateTracker.phase === "streaming"` projection. Source =
	 *     `"legacy"` — same value the legacy `turnState` field encodes,
	 *     preserved byte-equivalent so Hub/Remote consumers see no
	 *     observable delta.
	 *
	 * The three webview `Thinking` consumers migrated in E7.1
	 * (ChatRow `case "reasoning"`, RequestStartRow inline shimmer,
	 * useThinkingLoaderRow — threaded via MessagesArea) MUST consume
	 * this field instead of reaching into `turnState.phase` directly.
	 * The TaskHeader state label (`apps/vscode/webview-ui/src/components/chat/task-header/TaskHeaderTelemetry.tsx`)
	 * is explicitly NOT migrated by E7.1 — its `taskHeaderStateLabel`
	 * helper consumes the full multi-phase `turnState.phase` vocabulary
	 * ("Working" / "Approval" / "Complete" / "Error" / "Paused" /
	 * "Your turn") and is left for an E7.1-2 slice. Migrating it requires
	 * a richer TurnPhase-shaped projection that is out of scope for
	 * the current ACT.
	 *
	 * ACT-CLINEMM-AWAITING-FOLLOWUP-USER-ACTION-SEMANTICS01: the
	 * `awaiting_followup` projection at `stateLabel` was changed from
	 * "Waiting" to "Your turn" (user-owned action language). This is a
	 * display-only change — the wire `TurnPhase` vocabulary and the
	 * state-machine contracts are unchanged.
	 *
	 * The legacy `turnState` field is retained for non-thinking
	 * presentation concepts (button set, composer lockout, follow-up
	 * routing) that E7.1 explicitly does not migrate.
	 *
	 * Lifetime: stamped every `getStateToPostToWebview` push; reset on
	 * new task. Webview consumers should treat `undefined` as the
	 * legacy-safe state (no Thinking) — the canonical producer never
	 * publishes `undefined` while a controller is alive.
	 *
	 * Note: the `seq` field on the projection is stamped from
	 * `TurnStateTracker.seq` for transport-level fencing (the same
	 * monotonic seq semantics the legacy `turnState.seq` field carries),
	 * but the migrated E7.1 consumers do NOT compare it directly — the
	 * stale-push-fencing rule is applied upstream on the wire (the
	 * webview replica reducer's seq gating), not inside the consumers.
	 */
	thinkingPresentation?: ThinkingPresentationProjection
	/**
	 * ACT-CLINEMM-TASKHEADER-CANONICAL-PROJECTION-MIGRATION01:
	 *
	 * The webview-facing TaskHeader state projection. The TaskHeader
	 * state label consumers (TaskHeaderTelemetry.tsx →
	 * taskHeaderStateLabel) consume this projection instead of
	 * `turnState.phase` directly. The projection carries the full
	 * multi-phase vocabulary (`idle` / `streaming` /
	 * `awaiting_approval` / `awaiting_followup` / `compacting` /
	 * `completed` / `error` / `resumable`) plus a provenance tag
	 * (`source: "shadow" | "host" | "legacy"`).
	 *
	 * Source authority (frozen by the THCP01 selector contract):
	 *
	 *   - `"host"`    — host-owned compaction system transition. The
	 *                   canonical shadow cannot represent this phase
	 *                   (compaction is not a runtime event), so the
	 *                   host is the only legitimate authority for the
	 *                   `compacting` label.
	 *   - `"shadow"`  — canonical @cline/agents TaskStateShadow
	 *                   projection (`getLocalShadowPhase()`). The
	 *                   shadow's `turnPhase` is the authority for 7 of
	 *                   the 8 phases (idle / streaming /
	 *                   awaiting_approval / awaiting_followup /
	 *                   completed / error / resumable).
	 *   - `"legacy"`  — Hub/Remote absence fallback (or Local
	 *                   pre-observation collapse), same byte-equivalent
	 *                   semantics as the E7.1 Thinking legacy branch.
	 *
	 * `seq` is stamped from `TurnStateTracker.seq` for transport-level
	 * stale-push fencing (same domain as `thinkingPresentation.seq`).
	 * The webview replica reducer applies the seq gating upstream;
	 * individual THCP consumers do NOT compare `seq` directly.
	 *
	 * Lifecycle: stamped every `getStateToPostToWebview` push; reset
	 * on new task. Webview consumers should treat `undefined` as the
	 * legacy-safe state (no TaskHeader projection authority) — the
	 * canonical producer never publishes `undefined` while a controller
	 * is alive.
	 *
	 * The legacy `turnState` field is retained for non-TaskHeader
	 * presentation concepts (button set, composer lockout, follow-up
	 * routing) that this ACT explicitly does not migrate.
	 */
	taskHeaderPresentation?: TaskHeaderPresentationProjection
	/**
	 * Follow-up prompts submitted while the active agent turn is still running.
	 * These are owned by the SDK pending-prompt queue and are sent after the
	 * current turn reaches a safe continuation point.
	 */
	queuedPrompts?: QueuedPrompt[]
	/**
	 * Monotonic version of this state snapshot. The webview applies a snapshot only if its
	 * stateVersion is newer than the last applied, so stale/out-of-order state pushes are
	 * ignored. Stamped by the extension. Optional for classic/legacy.
	 */
	stateVersion?: number
	/**
	 * Conversation/replica fence for this snapshot (see ClineMessage.epoch). A snapshot with a
	 * newer epoch replaces the webview transcript; an older one is dropped; an equal one merges.
	 * Optional for classic/legacy.
	 */
	epoch?: number
	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C1-CORRECTION01:
	 * Debug-only wire bit. Stamped `true` by the extension when the user has toggled
	 * `cline.debug.togglePostTerminalAuthorityDiagnostic` ON via the workspace state.
	 * The webview reads this field on its first state push and enables its own side of
	 * the diagnostic recorder. In production (no toggle ever fired) the field is
	 * always `undefined` and the wire shape is byte-for-byte identical to C0.
	 */
	_ptadEnabled?: boolean
	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-REAL-DOGFOOD-POST-TERMINAL-AUTHORITY-SPLIT-TRIAGE01-C2-CORRECTION01-REPLICA-TRUTH:
	 * Diagnostic-only monotonic push ID. Stamped by the extension on every
	 * ExtensionState push (sampled from the shared `MessageIdMinter` counter)
	 * ONLY when the workspace-state PTAD toggle is ON. The webview reads this
	 * field and propagates it verbatim into every webview-side diagnostic
	 * record so `_ptadPushId` equality proves same-push correlation across
	 * the realm boundary — independent of the wire `stateVersion` (which is
	 * no longer the diagnostic correlation authority because all live
	 * captured records used `stateVersion=0`). In production (toggle OFF)
	 * the field is always `undefined` and the wire shape is unchanged.
	 */
	_ptadPushId?: number
	currentTaskItem?: HistoryItem
	/**
	 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W5.2):
	 * the COMPACT, TRUTHFUL diagnostic status of the recording surface.
	 *
	 * It carries NO content, NO command output and NO user text: it is
	 * a data projection of the recording state only.
	 */
	diagnosticStatus?: DiagnosticStatus
	/**
	 * ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	 * (nineteenth-pass, twenty-first-pass):
	 *
	 * Authoritative current working-context estimate (W) for the
	 * active task, mirrored from
	 * `AgentRuntimeStateSnapshot.currentWorkingContextEstimate`
	 * by the host-side carrier
	 * (`apps/vscode/src/sdk/working-context-host-capture.ts`)
	 * and projected into the webview state payload by
	 * `getStateToPostToWebview`.
	 *
	 * Field semantics:
	 *   - `number`:  runtime-published W. Drives the bar
	 *                numerator (Boundary 5).
	 *   - `null`:    runtime is active but the latest event
	 *                carried no W. TaskHeader renders the
	 *                bar UNAVAILABLE (reviewer
	 *                twentieth-pass fallback B). P must not
	 *                masquerade as W.
	 *   - `undefined`: carrier absent / legacy / classic /
	 *                no Boundary 3 -> 4 wiring. TaskHeader
	 *                falls back to P
	 *                (lastApiReqContextInputTokens) so the
	 *                legacy bar continues to render.
	 *
	 * Distinct from `lastApiReqContextInputTokens` (which is
	 * the disjoint sum `tokensIn + cacheReads + cacheWrites`
	 * from the last `api_req_started` message — provider-driven
	 * P). The numerator of the TaskHeader ContextWindow bar
	 * consumes W INSTEAD OF P (when W is present). The P
	 * fallback is the ONLY path where P drives the bar; it
	 * exists for legacy / classic compatibility, not as a
	 * silent W-as-P substitution.
	 *
	 * Transport-only: the carrier does NOT call
	 * `estimateRequestInputTokens` or `estimateMessageTokens`
	 * to derive this value. W is read verbatim from the
	 * runtime event payload.
	 *
	 * Fail-closed: the carrier uses unconditional assignment
	 * semantics (runtime-published `undefined` is normalized
	 * to `null`), so the host W slot becomes `null` when the
	 * runtime emits a no-W `working-context-state-changed`
	 * event. UNDEFINED_W_STALE_REUSE is FORBIDDEN.
	 */
	currentWorkingContextEstimate?: number | null
	mcpMarketplaceEnabled?: boolean
	mcpDisplayMode: McpDisplayMode
	planActSeparateModelsSetting: boolean
	enableCheckpointsSetting?: boolean
	platform: Platform
	environment?: Environment
	/** The editor Cline runs in, as the host reports it ("Visual Studio Code", "Cursor", "PyCharm Professional"). */
	hostName?: string
	shouldShowAnnouncement: boolean
	taskHistory: HistoryItem[]
	telemetrySetting: TelemetrySetting
	shellIntegrationTimeout: number
	terminalReuseEnabled?: boolean
	defaultTerminalProfile?: string
	vscodeTerminalExecutionMode: string
	backgroundCommandRunning?: boolean
	backgroundCommandTaskId?: string
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01:
	 * Per-job lifecycle projection keyed by CommandJob jobId.
	 *
	 * Updated by `SdkController.updateBackgroundCommandState`:
	 *   `(true,  jobId)`                  → `this[jobId] = "running"`
	 *   `(false, jobId, terminalState)`   → `this[jobId] = terminalState`
	 *     (one of `"exited"` / `"cancelled"` /
	 *      `"deadline_exceeded"` /
	 *      `"spawn_failed"` / `"containment_failed"`)
	 *   `(false, undefined, terminalState)` (the >0->0 legacy
	 *      cardinal pathway)              → every currently-"running"
	 *                                        entry becomes `terminalState`
	 *                                        (or `"terminal"` as the
	 *                                        fallback projection value).
	 *
	 * Consulted by `ChatRow` so the row's live "Backgrounded" + Cancel
	 * affordance flips to terminal / hidden when the authoritative
	 * CommandJob has finalized. The historical `clineMessages` entry
	 * is NOT mutated; the projection is an overlay only.
	 *
	 * ORTHOGONAL to `backgroundCommandRunning` (the scalar TaskHeader
	 * gauge) and `backgroundCommandTaskId` (the LAST active jobId).
	 * The map supports multi-job independence: BCTCP-06 proves two
	 * sibling rows can render different lifecycle phases; the
	 * correction01 production-shaped test
	 * `background-command-terminal-card-projection01.bctcp01.test.tsx`
	 * BCTCP-08 (and the controller companion BCTCP-CTL-10) prove the
	 * correct semantics when J1 terminalizes while J2 continues
	 * running.
	 *
	 * Production invariant:
	 *   `Object.values(this).includes("running")` is equivalent to
	 *   `backgroundCommandRunning === true` (the same seam maintains
	 *   both — the controller recomputes the scalar from the map on
	 *   every callback).
	 *
	 * Bounded terminal reason set: this ACT ships the
	 * `CommandJobState` minus `"running"` enumeration verbatim so the
	 * pill renders the exact reason (Cancelled / Deadline exceeded
	 * / Spawn failed / Containment failed / Exited) instead of
	 * collapsing everything to "Completed".
	 */
	backgroundCommandJobStates?: Record<
		string,
		"running" | "exited" | "cancelled" | "deadline_exceeded" | "spawn_failed" | "containment_failed" | "terminal"
	>
	/**
	 * ACT-CLINEMM-BJCC-04-C1 (W1) — READ-ONLY PROJECTION OF EXISTING OWNER
	 * METADATA.
	 *
	 * `backgroundCommandJobStates` is CONTROLLER-LEVEL and session-LESS, so a
	 * job identity appearing in it is NOT by itself evidence that the identity
	 * belongs to the task the operator is looking at. The host already owns the
	 * missing discriminator: `SdkController.backgroundCommandJobOwners` records
	 * the LAUNCH-TIME `ownerSessionId` of each job (PHCF01/PHCF17 owner
	 * isolation). This field publishes exactly that identity — nothing is
	 * derived, inferred or added.
	 *
	 * Absence of an entry means the owner was never recorded (older host, or a
	 * caller that did not supply it); it is NOT evidence that the job belongs to
	 * the current session. A consumer MUST treat "owner recorded and different
	 * from the active session" as FOREIGN and "owner absent" as UNKNOWN.
	 *
	 * Carries NO cancellation, delivery, settlement or completion authority.
	 */
	backgroundCommandJobOwnerSessionIds?: Record<string, string>
	/**
	 * ACT-CLINEMM-BJCC-04-C1 (W1) — the session identity the published snapshot
	 * was built for, so the owner map above can be compared against it without
	 * the webview guessing which session it is rendering.
	 *
	 * Read-only identity. No new authority.
	 */
	backgroundCommandActiveSessionId?: string
	/**
	 * True while a foreground (VS Code terminal) command is awaited by a
	 * run_commands tool call. Drives the "Proceed While Running" button.
	 */
	foregroundCommandRunning?: boolean
	lastCompletedCommandTs?: number
	userInfo?: UserInfo
	version: string
	/**
	 * ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01: narrow, OPTIONAL
	 * host-owned build display identity for the composer footer
	 * (`4.1.26-5c056ea5f`, or just `4.1.26` with a tooltip when the packaged
	 * commit cannot be verified). Absent on older hosts/snapshots — the
	 * webview defers rendering instead of fabricating a hash.
	 */
	buildDisplayIdentity?: {
		readonly label?: string
		readonly tooltip?: string
	}
	/**
	 * Which rollout bundle this build is ("legacy" or "next"). Only present for
	 * bundles built by the combined rollout workflow; undefined for ordinary builds.
	 */
	extensionVariant?: "legacy" | "next"
	distinctId: string
	globalClineRulesToggles: ClineRulesToggles
	localClineRulesToggles: ClineRulesToggles
	localWorkflowToggles: ClineRulesToggles
	globalWorkflowToggles: ClineRulesToggles
	localCursorRulesToggles: ClineRulesToggles
	localWindsurfRulesToggles: ClineRulesToggles
	remoteRulesToggles?: ClineRulesToggles
	remoteWorkflowToggles?: ClineRulesToggles
	localAgentsRulesToggles: ClineRulesToggles
	mcpResponsesCollapsed?: boolean
	useAutoCondense?: boolean
	compactionStrategy?: string
	// ACT-CLINEMM-USER-CONTEXT-CEILING01: user-controlled operating context
	// ceiling. Undefined = Auto (canonical model/provider effective input
	// capacity). A positive integer lowers the operating capacity that
	// drives auto-compaction; it can never expand the model/provider limit.
	userContextCeiling?: number
	webSearchEnabled?: boolean
	subagentsEnabled?: boolean
	worktreesEnabled?: ClineFeatureSetting
	favoritedModelIds: string[]
	// NEW: Add workspace information
	workspaceRoots: WorkspaceRoot[]
	primaryRootIndex: number
	isMultiRootWorkspace: boolean
	multiRootSetting: ClineFeatureSetting
	lastDismissedInfoBannerVersion: number
	lastDismissedModelBannerVersion: number
	lastDismissedCliBannerVersion: number
	dismissedBanners?: Array<{ bannerId: string; dismissedAt: number }>
	hooksEnabled?: boolean
	// ACT-CLINEMM-BEFOREMODEL-OPERATOR-CHECKPOINT-01: the operator-
	// configurable, request-local `beforeModel` completion checkpoint.
	// Defaults mirror the persisted state-key defaults (OFF / empty / 4).
	beforeModelCheckpointEnabled?: boolean
	beforeModelCheckpointText?: string
	beforeModelCheckpointInterval?: number
	remoteConfigSettings?: Partial<RemoteConfigFields>
	remoteConfigRevision?: number
	globalSkillsToggles?: Record<string, boolean>
	localSkillsToggles?: Record<string, boolean>
	backgroundEditEnabled?: boolean
	optOutOfRemoteConfig?: boolean
	remoteConfigAvailable?: boolean
	showFeatureTips?: boolean
	// ACT-CLINEMM-SETTINGS-SANDBOX-CAPABILITIES-IMPLEMENTATION01:
	// Persisted Settings values for the sandbox capability toggles.
	// Defaults to undefined (= deny/deny = pre-ACT runtime); when the
	// user touches the toggle, become true. See state-keys.ts.
	clinemmSafeYoloAllowNetwork?: boolean
	clinemmSafeYoloAllowSshAgent?: boolean
	// ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01:
	// User-enabled, expiring exception to R0 workspace path authority.
	// Defaults to [] (the pre-ACT contract;
	// MIGRATION_OR_DEFAULT_AUTHORITY_DELTA = 0 for the absent-key
	// category). The host filters expired entries at policy
	// evaluation time; the validator REJECTS at write time any
	// entry whose expiresAt exceeds now + 24h.
	clinemmTemporaryExternalPathAuthorities?: TemporaryExternalPathAuthority[]
	// ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01:
	// Explicit, persistent operator opt-in (strictly boolean, default
	// false) for a bounded R0 read-only path-containment exception on the
	// SINGLE fixed canonical macOS root `/private/tmp`, surviving the 24h
	// lease horizon and extension restarts until revoked. Absent/false is
	// exactly the incumbent ordinary behaviour; only a literal boolean
	// `true` grants the fixed root at the host policy decision boundary.
	clinemmAlwaysAllowPrivateTmpR0?: boolean
	banners?: BannerCardData[]
	welcomeBanners?: BannerCardData[]
	/** Cline Cloud sessions rollout flag; shows the Settings toggle. */
	cloudSessionsAvailable?: boolean
	/** Cline Cloud sessions are available and turned on in Settings. */
	cloudSessionsEnabled?: boolean
	/** Where a new task runs, resolved from the user's choice, the account's repositories and the workspace. */
	cloudTaskTarget?: CloudTaskTargetView
	/** Present while the displayed task runs in Cline Cloud. */
	currentCloudTask?: CurrentCloudTaskInfo
	/** Cline model the displayed cloud task runs on, else the one a new cloud task would use. */
	cloudModelId?: string
	/** Cline model a new cloud task would run on; Settings edits this one. */
	nextCloudModelId?: string
	/** Whether the account has ClinePass for cloud tasks; unset until checked, or when the check failed. */
	clinePassSubscribed?: boolean
	openAiCodexIsAuthenticated?: boolean
}

/**
 * ACT-CLINEMM-ELM-ARCHITECTURE01-E7.1-WEBVIEW-SHADOW-PROJECTION-CUTOVER01:
 *
 * Wire-shape for the webview-facing `Thinking`/`model streaming` projection.
 * The webview renders the Thinking indicator from this projection in the
 * three consumers actually migrated by E7.1:
 *
 *   - ChatRow `case "reasoning"` Thinking shimmer
 *   - RequestStartRow inline shimmer
 *   - useThinkingLoaderRow loader row (pre-reasoning; threaded via MessagesArea)
 *
 * — NOT from `turnState.phase` directly. The TaskHeader state label
 * (`apps/vscode/webview-ui/src/components/chat/task-header/TaskHeaderTelemetry.tsx`)
 * is explicitly OUT OF SCOPE for E7.1; its `taskHeaderStateLabel` helper
 * consumes the full multi-phase `turnState.phase` vocabulary ("Working" /
 * "Approval" / "Complete" / "Error" / "Paused" / "Your turn") and is left
 * for an E7.1-2 slice. Migrating it requires a richer TurnPhase-shaped
 * projection that the current shape does not carry.
 *
 * ACT-CLINEMM-AWAITING-FOLLOWUP-USER-ACTION-SEMANTICS01: the
 * `awaiting_followup` projection at `stateLabel` was changed from
 * "Waiting" to "Your turn" — user-owned action language. The wire
 * `TurnPhase` and the state-machine contracts are unchanged.
 *
 * Two-source rule (frozen):
 *
 *   - `source: "shadow"`  — projected from the canonical TaskState shadow
 *     (`SdkController.getLocalShadowProjection().execution.modelStreaming`).
 *     This is the LOCAL qualified path; `modelStreaming` reflects the
 *     canonical `AgentRuntime.snapshot().execution.modelStreaming` flag,
 *     independent of the legacy `TurnStateTracker.phase`.
 *   - `source: "legacy"`  — projected from `TurnStateTracker.phase ===
 *     "streaming"`. Hub/Remote hosts (no `taskStateShadowWiring`), LOCAL
 *     sessions with no canonical snapshot yet, and the absence-state
 *     collapse (CONTRACT_2 in `task-state-shadow-arbiter-mapper.ts`).
 *
 * Webview consumers MUST tolerate both sources. Mutation-kill tests pin
 * the dual-source rule: T2_LEGACY_INDEPENDENCE (canonical mapper ignores
 * legacy phase) and T8_NECESSITY (canonical mapper captures new mutations).
 *
 * The shape is intentionally minimal — only the facts the three migrated
 * Thinking consumers actually need. Other TurnPhase concepts (button set,
 * composer lockout, follow-up routing, TaskHeader state label) keep
 * reading `turnState.phase` and are explicitly OUT OF SCOPE for E7.1.
 */
export interface ThinkingPresentationProjection {
	/**
	 * Whether the agent is currently producing model output. Drives:
	 *   - ChatRow `case "reasoning"` Thinking shimmer
	 *   - RequestStartRow inline shimmer
	 *   - useThinkingLoaderRow loader row (pre-reasoning)
	 *
	 * The TaskHeader state label is NOT driven by `modelStreaming`
	 * (it carries the multi-phase `turnState.phase` vocabulary;
	 * E7.1-2 will plumb a richer projection for it).
	 */
	modelStreaming: boolean
	/**
	 * Which authority produced `modelStreaming`. Diagnostic only; do not
	 * branch behavior on this in production code paths — the value is the
	 * same regardless of source (the legacy fallback is byte-equivalent).
	 */
	source: "shadow" | "legacy"
	/**
	 * Stamped from `TurnStateTracker.seq`. Transport-level stale-push
	 * fencing is applied UPSTREAM by the webview replica reducer's seq
	 * gating (`apps/vscode/webview-ui/src/context/ExtensionStateContext.tsx`),
	 * NOT inside the E7.1 consumers — none of the three migrated
	 * consumers compare `thinkingPresentation.seq` directly. The field
	 * is preserved here so a future E7.1-2 consumer that needs it (or
	 * a diagnostic overlay) can rely on a stable seq stamp.
	 */
	seq: number
}

/**
 * ACT-CLINEMM-TASKHEADER-CANONICAL-PROJECTION-MIGRATION01:
 *
 * Wire shape for the webview-facing `taskHeaderPresentation` field.
 * The TaskHeader state label consumer
 * (`apps/vscode/webview-ui/src/components/chat/task-header/TaskHeaderTelemetry.tsx`)
 * consumes this projection via `taskHeaderStateLabel(taskHeaderPresentation, turnState)`
 * instead of `turnState.phase` directly.
 *
 * Three-source precedence (frozen by `selectTaskHeaderPresentation` in
 * `apps/vscode/src/sdk/task-state-shadow-arbiter-mapper.ts`):
 *
 *   - `"host"`    — host-owned compaction system transition. The
 *                   canonical shadow cannot represent this phase
 *                   (compaction is not a runtime event), so the host
 *                   is the only legitimate authority for the
 *                   `compacting` label.
 *   - `"shadow"`  — canonical `@cline/agents` TaskStateShadow
 *                   projection (`getLocalShadowPhase()`). The shadow's
 *                   `turnPhase` is the authority for 7 of the 8 phases
 *                   (idle / streaming / awaiting_approval /
 *                   awaiting_followup / completed / error / resumable).
 *                   When the shadow is present its value wins over the
 *                   legacy `turnState.phase` (T2_LEGACY_INDEPENDENCE).
 *   - `"legacy"`  — Hub/Remote absence fallback (or Local
 *                   pre-observation collapse), same byte-equivalent
 *                   semantics as the E7.1 Thinking legacy branch.
 *
 * `seq` is stamped from `TurnStateTracker.seq` for transport-level
 * stale-push fencing (same domain as `thinkingPresentation.seq`).
 * The webview replica reducer applies the seq gating upstream;
 * THCP consumers do NOT compare `seq` directly.
 *
 * The shape is intentionally minimal — only the facts the TaskHeader
 * state label needs. The E7.1 contract for `thinkingPresentation`
 * is preserved unchanged.
 */
export interface TaskHeaderPresentationProjection {
	/**
	 * The phase the TaskHeader should render. This is the canonical
	 * multi-phase vocabulary (`idle` / `streaming` /
	 * `awaiting_approval` / `awaiting_followup` / `compacting` /
	 * `completed` / `error` / `resumable`).
	 */
	phase: TurnPhase
	/**
	 * Provenance of `phase`. Exactly one of `"host"` / `"shadow"` /
	 * `"legacy"`. Consumers MAY use this for diagnostics but should
	 * branch the same way regardless of source — the selector
	 * already encoded the authority precedence.
	 */
	source: "shadow" | "host" | "legacy"
	/**
	 * Stamped from `TurnStateTracker.seq`. Transport-level stale-push
	 * fencing is applied UPSTREAM by the webview replica reducer's
	 * seq gating — THCP consumers do NOT compare
	 * `taskHeaderPresentation.seq` directly.
	 */
	seq: number
}

/**
 * The authoritative UI mode for the current agent turn, owned by the extension. The webview reads
 * this instead of inferring mode from the tail of clineMessages.
 */
export type TurnPhase =
	| "idle" // no active turn; input enabled, no buttons
	| "streaming" // model producing content / tool running; Thinking + Cancel
	| "awaiting_approval" // a tool/command/mcp/subagent approval is pending
	| "awaiting_followup" // ask_question / plan_mode_respond / done-without-completion
	// ACT-CLINEMM-COMPACTION-STATE-AUTHORITY01: an internal SYSTEM
	// TRANSITION owns the next progress step — context compaction is
	// actively summarizing/replacing the conversation history. It is
	// NOT model/tool work (`streaming`) and it is emphatically NOT a
	// human wait (`awaiting_followup`): no user action is actionable
	// while it runs. The phase is entered when the compaction divider
	// row goes `started` and the PREVIOUS phase (and its anchor) is
	// restored when compaction reaches any terminal status.
	| "compacting"
	| "completed" // attempt_completion done; Start New Task
	| "error" // api_req_failed / fatal; Retry / recovery
	| "resumable" // task cancelled / interrupted; Resume Task
	// ACT-CLINEMM-OPD-03-C1 — TERMINAL NON-SUCCESS LIFECYCLE DISPOSITION.
	//
	// A TRUTHFUL TERMINAL disposition for an accepted execution occurrence
	// that ENDED WITHOUT SUCCESS and is NOT resumable: the runtime's own
	// APPLIED controlled stop carried a typed completion-dead-end
	// attribution (or an equivalent honest terminal non-success), so there
	// is nothing the operator could act on to resume THIS occurrence.
	//
	// WHY A NEW PHASE AND NOT `idle` / `error` / `resumable`:
	//   - `resumable` advertises the actionable "Resume Task" affordance,
	//     which the operator cannot truthfully act on for a terminal dead
	//     end (I05/I07);
	//   - `error` advertises Retry/"Paused" for a provider failure the
	//     operator can retry;
	//   - `completed` asserts SUCCESS and commits the success effect;
	//   - `idle` alone would leave the authoritative-terminal straggler
	//     guard unable to tell a terminated occurrence from a fresh one,
	//     re-opening same-occurrence resurrection (I08).
	//
	// The phase is AUTHORITATIVE-TERMINAL: a duplicate, late or straggling
	// event can never change the committed outcome or resurrect the run.
	// The typed terminal outcome travels with it on `TurnState`.
	| "terminal_non_success"
	// ACT-CLINEMM-OPD-03-C3 — W2b: NONTERMINAL FINALIZATION.
	//
	// The accepted occurrence is ENDING, but an INDEPENDENTLY AUTHORIZED
	// host-owned obligation is still outstanding: a REALLY RETAINED owner
	// result that the model has not yet observed, and an incumbent authorized
	// continuation can really consume it (I12). Declaring the lifecycle over
	// while such a result is still unobserved would abandon it — so the
	// lifecycle publishes THIS nonterminal state instead: "Finalizing
	// results…".
	//
	// WHY NOT `streaming` / `resumable` / `terminal_non_success`:
	//   - `streaming` advertises model work and an actionable Cancel the
	//     operator cannot meaningfully take here;
	//   - `resumable` advertises the actionable Resume Task (I05/I07);
	//   - `terminal_non_success` would assert the occurrence is OVER before
	//     the retained result was actually consumed.
	//
	// The phase is NOT terminal: the lawful terminal commit happens only
	// AFTER the actual bound consumption of the retained receipt (or after
	// the lawful fence when consumption is impossible). No new continuation
	// authority is granted by this phase — it only witnesses that the
	// incumbent authorized continuation is doing its admitted work.
	| "finalizing"

/**
 * ACT-CLINEMM-OPD-03-C1 — the CLOSED typed terminal outcome.
 *
 * Separate from the coarse `TurnPhase` so a terminal disposition is never
 * inferred from a phase value alone: `completed` is success, a
 * `terminal_non_success` phase carries an explicit DISPOSITION that all
 * consumers (control admission, presentation, persistence) can distinguish
 * from success and from an actionable pause.
 *
 * The shape mirrors the OPD-03 lifecycle algebra
 * (`apps/vscode/elm/opd03-lifecycle/src/Domain.elm`):
 *
 *   type TerminalOutcome
 *     = Succeeded SuccessAuthority
 *     | PartiallyDelivered ResidualSummary
 *     | Blocked ResidualSummary
 *     | Failed FailureReason
 *     | Cancelled CancellationReason
 *
 * A diagnosis (including every integrity fault) is SEPARATE typed data and
 * is NEVER a member of this outcome and never actionable-pause authority.
 */
export type TerminalNonSuccessDisposition = "blocked" | "internal_execution_error"

export interface TerminalOutcome {
	readonly kind: "terminal_non_success"
	/**
	 * `blocked` — a positively established, applicable completion dead end
	 * with no eligible continuation (I03/I04).
	 *
	 * `internal_execution_error` — an honest non-success after a failed or
	 * exhausted owner-bound reconciliation (I12). Never derived from a
	 * diagnosis alone.
	 */
	readonly disposition: TerminalNonSuccessDisposition
	/** The closed cause token the applied decision was bound to. */
	readonly cause: string
	/**
	 * The exact accepted execution occurrence the outcome belongs to, when it
	 * could be bound. A foreign/stale occurrence can never overwrite a
	 * committed terminal outcome.
	 */
	readonly occurrence?: string
}

export interface TurnState {
	phase: TurnPhase
	/** ts of the ClineMessage this phase is "about" (e.g. the pending approval/ask). */
	anchorTs?: number
	/** Monotonic; the webview keeps the highest-seq TurnState and ignores older ones. */
	seq: number
	/**
	 * ACT-CLINEMM-OPD-03-C1 — the typed terminal outcome, present ONLY when
	 * the committed phase is `terminal_non_success`. Replaced in the SAME
	 * mutation as the phase, and cleared by any later phase transition, so a
	 * consumer can never observe a phase paired with a STALE outcome.
	 */
	terminalOutcome?: TerminalOutcome
	/**
	 * ACT-CLINEMM-OPD-01 — AUTHORITATIVE PAUSE REASON PROJECTION.
	 *
	 * Present ONLY when the committed phase is `resumable`, and cleared by
	 * ANY later phase transition (resume, completion, failure, idle, a new
	 * execution episode), because it is replaced in the SAME mutation as
	 * the phase. It carries the authoritative cause of THIS committed
	 * interruption, stamped with the SAME `seq` (and `epoch`/`taskId` when
	 * the committed writer supplied them), so a consumer never correlates
	 * a cause with a phase by timestamp or by "the latest snapshot".
	 *
	 * Additive and optional: a legacy host or a legacy snapshot without it
	 * degrades explicitly to "Paused — reason unavailable".
	 */
	pauseReason?: PauseReasonProjection
}

/**
 * ACT-CLINEMM-P0-BLOCKED-RECOVERY-PUBLICATION-AND-UI-AUTHORITY01 — BRPU01
 *
 * The host's current recovery-control projection. The webview selects
 * permitted user actions from this projection rather than inferring them
 * from cumulative `runtimeErrorCount` or from `turnState.phase` alone.
 *
 * `observation_unavailable` is the ONLY reason that disables the
 * ordinary `api_req_failed` Retry affordance. The host owns whether a
 * current blocked observation obligation exists; the webview is a
 * consumer.
 *
 * Wire semantics:
 *  - Additive and optional. Absent when no eligible active recovery
 *    restriction exists for the active session/task/epoch.
 *  - Closed-enum typed. Only the BCB barrier reason
 *    `"observation_unavailable"` projects to a non-undefined value
 *    (the other `DeferredCompletionBarrierReason` values —
 *    `"stalled_no_progress"` and `"delivery_rejected"` — do NOT
 *    currently imply the user cannot Retry; their semantics are
 *    "wait for reevaluation" not "no path forward").
 *  - Current-state, not cumulative. Cleared when the BCB barrier is
 *    released (genuine observation drain or authorized lifecycle
 *    disposal).
 *  - Session/task/epoch correlated via the same identity triple the
 *    BCB barrier itself uses.
 *  - Read-only: the webview never writes this field. Publication is a
 *    pure read of the BCB barrier state in
 *    `SdkController.getStateToPostToWebview`.
 *  - Stale-publication conservation: the webview reducer gates the
 *    field on the same `stateVersion` high-water mark it already
 *    applies to `turnState` / `taskHeaderPresentation` /
 *    `thinkingPresentation`; an older-version snapshot never re-
 *    establishes a cleared blocked state.
 */
export type BlockedRecoveryReason = "observation_unavailable"

export interface BlockedRecoveryProjection {
	readonly reason: BlockedRecoveryReason
	readonly sessionId: string
	readonly taskId: string | undefined
	readonly enqueueEpoch: number
}

/**
 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: cumulative runtime-derived task
 * metrics, owned by the host-side `TaskTelemetryTracker`.
 *
 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A-CORRECTION02:
 *  - `recoveryFailures` renamed to `recoveryBudgetFailures` because
 *    the underlying counter (`RecoverySnapshot.episodeFailures`) is
 *    a bounded-recovery control-plane metric, not a total of all
 *    recoverable tool failures. It only grows while the recovery
 *    second stage is `idle`; once the second stage is `armed` or
 *    `terminating`, additional failures do not increment it. The wire
 *    field name and the tooltip are updated to match.
 *  - `endedAt` semantics: the freeze is now REOPENABLE. It is set on
 *    the first `error` / `resumable` / `completed` transition within
 *    the current stopped interval, and CLEARED on a `streaming` /
 *    `awaiting_approval` transition on the same task identity
 *    (same-task follow-up via `askResponse`, resume via
 *    `reinitExistingTaskFromId`, retry-after-error). `startedAt` and
 *    the cumulative counters are preserved across reopenings.
 *
 * Fields:
 * - `startedAt`              — wall-clock ms epoch when the visible
 *                              task was created. Persisted in the
 *                              `HistoryItem.ts` slot so a remount or
 *                              webview reconnect resumes the same
 *                              elapsed timeline.
 * - `endedAt`                — wall-clock ms epoch when the visible
 *                              task reached the current stopped
 *                              interval's terminal phase (`error` /
 *                              `resumable` / `completed`). Undefined
 *                              while the task is live OR while the
 *                              task is paused for user input
 *                              (`awaiting_followup` — the same task
 *                              continues when the user replies, so the
 *                              elapsed clock must keep ticking to
 *                              represent "task duration since
 *                              creation"). The TaskHeader freezes its
 *                              display at `endedAt` instead of
 *                              continuing to grow after the task is
 *                              over; a subsequent same-task
 *                              continuation reopens the clock.
 * - `toolCalls`              — number of canonical `tool-started`
 *                              runtime events observed for this task.
 *                              Each invocation is counted exactly
 *                              once, including failed executions and
 *                              parallel siblings. Host DENY / user
 *                              rejection / pre-exec block / registry
 *                              miss do not increment — no canonical
 *                              tool-start occurs for those paths.
 * - `recoveryBudgetFailures` — cumulative positive deltas of the
 *                              `RecoverySnapshot.episodeFailures`
 *                              counter (single canonical authority).
 *                              The TaskHeader renders this as `↻ N`
 *                              to mean "failures counted toward
 *                              bounded-recovery episode limits".
 *                              `currentRepairAttempts` and
 *                              `circuitNoticeCount` are tracked on the
 *                              runtime side but intentionally NOT
 *                              projected to the UI metric because
 *                              they describe overlapping consequences
 *                              of the same recoverable failure
 *                              (family pressure / bounded-exhaustion
 *                              notices), not independent
 *                              interventions — summing them
 *                              double-counted.
 * - `mechanism?`            — ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-IMPLEMENTATION01
 *                              (TES-IMPL-01): per-mechanism cumulative
 *                              projection (edit / command / search /
 *                              read / mcp / other) derived from the
 *                              canonical `toolName` on each
 *                              `tool-started` runtime event. `total`
 *                              here is conserved against `toolCalls`:
 *
 *                                mechanism.total === toolCalls
 *                                mechanism.total === sum(mechanism buckets)
 *
 *                              Mechanism-only, not purpose — the
 *                              classifier never infers semantic purpose
 *                              from tool arguments (e.g. `run_commands
 *                              ("sed -i ...")` stays `command`, never
 *                              `edit`). Optional on the wire so
 *                              Hub/Remote hosts that have not yet
 *                              received the field simply omit it.
 * - `runtimeErrorCount?`    — ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
 *                              cumulative count of structured ClineMM
 *                              runtime error incidents attributable to
 *                              the **current visible task session**.
 *
 *                              Lifetime contract (CORRECTION01):
 *                              the counter is bound to the currently
 *                              active task identity — NOT a switchable
 *                              per-task cache. `startTask(newId)`
 *                              resets it to 0 destructively, and a
 *                              later `startTask` to a previously-
 *                              incident-bearing task id starts at 0.
 *                              This matches the existing pattern of
 *                              every other counter on the tracker
 *                              (`toolCalls`, `recoveryBudgetFailures`,
 *                              `mechanism`). REC-06 + REC-BE-13 pin
 *                              this. Durable task telemetry lives in
 *                              `state.ts` / `taskHistory.json`, which
 *                              currently does NOT project this counter.
 *
 *                              V1 production-wired classes:
 *                              EPERM during process-tree termination
 *                              (the only signal the bash primitive
 *                              currently surfaces). Other classes
 *                              (EACCES, ENOENT on a critical fs op,
 *                              spawn failure, helper IPC failure,
 *                              bounded subprocess timeout) are
 *                              schema-reserved via the
 *                              `RuntimeErrorClass` union and the
 *                              `RuntimeErrorSource` union, but they
 *                              are NOT yet production-wired — no
 *                              authority seam reports them today, and
 *                              adding them requires a new authority
 *                              seam (see ACT-CLINEMM-TASK-HEADER-
 *                              RUNTIME-ERROR-COUNTER01 03-error-
 *                              authority.txt for the rule).
 *
 *                              Examples that DO NOT increment the
 *                              counter: ordinary nonzero command exit
 *                              (e.g. `sh -c 'exit 23'`), expected ESRCH
 *                              on `kill(-pgid, 0)` probe (control-flow
 *                              "already gone"), helper-recovery
 *                              success (the error still happened),
 *                              user cancellation, model/API errors
 *                              (those flow through a separate
 *                              authority).
 *
 *                              V1 scope: integer count only — NO error
 *                              array, NO error details, NO error
 *                              severity. The webview renders "⚠ N"
 *                              only when `runtimeErrorCount > 0`; the
 *                              count is hidden at zero so normal tasks
 *                              stay uncluttered. Optional on the wire
 *                              for backward compatibility with
 *                              Hub/Remote hosts that have not yet
 *                              projected the field; the webview
 *                              normalization at TaskHeaderTelemetry.tsx
 *                              renders nothing in that case.
 *
 * The transport is intentionally minimal: NO state label (use
 * `turnState.phase`), NO context/token/cost fields (out of scope for
 * 01-A), NO `messages`-derived values. The webview renders "—" when
 * this projection is absent.
 *
 * ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01: optional `myc` field
 * (`MycTelemetrySummary`) — bounded per-task myc operational
 * telemetry. Dogfood-only in the webview (the public profile never
 * projects `myc`, so the webview renders nothing). NOT analytics,
 * NOT network telemetry. See `MycTelemetrySummary` below for the
 * exact field set.
 */
export interface TaskHeaderTelemetryStrip {
	startedAt: number
	endedAt?: number
	toolCalls: number
	recoveryBudgetFailures: number
	mechanism?: ToolMechanismSummary
	/**
	 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01
	 * (TES-OUT-01): bounded tool-RUNTIME-OUTCOME projection. See
	 * {@link ToolOutcomeSummary} for the exact bucket semantics and the
	 * conservation invariant.
	 *
	 * OPTIONAL on the wire: Hub/Remote hosts and older builds omit the
	 * field entirely; the webview then renders the existing V1 mechanism
	 * display unchanged (legacy conservation preserved).
	 *
	 * The projection reports the RUNTIME tool outcome. It never claims
	 * that a shell command, a test suite, or a build exited 0 — that is a
	 * separate authority (subprocess-terminal) and is explicitly out of
	 * scope for this slice.
	 */
	outcome?: ToolOutcomeSummary
	/**
	 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01: see the
	 * type-level doc above. Bounded to `Number.MAX_SAFE_INTEGER`
	 * (saturating) — see
	 * `apps/vscode/src/sdk/task-telemetry-tracker.ts`
	 * `recordRuntimeError` for the saturation contract.
	 *
	 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01-CORRECTION01:
	 * scope is "current visible task session" — the counter resets
	 * to 0 when the active task identity changes and there is no
	 * carry-over when returning to a previously-incident-bearing
	 * task id (REC-06 + REC-BE-13 pin this contract).
	 */
	runtimeErrorCount?: number
	/**
	 * ACT-CLINEMM-COMMANDJOB-DESCENDANT-CONSERVATION-TELEMETRY01
	 * (correction07 / Factory
	 * HALT_ACTIVE_COMMAND_GAUGE_START_DELTA_NOT_OBSERVED):
	 *
	 * Live ownership gauge = `manager.activeCount` =
	 * `this.active.size` (number of CommandJobs the manager
	 * currently owns, regardless of `state`). This is the value
	 * the lifecycle emitter enriches onto every event.
	 *
	 * NOT to be confused with
	 * `manager.getActiveCommandJobs().length`, which is the
	 * filtered view of RUNNING jobs with a numeric, positive
	 * PGID resolvable from the supervisor (used as the input to
	 * the postcondition probe and to the bounded UI rendering of
	 * "running background commands"). The two readings agree at
	 * idle and after a job finalizes; they diverge mid-emission
	 * only when an `active` entry is in a non-`running` state
	 * (a corner case during finalize).
	 *
	 * ORTHOGONAL to `runtimeErrorCount` (which is a historical
	 * monotonic incident counter) and to `toolCalls.mechanism.command`
	 * (which is the cumulative number of `>_` shell tool calls).
	 *
	 * Hidden at zero (the webview treats absence as 0). When the
	 * host sees `activeCommandJobs > 0`, a `⎇ N` glyph is
	 * rendered in the task-header telemetry strip.
	 *
	 * Conservation invariant (per the ACT spec, §18):
	 *   `terminal task/job` → `activeCommandJobs === 0`
	 *
	 * Single semantic authority (correction07):
	 *   `event.activeCommandJobs === manager.activeCount`
	 * at every emit point, achieved by (a) emitting
	 * `command_job_process_started` and
	 * `command_job_primary_group_registered` AFTER
	 * `this.active.set`, (b) emitting `command_job_terminal_committed`
	 * AFTER `this.active.delete` on the clean path (mirrors the
	 * post-delete `command_job_containment_failed` on the failure
	 * path from correction06), and (c) using `this.active.size`
	 * as the gauge at the lifecycle emitter.
	 */
	activeCommandJobs?: number
	/**
	 * ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01:
	 *
	 * Per-task myc (memory / mycology) operational telemetry. NOT
	 * analytics — task-local operational instrument panel only. NO
	 * network emission, NO PostHog / OTEL export, NO memory text or
	 * raw session id crosses the wire. Bounded enums, counts, and
	 * the bounded automatic-prime status. Dogfood-only visible in
	 * the webview TaskHeader.
	 *
	 * Cardinality invariant: ONE automatic-prime MCP call maps to
	 * exactly one increment of `callsTotal`. The host tracker is the
	 * single authority — both the prime-specific helper
	 * (`runMycPrimeOnSessionStart`) and the generic McpHub call
	 * observer route to the same `recordMycToolCall` API exactly once
	 * per call. No TelemetryService.capture for this surface.
	 *
	 * Privacy-sensitive fields intentionally NOT present (per ACT
	 * §8 boundary): memory text, prime text, query text, node IDs,
	 * raw session IDs, project slugs, absolute paths, tool argument
	 * values, raw error messages, provider payloads.
	 */
	myc?: MycTelemetrySummary
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the
	 * authoritative ACTIVE / WAITING / UNKNOWN duration split for the
	 * visible task.
	 *
	 * OPTIONAL on the wire. Its ABSENCE is meaningful: it means "no
	 * authoritative accounting is available for this task" (a legacy
	 * task recorded before the accounting existed, or a host that has
	 * not projected it). The webview renders "unavailable" in that
	 * case and NEVER renders a fabricated zero.
	 *
	 * This is NOT a new public SDK contract — it is a bounded optional
	 * field on the EXISTING `TaskHeaderTelemetryStrip` snapshot, which
	 * is already the canonical runtime-to-webview projection.
	 */
	duration?: TaskDurationSnapshot
}

/**
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the reason a task
 * is currently waiting on a human.
 *
 * `RECOVERY_INTERVENTION` and `OTHER_HUMAN_GATE` are reserved for
 * future runtime conditions; the current phase set does not produce
 * them, and the ACT does not speculatively implement them.
 */
export type TaskDurationWaitingReason =
	| "USER_INPUT"
	| "TOOL_APPROVAL"
	| "USER_PAUSE"
	| "RECOVERY_INTERVENTION"
	| "OTHER_HUMAN_GATE"

/**
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01: the coherent
 * task-duration snapshot published by the host.
 *
 * The snapshot is a pure projection of the host's authoritative
 * interval accumulation. It is published through the EXISTING state
 * mechanism (`ExtensionState.taskTelemetry.duration`), NOT through a
 * new event stream or RPC method.
 *
 * Conservation invariant (exact):
 *
 *   elapsedMs === activeMs + waitingMs + unknownMs
 *
 * Every component is a finite, non-negative integer of milliseconds.
 *
 * `coverage`:
 *   "complete" — every observed interval was measured and classified.
 *   "partial"  — at least one interval could NOT be measured
 *                 reliably (e.g. a discontinuous clock, or a restored
 *                 record whose restart interval is unobservable). The
 *                 known totals are still reported; the gap is NOT
 *                 invented.
 *
 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (AMENDMENT-01 / F6):
 *
 * OBSERVATION LIMITATION — MACHINE SUSPEND.
 *   The interval arithmetic uses a MONOTONIC clock, so a wall-clock
 *   adjustment (NTP step, DST, a manual clock change) can never
 *   produce a negative duration. A monotonic clock, however, is NOT a
 *   proof of CONTINUOUS OBSERVATION across a machine suspend: on most
 *   platforms a monotonic clock either pauses during the suspend (so
 *   the suspended wall time is silently NOT counted) or advances across
 *   it (so the suspended wall time IS counted as if the task had been
 *   running).
 *
 *   The host currently has NO authoritative evidence that
 *   distinguishes these two cases, so this ACT does NOT claim
 *   suspend-continuity. The honest statement of what the accounting
 *   guarantees is:
 *
 *     "The accounting measures the time the process observed a
 *      monotonic clock advancing across an interval that the
 *      authoritative lifecycle classified as ACTIVE / WAITING."
 *
 *   A consumer MUST NOT read a "complete" coverage as "the machine was
 *   never suspended". That claim is outside the observed evidence. If
 *   suspend-discontinuity evidence becomes available (e.g. an OS
 *   suspend/resume notification), the accounting can downgrade the
 *   affected interval's coverage to "partial" at that point; until
 *   then the limitation is disclosed rather than papered over.
 */
export interface TaskDurationSnapshot {
	/** The task identity the accounting record is bound to. */
	taskId: string
	/** Total accounted elapsed time (ms) = activeMs + waitingMs + unknownMs. */
	elapsedMs: number
	/** Time during which the agent was progressing automatically (ms). */
	activeMs: number
	/** Time during which automatic progression required human input (ms). */
	waitingMs: number
	/** Time that could not be classified from authoritative evidence (ms). */
	unknownMs: number
	/** The CURRENT category of the task. */
	phase: "active" | "waiting" | "unknown" | "terminal"
	/** Why the task is currently waiting, when it is waiting. */
	waitingReason?: TaskDurationWaitingReason
	/**
	 * Whether the accounting covers every observed interval.
	 */
	coverage: "complete" | "partial"
	/**
	 * ACT-CLINEMM-OBS05-RUNTIME-DURATION-ACCOUNTING-01 (CORRECTION-01 /
	 * W2): the PUBLICATION IDENTITY of this duration publication.
	 *
	 * The webview anchors its presentation-only forward projection to
	 * the moment a snapshot was PUBLISHED. A REPLACEMENT publication must
	 * re-anchor: projecting it from the previous publication's anchor
	 * would silently extrapolate the replacement from a stale anchor.
	 *
	 * The identity is minted by the HOST when the snapshot's content
	 * changes, using the EXISTING process-wide `MessageIdMinter`
	 * sequence that already orders every other host-side observation. No
	 * parallel counter and no webview-owned clock is introduced.
	 *
	 * It is OPTIONAL: a host that does not project it (an older host, a
	 * Hub/Remote host) leaves it absent, and the webview falls back to
	 * the snapshot's own content identity.
	 */
	publicationId?: number
}

/**
 * ACT-MYC-CLINEMM-TASK-HEADER-TELEMETRY01: bounded wire projection
 * for the user-visible myc indicator on the Task Header.
 *
 * Counter semantics (frozen in ACT §6):
 *   - callsTotal        — total observed myc operations in the task
 *   - callsSuccessful   — completed successfully per result contract
 *   - callsFailed       — failed per result contract
 *   - retrievalCalls    — prime / recall / ready (canonical retrieval-like)
 *   - usefulRetrievals  — retrieval AND result content non-empty
 *
 * `automaticPrime` is the bounded enum projection of the live
 * `MycPrimeResult.status` from `apps/vscode/src/sdk/myc-prime-automation.ts`.
 * The mapping preserves the existing prime state machine without
 * leaking raw error messages.
 *
 * `last` is a bounded operation / outcome / latency triple. No raw
 * query or result text.
 */
export type MycPrimeStatusWire = "idle" | "ok" | "empty" | "error" | "skipped"

export type MycOperationWire = "prime" | "recall" | "remember" | "update" | "ready" | "link" | "other"

export type MycOutcomeWire = "success" | "empty" | "error"

export interface MycLastCall {
	operation: MycOperationWire
	outcome: MycOutcomeWire
	latencyMs?: number
}

export interface MycTelemetrySummary {
	configured: boolean
	callsTotal: number
	callsSuccessful: number
	callsFailed: number
	retrievalCalls: number
	usefulRetrievals: number
	automaticPrime: {
		attempted: boolean
		status: MycPrimeStatusWire
	}
	last?: MycLastCall
}

/**
 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-IMPLEMENTATION01:
 * Wire-shape for the per-mechanism cumulative projection. Mirrors
 * `apps/vscode/src/sdk/tool-mechanism-classifier.ts` so the host
 * serializes the exact same shape the webview decodes.
 */
export interface ToolMechanismSummary {
	total: number
	edit: number
	command: number
	read: number
	search: number
	mcp: number
	other: number
}

/**
 * ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01 (TES-OUT-01):
 * Wire-shape for the bounded tool-RUNTIME-OUTCOME projection.
 *
 * This is the RUNTIME outcome of a counted tool invocation, NOT the
 * outcome of the underlying subprocess. A `run_commands` invocation that
 * the runtime executed successfully counts as `succeeded` here even when
 * the shell process exited nonzero — subprocess-terminal authority is a
 * separate, later slice and MUST NOT be inferred from this projection.
 *
 * Every bucket counts COUNTED TOOL STARTS (`TaskHeaderTelemetryStrip
 * .toolCalls`), never model messages or tool-name occurrences:
 *
 *   - `succeeded` — a counted tool start whose matching authoritative
 *                   terminal `ToolRuntimeOutcome.kind === "success"`.
 *   - `failed`    — a counted tool start whose matching authoritative
 *                   terminal `ToolRuntimeOutcome.kind === "failure"`.
 *   - `pending`   — a counted tool start that has NOT yet reached a
 *                   matching terminal outcome.
 *   - `unknown`   — a counted tool whose terminal status is unavailable
 *                   or cannot be safely classified as success/failure
 *                   (e.g. a counted start with no stable identity, or a
 *                   `control_plane` terminal outcome).
 *
 * Conservation invariant (checked host-side AND webview-side):
 *
 *   succeeded + failed + pending + unknown === toolCalls
 *
 * A malformed or non-conserving projection is NOT rendered; the webview
 * falls back to the existing V1 mechanism display.
 */
export interface ToolOutcomeSummary {
	succeeded: number
	failed: number
	pending: number
	unknown: number
}

/**
 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
 *
 * Structured description of one ClineMM runtime error incident,
 * passed into `TaskTelemetryTracker.recordRuntimeError()`. V1 only
 * projects the cumulative count to the wire; the full classification
 * is captured for forensic logging and preserved so a future details
 * UI could answer "why is the counter at N?" without re-running the
 * host-side incident-detection logic.
 *
 * Field semantics:
 *
 *   - `errorClass`    — normalized taxonomy. Prefer a canonical errno
 *                       name when one is available
 *                       (`EPERM`/`EACCES`/`ENOENT`/`ETIMEDOUT`/...);
 *                       otherwise one of the structural fallbacks
 *                       (`SPAWN_ERROR` / `IPC_ERROR` /
 *                       `HELPER_IPC_ERROR` / `TIMEOUT` /
 *                       `UNKNOWN_RUNTIME_ERROR`). No raw messages,
 *                       no user-controlled strings, no filenames, no
 *                       command text, no stderr.
 *   - `source`        — narrow subsystem identifier that produced the
 *                       incident. Frozen V1 values:
 *                         - `"command-job-manager"` — EPERM / killTree
 *                           path inside `CommandJobManager.cancel`.
 *                         - `"run-commands-spawn"`  — `spawn_failed`
 *                           terminal state in
 *                           `vscode-run-commands-tool`.
 *                       Future ACTs may add new sources; the webview
 *                       MUST NOT render this string.
 *   - `correlationId` — optional opaque identifier that lets future
 *                       log search group all reported events for one
 *                       incident (e.g. the helper's
 *                       `terminate-owned` request_id, or the
 *                       `CommandJob.id`). NOT projected to the wire;
 *                       logged at INFO level only.
 */
export interface RuntimeErrorIncident {
	readonly errorClass: RuntimeErrorClass
	readonly source: RuntimeErrorSource
	readonly correlationId?: string
}

/**
 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
 * Frozen V1 normalized error taxonomy. Mirrored on host (tracker
 * input) and webview (tooltips) so the wire / display / log strings
 * stay byte-identical across the codebase.
 *
 * ACT-CLINEMM-PGID-CONTAINMENT-PRODUCT-CONTRACT01:
 * Adds one additive class — `command_containment_failed` — emitted
 * exactly once per CommandJob terminal verdict when the OWNED
 * primary-PGID postcondition (from `terminalPostconditionProbe`)
 * fails or is indeterminate (`alive` | `eperm` | `unknown` |
 * `pgid_unset`). This is the user-visible authority for an OBSERVED
 * primary-PGID cleanup failure.
 *
 * The new class is latched through the existing
 * `job.runtimeErrorReported` flag so an EPERM observed at the lower
 * `treeResult.epermDetected` seam (which already counts as a runtime
 * incident via the canonical EPERM path at command-job-manager.ts
 * line 2101) does NOT also count via the
 * `command_containment_failed` postcondition path. The invariant
 * `ONE FAILURE → ONE ⚠ INCREMENT` is preserved.
 *
 * The new class does NOT describe escaped descendants. The
 * terminal-PGID postcondition is scoped to the OWNED primary PGID
 * only; processes that previously moved into another PGID are
 * `LIVE_UNOBSERVABLE` from the current production seam.
 */
export type RuntimeErrorClass =
	// POSIX errno names — captured only when the runtime actually
	// surfaces them as a structured field (e.g. `epermDetected` from
	// the bash supervisor's `TerminateTreeResult`). Random stderr
	// "EPERM" mentions never qualify.
	| "EPERM"
	| "EACCES"
	| "ENOENT"
	| "ETIMEDOUT"
	| "ESRCH" // only for unexpected (NOT the "already gone" probe)
	// Structural fallbacks — used when the underlying errno is not
	// recoverable but the incident shape is known.
	| "SPAWN_ERROR"
	| "IPC_ERROR"
	| "HELPER_IPC_ERROR"
	| "TIMEOUT"
	| "UNKNOWN_RUNTIME_ERROR"
	// ACT-CLINEMM-PGID-CONTAINMENT-PRODUCT-CONTRACT01:
	// Additive containment-failure class. Emitted exactly once per
	// CommandJob terminal verdict when the OWNED primary-PGID
	// postcondition fails. See header note above for cardinality
	// and observability scope.
	| "command_containment_failed"

/**
 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
 * Frozen V1 set of host subsystems that may report an incident.
 * Adding a new source is an additive change; consumers MUST NOT
 * branch on this string at runtime (the V1 webview ignores it).
 *
 * ACT-CLINEMM-P0-BLOCKED-COMPLETION-LIFECYCLE-MAPPING01 / MAPPING01-CORRECTION01:
 * Additive closed-enum values for the bounded producer-to-consumer
 * wiring of a typed blocked-completion verdict into the existing
 * `TaskTelemetryTracker.recordRuntimeError(incident)` lifecycle
 * surface. The mapping is closed-enum (no free-form strings):
 *
 *   `applyBlockedCompletionContinuationOutcome(...)` →
 *     `this.options.taskTelemetry?.recordRuntimeError({
 *        errorClass: "UNKNOWN_RUNTIME_ERROR",
 *        source: "completion-continuation-stalled" |
 *                "completion-continuation-delivery-rejected",
 *        correlationId: ${sessionId}|${taskId}|${enqueueEpoch}
 *      })`
 *
 * Only `stalled_no_progress` (source = `…-stalled`) and the
 * `rejected` callback outcome (source = `…-delivery-rejected`) map
 * to a recordRuntimeError call. Every other union member is a
 * no-op (the helper returns early; no incident is recorded).
 *
 * The V1 webview ignores the source string (per the V1 contract
 * above), so additive enum extensions are safe.
 */
export type RuntimeErrorSource =
	| "command-job-manager"
	| "run-commands-spawn"
	| "completion-continuation-stalled"
	| "completion-continuation-delivery-rejected"
	/**
	 * ACT-CLINEMM-ELMIZE-P1-COMPLETION-TERMINAL-QUEUE-CONVERGENCE01:
	 * Host-owned detection of a held completion obligation for which
	 * the live resumed-turn tool registry does NOT include an
	 * observation mechanism (e.g. `command_status`). The host
	 * publishes a typed blocked outcome and stops re-firing the
	 * coalesced continuation. The V1 webview ignores the source
	 * string, so this additive extension is safe.
	 */
	| "completion-continuation-observation-unavailable"

export interface QueuedPrompt {
	id: string
	prompt: string
	delivery: "queue" | "steer"
	attachmentCount: number
	/**
	 * ACT-CLINEMM-BJCC-04 (W5) — READ-ONLY PROJECTION EXTENSION.
	 *
	 * The job correlation token the host already attaches to a queued entry when
	 * the enqueue was driven by a background-command terminal wake
	 * (`PendingPromptEntry.jobId`). Its presence is the ONLY structural
	 * discriminator between a queued TERMINAL WAKE and a queued OPERATOR
	 * message, so the webview can group terminal wakes without inspecting
	 * prompt text.
	 *
	 * This field carries NO delivery, settlement or completion authority: it is
	 * a copy of an identity the host already owns. When the host does not
	 * publish it (older transports), the webview renders no grouped wake count
	 * rather than guessing.
	 */
	jobId?: string
	/**
	 * ACT-CLINEMM-BJCC-04 (W5) — READ-ONLY PROJECTION EXTENSION.
	 *
	 * The host's structural runtime-control discriminator
	 * (`PendingPromptEntry.runtimeControlKind`). It separates a host-owned
	 * runtime continuation (`completion_continuation_control`) from an
	 * operator-authored message. Omitted for ordinary operator prompts.
	 */
	runtimeControlKind?: "completion_continuation_control"
}

/**
 * The RUNTIME outcome a terminal telemetry footer was published for
 * (ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 W1/W3).
 *
 *   - `completed` — the run reached an authorized completion. The existing
 *     success seam; unchanged.
 *   - `aborted`   — the run was CANCELLED. The ledger is reported separately and
 *     is very often non-terminal; the telemetry is explicitly incomplete.
 *   - `failed`    — the run ended in a terminal failure. A ledger disposition
 *     that exists must never be presented as a successful completion here.
 */
export type ClineTerminalTelemetryRuntimeOutcome = "completed" | "aborted" | "failed"

/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W2): the host-generated telemetry
 * footer attached to a terminal closing report.
 *
 * PROVENANCE. `markdown` is produced by the HOST from a validated committed
 * ledger snapshot. It is never model-authored and never round-tripped to the
 * provider. `availability: "unavailable"` means TWL was required but no
 * validated committed snapshot existed — the counts are then `null` on purpose,
 * so a consumer CANNOT render them as zeros.
 *
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W1): a footer is now
 * published for UNSUCCESSFUL terminal outcomes too, so the RUNTIME outcome is a
 * first-class, separately-read field. It is deliberately NOT the same fact as
 * `successfulCompletion`:
 *
 *   - `successfulCompletion` is the LEDGER's own terminal disposition;
 *   - `runtimeOutcome` is what THIS RUN did.
 *
 * A cancelled run may leave a perfectly non-terminal ledger, and a ledger that
 * carries a `completed` disposition must never make a failed run read as a
 * success. Keeping them in separate fields is what prevents either confusion.
 */
/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01:
 *
 * The HOST-GENERATED filesystem permission section of the task completion
 * report.
 *
 * Everything here is produced by the HOST from its own observation set.
 * The model can neither omit nor fabricate these values, and the section
 * costs no additional inference.
 */
/**
 * ACT-CLINEMM-MPS-04-DETERMINISTIC-SKILL-EXPOSURE-AND-COMPLETION-TELEMETRY-01:
 *
 * The HOST-GENERATED, bounded, deterministic skill-exposure section of the task
 * completion report.
 *
 * It is a SEPARATE, INDEPENDENT, OPTIONAL sibling field — NOT part of the TWL
 * ledger report and NOT part of the model-authored `text`:
 *
 *   - `markdown` is produced by the HOST from a validated, deterministic
 *     structured snapshot. It is never model-authored and never round-tripped to
 *     the provider, so the model's report and every provider-bound message stay
 *     byte-identical.
 *   - it is OBSERVATIONAL, never completion authority: nothing here can block,
 *     gate, delay or alter a completion.
 *   - `coverage: "unavailable"` is NEVER a zero — it means no trustworthy
 *     observation was established for this scope, and the snapshot carries no
 *     counts.
 *   - the section is NOT re-rendered from Markdown: the structured `snapshot`
 *     is the single source of truth it is rendered from.
 */
export interface ClineSkillExposureReport {
	/** Host-generated, bounded Markdown section. Never model-authored. */
	readonly markdown: string
	/** The observation coverage of this scope. */
	readonly coverage:
		| "complete"
		| "partial"
		| "unavailable"
		| "disabled"
		| "observed-subset"
		/**
		 * ACT-CLINEMM-MPS-04-C6 (W1/R01): at least one applicable (route, metric)
		 * was independently observed while the window as a whole is neither
		 * complete nor observed-exact. The per-(route, metric) coverage rows are
		 * the only statement of what is known; nothing is erased.
		 */
		| "observed-partial"
	/** The schema version of the structured snapshot. */
	readonly schemaVersion: number
	/** The authoritative scope identity (task/session) this snapshot describes. */
	readonly scopeId: string
	/** The conserved totals, so a consumer need not re-parse the Markdown. */
	readonly totals: {
		readonly attempts: number
		readonly selected: number
		readonly loaded: number
		readonly distinctExposedVersions: number
		readonly uniqueRequestsWithSkillMaterial: number
	} | null
	/** Availability honesty: true only when a discovery snapshot was observed. */
	readonly discoveryObserved: boolean
	/** Capacity overflows that downgraded the coverage to `partial`. */
	readonly overflow: number
	/**
	 * ACT-CLINEMM-MPS-04-C4 (R2): the FULL bounded structured record, preserved
	 * end-to-end so later analysis need not re-parse the rendered Markdown.
	 *
	 * `null` whenever the coverage is `unavailable` — a scope whose observation
	 * window was never established carries NO counts, so these are honest
	 * `null`, never a fabricated zero. They are additive siblings of the
	 * incumbent fields (which stay byte-compatible).
	 */
	readonly distinctLoadedVersions: number | null
	/** Availability counts (distinct effective identities), `null` if unavailable. */
	readonly available: { readonly modelAddressable: number; readonly userOnly: number } | null
	/** The attempt outcome partition (e.g. selected/denied/not-found/…). */
	readonly attemptsByOutcome: Readonly<Record<string, number>>
	/** Bounded per-version rows: canonical identity, full digest and reuse. */
	readonly versions: ReadonlyArray<ClineSkillExposureVersionRow>
	/** The host route coverage this window was judged over. */
	readonly routeCoverage: ClineSkillExposureRouteCoverage
	/**
	 * ACT-CLINEMM-MPS-04-C5 (W1b): the per-(route, metric) observation coverage
	 * of this window. A consumer can tell at a glance which metric was EXACT, a
	 * valid OBSERVED_LOWER_BOUND, UNAVAILABLE (with the bounded reason) or
	 * DISABLED — so an unobservable metric is visibly UNKNOWN, never read as a
	 * measured zero.
	 */
	readonly metricCoverage: ReadonlyArray<ClineSkillExposureMetricCoverageRow>
}
/**
 * ACT-CLINEMM-MPS-04-C5 (W1b): one bounded per-(route, metric) coverage row.
 *
 * `coverage` is the discriminated V1 vocabulary (EXACT / OBSERVED_LOWER_BOUND /
 * UNAVAILABLE / DISABLED) and `reason` is a bounded code explaining a non-EXACT
 * state. No instruction body, path or error text is ever carried here.
 */
export interface ClineSkillExposureMetricCoverageRow {
	readonly route: string
	readonly metric: string
	readonly coverage: string
	readonly reason: string
}
/**
 * ACT-CLINEMM-MPS-04-C4 (R2): one bounded per-version structured row.
 *
 * `digest` is the FULL instruction SHA-256 (never abbreviated here; the
 * abbreviation lives only in the rendered section). `source` is safe source
 * identity/category when known, `"unknown"` when not known — never invented.
 * No instruction body, description, argument, personal path or raw error is
 * ever carried.
 */
export interface ClineSkillExposureVersionRow {
	readonly id: string
	readonly source: string
	readonly digest: string
	readonly calls: number
	readonly loads: number
	readonly requestsExposed: number
}
/** ACT-CLINEMM-MPS-04-C4 (R2): the route coverage a window was judged over. */
export interface ClineSkillExposureRouteCoverage {
	readonly applicable: ReadonlyArray<string>
	readonly attached: ReadonlyArray<string>
	readonly missing: ReadonlyArray<string>
}
/**
 * ACT-CLINEMM-CTX-01 — REQUEST-BOUND CONTEXT ACCOUNTING AND TERMINAL FOOTER.
 *
 * The structured, bounded, host-owned context-accounting snapshot. Every field
 * carries its own availability/coverage so a consumer can never read an
 * unknown as a measured zero. Distinct measurement planes (composition,
 * occupancy, reported inclusive input, capacity) are independent and never
 * mixed.
 */
export interface ClineContextAccountingSnapshot {
	readonly schemaVersion: number
	readonly scopeId: string
	readonly coverage: "complete" | "partial" | "unavailable"
	readonly overflow: number
	readonly logicalRequests: number
	/**
	 * ACT-CLINEMM-CTX-01-C1 (R05/R06): whether the logical-request count is a
	 * positive observation. `unavailable` for an unobserved scope (NEVER a
	 * measured zero), `partial` when evidence was lost (occurrence bound,
	 * eviction or a contested occurrence).
	 */
	readonly logicalRequestsCoverage: "available" | "partial" | "unavailable"
	readonly reportedInput: {
		// ACT-CLINEMM-CTX-01-C2 (D04/D05): the reported-input plane now reports
		// `partial` when the final cumulative observation is missing, the
		// cumulative sequence decreased/reset, or evidence was lost — matching
		// the occupancy/capacity planes, which already admit `partial`. An
		// existing `available`/`unavailable` reader stays compatible.
		readonly coverage: "available" | "partial" | "unavailable"
		readonly inclusiveTotal: number | null
		readonly cacheReadTotal: number | null
		readonly cacheWriteTotal: number | null
	}
	readonly occupancy: {
		readonly coverage: "available" | "partial" | "unavailable"
		/**
		 * ACT-CLINEMM-CTX-01-C1 (R01): the FINAL eligible request's OWN
		 * occupancy. An unknown final request is NEVER back-filled from an
		 * older request's value.
		 */
		readonly finalValue: number | null
		readonly finalModelId: string | null
		readonly finalCapacity: number | null
		/** The last KNOWN observation, a labelled HISTORICAL fact. */
		readonly lastValue: number | null
		readonly lastModelId: string | null
		readonly lastCapacity: number | null
		readonly peakValue: number | null
		readonly peakRequestIdentity: string | null
		readonly peakModelId: string | null
		readonly peakCapacity: number | null
		readonly knownObservations: number
		readonly unknownObservations: number
	}
	readonly capacity: {
		readonly coverage: "available" | "partial" | "unavailable"
		readonly value: number | null
		readonly modelId: string | null
		/**
		 * ACT-CLINEMM-CTX-01-C2 (D06 / §2.3): WHICH quantity `value` actually
		 * IS — the request-bound effective input budget, or the model context
		 * window used as the denominator. `null`/absent on a report that did
		 * not establish it (older reports stay readable).
		 */
		readonly scope?: "inputBudget" | "modelWindow" | null
		/**
		 * ACT-CLINEMM-CTX-01-C2 (D06 / §2.3): the NOMINAL model context
		 * window, kept DISTINCT from the effective input budget so a window is
		 * never presented as an input budget.
		 */
		readonly window?: number | null
	}
	readonly composition: {
		readonly coverage: "available" | "unavailable"
		readonly estimateTokens: number | null
	}
	readonly compaction: {
		readonly coverage: "available" | "partial" | "unavailable"
		/**
		 * ACT-CLINEMM-CTX-01-C1 (R11): `null` unless the metric is `available`
		 * — a unique committed occurrence identity was observed for every
		 * committed compaction. Never a fabricated zero.
		 */
		readonly committedCount: number | null
	}
}

/**
 * ACT-CLINEMM-CTX-01 — the OPTIONAL host-generated context footer attached as
 * a metadata sibling of the authorized completion row. Never part of `text`
 * and never a provider-bound conversation message; absent when no observation
 * existed for the scope (not "zero context").
 */
export interface ClineContextAccountingReport {
	readonly markdown: string
	readonly schemaVersion: number
	readonly scopeId: string
	readonly coverage: "complete" | "partial" | "unavailable"
	readonly snapshot: ClineContextAccountingSnapshot
}
export interface ClineFilesystemPermissionReport {
	/** Host-generated, bounded Markdown section. Never model-authored. */
	readonly markdown: string
	/**
	 * The capture coverage. `unavailable` is NOT "zero": an unavailable
	 * channel says so explicitly.
	 */
	readonly availability: "available" | "partial" | "unavailable"
	/** The total number of observed permission failures. */
	readonly totalObservations: number
	/** How many observations the retention bound omitted. */
	readonly omittedObservations: number
}
/**
 * ACT-CLINEMM-ALM-01-C1 (W3) — the HOST-GENERATED, bounded Approval learning
 * telemetry section of the task completion report.
 *
 * A SEPARATE, INDEPENDENT, OPTIONAL sibling of `terminalTelemetryReport` — it
 * does NOT require TWL to be active and it is never part of the model-authored
 * `text`. OBSERVATIONAL only: attaching it can never change a completion.
 *
 * ABSENT means no Learn occurrence was observed for this scope (not "zero
 * admissions"). Values this boundary does NOT measure are stated as UNKNOWN in
 * the Markdown, never as zero. A shadow ASK count is NOT a count of cards saved.
 */
export interface ClineApprovalLearningReport {
	/** Host-generated, bounded Markdown section. Never model-authored. */
	readonly markdown: string
	/** The capture coverage of this scope. */
	readonly availability: "available" | "partial" | "unavailable"
	readonly sessionId: string | null
	/** Distinct occurrences recorded for this scope. */
	readonly totalRecords: number
	/** Occurrences dropped by the bounded ring. */
	readonly droppedRecords: number
	/** Learn admissions recorded for this scope. */
	readonly admissions: number
	/** Protected refusals recorded for this scope. */
	readonly protectedRefusals: number
	readonly coverage: "available" | "partial" | "unavailable"
}
/**
 * ACT-CLINEMM-ALM-04: the HOST-GENERATED Learn-mode corpus discovery section of
 * the task completion report.
 *
 * A SEPARATE, INDEPENDENT, OPTIONAL sibling of `approvalLearningReport` — it is
 * never part of the model-authored `text`. OBSERVATIONAL only: attaching it can
 * never change a completion, an approval decision or an execution outcome.
 *
 * Missing evidence is UNKNOWN, never zero. No candidate carries an expected
 * label; there is no automatic corpus admission.
 */
export interface ClineLearnCorpusReport {
	/** Host-generated, bounded Markdown section. Never model-authored. */
	readonly markdown: string
	readonly coverage: "COMPLETE" | "OBSERVED_LOWER_BOUND" | "UNAVAILABLE"
	readonly modeExposure: "OBSERVED_LEARN" | "PROVEN_OFF_ONLY" | "UNKNOWN"
	readonly sessionId: string | null
	readonly distinctObservedDecisions: number
	readonly exactMatches: number
	readonly newFactOccurrences: number
	readonly divergentOutcomes: number
	readonly incomparable: number
	readonly candidateCount: number
	readonly candidateOccurrenceCount: number
	readonly corpusStatus: "VERIFIED" | "UNAVAILABLE" | "INCOMPATIBLE"
	readonly corpusCardinality: number | null
	readonly corpusSha256: string | null
	readonly exportState: "AVAILABLE" | "NOT_ATTEMPTED" | "FAILED" | "UNAVAILABLE"
	readonly exportReference: string | null
	readonly exportBytes: number | null
	readonly exportSha256: string | null
	readonly countsAreLowerBound: boolean
}
export interface ClineTerminalTelemetryReport {
	/** Host-generated, bounded Markdown footer. Never model-authored. */
	readonly markdown: string
	/**
	 * The runtime outcome this footer was published for. Reported separately
	 * from `successfulCompletion` (the ledger's own verdict).
	 */
	readonly runtimeOutcome: ClineTerminalTelemetryRuntimeOutcome
	/** Whether authoritative telemetry could be established at all. */
	readonly availability: "available" | "unavailable"
	/** Committed ledger revision the footer was projected from (`available` only). */
	readonly ledgerRevision: number | null
	readonly sessionId: string | null
	/** The LEDGER's own successful-completion verdict, not the runtime's. */
	readonly successfulCompletion: boolean | null
	/** The conserved counts, so a consumer need not re-parse the Markdown. */
	readonly counts: {
		readonly obligationsTotal: number
		readonly settled: number
		readonly verified: number
		readonly attested: number
		readonly withdrawn: number
		readonly outstanding: number
		readonly blocked: number
		readonly chargedRounds: number
		readonly anomaliesTotal: number
	} | null
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — the COMMITTED allocation
	 * boundaries of this ledger.
	 *
	 * `expiries` counts committed quantum expirations; `renewals` counts
	 * committed same-item renewals that followed an expiry. They are a
	 * DIFFERENT namespace from `counts.yields` (which counts EXPLICIT yields
	 * only), so "0 yields" can no longer be read as "no quantum boundary".
	 *
	 * `null` means UNAVAILABLE, never zero: a ledger whose durable state
	 * predates the counters has an UNKNOWN allocation history, and an unknown
	 * history is never rendered as "no expiries".
	 */
	readonly allocation?: {
		readonly expiries: number | null
		readonly renewals: number | null
		readonly coverage: "tracked" | "partial" | "unavailable"
	}
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — the RUNTIME observations of
	 * this session, kept DELIBERATELY distinct from the committed ledger
	 * accounting above.
	 *
	 * `ownerlessRounds` counts the UNIQUE runtime rounds that executed while no
	 * item owned the quantum. They are charged to nobody and accounted to
	 * nobody, so nothing is committed for them: they are observations, not
	 * ledger state, and they never appear in `counts`.
	 *
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W3):
	 *
	 *   - `ownerlessRoundObservations` counts the DELIVERIES the host saw. A
	 *     repeated delivery of the same round identity is one observation of
	 *     one round, so the two numbers differ exactly when a round was
	 *     delivered more than once. Neither number implies anything about the
	 *     OTHER.
	 *   - both numbers cover the CURRENT BINDING's lifetime only. They are
	 *     host-local, in-memory counters: they are cleared when the binding is
	 *     disposed and they are gone when the host restarts. They are NOT
	 *     task-lifetime counts and must never be presented as such.
	 */
	readonly runtimeObservations?: {
		readonly ownerlessRounds: number
		readonly ownerlessRoundObservations: number
		/**
		 * The SCOPE of both numbers, carried in the payload itself.
		 *
		 * They cover this BINDING's lifetime. They are host-local, in-memory
		 * counters, so a consumer cannot read them as a task-lifetime count.
		 */
		readonly window: "binding_lifetime"
	}
	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01 (ESTS-01) —
	 * the BOUNDED TERMINAL SETTLEMENT of a run that the runtime's
	 * execution-stagnation authority stopped.
	 *
	 * It is deliberately SEPARATE from every other field:
	 *
	 *   - it is NOT the stop reason. The stop reason is the CANONICAL cause
	 *     `execution_stagnation_recovery_exhausted`, a closed vocabulary, and
	 *     it is classified downstream. This settlement never replaces it and
	 *     never concatenates ledger content into it.
	 *   - it is NOT `successfulCompletion`. A settlement NEVER asserts that
	 *     the work is done: the disposition is the truth about the COMMITTED
	 *     state at the moment the run stopped, and the run stays a truthful,
	 *     resumable interrupted run.
	 *
	 * The obligation identities are BOUNDED and SANITIZED before they reach
	 * this boundary. They originate in model-influenced ledger data, so they
	 * can never carry file contents, command text, credentials or model prose
	 * into an operator-visible surface.
	 */
	readonly executionStagnationSettlement?: {
		/** The truthful disposition of the committed state at the stop. */
		readonly disposition: "blocked" | "outstanding" | "settled" | "unknown"
		/**
		 * The STABLE canonical cause of the stop. It is the incumbent
		 * `execution_stagnation_recovery_exhausted` identity, unchanged — the
		 * settlement never alters it.
		 */
		readonly reason: string
		/** The bounded, sanitized identities of the still-outstanding obligations. */
		readonly outstandingItemIds: readonly string[]
		/** The bounded, sanitized identities of the outstanding BLOCKED obligations. */
		readonly blockedItemIds: readonly string[]
		/** The bounded, sanitized recorded prerequisites that block them. */
		readonly blockedPrerequisites: readonly string[]
	}
	/**
	 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01 — the host-observed TASK
	 * timing captured at this report's publication boundary.
	 *
	 * It is an OPTIONAL, additive host observation, kept strictly separate from
	 * the committed Ledger counts / allocation above. It carries the existing
	 * OBS05 authoritative task-duration snapshot and the existing wall-clock
	 * anchors — never a fabricated value and never derived from a wall-clock
	 * difference (see `terminal-task-timing.ts`).
	 *
	 * ABSENT on a legacy persisted report (recorded before this field existed):
	 * absence is a LEGACY report, NOT evidence of zero duration. Every NEW
	 * report carries this field (with explicit unavailability for any component
	 * that could not be established).
	 */
	readonly taskTiming?: ClineTerminalTaskTiming
}

/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01 — the validated, exact OBS05
 * task-duration decomposition (milliseconds). Every value is a finite,
 * non-negative safe integer and `elapsedMs === activeMs + waitingMs + unknownMs`.
 */
export interface ClineTerminalTaskTimingDuration {
	readonly elapsedMs: number
	readonly activeMs: number
	readonly waitingMs: number
	readonly unknownMs: number
	/** OBS05 coverage. `partial` means at least one interval was unmeasurable. */
	readonly coverage: "complete" | "partial"
}

/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01 — the bounded typed
 * host-observation of TASK timing attached to the terminal telemetry report.
 *
 * `scope` is always `"task"` (task-lifetime, never per-run / per-obligation).
 * `null` means UNAVAILABLE — never zero and never fabricated.
 */
export interface ClineTerminalTaskTiming {
	readonly scope: "task"
	/** The subject task/session identity the observation is bound to, or null. */
	readonly taskId: string | null
	/** Authoritative task-start wall anchor, canonical UTC ISO 8601, or null. */
	readonly taskStartedAt: string | null
	/** Wall-clock at the report-capture boundary, UTC ISO 8601, or null. */
	readonly reportCapturedAt: string | null
	readonly durationAvailability: "available" | "partial" | "unavailable"
	/** Exact OBS05 totals when valid; `null` when no valid accounting exists. */
	readonly duration: ClineTerminalTaskTimingDuration | null
}

export interface ClineMessage {
	ts: number
	type: "ask" | "say"
	ask?: ClineAsk
	say?: ClineSay
	text?: string
	reasoning?: string
	images?: string[]
	media?: GeneratedMedia[]
	files?: string[]
	partial?: boolean
	/**
	 * Freshness counter for convergent-replica merging on the webview side. Monotonically
	 * increasing per process; a higher `seq` means a newer copy of the SAME `ts` (identity).
	 * Stamped by the extension as the message flows to the webview. Optional for classic/legacy.
	 */
	seq?: number
	/**
	 * Conversation/replica fence. Messages from an older epoch (a previous task or a previous
	 * render of the same task) are dropped by the webview. Stamped by the extension. Optional
	 * for classic/legacy.
	 */
	epoch?: number
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1: host-issued opaque identity of the
	 * ACTIONABLE APPROVAL OCCURRENCE this ask row belongs to. Minted by the
	 * host (interaction coordinator) when the pending approval is published and
	 * bound to (session, epoch, messageTs, toolCallId). The webview captures it
	 * from the ask row AT EMISSION and stamps it into the `AskResponseRequest`
	 * (`approval_request_id`) so the host can compare the immutable origin with
	 * the live pending owner before any settlement. Absent on non-approval
	 * rows and on legacy/classic messages.
	 */
	approvalRequestId?: string
	commandCompleted?: boolean
	/**
	 * ACT-CLINEMM-REJECTED-COMMAND-PRESENTATION-TRUTH01: narrow
	 * lifecycle disposition of a `say:"command"` row, propagated from
	 * the runtime's `AgentContentEndEvent.executionDisposition` field.
	 *
	 * - "executed"                  ⇒ the tool's executor was invoked. The result
	 *                                 may still be an error; downstream
	 *                                 status-pill rendering differentiates
	 *                                 running / completed / executed-failed.
	 * - "rejected_before_execution" ⇒ the runtime declined to invoke the executor
	 *                                 (input parse error, policy deny, user
	 *                                 reject, etc.). No approval was awaited;
	 *                                 the row is a request-lifecycle
	 *                                 rejection, NOT an approval-pending
	 *                                 prompt and NOT an execution result.
	 *
	 * ABSENT means the translator has no signal — consumers MUST treat
	 * absence as opaque and not synthesize either value.
	 */
	commandExecutionDisposition?: "executed" | "rejected_before_execution" | "backgrounded"
	/**
	 * ACT-CLINEMM-ALM-05-C1 (R3): TRUSTED policy-refused presentation marker.
	 *
	 * Stamped ONLY from the runtime-written, strictly-decoded typed
	 * `policyRefusal` on the tool-result part (`decodePolicyRefusal`). It is
	 * NEVER inferred from the free-text `error` string, so a tool's own
	 * output, an MCP payload or model text cannot produce it.
	 *
	 * Absent for a genuine operator decline (that keeps the existing
	 * rejection presentation) and for a genuine tool failure/cancellation.
	 * It is a CLASSIFICATION ONLY — it opens no approval interaction, grants
	 * nothing and is not an action prompt.
	 */
	policyRefused?: boolean
	/**
	 * ACT-CLINEMM-TERMINAL-REPORT-COMPLETION-FRAMING01-CORRECTION01:
	 * immutable per-message marker stamped by the runtime AT THE MOMENT a
	 * final terminal completion_result row is published (the
	 * attempt_completion / submit_and_exit `content_end` seam in
	 * `message-translator.ts`). Stamped once and persisted on the
	 * message for the rest of the row's lifetime, so it survives phase
	 * flips (resume, retry-after-error, follow-up, compaction) and
	 * provides a stable per-message identity that the webview can
	 * key on without depending on the mutable task-level `TurnState.phase`.
	 *
	 * Stamped only by the canonical completion tool `content_end` seam;
	 * partial rows and rows produced outside that seam (debug commands,
	 * legacy translation paths) are intentionally NOT stamped.
	 *
	 * ABSENT means the row was never authoritatively marked as a
	 * terminal completion — either pre-CORRECTION01 history, or a
	 * synthetic ask:"completion_result" / say:"completion_result" row
	 * produced outside the canonical completion seam. Consumers MUST
	 * treat absence as opaque and fall back to other gates (legacy
	 * ask path uses `turnState.phase === "completed"` + non-empty
	 * text; new rows without the marker must NOT be framed).
	 */
	isAuthoritativelyCompletedResult?: boolean
	/**
	 * ACT-CLINEMM-EAC-08-SUPERSEDED-COMPLETION-PRESENTATION-01:
	 * PRESENTATION-ONLY. Set on a terminal completion PROPOSAL that the
	 * existing completion authority did NOT commit and whose episode was
	 * subsequently settled by a DIFFERENT committed proposal.
	 *
	 * It is a projection of an authority fact that already exists — it is
	 * never an authority of its own:
	 *
	 *   - the live value is stamped at the coordinator's completion-authority
	 *     commit seam (`demoteSupersededCompletionAuthorityRows`), using the
	 *     coordinator's own per-turn supersession bookkeeping, only AFTER the
	 *     C10 commit authorized the surviving row;
	 *   - the restored value is derived from the EAC-07 durable provenance
	 *     identity (a `held`-only proposal whose episode later committed a
	 *     DIFFERENT proposal id), never from text, timestamps or adjacency.
	 *
	 * Supersession is therefore established by proposal identity + episode
	 * identity + authority lifecycle. Nothing here may be set because two
	 * reports merely LOOK alike, sit next to each other, or share a task id.
	 *
	 * NOT a permanent tombstone: a proposal that later becomes committed is
	 * presented authoritatively, and the flag is not stamped on it.
	 *
	 * ABSENT means "not classified as superseded" — which covers streaming,
	 * pending, held-current, incomplete-provenance and ordinary content alike.
	 * The row's `text` is always the complete original report.
	 */
	supersededCompletionReport?: boolean
	/**
	 * ACT-CLINEMM-HAA-02-05: PRESENTATION-ONLY marker stamped on a
	 * `say:"command"` row that was projected from a PERSISTED historical tool
	 * occurrence whose matching `tool_result` is ABSENT from the available
	 * persisted transcript.
	 *
	 * It records an EVIDENCE fact (no attributable result was recorded for this
	 * occurrence), never an effect verdict:
	 *
	 *   - missing result is NOT missing effect: the operation may or may not
	 *     have taken effect, and its effect cannot be determined from the
	 *     transcript;
	 *   - a reported failure is NOT proof of no effect, and an observed EMPTY
	 *     result is an observed result (it is NOT marked);
	 *   - persisted session status is NOT a per-occurrence effect verdict;
	 *   - read-only presentation is NOT execution authority: NO consumer may
	 *     derive retry, replay, resume, recovery, approval, completion or any
	 *     other action from this marker.
	 *
	 * Stamped ONLY by the persisted-history projection's unmatched-occurrence
	 * flush (`sdkMessagesToClineMessages` → `flushUnmatchedToolUses`), where
	 * presence/absence of an attributable result is positively established by
	 * the real `tool_use_id` linkage. It is never persisted (it is not part of
	 * the stored SDK transcript) and is never inferred from text, timestamps,
	 * row order, status or the `completion_result` marker.
	 *
	 * The row's `text` is always the unchanged original row content: the
	 * annotation is a separate presentation field, so the copyable command
	 * text, the serialized result and the model/provider conversation are
	 * unaffected.
	 *
	 * ABSENT means the occurrence was NOT classified as having a missing
	 * recorded result (matched result, observed empty result, reported error,
	 * live streaming row, or any row not produced by the historical
	 * unmatched-occurrence flush).
	 */
	resultNotRecorded?: boolean
	/**
	 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W2): the HOST-GENERATED terminal
	 * telemetry footer for this closing report.
	 *
	 * This is deliberately a SEPARATE field rather than text appended to `text`:
	 *
	 *   - `text` is the model-authored report. Its bytes are preserved exactly, so
	 *     the persisted transcript and the provider-bound conversation are
	 *     unaffected by this feature.
	 *   - the webview renders this footer adjacent to (not inside) the model's
	 *     report, and includes it in the row's copy action, so the displayed report
	 *     and its export carry equivalent telemetry.
	 *
	 * ABSENT means no telemetry was attached: either TWL was positively disabled
	 * for the session, or this row is not a closing report. Absence is NOT "zero
	 * telemetry" — an unavailable source is represented explicitly, with
	 * `availability: "unavailable"`, so a consumer can never confuse "no ledger"
	 * with "a ledger that measured nothing".
	 */
	terminalTelemetryReport?: ClineTerminalTelemetryReport
	/**
	 * ACT-CLINEMM-MPS-04: the HOST-GENERATED, bounded, deterministic
	 * skill-exposure section of the task completion report.
	 *
	 * A SEPARATE, INDEPENDENT, OPTIONAL sibling of `terminalTelemetryReport` —
	 * it does NOT require TWL to be active and it is never part of the
	 * model-authored `text`. It is OBSERVATIONAL only: attaching it can never
	 * block, gate, delay or change a completion.
	 *
	 * ABSENT means no observation existed for this scope (not "zero exposure").
	 */
	skillExposureReport?: ClineSkillExposureReport
	/**
	 * ACT-CLINEMM-CTX-01: the OPTIONAL, host-generated, bounded, deterministic
	 * context-accounting footer of the authorized completion report.
	 *
	 * A SEPARATE, INDEPENDENT, OPTIONAL sibling of the other report sections —
	 * it does NOT require TWL to be active and it is never part of the
	 * model-authored `text`. It is OBSERVATIONAL only: attaching it can never
	 * block, gate, delay or change a completion. ABSENT means no observation
	 * existed for this scope (not "zero context").
	 */
	contextAccountingReport?: ClineContextAccountingReport
	/**
	 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01:
	 *
	 * The HOST-GENERATED filesystem permission section of the task
	 * completion report.
	 *
	 * It is a SEPARATE field from `text`: the model-authored completion
	 * summary stays byte-identical, and the model can neither omit,
	 * overwrite nor fabricate these authoritative values.
	 *
	 * The section is assembled from the host's own observation set — no
	 * additional model request is made, so its presence consumes no
	 * inference and changes no completion eligibility.
	 */
	filesystemPermissionReport?: ClineFilesystemPermissionReport
	/**
	 * ACT-CLINEMM-ALM-01-C1 (W3): the HOST-GENERATED Approval learning
	 * telemetry section. Independent optional sibling; never part of `text`.
	 */
	approvalLearningReport?: ClineApprovalLearningReport
	/**
	 * ACT-CLINEMM-ALM-04: the HOST-GENERATED Learn-mode corpus discovery
	 * section. Independent optional sibling; never part of `text`.
	 */
	learnCorpusReport?: ClineLearnCorpusReport
	lastCheckpointHash?: string
	isCheckpointCheckedOut?: boolean
	isOperationOutsideWorkspace?: boolean
	conversationHistoryIndex?: number
	conversationHistoryDeletedRange?: [number, number] // for when conversation history is truncated for API requests
	modelInfo?: ClineMessageModelInfo
}

export type ClineAsk =
	| "followup"
	| "plan_mode_respond"
	| "act_mode_respond"
	| "command"
	| "command_output"
	| "completion_result"
	| "tool"
	| "api_req_failed"
	| "resume_task"
	| "resume_completed_task"
	| "mistake_limit_reached"
	| "browser_action_launch"
	| "use_mcp_server"
	| "new_task"
	| "condense"
	| "summarize_task"
	| "report_bug"
	| "use_subagents"

export type ClineSay =
	| "task"
	| "error"
	| "api_req_started"
	| "api_req_finished"
	| "text"
	| "reasoning"
	| "completion_result"
	| "plan_completion_result" // turn-final plan-mode response inferred at turn end (SDK path)
	| "user_feedback"
	| "user_feedback_diff"
	| "command"
	| "command_output"
	| "tool"
	| "shell_integration_warning"
	| "shell_integration_warning_with_suggestion"
	| "browser_action_launch"
	| "browser_action"
	| "browser_action_result"
	| "mcp_server_request_started"
	| "mcp_server_response"
	| "mcp_notification"
	| "use_mcp_server"
	| "diff_error"
	| "deleted_api_reqs"
	| "clineignore_error"
	| "command_permission_denied"
	| "checkpoint_created"
	| "load_mcp_documentation"
	| "info" // Added for general informational messages like retry status
	| "hook_status"
	| "hook_output_stream"
	| "subagent"
	| "use_subagents"
	| "subagent_usage"
	| "conditional_rules_applied"
	| "compaction" // context compaction progress/result divider
	| "cloud_provisioning" // cloud sandbox start/resume progress

export interface ClineSayTool {
	tool:
		| "editedExistingFile"
		| "newFileCreated"
		| "fileDeleted"
		| "readFile"
		| "listFilesTopLevel"
		| "listFilesRecursive"
		| "listCodeDefinitionNames"
		| "searchFiles"
		| "webFetch"
		| "webSearch"
		| "summarizeTask"
		| "useSkill"
	path?: string
	diff?: string
	content?: string
	regex?: string
	filePattern?: string
	operationIsLocatedInWorkspace?: boolean
	/** Starting line numbers in the original file where each SEARCH block matched */
	startLineNumbers?: number[]
	/** One-based inclusive line range requested by read_file; readLineEnd omitted = open-ended read (for UI summaries). */
	readLineStart?: number
	readLineEnd?: number
}

// must keep in sync with system prompt
const browserActions = ["launch", "click", "type", "scroll_down", "scroll_up", "close"] as const
export type BrowserAction = (typeof browserActions)[number]

export interface ClineSayBrowserAction {
	action: BrowserAction
	coordinate?: string
	text?: string
}

export type SubagentExecutionStatus = "pending" | "running" | "completed" | "failed"

export interface SubagentStatusItem {
	index: number
	prompt: string
	status: SubagentExecutionStatus
	toolCalls: number
	inputTokens: number
	outputTokens: number
	totalCost: number
	contextTokens: number
	contextWindow: number
	contextUsagePercentage: number
	latestToolCall?: string
	result?: string
	error?: string
}

export interface ClineSaySubagentStatus {
	status: "running" | "completed" | "failed"
	total: number
	completed: number
	successes: number
	failures: number
	toolCalls: number
	inputTokens: number
	outputTokens: number
	contextWindow: number
	maxContextTokens: number
	maxContextUsagePercentage: number
	items: SubagentStatusItem[]
}

export type BrowserActionResult = {
	screenshot?: string
	logs?: string
	currentUrl?: string
	currentMousePosition?: string
}

export interface ClineAskUseMcpServer {
	serverName: string
	type: "use_mcp_tool" | "access_mcp_resource"
	toolName?: string
	arguments?: string
	uri?: string
}

export interface ClineAskUseSubagents {
	prompts: string[]
}

export interface ClinePlanModeResponse {
	response: string
	options?: string[]
	selected?: string
}

export interface ClineAskQuestion {
	question: string
	options?: string[]
	selected?: string
}

export interface ClineApiReqInfo {
	request?: string
	tokensIn?: number
	tokensOut?: number
	cacheWrites?: number
	cacheReads?: number
	cost?: number
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
	 * provider's INCLUSIVE total input.
	 *
	 * `tokensIn` is the legacy DISJOINT bucket, so the inclusive total is
	 * NOT reconstructible from it. Carrying the provider's own total lets a
	 * consumer compute the cache-read share against the real denominator.
	 *
	 * It is OPTIONAL: it is absent when the producer could not establish it,
	 * and it is never synthesized from the disjoint buckets.
	 */
	totalInputTokens?: number
	cancelReason?: ClineApiReqCancelReason
	streamingFailedMessage?: string
}

/**
 * JSON payload of a say:"compaction" message. Mirrors the CLI's compaction
 * divider (apps/cli/src/tui/utils/compaction-status.ts): a "started" row shows
 * a spinner and is later updated in place (same ts) to its terminal status.
 */
export interface ClineCompactionInfo {
	status: "started" | "completed" | "skipped" | "failed" | "cancelled"
	mode: "auto" | "manual"
	tokensBefore?: number
	tokensAfter?: number
	messagesBefore?: number
	messagesAfter?: number
}

/**
 * JSON payload of a say:"cloud_provisioning" message. The row is updated in
 * place (same ts) as the sandbox advances through its phases.
 */
export interface ClineCloudProvisioningInfo {
	phase: "starting" | "cloning_repo" | "agent_starting" | "resuming"
	repo?: string
	branch?: string
}

export interface ClineSubagentUsageInfo {
	source: "subagents"
	tokensIn: number
	tokensOut: number
	cacheWrites: number
	cacheReads: number
	cost: number
}

type ClineApiReqCancelReason = "streaming_failed" | "user_cancelled" | "retries_exhausted"

export const COMPLETION_RESULT_CHANGES_FLAG = "HAS_CHANGES"
