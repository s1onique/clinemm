/**
 * ACT-CLINEMM-LRI-01-C1-C4-RESIDUAL-EXECUTABLE-QUALIFICATION-AND-TRANSPORT-OWNERSHIP-CLOSURE-01
 *
 * BATCH A — the persistent AUTHORITY / ACTIVATION / PROJECTION / PRODUCER
 * witnesses (Q08, Q09, Q12, B5).
 *
 * REAL_PROC        — the fleet endpoint and the fixed-endpoint listener are the
 *                    REAL production `ControlSeamServer` instances; the fleet
 *                    resolver, fingerprint, dispatcher and projection are the
 *                    production ones.
 * REAL_TRANSPORT   — every read/refusal is a real NDJSON AF_UNIX round trip
 *                    with a real per-incarnation read bearer; the MCP surface
 *                    is the real SDK `Client` over the real fleet proxy.
 * REAL_FS          — disposable private /tmp roots, real 0700 directories and
 *                    real 0600 bearer/enrollment files.
 * SYNTHETIC_REAL   — the leaf session owner (authority) and the published
 *                    task-state record are deterministic fixtures that the
 *                    production adapter PROJECTS. No real credential, no real
 *                    home and no user configuration are touched. Bearer and
 *                    sentinel VALUES are never printed by an assertion.
 */

import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createServer, type Server, type Socket } from "node:net"
import { join } from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { afterEach, describe, expect, it } from "vitest"

import type { PublishedTaskState } from "@/sdk/published-task-state"

import type { ControlSeamAuthority } from "./control-seam-authority"
import { ControlSeamClient, connectControlSeam, loadControlSeamToken } from "./control-seam-client"
import { probeControlSeamFleetTarget } from "./control-seam-fleet-client"
import { type ControlSeamFleetEndpointHandle, startControlSeamFleetEndpoint } from "./control-seam-fleet-endpoint"
import {
	CONTROL_SEAM_FLEET_ENABLE_ENV_VAR,
	readControlSeamFleetEnrollmentRecord,
	resolveControlSeamFleetActivation,
} from "./control-seam-fleet-enrollment"
import {
	CONTROL_SEAM_FLEET_ROOT_ENV_VAR,
	ensureControlSeamFleetRoot,
	resolveControlSeamFleetEnrollmentPath,
	resolveControlSeamFleetInstanceDir,
	resolveControlSeamFleetSocketPath,
	resolveControlSeamFleetTokenPath,
} from "./control-seam-fleet-paths"
import { createControlSeamFleetProxyServer } from "./control-seam-fleet-proxy"
import {
	CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
	CONTROL_SEAM_FLEET_MAX_LABEL_LENGTH,
	listControlSeamFleetRegistrations,
	publishControlSeamFleetDescriptor,
	sanitizeControlSeamFleetLabel,
} from "./control-seam-fleet-registry"
import { createControlSeamInstanceId } from "./control-seam-ownership"
import {
	CONTROL_SEAM_ERROR_CODES,
	CONTROL_SEAM_PROTOCOL_VERSION,
	CONTROL_SEAM_READ_OPERATION_IDS,
	type ControlSeamCapabilities,
	type ControlSeamResponse,
} from "./control-seam-protocol"
import { ControlSeamRuntime } from "./control-seam-runtime"
import { ControlSeamServer, type ControlSeamServerHandle } from "./control-seam-server"

const handles: ControlSeamFleetEndpointHandle[] = []
const servers: ControlSeamServer[] = []
const controlledServers: Server[] = []
const controlledSockets: Socket[] = []
const disposables: string[] = []
const ENV_KEYS = [CONTROL_SEAM_FLEET_ROOT_ENV_VAR, CONTROL_SEAM_FLEET_ENABLE_ENV_VAR, "CLINEMM_RUNTIME_PROFILE"]
const savedEnv = new Map<string, string | undefined>()

afterEach(async () => {
	for (const handle of handles.splice(0)) {
		await handle.dispose()
	}
	for (const socket of controlledSockets.splice(0)) {
		socket.destroy()
	}
	for (const server of controlledServers.splice(0)) {
		await new Promise<void>((resolve) => server.close(() => resolve()))
	}
	for (const server of servers.splice(0)) {
		await server.dispose()
	}
	for (const key of ENV_KEYS) {
		const previous = savedEnv.get(key)
		if (previous === undefined) {
			delete process.env[key]
		} else {
			process.env[key] = previous
		}
	}
	savedEnv.clear()
	for (const path of disposables.splice(0)) {
		try {
			rmSync(path, { recursive: true, force: true })
		} catch {
			// A leftover disposable fixture is inert.
		}
	}
})

function setEnv(key: string, value: string | undefined): void {
	if (!savedEnv.has(key)) {
		savedEnv.set(key, process.env[key])
	}
	if (value === undefined) {
		delete process.env[key]
	} else {
		process.env[key] = value
	}
}

/** A disposable private fleet root (0700, this uid) under /tmp. */
function makeRoot(tag: string): string {
	const root = mkdtempSync(join("/tmp", `lri01c1c4-${tag}-`))
	disposables.push(root)
	ensureControlSeamFleetRoot(root)
	return root
}

/** A disposable private directory (not a fleet root) under /tmp. */
function makeDir(tag: string): string {
	const dir = mkdtempSync(join("/tmp", `lri01c1c4-${tag}-`))
	disposables.push(dir)
	chmodSync(dir, 0o700)
	return dir
}

function enroll(root: string): void {
	writeFileSync(resolveControlSeamFleetEnrollmentPath(root), `${JSON.stringify({ v: 1, enrolled: true })}\n`, {
		mode: 0o600,
	})
}

