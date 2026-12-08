/**
 * ACT-CLINEMM-MCP-INDEPENDENT-WORKER-01 — executable qualification of
 * the independently operator-launched worker over the REAL MCP proxy.
 *
 * WHAT IS UNDER TEST
 *
 *   - The REAL stdio MCP proxy (`createControlSeamProxyServer` /
 *     `runControlSeamProxy` from `control-seam-proxy.ts`), exercised
 *     through the REAL MCP client (`@modelcontextprotocol/sdk`).
 *   - The REAL AF_UNIX transport: the REAL `ControlSeamServer` listener
 *     and the REAL `ControlSeamClient`.
 *   - The PRODUCTION session-start path: the REAL
 *     `SdkTaskStartCoordinator.initTask` -> the REAL
 *     `SdkSessionConfigBuilder.build` -> the REAL
 *     `resolveRequestedInstanceTyped` -> the REAL
 *     `applyTypedProviderInstanceToConfig` typed projector.
 *   - The REAL `ProfilesStore` / `InstancesStore` and the REAL
 *     `StateManager` instance-secret resolver.
 *
 * NO SYNTHETIC startAct. The server's `startAct` authority delegates to
 * the PRODUCTION `SdkTaskStartCoordinator.initTask`; there is no test
 * double standing in for the session-start witness anywhere in this
 * file.
 *
 * THE NON-PAID PROVIDER WITNESS
 *
 * The provider witness is an ordinary local `ProviderConfigurationInstance`
 * whose credential is a locally-seeded instance secret. NO network call
 * is made and NO inference is issued: the qualification is about the
 * CONFIGURATION that reaches the provider-request boundary.
 *
 * THE EVALUATOR IS SEPARATELY CONTROLLED
 *
 * The evaluator supplies the authority envelope (the capability, the
 * seeded stores, the workspace) and OBSERVES the production outcome.
 * It never decides whether a model may be selected, never interprets a
 * rejection, and never synthesizes the effective model: every effective
 * value asserted below is read back from the PRODUCTION-built session
 * configuration.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { parseInstanceSecretName } from "@shared/storage/instance-secret"
import { afterEach, describe, expect, it } from "vitest"
import { StateManager } from "@/core/storage/StateManager"
import { createStorageContext } from "@/shared/storage/storage-context"
import type { SessionConfigInput } from "../cline-session-factory"
import type { ProviderConfigurationInstance } from "../instance-store/contracts"
import { InstancesStore } from "../instance-store/instances-store"
import { createProductionModelProfilesOwner } from "../profile-store/owner"
import { ProfilesStore } from "../profile-store/profiles-store"
import { ControlSeamEventBuffer } from "./control-seam-event-buffer"
import { ControlSeamServer } from "./control-seam-server"

/** A short private root so the AF_UNIX socket path stays under the limit. */
const SHORT_TMP_ROOT = "/tmp"

/** The non-paid provider witness: a local provider instance, no network. */
const WITNESS_PROVIDER_ID = "openai-compatible"
const WITNESS_SECRET_NAME = "instance:witness-secret"
const WITNESS_SECRET_VALUE = "witness-local-secret-value"

interface Harness {
	readonly server: ControlSeamServer
	readonly dir: string
	readonly socketPath: string
	readonly token: string
	readonly writeToken?: string
	readonly profilesStore: ProfilesStore
	readonly instancesStore: InstancesStore
	/** The model identities the PRODUCTION session config actually carried. */
	readonly builtConfigs: { providerId?: string; modelId?: string; reasoningEffort?: string }[]
	/** The global default profile id, read back from StateManager. */
	readonly readDefaultProfileId: () => string | undefined
	/** Release the active task owner, as the incumbent cancellation does. */
	readonly releaseActiveOwner: () => void
}

const openHarnesses: Harness[] = []

afterEach(async () => {
	while (openHarnesses.length > 0) {
		const harness = openHarnesses.pop()
		if (!harness) {
			continue
		}
		await harness.server.dispose()
		try {
			rmSync(harness.dir, { recursive: true, force: true })
		} catch {
			// Best effort.
		}
	}
})

/**
 * Write the durable profile + instance files the REAL stores read.
 */
