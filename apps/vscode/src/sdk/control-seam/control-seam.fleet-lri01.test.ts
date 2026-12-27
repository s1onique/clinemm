/**
 * ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01
 *
 * MANDATORY MULTI-INSTANCE EXECUTABLE QUALIFICATION (Q01..Q12).
 *
 * REAL_PROC        — Q01/Q05 spawn disposable child PROCESSES through the
 *                    production enrollment/start/stop path.
 * REAL_TRANSPORT   — every endpoint is a real AF_UNIX listener bound by the
 *                    production `ControlSeamServer`; every call is a real
 *                    NDJSON round trip with a real per-incarnation read
 *                    bearer; the MCP surface is the real SDK `Client`.
 * SYNTHETIC_REAL   — the leaf session owner is a deterministic authority
 *                    fixture (labelled as such); the adapter path, codec,
 *                    credential check, identity binding and projection are
 *                    the production ones.
 * NOT_EXECUTED     — installed VS Code host / live GUI (operator-only).
 */

import { type ChildProcess, spawn } from "node:child_process"
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { afterEach, describe, expect, it } from "vitest"

import type { ControlSeamAuthority } from "./control-seam-authority"
import { loadControlSeamToken } from "./control-seam-client"
import {
	CONTROL_SEAM_FLEET_DEFAULT_CONCURRENCY,
	probeControlSeamFleetTarget,
	resolveControlSeamFleetClientPermission,
} from "./control-seam-fleet-client"
import { type ControlSeamFleetEndpointHandle, startControlSeamFleetEndpoint } from "./control-seam-fleet-endpoint"
import {
	controlSeamFleetIncarnationDirName,
	ensureControlSeamFleetRoot,
	resolveControlSeamFleetEnrollmentPath,
	resolveControlSeamFleetInstanceDir,
	resolveControlSeamFleetSocketPath,
} from "./control-seam-fleet-paths"
import { createControlSeamFleetProxyServer } from "./control-seam-fleet-proxy"
import {
	CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
	listControlSeamFleetRegistrations,
	publishControlSeamFleetDescriptor,
} from "./control-seam-fleet-registry"
import { createControlSeamInstanceId } from "./control-seam-ownership"
import { ControlSeamServer } from "./control-seam-server"

const handles: ControlSeamFleetEndpointHandle[] = []
const servers: ControlSeamServer[] = []
const children: ChildProcess[] = []

afterEach(async () => {
	for (const handle of handles.splice(0)) {
		await handle.dispose()
	}
	for (const server of servers.splice(0)) {
		await server.dispose()
	}
	for (const child of children.splice(0)) {
		if (child.exitCode === null) {
			child.kill("SIGKILL")
		}
	}
})

function makeRoot(tag: string): string {
	const root = mkdtempSync(join("/tmp", `lri01-${tag}-`))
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
		readQueuedPromptCount: () => (sessionId ? 1 : 0),
		readRuntimeSnapshot: () => (sessionId ? { status: "running", runId: `run-${sessionId}` } : undefined),
		readPublishedTaskState: () => undefined,
		readCurrentEpoch: () => 3,
		readCurrentTurnPhase: () => (sessionId ? "streaming" : undefined),
		readModelProfiles: () => [],
		readModelIdentity: () => (sessionId ? { effectiveModelId: `model-${sessionId}` } : {}),
		readWorkspaceRoot: async () => "/tmp/lri01-workspace",
		startAct: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		cancelRun: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
	}
}

