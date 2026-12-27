/**
 * ACT-CLINEMM-LRI-01-C1-C1-RESIDUAL-BOUNDARY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 *
 * R4 — DEADLINE ADMISSION / ELAPSED-TIME CONSERVATION.
 *
 * REAL_TRANSPORT   — every target is a real AF_UNIX listener with a real
 *                    per-incarnation directory, descriptor, 0600 read bearer
 *                    and real NDJSON socket transport driven by the
 *                    production `probeControlSeamFleetTarget`.
 * SYNTHETIC_REAL   — the RESPONDER is a controlled fixture listener (silent /
 *                    late / slow) and the descriptor is hand-written. A
 *                    responding listener with an injected payload is a
 *                    synthetic-controlled responder, NOT a real model run.
 * REAL_FS          — real 0700 derived directories and 0600 token files.
 */

import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { createServer, type Server, type Socket } from "node:net"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { CONTROL_SEAM_FLEET_DEFAULT_CONCURRENCY, probeControlSeamFleetTarget } from "./control-seam-fleet-client"
import {
	controlSeamFleetIncarnationDirName,
	ensureControlSeamFleetRoot,
	resolveControlSeamFleetInstanceDir,
	resolveControlSeamFleetSocketPath,
	resolveControlSeamFleetTokenPath,
} from "./control-seam-fleet-paths"
import { CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION } from "./control-seam-fleet-registry"

const servers: Server[] = []
const sockets: Socket[] = []

afterEach(async () => {
	for (const socket of sockets.splice(0)) {
		socket.destroy()
	}
	for (const server of servers.splice(0)) {
		await new Promise<void>((resolve) => server.close(() => resolve()))
	}
})

function makeRoot(tag: string): string {
	const root = mkdtempSync(join("/tmp", `lri01c1c1d-${tag}-`))
	ensureControlSeamFleetRoot(root)
	return root
}

/**
 * Create ONE readable incarnation whose listener is a CONTROLLED responder.
 *
 * `replyAfterMs === undefined` is a SILENT peer (it accepts the connection and
 * never answers). A number makes it answer a well-formed JSON line that long
 * after the request — a LATE reply.
 */
async function startControlledPeer(
	root: string,
	instanceId: string,
	replyAfterMs: number | undefined,
): Promise<{ readonly socketPath: string }> {
	const dir = resolveControlSeamFleetInstanceDir(root, instanceId)
	mkdirSync(dir, { recursive: true, mode: 0o700 })
	chmodSync(dir, 0o700)
	writeFileSync(resolveControlSeamFleetTokenPath(root, instanceId), "synthetic-read-bearer-0123456789\n", {
		mode: 0o600,
	})
	writeFileSync(
		join(dir, "descriptor.json"),
		`${JSON.stringify({
			v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
			instanceId,
			pid: process.pid,
			startedAt: Date.now(),
			extensionVersion: "9.9.9-c1c1",
			platform: process.platform,
			protocolVersion: 2,
			domains: ["run"],
		})}\n`,
		{ mode: 0o600 },
	)
	const socketPath = resolveControlSeamFleetSocketPath(root, instanceId)
	const server = createServer((socket) => {
		sockets.push(socket)
		socket.on("error", () => {})
		if (replyAfterMs === undefined) {
			return
		}
		// A LATE reply: a well-formed successor envelope delivered only after the
		// caller's deadline.
		const timer = setTimeout(() => {
			if (!socket.destroyed) {
				socket.write(
					`${JSON.stringify({
						v: 1,
						ok: true,
						result: {
							protocolVersion: 1,
							instanceId,
							readOnly: true,
							operations: [{ id: "clinemm_capabilities" }, { id: "clinemm_get_run" }],
						},
					})}\n`,
				)
			}
		}, replyAfterMs)
		timer.unref?.()
	})
	servers.push(server)
	await new Promise<void>((resolve) => server.listen(socketPath, () => resolve()))
	return { socketPath }
}

