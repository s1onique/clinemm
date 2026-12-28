import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { getGeneratedModelsForProvider, MODEL_COLLECTIONS_BY_PROVIDER_ID } from "@cline/llms"
import type { CoreSpawnReason } from "@cline/shared"
import { createFileReadExecutor } from "../../../../sdk/packages/core/src/extensions/tools/executors/file-read"

export interface OAuthCredentials {
	accessToken?: string
	refreshToken?: string
	accountId?: string
}

export interface StartSessionResult {
	sessionId: string
}

export {
	MAX_COMMAND_OUTPUT_CHARS,
	truncateCommandOutput,
} from "../../../../sdk/packages/core/src/extensions/tools/executors/output-limits"

export interface StoredModelEntry {
	id?: string
	name?: string
	maxTokens?: number
	contextWindow?: number
	maxInputTokens?: number
	capabilities?: string[]
	[key: string]: unknown
}

export interface StoredModelsFile {
	version: 1
	providers: Record<string, { models?: Record<string, StoredModelEntry> }>
}

const modelsFiles = new Map<string, StoredModelsFile>()

function cloneModelsFile(modelsFile: StoredModelsFile): StoredModelsFile {
	return structuredClone(modelsFile)
}

export function resetModelsFileState(): void {
	modelsFiles.clear()
}

export function readModelsFileSync(filePath: string): StoredModelsFile {
	return cloneModelsFile(modelsFiles.get(filePath) ?? { version: 1, providers: {} })
}

export function writeModelsFileSync(filePath: string, next: StoredModelsFile): void {
	modelsFiles.set(filePath, cloneModelsFile(next))
}

export function resolveModelsRegistryPath(): string {
	return "/tmp/models.json"
}

export function ensureCustomProvidersLoadedSync(): void {}

export { toClineCoreStartInput } from "../../../../sdk/packages/core/src/cline-core/start-input"
export {
	parseRuleConfigFromMarkdown,
	parseSkillConfigFromMarkdown,
} from "../../../../sdk/packages/core/src/extensions/config/user-instruction-config-loader"
// ACT-CLINEMM-MODEL-BEHAVIOR-COMPARABILITY-AUTHORITY-REPAIR01 (R3): the
// REAL production budget resolver + ceiling sanitizer, re-exported from the
// SDK source so the host records the SAME effective budget the compaction
// policy applies. Re-exporting (rather than re-implementing) keeps the stub
// and production in lockstep.
export { normalizeUserContextCeiling } from "../../../../sdk/packages/core/src/extensions/context/compaction-shared"
// ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01-CORR01: the edit
// CHECKPOINT seam. The stub re-exports the REAL implementation from the
// SDK source (same pattern as the compaction/budget helpers above) so the
// host's dump path takes a REAL filesystem checkpoint in tests too — the
// checkpoint is the only authority for a retained-change classification,
// and a stubbed no-op would make the tests vacuous.
export {
	captureEditCheckpoint,
	getEditCheckpointRegistry,
	resetEditCheckpointRegistry,
} from "../../../../sdk/packages/core/src/extensions/tools/executors/edit-observation"
export { resolveModelBehaviorTraceBudget } from "../../../../sdk/packages/core/src/runtime/observability/model-behavior-trace"
export type { SdkAbortCauseSnapshot } from "../../../../sdk/packages/core/src/runtime/observability/sdk-abort-cause-retention"
// ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the bounded, local-only
// abnormal-terminal retention. Re-exported from the REAL SDK source so the
// host adapter and the retention are the SAME implementation under test.
export {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	getLatestSdkAbortCauseSnapshot,
	getSdkAbortCauseSnapshots,
	observeSdkAbortCauseRecord,
	SDK_ABORT_CAUSE_MAX_EVENTS_PER_SNAPSHOT,
	SDK_ABORT_CAUSE_MAX_SNAPSHOT_BYTES,
	SDK_ABORT_CAUSE_MAX_SNAPSHOTS,
	setSdkAbortCauseRecordProvider,
} from "../../../../sdk/packages/core/src/runtime/observability/sdk-abort-cause-retention"
export type { TurnAbortOriginClass } from "../../../../sdk/packages/core/src/runtime/observability/turn-abort-origin-classification"
// ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01: the abort-ORIGIN classification.
// Re-exported from the REAL SDK source so the host adapter and the
// classification are the SAME implementation under test.
export {
	classifyAbortOrigin,
	classifyRetainedAbortOriginForSession,
	classifySnapshotAbortOrigin,
} from "../../../../sdk/packages/core/src/runtime/observability/turn-abort-origin-classification"
// ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1): the RUNTIME ->
// LEGACY EVENT ADAPTER — the PRODUCTION conversion between the runtime's
// canonical `AgentRuntimeEvent`s and the host's legacy `AgentEvent`s.
//
// Re-exported from the REAL SDK source (same pattern as the compaction/budget
// helpers above) so the host's connected host-lifecycle witness exercises the
// SAME converter the production host uses, rather than a re-implementation.
// The `@cline/core` barrel does NOT export this module, so the host reaches it
// through this stub.
export {
	RuntimeEventAdapter,
	toLegacyAgentEvent,
} from "../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter"
export { isPrivateModelCatalogProvider } from "../../../../sdk/packages/core/src/services/llms/provider-defaults"
// Real implementation re-exported from the sdk source (same pattern as the
// apply-patch executors below) so store writes are reflected in the live
// @cline/llms registry exactly as in production. Tests that touch it must
// reset the registry (LlmsModels.resetRegistry()) between tests.
export {
	StoredModelEntrySchema,
	syncStoredProviderRegistration,
} from "../../../../sdk/packages/core/src/services/providers/local-provider-registry"
export { captureGitSnapshot } from "../../../../sdk/packages/core/src/services/telemetry/core-events"