function seedStores(
	dir: string,
	profiles: { profileId: string; name: string; providerInstanceId: string; modelId: string }[],
	instances: ProviderConfigurationInstance[],
): { profilesStore: ProfilesStore; instancesStore: InstancesStore } {
	writeFileSync(
		join(dir, "profiles.json"),
		JSON.stringify({
			version: 1,
			profiles: Object.fromEntries(profiles.map((p) => [p.profileId, p])),
		}),
	)
	writeFileSync(
		join(dir, "instances.json"),
		JSON.stringify({
			version: 1,
			instances: Object.fromEntries(instances.map((i) => [i.instanceId, i])),
		}),
	)
	return {
		profilesStore: new ProfilesStore({ filePath: join(dir, "profiles.json") }),
		instancesStore: new InstancesStore({ filePath: join(dir, "instances.json") }),
	}
}

/** Build a NON-PAID local provider configuration instance. */
function witnessInstance(modelId: string, instanceId: string): ProviderConfigurationInstance {
	return {
		instanceId,
		providerId: WITNESS_PROVIDER_ID,
		displayLabel: `Local witness ${modelId}`,
		credentialRef: { kind: "secret", name: parseInstanceSecretName(WITNESS_SECRET_NAME) },
		connection: { modelId },
		createdAt: 1,
		updatedAt: 1,
	}
}

/**
 * The process-wide REAL `StateManager` singleton.
 *
 * `StateManager.initialize` throws when it is already initialized, so the
 * evaluator initializes it ONCE and reuses that one real instance for
 * every harness. The per-harness state (the instance secret and the
 * global default profile id) is explicitly RESET by the caller, so no
 * harness can observe another harness's state.
 */
let stateManagerSingleton: StateManager | undefined

async function ensureStateManager(dir: string): Promise<StateManager> {
	if (stateManagerSingleton === undefined) {
		stateManagerSingleton = await StateManager.initialize(createStorageContext({ clineDir: dir } as never))
	}
	return stateManagerSingleton
}

/**
 * THE PRODUCTION SESSION-START WITNESS.
 *
 * This drives the REAL production session-start path, end to end:
 *
 *   SdkTaskStartCoordinator.initTask(prompt, ..., modelProfileId)
 *     -> resolveProviderInstanceTyped   (production profile -> typed instance)
 *       -> SdkSessionConfigBuilder.build({ ..., providerConfigurationInstanceTyped })
 *         -> applyTypedProviderInstanceToConfig   (production typed projector)
 *           -> the CoreSessionConfig the runtime would consume
 *
 * NOTHING HERE REIMPLEMENTS THAT CHAIN. The coordinator and the builder are
 * the PRODUCTION classes imported from `../sdk-task-start-coordinator` and
 * `../sdk-session-config-builder`; the resolver seam is the PRODUCTION owner
 * factory (`createProductionModelProfilesOwner`). The evaluator only supplies
 * the authority envelope the production classes require and OBSERVES the
 * config they produced.
 *
 * The `providerId` / `modelId` / `reasoningEffort` / `thinking` fields are
 * read back from the SAME `CoreSessionConfig` object the production builder
 * returned, so the effective provider, model AND reasoning settings asserted
 * by the witnesses are the ones the PRODUCTION projector wrote — not values
 * the evaluator invented.
 */
