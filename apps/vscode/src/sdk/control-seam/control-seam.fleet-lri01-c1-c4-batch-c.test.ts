/**
 * ACT-CLINEMM-LRI-01-C1-C4 — BATCH C: actual production concurrency, scheduler
 * queue/timeout admission and bounded I/O / coverage witnesses.
 *
 * Q03      — 10 simultaneous real production endpoints + a measured parallel
 *            OVERLAP (peak > 1, <= 4) on slow real listeners through the real
 *            fleet MCP proxy.
 * Q06/Q11  — the real production scheduler with slow/silent/disconnecting/
 *            late peers and enough queued work to exhaust the overall budget:
 *            a queued target is denied WITHOUT starting transport, timeouts
 *            and disconnects are distinct, healthy results are correct, no
 *            late payload is admitted, sockets settle.
 * Q11/B1/B2 — the real descriptor/byte bound and closure on normal/rejection/
 *            error paths (fd delta measured), the actual enumeration budget /
 *            truthful truncation over mixed relevant and irrelevant entries,
 *            and a direct known-ID lookup beyond the bounded scan.
 *
 * REAL_TRANSPORT / REAL_PROC / REAL_FS. SYNTHETIC_REAL — controlled responder
 * peers and deterministic authority fixtures. No real credential, home or
 * user configuration is touched.
 */

import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { createServer, type Server, type Socket } from "node:net"
import { join } from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { afterEach, describe, expect, it } from "vitest"

import type { ControlSeamAuthority } from "./control-seam-authority"
import { probeControlSeamFleetTarget } from "./control-seam-fleet-client"
import { type ControlSeamFleetEndpointHandle, startControlSeamFleetEndpoint } from "./control-seam-fleet-endpoint"
import {
	ensureControlSeamFleetRoot,
	readControlSeamFleetPrivateFile,
	resolveControlSeamFleetEnrollmentPath,
	resolveControlSeamFleetInstanceDir,
	resolveControlSeamFleetSocketPath,
	resolveControlSeamFleetTokenPath,
} from "./control-seam-fleet-paths"
import { createControlSeamFleetProxyServer } from "./control-seam-fleet-proxy"
import {
	CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
	CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES,
	findControlSeamFleetRegistration,
	publishControlSeamFleetDescriptor,
	scanControlSeamFleetRegistrations,
} from "./control-seam-fleet-registry"
import { createControlSeamInstanceId } from "./control-seam-ownership"
import { CONTROL_SEAM_PROTOCOL_VERSION, CONTROL_SEAM_READ_OPERATION_IDS } from "./control-seam-protocol"

const handles: ControlSeamFleetEndpointHandle[] = []
const peers: Server[] = []
const peerSockets: Socket[] = []
const disposables: string[] = []

afterEach(async () => {
	for (const handle of handles.splice(0)) {
		await handle.dispose()
	}
	for (const socket of peerSockets.splice(0)) {
		socket.destroy()
	}
	for (const server of peers.splice(0)) {
		await new Promise<void>((resolve) => server.close(() => resolve()))
	}
	for (const path of disposables.splice(0)) {
		try {
			rmSync(path, { recursive: true, force: true })
		} catch {
			// A leftover disposable fixture is inert.
		}
	}
})

function makeRoot(tag: string): string {
	const root = mkdtempSync(join("/tmp", `lri01c1c4c-${tag}-`))
	disposables.push(root)
	ensureControlSeamFleetRoot(root)
	return root
}

function enroll(root: string): void {
	writeFileSync(resolveControlSeamFleetEnrollmentPath(root), `${JSON.stringify({ v: 1, enrolled: true })}\n`, {
		mode: 0o600,
	})
}

function makeAuthority(sessionId: string | undefined): ControlSeamAuthority {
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
		readWorkspaceRoot: async () => "/tmp/lri01c1c4c-workspace",
		startAct: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		cancelRun: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
	}
}

