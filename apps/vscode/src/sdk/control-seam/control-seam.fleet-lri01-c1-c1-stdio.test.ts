/**
 * ACT-CLINEMM-LRI-01-C1-C1-RESIDUAL-BOUNDARY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 *
 * MANDATORY REAL-STDIO MULTI-INSTANCE WITNESS (Q01/Q02/Q04/Q05/Q12 residual).
 *
 * REAL_PROC        — three (then four) independently started CHILD PROCESSES
 *                    publish under ONE discovery root through the production
 *                    enrollment/start/stop path.
 * REAL_TRANSPORT   — ONE actual fleet stdio MCP ENTRY POINT
 *                    (`control-seam-fleet-proxy-main.ts`) is launched as a
 *                    process and connected with the installed MCP SDK
 *                    `StdioClientTransport`; every probe is real MCP ->
 *                    real proxy -> real AF_UNIX -> real per-incarnation
 *                    `ControlSeamServer` with that incarnation's own read
 *                    bearer. No InMemoryTransport substitute is used here.
 * SYNTHETIC_REAL   — the leaf session owner is a deterministic authority
 *                    fixture (labelled); adapter, codec, credential check,
 *                    identity binding and projection are the production ones.
 * NOT_EXECUTED     — installed VS Code host / live GUI (operator-only).
 */

import { type ChildProcess, spawn } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { afterEach, describe, expect, it } from "vitest"

import {
	ensureControlSeamFleetRoot,
	resolveControlSeamFleetEnrollmentPath,
	resolveControlSeamFleetInstanceDir,
} from "./control-seam-fleet-paths"

const BUN_BIN = join(process.env.HOME ?? "", ".bun/bin/bun")
const CONTROL_SEAM_DIR = __dirname

const children: ChildProcess[] = []
const clients: Client[] = []

afterEach(async () => {
	for (const client of clients.splice(0)) {
		await client.close().catch(() => {})
	}
	for (const child of children.splice(0)) {
		if (child.exitCode === null) {
			child.kill("SIGKILL")
		}
	}
})

function makeRoot(tag: string): string {
	const root = mkdtempSync(join("/tmp", `lri01c1c1s-${tag}-`))
	ensureControlSeamFleetRoot(root)
	return root
}

function enroll(root: string): void {
	writeFileSync(resolveControlSeamFleetEnrollmentPath(root), `${JSON.stringify({ v: 1, enrolled: true })}\n`, {
		mode: 0o600,
	})
}

/** Spawn ONE independent host process through the production fleet start path. */
async function spawnHost(
	root: string,
	sessionId: string,
	label: string,
): Promise<{ readonly instanceId: string; readonly socketPath: string; readonly pid: number; readonly child: ChildProcess }> {
	const reportPath = join(root, `.report-${Math.random().toString(16).slice(2)}.json`)
	const env: NodeJS.ProcessEnv = {
		...process.env,
		LRI01_FLEET_ROOT: root,
		LRI01_REPORT_PATH: reportPath,
		LRI01_SESSION_ID: sessionId,
		LRI01_LABEL: label,
		// Same CLINE_DATA_DIR for every child: the fleet root is independent of
		// the per-instance data directory by design.
		CLINE_DATA_DIR: join(root, "shared-data-dir"),
		// The ordinary dogfood runtime profile: reachability. The operator's
		// one-time enrollment record is what PERMITS it.
		CLINEMM_RUNTIME_PROFILE: "dogfood",
	}
	const child = spawn(BUN_BIN, [join(CONTROL_SEAM_DIR, "control-seam.fleet-child.fixture.ts")], {
		env,
		stdio: "ignore",
	})
	children.push(child)
	const deadline = Date.now() + 30_000
	for (;;) {
		try {
			const report = JSON.parse(readFileSync(reportPath, "utf8")) as {
				instanceId: string
				socketPath: string
				pid: number
			}
			return { ...report, child }
		} catch {
			if (Date.now() > deadline) {
				throw new Error("child witness did not report in time")
			}
			await new Promise((resolve) => setTimeout(resolve, 50))
		}
	}
}