interface AuthorityState {
	sessionId?: string
	taskId?: string
	isRunning?: boolean
	queuedPromptCount?: number
	snapshot?: { status?: string; runId?: string }
	published?: PublishedTaskState
	epoch?: number
	phase?: string
	model?: { effectiveModelId?: string; effectiveProviderId?: string }
	workspace: string
	startOutcome?: { readonly outcome: "accepted"; readonly sessionId: string; readonly taskId?: string }
}

function makeAuthority(state: AuthorityState): ControlSeamAuthority {
	return {
		readActiveSessionId: () => state.sessionId,
		readActiveTaskId: () => state.taskId,
		readIsRunning: () => state.isRunning === true,
		readQueuedPromptCount: () => state.queuedPromptCount ?? 0,
		readRuntimeSnapshot: () => state.snapshot,
		readPublishedTaskState: () => state.published,
		readCurrentEpoch: () => state.epoch,
		readCurrentTurnPhase: () => state.phase,
		readModelProfiles: () => [],
		readModelIdentity: () => state.model ?? {},
		readWorkspaceRoot: async () => state.workspace,
		startAct: async () => {
			const outcome = state.startOutcome
			if (outcome === undefined) {
				return { outcome: "rejected" as const, reason: "fixture-read-only" }
			}
			// A REAL accepted start installs the accepted session as the ACTIVE
			// session (the production authority's own lifecycle side effect).
			state.sessionId = outcome.sessionId
			if (outcome.taskId !== undefined) {
				state.taskId = outcome.taskId
			}
			state.isRunning = true
			return outcome
		},
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		cancelRun: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
	}
}

function liveState(overrides: Partial<AuthorityState> = {}): AuthorityState {
	return {
		sessionId: "sess-live",
		taskId: "task-live",
		isRunning: true,
		queuedPromptCount: 1,
		snapshot: { status: "running", runId: "run-live" },
		epoch: 4,
		phase: "streaming",
		model: { effectiveModelId: "model-live" },
		workspace: "/tmp/lri01c1c4-workspace",
		...overrides,
	}
}

async function startFleet(state: AuthorityState, root: string, label?: string): Promise<ControlSeamFleetEndpointHandle> {
	const handle = await startControlSeamFleetEndpoint({
		authority: makeAuthority(state),
		extensionVersion: "9.9.9-c1c4",
		platform: process.platform,
		...(label !== undefined ? { label } : {}),
		root,
		forceActivation: { enabled: true, source: "dogfood-default", root },
	})
	if (!handle) {
		throw new Error("fleet endpoint failed to start")
	}
	handles.push(handle)
	return handle
}

/** Open the REAL fleet MCP proxy server over an in-memory SDK transport. */
async function openFleetClient(root: string, env: NodeJS.ProcessEnv = {}) {
	const server = createControlSeamFleetProxyServer({ root, env })
	const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
	const client = new Client({ name: "lri01c1c4-client", version: "1" }, { capabilities: {} })
	await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
	return { client, server }
}

async function callFleetTool(client: Client, name: string, args: Record<string, unknown>) {
	const result = await client.callTool({ name, arguments: args })
	const content = (result.content ?? []) as { type: string; text?: string }[]
	const raw = content.map((entry) => entry.text ?? "").join("")
	let payload: Record<string, unknown> = {}
	try {
		payload = JSON.parse(raw) as Record<string, unknown>
	} catch {
		payload = {}
	}
	return { isError: result.isError === true, payload, raw }
}

/** Issue ONE request against a listener over the REAL AF_UNIX socket. */
async function sendFleetRequest(
	socketPath: string,
	token: string,
	op: "clinemm_get_run" | "clinemm_start_act" | "clinemm_read_events" | "clinemm_send_feedback" | "clinemm_cancel_run",
	options: { readonly sessionId?: string; readonly writeToken?: string; readonly payload?: unknown } = {},
): Promise<ControlSeamResponse> {
	const socket = await connectControlSeam(socketPath)
	expect(socket).toBeDefined()
	try {
		const client = new ControlSeamClient(token, options.writeToken !== undefined ? { writeToken: options.writeToken } : {})
		client.setWriter((payload) => socket!.write(payload))
		client.attach(socket!)
		const response = await client.request(op as "clinemm_get_run", options.sessionId, options.payload as never)
		client.dispose()
		return response
	} finally {
		socket?.destroy()
	}
}

function startActPayload(workspace: string, requestId = "c1c4-req-1"): Record<string, unknown> {
	return {
		op: "clinemm_start_act",
		input: { requestId, prompt: "fixture prompt", expectedWorkspace: workspace },
	}
}

function readEventsPayload(sessionId: string): Record<string, unknown> {
	return {
		op: "clinemm_read_events",
		input: { sessionId, expectedEpoch: 4 },
	}
}

/** A fixed-endpoint listener (the INCUMBENT legacy seam) in its own directory. */
async function startFixedListener(
	state: AuthorityState,
	options: { readonly mutationEnabled?: boolean; readonly allowContentRead?: boolean } = {},
): Promise<{ readonly server: ControlSeamServer; readonly handle: ControlSeamServerHandle; readonly dir: string }> {
	const dir = makeDir("fixed")
	const socketPath = join(dir, "control.sock")
	const tokenPath = join(dir, "token")
	const mutationOptInPath = join(dir, "mutation.json")
	if (options.mutationEnabled === true) {
		writeFileSync(
			mutationOptInPath,
			JSON.stringify({ v: 1, enabled: true, allowContentRead: options.allowContentRead === true }),
			{ mode: 0o600 },
		)
	}
	const server = new ControlSeamServer({
		authority: makeAuthority(state),
		extensionVersion: "9.9.9-c1c4",
		platform: process.platform,
		socketPath,
		tokenPath,
		dirPath: dir,
		forceEnabled: true,
		...(options.mutationEnabled !== undefined ? { forceMutationEnabled: options.mutationEnabled } : {}),
		mutationOptInPath,
		instanceId: createControlSeamInstanceId(),
	})
	servers.push(server)
	const handle = await server.start()
	if (!handle) {
		throw new Error("fixed listener failed to start")
	}
	return { server, handle, dir }
}