async function openFleetClient(root: string, options: Record<string, unknown> = {}) {
	const server = createControlSeamFleetProxyServer({ root, env: {}, ...options })
	const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
	const client = new Client({ name: "lri01c1c4c-client", version: "1" }, { capabilities: {} })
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

interface PeerBehaviour {
	/** Delay before answering the authenticated capabilities handshake (ms). */
	readonly capabilitiesDelayMs?: number
	/** Delay before answering the read (ms). `undefined` = NEVER answer. */
	readonly readDelayMs?: number
	/** Accept the connection and destroy it immediately (a disconnect). */
	readonly disconnect?: boolean
}

interface PeerTelemetry {
	connections: number
	openSockets: number
	capabilitiesRequests: number
	readRequests: number
	active: number
	peakActive: number
}

/**
 * A SHARED tracker of SIMULTANEOUSLY SERVED READS across ALL peers of one run.
 *
 * A read is "in flight" from the moment the peer receives it until it answers.
 * That is the actual parallel work the production scheduler admitted: unlike a
 * socket-open count it is not inflated by the asynchronous close of the socket
 * the client already destroyed.
 */
interface OverlapTracker {
	active: number
	peak: number
}

/** A real AF_UNIX listener with a controlled, observable responder. */
async function startPeer(
	root: string,
	instanceId: string,
	behaviour: PeerBehaviour,
	shared?: OverlapTracker,
): Promise<PeerTelemetry> {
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
		extensionVersion: "9.9.9-c1c4c",
		platform: process.platform,
		protocolVersion: CONTROL_SEAM_PROTOCOL_VERSION,
		domains: ["run"],
	})
	const telemetry: PeerTelemetry = {
		connections: 0,
		openSockets: 0,
		capabilitiesRequests: 0,
		readRequests: 0,
		active: 0,
		peakActive: 0,
	}
	const socketPath = resolveControlSeamFleetSocketPath(root, instanceId)
	const server = createServer((socket) => {
		peerSockets.push(socket)
		telemetry.connections++
		telemetry.openSockets++
		telemetry.active++
		if (telemetry.active > telemetry.peakActive) {
			telemetry.peakActive = telemetry.active
		}
		socket.on("error", () => {})
		socket.on("close", () => {
			telemetry.openSockets--
			telemetry.active--
		})
		if (behaviour.disconnect === true) {
			socket.destroy()
			return
		}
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
				if (request.op === "clinemm_capabilities") {
					telemetry.capabilitiesRequests++
					const delay = behaviour.capabilitiesDelayMs ?? 0
					const reply = () => {
						if (socket.destroyed) {
							return
						}
						socket.write(
							`${JSON.stringify({
								v: CONTROL_SEAM_PROTOCOL_VERSION,
								ok: true,
								result: {
									protocolVersion: CONTROL_SEAM_PROTOCOL_VERSION,
									instanceId,
									readOnly: true,
									operations: CONTROL_SEAM_READ_OPERATION_IDS.map((id) => ({ id })),
								},
							})}\n`,
						)
					}
					if (delay > 0) {
						setTimeout(reply, delay).unref?.()
					} else {
						reply()
					}
					continue
				}
				telemetry.readRequests++
				let settledShared = false
				const settleShared = () => {
					if (!settledShared && shared !== undefined) {
						settledShared = true
						shared.active--
					}
				}
				if (shared !== undefined) {
					shared.active++
					if (shared.active > shared.peak) {
						shared.peak = shared.active
					}
					socket.once("close", settleShared)
				}
				const readDelay = behaviour.readDelayMs
				if (readDelay === undefined) {
					continue // a SILENT read: never answered
				}
				const replyRead = () => {
					if (socket.destroyed) {
						settleShared()
						return
					}
					settleShared()
					socket.write(
						`${JSON.stringify({
							v: CONTROL_SEAM_PROTOCOL_VERSION,
							ok: true,
							result: {
								sessionId: `sess-${instanceId.slice(0, 8)}`,
								running: true,
								queuedPromptCount: 0,
							},
						})}\n`,
					)
				}
				if (readDelay > 0) {
					setTimeout(replyRead, readDelay).unref?.()
				} else {
					replyRead()
				}
			}
		})
	})
	peers.push(server)
	await new Promise<void>((resolve) => server.listen(socketPath, () => resolve()))
	return telemetry
}