export type GlobalCompactionStrategy = "basic" | "agentic"

export function readCompactionStrategyGlobally(): GlobalCompactionStrategy {
	try {
		const settings = JSON.parse(readFileSync(process.env.CLINE_GLOBAL_SETTINGS_PATH ?? "", "utf8"))
		return settings.compactionStrategy === "basic" ? "basic" : "agentic"
	} catch {
		return "agentic"
	}
}

export function setCompactionStrategyGlobally(compactionStrategy: GlobalCompactionStrategy): void {
	const filePath = process.env.CLINE_GLOBAL_SETTINGS_PATH
	if (filePath) {
		let settings = {}
		try {
			settings = JSON.parse(readFileSync(filePath, "utf8"))
		} catch {}
		writeFileSync(filePath, JSON.stringify({ ...settings, compactionStrategy }))
	}
}

export type ModelToolName = "web_search"

export function isModelToolEnabledGlobally(name: ModelToolName): boolean {
	const filePath = process.env.CLINE_GLOBAL_SETTINGS_PATH ?? ""
	try {
		const settings = JSON.parse(readFileSync(filePath, "utf8"))
		return settings.tools?.[name]?.enabled ?? true
	} catch {
		return !existsSync(filePath)
	}
}

export function setModelToolEnabledGlobally(name: ModelToolName, enabled: boolean): void {
	const filePath = process.env.CLINE_GLOBAL_SETTINGS_PATH
	if (filePath) {
		let settings: { tools?: Record<string, { enabled: boolean }> } = {}
		try {
			settings = JSON.parse(readFileSync(filePath, "utf8"))
		} catch {}
		writeFileSync(filePath, JSON.stringify({ ...settings, tools: { ...settings.tools, [name]: { enabled } } }))
	}
}

export {
	CommandExitError,
	CommandSpawnError,
	CommandTerminationError,
} from "../../../../sdk/packages/core/src/extensions/tools/executors/bash"

// ACT-CLINEMM-ESPC-03-C1-C8 (R23): the REAL verified-observation-fact channel
// re-exported from the SDK source. The host foreground and background
// executors import this channel from `@cline/core`; without these re-exports
// the production executor's report call is `undefined` under vitest, so the
// REAL producer -> consumer seam cannot be exercised at all (the executor
// throws instead of reporting). Same re-export pattern as `createShellTool`
// above: the stub NEVER re-implements a behaviour it re-exports.
export {
	digestObservation,
	OBSERVATION_REPORTER_METADATA_KEY,
	type ObservationFactReporter,
	readObservationFactReporter,
	reportObservation,
	withObservationReporter,
} from "../../../../sdk/packages/core/src/extensions/tools/executors/observation-fact"

export function createShellExecutor() {
	return async () => ""
}