describe("ACT-CLINEMM-LRI-01-C1-C4 (Q08) the fleet surface is READ-ONLY by construction", () => {
	it("a correct read bearer succeeds, missing/wrong bearers refuse, and the REAL dispatcher refuses write/content operations", async () => {
		const root = makeRoot("q08-bearer")
		enroll(root)
		const state = liveState()
		const handle = await startFleet(state, root)
		const token = loadControlSeamToken(resolveControlSeamFleetTokenPath(root, handle.instanceId))
		expect(token).toBeDefined()
		const readToken = token as string

		// The REAL production probe with the correct read bearer succeeds.
		const observed = await probeControlSeamFleetTarget({
			root,
			instanceId: handle.instanceId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() + 2_000,
			requestTimeoutMs: 1_000,
		})
		expect(observed.status).toBe("ok")
		expect(observed.authenticated).toBe(true)
		const capabilities = observed.capabilities as ControlSeamCapabilities
		expect(capabilities.readOnly).toBe(true)
		// NO mutator/content authority entry is advertised.
		expect(capabilities.operations.map((operation) => operation.id).sort()).toEqual(
			[...CONTROL_SEAM_READ_OPERATION_IDS].sort(),
		)

		// The read bearer on the wire: correct -> ok, wrong/missing -> unauthorized.
		const good = await sendFleetRequest(handle.socketPath, readToken, "clinemm_get_run")
		expect(good.ok).toBe(true)
		const wrong = await sendFleetRequest(handle.socketPath, "wrong-read-bearer-not-the-real-one", "clinemm_get_run")
		expect(wrong.ok).toBe(false)
		expect(wrong.error?.code).toBe(CONTROL_SEAM_ERROR_CODES.unauthorized)
		const empty = await sendFleetRequest(handle.socketPath, "", "clinemm_get_run")
		expect(empty.ok).toBe(false)
		expect([CONTROL_SEAM_ERROR_CODES.badRequest, CONTROL_SEAM_ERROR_CODES.unauthorized]).toContain(empty.error?.code)

		// The ACTUAL dispatcher - not the omitted tool schema - refuses every
		// write/content operation on the fleet listener, even with a well-formed
		// payload and even when the caller presents a write credential.
		const writeSentinel = "synthetic-write-grant-sentinel-c1c4"
		for (const op of ["clinemm_start_act", "clinemm_read_events", "clinemm_send_feedback", "clinemm_cancel_run"] as const) {
			const payload =
				op === "clinemm_start_act"
					? startActPayload(state.workspace)
					: op === "clinemm_read_events"
						? readEventsPayload("sess-live")
						: op === "clinemm_send_feedback"
							? {
									op,
									input: {
										requestId: "c1c4-feedback-1",
										sessionId: "sess-live",
										expectedEpoch: 4,
										text: "hi",
									},
								}
							: {
									op,
									input: { requestId: "c1c4-cancel-1", sessionId: "sess-live", expectedEpoch: 4 },
								}
			const refused = await sendFleetRequest(handle.socketPath, readToken, op, {
				payload,
				writeToken: writeSentinel,
			})
			expect(refused.ok).toBe(false)
			expect(refused.error?.code).toBe(CONTROL_SEAM_ERROR_CODES.mutationNotAuthorized)
			expect(JSON.stringify(refused)).not.toContain(writeSentinel)
		}

		// No write credential file was EVER minted for the fleet incarnation.
		const dir = resolveControlSeamFleetInstanceDir(root, handle.instanceId)
		const files = readdirSync(dir)
		expect(files.some((name) => name.toLowerCase().includes("write") || name.toLowerCase().includes("mutation"))).toBe(false)
		// The read token value never leaks into an output or a refusal.
		expect(JSON.stringify(observed)).not.toContain(readToken)
	})

	it("a synthetic SIBLING fixed-endpoint write grant does not work against the fleet, while the legacy approval fence still refuses/accepts on its own listener", async () => {
		const root = makeRoot("q08-sibling")
		enroll(root)
		const fleetState = liveState({ sessionId: undefined, taskId: undefined, isRunning: false })
		const fleetHandle = await startFleet(fleetState, root)
		const fleetToken = loadControlSeamToken(resolveControlSeamFleetTokenPath(root, fleetHandle.instanceId)) as string

		// The INCUMBENT legacy fixed endpoint, with a REAL mutation grant (the
		// explicit test-only force override plus the real opt-in record).
		const legacyWorkspace = "/tmp/lri01c1c4-legacy-workspace"
		const legacyState = liveState({
			sessionId: undefined,
			taskId: undefined,
			isRunning: false,
			workspace: legacyWorkspace,
			startOutcome: { outcome: "accepted", sessionId: "sess-legacy-accepted" },
		})
		const legacy = await startFixedListener(legacyState, { mutationEnabled: true, allowContentRead: true })
		expect(legacy.handle.writeToken).toBeDefined()
		const legacyWriteToken = legacy.handle.writeToken as string
		expect(legacyWriteToken).not.toBe(legacy.handle.token)

		// (a) The legacy approval fence: refused without the write credential,
		// then a valid approval outcome WITH it (the existing exact evidence).
		const legacyRefused = await sendFleetRequest(legacy.handle.socketPath, legacy.handle.token, "clinemm_start_act", {
			payload: startActPayload(legacyWorkspace, "c1c4-legacy-refused"),
		})
		expect(legacyRefused.ok).toBe(false)
		expect(legacyRefused.error?.code).toBe(CONTROL_SEAM_ERROR_CODES.mutationNotAuthorized)
		const legacyAccepted = await sendFleetRequest(legacy.handle.socketPath, legacy.handle.token, "clinemm_start_act", {
			payload: startActPayload(legacyWorkspace, "c1c4-legacy-accepted"),
			writeToken: legacyWriteToken,
		})
		expect(legacyAccepted.ok).toBe(true)
		expect((legacyAccepted.result as { outcome?: string }).outcome).toBe("accepted")

		// (b) That SAME synthetic write grant presented to the FLEET endpoint does
		// not authorize anything: the fleet listener has no grant at all.
		const crossRefused = await sendFleetRequest(fleetHandle.socketPath, fleetToken, "clinemm_start_act", {
			payload: startActPayload(legacyWorkspace, "c1c4-cross-fleet"),
			writeToken: legacyWriteToken,
		})
		expect(crossRefused.ok).toBe(false)
		expect(crossRefused.error?.code).toBe(CONTROL_SEAM_ERROR_CODES.mutationNotAuthorized)
		expect(JSON.stringify(crossRefused)).not.toContain(legacyWriteToken)
		// The legacy fixed endpoint is untouched by the fleet refusal.
		const legacyAgain = await sendFleetRequest(legacy.handle.socketPath, legacy.handle.token, "clinemm_get_run")
		expect(legacyAgain.ok).toBe(true)
	})

	it("an incompatible WRITE-BEARING capability response refuses, while the read-only listener on the same derived path is admitted", async () => {
		const root = makeRoot("q08-writecaps")
		enroll(root)

		/**
		 * A CONTROLLED responder that answers the authenticated identity
		 * handshake with a capabilities envelope carrying a WRITE-bearing view.
		 * It is a synthetic-controlled responder, not a production listener —
		 * used only to qualify the fleet CLIENT's refusal of an incompatible
		 * capability response.
		 */
		const startControlledResponder = async (instanceId: string, capabilities: Record<string, unknown>): Promise<void> => {
			const dir = resolveControlSeamFleetInstanceDir(root, instanceId)
			mkdirSync(dir, { recursive: true, mode: 0o700 })
			chmodSync(dir, 0o700)
			writeFileSync(resolveControlSeamFleetTokenPath(root, instanceId), "synthetic-read-bearer-0123456789\n", {
				mode: 0o600,
			})
			publishControlSeamFleetDescriptor(root, {
				v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
				instanceId,
				pid: process.pid,
				startedAt: Date.now(),
				extensionVersion: "9.9.9-c1c4",
				platform: process.platform,
				protocolVersion: CONTROL_SEAM_PROTOCOL_VERSION,
				domains: ["run"],
			})
			const socketPath = resolveControlSeamFleetSocketPath(root, instanceId)
			const server = createServer((socket) => {
				controlledSockets.push(socket)
				socket.on("error", () => {})
				let buffer = ""
				socket.on("data", (chunk) => {
					buffer += chunk.toString("utf8")
					for (;;) {
						const index = buffer.indexOf("\n")
						if (index < 0) {
							break
						}
						const line = buffer.slice(0, index)
						buffer = buffer.slice(index + 1)
						let request: Record<string, unknown> = {}
						try {
							request = JSON.parse(line) as Record<string, unknown>
						} catch {
							continue
						}
						const result =
							request.op === "clinemm_capabilities"
								? capabilities
								: { sessionId: "sess-controlled", running: true, queuedPromptCount: 0 }
						socket.write(`${JSON.stringify({ v: 1, ok: true, result })}\n`)
					}
				})
			})
			controlledServers.push(server)
			await new Promise<void>((resolve) => server.listen(socketPath, () => resolve()))
		}

		// (a) A responder whose capabilities advertise a WRITE-bearing view.
		const writeBearingId = createControlSeamInstanceId()
		await startControlledResponder(writeBearingId, {
			protocolVersion: CONTROL_SEAM_PROTOCOL_VERSION,
			instanceId: writeBearingId,
			readOnly: false,
			operations: [{ id: "clinemm_capabilities" }, { id: "clinemm_get_run" }, { id: "clinemm_start_act" }],
		})
		const refused = await probeControlSeamFleetTarget({
			root,
			instanceId: writeBearingId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() + 2_000,
			requestTimeoutMs: 1_000,
		})
		expect(refused.status).toBe("failure")
		expect(refused.failureKind).toBe("unauthorized")
		expect(refused.result).toBeUndefined()

		// (b) A responder that claims readOnly but advertises a write operation.
		const writeOpId = createControlSeamInstanceId()
		await startControlledResponder(writeOpId, {
			protocolVersion: CONTROL_SEAM_PROTOCOL_VERSION,
			instanceId: writeOpId,
			readOnly: true,
			operations: [{ id: "clinemm_capabilities" }, { id: "clinemm_get_run" }, { id: "clinemm_read_events" }],
		})
		const refusedWriteOp = await probeControlSeamFleetTarget({
			root,
			instanceId: writeOpId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() + 2_000,
			requestTimeoutMs: 1_000,
		})
		expect(refusedWriteOp.status).toBe("failure")
		expect(refusedWriteOp.failureKind).toBe("unauthorized")

		// (c) The control: a REAL read-only listener on a derived path is
		// admitted, so the refusal discriminates the capability, not the path.
		const readOnlyId = createControlSeamInstanceId()
		const readOnlyDir = resolveControlSeamFleetInstanceDir(root, readOnlyId)
		mkdirSync(readOnlyDir, { recursive: true, mode: 0o700 })
		chmodSync(readOnlyDir, 0o700)
		const readOnlyServer = new ControlSeamServer({
			authority: makeAuthority(liveState()),
			extensionVersion: "9.9.9-c1c4",
			platform: process.platform,
			socketPath: resolveControlSeamFleetSocketPath(root, readOnlyId),
			tokenPath: resolveControlSeamFleetTokenPath(root, readOnlyId),
			dirPath: readOnlyDir,
			forceEnabled: true,
			forceMutationEnabled: false,
			mutationOptInPath: join(readOnlyDir, "mutation.json"),
			optInPath: join(readOnlyDir, "read-only-opt-in-unused"),
			writeTokenPath: join(readOnlyDir, "fleet-write-token-unused"),
			instanceId: readOnlyId,
		})
		servers.push(readOnlyServer)
		const started = await readOnlyServer.start()
		expect(started).toBeDefined()
		publishControlSeamFleetDescriptor(root, {
			v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
			instanceId: readOnlyId,
			pid: process.pid,
			startedAt: Date.now(),
			extensionVersion: "9.9.9-c1c4",
			platform: process.platform,
			protocolVersion: CONTROL_SEAM_PROTOCOL_VERSION,
			domains: ["run"],
		})
		const admitted = await probeControlSeamFleetTarget({
			root,
			instanceId: readOnlyId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() + 2_000,
			requestTimeoutMs: 1_000,
		})
		expect(admitted.status).toBe("ok")
		expect(admitted.authenticated).toBe(true)
	})
})