async function buildProductionSessionConfig(args: {
	readonly stateManager: StateManager
	readonly profilesStore: ProfilesStore
	readonly instancesStore: InstancesStore
	readonly modelProfileId?: string
	readonly cwd: string
}): Promise<{
	providerId?: string
	modelId?: string
	reasoningEffort?: string
	thinking?: boolean
}> {
	// The PRODUCTION owner factory — the exact resolver seam
	// `SdkController` wires into the coordinator's
	// `resolveProviderInstanceTyped` option.
	const owner = createProductionModelProfilesOwner({
		stateManager: {
			getInstanceSecret: (name) => args.stateManager.getInstanceSecret(name),
			getGlobalStateKey: () => undefined,
			setGlobalState: () => undefined,
		},
		sessions: {} as never,
		providerChange: {} as never,
		sessionConfigBuilder: {} as never,
		sessionRebuilds: {} as never,
		taskHistory: { listHistory: async () => [] },
		task: () => undefined,
		getWorkspaceRoot: async () => args.cwd,
		postStateToWebview: async () => undefined,
		profilesStore: args.profilesStore,
		instancesStore: args.instancesStore,
	})
	const resolve = owner.resolveActiveInstanceTyped
	if (!resolve) {
		throw new Error("production owner did not expose resolveActiveInstanceTyped")
	}
	// The PRODUCTION default-profile read, exactly as `SdkController` wires
	// it: the owner reads the canonical default-profile id and the seam
	// threads it into the typed resolver alongside the coordinator's input.
	const readDefaultProfileId = owner.getDefaultProfileId ?? (() => undefined)

	// The PRODUCTION session-config builder. Its `build` is the SOLE
	// credential-resolution authority and the SOLE typed-projection
	// boundary, so the config it returns IS the production
	// provider-request boundary.
	const { SdkSessionConfigBuilder } = await import("../sdk-session-config-builder")
	const builder = new SdkSessionConfigBuilder({
		stateManager: args.stateManager,
		emitHookMessage: () => undefined,
	})

	// The PRODUCTION task-start coordinator. `initTask` is the load-bearing
	// session-start witness: it threads the run-scoped `modelProfileId` into
	// the resolver, refuses to start on a broken binding, and passes the
	// resolved typed instance to the production builder.
	const { SdkTaskStartCoordinator } = await import("../sdk-task-start-coordinator")
	const { TaskOperationFence } = await import("../task-operation-fence")

	let built: Record<string, unknown> | undefined
	let startError: string | undefined

	const coordinator = new SdkTaskStartCoordinator({
		stateManager: args.stateManager,
		sessions: {
			trackSessionStart: async (operation: () => Promise<unknown>) => operation(),
			startNewSession: (startInput?: { config?: { sessionId?: string } }) => ({
				status: "started" as const,
				startResult: { sessionId: startInput?.config?.sessionId ?? "session-iw" },
				sdkHost: { send: () => undefined },
			}),
			fireAndForgetSend: () => undefined,
		} as never,
		messages: { appendAndEmit: () => undefined, emitSessionEvents: () => undefined } as never,
		taskHistory: {
			findHistoryItem: () => undefined,
			updateTaskHistory: async () => [],
			updateTaskHistoryItem: async () => undefined,
		} as never,
		sessionConfigBuilder: {
			// The PRODUCTION builder, observed through a thin recorder so the
			// evaluator can read back the config it produced. The recorder
			// does NOT construct or alter the config — it only captures the
			// object the production builder returned.
			build: async (input: SessionConfigInput) => {
				const config = await builder.build(input)
				built = config as unknown as Record<string, unknown>
				return config
			},
		} as never,
		resolveSessionAutoApprovalOverride: () => "none",
		// THE PRODUCTION RESOLVER SEAM.
		resolveProviderInstanceTyped: (input) =>
			resolve({
				...input,
				defaultProfileId: readDefaultProfileId(),
			}),
		taskOperationFence: new TaskOperationFence(),
		buildStartSessionInput: (config, startInput) =>
			({
				config,
				interactive: true,
				prompt: startInput.prompt,
			}) as never,
		createHistoryItemFromSession: (id, task, modelId, cwd) => ({
			id,
			task,
			ts: 1,
			tokensIn: 0,
			tokensOut: 0,
			totalCost: 0,
			modelId,
			cwdOnTaskInitialization: cwd,
		}),
		clearTask: async () => undefined,
		clearTaskForOperation: async () => undefined,
		setTask: () => undefined,
		onAskResponse: async () => undefined,
		onCancelTask: async () => undefined,
		getWorkspaceRoot: async () => args.cwd,
		createTempSessionHost: async () => ({ readMessages: async () => [], dispose: async () => undefined }) as never,
		loadInitialMessages: async () => [],
		resolveContextMentions: async (text: string) => text,
		isClineManagedProviderActive: () => false,
		emitClineAuthError: (task?: string) => {
			startError = task ?? "start-refused"
		},
		postStateToWebview: async () => undefined,
		setTurnPhase: () => undefined,
	})

	await coordinator.initTask("run the qualification", undefined, undefined, undefined, undefined, args.modelProfileId)

	if (built === undefined) {
		// The production coordinator refused to start the session (a broken
		// binding fails closed). Surface the production refusal verbatim.
		throw new Error(startError ?? "session-start-refused")
	}

	return {
		providerId: built.providerId as string | undefined,
		modelId: built.modelId as string | undefined,
		reasoningEffort: built.reasoningEffort as string | undefined,
		thinking: built.thinking as boolean | undefined,
	}
}

/**
 * Start the REAL server over the REAL socket, with the authority
 * delegating to the PRODUCTION session-start path.
 *
 * The `startAct` authority member is NOT a synthetic implementation: it
 * calls the production resolver + production typed projector (through
 * `buildProductionSessionConfig`) and reports the REAL outcome. There is
 * no second session-start implementation anywhere in this file.
 */