export { augmentMcpTimeoutError } from "../../../../sdk/packages/core/src/extensions/mcp/timeout"
// ACT-MYC-CLINEMM02-A2A-SESSION-BOUND-MCP-ENV01 Stage 5 HALT correction.
// Re-export the real createMcpTools so the production-shape host-discovery
// test (src/services/mcp/__tests__/sessionIdEcho.productionShape.test.ts)
// can drive the REAL createVscodeExtraTools → createMcpTools pipeline
// without spinning up a real SDK host.
export { createMcpTools } from "../../../../sdk/packages/core/src/extensions/mcp/tools"
// The real createShellTool, so tests exercise the actual description
// building and shell classification (getShellKind) rather than a stub that
// would have to duplicate those invariants.
// ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 (W5): the REAL `editor`
// tool definition, so the primary completion-authority witness creates its
// required deliverable with the production engineering tool instead of a
// bespoke writer. Same re-export pattern as `createShellTool` above.
export {
	createDefaultTools,
	createEditorTool,
	createReadFilesTool,
	createShellTool,
} from "../../../../sdk/packages/core/src/extensions/tools/definitions"
// Real (dependency-light) edit-executor implementations, re-exported from the sdk source so
// the diff-edit coordinator and its tests exercise the actual content/parse semantics. These
// modules only pull in node:fs/node:path and the patch parser — not the heavy core runtime.
export {
	computePatchChanges,
	createApplyPatchExecutor,
	type PatchFileChange,
} from "../../../../sdk/packages/core/src/extensions/tools/executors/apply-patch"
export { PATCH_MARKERS, PatchActionType } from "../../../../sdk/packages/core/src/extensions/tools/executors/apply-patch-parser"
// Supervised-command primitive — re-exported from the real SDK so that
// production code paths (e.g. `command-job-manager.ts`) work correctly
// under vitest, where `@cline/core` is aliased to this stub file. The
// stub no longer overrides these: tests that need to mock process
// spawning must do so explicitly via `vi.mock("@/sdk/...")`.
export {
	formatShellProcessOutput,
	type SupervisableShellProcess,
	spawnSupervisableShellCommand,
} from "../../../../sdk/packages/core/src/extensions/tools/executors/bash"
// ACT-CLINEMM-COMMAND-PROCESS-OUTCOME-TRACE-BRIDGE01: the narrow bridge
// that carries the EXISTING command-execution authorities' terminal facts
// into the EXISTING centralized flight recorder. Re-exported from the real
// SDK source so the host executor's observation path is the production one
// under vitest.
export {
	type CommandProcessObservationFacts,
	type CommandProcessObservationIdentity,
	type FilesystemPermissionObservationFacts,
	reportCommandProcessObservation,
	reportFilesystemPermissionObservation,
} from "../../../../sdk/packages/core/src/extensions/tools/executors/command-process-observation"
export { createEditorExecutor } from "../../../../sdk/packages/core/src/extensions/tools/executors/editor"
// ACT-CLINEMM-HAA-03-04: the REAL read executor and the REAL source-revision
// assertion helpers, so the composed revision-authority host witness drives the
// production read producer / assertion identity instead of a local copy.
export { createFileReadExecutor } from "../../../../sdk/packages/core/src/extensions/tools/executors/file-read"
// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01: the authoritative
// filesystem-permission observation seam. Re-exported from the real SDK
// source so the host's capture path is the production one under vitest.
export {
	detectFilesystemPermissionErrors,
	FILESYSTEM_PERMISSION_EXCERPT_MAX_CHARS,
	FILESYSTEM_PERMISSION_MAX_OBSERVATIONS,
	FILESYSTEM_PERMISSION_MAX_RECEIPTS,
	FILESYSTEM_PERMISSION_MAX_RETAINED_IDENTITIES,
	FILESYSTEM_PERMISSION_MAX_SCANNED_LINES,
	type FilesystemPermissionAttribution,
	type FilesystemPermissionCoverage,
	type FilesystemPermissionEvidence,
	type FilesystemPermissionObservation,
	FilesystemPermissionObservationStore,
	type FilesystemPermissionScanResult,
	observationFromError,
	scanFilesystemPermissionErrors,
} from "../../../../sdk/packages/core/src/extensions/tools/executors/filesystem-permission-observation"
export {
	formatSourceRevision,
	sourceContentDigest,
	sourceSubjectDigest,
} from "../../../../sdk/packages/core/src/extensions/tools/executors/source-revision"
// ACT-CLINEMM-SEATBELT-ALL-WORKSPACE-REALPATH-AUTHORITY-CORRECTION02:
// structural input-shape probe needs `normalizeRunCommandsInput` from
// the REAL sdk source (deep relative import). The probe only calls the
// pure normalizer; it does not pull any other @cline/core surface into
// vitest scope.
export { normalizeRunCommandsInput } from "../../../../sdk/packages/core/src/extensions/tools/helpers"
export type { EditFileInput } from "../../../../sdk/packages/core/src/extensions/tools/schemas"
export type { ApplyPatchExecutor, EditorExecutor, ToolExecutors } from "../../../../sdk/packages/core/src/extensions/tools/types"
export {
	buildCommandExecutionPlan,
	type CommandDecision,
	type CommandDecisionKind,
	type CommandDecisionSource,
	type CommandHostAllowRule,
	type CommandHostAuthorization,
	type CommandHostMode,
	type CommandModelHint,
	type CommandModelHints,
	commandHostAuthorization,
	DEFAULT_COMMAND_HOST_ALLOW_RULES,
	type EvaluateCommandPolicyInput,
	type EvaluateCommandPolicyResult,
	type EvaluateCommandRiskInput,
	evaluateCommandPolicy,
	evaluateCommandRisk,
	findSafeRuleMatch,
	isMoreRestrictive,
	isOpaqueShellRendered,
	maxRestrictive,
	type NormalizationResult,
	type NormalizedCommand,
	type NormalizedCommands,
	type NormalizedFailure,
	OPAQUE_SHELL_TOKENS,
	parseCommandModelHints,
	type RiskDecision,
	renderNormalizedCommand,
} from "../../../../sdk/packages/core/src/runtime/command-policy"
// ACT-CLINEMM-COMMAND-RISK-CLASSIFICATION02-PARSER-HELPER-SHIPPING01:
// the trusted-internal V2 entry point. Re-exported from
// `command-risk-internal.ts` so the stub exposes the symbol for
// vitest alias resolution under
// `@cline/core/internal/command-risk-internal`.
export { evaluateCommandRiskWithParser } from "../../../../sdk/packages/core/src/runtime/command-policy/command-risk-internal"
// ACT-CLINEMM-SEATBELT-YOLO-APPROVAL-FRICTION-RECON01 (CORRECTION02):
// Expose `buildPathAuthorityEvidence` (and its types) for tests that need to
// compose the production-equivalent path-authority composition the SdkController
// uses at runtime (apps/vscode/src/sdk/SdkController.ts:1863). Without this
// export the vitest alias resolution under `@cline/core` returns undefined.
export {
	buildPathAuthorityEvidence,
	type WorkspacePathAuthorityEvidence,
	type WorkspacePathOperandEvidence,
} from "../../../../sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder"
// ACT-CLINEMM-EAC-07-C1-CONTINUATION-04 (C04): the REAL model-facing message
// codec. A provenance prompt-leakage claim must be established by the codec the
// provider prompt is actually built from, so witnesses consume it through the
// same alias production uses instead of reaching into SDK source paths.
export { messageToAgentMessages } from "../../../../sdk/packages/core/src/runtime/config/agent-message-codec"
// ACT-CLINEMM-EAC-07-C1-CONTINUATION-01: the durable completion-authority
// provenance reader. The restoration path consumes the persisted identity via
// this helper, so witnesses must exercise the real implementation.
export {
	// ACT-CLINEMM-EAC-07-C1-CONTINUATION-04 (C01): the session-level
	// modern-history discriminator builder. A mixed-history witness must
	// materialize the marker exactly as the host writer does, so the witness
	// consumes the REAL production builder rather than a hand-written object.
	buildCompletionProvenanceHistoryMessage,
	buildCompletionProvenanceMessage,
	completionProvenanceKey,
	readCompletionProvenance,
	readCompletionProvenanceHistory,
} from "../../../../sdk/packages/core/src/runtime/host/completion-authority-provenance"
export { LocalRuntimeHost } from "../../../../sdk/packages/core/src/runtime/host/local-runtime-host"
// Real rule selection re-exported from SDK source so standalone callers are
// tested against the same pipeline a session's system prompt uses.
export { loadRulesForSystemPromptFromRecords } from "../../../../sdk/packages/core/src/runtime/safety/rules"
export {
	SAFE_ENVIRONMENT_BASELINE,
	SECRET_BLOCKLIST,
} from "../../../../sdk/packages/core/src/runtime/sandbox/environment"
export { _resetBubblewrapReadinessCache } from "../../../../sdk/packages/core/src/runtime/sandbox/linux/bwrap-availability"
// ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01:
// Re-export the Linux Bubblewrap backend surface from the REAL SDK
// source so the apps/vscode suites can construct/observe the real
// backend (and the sql layer can resolve the `@cline/core` import).
export {
	BUBBLEWRAP_BACKEND_ID,
	BubblewrapSandboxBackendExperimental,
	BWRAP_PATH,
	createBubblewrapSandboxBackend,
	probeBubblewrapReadiness,
} from "../../../../sdk/packages/core/src/runtime/sandbox/linux/bwrap-backend"
export { buildBubblewrapPolicyArgs } from "../../../../sdk/packages/core/src/runtime/sandbox/linux/bwrap-policy"
// ACT-CLINEMM-SEATBELT-NETWORK-LIVE-DOWNSTREAM-RECON01:
// Re-export the Seatbelt singleton + substrate probe + diagnostic
// observer setter + accessor so the apps/vscode vitest suites (which
// alias `@cline/core` to this stub) can construct the REAL backend
// in tests. The SDK source IS the production code path; this is
// purely a resolution bridge.
export {
	getSeatbeltDiagnosticObserver,
	probeSeatbeltAvailability,
	SANDBOX_EXEC_PATH,
	SeatbeltSandboxBackendExperimental,
	setSeatbeltDiagnosticObserver,
} from "../../../../sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend"
export { noSandboxBackend } from "../../../../sdk/packages/core/src/runtime/sandbox/no-sandbox-backend"
export {
	getSandboxBackend,
	readExperimentalSandboxOptIn,
} from "../../../../sdk/packages/core/src/runtime/sandbox/sandbox-backend"
// ACT-CLINEMM-COMMAND-SANDBOX-PRODUCTION-OPTIN-INTEGRATION01:
// Re-export the sandbox abstraction surface from the real SDK so
// `command-job-manager.ts` (which imports these from `@cline/core`
// via the vitest alias) can wire up the experimental opt-in without
// the stub blocking production code paths. The real implementations
// live in the SDK and are exercised by the sdk-side test suites; the
// stub simply needs to make the symbols resolvable.
export {
	type CommandCapability,
	type CommandInvocation,
	type EnvironmentCapability,
	type EnvironmentSemantics,
	type SandboxBackend,
	type SandboxBackendDiagnosticObserver,
	type SandboxBackendOptIn,
	SandboxError,
	type SandboxMode,
	type SandboxNetwork,
	type SandboxPreparedInvocation,
} from "../../../../sdk/packages/core/src/runtime/sandbox/types"
// The durable `messages.json` serializer. The base `@cline/core` alias resolves
// to this stub, so the real production writer (the exact serializer
// `SessionManifestStore.persistSessionMessages` calls) must be re-exported here
// for witnesses that round-trip real persisted bytes instead of mocking them.
export { buildMessagesFilePayload } from "../../../../sdk/packages/core/src/services/session-data"
export { projectSessionMessagesForDisplay } from "../../../../sdk/packages/core/src/session/display-messages"
export { FileSessionService } from "../../../../sdk/packages/core/src/session/services/file-session-service"
// Real source-of-truth values re-exported so the extension is tested against the
// same session-source tag and core version the SDK stamps on a session's requests.
export { SessionSource } from "../../../../sdk/packages/core/src/types/common"
export { CORE_BUILD_VERSION } from "../../../../sdk/packages/core/src/version"