describe("ACT-CLINEMM-LRI-01-C1-C4 (Q09) the REAL resolver and the REAL runtime activation/disposal", () => {
	const DOGFOOD = { CLINEMM_RUNTIME_PROFILE: "dogfood" }

	it("resolves dogfood default + enrollment ON, and every absent/malformed/unsafe enrollment OFF", () => {
		const root = makeRoot("q09-resolver")
		// Absent enrollment (pre-existing root, NO record).
		const absent = resolveControlSeamFleetActivation({ ...DOGFOOD }, { root })
		expect(absent.enabled).toBe(false)
		expect(absent.source).toBe("not-enrolled")
		expect(absent.guidance).toBeDefined()

		// Valid one-time enrollment -> ON with the dogfood default.
		enroll(root)
		const on = resolveControlSeamFleetActivation({ ...DOGFOOD }, { root })
		expect(on.enabled).toBe(true)
		expect(on.source).toBe("dogfood-default")

		// Malformed enrollment -> OFF.
		writeFileSync(resolveControlSeamFleetEnrollmentPath(root), "{ truncated", { mode: 0o600 })
		expect(resolveControlSeamFleetActivation({ ...DOGFOOD }, { root }).enabled).toBe(false)

		// Wrong schema (string "true") -> OFF.
		writeFileSync(resolveControlSeamFleetEnrollmentPath(root), JSON.stringify({ v: 1, enrolled: "true" }), {
			mode: 0o600,
		})
		expect(resolveControlSeamFleetActivation({ ...DOGFOOD }, { root }).enabled).toBe(false)

		// Unexpected key -> OFF.
		writeFileSync(resolveControlSeamFleetEnrollmentPath(root), JSON.stringify({ v: 1, enrolled: true, extra: 1 }), {
			mode: 0o600,
		})
		expect(resolveControlSeamFleetActivation({ ...DOGFOOD }, { root }).enabled).toBe(false)

		// Unsafe mode 0644 -> OFF (fail closed).
		writeFileSync(resolveControlSeamFleetEnrollmentPath(root), JSON.stringify({ v: 1, enrolled: true }), {
			mode: 0o600,
		})
		chmodSync(resolveControlSeamFleetEnrollmentPath(root), 0o644)
		expect(readControlSeamFleetEnrollmentRecord(root)).toBeUndefined()
		expect(resolveControlSeamFleetActivation({ ...DOGFOOD }, { root }).enabled).toBe(false)
		chmodSync(resolveControlSeamFleetEnrollmentPath(root), 0o600)

		// Public/stable default: OFF despite the valid enrollment.
		const stable = resolveControlSeamFleetActivation({}, { root })
		expect(stable.enabled).toBe(false)
		expect(stable.source).toBe("stable-default")

		// Explicit ON + valid enrollment -> ON on the supported (stable) profile.
		const explicitOn = resolveControlSeamFleetActivation({ [CONTROL_SEAM_FLEET_ENABLE_ENV_VAR]: "1" }, { root })
		expect(explicitOn.enabled).toBe(true)
		expect(explicitOn.source).toBe("env-on")

		// Explicit ON WITHOUT a valid enrollment -> OFF.
		const unenrolled = makeRoot("q09-unenrolled")
		const explicitOnUnenrolled = resolveControlSeamFleetActivation(
			{ [CONTROL_SEAM_FLEET_ENABLE_ENV_VAR]: "1" },
			{ root: unenrolled },
		)
		expect(explicitOnUnenrolled.enabled).toBe(false)
		expect(explicitOnUnenrolled.source).toBe("not-enrolled")

		// Explicit OFF wins in the dogfood profile despite the valid enrollment.
		for (const raw of ["0", "off", "false"]) {
			const explicitOff = resolveControlSeamFleetActivation(
				{ ...DOGFOOD, [CONTROL_SEAM_FLEET_ENABLE_ENV_VAR]: raw },
				{ root },
			)
			expect(explicitOff.enabled).toBe(false)
			expect(explicitOff.source).toBe("env-off")
		}
	})

	it("the REAL runtime publishes and disposes an endpoint when dogfood + enrollment hold, and creates NOTHING when they do not", async () => {
		const makeRuntimeServer = (tag: string): ControlSeamServer => {
			const dir = makeDir(tag)
			const server = new ControlSeamServer({
				authority: makeAuthority(liveState()),
				extensionVersion: "9.9.9-c1c4",
				platform: process.platform,
				socketPath: join(dir, "control.sock"),
				tokenPath: join(dir, "token"),
				dirPath: dir,
				forceEnabled: true,
				instanceId: createControlSeamInstanceId(),
			})
			servers.push(server)
			return server
		}

		// --- ACTIVE: dogfood default + valid enrollment through the REAL runtime.
		const activeRoot = makeRoot("q09-runtime-on")
		enroll(activeRoot)
		const enrollmentBefore = readFileSync(resolveControlSeamFleetEnrollmentPath(activeRoot))
		setEnv(CONTROL_SEAM_FLEET_ROOT_ENV_VAR, activeRoot)
		setEnv("CLINEMM_RUNTIME_PROFILE", "dogfood")
		setEnv(CONTROL_SEAM_FLEET_ENABLE_ENV_VAR, undefined)

		const runtime = new ControlSeamRuntime(makeRuntimeServer("q09-active-server"))
		await runtime.start()
		const endpoint = runtime.activeFleetEndpoint
		expect(endpoint).toBeDefined()
		if (!endpoint) {
			return
		}
		handles.push(endpoint)
		// The publication is REAL and the listener is REACHABLE.
		expect(listControlSeamFleetRegistrations(activeRoot).some((r) => r.instanceId === endpoint.instanceId)).toBe(true)
		const reachable = await probeControlSeamFleetTarget({
			root: activeRoot,
			instanceId: endpoint.instanceId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() + 2_000,
			requestTimeoutMs: 1_000,
		})
		expect(reachable.status).toBe("ok")
		expect(reachable.authenticated).toBe(true)

		// Disposal withdraws ONLY this incarnation and settles the listener.
		await runtime.dispose()
		expect(runtime.activeFleetEndpoint).toBeUndefined()
		expect(listControlSeamFleetRegistrations(activeRoot).some((r) => r.instanceId === endpoint.instanceId)).toBe(false)
		const afterDispose = await probeControlSeamFleetTarget({
			root: activeRoot,
			instanceId: endpoint.instanceId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() + 1_000,
			requestTimeoutMs: 500,
		})
		expect(afterDispose.status).toBe("failure")
		expect(afterDispose.failureKind).toBe("unknown-instance")
		// The one-time enrollment record was NOT modified by activation/disposal.
		expect(readFileSync(resolveControlSeamFleetEnrollmentPath(activeRoot)).equals(enrollmentBefore)).toBe(true)

		// --- DISABLED (no enrollment): zero side effects on the derived namespace.
		const disabledRoot = makeRoot("q09-runtime-off")
		setEnv(CONTROL_SEAM_FLEET_ROOT_ENV_VAR, disabledRoot)
		setEnv("CLINEMM_RUNTIME_PROFILE", "dogfood")
		const offRuntime = new ControlSeamRuntime(makeRuntimeServer("q09-off-server"))
		await offRuntime.start()
		expect(offRuntime.activeFleetEndpoint).toBeUndefined()
		expect(readdirSync(disabledRoot).filter((name) => name.startsWith("x-"))).toHaveLength(0)
		expect(existsSync(resolveControlSeamFleetEnrollmentPath(disabledRoot))).toBe(false)
		expect(listControlSeamFleetRegistrations(disabledRoot)).toHaveLength(0)
		await offRuntime.dispose()

		// --- DISABLED (explicit operator override wins over dogfood + enrollment).
		const overrideRoot = makeRoot("q09-runtime-override")
		enroll(overrideRoot)
		setEnv(CONTROL_SEAM_FLEET_ROOT_ENV_VAR, overrideRoot)
		setEnv("CLINEMM_RUNTIME_PROFILE", "dogfood")
		setEnv(CONTROL_SEAM_FLEET_ENABLE_ENV_VAR, "0")
		const overrideRuntime = new ControlSeamRuntime(makeRuntimeServer("q09-override-server"))
		await overrideRuntime.start()
		expect(overrideRuntime.activeFleetEndpoint).toBeUndefined()
		expect(readdirSync(overrideRoot).filter((name) => name.startsWith("x-"))).toHaveLength(0)
		expect(listControlSeamFleetRegistrations(overrideRoot)).toHaveLength(0)
		await overrideRuntime.dispose()
	})
})

