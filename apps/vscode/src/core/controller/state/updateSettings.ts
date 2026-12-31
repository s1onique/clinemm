import { setCompactionStrategyGlobally, setModelToolEnabledGlobally } from "@cline/core"
import { normalizeVscodeMode } from "@shared/act-only-mode"
import { Empty } from "@shared/proto/cline/common"
import { PlanActMode, McpDisplayMode as ProtoMcpDisplayMode, UpdateSettingsRequest } from "@shared/proto/cline/state"
import { convertProtoToApiProvider } from "@shared/proto-conversions/models/api-configuration-conversion"
import {
	BEFORE_MODEL_CHECKPOINT_MAX_INTERVAL,
	BEFORE_MODEL_CHECKPOINT_MAX_TEXT_LENGTH,
	normalizeBeforeModelCheckpointInterval,
	normalizeBeforeModelCheckpointText,
} from "@shared/storage/beforeModelCheckpoint"
import { OpenaiReasoningEffort } from "@shared/storage/types"
import { TelemetrySetting } from "@shared/TelemetrySetting"
import { ClineEnv } from "@/config"
import { McpDisplayMode } from "@/shared/McpDisplayMode"
import { Logger } from "@/shared/services/Logger"
import { telemetryService } from "../../../services/telemetry"
import { BrowserSettings as SharedBrowserSettings } from "../../../shared/BrowserSettings"
import { Controller } from ".."
import { accountLogoutClicked } from "../account/accountLogoutClicked"
import { normalizeProviderSwitchModel } from "../models/providerSwitchNormalization"
import { createTaskApiModelShim, resolveActiveModelIdFromApiConfiguration } from "../models/taskApiModel"

/**
 * Updates multiple extension settings in a single request
 * @param controller The controller instance
 * @param request The request containing the settings to update
 * @returns An empty response
 */