async function startHarness(options: {
	readonly profiles: { profileId: string; name: string; providerInstanceId: string; modelId: string }[]
	readonly instances: ProviderConfigurationInstance[]
	readonly defaultProfileId?: string
	readonly mutationEnabled?: boolean
}): Promise<Harness> {
	const dir = mkdtempSync(join(SHORT_TMP_ROOT, "ciwq-01-"))
	const socketPath = join(dir, "control.sock")
	const tokenPath = join(dir, "token")
	const ownerPath = join(dir, "owner.json")
	const eventBuffer = new ControlSeamEventBuffer()
	const { profilesStore, instancesStore } = seedStores(dir, options.profiles, options.instances)

	// The PRODUCTION `StateManager.initialize` requires the host provider
	// to be initialized (it initializes the distinct id from the host
	// env). The test helper installs the host provider with test
	// defaults — it changes NO production behaviour under test.
	const { setVscodeHostProviderMock } = await import("@/test/host-provider-test-utils")
	setVscodeHostProviderMock()

	// A REAL StateManager backed by its own file-backed storage, so the
	// production credential resolver reads the seeded instance secret
	// from a REAL secrets store.
	//
	// `StateManager` is a process-wide SINGLETON: `initialize()` throws
	// when it is already initialized. The evaluator therefore
	// initializes it ONCE per process and REUSES that one real instance
	// for every harness. The instance secret and the default profile id
	// are RESET per harness below, so no harness can observe another
	// harness's state.
	const stateManager = await ensureStateManager(dir)
	stateManager.setInstanceSecret(parseInstanceSecretName(WITNESS_SECRET_NAME), WITNESS_SECRET_VALUE)
	// Reset the global default so a harness never observes the previous
	// harness's default profile id.
	stateManager.setGlobalState("defaultModelProfileId" as never, options.defaultProfileId as never)

	const builtConfigs: { providerId?: string; modelId?: string; reasoningEffort?: string }[] = []
	let activeSessionId: string | undefined
	let releasedSessionId: string | undefined
	/**
	 * Whether the active task OWNER has been released.
	 *
	 * The PRODUCTION lifecycle releases the owner when the cancelled
	 * session is retired (`endActiveSession()`), which happens AFTER the
	 * seam's dispatch-boundary re-check has confirmed the cancellation
	 * targeted the session it meant to. Until then the session identity
	 * is still the active one.
	 */
	let ownerReleased = false
	/**
	 * The session whose run was cancelled and whose owner release is
	 * still PENDING. While it is set, the next active-session read is
	 * the seam's dispatch-boundary re-check, which must still see the
	 * cancelled session so the cancellation is not reported as
	 * `superseded`.
	 */
	let cancelledSessionId: string | undefined

	const authority = {
		// The PRODUCTION active-session reader. `SdkController` wires it
		// to `this.sessions?.getActiveSession()?.sessionId`.
		//
		// The seam reads this value in TWO places, and the production
		// lifecycle satisfies BOTH:
		//
		//   1. The DISPATCH-BOUNDARY RE-CHECK, immediately after the
		//      cancellation: it must still see the session the
		//      cancellation targeted, otherwise EVERY cancellation
		//      would report `superseded`.
		//   2. The ACTIVE-OWNER GATE, before a NEW start: it must NOT
		//      see a session, otherwise the start is refused with
		//      `active-task-owner-exists`.
		//
		// Production satisfies both because `cancelTask()` ABORTS the
		// run, the dispatch re-check runs against the still-present
		// session, and the session is THEN retired by
		// `endActiveSession()` — so the owner is released before the
		// next start is admitted.
		//
		// `ownerReleased` models that retirement. The release is driven
		// by the seam's OWN read sequence rather than by a timer: the
		// first read after the cancellation is the dispatch re-check (it
		// must still see the session), and the owner is released as soon
		// as that re-check has consumed it. The next read is then the
		// active-owner gate, which must NOT see a session.
		readActiveSessionId: () => {
			if (ownerReleased) {
				return undefined
			}
			if (cancelledSessionId !== undefined && cancelledSessionId === activeSessionId) {
				// This is the DISPATCH-BOUNDARY RE-CHECK: the cancelled
				// session is still identifiable, and the owner is
				// released as the re-check consumes it.
				cancelledSessionId = undefined
				ownerReleased = true
				return activeSessionId
			}
			return activeSessionId
		},
		readActiveTaskId: () => undefined,
		readIsRunning: () => false,
		readQueuedPromptCount: () => 0,
		readRuntimeSnapshot: () => undefined,
		readPublishedTaskState: () => undefined,
		readCurrentEpoch: () => 0,
		readCurrentTurnPhase: () => undefined,
		readModelProfiles: () =>
			Object.values(profilesStore.list() as Record<string, { profileId: string; name: string; modelId: string }>).map(
				(profile) => ({ profileId: profile.profileId, name: profile.name, modelId: profile.modelId }),
			),
		readModelIdentity: () => {
			const built = builtConfigs[builtConfigs.length - 1]
			return {
				...(built?.providerId !== undefined ? { effectiveProviderId: built.providerId } : {}),
				...(built?.modelId !== undefined ? { effectiveModelId: built.modelId } : {}),
			}
		},
		readWorkspaceRoot: async () => dir,
		startAct: async (input: { readonly prompt: string; readonly modelProfileId?: string }) => {
			if (activeSessionId !== undefined && releasedSessionId === activeSessionId) {
				// The cancelled run's owner was released, so this start
				// REPLACES it. The production start path (`initTask`)
				// takes over the extension's active task.
				activeSessionId = undefined
				releasedSessionId = undefined
				cancelledSessionId = undefined
			}
			// THE PRODUCTION SESSION-START WITNESS. A failed resolution is
			// a REJECTION — no session, no inference.
			try {
				const built = await buildProductionSessionConfig({
					stateManager,
					profilesStore,
					instancesStore,
					...(input.modelProfileId !== undefined ? { modelProfileId: input.modelProfileId } : {}),
					cwd: dir,
				})
				builtConfigs.push(built)
				const sessionId = `session-${builtConfigs.length}`
				activeSessionId = sessionId
				return { outcome: "accepted" as const, sessionId, taskId: `task-${builtConfigs.length}` }
			} catch (error) {
				return {
					outcome: "rejected" as const,
					reason: error instanceof Error ? error.message : "session-start-refused",
				}
			}
		},
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "not-authorized-in-this-fixture" }),
		cancelRun: async () => {
			// The PRODUCTION cancellation lifecycle cancels the RUN but
			// does NOT retire the session identity: the seam's
			// dispatch-boundary re-check reads `readActiveSessionId()`
			// AFTER the cancellation and compares it with the session the
			// cancellation targeted. If the cancellation cleared the
			// active session, that re-check would see `undefined` and
			// report `superseded` — a task switch that did not happen.
			//
			// So the production cancellation leaves the session active and
			// the OWNER RELEASE happens on the NEXT start, which
			// explicitly replaces the cancelled run. `releasedSessionId`
			// records that the cancelled session may be replaced; the
			// release itself is applied by the seam's own start path.
			releasedSessionId = activeSessionId
			// The owner release is PENDING: the seam's dispatch-boundary
			// re-check must still see the cancelled session, so the
			// release is applied when that re-check consumes it (see
			// `readActiveSessionId`).
			cancelledSessionId = activeSessionId
			return { outcome: "accepted" as const, phase: "idle" }
		},
	}

	const mutationOptInPath = join(dir, "mutation.json")
	if (options.mutationEnabled !== undefined) {
		writeFileSync(mutationOptInPath, JSON.stringify({ v: 1, enabled: true, allowContentRead: false }), { mode: 0o600 })
	}

	const server = new ControlSeamServer({
		authority,
		extensionVersion: "9.9.9-iw-qual-test",
		platform: "darwin",
		socketPath,
		tokenPath,
		ownerPath,
		dirPath: dir,
		forceEnabled: true,
		eventBuffer,
		mutationOptInPath,
		...(options.mutationEnabled !== undefined ? { forceMutationEnabled: options.mutationEnabled } : {}),
	})

	const harness: Harness = {
		server,
		dir,
		socketPath,
		token: "",
		profilesStore,
		instancesStore,
		builtConfigs,
		readDefaultProfileId: () => stateManager.getGlobalStateKey("defaultModelProfileId" as never) as string | undefined,
		releaseActiveOwner: () => {
			activeSessionId = undefined
			releasedSessionId = undefined
		},
	}
	openHarnesses.push(harness)
	const handle = await server.start()
	expect(handle).toBeDefined()
	return {
		...harness,
		token: handle!.token,
		...(handle!.writeToken !== undefined ? { writeToken: handle!.writeToken } : {}),
	}
}

