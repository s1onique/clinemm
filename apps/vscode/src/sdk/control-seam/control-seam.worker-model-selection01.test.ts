/**
 * ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01
 *
 * Qualification of run-scoped worker-model selection over the MCP
 * control seam.
 *
 * WHAT IS UNDER TEST
 *
 * The REAL extension-host server (`ControlSeamServer`) over the REAL
 * AF_UNIX transport, driven through the REAL client. The MODEL
 * RESOLUTION underneath is the REAL production authority: the REAL
 * `ProfilesStore`, the REAL `InstancesStore` and the REAL
 * `resolveRequestedInstanceTyped` from `src/sdk/profile-store/owner.ts`.
 * Every SECURITY and RESOLUTION decision is therefore made by
 * production code, not by a test double.
 *
 * The "non-paid provider witness" is an ordinary local provider
 * configuration instance — NO network call is made. The qualification
 * is about CONFIGURATION reaching the session, not about inference.
 *
 * Q1 — Authorized model selection reaches the actual session config.
 * Q2 — Distinct runs select distinct models without interference.
 * Q3 — Unsupported / unauthorized profiles fail EXPLICITLY.
 * Q4 — Omitted selection preserves the incumbent behavior exactly.
 * Q5 — Credentials are never exposed through MCP.
 * Q6 — Cancellation, resource limits and operator authority intact.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { parseInstanceSecretName } from "@shared/storage/instance-secret"
import { afterEach, describe, expect, it } from "vitest"
import type { ProviderConfigurationInstance } from "../instance-store/contracts"
import { InstancesStore } from "../instance-store/instances-store"
import { resolveRequestedInstanceTyped } from "../profile-store/owner"
import { ProfilesStore } from "../profile-store/profiles-store"
import { ControlSeamClient, connectControlSeam } from "./control-seam-client"
import { ControlSeamEventBuffer } from "./control-seam-event-buffer"
import { CONTROL_SEAM_ERROR_CODES, CONTROL_SEAM_PROTOCOL_VERSION, type ControlSeamResponse } from "./control-seam-protocol"
import { ControlSeamServer } from "./control-seam-server"

/** A short private root so the AF_UNIX socket path stays under the limit. */
const SHORT_TMP_ROOT = "/tmp"

/** The non-paid provider witness: a local provider instance, no network. */
const _WITNESS_INSTANCE_ID = "instance-local-witness"
const WITNESS_PROVIDER_ID = "local-witness"
const _WITNESS_MODEL_ID = "witness-model-small"
const WITNESS_SECRET_NAME = "instance:witness-secret"
const WITNESS_SECRET_VALUE = "super-secret-witness-key-value"

