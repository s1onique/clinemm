import type { ApiConfiguration } from "@shared/api"
import {
	ApiHandlerSettingsKeys,
	ExportedSecretKeys,
	type GlobalState,
	type GlobalStateAndSettings,
	type GlobalStateAndSettingsKey,
	isHostPrivateSecretKey,
	isSecretKey,
	isSettingsKey,
	type LocalState,
	type LocalStateKey,
	type RemoteConfigFields,
	type SecretKey,
	type Secrets,
	type Settings,
	type SettingsKey,
} from "@shared/storage/state-keys"
import type { StorageContext } from "@shared/storage/storage-context"
import { FSWatcher } from "chokidar"
import { initializeDistinctId } from "@/services/logging/distinctId"
import { Logger } from "@/shared/services/Logger"
import { INSTANCE_SECRET_NAME_PATTERN, type InstanceSecretName, parseInstanceSecretName } from "@/shared/storage/instance-secret"
import { AgentConfigLoader } from "../task/tools/subagent/AgentConfigLoader"
import { readTaskSettingsFromStorage, writeTaskSettingsToStorage } from "./disk"
import { STATE_MANAGER_NOT_INITIALIZED } from "./error-messages"
import { filterAllowedRemoteConfigFields } from "./remote-config/utils"
import { readGlobalStateFromStorage, readSecretsFromStorage, readWorkspaceStateFromStorage } from "./utils/state-helpers"
export interface PersistenceErrorEvent {
	error: Error
}

/**
 * In-memory state manager for fast state access.
 * Provides immediate reads/writes with async disk persistence.
 *
 * All persistent storage is backed by file-based stores via StorageContext.
 * This is shared across all platforms (VSCode, CLI, JetBrains).
 *
 * MULTI-INSTANCE BEHAVIOR:
 * StateManager reads from disk ONLY during initialize(). After that, all reads come from
 * the in-memory cache. Writes update both the cache and disk, but other running instances
 * won't see those changes because they don't re-read from disk.
 *
 * This means: If you have multiple VS Code windows open, each has its own StateManager
 * instance with its own cache. Changing a setting (like plan/act mode) in Window A writes
 * to disk, but Window B keeps using its cached value. Window B only sees the change after
 * restart (when it re-initializes from disk).
 *
 * This is intentional for performance (avoids constant disk reads) and provides natural
 * isolation between concurrent instances. Task-specific state is independent anyway since
 * each window typically runs different tasks.
 */
export class StateManager {
	private static instance: StateManager | null = null

	private globalStateCache: GlobalStateAndSettings = {} as GlobalStateAndSettings
	private taskStateCache: Partial<Settings> = {}
	private sessionOverrideCache: Partial<Settings> = {}
	private remoteConfigCache: Partial<RemoteConfigFields> = {} as RemoteConfigFields
	private secretsCache: Secrets = {} as Secrets
	private workspaceStateCache: LocalState = {} as LocalState
	// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R4:
	// Instance-scoped secret namespace. Keyed by `InstanceSecretName`
	// (always matches `^instance:.+$`); persisted to the same
	// secrets.json (mode 0o600, atomic-rename) under that prefix.
	// The closed `SECRETS_KEYS` union is intentionally NOT extended
	// -- this is the typed accessor pair called out by evidence 06a.
	private instanceSecretsCache: Map<InstanceSecretName, string | undefined> = new Map()

	/**
	 * File-backed storage context. All reads/writes to persistent state go through here.
	 * Do NOT access VSCode's ExtensionContext for storage — use this instead.
	 */
	private storage: StorageContext
	private isInitialized = false

	// Debounced persistence state
	private pendingGlobalState = new Set<GlobalStateAndSettingsKey>()
	private pendingTaskState = new Map<string, Set<SettingsKey>>()
	private pendingSecrets = new Set<SecretKey>()
	private pendingWorkspaceState = new Set<LocalStateKey>()
	private pendingInstanceSecrets = new Set<InstanceSecretName>()
	private persistenceTimeout: NodeJS.Timeout | null = null
	private readonly PERSISTENCE_DELAY_MS = 500
	private taskHistoryWatcher: FSWatcher | null = null

	// Callback for persistence errors
	onPersistenceError?: (event: PersistenceErrorEvent) => void