// Real file-read executor (dependency-light: node:fs/node:path + @cline/shared/storage)
// so the workspace read override and its tests exercise the actual read semantics.
// Only the readFile executor is provided; the heavy executors are not needed in tests.
export function createDefaultExecutors() {
	return { readFile: createFileReadExecutor() }
}

export interface SessionHistoryRecord {
	id: string
	metadata?: Record<string, unknown>
}

export interface CheckpointEntry {
	ref: string
	createdAt: number
	runCount: number
	kind?: "stash" | "commit"
}

export function readSessionCheckpointHistory(session: { metadata?: Record<string, unknown> } | undefined): CheckpointEntry[] {
	const checkpoint =
		session?.metadata?.checkpoint &&
		typeof session.metadata.checkpoint === "object" &&
		!Array.isArray(session.metadata.checkpoint)
			? (session.metadata.checkpoint as Record<string, unknown>)
			: undefined
	const history = Array.isArray(checkpoint?.history) ? checkpoint.history : []
	return history.flatMap((entry): CheckpointEntry[] => {
		if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
			return []
		}
		const record = entry as Record<string, unknown>
		const ref = typeof record.ref === "string" ? record.ref.trim() : ""
		const createdAt = Number(record.createdAt ?? 0)
		const runCount = Number(record.runCount ?? 0)
		if (!ref || !Number.isFinite(createdAt) || !Number.isInteger(runCount) || runCount < 1) {
			return []
		}
		const kind = record.kind === "stash" || record.kind === "commit" ? record.kind : undefined
		return [{ ref, createdAt, runCount, ...(kind ? { kind } : {}) }]
	})
}