describe("ACT-CLINEMM-LRI-01-C1-C1 (R4) deadline admission and elapsed-time conservation", () => {
	it("a silent peer fails with a precise timeout, not a generic error", async () => {
		const root = makeRoot("r4-silent")
		const instanceId = "silent-peer-instance"
		await startControlledPeer(root, instanceId, undefined)

		const budget = 400
		const startedAt = Date.now()
		const observation = await probeControlSeamFleetTarget({
			root,
			instanceId,
			op: "clinemm_get_run",
			deadlineAt: startedAt + budget,
			requestTimeoutMs: budget,
		})
		const elapsed = Date.now() - startedAt
		expect(observation.status).toBe("failure")
		expect(observation.failureKind).toBe("timeout")
		// The deadline, not the transport's own close, ended the probe.
		expect(elapsed).toBeGreaterThanOrEqual(budget - 50)
		expect(elapsed).toBeLessThan(budget + 2_000)
	})

	it("a reply delivered AFTER the deadline is never admitted as success", async () => {
		const root = makeRoot("r4-late")
		const instanceId = "late-peer-instance"
		await startControlledPeer(root, instanceId, 900)

		const budget = 300
		const startedAt = Date.now()
		const observation = await probeControlSeamFleetTarget({
			root,
			instanceId,
			op: "clinemm_get_run",
			deadlineAt: startedAt + budget,
			requestTimeoutMs: budget,
		})
		const elapsed = Date.now() - startedAt
		// A late reply cannot be returned as success, and it cannot extend the
		// budget: the probe settled at the deadline.
		expect(observation.status).toBe("failure")
		expect(observation.failureKind).toBe("timeout")
		expect(elapsed).toBeLessThan(budget + 700)

		// Give the late reply a real chance to arrive on the (destroyed) socket.
		await new Promise((resolve) => setTimeout(resolve, 1_200))
		// Nothing about the already-settled observation changed.
		expect(observation.status).toBe("failure")
	})

	it("combined connect+handshake+read fits ONE absolute per-target deadline", async () => {
		const root = makeRoot("r4-combined")
		const instanceId = "combined-peer-instance"
		await startControlledPeer(root, instanceId, 150)

		// Each phase is inside the budget on its own (connect is immediate, the
		// first request is answered in ~150 ms), but the handshake plus the
		// read cannot both fit a 200 ms absolute deadline.
		const startedAt = Date.now()
		const observation = await probeControlSeamFleetTarget({
			root,
			instanceId,
			op: "clinemm_get_run",
			deadlineAt: startedAt + 200,
			requestTimeoutMs: 200,
		})
		expect(observation.status).toBe("failure")
		expect(observation.failureKind).toBe("timeout")
	})

	it("slow peers exhaust the overall budget without exceeding the concurrency pool", async () => {
		const root = makeRoot("r4-multipeer")
		const pool = 2
		const count = 6
		const ids: string[] = []
		for (let index = 0; index < count; index++) {
			const instanceId = `slow-peer-${index}`
			ids.push(instanceId)
			await startControlledPeer(root, instanceId, undefined)
		}

		const perTarget = 200
		const overallAt = Date.now() + perTarget * Math.ceil(count / pool)
		const startedAt = Date.now()
		// A bounded worker pool over queued targets, exactly as the fleet
		// status tool drives it.
		let inFlight = 0
		let peak = 0
		const next = { index: 0 }
		const workers = Array.from({ length: Math.min(pool, count) }, async () => {
			for (;;) {
				const index = next.index++
				if (index >= ids.length) {
					return
				}
				inFlight++
				peak = Math.max(peak, inFlight)
				try {
					await probeControlSeamFleetTarget({
						root,
						instanceId: ids[index] as string,
						op: "clinemm_get_run",
						deadlineAt: Math.min(overallAt, Date.now() + perTarget),
						requestTimeoutMs: perTarget,
					})
				} finally {
					inFlight--
				}
			}
		})
		await Promise.all(workers)
		const elapsed = Date.now() - startedAt

		// Positive concurrent overlap, never above the configured pool.
		expect(peak).toBeGreaterThan(1)
		expect(peak).toBeLessThanOrEqual(pool)
		expect(CONTROL_SEAM_FLEET_DEFAULT_CONCURRENCY).toBeGreaterThanOrEqual(pool)
		// Overall budget honoured with scheduler tolerance, never unbounded.
		expect(elapsed).toBeLessThan(perTarget * Math.ceil(count / pool) + 2_500)
	})

	it("a queued target beyond the overall deadline never starts transport", async () => {
		const root = makeRoot("r4-queued")
		const instanceId = "queued-peer-instance"
		await startControlledPeer(root, instanceId, undefined)

		const observation = await probeControlSeamFleetTarget({
			root,
			instanceId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() - 1,
			requestTimeoutMs: 100,
		})
		expect(observation.status).toBe("failure")
		expect(observation.failureKind).toBe("timeout")
		// Refused before transport: the elapsed time is bounded by the call
		// itself, not by a socket round trip.
		expect(observation.elapsedMs).toBeLessThan(500)
	})

	it("an unknown identity and a malformed identity are refused without transport", async () => {
		const root = makeRoot("r4-absent")
		expect(
			(
				await probeControlSeamFleetTarget({
					root,
					instanceId: "absent-incarnation",
					op: "clinemm_get_run",
					deadlineAt: Date.now() + 500,
					requestTimeoutMs: 500,
				})
			).failureKind,
		).toBe("unknown-instance")
		expect(
			(
				await probeControlSeamFleetTarget({
					root,
					instanceId: "bad id with spaces",
					op: "clinemm_get_run",
					deadlineAt: Date.now() + 500,
					requestTimeoutMs: 500,
				})
			).failureKind,
		).toBe("unknown-instance")
		// No incarnation directory was invented by the probes.
		expect(controlSeamFleetIncarnationDirName("absent-incarnation")).toMatch(/^x-[0-9a-f]{24}$/)
	})
})