	// Callback to sync external state changes with the UI client
	onSyncExternalChange?: () => void | Promise<void>

	private constructor(storage: StorageContext) {
		this.storage = storage
	}

	/**
	 * Initialize the cache by loading data from the file-backed StorageContext.
	 */
	public static async initialize(storage: StorageContext): Promise<StateManager> {
		if (!StateManager.instance) {
			StateManager.instance = new StateManager(storage)
		}

		if (StateManager.instance.isInitialized) {
			throw new Error("StateManager has already been initialized.")
		}

		try {
			await initializeDistinctId(storage)

			// Load all extension state from file-backed stores
			const globalState = await readGlobalStateFromStorage(storage.globalState)
			const secrets = readSecretsFromStorage(storage.secrets)
			const workspaceState = readWorkspaceStateFromStorage(storage.workspaceState)

			// Populate the cache with all extension state and secrets fields
			// Use populate method to avoid triggering persistence during initialization
			StateManager.instance.populateCache(globalState, secrets, workspaceState)

			StateManager.instance.isInitialized = true

			// ACT-CLINEMM-FORK-AUTHORITY: the fork awaits the subagent config
			// loader during initialization so the dynamic tool-use names are
			// registered BEFORE any task can start. Upstream moved this to a
			// different lifecycle point; restoring it here keeps the fork's
			// subagent surface authoritative.
			await AgentConfigLoader.getInstance().ready()
		} catch (error) {
			Logger.error("[StateManager] Failed to initialize:", error)
			throw error
		}

		return StateManager.instance
	}

	public static get(): StateManager {
		if (!StateManager.instance) {
			throw new Error("StateManager has not been initialized")
		}
		return StateManager.instance
	}

	/**
	 * Register callbacks for state manager events
	 */
	public registerCallbacks(callbacks: {
		onPersistenceError?: (event: PersistenceErrorEvent) => void | Promise<void>
		onSyncExternalChange?: () => void | Promise<void>
	}): void {
		if (callbacks.onPersistenceError) {
			this.onPersistenceError = callbacks.onPersistenceError
		}
		if (callbacks.onSyncExternalChange) {
			this.onSyncExternalChange = callbacks.onSyncExternalChange
		}
	}

	/**
	 * Set method for global state keys - updates cache immediately and schedules debounced persistence
	 */
	setGlobalState<K extends keyof GlobalStateAndSettings>(key: K, value: GlobalStateAndSettings[K]): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		// Update cache immediately for instant access
		this.globalStateCache[key] = value