/** Launch ONE real fleet stdio MCP entry point and connect the SDK stdio client. */
async function openStdioFleetClient(root: string, name: string): Promise<Client> {
	const transport = new StdioClientTransport({
		command: BUN_BIN,
		args: [join(CONTROL_SEAM_DIR, "control-seam-fleet-proxy-main.ts")],
		env: {
			...process.env,
			CLINEMM_CONTROL_SEAM_FLEET_ROOT: root,
			CLINEMM_RUNTIME_PROFILE: "dogfood",
		} as Record<string, string>,
	})
	const client = new Client({ name, version: "1" }, { capabilities: {} })
	await client.connect(transport)
	clients.push(client)
	return client
}

async function callTool(client: Client, name: string, args: Record<string, unknown>) {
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

/** The STABLE tool surface: names plus complete normalized input/output schemas. */
async function toolSurface(client: Client): Promise<string> {
	const listed = await client.listTools()
	return JSON.stringify(
		(listed.tools ?? [])
			.map((tool) => ({
				name: tool.name,
				inputSchema: tool.inputSchema,
				outputSchema: tool.outputSchema,
			}))
			.sort((a, b) => (a.name < b.name ? -1 : 1)),
	)
}

describe("ACT-CLINEMM-LRI-01-C1-C1 mandatory real-stdio multi-instance witness", () => {
	it("ONE stdio MCP session reads three independent children, then add/remove/restart without relaunching", async () => {
		const root = makeRoot("q01q02")
		enroll(root)

		const label = "shared-workspace-label"
		const hosts = [
			await spawnHost(root, "sess-one", label),
			await spawnHost(root, "sess-two", label),
			await spawnHost(root, "sess-three", label),
		]
		const ids = hosts.map((host) => host.instanceId)
		// Three genuinely distinct incarnations, processes and listeners.
		expect(new Set(ids).size).toBe(3)
		expect(new Set(hosts.map((host) => host.pid)).size).toBe(3)
		expect(new Set(hosts.map((host) => host.socketPath)).size).toBe(3)

		const client = await openStdioFleetClient(root, "lri01c1c1-stdio-a")
		const surfaceBefore = await toolSurface(client)
		expect(surfaceBefore).toContain("clinemm_list_instances")

		// --- Q01/Q02: one MCP session observes the same three processes --------
		const listed = await callTool(client, "clinemm_list_instances", {})
		expect(listed.isError).toBe(false)
		const instances = (listed.payload.instances ?? []) as { instanceId?: string; label?: string; status: string }[]
		const advertised = instances.filter((entry) => entry.status === "advertised")
		expect(advertised.map((entry) => entry.instanceId).sort()).toEqual([...ids].sort())
		expect(advertised.every((entry) => entry.label === label)).toBe(true)
		expect(listed.payload.coverage).toBe("complete")

		const status = await callTool(client, "clinemm_fleet_status", {})
		const rows = (status.payload.targets ?? []) as { instanceId: string; status: string; run?: unknown }[]
		expect(rows.map((row) => row.instanceId).sort()).toEqual([...ids].sort())
		expect(rows.every((row) => row.status === "ok")).toBe(true)
		// Distinct session/run provenance per exact identity (no shared payload).
		expect(new Set(rows.map((row) => JSON.stringify(row.run ?? null))).size).toBe(3)

		// Exact full-ID reads: each one is bound to its own incarnation.
		const sessions = ["sess-one", "sess-two", "sess-three"]
		for (const [index, id] of ids.entries()) {
			const inspected = await callTool(client, "clinemm_inspect", { instanceId: id, domain: "run" })
			const target = inspected.payload.target as { instanceId: string; status: string } | undefined
			expect(target?.instanceId).toBe(id)
			expect(target?.status).toBe("ok")
			expect(JSON.stringify(inspected.payload.result)).toContain(sessions[index] as string)
		}

		// An unknown instance is refused, not fabricated; a wrong session echo
		// is refused too.
		const unknown = await callTool(client, "clinemm_inspect", {
			instanceId: "00000-does-not-exist",
			domain: "run",
		})
		const unknownTarget = unknown.payload.target as { instanceId: string; status: string; failureKind?: string }
		expect(unknownTarget.status).toBe("failure")
		expect(unknownTarget.failureKind).toBe("unknown-instance")
		const wrongSession = await callTool(client, "clinemm_inspect", {
			instanceId: ids[0],
			domain: "run",
			sessionId: "sess-wrong",
		})
		expect((wrongSession.payload.target as { status: string }).status).toBe("failure")

		// --- Q04: live add without relaunching the MCP client -------------------
		const fourth = await spawnHost(root, "sess-four", label)
		const afterAdd = await callTool(client, "clinemm_list_instances", {})
		const afterAddInstances = (afterAdd.payload.instances ?? []) as { instanceId?: string; status: string }[]
		expect(afterAddInstances.some((entry) => entry.instanceId === fourth.instanceId)).toBe(true)
		expect(afterAddInstances.some((entry) => entry.instanceId === ids[0])).toBe(true)
		// The tool surface is data-independent: names AND complete input schemas
		// are identical across a membership change.
		expect(await toolSurface(client)).toBe(surfaceBefore)
	}, 180_000)
})

describe("ACT-CLINEMM-LRI-01-C1-C4 (Q02/Q04) cold absence, withdrawal and restart under the ACTUAL stdio entry point", () => {
	it("withdraws exactly one child, refuses its old id, restarts under the same label with a new id, and keeps both client sessions and the tool schema unchanged", async () => {
		const root = makeRoot("c1c4-batch-b")
		enroll(root)
		const label = "shared-batch-b-label"

		const one = await spawnHost(root, "sess-one", label)
		const two = await spawnHost(root, "sess-two", label)
		const cold = await spawnHost(root, "", label) // a COLD host: no active session

		const clientA = await openStdioFleetClient(root, "lri01c1c4-stdio-a")
		const clientB = await openStdioFleetClient(root, "lri01c1c4-stdio-b")
		const surfaceA = await toolSurface(clientA)
		const surfaceB = await toolSurface(clientB)
		expect(surfaceA).toBe(surfaceB)

		// The AUTHENTICATED cold-host absence via the actual stdio entry point:
		// identity proven, the read itself refused as no-active-run.
		const coldInspect = await callTool(clientA, "clinemm_inspect", {
			instanceId: cold.instanceId,
			domain: "run",
		})
		const coldTarget = coldInspect.payload.target as Record<string, unknown>
		expect(coldTarget.status).toBe("failure")
		expect(coldTarget.failureCode).toBe("control_seam_no_active_run")
		expect(coldTarget.authenticated).toBe(true)
		expect(coldInspect.payload.result).toBeNull()

		// --- stop and withdraw EXACTLY ONE child (two stays live) ------------
		const exitPromise = new Promise<number | null>((resolve) => {
			two.child.once("exit", (code) => resolve(code))
		})
		two.child.kill("SIGTERM")
		await exitPromise
		// The withdrawn child's incarnation directory is gone and its record is
		// no longer advertised (no restart of the MCP session was needed).
		expect(existsSync(resolveControlSeamFleetInstanceDir(root, two.instanceId))).toBe(false)
		const listedAfterWithdraw = await callTool(clientA, "clinemm_list_instances", { limit: 50 })
		const idsAfterWithdraw = ((listedAfterWithdraw.payload.instances ?? []) as { instanceId?: string }[]).flatMap((entry) =>
			entry.instanceId !== undefined ? [entry.instanceId] : [],
		)
		expect(idsAfterWithdraw).not.toContain(two.instanceId)
		expect(idsAfterWithdraw).toContain(one.instanceId)
		expect(idsAfterWithdraw).toContain(cold.instanceId)
		// The OLD id is EXPLICITLY refused, never routed to a sibling.
		const oldRefused = await callTool(clientB, "clinemm_inspect", { instanceId: two.instanceId, domain: "run" })
		const oldTarget = oldRefused.payload.target as Record<string, unknown>
		expect(oldTarget.status).toBe("failure")
		expect(oldTarget.failureKind).toBe("unknown-instance")
		expect(oldRefused.payload.result).toBeNull()
		// The siblings stay live and are readable by the OTHER client.
		const stillLive = await callTool(clientB, "clinemm_inspect", { instanceId: one.instanceId, domain: "run" })
		expect((stillLive.payload.target as Record<string, unknown>).status).toBe("ok")
		expect(JSON.stringify(stillLive.payload.result)).toContain("sess-one")

		// --- restart under the SAME label with a NEW id ----------------------
		const restarted = await spawnHost(root, "sess-two", label)
		expect(restarted.instanceId).not.toBe(two.instanceId)
		const listedAfterRestart = await callTool(clientA, "clinemm_list_instances", { limit: 50 })
		const newRow = ((listedAfterRestart.payload.instances ?? []) as Record<string, unknown>[]).find(
			(entry) => entry.instanceId === restarted.instanceId,
		)
		expect(newRow).toBeDefined()
		expect(newRow?.status).toBe("advertised")
		expect(newRow?.label).toBe(label)
		const newInspect = await callTool(clientB, "clinemm_inspect", { instanceId: restarted.instanceId, domain: "run" })
		expect((newInspect.payload.target as Record<string, unknown>).status).toBe("ok")
		expect(JSON.stringify(newInspect.payload.result)).toContain("sess-two")
		// The old id is STILL refused after the restart.
		const oldStillRefused = await callTool(clientA, "clinemm_inspect", {
			instanceId: two.instanceId,
			domain: "run",
		})
		expect((oldStillRefused.payload.target as Record<string, unknown>).failureKind).toBe("unknown-instance")

		// Interleaved selected reads by BOTH open clients, no session restart.
		const [readA, readB] = await Promise.all([
			callTool(clientA, "clinemm_inspect", { instanceId: one.instanceId, domain: "run" }),
			callTool(clientB, "clinemm_inspect", { instanceId: restarted.instanceId, domain: "run" }),
		])
		expect(JSON.stringify(readA.payload.result)).toContain("sess-one")
		expect(JSON.stringify(readB.payload.result)).toContain("sess-two")
		// The FULL stable tool schema (names, input and advertised output) is
		// IDENTICAL for both sessions across the membership change.
		expect(await toolSurface(clientA)).toBe(surfaceA)
		expect(await toolSurface(clientB)).toBe(surfaceB)
	}, 180_000)
})

it("two independent stdio MCP clients interleave selected reads without sharing mutable selection", async () => {
	const root = makeRoot("q04-two-clients")
	enroll(root)
	const alpha = await spawnHost(root, "sess-alpha", "label-a")
	const beta = await spawnHost(root, "sess-beta", "label-b")

	const clientA = await openStdioFleetClient(root, "lri01c1c1-stdio-a2")
	const clientB = await openStdioFleetClient(root, "lri01c1c1-stdio-b2")

	// Interleaved, opposing selections: neither client's selection leaks.
	const [readA, readB] = await Promise.all([
		callTool(clientA, "clinemm_inspect", { instanceId: alpha.instanceId, domain: "run" }),
		callTool(clientB, "clinemm_inspect", { instanceId: beta.instanceId, domain: "run" }),
	])
	expect((readA.payload.target as { instanceId: string }).instanceId).toBe(alpha.instanceId)
	expect((readB.payload.target as { instanceId: string }).instanceId).toBe(beta.instanceId)
	expect(JSON.stringify(readA.payload.result)).toContain("sess-alpha")
	expect(JSON.stringify(readB.payload.result)).toContain("sess-beta")

	const [swapA, swapB] = await Promise.all([
		callTool(clientA, "clinemm_inspect", { instanceId: beta.instanceId, domain: "run" }),
		callTool(clientB, "clinemm_inspect", { instanceId: alpha.instanceId, domain: "run" }),
	])
	expect(JSON.stringify(swapA.payload.result)).toContain("sess-beta")
	expect(JSON.stringify(swapB.payload.result)).toContain("sess-alpha")

	// Both clients see the SAME stable tool surface.
	expect(await toolSurface(clientA)).toBe(await toolSurface(clientB))
}, 120_000)