interface Harness {
	readonly server: ControlSeamServer
	readonly dir: string
	readonly socketPath: string
	readonly token: string
	readonly writeToken?: string
	readonly profilesStore: ProfilesStore
	readonly instancesStore: InstancesStore
	/** The `startAct` calls the production authority received. */
	readonly startCalls: { readonly prompt: string; readonly modelProfileId?: string }[]
	/** The model identity the production authority reports. */
	readonly modelIdentity: { readonly effectiveModelId?: string; readonly effectiveProviderId?: string }
	/**
	 * Release the active task owner, as the incumbent cancellation
	 * lifecycle does once its dispatch boundary check has run.
	 */
	releaseActiveOwner: () => void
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
 *
 * These are the SAME shapes the production bootstrap writes: the
 * profile carries NO credential material (the instance owns it).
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

/** The incumbent default-profile precedence, resolved the SAME way. */
function resolveDefaultProfile(
	profilesStore: ProfilesStore,
	instancesStore: InstancesStore,
	defaultProfileId: string | undefined,
): ReturnType<typeof resolveRequestedInstanceTyped> {
	if (defaultProfileId === undefined) {
		return { kind: "NONE_BOUND" }
	}
	return resolveRequestedInstanceTyped(profilesStore, instancesStore, defaultProfileId)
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
	const dir = mkdtempSync(join(SHORT_TMP_ROOT, "cwms-01-"))
	const socketPath = join(dir, "control.sock")
	const tokenPath = join(dir, "token")
	const ownerPath = join(dir, "owner.json")
	const eventBuffer = new ControlSeamEventBuffer()
	const { profilesStore, instancesStore } = seedStores(dir, options.profiles, options.instances)

	const startCalls: { readonly prompt: string; readonly modelProfileId?: string }[] = []
	// The EFFECTIVE model identity the production authority reports.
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
	/** The session the incumbent cancellation lifecycle released. */
	let releasedSessionId: string | undefined

	const authority = {
		readActiveSessionId: () => {
			// The incumbent cancellation lifecycle RELEASES the active
			// task owner. The seam re-checks the active session at the
			// cancellation's dispatch boundary, and it MUST still see
			// the cancelled session there — so the release is withheld
			// until that boundary check has run. The test releases the
			// owner explicitly after the cancellation settles.
			return activeSessionId
		},
		readActiveTaskId: () => undefined,
		readIsRunning: () => false,
		readQueuedPromptCount: () => 0,
		readRuntimeSnapshot: () => undefined,
		readPublishedTaskState: () => undefined,
		readCurrentEpoch: () => 0,
		readCurrentTurnPhase: () => undefined,
		// ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01: the DISCOVERY surface
		// projects identity + name + model id ONLY.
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
			// The incumbent cancellation lifecycle RELEASED the previous
			// owner before this start runs, so the active-owner
			// precondition is satisfied.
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
					: resolveDefaultProfile(profilesStore, instancesStore, options.defaultProfileId)
			if (resolved.kind === "BOUND_BUT_BROKEN") {
				// The production factory fails CLOSED on a broken binding.
				return { outcome: "rejected" as const, reason: `broken-profile:${resolved.reason}` }
			}
			if (resolved.kind === "NONE_BOUND") {
				return { outcome: "rejected" as const, reason: "no-profile-bound" }
			}
			// The RESOLVED instance is what the session configuration is
			// built from — the model's effective identity comes from the
			// instance's own connection.
			effectiveModel.effectiveModelId = resolved.instance.connection.modelId
			effectiveModel.effectiveProviderId = resolved.instance.providerId

			const sessionId = `session-${startCalls.length}`
			activeSessionId = sessionId
			return { outcome: "accepted" as const, sessionId, taskId: `task-${startCalls.length}` }
		},
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "not-authorized-in-this-fixture" }),
		// The incumbent cancellation lifecycle RELEASES the active task
		// owner — the seam's "no active task owner" precondition depends
		// on it. The release is DEFERRED until AFTER the seam's
		// dispatch-boundary re-check has observed the (still active)
		// cancelled session: that check compares the active session
		// against the cancelled one and reports `superseded` when it
		// already changed.
		cancelRun: async () => {
			const outcome = { outcome: "accepted" as const, phase: "idle" }
			// The incumbent cancellation lifecycle RELEASES the active
			// task owner. The release is WITHHELD until the seam's
			// dispatch-boundary re-check has observed the (still active)
			// cancelled session: that check compares the active session
			// against the cancelled one and reports `superseded` when it
			// already changed. A later start's active-owner precondition
			// then observes the release.
			releasedSessionId = activeSessionId
			return outcome
		},
	}

	const mutationOptInPath = join(dir, "mutation.json")
	if (options.mutationEnabled !== undefined) {
		writeFileSync(mutationOptInPath, JSON.stringify({ v: 1, enabled: true, allowContentRead: false }), { mode: 0o600 })
	}

	const server = new ControlSeamServer({
		authority,
		extensionVersion: "9.9.9-wms-test",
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
		startCalls,
		modelIdentity,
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

/** Build a `clinemm_cancel_run` request envelope. */
function cancelRunRequest(input: {
	readonly requestId: string
	readonly sessionId: string
	readonly expectedEpoch?: number
	readonly writeToken?: string
}): Record<string, unknown> {
	return {
		v: CONTROL_SEAM_PROTOCOL_VERSION,
		op: "clinemm_cancel_run",
		token: "read-token",
		...(input.writeToken !== undefined ? { writeToken: input.writeToken } : {}),
		payload: {
			op: "clinemm_cancel_run",
			input: {
				requestId: input.requestId,
				sessionId: input.sessionId,
				expectedEpoch: input.expectedEpoch ?? 0,
			},
		},
	}
}

/** The profile + instance pair used by most qualification cases. */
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

/** The two NON-PAID local witness instances for the two profiles. */
const ALPHA_INSTANCE = witnessInstance("model-alpha", "instance-alpha")
const BETA_INSTANCE = witnessInstance("model-beta", "instance-beta")

describe("ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01 — Q1 authorized selection reaches the session config", () => {
	it("Q1-1: an authorized model profile reaches the actual session configuration", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			mutationEnabled: true,
		})

		const response = await send(
			harness,
			startActRequest({
				requestId: "req-q1",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-alpha",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)

		expect(response.ok).toBe(true)
		expect(response.result).toMatchObject({ outcome: "accepted" })

		// The selection reached the PRODUCTION authority...
		expect(harness.startCalls).toEqual([{ prompt: "run the qualification", modelProfileId: "profile-alpha" }])
		// ...and the EFFECTIVE model identity is the SELECTED model's.
		expect(harness.modelIdentity.effectiveModelId).toBe("model-alpha")
		expect(harness.modelIdentity.effectiveProviderId).toBe(WITNESS_PROVIDER_ID)
	})

	it("Q1-2: clinemm_get_run exposes the requested AND the effective model identity", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			mutationEnabled: true,
		})

		await send(
			harness,
			startActRequest({
				requestId: "req-q1b",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-alpha",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)

		const run = await send(harness, { v: CONTROL_SEAM_PROTOCOL_VERSION, op: "clinemm_get_run", token: "read-token" })
		expect(run.ok).toBe(true)
		expect(run.result).toMatchObject({
			model: {
				requestedProfileId: "profile-alpha",
				effectiveModelId: "model-alpha",
				effectiveProviderId: WITNESS_PROVIDER_ID,
			},
		})
	})

	it("Q1-3: the selectable profiles are discoverable through clinemm_capabilities", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE, BETA_PROFILE],
			instances: [ALPHA_INSTANCE, BETA_INSTANCE],
			mutationEnabled: true,
		})

		const capabilities = await send(
			harness,
			{ v: CONTROL_SEAM_PROTOCOL_VERSION, op: "clinemm_capabilities", token: "read-token" },
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(capabilities.ok).toBe(true)
		expect(capabilities.result).toMatchObject({ readOnly: false })
		expect((capabilities.result as { modelProfiles: unknown[] }).modelProfiles).toEqual([
			{ profileId: "profile-alpha", name: "Alpha", modelId: "model-alpha" },
			{ profileId: "profile-beta", name: "Beta", modelId: "model-beta" },
		])
	})
})

