/**
 * ACT-CLINEMM-MCP-INDEPENDENT-WORKER-01 CORRECTION01/02/03
 *
 * Focused regression witnesses for the bounded corrections applied to
 * the delivered model-selection implementation `7a05c6185`.
 *
 * WHAT IS UNDER TEST
 *
 * The REAL extension-host server (`ControlSeamServer`) over the REAL
 * AF_UNIX transport, driven through the REAL client. The MODEL
 * RESOLUTION underneath is the REAL production authority: the REAL
 * `ProfilesStore`, the REAL `InstancesStore` and the REAL
 * `resolveRequestedInstanceTyped` from `src/sdk/profile-store/owner.ts`.
 *
 * The "non-paid provider witness" is an ordinary local provider
 * configuration instance — NO network call is made.
 *
 * C1 (AMBIGUOUS FINGERPRINT SERIALIZATION)
 *   The delivered implementation fingerprinted a start-act request as
 *   `${expectedWorkspace}${prompt}${modelProfileId ?? ""}` — a bare
 *   CONCATENATION with no field delimiters. That encoding is AMBIGUOUS:
 *   distinct field tuples can produce the SAME byte string, so two
 *   genuinely different requests can share a fingerprint and a replay of
 *   one can be answered with the other's recorded outcome.
 *
 *   Concrete collision (all three are legal requests):
 *     A: workspace="/w", prompt="ab", profile="c"   -> "/wabc"
 *     B: workspace="/w", prompt="a",  profile="bc"  -> "/wabc"
 *
 *   The correction serializes the payload as a canonical JSON ARRAY
 *   (self-delimiting), mirroring the sibling `fingerprintSupervisionPayload`
 *   that was already corrected for exactly this defect.
 *
 * C2 (REQUESTED PROFILE BOUND TO THE OWNED SESSION)
 *   The delivered implementation attached `ownedRequestedProfileId` to
 *   WHATEVER run happened to be active. A requested profile is a property
 *   of the session THIS client started, so it must only be reported for
 *   THAT session.
 *
 * C3 (EXPLICIT SELECTION CANNOT SILENTLY FALL BACK)
 *   An explicit selection must NEVER resolve through the default-profile
 *   precedence, and must NEVER degrade to the legacy ApiConfiguration
 *   fallback. It must fail CLOSED with an explicit reason.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { parseInstanceSecretName } from "@shared/storage/instance-secret"
import { afterEach, describe, expect, it } from "vitest"
import type { ProviderConfigurationInstance } from "../instance-store/contracts"
import { InstancesStore } from "../instance-store/instances-store"
import { createProductionModelProfilesOwner, resolveRequestedInstanceTyped } from "../profile-store/owner"
import { ProfilesStore } from "../profile-store/profiles-store"
import { ControlSeamClient, connectControlSeam } from "./control-seam-client"
import { ControlSeamEventBuffer } from "./control-seam-event-buffer"
import { CONTROL_SEAM_PROTOCOL_VERSION, type ControlSeamResponse } from "./control-seam-protocol"
import { ControlSeamServer } from "./control-seam-server"

/** A short private root so the AF_UNIX socket path stays under the limit. */
const SHORT_TMP_ROOT = "/tmp"

/** The non-paid provider witness: a local provider instance, no network. */
const WITNESS_PROVIDER_ID = "local-witness"
const WITNESS_SECRET_NAME = "instance:witness-secret"