export async function updateSettings(controller: Controller, request: UpdateSettingsRequest): Promise<Empty> {
	try {
		if (request.clineEnv !== undefined && request.clineEnv !== "") {
			ClineEnv.setEnvironment(request.clineEnv)
			await accountLogoutClicked(controller, Empty.create())
		}

		if (request.apiConfiguration) {
			const protoApiConfiguration = request.apiConfiguration

			const convertedApiConfigurationFromProto = {
				...protoApiConfiguration,
				// Convert proto ApiProvider enums to native string types
				planModeApiProvider: protoApiConfiguration.planModeApiProvider
					? convertProtoToApiProvider(protoApiConfiguration.planModeApiProvider)
					: undefined,
				actModeApiProvider: protoApiConfiguration.actModeApiProvider
					? convertProtoToApiProvider(protoApiConfiguration.actModeApiProvider)
					: undefined,
				planModeReasoningEffort: protoApiConfiguration.planModeReasoningEffort as OpenaiReasoningEffort | undefined,
				actModeReasoningEffort: protoApiConfiguration.actModeReasoningEffort as OpenaiReasoningEffort | undefined,
			}

			const previousApiConfiguration = controller.stateManager.getApiConfiguration()
			const normalizedApiConfiguration = normalizeProviderSwitchModel(
				controller.getProviderConfigStore(),
				previousApiConfiguration,
				convertedApiConfigurationFromProto,
			)

			controller.stateManager.setApiConfiguration(normalizedApiConfiguration)

			if (controller.task) {
				const currentMode = controller.stateManager.getGlobalSettingsKey("mode")
				const modelId = resolveActiveModelIdFromApiConfiguration(normalizedApiConfiguration, currentMode)
				controller.task.api = createTaskApiModelShim(modelId)
			}
			controller.handleApiConfigurationChanged(previousApiConfiguration, normalizedApiConfiguration)
		}

		// Update telemetry setting
		if (request.telemetrySetting) {
			await controller.updateTelemetrySetting(request.telemetrySetting as TelemetrySetting)
		}

		// Update plan/act separate models setting
		if (request.planActSeparateModelsSetting !== undefined) {
			controller.stateManager.setGlobalState("planActSeparateModelsSetting", request.planActSeparateModelsSetting)
		}

		// Update checkpoints setting
		if (request.enableCheckpointsSetting !== undefined) {
			const previousCheckpointsEnabled = controller.stateManager.getGlobalSettingsKey("enableCheckpointsSetting") ?? true
			const checkpointsEnabled = request.enableCheckpointsSetting
			controller.stateManager.setGlobalState("enableCheckpointsSetting", checkpointsEnabled)
			if (previousCheckpointsEnabled !== checkpointsEnabled) {
				// The new value takes effect on the next message. An active turn finishes
				// first, then its idle session is rebuilt before that message is sent.
				controller.handleCheckpointsSettingChanged(previousCheckpointsEnabled, checkpointsEnabled)
			}
		}

		// Update MCP responses collapsed setting
		if (request.mcpResponsesCollapsed !== undefined) {
			controller.stateManager.setGlobalState("mcpResponsesCollapsed", request.mcpResponsesCollapsed)
		}

		// Update MCP display mode setting
		if (request.mcpDisplayMode !== undefined) {
			// Convert proto enum to string type
			let displayMode: McpDisplayMode
			switch (request.mcpDisplayMode) {
				case ProtoMcpDisplayMode.RICH:
					displayMode = "rich"
					break
				case ProtoMcpDisplayMode.PLAIN:
					displayMode = "plain"
					break
				case ProtoMcpDisplayMode.MARKDOWN:
					displayMode = "markdown"
					break
				default:
					throw new Error(`Invalid MCP display mode value: ${request.mcpDisplayMode}`)
			}
			controller.stateManager.setGlobalState("mcpDisplayMode", displayMode)
		}

		if (request.mode !== undefined) {
			const mode = request.mode === PlanActMode.PLAN ? "plan" : "act"
			// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01: the VS Code
			// extension is Act-only. A legacy Plan request is normalized to
			// the host effective mode; the serialized shape stays compatible.
			controller.stateManager.setGlobalState("mode", normalizeVscodeMode(mode))
		}

		if (request.preferredLanguage !== undefined) {
			controller.stateManager.setGlobalState("preferredLanguage", request.preferredLanguage)
		}

		// Update terminal timeout setting
		if (request.shellIntegrationTimeout !== undefined) {
			controller.stateManager.setGlobalState("shellIntegrationTimeout", Number(request.shellIntegrationTimeout))
			controller.terminalManager?.setShellIntegrationTimeout(Number(request.shellIntegrationTimeout))
		}

		// Update terminal reuse setting
		if (request.terminalReuseEnabled !== undefined) {
			controller.stateManager.setGlobalState("terminalReuseEnabled", request.terminalReuseEnabled)
			controller.terminalManager?.setTerminalReuseEnabled(!!request.terminalReuseEnabled)
		}

		if (request.vscodeTerminalExecutionMode !== undefined && request.vscodeTerminalExecutionMode !== "") {
			const previousMode = controller.stateManager.getGlobalStateKey("vscodeTerminalExecutionMode")
			const nextMode = request.vscodeTerminalExecutionMode === "backgroundExec" ? "backgroundExec" : "vscodeTerminal"
			controller.stateManager.setGlobalState("vscodeTerminalExecutionMode", nextMode)
			controller.handleTerminalExecutionModeChanged(previousMode, nextMode)
		}

		if (request.hooksEnabled !== undefined) {
			const wasEnabled = controller.stateManager.getGlobalSettingsKey("hooksEnabled") ?? true
			const isEnabled = !!request.hooksEnabled
			controller.stateManager.setGlobalState("hooksEnabled", isEnabled)
			if (controller.task && wasEnabled !== isEnabled) {
				telemetryService.captureFeatureToggle(controller.task.ulid, "hooks", isEnabled, controller.task.api.getModel().id)
			}
		}
		// Update worktrees setting
		if (request.worktreesEnabled !== undefined) {
			controller.stateManager.setGlobalState("worktreesEnabled", request.worktreesEnabled)
		}

		if (request.cloudSessionsEnabled !== undefined) {
			controller.stateManager.setGlobalState("cloudSessionsEnabled", request.cloudSessionsEnabled)
			// Merged History includes cloud rows only while cloud sessions are enabled.
			controller.invalidateTaskHistoryCache()
		}

		// Update subagents setting
		if (request.subagentsEnabled !== undefined) {
			const wasEnabled = controller.stateManager.getGlobalSettingsKey("subagentsEnabled") ?? false
			const isEnabled = !!request.subagentsEnabled
			controller.stateManager.setGlobalState("subagentsEnabled", isEnabled)

			// Capture telemetry when setting changes
			if (wasEnabled !== isEnabled) {
				telemetryService.captureSubagentToggle(isEnabled)
			}
		}

		// Update auto-condense setting
		if (request.useAutoCondense !== undefined) {
			if (controller.task) {
				telemetryService.captureAutoCondenseToggle(
					controller.task.ulid,
					request.useAutoCondense,
					controller.task.api.getModel().id,
				)
			}
			controller.stateManager.setGlobalState("useAutoCondense", request.useAutoCondense)
		}

		// Update web search setting (stored in the SDK global settings file; applied when the next session is built)
		if (request.webSearchEnabled !== undefined) {
			setModelToolEnabledGlobally("web_search", !!request.webSearchEnabled)
		}

		if (request.compactionStrategy !== undefined) {
			const strategy = request.compactionStrategy
			if (strategy !== "basic" && strategy !== "agentic") {
				throw new Error(`Invalid compaction strategy value: ${strategy}`)
			}
			setCompactionStrategyGlobally(strategy)
		}

		// ACT-CLINEMM-USER-CONTEXT-CEILING01 / CORRECTION01: persist the user-
		// controlled operating context ceiling. This handler is the single
		// persistence authority. The wire contract is two fields that share a
		// mutually exclusive contract:
		//   - request.userContextCeiling: a positive integer → persist it.
		//     Absent/undefined → leave disk untouched.
		//   - request.clearUserContextCeiling: explicitly true → clear disk
		//     (Auto). Anything else (false / undefined) → leave disk untouched.
		// The two fields are required because proto3 cannot distinguish
		// "field absent" from "field set to undefined" through the existing
		// single-value field — `UpdateSettingsRequest.create()` always
		// initializes every field to `undefined`, so the existing
		// `request.userContextCeiling !== undefined` check is the only way
		// the value pathway can detect "explicitly set". The clear pathway
		// is a sibling boolean so an explicit Auto intent cannot be confused
		// with an absent field.
		//
		// CORRECTION01 P1: a request that carries BOTH a value and
		// clear=true is a contradictory command that explicitly says "set
		// to 512000" and "delete the persisted key" in the same atomic
		// transaction. The proto comments say "may carry one or neither;
		// carrying both is invalid", and the handler enforces it. Silently
		// picking one would be an avoidable ambiguity in a public
		// wire contract; a typed rejection lets the caller surface the
		// contradiction and preserves the on-disk value (no partial
		// mutation).
		if (request.clearUserContextCeiling === true && request.userContextCeiling !== undefined) {
			throw new Error("Cannot set and clear user context ceiling in the same request")
		}
		if (request.clearUserContextCeiling === true) {
			controller.stateManager.setGlobalState("userContextCeiling", undefined)
		} else if (request.userContextCeiling !== undefined) {
			const ceiling = request.userContextCeiling
			if (typeof ceiling !== "number" || !Number.isFinite(ceiling) || !Number.isInteger(ceiling) || ceiling <= 0) {
				throw new Error(`Invalid user context ceiling value: ${ceiling}`)
			}
			controller.stateManager.setGlobalState("userContextCeiling", ceiling)
		}

		// Update browser settings
		if (request.browserSettings !== undefined) {
			// Get current browser settings to preserve fields not in the request
			const currentSettings = controller.stateManager.getGlobalSettingsKey("browserSettings")

			// Convert from protobuf format to shared format, merging with existing settings
			const newBrowserSettings: SharedBrowserSettings = {
				...currentSettings, // Start with existing settings (and defaults)
				viewport: {
					// Apply updates from request
					width: request.browserSettings.viewport?.width || currentSettings.viewport.width,
					height: request.browserSettings.viewport?.height || currentSettings.viewport.height,
				},
				// Explicitly handle optional boolean and string fields from the request
				remoteBrowserEnabled:
					request.browserSettings.remoteBrowserEnabled === undefined
						? currentSettings.remoteBrowserEnabled
						: request.browserSettings.remoteBrowserEnabled,
				remoteBrowserHost:
					request.browserSettings.remoteBrowserHost === undefined
						? currentSettings.remoteBrowserHost
						: request.browserSettings.remoteBrowserHost,
				chromeExecutablePath:
					// If chromeExecutablePath is explicitly in the request (even as ""), use it.
					// Otherwise, fall back to mergedWithDefaults.
					"chromeExecutablePath" in request.browserSettings
						? request.browserSettings.chromeExecutablePath
						: currentSettings.chromeExecutablePath,
				disableToolUse:
					request.browserSettings.disableToolUse === undefined
						? currentSettings.disableToolUse
						: request.browserSettings.disableToolUse,
				customArgs:
					"customArgs" in request.browserSettings ? request.browserSettings.customArgs : currentSettings.customArgs,
			}

			// Update global state with new settings
			controller.stateManager.setGlobalState("browserSettings", newBrowserSettings)
		}

		// Update default terminal profile
		if (request.defaultTerminalProfile !== undefined) {
			controller.stateManager.setGlobalState("defaultTerminalProfile", request.defaultTerminalProfile)
			// Update the live terminal manager so new terminals use the new profile.
			// Existing terminals are left open — they're keyed by effective shell
			// and reused when compatible, or skipped when not. No session rebuild
			// is needed: the run_commands tool re-reads the profile each time a
			// model request is built, so the description and execution both pick
			// up the new shell at the next request boundary.
			controller.terminalManager?.setDefaultTerminalProfile(request.defaultTerminalProfile)
		}

		if (request.backgroundEditEnabled !== undefined) {
			controller.stateManager.setGlobalState("backgroundEditEnabled", !!request.backgroundEditEnabled)
		}

		if (request.multiRootEnabled !== undefined) {
			controller.stateManager.setGlobalState("multiRootEnabled", !!request.multiRootEnabled)
		}

		if (request.optOutOfRemoteConfig !== undefined) {
			const hadOptedOut = !!controller.stateManager.getGlobalSettingsKey("optOutOfRemoteConfig")
			const isOptingOut = !!request.optOutOfRemoteConfig

			// Update first so the authoritative refresh evaluates the new preference.
			controller.stateManager.setGlobalState("optOutOfRemoteConfig", isOptingOut)
			if (isOptingOut !== hadOptedOut) {
				// force: never coalesce onto an in-flight refresh that already
				// evaluated the pre-change opt-out preference.
				await controller.refreshRemoteConfig({ force: true })
			}
		}

		if (request.showFeatureTips !== undefined) {
			controller.stateManager.setGlobalState("showFeatureTips", request.showFeatureTips)
		}

		// ACT-CLINEMM-SETTINGS-SANDBOX-CAPABILITIES-IMPLEMENTATION01:
		// ACT-CLINEMM-SANDBOX-CAPABILITIES-LIVE-REGRESSION01:
		// Persisted Settings values that bind to the sandbox capability
		// selectors in apps/vscode/src/sdk/sandbox-policy.ts.
		// `request.X !== undefined` discriminates the explicit user
		// toggle (true/false) from absence; the write below is the
		// ONLY authoritative source of an opinion for these two fields.
		// After the LIVE-REGRESSION01 repair, absence stays undefined
		// through hydration so the env path remains authoritative for
		// users who have never touched the toggle.
		if (request.clinemmSafeYoloAllowNetwork !== undefined) {
			controller.stateManager.setGlobalState("clinemmSafeYoloAllowNetwork", !!request.clinemmSafeYoloAllowNetwork)
		}
		if (request.clinemmSafeYoloAllowSshAgent !== undefined) {
			controller.stateManager.setGlobalState("clinemmSafeYoloAllowSshAgent", !!request.clinemmSafeYoloAllowSshAgent)
		}

		// ACT-CLINEMM-ALM-02-C1 (W1): the operator's PERSISTENT GLOBAL Learn
		// preference. This handler is the ONLY operator settings write path.
		//
		// THE DURABLE TRANSACTION IS THE ACKNOWLEDGMENT. `setGlobalState` only
		// updates the cache and schedules a deferred write, so the incumbent
		// sequence acknowledged success (and enabled the live preference)
		// BEFORE the bytes were durable, never surfaced a failed write, and
		// left a failed ON intent pending to flush later. The repaired order is:
		//   1. DISABLE revokes the effective preference IMMEDIATELY (before the
		//      first await), so no new admission can be learned while OFF;
		//   2. the preference is committed through the real backing write and
		//      awaited (`flushPendingState`), so success is claimed only after
		//      the bytes are durable and a failed write is reported honestly;
		//   3. on failure the cache is reconciled back to the last durable
		//      value so NO stale intent (a failed ON, or a failed OFF) can
		//      flush later; a failed OFF therefore stays effectively OFF with
		//      the durable bytes honestly still ON (NOT_PERSISTED), and a retry
		//      through this same path persists cleanly.
		if (request.clinemmApprovalLearningEnabled !== undefined) {
			const enabled = request.clinemmApprovalLearningEnabled === true
			const previous = controller.stateManager.getGlobalSettingsKey("clinemmApprovalLearningEnabled") === true
			controller.stateManager.setGlobalState("clinemmApprovalLearningEnabled", enabled)
			if (!enabled) {
				// DISABLE: immediate effective revocation, before persistence.
				await controller.applyGlobalApprovalLearningPreference?.(false)
			}
			try {
				await controller.stateManager.flushPendingState?.()
			} catch (persistenceError) {
				// Reconcile the cache to the durable truth. The pending set now
				// carries `previous`, so a later flush can only re-write the
				// last acknowledged value — never the failed intent.
				controller.stateManager.setGlobalState("clinemmApprovalLearningEnabled", previous)
				try {
					await controller.stateManager.flushPendingState?.()
				} catch {
					// The durable bytes still hold `previous`; the pending key
					// carries `previous` too, so nothing stale can resurrect.
				}
				throw persistenceError
			}
			// Acknowledge the committed preference. ON only becomes effective
			// after the durable write succeeded; OFF stays revoked.
			await controller.applyGlobalApprovalLearningPreference?.(enabled)
		}

		// ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01:
		// Wire format: one strictly boolean value. This is the persistent
		// operator opt-in for the SINGLE fixed canonical macOS root
		// `/private/tmp` until revoked. `undefined` (absent) leaves the
		// persisted value untouched; an older client that never sends it is
		// fail-closed. Only the literal boolean `true` grants persistent
		// authority (see `isPersistentPrivateTmpGrantEnabled`), so we
		// persist the strict decode rather than a truthiness coercion.
		if (request.clinemmAlwaysAllowPrivateTmpR0 !== undefined) {
			const { isPersistentPrivateTmpGrantEnabled } = await import("@shared/storage/temporaryExternalPathAuthorities")
			controller.stateManager.setGlobalState(
				"clinemmAlwaysAllowPrivateTmpR0",
				isPersistentPrivateTmpGrantEnabled(request.clinemmAlwaysAllowPrivateTmpR0),
			)
			// ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1 (R2):
			// A durable persistent authority grant must not be acknowledged
			// from the cache. `setGlobalState` only updates the cache and
			// schedules a deferred write, so the incumbent sequence returned
			// success (and the Settings surface projected "enabled") BEFORE the
			// bytes were durable, and never surfaced a failed publication.
			// Await the real publication boundary so a failed enable/disable is
			// an observable rejection instead of a false acknowledgement. On
			// failure StateManager has already reconciled the cache to the
			// authoritative durable value and dropped the pending intent.
			try {
				await controller.stateManager.flushPendingState?.()
			} catch (persistenceError) {
				throw persistenceError
			}
		}

		// ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01:
		// Wire format: serialized JSON array of
		//   { path: string, expiresAt: string } entries.
		// The host validator (`validateTemporaryExternalPathAuthorities`)
		// runs the 24h ceiling check + the absolute-path + non-root
		// check BEFORE persistence. Rejections are surfaced to the
		// user / CLI operator as a typed error.
		if (request.clinemmTemporaryExternalPathAuthorities !== undefined) {
			const { validateTemporaryExternalPathAuthorities } = await import("@shared/storage/temporaryExternalPathAuthorities")
			// The wire shape arrives as a serialized JSON string;
			// parse it before validating.
			let parsed: unknown
			try {
				parsed = JSON.parse(request.clinemmTemporaryExternalPathAuthorities)
			} catch (err) {
				Logger.error("[updateSettings] failed to parse clinemmTemporaryExternalPathAuthorities wire payload:", err)
				throw new Error("clinemmTemporaryExternalPathAuthorities wire payload is not valid JSON")
			}
			const result = validateTemporaryExternalPathAuthorities(parsed)
			if (result.errors.length > 0) {
				throw new Error(
					`clinemmTemporaryExternalPathAuthorities rejected: ${result.errors
						.map((e) => `[index ${e.index}] ${e.reason}: ${e.message}`)
						.join("; ")}`,
				)
			}
			controller.stateManager.setGlobalState("clinemmTemporaryExternalPathAuthorities", [...result.valid])
		}

		// ACT-CLINEMM-BEFOREMODEL-OPERATOR-CHECKPOINT-01: persist the
		// operator-configurable, request-local `beforeModel` completion
		// checkpoint.
		//
		// The three fields are INDEPENDENT:
		//   - beforeModelCheckpointEnabled  -> the toggle. Persisting `false`
		//     NEVER deletes the saved prompt text or interval (disabling
		//     makes the feature ineffective, it does not destroy the
		//     operator's saved text).
		//   - beforeModelCheckpointText     -> the exact prompt text. An
		//     over-length value is REJECTED (typed error) — never
		//     truncated.
		//   - beforeModelCheckpointInterval -> a positive integer. A
		//     non-positive / non-integer value is REJECTED (typed error).
		//
		// ATOMICITY: every SUPPLIED field is validated FIRST, and only
		// then are the validated values applied. A request that carries a
		// valid toggle together with an invalid interval (or an
		// over-length text) must NOT leave the toggle persisted: the
		// whole request is rejected and the persisted settings are left
		// exactly as they were. Validating and writing field-by-field
		// would let a later rejection happen after an earlier write and
		// partially apply the request.
		const checkpointEnabled = request.beforeModelCheckpointEnabled
		const checkpointText = request.beforeModelCheckpointText
		const checkpointInterval = request.beforeModelCheckpointInterval

		// --- validate (no writes) -------------------------------------
		let validatedText: string | undefined
		if (checkpointText !== undefined) {
			validatedText = normalizeBeforeModelCheckpointText(checkpointText)
			if (validatedText === undefined) {
				throw new Error(
					`Invalid before model checkpoint text: expected a string of at most ${BEFORE_MODEL_CHECKPOINT_MAX_TEXT_LENGTH} characters`,
				)
			}
		}
		let validatedInterval: number | undefined
		if (checkpointInterval !== undefined) {
			validatedInterval = normalizeBeforeModelCheckpointInterval(checkpointInterval)
			if (validatedInterval === undefined) {
				throw new Error(
					`Invalid before model checkpoint interval: expected a positive integer of at most ${BEFORE_MODEL_CHECKPOINT_MAX_INTERVAL}`,
				)
			}
		}

		// --- apply (all values are known-good) ------------------------
		if (checkpointEnabled !== undefined) {
			controller.stateManager.setGlobalState("beforeModelCheckpointEnabled", !!checkpointEnabled)
		}
		if (validatedText !== undefined) {
			controller.stateManager.setGlobalState("beforeModelCheckpointText", validatedText)
		}
		if (validatedInterval !== undefined) {
			controller.stateManager.setGlobalState("beforeModelCheckpointInterval", validatedInterval)
		}

		// Post updated state to webview
		await controller.postStateToWebview()

		return Empty.create()
	} catch (error) {
		Logger.error("Failed to update settings:", error)
		throw error
	}
}