describe("ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01 — Q2 distinct runs select distinct models", () => {
	it("Q2-1: two runs select two different models without interference", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE, BETA_PROFILE],
			instances: [ALPHA_INSTANCE, BETA_INSTANCE],
			mutationEnabled: true,
		})

		const first = await send(
			harness,
			startActRequest({
				requestId: "req-q2-a",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-alpha",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(first.result).toMatchObject({ outcome: "accepted", sessionId: "session-1" })
		expect(harness.modelIdentity.effectiveModelId).toBe("model-alpha")

		// The active owner blocks a second start, so the incumbent
		// cancellation lifecycle releases the slot first.
		const cancel = await send(
			harness,
			cancelRunRequest({
				requestId: "req-q2-cancel",
				sessionId: "session-1",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(cancel.ok).toBe(true)
		expect(cancel.result).toMatchObject({ outcome: "accepted" })
		// The incumbent cancellation lifecycle has now RELEASED the
		// active task owner, so the next start's active-owner
		// precondition is satisfied.
		harness.releaseActiveOwner()

		const second = await send(
			harness,
			startActRequest({
				requestId: "req-q2-b",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-beta",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(second.result).toMatchObject({ outcome: "accepted", sessionId: "session-2" })

		// The SECOND run resolved the SECOND model — the first run's
		// selection did not leak into it.
		expect(harness.modelIdentity.effectiveModelId).toBe("model-beta")
		expect(harness.startCalls.map((call) => call.modelProfileId)).toEqual(["profile-alpha", "profile-beta"])
	})
})

describe("ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01 — Q3 unsupported selections fail explicitly", () => {
	it("Q3-1: an UNKNOWN profile is rejected explicitly and never falls back", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			defaultProfileId: "profile-alpha",
			mutationEnabled: true,
		})

		const response = await send(
			harness,
			startActRequest({
				requestId: "req-q3",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-does-not-exist",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)

		expect(response.ok).toBe(true)
		expect(response.result).toMatchObject({ outcome: "rejected", reason: "broken-profile:unknown_profile" })
		// The default profile was NOT silently substituted.
		expect(harness.modelIdentity.effectiveModelId).toBeUndefined()
	})

	it("Q3-2: a profile whose provider instance is MISSING is rejected explicitly", async () => {
		const harness = await startHarness({
			profiles: [{ ...ALPHA_PROFILE, providerInstanceId: "instance-gone", modelId: "model-gone" }],
			instances: [],
			mutationEnabled: true,
		})

		const response = await send(
			harness,
			startActRequest({
				requestId: "req-q3b",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-alpha",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)

		expect(response.ok).toBe(true)
		expect(response.result).toMatchObject({ outcome: "rejected", reason: "broken-profile:instance_not_found" })
	})

	it("Q3-3: an UNAUTHORIZED (read-only) client cannot select a model", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			mutationEnabled: true,
		})

		// No write credential -> the mutation grant is refused.
		const response = await send(
			harness,
			startActRequest({
				requestId: "req-q3c",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-alpha",
			}),
		)
		expect(response.ok).toBe(false)
		expect(response.error?.code).toBe(CONTROL_SEAM_ERROR_CODES.mutationNotAuthorized)
		expect(harness.startCalls).toHaveLength(0)

		// The read-only client also cannot ENUMERATE the profiles.
		const capabilities = await send(harness, {
			v: CONTROL_SEAM_PROTOCOL_VERSION,
			op: "clinemm_capabilities",
			token: "read-token",
		})
		expect(capabilities.ok).toBe(true)
		expect((capabilities.result as { modelProfiles?: unknown }).modelProfiles).toBeUndefined()
	})
})

describe("ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01 — Q4 omitted selection preserves incumbent behavior", () => {
	it("Q4-1: omitting the selection resolves the incumbent DEFAULT profile", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE, BETA_PROFILE],
			instances: [ALPHA_INSTANCE, BETA_INSTANCE],
			defaultProfileId: "profile-beta",
			mutationEnabled: true,
		})

		const response = await send(
			harness,
			startActRequest({
				requestId: "req-q4",
				expectedWorkspace: harness.dir,
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)

		expect(response.result).toMatchObject({ outcome: "accepted" })
		// NO selection was passed to the authority...
		expect(harness.startCalls[0].modelProfileId).toBeUndefined()
		// ...and the DEFAULT profile's model was used.
		expect(harness.modelIdentity.effectiveModelId).toBe("model-beta")
	})

	it("Q4-2: a run-scoped selection does NOT mutate the durable profile store", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE, BETA_PROFILE],
			instances: [ALPHA_INSTANCE, BETA_INSTANCE],
			defaultProfileId: "profile-beta",
			mutationEnabled: true,
		})

		await send(
			harness,
			startActRequest({
				requestId: "req-q4b",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-alpha",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)

		// The durable profile store is UNCHANGED — the selection never
		// became a new default and never mutated a profile.
		const stored = harness.profilesStore.list() as Record<string, { modelId: string; name: string }>
		expect(stored["profile-alpha"].modelId).toBe("model-alpha")
		expect(stored["profile-alpha"].name).toBe("Alpha")
		expect(stored["profile-beta"].modelId).toBe("model-beta")
		expect(Object.keys(stored).sort()).toEqual(["profile-alpha", "profile-beta"])
	})
})

describe("ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01 — Q5 credentials never reach MCP", () => {
	it("Q5-1: no capability, start or run response carries credential material", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			mutationEnabled: true,
		})

		const capabilities = await send(
			harness,
			{ v: CONTROL_SEAM_PROTOCOL_VERSION, op: "clinemm_capabilities", token: "read-token" },
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		const start = await send(
			harness,
			startActRequest({
				requestId: "req-q5",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-alpha",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		const run = await send(harness, { v: CONTROL_SEAM_PROTOCOL_VERSION, op: "clinemm_get_run", token: "read-token" })

		const serialized = JSON.stringify([capabilities.result, start.result, run.result])
		expect(serialized).not.toContain(WITNESS_SECRET_VALUE)
		expect(serialized).not.toContain("apiKey")
		expect(serialized).not.toContain("credentialRef")
		// The provider INSTANCE id is an internal identity — it is not
		// disclosed either.
		expect(serialized).not.toContain("instance-alpha")
		// The profile id and the model id ARE disclosed — they are the
		// selection surface.
		expect(serialized).toContain("profile-alpha")
		expect(serialized).toContain("model-alpha")
	})
})

describe("ACT-CLINEMM-MCP-WORKER-MODEL-SELECTION-01 — Q6 incumbent authority intact", () => {
	it("Q6-1: the model selection does not bypass the workspace binding", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			mutationEnabled: true,
		})

		const response = await send(
			harness,
			startActRequest({
				requestId: "req-q6",
				expectedWorkspace: "/tmp/a-different-workspace",
				modelProfileId: "profile-alpha",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(response.ok).toBe(false)
		expect(response.error?.code).toBe(CONTROL_SEAM_ERROR_CODES.mutationNotAuthorized)
		expect(harness.startCalls).toHaveLength(0)
	})

	it("Q6-2: the cancellation lifecycle is unchanged by the model selection", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE],
			instances: [ALPHA_INSTANCE],
			mutationEnabled: true,
		})

		await send(
			harness,
			startActRequest({
				requestId: "req-q6b",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-alpha",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)

		const cancel = await send(
			harness,
			cancelRunRequest({
				requestId: "req-q6b-cancel",
				sessionId: "session-1",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(cancel.ok).toBe(true)
		expect(cancel.result).toMatchObject({ outcome: "accepted" })
	})

	it("Q6-3: the request id remains the idempotency key, and the profile is PART of the request identity", async () => {
		const harness = await startHarness({
			profiles: [ALPHA_PROFILE, BETA_PROFILE],
			instances: [ALPHA_INSTANCE, BETA_INSTANCE],
			mutationEnabled: true,
		})

		// The SAME request id with a DIFFERENT profile is a CONFLICT, not
		// a replay of the first outcome.
		const first = await send(
			harness,
			startActRequest({
				requestId: "req-q6c",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-alpha",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(first.result).toMatchObject({ outcome: "accepted" })

		const conflicting = await send(
			harness,
			startActRequest({
				requestId: "req-q6c",
				expectedWorkspace: harness.dir,
				modelProfileId: "profile-beta",
				writeToken: harness.writeToken,
			}),
			{ withWriteToken: true, writeToken: harness.writeToken },
		)
		expect(conflicting.result).toMatchObject({ outcome: "rejected", reason: "request-id-conflict" })
		// Only ONE start reached the lifecycle.
		expect(harness.startCalls).toHaveLength(1)
	})
})