export function createRestoredCheckpointMetadata(
	session: { metadata?: Record<string, unknown> } | undefined,
	runCount: number,
): { latest: CheckpointEntry; history: CheckpointEntry[] } | undefined {
	const history = readSessionCheckpointHistory(session).filter((entry) => entry.runCount <= runCount)
	const latest = history.at(-1)
	return latest ? { latest, history } : undefined
}

export function findCheckpointForRun(history: readonly CheckpointEntry[], runCount: number): CheckpointEntry | undefined {
	return history.reduce<CheckpointEntry | undefined>((best, entry) => {
		if (entry.runCount > runCount) {
			return best
		}
		if (!best || entry.runCount > best.runCount) {
			return entry
		}
		return best
	}, undefined)
}

export interface CheckpointContentDiff {
	filePath: string
	leftContent: string
	rightContent: string
}

export interface CheckpointWorkspaceCompareResult {
	checkpoint: CheckpointEntry
	cwd: string
	diffs: CheckpointContentDiff[]
}

export async function compareCheckpointToWorkspace(): Promise<CheckpointWorkspaceCompareResult> {
	throw new Error("compareCheckpointToWorkspace is not implemented in the Vitest @cline/core stub")
}

export type CoreSessionEvent = { type: string; payload?: unknown }

export type TelemetryProperties = Record<string, unknown>

export interface TelemetryMetadata {
	extension_version: string
	cline_type: string
	platform: string
	platform_version: string
	os_type: string
	os_version: string
	is_dev?: string
	core_spawn_ordinal?: number
	core_spawn_reason?: CoreSpawnReason
}

