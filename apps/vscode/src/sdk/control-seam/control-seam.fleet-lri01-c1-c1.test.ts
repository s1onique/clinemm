/**
 * ACT-CLINEMM-LRI-01-C1-C1-RESIDUAL-BOUNDARY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 *
 * RESIDUAL BOUNDARY witnesses (R1–R4) for the fleet discovery / cleanup /
 * deadline seams. Every observation here is a REAL filesystem operation on a
 * disposable private /tmp root: no real user fleet root, no real credential
 * and no user configuration is touched.
 *
 * REAL_PROC        — the FIFO / blocking-read witnesses run in a disposable
 *                    child process with an independent watchdog, so a blocked
 *                    syscall can never hang the test runner.
 * REAL_FS          — real FIFO (`mkfifo`), real symlink, real mode bits, real
 *                    derived incarnation directories.
 * REAL_TRANSPORT   — R2 uses the real SDK MCP client over the real fleet proxy
 *                    and a real AF_UNIX fleet listener.
 * SYNTHETIC_REAL   — the descriptors and the leaf session owner are
 *                    hand-written fixtures; the registry, boundary checks,
 *                    projection and transport are the production ones.
 */

import { execFileSync, spawnSync } from "node:child_process"
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js"
import { afterEach, describe, expect, it } from "vitest"

import type { ControlSeamAuthority } from "./control-seam-authority"
import { type ControlSeamFleetEndpointHandle, startControlSeamFleetEndpoint } from "./control-seam-fleet-endpoint"
import {
	controlSeamFleetIncarnationDirName,
	ensureControlSeamFleetRoot,
	readControlSeamFleetPrivateFile,
	resolveControlSeamFleetEnrollmentPath,
	resolveControlSeamFleetInstanceDir,
} from "./control-seam-fleet-paths"
import { createControlSeamFleetProxyServer } from "./control-seam-fleet-proxy"
import {
	CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
	findControlSeamFleetRegistration,
	publishControlSeamFleetDescriptor,
	removeControlSeamFleetInstanceDir,
	scanControlSeamFleetRegistrations,
	withdrawControlSeamFleetDescriptor,
} from "./control-seam-fleet-registry"

const handles: ControlSeamFleetEndpointHandle[] = []
afterEach(async () => {
	for (const handle of handles.splice(0)) {
		await handle.dispose()
	}
})

/** The bun binary that runs the disposable child fixture (it executes TS natively). */
const BUN_BIN = join(process.env.HOME ?? "", ".bun/bin/bun")

/** A disposable, private, owned fleet root (0700, this uid) under /tmp. */
function makeRoot(tag: string): string {
	const root = mkdtempSync(join("/tmp", `lri01c1c1-${tag}-`))
	ensureControlSeamFleetRoot(root)
	return root
}

/** Create the derived incarnation directory of `instanceId` (0700). */
function makeInstanceDir(root: string, instanceId: string): string {
	const dir = resolveControlSeamFleetInstanceDir(root, instanceId)
	mkdirSync(dir, { recursive: true, mode: 0o700 })
	chmodSync(dir, 0o700)
	return dir
}

function enroll(root: string): void {
	writeFileSync(resolveControlSeamFleetEnrollmentPath(root), `${JSON.stringify({ v: 1, enrolled: true })}\n`, {
		mode: 0o600,
	})
}

function descriptorFor(instanceId: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
		instanceId,
		pid: process.pid,
		startedAt: Date.now(),
		extensionVersion: "9.9.9-c1c1",
		platform: process.platform,
		protocolVersion: 2,
		domains: ["run"],
		...extra,
	}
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
		readWorkspaceRoot: async () => "/tmp/lri01c1c1-workspace",
		startAct: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		cancelRun: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
	}
}