		// Add to pending persistence set and schedule debounced write
		this.pendingGlobalState.add(key)
		this.scheduleDebouncedPersistence()
	}

	/**
	 * Batch set method for global state keys - updates cache immediately and schedules debounced persistence
	 */
	setGlobalStateBatch(updates: Partial<GlobalStateAndSettings>): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		// Update cache in one go
		// Using object.assign to because typescript is not able to infer the type of the updates object when using Object.entries
		Object.assign(this.globalStateCache, updates)

		// Then track the keys for persistence
		Object.keys(updates).forEach((key) => {
			this.pendingGlobalState.add(key as GlobalStateAndSettingsKey)
		})

		// Schedule debounced persistence
		this.scheduleDebouncedPersistence()
	}

	private setRemoteConfigState(updates: Partial<GlobalStateAndSettings>): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		// Update cache in one go
		this.remoteConfigCache = {
			...this.remoteConfigCache,
			...filterAllowedRemoteConfigFields(updates),
		}
	}

	/**
	 * Set method for task settings keys - updates cache immediately and schedules debounced persistence
	 */
	setTaskSettings<K extends keyof Settings>(taskId: string, key: K, value: Settings[K]): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		// Update cache immediately for instant access
		this.taskStateCache[key] = value

		// Add to pending persistence set and schedule debounced write
		if (!this.pendingTaskState.has(taskId)) {
			this.pendingTaskState.set(taskId, new Set())
		}
		this.pendingTaskState.get(taskId)?.add(key)
		this.scheduleDebouncedPersistence()
	}

	/**
	 * Batch set method for task settings keys - updates cache immediately and schedules debounced persistence
	 */
	setTaskSettingsBatch(taskId: string, updates: Partial<Settings>): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		// Update cache in one go
		Object.assign(this.taskStateCache, updates)

		// Then track the keys for persistence
		if (!this.pendingTaskState.has(taskId)) {
			this.pendingTaskState.set(taskId, new Set())
		}
		Object.keys(updates).forEach((key) => {
			this.pendingTaskState.get(taskId)?.add(key as SettingsKey)
		})

		// Schedule debounced persistence
		this.scheduleDebouncedPersistence()
	}

	/**
	 * Load task settings from disk into cache
	 */
	async loadTaskSettings(taskId: string): Promise<void> {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		try {
			const taskSettings = await readTaskSettingsFromStorage(taskId)
			// Populate task cache with loaded settings
			Object.assign(this.taskStateCache, taskSettings)
		} catch (error) {
			// If reading fails, just use empty cache
			Logger.error("[StateManager] Failed to load task settings, defaulting to globally selected settings.", error)
		}
	}

	/**
	 * Clear task settings cache - ensures pending changes are persisted first
	 */
	async clearTaskSettings(): Promise<void> {
		// If there are pending task settings, persist them first
		if (this.pendingTaskState.size > 0) {
			try {
				// Persist pending task state immediately
				await this.persistTaskStateBatch(this.pendingTaskState)
				// Clear pending set after successful persistence
				this.pendingTaskState.clear()
			} catch (error) {
				Logger.error("[StateManager] Failed to persist task settings before clearing:", error)
			}
		}

		this.taskStateCache = {}
		this.pendingTaskState.clear()
	}

	/**
	 * Set method for secret keys - updates cache immediately and schedules debounced persistence
	 */
	setSecret<K extends keyof Secrets>(key: K, value: Secrets[K]): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		// Update cache immediately for instant access
		this.secretsCache[key] = value

		// Add to pending persistence set and schedule debounced write
		this.pendingSecrets.add(key)
		this.scheduleDebouncedPersistence()
	}

	/**
	 * Batch set method for secret keys - updates cache immediately and schedules debounced persistence
	 */
	setSecretsBatch(updates: Partial<Secrets>): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		// Update cache immediately for all keys
		Object.entries(updates).forEach(([key, value]) => {
			// Skip unchanged values as we don't want to trigger unnecessary
			// writes & incorrectly fire an onDidChange events.
			const current = this.secretsCache[key as keyof Secrets]
			if (current === value) {
				return
			}
			this.secretsCache[key as keyof Secrets] = value
			this.pendingSecrets.add(key as SecretKey)
		})

		// Schedule debounced persistence
		this.scheduleDebouncedPersistence()
	}

	/**
	 * ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R4
	 *
	 * Set an instance-scoped secret. Used by the DEFINE/UPDATE
	 * phase (instance creation / editing UI -- future §17 work).
	 * The APPLY path MUST NOT call this; see evidence 06a for the
	 * discriminator that motivates keeping the two phases distinct.
	 *
	 * The key MUST be a valid `InstanceSecretName` (matches
	 * `^instance:.+$`); invalid names throw `InstanceSecretError`
	 * and are never persisted.
	 */
	setInstanceSecret(name: InstanceSecretName, value: string | undefined): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}
		// Brand-check at runtime: the TypeScript brand is erased
		// at runtime, so callers MUST go through parseInstanceSecretName
		// (or the `nameFor` helper) to get a valid name.
		parseInstanceSecretName(name)

		if (value === undefined || value === "") {
			this.instanceSecretsCache.delete(name)
		} else {
			this.instanceSecretsCache.set(name, value)
		}
		this.pendingInstanceSecrets.add(name)
		this.scheduleDebouncedPersistence()
	}

	/**
	 * ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R4
	 *
	 * Read an instance-scoped secret. Used by the APPLY phase to
	 * resolve `Instance.credentialRef.name` to a physical secret
	 * value at instance-switch time. Returns `undefined` if the
	 * secret is missing -- callers MUST treat this as a hard error
	 * (the user must call `setInstanceSecret` first via the
	 * DEFINE/UPDATE path).
	 */
	getInstanceSecret(name: InstanceSecretName): string | undefined {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}
		parseInstanceSecretName(name) // brand check
		return this.instanceSecretsCache.get(name)
	}

	/**
	 * ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R4
	 *
	 * List the names of all instance-scoped secrets currently
	 * cached. Used by tests and diagnostics; production callers
	 * should prefer `getInstanceSecret`.
	 */
	listInstanceSecretNames(): readonly InstanceSecretName[] {
		return Array.from(this.instanceSecretsCache.keys())
	}

	/**
	 * Set method for workspace state keys - updates cache immediately and schedules debounced persistence
	 */
	setWorkspaceState<K extends keyof LocalState>(key: K, value: LocalState[K]): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		// Update cache immediately for instant access
		this.workspaceStateCache[key] = value

		// Add to pending persistence set and schedule debounced write
		this.pendingWorkspaceState.add(key)
		this.scheduleDebouncedPersistence()
	}

	/**
	 * Batch set method for workspace state keys - updates cache immediately and schedules debounced persistence
	 */
	setWorkspaceStateBatch(updates: Partial<LocalState>): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		// Update cache immediately for all keys
		Object.entries(updates).forEach(([key, value]) => {
			this.workspaceStateCache[key as keyof LocalState] = value
			this.pendingWorkspaceState.add(key as LocalStateKey)
		})

		// Schedule debounced persistence
		this.scheduleDebouncedPersistence()
	}

	/**
	 * Set a session-scoped override for a settings key.
	 * Session overrides are in-memory only and are NEVER persisted to disk.
	 * They take precedence after remote config but before task-specific and global settings.
	 *
	 * Use this for CLI flags like --yolo that should apply for the current
	 * process lifetime only, without modifying the user's saved settings.
	 */
	setSessionOverride<K extends keyof Settings>(key: K, value: Settings[K]): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}
		this.sessionOverrideCache[key] = value
	}

	/**
	 * Set method for remote config field - updates cache immediately (no persistence)
	 * Remote config is read-only from the extension's perspective and only stored in memory
	 */
	setRemoteConfigField<K extends keyof RemoteConfigFields>(key: K, value: RemoteConfigFields[K]): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		// Update cache immediately for instant access (no persistence needed)
		this.remoteConfigCache[key] = value
	}

	/**
	 * Get method for remote config settings - returns cache immediately (no persistence)
	 * Remote config is read-only from the extension's perspective and only stored in memory
	 */
	getRemoteConfigSettings(): Partial<RemoteConfigFields> {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		return this.remoteConfigCache
	}

	/**
	 * Clear remote config cache
	 * Used when switching organizations or when remote config is no longer applicable
	 */
	clearRemoteConfig(): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		this.remoteConfigCache = {} as GlobalStateAndSettings
	}

	/**
	 * Atomically replace the entire remote config cache.
	 * Use this instead of clearRemoteConfig() + setRemoteConfigField() loops
	 * to avoid a window where the cache is empty and concurrent readers get stale data.
	 */
	replaceRemoteConfig(newCache: Partial<RemoteConfigFields>): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		this.remoteConfigCache = { ...newCache }
	}

	/**
	 * Convenience method for getting API configuration
	 * Ensures cache is initialized if not already done
	 */
	getApiConfiguration(): ApiConfiguration {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		// Construct API configuration from cached component keys
		return this.constructApiConfigurationFromCache()
	}

	/**
	 * Convenience method for setting API configuration
	 * Automatically categorizes keys based on STATE_DEFINITION and SecretKeys
	 *
	 * ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01-CORRECTION02
	 * (`HALT_ADJUDICATION_SECRET_WEBVIEW_EXPOSURE`): the `apiConfiguration`
	 * object originates in the WEBVIEW (it arrives through
	 * `updateSettings`), so this is a WRITE boundary from an untrusted
	 * execution context.
	 *
	 * HOST-PRIVATE keys are refused here. Without this, a webview-supplied
	 * `apiConfiguration` could OVERWRITE the host's per-session evidence
	 * secret — destroying the session's evidence identity, and letting the
	 * webview choose a value it would later observe. Exclusion at the READ
	 * boundary alone is not sufficient: the write must be closed too.
	 */
	setApiConfiguration(apiConfiguration: ApiConfiguration): void {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}

		// Automatically categorize the API configuration keys
		const { settingsUpdates, secretsUpdates } = Object.entries(apiConfiguration).reduce(
			(acc, [key, value]) => {
				if (key === undefined || value === undefined) {
					return acc // Skip undefined values
				}

				if (isSecretKey(key)) {
					// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01-CORRECTION02:
					// A host-private record is NEVER writable from the webview.
					// The trusted host owns it exclusively.
					if (isHostPrivateSecretKey(key)) {
						return acc
					}
					// This is a secret key
					acc.secretsUpdates[key as keyof Secrets] = value as any
				} else if (isSettingsKey(key)) {
					// This is a settings key
					acc.settingsUpdates[key as keyof Settings] = value as any
				}

				return acc
			},
			{ settingsUpdates: {} as Partial<Settings>, secretsUpdates: {} as Partial<Secrets> },
		)

		// Batch update settings (stored in global state)
		if (Object.keys(settingsUpdates).length > 0) {
			this.setRemoteConfigState(settingsUpdates)
			this.setGlobalStateBatch(settingsUpdates)
		}

		// Batch update secrets
		if (Object.keys(secretsUpdates).length > 0) {
			this.setSecretsBatch(secretsUpdates)
		}
	}

	/**
	 * Get method for global settings keys - reads from in-memory cache
	 * Precedence: remote config > session override > task settings > global settings
	 */
	getGlobalSettingsKey<K extends keyof Settings>(key: K): Settings[K] {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}
		if (this.remoteConfigCache[key] !== undefined) {
			return this.remoteConfigCache[key] as Settings[K]
		}
		if (this.sessionOverrideCache[key] !== undefined) {
			return this.sessionOverrideCache[key] as Settings[K]
		}
		if (this.taskStateCache[key] !== undefined) {
			return this.taskStateCache[key]
		}
		return this.globalStateCache[key]
	}

	/**
	 * Get method for global state keys - reads from in-memory cache
	 */
	getGlobalStateKey<K extends keyof GlobalState>(key: K): GlobalState[K] {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}
		if (this.remoteConfigCache[key] !== undefined) {
			return this.remoteConfigCache[key] as GlobalState[K]
		}
		return this.globalStateCache[key]
	}

	/**
	 * Get method for secret keys - reads from in-memory cache
	 */
	getSecretKey<K extends keyof Secrets>(key: K): Secrets[K] {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}
		return this.secretsCache[key]
	}

	/**
	 * Get method for workspace state keys - reads from in-memory cache
	 */
	getWorkspaceStateKey<K extends keyof LocalState>(key: K): LocalState[K] {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}
		return this.workspaceStateCache[key]
	}

	/**
	 * ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01-CORRECTION03:
	 * Returns the resolved data directory (e.g. `~/.cline/data`) backing
	 * this instance's `StorageContext`. The consumer pipeline uses this
	 * to construct the absolute path of `globalState.json` for the
	 * cross-instance fresh-read.
	 *
	 * Resolution rules (CLINE_DATA_DIR > CLINE_DIR + "/data" >
	 * ~/.cline/data) match the writer side exactly (see
	 * `createStorageContext` + `resolveDataDirFromEnv`), so all
	 * Codium / VS Code instances share the same backing file (ENG-2332).
	 */
	public getStorageDataDir(): string {
		return this.storage.dataDir
	}

	/**
	 * Reinitialize the state manager by clearing all state and reloading from disk
	 * Used for error recovery when write operations fail
	 */
	async reInitialize(currentTaskId?: string): Promise<void> {
		if (this.persistenceTimeout) {
			await this.persistPendingState()
		}
		// Clear all cached data and pending state
		this.dispose()

		// Reinitialize from the same storage context
		await StateManager.initialize(this.storage)

		// If there's an active task, reload its settings
		if (currentTaskId) {
			await this.loadTaskSettings(currentTaskId)
		}
	}

	/**
	 * Dispose of the state manager
	 */
	private dispose(): void {
		if (this.persistenceTimeout) {
			clearTimeout(this.persistenceTimeout)
			this.persistenceTimeout = null
		}
		// Close file watcher if active
		if (this.taskHistoryWatcher) {
			this.taskHistoryWatcher.close()
			this.taskHistoryWatcher = null
		}

		this.pendingGlobalState.clear()
		this.pendingSecrets.clear()
		this.pendingWorkspaceState.clear()
		this.pendingTaskState.clear()

		this.globalStateCache = {} as GlobalStateAndSettings
		this.secretsCache = {} as Secrets
		this.workspaceStateCache = {} as LocalState
		this.taskStateCache = {}
		this.remoteConfigCache = {} as GlobalStateAndSettings
		this.sessionOverrideCache = {}

		this.isInitialized = false
	}

	/**
	 * Private method to persist all pending state changes
	 * Returns early if nothing is pending
	 */
	private async persistPendingState(): Promise<void> {
		// Early return if nothing to persist
		if (
			this.pendingGlobalState.size === 0 &&
			this.pendingSecrets.size === 0 &&
			this.pendingWorkspaceState.size === 0 &&
			this.pendingTaskState.size === 0 &&
			this.pendingInstanceSecrets.size === 0
		) {
			return
		}

		// Execute all persistence operations in parallel
		await Promise.all([
			this.persistGlobalStateBatch(this.pendingGlobalState),
			this.persistSecretsBatch(this.pendingSecrets),
			this.persistWorkspaceStateBatch(this.pendingWorkspaceState),
			this.persistTaskStateBatch(this.pendingTaskState),
			this.persistInstanceSecretsBatch(this.pendingInstanceSecrets),
		])

		// Clear pending sets after successful persistence
		this.pendingGlobalState.clear()
		this.pendingSecrets.clear()
		this.pendingWorkspaceState.clear()
		this.pendingTaskState.clear()
		this.pendingInstanceSecrets.clear()
	}

	/**
	 * Flush all pending state changes immediately to disk
	 * Bypasses the debounced persistence and forces immediate writes
	 */
	public async flushPendingState(): Promise<void> {
		// Cancel any pending timeout
		if (this.persistenceTimeout) {
			clearTimeout(this.persistenceTimeout)
			this.persistenceTimeout = null
		}

		// Execute persistence immediately
		await this.persistPendingState()
	}

	/**
	 * Schedule debounced persistence - simple timeout-based persistence
	 */
	private scheduleDebouncedPersistence(): void {
		// Clear existing timeout if one is pending
		if (this.persistenceTimeout) {
			clearTimeout(this.persistenceTimeout)
		}

		// Schedule a new timeout to persist pending changes
		this.persistenceTimeout = setTimeout(async () => {
			try {
				await this.persistPendingState()
				this.persistenceTimeout = null
			} catch (error) {
				Logger.error("[StateManager] Failed to persist pending changes:", error)
				this.persistenceTimeout = null

				// Call persistence error callback for error recovery
				this.onPersistenceError?.({ error: error })
			}
		}, this.PERSISTENCE_DELAY_MS)
	}

	/**
	 * Persist global state keys to the file-backed store.
	 * Uses setBatch for efficiency (single disk write).
	 */
	private async persistGlobalStateBatch(keys: Set<GlobalStateAndSettingsKey>): Promise<void> {
		// Separate taskHistory (goes to its own file) from regular global state
		const regularEntries: Record<string, any> = {}

		for (const key of keys) {
			if (key === "taskHistory") {
			} else {
				regularEntries[key] = this.globalStateCache[key]
			}
		}

		// Batch write all regular keys in a single disk operation.
		// ACT-CLINEMM-ALM-02-C1 (W1): AWAIT the backing write. The incumbent
		// call discarded the returned thenable, so `flushPendingState()`
		// resolved BEFORE an asynchronous backing write committed and a
		// rejection became an unhandled rejection instead of a failed flush.
		// Awaiting the thenable is behaviour-identical for the synchronous
		// ClineFileStorage (the write already completed synchronously inside
		// `setBatch`) and makes the flush boundary a real durability boundary.
		//
		// ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1 (R2):
		// the publication boundary can now FAIL (a rejected backing write is
		// the P0-02 defect meaning "not durable", not success). On failure the
		// in-memory cache must be reconciled to the AUTHORITATIVE durable
		// document for exactly the keys we tried to publish, and those keys
		// must leave the pending set — otherwise the failed intent would sit in
		// the cache and be replayed by the next unrelated flush (or by the
		// debounce timer), turning a failed enable into a later unintended
		// grant, or a failed disable into a false claim of revocation.
		if (Object.keys(regularEntries).length > 0) {
			try {
				await this.storage.globalStateBackingStore.setBatch(regularEntries)
			} catch (error) {
				this.reconcileGlobalStateAfterFailedPublication(keys)
				throw error
			}
		}
	}

	/**
	 * ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C1 (R2)
	 *
	 * Reconcile the cache to the AUTHORITATIVE durable value for the global
	 * keys whose publication just failed, and drop them from the pending set so
	 * no later flush can replay the failed intent.
	 *
	 * The authoritative value is the freshly-read durable document, NOT the
	 * stale instance cache and NOT the desired value: a failed enable must not
	 * leave `true` in the cache, and a failed disable must not claim the old
	 * `true` was revoked. When the durable document is unreadable the durable
	 * state is genuinely UNKNOWN — the cache value is then dropped rather than
	 * invented, and the caller still receives the publication failure.
	 */
	private reconcileGlobalStateAfterFailedPublication(attemptedKeys: Set<GlobalStateAndSettingsKey>): void {
		const authoritative = this.storage.globalStateBackingStore.readAuthoritativeDocument()
		for (const key of attemptedKeys) {
			// The failed intent must never stay pending: a later unrelated flush
			// (or the debounce) would otherwise re-publish it.
			this.pendingGlobalState.delete(key)
			if (!authoritative.ok) {
				// Durable state unknown — do not present the desired value as
				// committed. Drop the key from the cache so consumers see it as
				// absent/unconfirmed rather than as the failed intent.
				if (key in this.globalStateCache) {
					delete (this.globalStateCache as Record<string, unknown>)[key as string]
				}
				continue
			}
			const durableValue = (authoritative.document as Record<string, unknown>)[key as string]
			if (durableValue === undefined) {
				if (key in this.globalStateCache) {
					delete (this.globalStateCache as Record<string, unknown>)[key as string]
				}
			} else {
				;(this.globalStateCache as Record<string, unknown>)[key as string] = durableValue
			}
		}
	}

	/**
	 * Private method to batch persist task state keys with a single write operation
	 */
	private async persistTaskStateBatch(pendingTaskStates: Map<string, Set<SettingsKey>>): Promise<void> {
		if (pendingTaskStates.size === 0) {
			return
		}
		// Persist each task's settings
		await Promise.all(
			Array.from(pendingTaskStates.entries()).map(([taskId, keys]) => {
				if (keys.size === 0) {
					return Promise.resolve()
				}
				const settingsToWrite: Record<string, any> = {}
				for (const key of keys) {
					const value = this.taskStateCache[key]
					if (value !== undefined) {
						settingsToWrite[key] = value
					}
				}
				return writeTaskSettingsToStorage(taskId, settingsToWrite)
			}),
		)
	}

	/**
	 * Persist secrets to the file-backed store.
	 * Uses setBatch for efficiency (single disk write).
	 */
	private async persistSecretsBatch(keys: Set<SecretKey>): Promise<void> {
		const entries: Record<string, string | undefined> = {}
		for (const key of keys) {
			const value = this.secretsCache[key]
			entries[key] = value || undefined // Convert empty strings to undefined (delete)
		}
		this.storage.secrets.setBatch(entries)
	}

	/**
	 * ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R4
	 *
	 * Persist instance-scoped secrets to the file-backed store.
	 * Reuses the same `setBatch` write path as `persistSecretsBatch`
	 * so the secrets.json file gets a single atomic-rename write
	 * combining legacy + instance keys. The mode 0o600 file
	 * permission is inherited from the existing storage context.
	 */
	private async persistInstanceSecretsBatch(keys: Set<InstanceSecretName>): Promise<void> {
		if (keys.size === 0) return
		const entries: Record<string, string | undefined> = {}
		for (const key of keys) {
			const value = this.instanceSecretsCache.get(key)
			entries[key] = value || undefined
		}
		this.storage.secrets.setBatch(entries)
	}

	/**
	 * Persist workspace state to the file-backed store.
	 * Uses setBatch for efficiency (single disk write).
	 */
	private async persistWorkspaceStateBatch(keys: Set<LocalStateKey>): Promise<void> {
		const entries: Record<string, any> = {}
		for (const key of keys) {
			entries[key] = this.workspaceStateCache[key]
		}
		this.storage.workspaceState.setBatch(entries)
	}

	/**
	 * Private method to populate cache with all extension state without triggering persistence
	 * Used during initialization
	 */
	private populateCache(globalState: GlobalState, secrets: Secrets, workspaceState: LocalState): void {
		Object.assign(this.globalStateCache, globalState)
		Object.assign(this.secretsCache, secrets)
		Object.assign(this.workspaceStateCache, workspaceState)
		// ACT-CLINEMM-PROVIDER-INSTANCE-IDENTITY-IMPLEMENTATION01 / R4:
		// Sweep secrets.json for keys matching the "instance:" prefix
		// and seed the typed instance-secrets cache. Keys that don't
		// parse as InstanceSecretName are silently ignored -- this
		// keeps the cache clean if a future migration introduces a
		// new prefix and we still have legacy entries.
		const keys = this.storage.secrets.keys()
		for (const key of keys) {
			if (INSTANCE_SECRET_NAME_PATTERN.test(key)) {
				const value = this.storage.secrets.get(key)
				this.instanceSecretsCache.set(key as InstanceSecretName, value)
			}
		}
	}

	/**
	 * Helper to get a setting value with override support
	 * Precedence: remote config > session override > task settings > global settings
	 */
	private getSettingWithOverride<K extends keyof Settings>(key: K): Settings[K] {
		const remoteValue = this.remoteConfigCache[key]
		if (remoteValue !== undefined) {
			return remoteValue
		}
		if (this.sessionOverrideCache[key] !== undefined) {
			return this.sessionOverrideCache[key]
		}
		const taskValue = this.taskStateCache[key]
		if (taskValue !== undefined) {
			return taskValue
		}
		return this.globalStateCache[key]
	}

	/**
	 * Helper to get a secret value
	 */
	private getSecret<K extends keyof Secrets>(key: K): Secrets[K] {
		return this.secretsCache[key]
	}

	/**
	 * Construct API configuration from cached component keys
	 *
	 * ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01-CORRECTION02
	 * (`HALT_ADJUDICATION_SECRET_WEBVIEW_EXPOSURE`): this object is published
	 * to the WEBVIEW by `getStateToPostToWebview()` and serialized by
	 * `getLatestState()`. The webview is a SEPARATE EXECUTION CONTEXT, so a
	 * value included here is no longer host-private.
	 *
	 * The enumeration is therefore the CLOSED export list (`ExportedSecretKeys`)
	 * rather than every stored secret (`SecretKeys`): host-private records —
	 * the per-session adjudication evidence secret and the per-session
	 * authorized vocabulary — are excluded here and remain fully readable by
	 * the trusted host through `getSecretKey()`.
	 */
	private constructApiConfigurationFromCache(): ApiConfiguration {
		// Build secrets object — EXPORT-SAFE KEYS ONLY.
		const secrets = Object.fromEntries(ExportedSecretKeys.map((key) => [key, this.getSecret(key)])) as Secrets

		// Preserve legacy fallback behavior for LiteLLM API key:
		// if a remoteLiteLlmApiKey is set (via remote config), it should
		// take precedence over the local liteLlmApiKey.
		const remoteLiteLlmApiKey = this.secretsCache.remoteLiteLlmApiKey
		if (remoteLiteLlmApiKey !== undefined && remoteLiteLlmApiKey !== null && remoteLiteLlmApiKey !== "") {
			secrets.liteLlmApiKey = remoteLiteLlmApiKey
		}

		// Build API handler settings object with task override support
		const settings = Object.fromEntries(ApiHandlerSettingsKeys.map((key) => [key, this.getSettingWithOverride(key)]))

		return {
			...secrets,
			...settings,
		} satisfies ApiConfiguration
	}

	/**
	 * Get all global state entries (for debugging/inspection)
	 */
	public getAllGlobalStateEntries(): Record<string, unknown> {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}
		return { ...this.globalStateCache }
	}

	/**
	 * Get all workspace state entries (for debugging/inspection)
	 */
	public getAllWorkspaceStateEntries(): Record<string, unknown> {
		if (!this.isInitialized) {
			throw new Error(STATE_MANAGER_NOT_INITIALIZED)
		}
		return { ...this.workspaceStateCache }
	}
}