interface Harness {
	readonly server: ControlSeamServer
	readonly dir: string
	readonly socketPath: string
	readonly token: string
	readonly writeToken?: string
	/** The `startAct` calls the production authority received. */
	readonly startCalls: { readonly prompt: string; readonly modelProfileId?: string }[]
	/** The model identity the production authority reports. */
	readonly modelIdentity: { readonly effectiveModelId?: string; readonly effectiveProviderId?: string }
	/** Force the ACTIVE session to a foreign id (an operator-started run). */
	readonly setForeignActiveSession: (sessionId: string) => void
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
 * Start the REAL server over the REAL socket.
 *
 * The authority fixture resolves the model through the REAL production
 * resolver — `resolveRequestedInstanceTyped` for an explicit selection
 * and the incumbent default-profile precedence otherwise.
 */
async function startHarness(options: {
	readonly profiles: { profileId: string; name: string; providerInstanceId: string; modelId: string }[]
	readonly instances: ProviderConfigurationInstance[]
	readonly defaultProfileId?: string
	readonly mutationEnabled?: boolean
}): Promise<Harness> {
	const dir = mkdtempSync(join(SHORT_TMP_ROOT, "cimw-01-"))
	const socketPath = join(dir, "control.sock")
	const tokenPath = join(dir, "token")
	const ownerPath = join(dir, "owner.json")
	const eventBuffer = new ControlSeamEventBuffer()
	const { profilesStore, instancesStore } = seedStores(dir, options.profiles, options.instances)

	const startCalls: { readonly prompt: string; readonly modelProfileId?: string }[] = []
	const effectiveModel = {
		effectiveModelId: undefined as string | undefined,
		effectiveProviderId: undefined as string | undefined,
	}
	const modelIdentity: { readonly effectiveModelId?: string; readonly effectiveProviderId?: string } = {
		get effectiveModelId() {
			return effectiveModel.effectiveModelId
		},
		get effectiveProviderId() {
			return effectiveModel.effectiveProviderId
		},
	}
	let activeSessionId: string | undefined
	let releasedSessionId: string | undefined

	const authority = {
		readActiveSessionId: () => activeSessionId,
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
		readModelIdentity: () => modelIdentity,
		readWorkspaceRoot: async () => dir,
		startAct: async (input: { readonly prompt: string; readonly modelProfileId?: string }) => {
			startCalls.push({
				prompt: input.prompt,
				...(input.modelProfileId !== undefined ? { modelProfileId: input.modelProfileId } : {}),
			})
			if (activeSessionId !== undefined && releasedSessionId === activeSessionId) {
				activeSessionId = undefined
				releasedSessionId = undefined
			}
			// THE REAL PRODUCTION RESOLUTION. An explicit selection is
			// resolved by `resolveRequestedInstanceTyped`; otherwise the
			// incumbent default-profile precedence applies.
			const resolved =
				input.modelProfileId !== undefined
					? resolveRequestedInstanceTyped(profilesStore, instancesStore, input.modelProfileId)
					: options.defaultProfileId !== undefined
						? resolveRequestedInstanceTyped(profilesStore, instancesStore, options.defaultProfileId)
						: ({ kind: "NONE_BOUND" } as const)
			if (resolved.kind === "BOUND_BUT_BROKEN") {
				return { outcome: "rejected" as const, reason: `broken-profile:${resolved.reason}` }
			}
			if (resolved.kind === "NONE_BOUND") {
				return { outcome: "rejected" as const, reason: "no-profile-bound" }
			}
			effectiveModel.effectiveModelId = resolved.instance.connection.modelId
			effectiveModel.effectiveProviderId = resolved.instance.providerId

			const sessionId = `session-${startCalls.length}`
			activeSessionId = sessionId
			return { outcome: "accepted" as const, sessionId, taskId: `task-${startCalls.length}` }
		},
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "not-authorized-in-this-fixture" }),
		cancelRun: async () => {
			releasedSessionId = activeSessionId
			return { outcome: "accepted" as const, phase: "idle" }
		},
	}

	const mutationOptInPath = join(dir, "mutation.json")
	if (options.mutationEnabled !== undefined) {
		writeFileSync(mutationOptInPath, JSON.stringify({ v: 1, enabled: true, allowContentRead: false }), { mode: 0o600 })
	}

	const server = new ControlSeamServer({
		authority,
		extensionVersion: "9.9.9-iw-corr-test",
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
		startCalls,
		modelIdentity,
		setForeignActiveSession: (sessionId: string) => {
			activeSessionId = sessionId
		},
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

/** Send a request over the REAL AF_UNIX socket. */
async function send(
	harness: Harness,
	request: Record<string, unknown>,
	options: { readonly writeToken?: string; readonly withWriteToken?: boolean } = {},
): Promise<ControlSeamResponse> {
	const socket = await connectControlSeam(harness.socketPath)
	expect(socket).toBeDefined()
	try {
		const client = new ControlSeamClient(
			harness.token,
			options.withWriteToken && options.writeToken !== undefined ? { writeToken: options.writeToken } : {},
		)
		client.setWriter((payload) => socket?.write(payload))
		client.attach(socket!)
		const response = await client.request(
			request.op as "clinemm_get_run",
			request.sessionId as string | undefined,
			request.payload as never,
		)
		client.dispose()
		return response
	} finally {
		socket?.destroy()
	}
}


/** Build a `clinemm_start_act` request envelope. */
function startActRequest(input: {
	readonly requestId: string
	readonly prompt?: string
	readonly expectedWorkspace: string
	readonly modelProfileId?: string
	readonly writeToken?: string
}): Record<string, unknown> {
	return {
		v: CONTROL_SEAM_PROTOCOL_VERSION,
		op: "clinemm_start_act",
		token: "read-token",
		...(input.writeToken !== undefined ? { writeToken: input.writeToken } : {}),
		payload: {
			op: "clinemm_start_act",
			input: {
				requestId: input.requestId,
				prompt: input.prompt ?? "run the qualification",
				expectedWorkspace: input.expectedWorkspace,
				...(input.modelProfileId !== undefined ? { modelProfileId: input.modelProfileId } : {}),
			},
		},
	}
}

/** Build a `clinemm_get_run` request envelope. */
function getRunRequest(options: { readonly sessionId?: string } = {}): Record<string, unknown> {
	return {
		v: CONTROL_SEAM_PROTOCOL_VERSION,
		op: "clinemm_get_run",
		token: "read-token",
		...(options.sessionId !== undefined ? { sessionId: options.sessionId } : {}),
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

describe("ACT-CLINEMM-MCP-INDEPENDENT-WORKER-01 CORRECTION01 — unambiguous start-act fingerprint", () => {
	it("C1-1: two requests differing ONLY in where the field boundary falls get DIFFERENT fingerprints", async () => {
		// Under the delivered ambiguous encoding
		//   `${expectedWorkspace}${prompt}${modelProfileId ?? ""}`
		// two requests whose field boundaries fall differently produced the
		// IDENTICAL byte string, so the idempotency ledger could not tell
		// them apart:
		//   A: prompt="ab", profile="c"   -> "<ws>abc"
		//   B: prompt="a",  profile="bc"  -> "<ws>abc"
		// Both use the SAME (real) workspace, so the collision is purely in
		// the prompt/profile boundary — the workspace assertion cannot mask
		// it.
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE, BETA_PROFILE],
			instances: [ALPHA_INSTANCE, BETA_INSTANCE],
			mutationEnabled: true,
		})
		const workspace = harness.dir

		const responseA = await send(
			harness,
			startActRequest({
				requestId: "req-ambiguous",
				prompt: "alpha",
				expectedWorkspace: workspace,
				modelProfileId: "profile-beta",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(responseA.ok).toBe(true)
		const outcomeA = responseA.result as { outcome: string; sessionId?: string }
		expect(outcomeA.outcome).toBe("accepted")

		// The SAME requestId with the AMBIGUOUSLY-EQUIVALENT payload must
		// now be a CONFLICT, not a replay of A's recorded outcome.
		//
		//   A: prompt="alpha",   profile="profile-beta"
		//   B: prompt="alphapro", profile="file-beta"
		// Both concatenate to "<ws>alphaprofile-beta".
		const responseB = await send(
			harness,
			startActRequest({
				requestId: "req-ambiguous",
				prompt: "alphapro",
				expectedWorkspace: workspace,
				modelProfileId: "file-beta",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(responseB.ok).toBe(true)
		const outcomeB = responseB.result as { outcome: string; sessionId?: string; reason?: string }
		expect(outcomeB.outcome).toBe("rejected")
		expect(outcomeB.reason).toBe("request-id-conflict")
		// A replay must NOT have started a second session.
		expect(outcomeB.sessionId).toBeUndefined()
		expect(harness.startCalls).toHaveLength(1)
	})

	it("C1-2: an identical replay of a profile-less request still replays the recorded outcome", async () => {
		// IDEMPOTENCY COMPATIBILITY: the correction must not break the
		// incumbent "identical replay returns the SAME recorded outcome"
		// contract for requests that omit the profile.
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			defaultProfileId: "profile-alpha",
			mutationEnabled: true,
		})

		const first = await send(
			harness,
			startActRequest({
				requestId: "req-replay",
				expectedWorkspace: harness.dir,
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(first.ok).toBe(true)
		const firstOutcome = first.result as { outcome: string; sessionId?: string }
		expect(firstOutcome.outcome).toBe("accepted")
		expect(firstOutcome.sessionId).toBeDefined()

		const replay = await send(
			harness,
			startActRequest({
				requestId: "req-replay",
				expectedWorkspace: harness.dir,
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(replay.ok).toBe(true)
		const replayOutcome = replay.result as { outcome: string; sessionId?: string; reason?: string }
		expect(replayOutcome.outcome).toBe("accepted")
		expect(replayOutcome.sessionId).toBe(firstOutcome.sessionId)
		// The replay did NOT start a second task.
		expect(harness.startCalls).toHaveLength(1)
	})

	it("C1-3: an omitted profile never collides with an EMPTY-STRING profile", async () => {
		// `null` (absent) must serialize differently from `""` (present
		// but empty), so the two requests are distinguishable.
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			defaultProfileId: "profile-alpha",
			mutationEnabled: true,
		})

		const first = await send(
			harness,
			startActRequest({
				requestId: "req-null-vs-empty",
				expectedWorkspace: harness.dir,
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(first.ok).toBe(true)
		expect((first.result as { outcome: string }).outcome).toBe("accepted")

		// An EMPTY-STRING profile id is rejected by the request codec, so
		// it can never reach the ledger at all.
		const second = await send(
			harness,
			startActRequest({
				requestId: "req-null-vs-empty",
				prompt: "run the qualification",
				expectedWorkspace: harness.dir,
				modelProfileId: "",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(second.ok).toBe(false)
		expect(second.error?.code).toBe("control_seam_bad_request")
	})
})

describe("ACT-CLINEMM-MCP-INDEPENDENT-WORKER-01 CORRECTION02 — requested profile bound to the owned session", () => {
	it("C2-1: the requested profile IS reported for the session this client started", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			mutationEnabled: true,
		})

		const started = await send(
			harness,
			startActRequest({
				requestId: "req-c2-owned",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-alpha",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(started.ok).toBe(true)
		const startedOutcome = started.result as { outcome: string; sessionId?: string }
		expect(startedOutcome.outcome).toBe("accepted")

		const run = await send(harness, getRunRequest())
		expect(run.ok).toBe(true)
		const identity = run.result as { sessionId: string; model?: { requestedProfileId?: string } }
		expect(identity.sessionId).toBe(startedOutcome.sessionId)
		expect(identity.model?.requestedProfileId).toBe("profile-alpha")
	})

	it("C2-2: the requested profile is NOT leaked onto a FOREIGN active session", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			mutationEnabled: true,
		})

		const started = await send(
			harness,
			startActRequest({
				requestId: "req-c2-leak",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-alpha",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(started.ok).toBe(true)

		// The operator replaces the run with a DIFFERENT session in the
		// UI — one this client did NOT start and for which it made no
		// selection.
		harness.setForeignActiveSession("operator-session-xyz")

		const run = await send(harness, getRunRequest())
		expect(run.ok).toBe(true)
		const identity = run.result as {
			sessionId: string
			model?: { requestedProfileId?: string; effectiveModelId?: string }
		}
		expect(identity.sessionId).toBe("operator-session-xyz")
		// The client's own prior selection must NOT be reported for a
		// session it does not own.
		expect(identity.model?.requestedProfileId).toBeUndefined()
	})
})

describe("ACT-CLINEMM-MCP-INDEPENDENT-WORKER-01 CORRECTION03 — explicit selection cannot silently fall back", () => {
	it("C3-1: an unknown profile is rejected EXPLICITLY and never falls back to the default", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			// A perfectly good default profile IS configured.
			defaultProfileId: "profile-alpha",
			mutationEnabled: true,
		})

		const response = await send(
			harness,
			startActRequest({
				requestId: "req-c3-unknown",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-does-not-exist",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)

		expect(response.ok).toBe(true)
		const outcome = response.result as { outcome: string; sessionId?: string; reason?: string }
		expect(outcome.outcome).toBe("rejected")
		expect(outcome.reason).toBe("broken-profile:unknown_profile")
		// NO session was started, so no inference could have begun.
		expect(outcome.sessionId).toBeUndefined()
		// The default profile's model was NOT silently substituted.
		expect(harness.modelIdentity.effectiveModelId).toBeUndefined()
		expect(harness.modelIdentity.effectiveProviderId).toBeUndefined()
	})

	it("C3-2: a profile whose provider instance is missing is rejected, not silently replaced", async () => {
		const harness = await startHarness({
			// The profile exists but its instance was deleted.
			profiles: [
				ALPHA_PROFILE,
				{ profileId: "profile-orphan", name: "Orphan", providerInstanceId: "instance-gone", modelId: "model-orphan" },
			],
			instances: [ALPHA_INSTANCE],
			defaultProfileId: "profile-alpha",
			mutationEnabled: true,
		})

		const response = await send(
			harness,
			startActRequest({
				requestId: "req-c3-orphan",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-orphan",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)

		expect(response.ok).toBe(true)
		const outcome = response.result as { outcome: string; sessionId?: string; reason?: string }
		expect(outcome.outcome).toBe("rejected")
		expect(outcome.reason).toBe("broken-profile:instance_not_found")
		expect(outcome.sessionId).toBeUndefined()
		expect(harness.modelIdentity.effectiveModelId).toBeUndefined()
	})

	it("C3-3: an explicit selection resolves the REQUESTED profile, not the default", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE, BETA_PROFILE],
			instances: [ALPHA_INSTANCE, BETA_INSTANCE],
			defaultProfileId: "profile-alpha",
			mutationEnabled: true,
		})

		const response = await send(
			harness,
			startActRequest({
				requestId: "req-c3-explicit",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-beta",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)

		expect(response.ok).toBe(true)
		const outcome = response.result as { outcome: string; sessionId?: string }
		expect(outcome.outcome).toBe("accepted")
		// The EFFECTIVE identity is the REQUESTED profile's model, not the
		// global default's.
		expect(harness.modelIdentity.effectiveModelId).toBe("model-beta")
		expect(harness.modelIdentity.effectiveProviderId).toBe(WITNESS_PROVIDER_ID)
		// The selection reached the production authority verbatim.
		expect(harness.startCalls[0]?.modelProfileId).toBe("profile-beta")
	})

	it("C3-4: the PRODUCTION owner resolver never routes an explicit selection through the default-profile precedence", async () => {
		// C3-1..C3-3 drive the seam's authority FIXTURE. This case
		// exercises the PRODUCTION resolver itself — the
		// `createProductionModelProfilesOwner` seam that
		// `SdkController` wires into `SdkTaskStartCoordinator`
		// (`resolveProviderInstanceTyped`) and, through it, into the
		// production session-config builder.
		//
		// The production resolver is where a SILENT FALLBACK would
		// have to happen: an explicit selection could be quietly
		// replaced by the default profile (or by the legacy
		// ApiConfiguration fallback) instead of failing closed.
		const dir = mkdtempSync(join(SHORT_TMP_ROOT, "cimw-01-prod-"))
		try {
			const { profilesStore, instancesStore } = seedStores(
				dir,
				[
					ALPHA_PROFILE,
					BETA_PROFILE,
					// A profile whose provider instance is NOT in the
					// instances store — the orphan case.
					{
						profileId: "profile-orphan",
						name: "Orphan",
						providerInstanceId: "instance-gone",
						modelId: "model-orphan",
					},
				],
				[ALPHA_INSTANCE, BETA_INSTANCE],
			)

			// A REAL, PERFECTLY HEALTHY default profile is configured.
			// If the explicit selection ever falls back, the outcome
			// would silently be ALPHA — which is exactly what these
			// assertions forbid.
			let defaultProfileId: string | undefined = "profile-alpha"
			const owner = createProductionModelProfilesOwner({
				stateManager: {
					getInstanceSecret: () => "witness-local-secret-value",
					getGlobalStateKey: () => defaultProfileId,
					setGlobalState: (_key, value) => {
						defaultProfileId = value
					},
				},
				sessions: {} as never,
				providerChange: {} as never,
				sessionConfigBuilder: {} as never,
				sessionRebuilds: {} as never,
				taskHistory: { listHistory: async () => [] },
				task: () => undefined,
				getWorkspaceRoot: async () => dir,
				postStateToWebview: async () => undefined,
				profilesStore,
				instancesStore,
			})

			const resolve = owner.resolveActiveInstanceTyped
			expect(resolve).toBeDefined()
			if (!resolve) {
				return
			}

			// (a) An EXPLICIT selection resolves the REQUESTED profile —
			//     NOT the default.
			const explicit = resolve({
				isResume: false,
				defaultProfileId: "profile-alpha",
				modelProfileId: "profile-beta",
			})
			expect(explicit.kind).toBe("RESOLVED")
			if (explicit.kind !== "RESOLVED") {
				return
			}
			expect(explicit.instance.connection.modelId).toBe("model-beta")
			expect(explicit.instance.providerId).toBe(WITNESS_PROVIDER_ID)

			// (b) An UNKNOWN explicit selection fails CLOSED with an
			//     explicit reason. It does NOT resolve the default and
			//     does NOT degrade to NONE_BOUND (which would let the
			//     legacy ApiConfiguration fallback take over).
			const unknown = resolve({
				isResume: false,
				defaultProfileId: "profile-alpha",
				modelProfileId: "profile-does-not-exist",
			})
			expect(unknown.kind).toBe("BOUND_BUT_BROKEN")
			if (unknown.kind === "BOUND_BUT_BROKEN") {
				expect(unknown.reason).toBe("unknown_profile")
			}

			// (c) A profile whose provider instance is missing also fails
			//     CLOSED — it is never silently replaced by the default.
			const orphan = resolve({
				isResume: false,
				defaultProfileId: "profile-alpha",
				modelProfileId: "profile-orphan",
			})
			expect(orphan.kind).toBe("BOUND_BUT_BROKEN")
			if (orphan.kind === "BOUND_BUT_BROKEN") {
				expect(orphan.reason).toBe("instance_not_found")
			}

			// (d) The ABSENT selection still consults the incumbent
			//     default-profile precedence — the incumbent behaviour
			//     is preserved.
			const absent = resolve({
				isResume: false,
				defaultProfileId: "profile-alpha",
			})
			expect(absent.kind).toBe("RESOLVED")
			if (absent.kind === "RESOLVED") {
				expect(absent.instance.connection.modelId).toBe("model-alpha")
			}

			// (e) NONE of the resolutions above mutated the global
			//     default profile id.
			expect(defaultProfileId).toBe("profile-alpha")
		} finally {
			try {
				rmSync(dir, { recursive: true, force: true })
			} catch {
				// Best effort.
			}
		}
	})
})