async function openFleetClient(root: string) {
	const server = createControlSeamFleetProxyServer({ root, env: {} })
	const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
	const client = new Client({ name: "lri01c1c1-client", version: "1" }, { capabilities: {} })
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

/** A platform that cannot create a FIFO cannot supply the mandatory witness. */
function mkfifo(path: string): boolean {
	try {
		execFileSync("mkfifo", [path], { stdio: "ignore" })
		return lstatSync(path).isFIFO()
	} catch {
		return false
	}
}

/**
 * Run ONE operation in a disposable child process under an INDEPENDENT
 * watchdog. Returns `blocked: true` when the operation never returned
 * (the watchdog terminated the child), never disguising a timeout as success.
 */
function runChild(
	mode: "read-private-file" | "withdraw" | "remove-dir",
	payload: { readonly root?: string; readonly target?: string; readonly instanceId?: string },
	watchdogMs = 8_000,
): { readonly blocked: boolean; readonly outcome?: string; readonly reason?: string; readonly exitStatus: number | null } {
	const reportPath = join(mkdtempSync(join("/tmp", "lri01c1c1-child-")), `report-${Math.random().toString(16).slice(2)}.json`)
	const child = spawnSync(BUN_BIN, [join(__dirname, "control-seam.fleet-fifo-child.fixture.ts")], {
		env: {
			...process.env,
			LRI01C1C1_MODE: mode,
			LRI01C1C1_REPORT: reportPath,
			...(payload.root !== undefined ? { LRI01C1C1_ROOT: payload.root } : {}),
			...(payload.target !== undefined ? { LRI01C1C1_TARGET: payload.target } : {}),
			...(payload.instanceId !== undefined ? { LRI01C1C1_ID: payload.instanceId } : {}),
		},
		stdio: "ignore",
		timeout: watchdogMs,
	})
	const raw = existsSync(reportPath) ? readFileSync(reportPath, "utf8") : ""
	const line = raw.split("\n").find((entry) => entry.startsWith("RESULT "))
	if (raw.includes("ENTER") && line === undefined) {
		// The child entered the operation and never returned: a blocked read.
		return { blocked: true, exitStatus: child.status }
	}
	const parsed = line !== undefined ? (JSON.parse(line.slice("RESULT ".length)) as Record<string, unknown>) : {}
	return {
		blocked: child.signal !== null && child.status === null,
		outcome: typeof parsed.outcome === "string" ? parsed.outcome : undefined,
		reason: typeof parsed.reason === "string" ? parsed.reason : undefined,
		exitStatus: child.status,
	}
}

describe("ACT-CLINEMM-LRI-01-C1-C1 (R1) an invalid special leaf must fail fast", () => {
	it("refuses a private FIFO leaf promptly, with no writer on the other end", () => {
		const root = makeRoot("r1-fifo")
		const dir = makeInstanceDir(root, "fifo-instance")
		const fifoPath = join(dir, "descriptor.json")
		expect(mkfifo(fifoPath), "mkfifo unavailable on this platform").toBe(true)

		const result = runChild("read-private-file", { target: fifoPath })
		expect(result.blocked).toBe(false)
		expect(result.outcome).toBe("refused")
		expect(result.reason).toBe("not-a-regular-file")
		expect(result.exitStatus).toBe(0)
	})

	it("still reads a healthy private regular file and still fails closed on an unsafe mode", () => {
		const root = makeRoot("r1-regular")
		const dir = makeInstanceDir(root, "regular-instance")
		const goodPath = join(dir, "descriptor.json")
		writeFileSync(goodPath, `${JSON.stringify(descriptorFor("regular-instance"))}\n`, { mode: 0o600 })
		expect(readControlSeamFleetPrivateFile(goodPath, 4096)).toContain("regular-instance")

		const loosePath = join(dir, "loose.json")
		writeFileSync(loosePath, "hello\n", { mode: 0o600 })
		chmodSync(loosePath, 0o644)
		expect(() => readControlSeamFleetPrivateFile(loosePath, 4096)).toThrowError(/mode/)
	})

	it("bounds the read at the descriptor: maxBytes+1 is rejected, never loaded whole", () => {
		const root = makeRoot("r1-bound")
		const dir = makeInstanceDir(root, "bound-instance")
		const atBound = join(dir, "at-bound.json")
		writeFileSync(atBound, "x".repeat(4096), { mode: 0o600 })
		expect(readControlSeamFleetPrivateFile(atBound, 4096)).toHaveLength(4096)

		const overBound = join(dir, "over-bound.json")
		writeFileSync(overBound, "x".repeat(4097), { mode: 0o600 })
		expect(() => readControlSeamFleetPrivateFile(overBound, 4096)).toThrowError(/byte bound/)
	})

	it("refuses a symlink leaf without following it", () => {
		const root = makeRoot("r1-symlink")
		const dir = makeInstanceDir(root, "symlink-instance")
		const outside = join(root, "outside-leaf.json")
		writeFileSync(outside, `${JSON.stringify(descriptorFor("symlink-instance"))}\n`, { mode: 0o600 })
		const leaf = join(dir, "descriptor.json")
		symlinkSync(outside, leaf)
		expect(() => readControlSeamFleetPrivateFile(leaf, 4096)).toThrowError(/symbolic link/)
	})
})

describe("ACT-CLINEMM-LRI-01-C1-C1 (R2) no selectable identity from a mismatched registration", () => {
	it("a descriptor claiming a registered id from ANOTHER derived directory yields no selectable identity", async () => {
		const root = makeRoot("r2-mismatch")
		enroll(root)
		const handle = await startControlSeamFleetEndpoint({
			authority: makeAuthority("sess-r2"),
			extensionVersion: "9.9.9-c1c1",
			platform: process.platform,
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		expect(handle).toBeDefined()
		if (!handle) {
			return
		}
		handles.push(handle)
		const legit = handle.instanceId

		// A structurally VALID descriptor that claims the legit identity, placed
		// in a DIFFERENT derived incarnation directory.
		const impostorId = "impostor-incarnation"
		const impostorDir = makeInstanceDir(root, impostorId)
		writeFileSync(join(impostorDir, "descriptor.json"), `${JSON.stringify(descriptorFor(legit))}\n`, {
			mode: 0o600,
		})

		const scan = scanControlSeamFleetRegistrations(root)
		const mismatchRow = scan.registrations.find((entry) => entry.dirName === controlSeamFleetIncarnationDirName(impostorId))
		expect(mismatchRow?.status).toBe("malformed")
		expect(mismatchRow?.reason).toBe("identity-directory-mismatch")
		// An untrusted claim is NOT an identity, and NOT a routing key.
		expect(mismatchRow?.instanceId).toBeUndefined()

		const { client } = await openFleetClient(root)
		const status = await callFleetTool(client, "clinemm_fleet_status", {})
		const rows = (status.payload.targets ?? []) as { instanceId: string; status: string }[]
		// One actual endpoint, at most one accepted observation of it.
		expect(rows.filter((row) => row.instanceId === legit && row.status === "ok")).toHaveLength(1)
		expect(rows).toHaveLength(1)

		// The explicit selected read still resolves exactly once.
		const inspected = await callFleetTool(client, "clinemm_inspect", { instanceId: legit, domain: "run" })
		const target = inspected.payload.target as { instanceId: string; status: string } | undefined
		expect(target?.instanceId).toBe(legit)
		expect(target?.status).toBe("ok")
	})

	it("a duplicate id in the caller's explicit array produces one selected row per incarnation", async () => {
		const root = makeRoot("r2-dup-explicit")
		enroll(root)
		const handle = await startControlSeamFleetEndpoint({
			authority: makeAuthority("sess-r2-dup"),
			extensionVersion: "9.9.9-c1c1",
			platform: process.platform,
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		if (!handle) {
			return
		}
		handles.push(handle)
		const { client } = await openFleetClient(root)
		const status = await callFleetTool(client, "clinemm_fleet_status", {
			instanceIds: [handle.instanceId, handle.instanceId],
		})
		const rows = (status.payload.targets ?? []) as { instanceId: string; status: string }[]
		expect(rows).toHaveLength(1)
		expect(rows[0]?.instanceId).toBe(handle.instanceId)
		expect(rows[0]?.status).toBe("ok")
	})

	it("an unsupported-version record claiming a foreign id exposes no selectable identity", () => {
		const root = makeRoot("r2-unsupported")
		const legitId = "legit-unsupported-peer"
		const legitDir = makeInstanceDir(root, legitId)
		writeFileSync(join(legitDir, "descriptor.json"), `${JSON.stringify(descriptorFor(legitId))}\n`, { mode: 0o600 })

		const foreignDir = makeInstanceDir(root, "foreign-version-dir")
		writeFileSync(join(foreignDir, "descriptor.json"), `${JSON.stringify({ ...descriptorFor(legitId), v: 99 })}\n`, {
			mode: 0o600,
		})
		const scan = scanControlSeamFleetRegistrations(root)
		const foreign = scan.registrations.find(
			(entry) => entry.dirName === controlSeamFleetIncarnationDirName("foreign-version-dir"),
		)
		expect(foreign?.status).toBe("unsupported-version")
		expect(foreign?.instanceId).toBeUndefined()

		const selectable = scan.registrations.flatMap((entry) => (entry.instanceId !== undefined ? [entry.instanceId] : []))
		expect(selectable).toEqual([legitId])
		expect(findControlSeamFleetRegistration(root, legitId)?.status).toBe("advertised")
	})

	it("irrelevant directory names do not consume the bounded scan cap, and truncation stays truthful", () => {
		const root = makeRoot("r2-scan-cap")
		const targetId = "scan-target-instance"
		const targetDir = makeInstanceDir(root, targetId)
		writeFileSync(join(targetDir, "descriptor.json"), `${JSON.stringify(descriptorFor(targetId))}\n`, { mode: 0o600 })
		for (let index = 0; index < 90; index++) {
			mkdirSync(join(root, `noise-${index}`), { recursive: true, mode: 0o700 })
		}
		const single = scanControlSeamFleetRegistrations(root, { limit: 1 })
		expect(single.truncated).toBe(false)
		expect(single.inspected).toBe(1)
		expect(single.registrations.some((entry) => entry.instanceId === targetId)).toBe(true)

		// A real candidate beyond the cap is reported as truncation, never as an
		// invented global count.
		const secondId = "scan-second-instance"
		const secondDir = makeInstanceDir(root, secondId)
		writeFileSync(join(secondDir, "descriptor.json"), `${JSON.stringify(descriptorFor(secondId))}\n`, { mode: 0o600 })
		const capped = scanControlSeamFleetRegistrations(root, { limit: 1 })
		expect(capped.truncated).toBe(true)
		expect(capped.inspected).toBe(1)
		expect(capped.registrations).toHaveLength(1)
	})
})

describe("ACT-CLINEMM-LRI-01-C1-C1 (R3) bounded, non-following ownership cleanup", () => {
	it("withdrawal refuses a FIFO descriptor record without blocking", () => {
		const root = makeRoot("r3-withdraw-fifo")
		const id = "withdraw-fifo-instance"
		const dir = makeInstanceDir(root, id)
		expect(mkfifo(join(dir, "descriptor.json")), "mkfifo unavailable on this platform").toBe(true)

		const result = runChild("withdraw", { root, instanceId: id })
		expect(result.blocked).toBe(false)
		expect(result.outcome).toBe("left")
		expect(result.exitStatus).toBe(0)
	})

	it("withdrawal refuses a SYMLINKED descriptor record without following it", () => {
		const root = makeRoot("r3-withdraw-symlink")
		const id = "withdraw-symlink-instance"
		const dir = makeInstanceDir(root, id)
		const outside = join(root, "outside-descriptor.json")
		writeFileSync(outside, `${JSON.stringify(descriptorFor(id))}\n`, { mode: 0o600 })
		const leaf = join(dir, "descriptor.json")
		symlinkSync(outside, leaf)

		const result = runChild("withdraw", { root, instanceId: id })
		expect(result.blocked).toBe(false)
		expect(result.outcome).toBe("left")
		// Neither the link nor the target was touched.
		expect(lstatSync(leaf).isSymbolicLink()).toBe(true)
		expect(readFileSync(outside, "utf8")).toContain(id)
	})

	it("directory removal refuses a FIFO owner record without blocking", () => {
		const root = makeRoot("r3-removedir-fifo")
		const id = "removedir-fifo-instance"
		const dir = makeInstanceDir(root, id)
		expect(mkfifo(join(dir, "owner.json")), "mkfifo unavailable on this platform").toBe(true)

		const result = runChild("remove-dir", { root, instanceId: id })
		expect(result.blocked).toBe(false)
		expect(result.outcome).toBe("left")
		expect(result.exitStatus).toBe(0)
	})

	it("a still-authorized same-incarnation record is still withdrawn and the foreign one is conserved", () => {
		const root = makeRoot("r3-authorized")
		const id = "authorized-instance"
		makeInstanceDir(root, id)
		publishControlSeamFleetDescriptor(root, descriptorFor(id) as never)
		const descriptorPath = join(resolveControlSeamFleetInstanceDir(root, id), "descriptor.json")
		expect(withdrawControlSeamFleetDescriptor(root, id)).toBe(true)
		expect(existsSync(descriptorPath)).toBe(false)

		// A record that belongs to ANOTHER incarnation is never removed.
		const ownerId = "owner-instance"
		const otherId = "other-instance"
		const otherDir = makeInstanceDir(root, otherId)
		writeFileSync(join(otherDir, "descriptor.json"), `${JSON.stringify(descriptorFor(ownerId))}\n`, { mode: 0o600 })
		expect(withdrawControlSeamFleetDescriptor(root, otherId)).toBe(false)
		expect(existsSync(join(otherDir, "descriptor.json"))).toBe(true)
	})

	it("an unsafe-mode owner record blocks directory removal (fail closed, directory conserved)", () => {
		const root = makeRoot("r3-owner-mode")
		const id = "owner-mode-instance"
		const dir = makeInstanceDir(root, id)
		const ownerPath = join(dir, "owner.json")
		writeFileSync(ownerPath, `${JSON.stringify({ v: 1, instanceId: id, pid: process.pid })}\n`, { mode: 0o600 })
		chmodSync(ownerPath, 0o644)
		expect(removeControlSeamFleetInstanceDir(root, id)).toBe(false)
		expect(existsSync(dir)).toBe(true)
	})
})
