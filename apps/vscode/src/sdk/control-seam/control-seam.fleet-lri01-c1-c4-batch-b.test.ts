/**
 * ACT-CLINEMM-LRI-01-C1-C4 — BATCH B residual lifecycle and identity witnesses.
 *
 * Q05/B4 — event-controlled START/DISPOSE at the REAL runtime in-flight await
 *          boundary: dispose wins while `ControlSeamRuntime.start()` is
 *          pending; when the pending start settles, nothing is advertised,
 *          nothing is reachable and no owned resource leaks. A NEW
 *          incarnation is conserved/reachable afterwards.
 * Q07/B3 — a WRONG-INCARNATION responder on the SELECTED id's derived AF_UNIX
 *          socket: the real authenticated handshake refuses the mismatch, no
 *          inspection payload is admitted and no sibling fallback occurs.
 *
 * REAL_PROC        — the real `ControlSeamRuntime`, the real
 *                    `startControlSeamFleetEndpoint` and the real
 *                    `ControlSeamServer` listeners.
 * REAL_TRANSPORT   — real NDJSON AF_UNIX round trips with per-incarnation read
 *                    bearers and the real fleet MCP proxy.
 * REAL_FS          — disposable private /tmp roots (0700) under /tmp.
 * SYNTHETIC_REAL   — deterministic authority fixtures only; no real
 *                    credential, home or user configuration is touched.
 */

import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { afterEach, describe, expect, it } from "vitest"

import type { ControlSeamAuthority } from "./control-seam-authority"
import { probeControlSeamFleetTarget } from "./control-seam-fleet-client"
import { type ControlSeamFleetEndpointHandle, startControlSeamFleetEndpoint } from "./control-seam-fleet-endpoint"
import { CONTROL_SEAM_FLEET_ENABLE_ENV_VAR } from "./control-seam-fleet-enrollment"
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
	listControlSeamFleetRegistrations,
	publishControlSeamFleetDescriptor,
} from "./control-seam-fleet-registry"
import { createControlSeamInstanceId } from "./control-seam-ownership"
import { CONTROL_SEAM_PROTOCOL_VERSION } from "./control-seam-protocol"
import { ControlSeamRuntime } from "./control-seam-runtime"
import { ControlSeamServer } from "./control-seam-server"

const handles: ControlSeamFleetEndpointHandle[] = []
const servers: ControlSeamServer[] = []
const disposables: string[] = []
const ENV_KEYS = [CONTROL_SEAM_FLEET_ROOT_ENV_VAR, CONTROL_SEAM_FLEET_ENABLE_ENV_VAR, "CLINEMM_RUNTIME_PROFILE"]
const savedEnv = new Map<string, string | undefined>()