export interface ITelemetryService {
	setDistinctId(distinctId?: string): void
	setMetadata(metadata: Partial<TelemetryMetadata>): void
	updateMetadata(metadata: Partial<TelemetryMetadata>): void
	setCommonProperties(properties: TelemetryProperties): void
	updateCommonProperties(properties: TelemetryProperties): void
	isEnabled(): boolean
	capture(input: { event: string; properties?: TelemetryProperties }): void
	captureRequired(event: string, properties?: TelemetryProperties): void
	recordCounter(name: string, value: number, attributes?: TelemetryProperties, description?: string, required?: boolean): void
	recordHistogram(name: string, value: number, attributes?: TelemetryProperties, description?: string, required?: boolean): void
	recordGauge(
		name: string,
		value: number | null,
		attributes?: TelemetryProperties,
		description?: string,
		required?: boolean,
	): void
	flush(): Promise<void>
	dispose(): Promise<void>
}

export interface ConfiguredTelemetryHandle {
	readonly telemetry: ITelemetryService
	flush(): Promise<void>
	dispose(): Promise<void>
	emitProviderCreated?(): void
}

function createNoopTelemetry(): ITelemetryService {
	return {
		setDistinctId() {},
		setMetadata() {},
		updateMetadata() {},
		setCommonProperties() {},
		updateCommonProperties() {},
		isEnabled: () => false,
		capture() {},
		captureRequired() {},
		recordCounter() {},
		recordHistogram() {},
		recordGauge() {},
		flush: async () => {},
		dispose: async () => {},
	}
}

export function createClineTelemetryServiceConfig(config: Record<string, unknown> = {}) {
	return {
		enabled: false,
		metadata: {
			extension_version: "test",
			cline_type: "test",
			platform: "test",
			platform_version: "test",
			os_type: "test",
			os_version: "test",
		},
		...config,
	}
}

export function createConfiguredTelemetryHandle(): ConfiguredTelemetryHandle {
	const telemetry = createNoopTelemetry()
	return {
		telemetry,
		flush: async () => {},
		dispose: async () => {},
	}
}

interface ProviderSettingsState {
	providers: Record<string, Record<string, unknown>>
	lastUsedProvider?: string
}

// State is keyed by dataDir so that — like the real file-backed manager —
// two managers constructed for the same directory observe the same providers.
// (Tests isolate by using a unique dataDir per test.)
const providerSettingsStores = new Map<string, ProviderSettingsState>()

export class ProviderSettingsManager {
	private readonly filePath: string
	private readonly state: ProviderSettingsState

	constructor(options?: { filePath?: string; dataDir?: string }) {
		this.filePath = options?.filePath ?? options?.dataDir ?? "<default>"
		let store = providerSettingsStores.get(this.filePath)
		if (!store) {
			store = { providers: {} }
			providerSettingsStores.set(this.filePath, store)
		}
		this.state = store
	}

	getFilePath(): string {
		return this.filePath
	}

	read(): ProviderSettingsState {
		return { providers: { ...this.state.providers }, lastUsedProvider: this.state.lastUsedProvider }
	}

	getProviderSettings(providerId: string): Record<string, unknown> | undefined {
		return this.state.providers[providerId]
	}

	getLastUsedProviderSettings(): Record<string, unknown> | undefined {
		return this.state.lastUsedProvider ? this.state.providers[this.state.lastUsedProvider] : undefined
	}

	saveProviderSettings(settings: Record<string, unknown>, options?: { setLastUsed?: boolean }): ProviderSettingsState {
		const provider = settings.provider
		if (typeof provider !== "string") {
			throw new Error("provider is required")
		}
		this.state.providers[provider] = { ...settings }
		if (options?.setLastUsed !== false) {
			this.state.lastUsedProvider = provider
		}
		return this.read()
	}
}

const WORKOS_TOKEN_PREFIX = "workos:"

export function getProviderAuthStorageId(providerId: string): string | undefined {
	const normalized = providerId.trim().toLowerCase()
	if (normalized === "cline" || normalized === "cline-pass") {
		return "cline"
	}
	if (normalized === "oca" || normalized === "openai-codex") {
		return normalized
	}
	return undefined
}

function formatClineApiKey(accessToken: string): string {
	const token = accessToken.trim()
	return token.toLowerCase().startsWith(WORKOS_TOKEN_PREFIX) ? token : `${WORKOS_TOKEN_PREFIX}${token}`
}

export function getProviderAuthHandler(providerId: string) {
	const storageProviderId = getProviderAuthStorageId(providerId)
	if (!storageProviderId) {
		return undefined
	}
	return {
		providerId,
		storageProviderId,
		getApiKey(settings: Record<string, unknown> | undefined): string | undefined {
			const auth = settings?.auth as { accessToken?: string; apiKey?: string } | undefined
			const accessToken = auth?.accessToken?.trim()
			if (accessToken) {
				return storageProviderId === "cline" ? formatClineApiKey(accessToken) : accessToken
			}
			return (settings?.apiKey as string | undefined)?.trim() || auth?.apiKey?.trim() || undefined
		},
	}
}