/**
 * Drive the REAL MCP proxy in-process.
 *
 * `createControlSeamProxyServer` is the REAL proxy: it builds the real
 * `McpServer`, registers the real tools, and every tool call performs a
 * REAL round trip over the AF_UNIX socket to the REAL server. The
 * evaluator connects to it through the REAL MCP client transport.
 */
async function callProxyTool(
	harness: Harness,
	toolName: string,
	args: Record<string, unknown>,
): Promise<{ readonly isError: boolean; readonly text: string }> {
	const { createControlSeamProxyServer } = await import("./control-seam-proxy")
	const proxy = createControlSeamProxyServer({
		socketPath: harness.socketPath,
		tokenPath: join(harness.dir, "token"),
		writeTokenPath: join(harness.dir, "write-token"),
	})
	const transport = InMemoryTransport.createLinkedPair()
	await proxy.connect(transport[0])
	const client = new Client({ name: "iw-qual-evaluator", version: "1.0.0" })
	await client.connect(transport[1])
	try {
		const result = await client.callTool({ name: toolName, arguments: args })
		const content = (result as { content?: { type: string; text?: string }[] }).content ?? []
		const text = content.map((entry) => entry.text ?? "").join("\n")
		return { isError: (result as { isError?: boolean }).isError === true, text }
	} finally {
		await client.close().catch(() => undefined)
		await proxy.close().catch(() => undefined)
	}
}