afterEach(async () => {
	for (const handle of handles.splice(0)) {
		await handle.dispose()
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

function makeRoot(tag: string): string {
	const root = mkdtempSync(join("/tmp", `lri01c1c4b-${tag}-`))
	disposables.push(root)
	ensureControlSeamFleetRoot(root)
	return root
}

function makeDir(tag: string): string {
	const dir = mkdtempSync(join("/tmp", `lri01c1c4b-${tag}-`))
	disposables.push(dir)
	chmodSync(dir, 0o700)
	return dir
}

function enroll(root: string): void {
	writeFileSync(resolveControlSeamFleetEnrollmentPath(root), `${JSON.stringify({ v: 1, enrolled: true })}\n`, {
		mode: 0o600,
	})
}

function makeAuthority(sessionId: string | undefined, readWorkspaceRoot?: () => Promise<string>): ControlSeamAuthority {
	return {
		readActiveSessionId: () => sessionId,
		readActiveTaskId: () => (sessionId ? `task-${sessionId}` : undefined),
		readIsRunning: () => Boolean(sessionId),
		readQueuedPromptCount: () => 0,
		readRuntimeSnapshot: () => (sessionId ? { status: "running", runId: `run-${sessionId}` } : undefined),
		readPublishedTaskState: () => undefined,
		readCurrentEpoch: () => 3,
		readCurrentTurnPhase: () => (sessionId ? "streaming" : undefined),
		readModelProfiles: () => [],
		readModelIdentity: () => (sessionId ? { effectiveModelId: `model-${sessionId}` } : {}),
		readWorkspaceRoot: readWorkspaceRoot ?? (async () => "/tmp/lri01c1c4b-workspace"),
		startAct: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		cancelRun: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
	}
}

async function openFleetClient(root: string, env: NodeJS.ProcessEnv = {}) {
	const server = createControlSeamFleetProxyServer({ root, env })
	const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
	const client = new Client({ name: "lri01c1c4b-client", version: "1" }, { capabilities: {} })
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

describe("ACT-CLINEMM-LRI-01-C1-C4 (Q05/B4) event-controlled start/dispose at the real runtime in-flight await boundary", () => {
	it("dispose wins during the pending start: nothing is advertised or reachable once the start settles, nothing leaks, and a NEW incarnation is conserved", async () => {
		const root = makeRoot("q05-b4")
		enroll(root)
		setEnv(CONTROL_SEAM_FLEET_ROOT_ENV_VAR, root)
		setEnv("CLINEMM_RUNTIME_PROFILE", "dogfood")
		setEnv(CONTROL_SEAM_FLEET_ENABLE_ENV_VAR, undefined)

		// The event control: the authority's workspace read is HELD until the
		// test releases it, so `runtime.start()` is parked at its REAL await
		// boundary when dispose() runs.
		let releaseWorkspace: (() => void) | undefined
		let workspaceRequested: (() => void) | undefined
		const workspaceRequestedPromise = new Promise<void>((resolve) => {
			workspaceRequested = resolve
		})
		const workspacePromise = new Promise<string>((resolve) => {
			releaseWorkspace = () => resolve("/tmp/lri01c1c4b-late-workspace")
		})
		const heldAuthority = makeAuthority("sess-held", () => {
			workspaceRequested?.()
			return workspacePromise
		})

		const fixedDir = makeDir("q05-b4-fixed")
		const fixedServer = new ControlSeamServer({
			authority: heldAuthority,
			extensionVersion: "9.9.9-c1c4b",
			platform: process.platform,
			socketPath: join(fixedDir, "control.sock"),
			tokenPath: join(fixedDir, "token"),
			dirPath: fixedDir,
			forceEnabled: true,
			instanceId: createControlSeamInstanceId(),
		})
		servers.push(fixedServer)

		const runtime = new ControlSeamRuntime(fixedServer)
		const pendingStart = runtime.start()
		// Wait until the start is parked at the real await boundary.
		await workspaceRequestedPromise

		// DISPOSE WINS while the start is still in flight.
		await runtime.dispose()
		expect(runtime.activeFleetEndpoint).toBeUndefined()

		// Release the pending start and await its settlement.
		releaseWorkspace?.()
		const startOutcome = await pendingStart
		expect(startOutcome).toBeUndefined()

		// No stale reachable advertisement after the pending start settled.
		expect(runtime.activeFleetEndpoint).toBeUndefined()
		expect(runtime.activeHandle).toBeUndefined()
		expect(listControlSeamFleetRegistrations(root)).toHaveLength(0)
		// No leaked owned resource: no derived incarnation directory survives.
		expect(readdirSync(root).filter((name) => name.startsWith("x-"))).toHaveLength(0)
		// The one-time enrollment fixture was not altered.
		expect(JSON.parse(readFileSync(resolveControlSeamFleetEnrollmentPath(root), "utf8"))).toEqual({
			v: 1,
			enrolled: true,
		})

		// A NEW incarnation is conserved and reachable afterwards.
		const fresh = await startControlSeamFleetEndpoint({
			authority: makeAuthority("sess-fresh"),
			extensionVersion: "9.9.9-c1c4b",
			platform: process.platform,
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		expect(fresh).toBeDefined()
		if (!fresh) {
			return
		}
		handles.push(fresh)
		const probed = await probeControlSeamFleetTarget({
			root,
			instanceId: fresh.instanceId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() + 2_000,
			requestTimeoutMs: 1_000,
		})
		expect(probed.status).toBe("ok")
		expect(probed.authenticated).toBe(true)
		expect((probed.result as Record<string, unknown>).sessionId).toBe("sess-fresh")
	})
})

describe("ACT-CLINEMM-LRI-01-C1-C4 (Q07/B3) wrong-incarnation response at the selected id's derived AF_UNIX socket", () => {
	it("the real authenticated handshake refuses the mismatch, admits no inspection payload and falls back to no sibling", async () => {
		const root = makeRoot("q07-b3")
		enroll(root)

		// A healthy sibling incarnation that must NOT be used as a fallback.
		const sibling = await startControlSeamFleetEndpoint({
			authority: makeAuthority("sess-sibling"),
			extensionVersion: "9.9.9-c1c4b",
			platform: process.platform,
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		expect(sibling).toBeDefined()
		if (!sibling) {
			return
		}
		handles.push(sibling)

		// The SELECTED id whose derived socket is answered by a DIFFERENT
		// incarnation (an actual production listener reporting another id).
		const selectedId = createControlSeamInstanceId()
		const otherIncarnationId = createControlSeamInstanceId()
		expect(otherIncarnationId).not.toBe(selectedId)
		const selectedDir = resolveControlSeamFleetInstanceDir(root, selectedId)
		mkdirSync(selectedDir, { recursive: true, mode: 0o700 })
		chmodSync(selectedDir, 0o700)
		const impostor = new ControlSeamServer({
			authority: makeAuthority("sess-impostor"),
			extensionVersion: "9.9.9-c1c4b",
			platform: process.platform,
			socketPath: resolveControlSeamFleetSocketPath(root, selectedId),
			tokenPath: resolveControlSeamFleetTokenPath(root, selectedId),
			dirPath: selectedDir,
			forceEnabled: true,
			forceMutationEnabled: false,
			optInPath: join(selectedDir, "read-only-opt-in-unused"),
			mutationOptInPath: join(selectedDir, "mutation-unused.json"),
			writeTokenPath: join(selectedDir, "write-token-unused"),
			instanceId: otherIncarnationId,
		})
		servers.push(impostor)
		const started = await impostor.start()
		expect(started).toBeDefined()
		// The registration advertises the SELECTED id; the responder on that
		// derived socket proves a DIFFERENT incarnation identity.
		publishControlSeamFleetDescriptor(root, {
			v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
			instanceId: selectedId,
			pid: process.pid,
			startedAt: Date.now(),
			extensionVersion: "9.9.9-c1c4b",
			platform: process.platform,
			protocolVersion: CONTROL_SEAM_PROTOCOL_VERSION,
			domains: ["run"],
		})

		// The direct production probe: the authenticated handshake refuses.
		const mismatch = await probeControlSeamFleetTarget({
			root,
			instanceId: selectedId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() + 2_000,
			requestTimeoutMs: 1_000,
		})
		expect(mismatch.status).toBe("failure")
		expect(mismatch.failureKind).toBe("identity-mismatch")
		expect(mismatch.result).toBeUndefined()
		expect(mismatch.authenticated).not.toBe(true)

		// Through the real MCP composition: no inspection payload is admitted
		// and no sibling data is substituted.
		const { client } = await openFleetClient(root, {})
		const inspected = await callFleetTool(client, "clinemm_inspect", { instanceId: selectedId, domain: "run" })
		const target = inspected.payload.target as Record<string, unknown>
		expect(target.status).toBe("failure")
		expect(target.failureKind).toBe("identity-mismatch")
		expect(inspected.payload.result).toBeNull()
		expect(inspected.raw).not.toContain("sess-impostor")
		expect(inspected.raw).not.toContain("sess-sibling")

		// The healthy sibling is independently reachable by its own exact id.
		const siblingProbe = await probeControlSeamFleetTarget({
			root,
			instanceId: sibling.instanceId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() + 2_000,
			requestTimeoutMs: 1_000,
		})
		expect(siblingProbe.status).toBe("ok")
		expect((siblingProbe.result as Record<string, unknown>).sessionId).toBe("sess-sibling")
	})
})