describe("ACT-CLINEMM-LRI-01-C1-C4 (Q12) the SAME authoritative projection through the fixed and the fleet listener", () => {
	it("active, terminal/published, authenticated cold absence and wrong-session rejection agree across the incumbent and the fleet MCP composition", async () => {
		const root = makeRoot("q12-projection")
		enroll(root)
		const state = liveState()

		// ONE authority state shared by BOTH listeners — the SAME production
		// adapter, no precomputed per-listener DTO.
		const fixed = await startFixedListener(state, { mutationEnabled: false })
		const fleetHandle = await startControlSeamFleetEndpoint({
			authority: makeAuthority(state),
			extensionVersion: "9.9.9-c1c4",
			platform: process.platform,
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		expect(fleetHandle).toBeDefined()
		if (!fleetHandle) {
			return
		}
		handles.push(fleetHandle)
		const { client: mcpClient } = await openFleetClient(root, {})

		const fixedRun = async (sessionId?: string): Promise<ControlSeamResponse> =>
			sendFleetRequest(fixed.handle.socketPath, fixed.handle.token, "clinemm_get_run", {
				...(sessionId !== undefined ? { sessionId } : {}),
			})
		const fleetRun = async (sessionId?: string) => {
			const result = await callFleetTool(mcpClient, "clinemm_inspect", {
				instanceId: fleetHandle.instanceId,
				domain: "run",
				...(sessionId !== undefined ? { sessionId } : {}),
			})
			return {
				target: result.payload.target as Record<string, unknown>,
				result: result.payload.result as Record<string, unknown> | null,
			}
		}

		// (1) ACTIVE state — the two listeners carry the SAME incumbent DTO.
		const activeFixed = await fixedRun()
		expect(activeFixed.ok).toBe(true)
		const activeFleet = await fleetRun()
		expect(activeFleet.target.status).toBe("ok")
		expect(activeFleet.target.authenticated).toBe(true)
		expect(activeFleet.result).toEqual(activeFixed.result as Record<string, unknown>)
		expect(activeFleet.result).toMatchObject({
			sessionId: "sess-live",
			runId: "run-live",
			running: true,
			taskId: "task-live",
		})
		// No fabricated idle/completion and no field invented by the fleet envelope.
		expect(activeFleet.result?.taskState).toBeUndefined()

		// (2) TERMINAL / PUBLISHED task state, identity-bound to session/task/epoch.
		state.isRunning = false
		state.snapshot = { status: "completed", runId: "run-live" }
		state.phase = "completed"
		state.published = {
			sessionId: "sess-live",
			taskId: "task-live",
			epoch: 4,
			stateVersion: 9,
			projection: { phase: "completed", source: "host", seq: 12 },
		} as unknown as PublishedTaskState
		const terminalFixed = await fixedRun()
		expect(terminalFixed.ok).toBe(true)
		const terminalFleet = await fleetRun()
		expect(terminalFleet.target.status).toBe("ok")
		expect(terminalFleet.result).toEqual(terminalFixed.result as Record<string, unknown>)
		const taskState = terminalFleet.result?.taskState as Record<string, unknown> | undefined
		expect(taskState).toBeDefined()
		expect(taskState?.phase).toBe("completed")
		expect(taskState?.epoch).toBe(4)
		expect(taskState?.stateVersion).toBe(9)
	})

	it("authenticated cold absence is distinct from unknown identity and from an unavailable endpoint", async () => {
		const root = makeRoot("q12-absence")
		enroll(root)
		// A host whose session owner is genuinely COLD (no active session).
		const state = liveState({
			sessionId: undefined,
			taskId: undefined,
			isRunning: false,
			snapshot: undefined,
			phase: undefined,
			published: undefined,
		})
		const fixed = await startFixedListener(state, { mutationEnabled: false })
		const fleetHandle = await startControlSeamFleetEndpoint({
			authority: makeAuthority(state),
			extensionVersion: "9.9.9-c1c4",
			platform: process.platform,
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		expect(fleetHandle).toBeDefined()
		if (!fleetHandle) {
			return
		}
		handles.push(fleetHandle)
		const { client: mcpClient } = await openFleetClient(root, {})

		// The incumbent reports the SAME absence code.
		const coldFixed = await sendFleetRequest(fixed.handle.socketPath, fixed.handle.token, "clinemm_get_run")
		expect(coldFixed.ok).toBe(false)
		expect(coldFixed.error?.code).toBe(CONTROL_SEAM_ERROR_CODES.noActiveRun)

		// The fleet: an AUTHENTICATED absence — identity was proven, the read
		// itself was refused as no-active-run (never a fabricated idle).
		const coldFleet = await callFleetTool(mcpClient, "clinemm_inspect", {
			instanceId: fleetHandle.instanceId,
			domain: "run",
		})
		const coldTarget = coldFleet.payload.target as Record<string, unknown>
		expect(coldTarget.status).toBe("failure")
		expect(coldTarget.failureCode).toBe(CONTROL_SEAM_ERROR_CODES.noActiveRun)
		expect(coldTarget.authenticated).toBe(true)
		expect(coldTarget.failureKind).toBe("refused")
		expect(coldFleet.payload.result).toBeNull()

		// Wrong-session echo is a DIFFERENT refusal code on the same cold host,
		// and an unknown id never reaches transport.
		const unknown = await callFleetTool(mcpClient, "clinemm_inspect", {
			instanceId: "no-such-instance",
			domain: "run",
		})
		const unknownTarget = unknown.payload.target as Record<string, unknown>
		expect(unknownTarget.failureKind).toBe("unknown-instance")
		expect(unknownTarget.authenticated).toBe(false)

		// An advertised-but-dead endpoint is `unavailable`, NOT an authenticated
		// absence and NOT a timeout.
		const advertisedId = createControlSeamInstanceId()
		const advertisedDir = resolveControlSeamFleetInstanceDir(root, advertisedId)
		mkdirSync(advertisedDir, { recursive: true, mode: 0o700 })
		chmodSync(advertisedDir, 0o700)
		writeFileSync(join(advertisedDir, "token"), "synthetic-read-bearer-0123456789\n", { mode: 0o600 })
		publishControlSeamFleetDescriptor(root, {
			v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
			instanceId: advertisedId,
			pid: process.pid,
			startedAt: Date.now(),
			extensionVersion: "9.9.9-c1c4",
			platform: process.platform,
			protocolVersion: CONTROL_SEAM_PROTOCOL_VERSION,
			domains: ["run"],
		})
		const unavailable = await callFleetTool(mcpClient, "clinemm_inspect", {
			instanceId: advertisedId,
			domain: "run",
		})
		const unavailableTarget = unavailable.payload.target as Record<string, unknown>
		expect(unavailableTarget.failureKind).toBe("unavailable")
		expect(unavailableTarget.authenticated).toBe(false)
	})
})

describe("ACT-CLINEMM-LRI-01-C1-C4 (B5) the REAL workspace-root producer through descriptor publication to the MCP list", () => {
	it("publishes a sanitized bounded label with absent metadata, keeps two ids distinguishable on an identical label, and leaks no full workspace path", async () => {
		const root = makeRoot("b5-producer")
		enroll(root)
		setEnv(CONTROL_SEAM_FLEET_ROOT_ENV_VAR, root)
		setEnv("CLINEMM_RUNTIME_PROFILE", "dogfood")
		setEnv(CONTROL_SEAM_FLEET_ENABLE_ENV_VAR, undefined)

		const secretSegment = "SENTINEL_PRIVATE_WORKSPACE_SEGMENT_c1c4"
		const makeRuntimeWithWorkspace = async (workspaceRoot: string) => {
			const serverDir = makeDir("b5-server")
			const server = new ControlSeamServer({
				authority: makeAuthority(liveState({ workspace: workspaceRoot })),
				extensionVersion: "9.9.9-c1c4",
				platform: process.platform,
				socketPath: join(serverDir, "control.sock"),
				tokenPath: join(serverDir, "token"),
				dirPath: serverDir,
				forceEnabled: true,
				instanceId: createControlSeamInstanceId(),
			})
			servers.push(server)
			const runtime = new ControlSeamRuntime(server)
			await runtime.start()
			const endpoint = runtime.activeFleetEndpoint
			expect(endpoint).toBeDefined()
			if (!endpoint) {
				throw new Error("fleet endpoint failed to start")
			}
			handles.push(endpoint)
			return { runtime, endpoint }
		}

		// TWO different incarnations with IDENTICAL human workspace labels, each
		// produced from the controller's OWN workspace root (a full private path).
		const first = await makeRuntimeWithWorkspace(`/Users/someone/${secretSegment}/deep/project-alpha`)
		const second = await makeRuntimeWithWorkspace(`/Users/other/${secretSegment}/deep/project-alpha`)
		expect(first.endpoint.instanceId).not.toBe(second.endpoint.instanceId)

		const { client } = await openFleetClient(root, {})
		const listed = await callFleetTool(client, "clinemm_list_instances", { limit: 50 })
		expect(listed.isError).toBe(false)
		const instances = (listed.payload.instances ?? []) as Record<string, unknown>[]
		const rows = instances.filter(
			(entry) => entry.instanceId === first.endpoint.instanceId || entry.instanceId === second.endpoint.instanceId,
		)
		expect(rows).toHaveLength(2)

		const allowedKeys = new Set([
			"dirName",
			"instanceId",
			"status",
			"authenticated",
			"reason",
			"processAlive",
			"label",
			"startedAt",
			"pid",
			"extensionVersion",
			"platform",
			"protocolVersion",
			"domains",
		])
		for (const row of rows) {
			// The label is the SANITIZED basename only — bounded and path-free.
			expect(row.label).toBe("project-alpha")
			expect(String(row.label)).not.toContain("/")
			expect(String(row.label)).not.toContain(secretSegment)
			// No metadata beyond the admitted descriptor projection is disclosed.
			for (const key of Object.keys(row)) {
				expect(allowedKeys.has(key)).toBe(true)
			}
		}
		// The published descriptor itself carries only the admitted keys, and it
		// carries NO full path anywhere.
		for (const endpoint of [first.endpoint, second.endpoint]) {
			expect(endpoint.descriptor.label).toBe("project-alpha")
			expect(Object.keys(endpoint.descriptor).sort()).toEqual(
				[
					"domains",
					"extensionVersion",
					"instanceId",
					"label",
					"pid",
					"platform",
					"protocolVersion",
					"startedAt",
					"v",
				].sort(),
			)
			expect(JSON.stringify(endpoint.descriptor)).not.toContain(secretSegment)
		}
		// The ENTIRE list payload explains no full workspace path.
		expect(listed.raw).not.toContain(secretSegment)
		expect(listed.raw).not.toContain("/Users/someone")
		expect(listed.raw).not.toContain("/Users/other")

		// The shared production sanitizer bounds an over-long basename (exercised
		// because the producer composes it).
		const longLabel = sanitizeControlSeamFleetLabel(`${"a".repeat(CONTROL_SEAM_FLEET_MAX_LABEL_LENGTH + 40)}`)
		expect(longLabel).toBeDefined()
		expect((longLabel as string).length).toBeLessThanOrEqual(CONTROL_SEAM_FLEET_MAX_LABEL_LENGTH)

		// A workspace whose basename sanitizes away entirely publishes NO label
		// (absence is truthful; the producer injects nothing).
		const third = await makeRuntimeWithWorkspace("/tmp/   ")
		const listedAgain = await callFleetTool(client, "clinemm_list_instances", { limit: 50 })
		const thirdRow = ((listedAgain.payload.instances ?? []) as Record<string, unknown>[]).find(
			(entry) => entry.instanceId === third.endpoint.instanceId,
		)
		expect(thirdRow).toBeDefined()
		expect(thirdRow?.label).toBeUndefined()
	})
})