export function resolveProviderApiKeyFromSettings(manager: ProviderSettingsManager, providerId: string): string | undefined {
	const handler = getProviderAuthHandler(providerId)
	const storageProviderId = handler?.storageProviderId ?? providerId
	const settings = manager.getProviderSettings(storageProviderId)
	return handler?.getApiKey(settings) ?? ((settings?.apiKey as string | undefined)?.trim() || undefined)
}

export interface ModelCatalogConfig {
	loadLatestOnInit?: boolean
	loadPrivateOnAuth?: boolean
	failOnError?: boolean
	cacheTtlMs?: number
}

function titleCaseFromId(id: string): string {
	return id
		.split(/[-_]/)
		.filter(Boolean)
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join(" ")
}

export async function listLocalProviders(
	manager: ProviderSettingsManager,
	options: { isClinePassEnabled?: boolean } = {},
): Promise<{ providers: Array<Record<string, unknown>>; settingsPath: string }> {
	const state = manager.read()
	const providers = Object.entries(MODEL_COLLECTIONS_BY_PROVIDER_ID)
		.map(([id, collection]) => {
			const settings = state.providers[id]?.settings as Record<string, unknown> | undefined
			const provider = collection.provider
			return {
				id,
				name: provider.name ?? titleCaseFromId(id),
				models: Object.keys(collection.models ?? {}).length,
				enabled: Boolean(settings),
				apiKey: settings?.apiKey,
				baseUrl: settings?.baseUrl ?? provider.baseUrl,
				defaultModelId: provider.defaultModelId,
				protocol: settings?.protocol ?? provider.protocol,
				client: settings?.client ?? provider.client,
				capabilities: provider.capabilities,
				authDescription: "This provider uses API keys for authentication.",
				baseUrlDescription: "The base endpoint to use for provider requests.",
			}
		})
		.filter((provider) => options.isClinePassEnabled === true || provider.id !== "cline-pass")
		.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))

	return { providers, settingsPath: manager.getFilePath() }
}

export async function resolveProviderConfig(
	providerId: string,
	_config?: ModelCatalogConfig,
	providerConfig?: { modelId?: string },
) {
	const knownModels = getGeneratedModelsForProvider(providerId)
	const requestedModelId = providerConfig?.modelId?.trim()
	const collection = MODEL_COLLECTIONS_BY_PROVIDER_ID[providerId]
	const manifestDefaultModelId = collection?.provider.defaultModelId
	const defaultModelId =
		manifestDefaultModelId && knownModels[manifestDefaultModelId]
			? manifestDefaultModelId
			: Object.keys(knownModels)[0] || Object.keys(collection?.models ?? {})[0]
	const modelId = requestedModelId && knownModels[requestedModelId] ? requestedModelId : defaultModelId
	return { modelId, knownModels }
}

export interface ClineRecommendedModel {
	id: string
	name: string
	description: string
	tags: string[]
}

export interface ClineRecommendedModelsData {
	recommended: ClineRecommendedModel[]
	free: ClineRecommendedModel[]
}

export const FALLBACK_CLINE_RECOMMENDED_MODELS: ClineRecommendedModelsData = {
	recommended: [
		{
			id: "anthropic/claude-sonnet-4.6",
			name: "Claude Sonnet 4.6",
			description: "Strong coding and agent performance",
			tags: ["NEW"],
		},
	],
	free: [
		{
			id: "z-ai/glm-5",
			name: "GLM 5",
			description: "Remote free",
			tags: [],
		},
	],
}

export async function fetchClineRecommendedModels(_options?: {
	baseUrl?: string
	fetchImpl?: typeof fetch
}): Promise<ClineRecommendedModelsData> {
	return { recommended: [], free: [] }
}

export function createOAuthClientCallbacks() {
	return {}
}

export async function getValidClineCredentials(): Promise<OAuthCredentials | undefined> {
	return undefined
}

export async function loginClineOAuth(): Promise<OAuthCredentials> {
	return {}
}

export async function loginOcaOAuth(): Promise<OAuthCredentials> {
	return {}
}

export async function loginOpenAICodex(): Promise<OAuthCredentials> {
	return {}
}