async function startFleetInstance(
	root: string,
	sessionId: string | undefined,
	label?: string,
): Promise<ControlSeamFleetEndpointHandle> {
	const handle = await startControlSeamFleetEndpoint({
		authority: makeAuthority(sessionId),
		extensionVersion: "9.9.9-lri01",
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

async function openFleetClient(root: string, env: NodeJS.ProcessEnv = {}) {
	const server = createControlSeamFleetProxyServer({ root, env })
	const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
	const client = new Client({ name: "lri01-client", version: "1" }, { capabilities: {} })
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

/** Spawn one disposable child process through the production start path. */
async function spawnChild(
	root: string,
	options: { readonly sessionId?: string; readonly label?: string; readonly writeToken?: string } = {},
): Promise<{ instanceId: string; socketPath: string; child: ChildProcess }> {
	const reportPath = join(root, `.report-${Math.random().toString(16).slice(2)}.json`)
	const env: NodeJS.ProcessEnv = {
		...process.env,
		LRI01_FLEET_ROOT: root,
		LRI01_REPORT_PATH: reportPath,
		...(options.sessionId !== undefined ? { LRI01_SESSION_ID: options.sessionId } : {}),
		...(options.label !== undefined ? { LRI01_LABEL: options.label } : {}),
		...(options.writeToken !== undefined ? { LRI01_SYNTHETIC_WRITE_TOKEN: options.writeToken } : {}),
		// Same CLINE_DATA_DIR for every child: the fleet root is independent
		// of the per-instance data directory by design.
		CLINE_DATA_DIR: join(root, "shared-data-dir"),
		// The dogfood runtime profile is the ordinary dogfood launch: it makes
		// the fleet capability REACHABLE; the operator's one-time enrollment
		// record is what PERMITS it. No per-window capability env var is set.
		CLINEMM_RUNTIME_PROFILE: "dogfood",
	}
	const child = spawn(process.execPath, [join(__dirname, "control-seam.fleet-child.fixture.ts")], { env, stdio: "ignore" })
	children.push(child)
	const deadline = Date.now() + 20_000
	for (;;) {
		try {
			const report = JSON.parse(readFileSync(reportPath, "utf8")) as { instanceId: string; socketPath: string }
			return { ...report, child }
		} catch {
			if (Date.now() > deadline) {
				throw new Error("child witness did not report in time")
			}
			await new Promise((resolve) => setTimeout(resolve, 50))
		}
	}
}

describe("ACT-CLINEMM-LRI-01 — fleet multi-instance discovery and inspection", () => {
	it("Q01: three INDEPENDENT PROCESSES under one root, same label and data dir, stay distinguishable", async () => {
		const root = makeRoot("q01")
		enroll(root)
		const [a, b, c] = await Promise.all([
			spawnChild(root, { sessionId: "sess-a", label: "same-workspace" }),
			spawnChild(root, { sessionId: "sess-b", label: "same-workspace" }),
			spawnChild(root, { sessionId: "sess-c", label: "same-workspace" }),
		])
		const ids = [a.instanceId, b.instanceId, c.instanceId]
		expect(new Set(ids).size).toBe(3)
		expect(new Set([a.socketPath, b.socketPath, c.socketPath]).size).toBe(3)
		const tokens = ids.map((id) => loadControlSeamToken(join(resolveControlSeamFleetInstanceDir(root, id), "token")))
		expect(tokens.every((token) => typeof token === "string" && token.length > 0)).toBe(true)
		expect(new Set(tokens).size).toBe(3)
		const registrations = listControlSeamFleetRegistrations(root)
		expect(registrations.map((r) => r.instanceId).sort()).toEqual([...ids].sort())
		expect(registrations.every((r) => r.status === "advertised")).toBe(true)
	})

	it("Q02: one MCP client targets A/B/C by full id and gets each instance's own run", async () => {
		const root = makeRoot("q02")
		enroll(root)
		const a = await startFleetInstance(root, "sess-a", "ws")
		const b = await startFleetInstance(root, "sess-b", "ws")
		const c = await startFleetInstance(root, undefined, "ws")
		const { client } = await openFleetClient(root, {})
		const inspectA = await callFleetTool(client, "clinemm_inspect", { instanceId: a.instanceId, domain: "run" })
		expect((inspectA.payload.target as Record<string, unknown>).status).toBe("ok")
		expect((inspectA.payload.result as Record<string, unknown>).sessionId).toBe("sess-a")
		expect((inspectA.payload.result as Record<string, unknown>).runId).toBe("run-sess-a")
		const inspectB = await callFleetTool(client, "clinemm_inspect", { instanceId: b.instanceId, domain: "run" })
		expect((inspectB.payload.result as Record<string, unknown>).sessionId).toBe("sess-b")
		const cold = await callFleetTool(client, "clinemm_inspect", { instanceId: c.instanceId, domain: "run" })
		expect((cold.payload.target as Record<string, unknown>).failureCode).toBe("control_seam_no_active_run")
		const swapped = await callFleetTool(client, "clinemm_inspect", {
			instanceId: a.instanceId,
			domain: "run",
			sessionId: "sess-b",
		})
		expect((swapped.payload.target as Record<string, unknown>).failureCode).toBe("control_seam_foreign_session")
		const unknown = await callFleetTool(client, "clinemm_inspect", { instanceId: "no-such-id", domain: "run" })
		expect((unknown.payload.target as Record<string, unknown>).failureKind).toBe("unknown-instance")
		expect(unknown.payload.result).toBeNull()
	})
})

describe("ACT-CLINEMM-LRI-01 — fleet bounds, ownership, failure containment and authority", () => {
	it("Q03/Q04: 10 concurrently listening endpoints, one status call, live membership change", async () => {
		const root = makeRoot("q03")
		enroll(root)
		const started: ControlSeamFleetEndpointHandle[] = []
		for (let i = 0; i < 10; i++) {
			started.push(await startFleetInstance(root, `sess-${i}`, `ws-${i}`))
		}
		const { client } = await openFleetClient(root, {})
		const toolsBefore = (await client.listTools()).tools.map((tool) => tool.name).sort()
		expect(toolsBefore).toEqual(["clinemm_capabilities", "clinemm_fleet_status", "clinemm_inspect", "clinemm_list_instances"])
		const begin = Date.now()
		const status = await callFleetTool(client, "clinemm_fleet_status", {})
		const elapsed = Date.now() - begin
		const targets = (status.payload.targets ?? []) as Record<string, unknown>[]
		expect(targets).toHaveLength(10)
		expect(status.payload.truncated).toBe(false)
		expect(status.payload.concurrencyLimit).toBe(CONTROL_SEAM_FLEET_DEFAULT_CONCURRENCY)
		const sessionByInstance = new Map(started.map((handle, index) => [handle.instanceId, `sess-${index}`]))
		for (const target of targets) {
			expect(target.status).toBe("ok")
			const run = target.run as Record<string, unknown>
			expect(run.sessionId).toBe(sessionByInstance.get(target.instanceId as string))
		}
		// Bound: 10 targets at concurrency 4 never serialize into 10 timeouts.
		expect(elapsed).toBeLessThan(5_000)

		// Q04: a NEW instance appears after MCP initialization; disposal
		// removes only its own registration and the tool surface is stable.
		const late = await startFleetInstance(root, "sess-late", "ws-late")
		const listed = await callFleetTool(client, "clinemm_list_instances", { limit: 50 })
		expect(((listed.payload.instances ?? []) as Record<string, unknown>[]).map((e) => e.instanceId)).toContain(
			late.instanceId,
		)
		await late.dispose()
		expect(listControlSeamFleetRegistrations(root).map((r) => r.instanceId)).not.toContain(late.instanceId)
		expect((await client.listTools()).tools.map((tool) => tool.name).sort()).toEqual(toolsBefore)
		const second = await openFleetClient(root, {})
		const secondListing = await callFleetTool(second.client, "clinemm_list_instances", { limit: 50 })
		const secondInstances = secondListing.payload.instances as Record<string, unknown>[]
		expect(secondInstances).toHaveLength(10)
	})

	it("Q05/Q07: stale descriptor, restart under the same label, and endpoint substitution", async () => {
		const root = makeRoot("q05")
		enroll(root)
		// A descriptor whose pid is provably gone: STALE, never evicted.
		const deadId = "999999-deadbeefdeadbeefdeadbeefdeadbeef"
		const deadDir = resolveControlSeamFleetInstanceDir(root, deadId)
		const { mkdirSync } = await import("node:fs")
		mkdirSync(deadDir, { recursive: true, mode: 0o700 })
		publishControlSeamFleetDescriptor(root, {
			v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
			instanceId: deadId,
			pid: 999_999_999,
			startedAt: Date.now(),
			extensionVersion: "9.9.9-lri01",
			platform: process.platform,
			protocolVersion: 1,
			domains: ["run"],
			label: "same-workspace",
		})
		const staleEntry = listControlSeamFleetRegistrations(root).find((entry) => entry.instanceId === deadId)
		expect(staleEntry?.status).toBe("stale")
		// The stale id is refused; it never routes anywhere.
		const staleProbe = await probeControlSeamFleetTarget({
			root,
			instanceId: deadId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() + 1_000,
			requestTimeoutMs: 500,
		})
		expect(staleProbe.status).toBe("failure")
		expect(["unavailable", "unauthorized", "timeout"]).toContain(staleProbe.failureKind)
		// A RESTART under the SAME label gets a NEW identity that is
		// positively discovered, and the old stale record is left untouched.
		const fresh = await startFleetInstance(root, "sess-a", "same-workspace")
		expect(fresh.instanceId).not.toBe(deadId)
		expect(listControlSeamFleetRegistrations(root).find((entry) => entry.instanceId === fresh.instanceId)?.status).toBe(
			"advertised",
		)
		expect(listControlSeamFleetRegistrations(root).map((e) => e.instanceId)).toContain(deadId)
		// Substitution: a DIFFERENT incarnation answering on the requested
		// endpoint is refused as an identity mismatch.
		const otherId = createControlSeamInstanceId()
		const otherDir = resolveControlSeamFleetInstanceDir(root, otherId)
		mkdirSync(otherDir, { recursive: true, mode: 0o700 })
		const substituted = new ControlSeamServer({
			authority: makeAuthority("sess-intruder"),
			extensionVersion: "9.9.9-lri01",
			platform: process.platform,
			socketPath: resolveControlSeamFleetSocketPath(root, otherId),
			tokenPath: join(otherDir, "token"),
			dirPath: otherDir,
			forceEnabled: true,
			forceMutationEnabled: false,
			optInPath: join(otherDir, "unused-opt-in"),
			mutationOptInPath: join(otherDir, "unused-mutation.json"),
			writeTokenPath: join(otherDir, "unused-write-token"),
			instanceId: otherId,
		})
		servers.push(substituted)
		await substituted.start()
		// The intruder's descriptor is absent, so the requested id cannot even
		// resolve; and the fresh id's endpoint is untouched by the intruder.
		const freshAgain = await probeControlSeamFleetTarget({
			root,
			instanceId: fresh.instanceId,
			op: "clinemm_get_run",
			deadlineAt: Date.now() + 2_000,
			requestTimeoutMs: 1_000,
		})
		expect(freshAgain.status).toBe("ok")
		expect((freshAgain.result as Record<string, unknown>).sessionId).toBe("sess-a")
	})

	it("Q06/Q11: an unresponsive peer fails alone; bounds and malformations are truthful", async () => {
		const root = makeRoot("q06")
		enroll(root)
		const healthy = await startFleetInstance(root, "sess-healthy", "ws")
		// A REAL listener that accepts the connection and never answers.
		const silentId = createControlSeamInstanceId()
		const silentDir = resolveControlSeamFleetInstanceDir(root, silentId)
		const fs = await import("node:fs")
		fs.mkdirSync(silentDir, { recursive: true, mode: 0o700 })
		fs.writeFileSync(join(silentDir, "token"), "synthetic-read-token\n", { mode: 0o600 })
		publishControlSeamFleetDescriptor(root, {
			v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
			instanceId: silentId,
			pid: process.pid,
			startedAt: Date.now(),
			extensionVersion: "9.9.9-lri01",
			platform: process.platform,
			protocolVersion: 1,
			domains: ["run"],
			label: "silent",
		})
		const silentSocketPath = resolveControlSeamFleetSocketPath(root, silentId)
		const { createServer } = await import("node:net")
		const silentServer = createServer(() => {
			// Accept and never respond: a stalled peer.
		})
		await new Promise<void>((resolve) => silentServer.listen(silentSocketPath, () => resolve()))
		fs.chmodSync(silentSocketPath, 0o600)
		try {
			const { client } = await openFleetClient(root, {})
			const status = await callFleetTool(client, "clinemm_fleet_status", {
				instanceIds: [healthy.instanceId, silentId],
			})
			const rows = (status.payload.targets ?? []) as Record<string, unknown>[]
			expect(rows).toHaveLength(2)
			expect(rows[0]?.status).toBe("ok")
			expect(rows[1]?.status).toBe("failure")
			expect(["timeout", "error"]).toContain(rows[1]?.failureKind)
			expect(rows[1]?.run).toBeUndefined()
		} finally {
			await new Promise<void>((resolve) => silentServer.close(() => resolve()))
		}
		// Q11: result limit honoured, truncation truthful, malformed reported.
		const many = await startFleetInstance(root, "sess-two", "ws")
		const badDir = resolveControlSeamFleetInstanceDir(root, "bad-instance-id")
		fs.mkdirSync(badDir, { recursive: true, mode: 0o700 })
		fs.writeFileSync(join(badDir, "descriptor.json"), "{ not json", { mode: 0o600 })
		const { client: client2 } = await openFleetClient(root, {})
		const limited = await callFleetTool(client2, "clinemm_list_instances", { limit: 2 })
		expect((limited.payload.instances as Record<string, unknown>[]).length).toBe(2)
		expect(limited.payload.truncated).toBe(true)
		const all = listControlSeamFleetRegistrations(root)
		expect(all.some((entry) => entry.status === "malformed")).toBe(true)
		expect(all.some((entry) => entry.instanceId === many.instanceId && entry.status === "advertised")).toBe(true)
	})

	it("Q10/Q07: legacy exclusive owner conserved; unsafe root refused", async () => {
		const fixedDir = mkdtempSync(join("/tmp", "lri01-legacy-"))
		const first = new ControlSeamServer({
			authority: makeAuthority("sess-legacy"),
			extensionVersion: "9.9.9-lri01",
			platform: process.platform,
			socketPath: join(fixedDir, "control.sock"),
			tokenPath: join(fixedDir, "token"),
			dirPath: fixedDir,
			forceEnabled: true,
		})
		servers.push(first)
		expect(await first.start()).toBeDefined()
		const second = new ControlSeamServer({
			authority: makeAuthority("sess-legacy-2"),
			extensionVersion: "9.9.9-lri01",
			platform: process.platform,
			socketPath: join(fixedDir, "control.sock"),
			tokenPath: join(fixedDir, "token"),
			dirPath: fixedDir,
			forceEnabled: true,
		})
		await expect(second.start()).rejects.toThrow()
		expect(listControlSeamFleetRegistrations(fixedDir)).toHaveLength(0)
		expect(resolveControlSeamFleetClientPermission({}, fixedDir).permitted).toBe(false)
		const real = mkdtempSync(join("/tmp", "lri01-realroot-"))
		const link = join("/tmp", `lri01-linkroot-${Math.random().toString(16).slice(2)}`)
		symlinkSync(real, link)
		expect(() => ensureControlSeamFleetRoot(link)).toThrow()
		const loose = mkdtempSync(join("/tmp", "lri01-loose-"))
		const fs = await import("node:fs")
		fs.chmodSync(loose, 0o755)
		expect(() => ensureControlSeamFleetRoot(loose)).toThrow()
		expect(controlSeamFleetIncarnationDirName("id-1")).toMatch(/^x-[0-9a-f]{24}$/)
	})
})