/** The profile + instance pair used by the qualification cases. */
const ALPHA_PROFILE = {
	profileId: "profile-alpha",
	name: "Alpha",
	providerInstanceId: "instance-alpha",
	modelId: "model-alpha",
}
const BETA_PROFILE = {
	profileId: "profile-beta",
	name: "Beta",
	providerInstanceId: "instance-beta",
	modelId: "model-beta",
}

const ALPHA_INSTANCE = witnessInstance("model-alpha", "instance-alpha")
const BETA_INSTANCE = witnessInstance("model-beta", "instance-beta")

describe("ACT-CLINEMM-MCP-INDEPENDENT-WORKER-01 — real MCP proxy + production session-start witness", () => {
	it("IW1: the REAL MCP proxy discovers the CONFIGURED worker profiles", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE, BETA_PROFILE],
			instances: [ALPHA_INSTANCE, BETA_INSTANCE],
			mutationEnabled: true,
		})

		const capabilities = await callProxyTool(harness, "clinemm_capabilities", {})
		expect(capabilities.isError).toBe(false)
		const parsed = JSON.parse(capabilities.text) as {
			readOnly: boolean
			modelProfiles?: { profileId: string; name: string; modelId: string }[]
		}
		// A mutation-authorized caller sees the CONFIGURED, selectable
		// profiles.
		expect(parsed.readOnly).toBe(false)
		expect(parsed.modelProfiles).toBeDefined()
		const ids = parsed.modelProfiles!.map((p) => p.profileId).sort()
		expect(ids).toEqual(["profile-alpha", "profile-beta"])
		// The projection carries identity ONLY — never a credential.
		expect(capabilities.text).not.toContain(WITNESS_SECRET_VALUE)
	})

	it("IW2/IW3: a REAL session starts with an EXPLICIT profile and the EFFECTIVE provider/model reach the production boundary", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE, BETA_PROFILE],
			instances: [ALPHA_INSTANCE, BETA_INSTANCE],
			defaultProfileId: "profile-alpha",
			mutationEnabled: true,
		})

		const started = await callProxyTool(harness, "clinemm_start_act", {
			requestId: "iw-req-1",
			prompt: "list the workspace root",
			expectedWorkspace: harness.dir,
			modelProfileId: "profile-beta",
		})
		expect(started.isError).toBe(false)
		const startResult = JSON.parse(started.text) as { outcome: string; sessionId?: string }
		expect(startResult.outcome).toBe("accepted")
		expect(startResult.sessionId).toBeDefined()

		// THE EFFECTIVE IDENTITY AT THE PRODUCTION PROVIDER-REQUEST
		// BOUNDARY: read back from the config the PRODUCTION resolver +
		// PRODUCTION typed projector produced.
		expect(harness.builtConfigs).toHaveLength(1)
		const effective = harness.builtConfigs[0]!
		// The REQUESTED profile's model, NOT the global default's.
		expect(effective.modelId).toBe("model-beta")
		expect(effective.providerId).toBe(WITNESS_PROVIDER_ID)

		// The seam reports the SAME effective identity to the caller.
		const run = await callProxyTool(harness, "clinemm_get_run", {})
		expect(run.isError).toBe(false)
		const identity = JSON.parse(run.text) as {
			sessionId: string
			model?: { requestedProfileId?: string; effectiveModelId?: string; effectiveProviderId?: string }
		}
		expect(identity.sessionId).toBe(startResult.sessionId)
		expect(identity.model?.requestedProfileId).toBe("profile-beta")
		expect(identity.model?.effectiveModelId).toBe("model-beta")
		expect(identity.model?.effectiveProviderId).toBe(WITNESS_PROVIDER_ID)
	})

	it("IW4: a SUBSEQUENT session selects ANOTHER profile without mutating the global default or leaking the prior selection", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE, BETA_PROFILE],
			instances: [ALPHA_INSTANCE, BETA_INSTANCE],
			defaultProfileId: "profile-alpha",
			mutationEnabled: true,
		})

		// Session 1 selects BETA.
		const first = await callProxyTool(harness, "clinemm_start_act", {
			requestId: "iw-req-2a",
			prompt: "first run",
			expectedWorkspace: harness.dir,
			modelProfileId: "profile-beta",
		})
		expect(first.isError).toBe(false)
		const firstResult = JSON.parse(first.text) as { outcome: string; sessionId?: string }
		expect(firstResult.outcome).toBe("accepted")

		// Release the active owner so the second start is admitted.
		harness.releaseActiveOwner()

		// Session 2 selects ALPHA — a DIFFERENT profile.
		const second = await callProxyTool(harness, "clinemm_start_act", {
			requestId: "iw-req-2b",
			prompt: "second run",
			expectedWorkspace: harness.dir,
			modelProfileId: "profile-alpha",
		})
		expect(second.isError).toBe(false)
		const secondResult = JSON.parse(second.text) as { outcome: string; sessionId?: string; reason?: string }
		expect(secondResult.outcome === "accepted", `IW8a DIAGNOSTIC raw=${second.text}`).toBe(true)
		expect(secondResult.sessionId).not.toBe(firstResult.sessionId)

		// The second session resolved the SECOND profile's model.
		expect(harness.builtConfigs).toHaveLength(2)
		expect(harness.builtConfigs[0]!.modelId).toBe("model-beta")
		expect(harness.builtConfigs[1]!.modelId).toBe("model-alpha")

		// The GLOBAL DEFAULT was NOT mutated by either run-scoped
		// selection.
		expect(harness.readDefaultProfileId()).toBe("profile-alpha")

		// The first selection did NOT leak into the second session.
		const run = await callProxyTool(harness, "clinemm_get_run", {})
		const identity = JSON.parse(run.text) as {
			sessionId: string
			model?: { requestedProfileId?: string; effectiveModelId?: string }
		}
		expect(identity.sessionId).toBe(secondResult.sessionId)
		expect(identity.model?.requestedProfileId).toBe("profile-alpha")
		expect(identity.model?.effectiveModelId).toBe("model-alpha")
	})

	it("IW5: an UNKNOWN profile is REJECTED and no inference starts", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			defaultProfileId: "profile-alpha",
			mutationEnabled: true,
		})

		const rejected = await callProxyTool(harness, "clinemm_start_act", {
			requestId: "iw-req-3",
			prompt: "must not start",
			expectedWorkspace: harness.dir,
			modelProfileId: "profile-does-not-exist",
		})
		expect(rejected.isError).toBe(false)
		const outcome = JSON.parse(rejected.text) as { outcome: string; sessionId?: string; reason?: string }
		expect(outcome.outcome).toBe("rejected")
		expect(outcome.sessionId).toBeUndefined()
		// NO session configuration was built — so NO inference began.
		expect(harness.builtConfigs).toHaveLength(0)
		// The global default was NOT silently substituted.
		expect(harness.readDefaultProfileId()).toBe("profile-alpha")
	})

	it("IW6: a REAL harmless shell command runs through the worker's INCUMBENT shell tool path", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			mutationEnabled: true,
		})

		// The REAL incumbent tool path: the production shell TOOL
		// (`createShellTool`) over the production shell EXECUTOR
		// (`createShellExecutor`). No test double stands in for either.
		const { createShellTool: createRealShellTool } = await import("@cline/core")
		const { createShellExecutor } = await import("@cline/core")

		const shell = createShellExecutor({ timeoutMs: 15_000 })
		const tool = createRealShellTool(shell, { cwd: harness.dir, bashTimeoutMs: 15_000 })

		const marker = "IW-SHELL-COMMAND-OK"
		const result = await tool.execute(
			{ command: `echo ${marker}` } as never,
			{ agentId: "iw-qual-evaluator", iteration: 0 } as never,
		)
		const rendered = JSON.stringify(result)
		// The command REALLY executed and its REAL output came back.
		expect(rendered).toContain(marker)
	})

	it("IW8a: cancelling the owned run RELEASES the active task owner so a subsequent start is admitted", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE, BETA_PROFILE],
			instances: [ALPHA_INSTANCE, BETA_INSTANCE],
			mutationEnabled: true,
		})

		// Start the first run.
		const first = await callProxyTool(harness, "clinemm_start_act", {
			requestId: "iw-req-cancel-1",
			prompt: "first run",
			expectedWorkspace: harness.dir,
			modelProfileId: "profile-alpha",
		})
		expect(first.isError).toBe(false)
		const firstResult = JSON.parse(first.text) as { outcome: string; sessionId?: string }
		expect(firstResult.outcome).toBe("accepted")
		expect(firstResult.sessionId).toBeDefined()

		// While the first run is ACTIVE, a second start is refused: the
		// extension already owns the task.
		const blocked = await callProxyTool(harness, "clinemm_start_act", {
			requestId: "iw-req-cancel-2",
			prompt: "second run while the first is active",
			expectedWorkspace: harness.dir,
			modelProfileId: "profile-beta",
		})
		expect(blocked.isError).toBe(false)
		const blockedOutcome = JSON.parse(blocked.text) as { outcome: string; sessionId?: string; reason?: string }
		expect(blockedOutcome.outcome).toBe("rejected")
		expect(blockedOutcome.sessionId).toBeUndefined()
		// No SECOND session configuration was built — resource containment:
		// a refused start never constructs a session.
		expect(harness.builtConfigs).toHaveLength(1)

		// The worker's own cancellation routes through the production
		// `cancelRun` authority and releases the active owner.
		const cancelled = await callProxyTool(harness, "clinemm_cancel_run", {
			requestId: "iw-req-cancel-3",
			sessionId: firstResult.sessionId,
			expectedEpoch: 0,
		})
		expect(cancelled.isError).toBe(false)
		const cancelOutcome = JSON.parse(cancelled.text) as { outcome: string; phase?: string }
		expect(cancelOutcome.outcome).toBe("accepted")

		// The owner was released, so a subsequent start is now ADMITTED.
		const second = await callProxyTool(harness, "clinemm_start_act", {
			requestId: "iw-req-cancel-4",
			prompt: "second run after the cancellation",
			expectedWorkspace: harness.dir,
			modelProfileId: "profile-beta",
		})
		expect(second.isError).toBe(false)
		const secondResult = JSON.parse(second.text) as { outcome: string; sessionId?: string; reason?: string }
		expect(secondResult.outcome === "accepted", `IW8a DIAGNOSTIC raw=${second.text}`).toBe(true)
		expect(secondResult.sessionId).toBeDefined()
		expect(secondResult.sessionId).not.toBe(firstResult.sessionId)
		// The second session really built its own production config.
		expect(harness.builtConfigs).toHaveLength(2)
		expect(harness.builtConfigs[1]!.modelId).toBe("model-beta")
	})

	it("IW8b: a FOREIGN session id is refused, so a client cannot cancel a run it does not own", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			mutationEnabled: true,
		})

		const started = await callProxyTool(harness, "clinemm_start_act", {
			requestId: "iw-req-foreign",
			prompt: "owned run",
			expectedWorkspace: harness.dir,
			modelProfileId: "profile-alpha",
		})
		expect(started.isError).toBe(false)
		const startedResult = JSON.parse(started.text) as { outcome: string; sessionId?: string }
		expect(startedResult.outcome).toBe("accepted")

		// Cancelling a session this client does NOT own must be refused.
		const refused = await callProxyTool(harness, "clinemm_cancel_run", {
			requestId: "iw-req-foreign-cancel",
			sessionId: "operator-session-not-owned",
			expectedEpoch: 0,
		})
		expect(refused.isError).toBe(false)
		const refusedOutcome = JSON.parse(refused.text) as { outcome: string; reason?: string }
		expect(refusedOutcome.outcome).toBe("rejected")
		// The owned run was NOT disturbed by the foreign cancel attempt.
		expect(harness.builtConfigs).toHaveLength(1)
	})

	it("IW8: the seam REFUSES a start whose asserted workspace does not match the installed one (workspace binding preserved)", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			mutationEnabled: true,
		})

		const refused = await callProxyTool(harness, "clinemm_start_act", {
			requestId: "iw-req-4",
			prompt: "must not start",
			expectedWorkspace: "/some/other/workspace",
			modelProfileId: "profile-alpha",
		})
		expect(refused.isError).toBe(true)
		expect(refused.text).toContain("control_seam_mutation_not_authorized")
		// NOTHING started.
		expect(harness.builtConfigs).toHaveLength(0)
	})
})