export type {
	SkillExposureCoverage,
	SkillExposureLimits,
	SkillExposureSnapshot,
	SkillExposureVersionRow,
	SkillInvocationObserver,
	SkillMaterialVersion,
} from "../../../../sdk/packages/core/src/extensions/config/skill-exposure-telemetry"
// ACT-CLINEMM-MPS-04-C3 (I3b):
// Re-export the REAL skill-exposure telemetry seam from live source so the
// focused extension witness (apps/vscode/src/sdk/__tests__/
// mps04c3-i3a-terminal-cut.test.ts) drives the production registry rather than
// the stub — same pattern as the other deep-relative re-exports above. Without
// it `new SkillExposureRegistry()` was `undefined` under the apps/vscode vitest
// `@cline/core` stub alias.
export {
	isSelectedOutcome,
	renderSkillExposureSection,
	SKILL_EXPOSURE_LIMITS,
	SKILL_EXPOSURE_SCHEMA_VERSION,
	SKILL_EXPOSURE_SECTION_HEADING,
	SkillExposureAccumulator,
	SkillExposureRegistry,
	sha256HexUtf8,
	skillVersionKey,
} from "../../../../sdk/packages/core/src/extensions/config/skill-exposure-telemetry"
// ACT-CLINEMM-TWL-MODEL-DEFAULTS-01 (W3): the REAL host execution-progress
// classifier, re-exported from the sdk source.
//
// `buildSessionConfig` installs `executionStagnationPolicy.classifyToolCall` for
// every ACT-mode session, so the stub alias must expose this symbol or EVERY
// `buildSessionConfig` suite fails with "createHostExecutionProgressClassifier is
// not a function" — which made the production config seam unqualifiable from
// vitest. Re-exporting the real implementation (the same pattern as the other
// trusted-internal aliases above) keeps the tested policy identical to production.
export { createHostExecutionProgressClassifier } from "../../../../sdk/packages/core/src/extensions/tools/execution-progress-classifier"
// ACT-CLINEMM-HAA-04-03-C3: the REAL content-free context-economics
// preparation-attribution capture, re-exported from the REAL SDK source (the
// same pattern as the trusted-internal aliases above) so the extension's
// activation seam and the incident-export reader resolve the SAME module
// instance under the base `@cline/core` stub alias.
export {
	clearPreparationAttribution,
	getPreparationAttributionRecords,
	getPreparationAttributionRetention,
	isPreparationAttributionCaptureArmed,
	observePreparationAttribution,
	// ACT-CLINEMM-HAA-04-03-C7: the REAL eligible-submission lineage observer,
	// re-exported from the REAL SDK source so the extension's dispatch
	// attribution sink and the incident-export reader resolve the SAME module
	// instance under the base `@cline/core` stub alias.
	observeSubmittedRequestLineage,
	readRetainedPreparationAttribution,
	setPreparationAttributionCaptureArmed,
} from "../../../../sdk/packages/core/src/observability/context-economics-preparation-capture"
// ACT-CLINEMM-HAA-04-03-C6-C1: the REAL C6-L1 scope-comparability decision and
// the narrow E3 gate, re-exported from the REAL SDK source (same pattern as the
// trusted-internal aliases above) so the translated-oracle correspondence suite
// resolves the SAME production module instance under the base `@cline/core`
// stub alias — never a re-implemented oracle.
export {
	classifyGatedRequestSeries,
	classifyScopeComparability,
	type LogicalIdentityRelation,
	type ObservedScopeFacts,
	type PredecessorPresence,
	type ScopeComparability,
} from "../../../../sdk/packages/core/src/observability/pck-cache-latency/context-economics-bridge"
// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
// Re-export the real DefaultRuntimeBuilder so the load-bearing integration
// test at apps/vscode/src/sdk/__tests__/seatbelt-yolo-completion-authority-integration01.red.test.ts
// can drive the production runtime seam (`new DefaultRuntimeBuilder().build({ config })`)
// from a vitest suite that runs against the @cline/core stub alias.
//
// The stub provides enough surface for the SDK adapter tests; this single
// re-export is the minimum additional surface to unlock the runtime
// registration assertions (submit_and_exit tool + completionPolicy.requireCompletionTool).
export { DefaultRuntimeBuilder } from "../../../../sdk/packages/core/src/runtime/orchestration/runtime-builder"
// ACT-CLINEMM-HAA-04-03-C3: the REAL `SessionRuntime`, re-exported from the REAL
// SDK source so the C3 composed witness drives the actual orchestration path
// under the base `@cline/core` stub alias (same pattern as DefaultRuntimeBuilder).
export { SessionRuntime } from "../../../../sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator"
// ACT-CLINEMM-EXTENSION-HOST-SESSION-LISTING-ALLOCATION-CAUSALITY01:
// Re-export the session-listing causal-diagnostic sink surface
// from the live source so the focused vitest suite
// (apps/vscode/src/sdk/__tests__/session-listing-allocation-causality01.slac01.test.ts)
// can drive the production wiring without bumping the @cline/core
// stub alias to a bundled version. Same pattern as the trusted-internal
// aliases above.
export {
	__resetActiveListSessionsCallerForTests,
	__resetSessionListingDiagnosticSinkForTests,
	consumeActiveListSessionsCaller,
	getSessionListingDiagnosticSink,
	peekActiveListSessionsCaller,
	runInListSessionsCallerContext,
	SessionListingCallerClass,
	type SessionListingCallerClassValue,
	type SessionListingDiagnosticSink,
	setSessionListingDiagnosticSink,
} from "../../../../sdk/packages/core/src/session/services/session-listing-diagnostic-sink"
export { isUserRunMessage, resolveMessageDisplayRole } from "../../../../sdk/packages/core/src/session/user-run-messages"