describe("ACT-CLINEMM-LRI-01-C1-C4 (Q03) ten simultaneous endpoints and a MEASURED production parallel overlap", () => {
	it("one production fleet status reads ten real endpoints with unique identity-bound rows, and the real scheduler's overlap is measured above one and at most four", async () => {
		const root = makeRoot("q03")
		enroll(root)

		// (a) TEN simultaneous REAL production endpoints, one fleet status call.
		const started: ControlSeamFleetEndpointHandle[] = []
		for (let index = 0; index < 10; index++) {
			const handle = await startControlSeamFleetEndpoint({
				authority: makeAuthority(`sess-${index}`),
				extensionVersion: "9.9.9-c1c4c",
				platform: process.platform,
				root,
				forceActivation: { enabled: true, source: "dogfood-default", root },
			})
			expect(handle).toBeDefined()
			if (!handle) {
				return
			}
			handles.push(handle)
			started.push(handle)
		}
		const { client } = await openFleetClient(root)
		const begin = Date.now()
		const status = await callFleetTool(client, "clinemm_fleet_status", { instanceIds: started.map((h) => h.instanceId) })
		const elapsed = Date.now() - begin
		const rows = (status.payload.targets ?? []) as Record<string, unknown>[]
		expect(rows).toHaveLength(10)
		expect(new Set(rows.map((row) => row.instanceId)).size).toBe(10)
		expect(status.payload.concurrencyLimit).toBe(4)
		const sessionByInstance = new Map(started.map((handle, index) => [handle.instanceId, `sess-${index}`]))
		for (const row of rows) {
			expect(row.status).toBe("ok")
			const run = row.run as Record<string, unknown>
			expect(run.sessionId).toBe(sessionByInstance.get(row.instanceId as string))
		}
		// Elapsed stays well inside the production budget.
		expect(elapsed).toBeLessThan(4_000)

		// (b) MEASURED overlap: ten SLOW real listeners, one fleet status call.
		// The peak number of simultaneously open peer connections is the
		// schedulers OWN parallelism (a pool constant is not a measurement).
		const slowRoot = makeRoot("q03-slow")
		enroll(slowRoot)
		const slowTelemetry: PeerTelemetry[] = []
		const overlap: OverlapTracker = { active: 0, peak: 0 }
		for (let index = 0; index < 10; index++) {
			slowTelemetry.push(await startPeer(slowRoot, createControlSeamInstanceId(), { readDelayMs: 120 }, overlap))
		}
		const { client: slowClient } = await openFleetClient(slowRoot)
		const slowStatus = await callFleetTool(slowClient, "clinemm_fleet_status", { limit: 50 })
		const slowRows = (slowStatus.payload.targets ?? []) as Record<string, unknown>[]
		expect(slowRows).toHaveLength(10)
		expect(slowRows.every((row) => row.status === "ok")).toBe(true)
		expect(overlap.peak).toBeGreaterThan(1)
		expect(overlap.peak).toBeLessThanOrEqual(4)
		// Every slow peer actually served its own read exactly once.
		expect(slowTelemetry.every((entry) => entry.readRequests === 1)).toBe(true)
	}, 60_000)
})

describe("ACT-CLINEMM-LRI-01-C1-C4 (Q06/Q11) the real production scheduler: admission, queue denial, timeout vs disconnect", () => {
	it("denies queued work without starting transport, distinguishes timeout from disconnect, keeps healthy results and admits no late payload", async () => {
		const root = makeRoot("q06-scheduler")
		enroll(root)

		// One healthy REAL production endpoint.
		const healthy = await startControlSeamFleetEndpoint({
			authority: makeAuthority("sess-healthy"),
			extensionVersion: "9.9.9-c1c4c",
			platform: process.platform,
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		expect(healthy).toBeDefined()
		if (!healthy) {
			return
		}
		handles.push(healthy)

		// SILENT peers (never answer the read), a DISCONNECT peer, a LATE peer.
		// The queue is LONGER than the pool can admit inside the overall budget:
		// with 4 workers and a 300 ms per-target budget inside a 700 ms overall
		// budget, at most ~12 targets can start transport before the deadline.
		const silentPeers: { readonly id: string; readonly telemetry: PeerTelemetry }[] = []
		for (let index = 0; index < 20; index++) {
			const id = createControlSeamInstanceId()
			silentPeers.push({ id, telemetry: await startPeer(root, id, { readDelayMs: undefined }) })
		}
		const disconnectId = createControlSeamInstanceId()
		const disconnectTelemetry = await startPeer(root, disconnectId, { disconnect: true })
		const lateId = createControlSeamInstanceId()
		// The late peer answers the read AFTER any admitted deadline.
		const lateTelemetry = await startPeer(root, lateId, { readDelayMs: 2_000 })

		// The DISCONNECT and LATE peers are admitted EARLY so both are actually
		// exercised; the silent backlog is what exhausts the overall budget.
		const orderedIds = [healthy.instanceId, disconnectId, lateId, ...silentPeers.map((entry) => entry.id)]
		const { client } = await openFleetClient(root, {
			perTargetTimeoutMs: 300,
			overallDeadlineMs: 700,
			concurrency: 4,
		})
		const begin = Date.now()
		const status = await callFleetTool(client, "clinemm_fleet_status", { instanceIds: orderedIds, limit: 50 })
		const elapsed = Date.now() - begin
		expect(elapsed).toBeLessThan(2_500)

		const rows = (status.payload.targets ?? []) as Record<string, unknown>[]
		expect(rows).toHaveLength(orderedIds.length)
		const byId = new Map(rows.map((row) => [row.instanceId as string, row]))

		// Healthy admitted target: correct result.
		expect(byId.get(healthy.instanceId)?.status).toBe("ok")
		expect((byId.get(healthy.instanceId)?.run as Record<string, unknown>).sessionId).toBe("sess-healthy")

		// Timeout specifically (a silent peer), never a generic error.
		const startedSilent = silentPeers.filter((entry) => entry.telemetry.connections > 0)
		const deniedSilent = silentPeers.filter((entry) => entry.telemetry.connections === 0)
		expect(startedSilent.length).toBeGreaterThanOrEqual(1)
		// At least one QUEUED target is denied WITHOUT starting transport.
		expect(deniedSilent.length).toBeGreaterThanOrEqual(1)
		for (const entry of deniedSilent) {
			const row = byId.get(entry.id) as Record<string, unknown>
			expect(row.status).toBe("failure")
			expect(row.failureKind).toBe("timeout")
			expect(row.run).toBeUndefined()
		}
		const silentRows = silentPeers.map((entry) => byId.get(entry.id) as Record<string, unknown>)
		expect(silentRows.some((row) => row.failureKind === "timeout")).toBe(true)

		// Disconnect is DISTINCT from timeout where exercised.
		const disconnectRow = byId.get(disconnectId) as Record<string, unknown>
		expect(disconnectRow.status).toBe("failure")
		expect(disconnectRow.failureKind).not.toBe("timeout")
		expect(disconnectRow.run).toBeUndefined()
		expect(disconnectTelemetry.connections).toBeGreaterThanOrEqual(1)

		// The LATE reply is NOT admitted as a success and no payload is kept.
		const lateRow = byId.get(lateId) as Record<string, unknown>
		expect(lateRow.status).toBe("failure")
		expect(lateRow.run).toBeUndefined()

		// ACTUAL socket settlement: every peer connection the client opened is
		// closed once the call has settled (no orphan socket left behind).
		const deadline = Date.now() + 1_500
		for (;;) {
			const open = [...silentPeers.map((e) => e.telemetry), disconnectTelemetry, lateTelemetry].reduce(
				(sum, entry) => sum + entry.openSockets,
				0,
			)
			if (open === 0) {
				break
			}
			if (Date.now() > deadline) {
				expect(open).toBe(0)
				break
			}
			await new Promise((resolve) => setTimeout(resolve, 30))
		}

		// Response-admission / elapsed-deadline: an ALREADY-EXPIRED deadline
		// starts NO transport at all.
		const expiredId = createControlSeamInstanceId()
		const expiredTelemetry = await startPeer(root, expiredId, { readDelayMs: 0 })
		const expired = await probeControlSeamFleetTarget({
			root,
			instanceId: expiredId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() - 1,
			requestTimeoutMs: 100,
		})
		expect(expired.status).toBe("failure")
		expect(expired.failureKind).toBe("timeout")
		expect(expiredTelemetry.connections).toBe(0)
	}, 30_000)

	it("a clock discontinuity closes the elapsed-deadline admission before the read is issued", async () => {
		const root = makeRoot("q06-clock")
		enroll(root)
		// The peer answers the handshake after 120 ms. During that wait the wall
		// clock jumps 10 s, so the absolute deadline has ELAPSED before the read
		// is admitted: the read must NOT reach transport.
		const id = createControlSeamInstanceId()
		const telemetry = await startPeer(root, id, { capabilitiesDelayMs: 120, readDelayMs: 0 })

		const realNow = Date.now
		let jump = 0
		Date.now = () => realNow() + jump
		const jumpTimer = setTimeout(() => {
			jump = 10_000
		}, 40)
		try {
			const result = await probeControlSeamFleetTarget({
				root,
				instanceId: id,
				op: "clinemm_get_run",
				deadlineAt: realNow() + 500,
				requestTimeoutMs: 500,
			})
			expect(result.status).toBe("failure")
			expect(result.failureKind).toBe("timeout")
			expect(result.result).toBeUndefined()
		} finally {
			clearTimeout(jumpTimer)
			Date.now = realNow
		}
		// The handshake happened, but the read was ADMITTED NOWHERE.
		expect(telemetry.capabilitiesRequests).toBe(1)
		expect(telemetry.readRequests).toBe(0)
	}, 30_000)
})

describe("ACT-CLINEMM-LRI-01-C1-C4 (Q11/B1/B2) bounded I/O: measured fd closure, byte bound, enumeration budget and direct lookup", () => {
	/** The process's currently open descriptor count, where the OS exposes it. */
	function openDescriptorCount(): number | null {
		try {
			return readdirSync("/dev/fd").length
		} catch {
			return null
		}
	}

	it("measures actual bytes, the overflow bound and fd closure across normal/rejection/error paths", () => {
		const root = makeRoot("q11-io")
		const dir = resolveControlSeamFleetInstanceDir(root, "io-instance")
		mkdirSync(dir, { recursive: true, mode: 0o700 })
		chmodSync(dir, 0o700)
		const normalPath = join(dir, "normal.json")
		const atBoundPath = join(dir, "at-bound.json")
		const overBoundPath = join(dir, "over-bound.json")
		const bound = 4096
		writeFileSync(normalPath, '{"v":1}\n', { mode: 0o600 })
		writeFileSync(atBoundPath, "a".repeat(bound), { mode: 0o600 })
		// one byte beyond the bound carrying a SENTINEL that must never be read
		writeFileSync(overBoundPath, `${"b".repeat(bound)}OVERFLOW-SENTINEL-C1C4`, { mode: 0o600 })

		// Actual bytes: exactly at the bound returns exactly the bound, no more.
		const exact = readControlSeamFleetPrivateFile(atBoundPath, bound)
		expect(exact.length).toBe(bound)
		// Overflow: rejected at the bound; the sentinel never reaches the caller.
		let overflowError = ""
		try {
			readControlSeamFleetPrivateFile(overBoundPath, bound)
		} catch (error) {
			overflowError = String((error as Error).message ?? error)
		}
		expect(overflowError).toContain("byte bound")
		expect(overflowError).not.toContain("OVERFLOW-SENTINEL-C1C4")

		// Growth: a file AT the bound that later GROWS is rejected on the next read.
		const growingPath = join(dir, "growing.json")
		writeFileSync(growingPath, "c".repeat(bound), { mode: 0o600 })
		expect(readControlSeamFleetPrivateFile(growingPath, bound).length).toBe(bound)
		writeFileSync(growingPath, `${"c".repeat(bound)}extra-growth`, { mode: 0o600 })
		expect(() => readControlSeamFleetPrivateFile(growingPath, bound)).toThrowError(/byte bound/)

		// fd closure: repeat NORMAL, REJECTION and ERROR reads; the process's
		// open descriptor count must return to its baseline (no fd leaked on any
		// path, including the throwing ones).
		const baseline = openDescriptorCount()
		const missingPath = join(dir, "does-not-exist.json")
		for (let index = 0; index < 60; index++) {
			expect(readControlSeamFleetPrivateFile(normalPath, bound)).toContain('"v":1')
			expect(() => readControlSeamFleetPrivateFile(overBoundPath, bound)).toThrowError()
			expect(() => readControlSeamFleetPrivateFile(missingPath, bound)).toThrowError()
		}
		const after = openDescriptorCount()
		if (baseline !== null && after !== null) {
			expect(after).toBeLessThanOrEqual(baseline)
		}

		// Direct measured proof that a bounded leaf read closes its own fd:
		// an open fd count observed around ONE read is not retained.
		const beforeOne = openDescriptorCount()
		readControlSeamFleetPrivateFile(normalPath, bound)
		const afterOne = openDescriptorCount()
		if (beforeOne !== null && afterOne !== null) {
			expect(afterOne).toBeLessThanOrEqual(beforeOne)
		}
	})

	it("bounds the enumeration budget over mixed relevant/irrelevant entries, reports truncation truthfully, and resolves a known id directly beyond the scan", () => {
		const root = makeRoot("q11-scan")
		const cap = CONTROL_SEAM_FLEET_MAX_DISCOVERED_INSTANCES
		expect(cap).toBe(64)

		const ids: string[] = []
		for (let index = 0; index < cap + 6; index++) {
			const id = `scan-instance-${String(index).padStart(3, "0")}`
			ids.push(id)
			const dir = resolveControlSeamFleetInstanceDir(root, id)
			mkdirSync(dir, { recursive: true, mode: 0o700 })
			chmodSync(dir, 0o700)
			writeFileSync(
				join(dir, "descriptor.json"),
				`${JSON.stringify({
					v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
					instanceId: id,
					pid: process.pid,
					startedAt: Date.now(),
					extensionVersion: "9.9.9-c1c4c",
					platform: process.platform,
					protocolVersion: CONTROL_SEAM_PROTOCOL_VERSION,
					domains: ["run"],
				})}\n`,
				{ mode: 0o600 },
			)
		}
		// Mixed IRRELEVANT entries (which are not candidate-shaped).
		for (let index = 0; index < 30; index++) {
			mkdirSync(join(root, `irrelevant-${index}`), { recursive: true, mode: 0o700 })
		}
		writeFileSync(join(root, "enrollment.json"), `${JSON.stringify({ v: 1, enrolled: true })}\n`, { mode: 0o600 })

		const scan = scanControlSeamFleetRegistrations(root)
		expect(scan.status).toBe("ok")
		// The traversal budget counts ONLY candidate-shaped entries.
		expect(scan.inspected).toBe(cap)
		expect(scan.registrations.length).toBe(cap)
		expect(scan.truncated).toBe(true)

		// Some real candidate lies BEYOND the bounded scan (the scan admits the
		// first `cap` candidate-shaped names it reads; the excess is truncated).
		const presentIds = new Set(scan.registrations.map((entry) => entry.instanceId))
		const beyond = ids.find((id) => !presentIds.has(id))
		expect(beyond).toBeDefined()
		if (beyond === undefined) {
			return
		}
		expect(scan.registrations.some((entry) => entry.instanceId === beyond)).toBe(false)
		// The direct known-ID lookup is independent of discovery and still
		// resolves that id from its own derived path.
		const direct = findControlSeamFleetRegistration(root, beyond)
		expect(direct?.status).toBe("advertised")
		expect(direct?.instanceId).toBe(beyond)

		// A smaller explicit limit is honoured AND truthful about truncation.
		const small = scanControlSeamFleetRegistrations(root, { limit: 5 })
		expect(small.inspected).toBe(5)
		expect(small.registrations).toHaveLength(5)
		expect(small.truncated).toBe(true)

		// Empirical fd state after the scan: no descriptor retained.
		const afterScan = openDescriptorCount()
		const again = scanControlSeamFleetRegistrations(root, { limit: 5 })
		expect(again.inspected).toBe(5)
		const afterAgain = openDescriptorCount()
		if (afterScan !== null && afterAgain !== null) {
			expect(afterAgain).toBeLessThanOrEqual(afterScan)
		}
	})
})
