/**
 * ACT-CLINEMM-WTR-01-C2 — F04 EXECUTABLE DISCRIMINATORS.
 *
 * F04 (P0) — FACADE LIFETIME AND ACTIVE-JOB OWNERSHIP.
 *
 * The entry subject disposed the previous facade root IMMEDIATELY in `publish()`
 * and in `refreshWorkspaceToolchain()`. A facade root is an immutable PATH
 * projection that an already-admitted launch depends on for the whole life of
 * its process tree, so removing it while such a launch is running makes that
 * launch's LATER lookups fall through the composed path to an AMBIENT executable
 * of the same name.
 *
 * The discriminators therefore hold a REAL managed launch open with a file
 * handshake, perform an AUTHORIZED GENERATION REFRESH while it runs, and only
 * then let the launch perform a NESTED lookup by tool name. An ambient
 * substitute of the same name is present on the inherited path throughout.
 *
 * Evidence class: REAL_PRODUCTION_SEAM (real resolver + real `CommandJobManager`
 * + real child processes) with SYNTHETIC inert fixture identities.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import type { HostToolchainSelection, ToolchainRequirement } from "./toolchain-dependency-binding"
import {
	refreshWorkspaceToolchain,
	resetWorkspaceToolchainDiagnostics,
	resetWorkspaceToolchainSnapshots,
	resolveWorkspaceToolchain,
	WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME,
	type WorkspaceToolchainAuthorityContext,
} from "./workspace-toolchain-resolution"

const NODE_OLD = "v26.0.0"
const NODE_NEW = "v27.0.0"
const AMBIENT_IDENTITY = "AMBIENT-SUBSTITUTE"

let root = ""

let savedPath: string | undefined
let savedSandboxMode: string | undefined
let savedTrustedToolchain: string | undefined

function mkdir(...segments: string[]): string {
	const dir = path.join(root, ...segments)
	fs.mkdirSync(dir, { recursive: true })
	return dir
}

/**
 * An INERT fixture executable. Its `--version` branch answers the bounded probe.
 * Every other invocation is a LAUNCH: it announces itself by creating `started`,
 * blocks until `proceed` exists, then performs a NESTED lookup of its own tool
 * name (which resolves through the composed PATH the launch was given) and
 * records the result.
 */
function writeNestedLookupShim(
	dir: string,
	name: string,
	identity: string,
	spec: {
		readonly markerFile: string
		readonly nestedResultFile: string
		readonly started?: string
		readonly proceed?: string
	},
): string {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	const lines = [
		"#!/bin/sh",
		`printf '%s\\n' "$1" >> '${spec.markerFile}'`,
		'if [ "$1" = "--version" ]; then',
		`  printf '%s\\n' '${identity}'`,
		"  exit 0",
		"fi",
		...(spec.started !== undefined && spec.proceed !== undefined
			? [
					`  : > '${spec.started}'`,
					"  i=0",
					`  while [ ! -f '${spec.proceed}' ] && [ $i -lt 600 ]; do i=$((i+1)); sleep 0.01; done`,
				]
			: []),
		`  nested=$(${name} --version 2>&1)`,
		`  printf '%s\\n' "$nested" >> '${spec.nestedResultFile}'`,
		"  exit 0",
	]
	fs.writeFileSync(file, `${lines.join("\n")}\n`, { encoding: "utf8", mode: 0o755 })
	fs.chmodSync(file, 0o755)
	return file
}

/** A pure ambient substitute: it answers a lookup but never a bounded probe. */
function writeAmbientShim(dir: string, name: string, identity: string, markerFile: string): string {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	const lines = ["#!/bin/sh", `printf '%s\\n' '${identity}' >> '${markerFile}'`, `printf '%s\\n' '${identity}'`, "exit 0"]
	fs.writeFileSync(file, `${lines.join("\n")}\n`, { encoding: "utf8", mode: 0o755 })
	fs.chmodSync(file, 0o755)
	return file
}

async function waitForPath(file: string, timeoutMs = 10_000): Promise<void> {
	const deadline = Date.now() + timeoutMs
	for (;;) {
		if (fs.existsSync(file)) return
		if (Date.now() > deadline) throw new Error(`handshake barrier not reached: ${path.basename(file)}`)
		await new Promise((resolve) => setTimeout(resolve, 5))
	}
}

/** Bounded wait for an asynchronous retirement to complete (a condition, not a race). */
async function waitUntilGone(target: string, timeoutMs = 5_000): Promise<boolean> {
	const deadline = Date.now() + timeoutMs
	for (;;) {
		if (!fs.existsSync(target)) return true
		if (Date.now() > deadline) return false
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
}

function declarationPath(workspace: string): string {
	return path.join(workspace, WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME)
}

function declare(workspace: string, configuration: unknown): void {
	fs.mkdirSync(workspace, { recursive: true })
	fs.writeFileSync(declarationPath(workspace), `${JSON.stringify(configuration, null, 2)}\n`, {
		encoding: "utf8",
	})
}

function contentIdentity(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

function approveFixture(
	admittedDirectories: readonly string[],
	pins: readonly { readonly tool: string; readonly executable: string; readonly expectedVersion: string }[],
	configurationRevision: string,
): WorkspaceToolchainAuthorityContext {
	const required: ToolchainRequirement[] = pins.map((pin) => ({
		tool: pin.tool,
		expectedVersion: pin.expectedVersion,
		expectedIdentity: contentIdentity(pin.executable),
	}))
	const selection: HostToolchainSelection = {
		configurationRevision,
		pathProjection: admittedDirectories.map((dir) => fs.realpathSync(dir)),
		required,
	}
	return {
		workspaceTrusted: true,
		operator: { kind: "configured", selection, revision: configurationRevision },
	}
}

function lines(file: string): string[] {
	try {
		return fs
			.readFileSync(file, "utf8")
			.split("\n")
			.filter((line) => line.length > 0)
	} catch {
		return []
	}
}

interface ManagedOutcome {
	readonly state: string
	readonly stdout: string
}

function newManager(workspace: string, authority: WorkspaceToolchainAuthorityContext): CommandJobManager {
	return new CommandJobManager({
		experimentalSandboxWorkspaceRoots: [workspace],
		workspaceToolchainAuthority: authority,
	})
}

async function startManaged(manager: CommandJobManager, command: string, cwd: string): Promise<ManagedOutcome> {
	const start = await manager.start({
		command,
		cwd,
		waitBudgetMs: 30_000,
		executionDeadlineMs: 30_000,
	})
	return { state: start.state, stdout: `${start.stdout ?? ""}`.trim() }
}

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "wtr01c2-f04-"))
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

beforeEach(() => {
	savedPath = process.env.PATH
	savedSandboxMode = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	savedTrustedToolchain = process.env.CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION
	delete process.env.CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	resetWorkspaceToolchainSnapshots()
	resetWorkspaceToolchainDiagnostics()
})

afterEach(() => {
	if (savedPath === undefined) delete process.env.PATH
	else process.env.PATH = savedPath
	if (savedSandboxMode === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandboxMode
	if (savedTrustedToolchain === undefined) delete process.env.CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION
	else process.env.CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION = savedTrustedToolchain
	resetWorkspaceToolchainSnapshots()
})

describe("ACT-CLINEMM-WTR-01-C2 F04: a validated facade is owned by its launch until the terminal boundary", () => {
	it("F04 D1: an already-admitted launch keeps its EXACT authorized mapping across a generation refresh — never the ambient substitute — and a new launch uses the new approved mapping", async () => {
		const binOld = mkdir("f04d1", "bin-old")
		const binNew = mkdir("f04d1", "bin-new")
		const ambientBin = mkdir("f04d1", "ambient")
		const ws = mkdir("f04d1", "workspace")
		const markerOld = path.join(root, "f04d1-old.marker")
		const nestedResult = path.join(root, "f04d1-nested.txt")
		const started = path.join(root, "f04d1.started")
		const proceed = path.join(root, "f04d1.proceed")
		const ambientMarker = path.join(root, "f04d1-ambient.marker")

		const exeOld = writeNestedLookupShim(binOld, "node", NODE_OLD, {
			markerFile: markerOld,
			nestedResultFile: nestedResult,
			started,
			proceed,
		})
		const exeNew = writeNestedLookupShim(binNew, "node", NODE_NEW, {
			markerFile: path.join(root, "f04d1-new.marker"),
			nestedResultFile: path.join(root, "f04d1-new-nested.txt"),
		})
		writeAmbientShim(ambientBin, "node", AMBIENT_IDENTITY, ambientMarker)

		const authorityOld = approveFixture(
			[binOld],
			[{ tool: "node", executable: exeOld, expectedVersion: NODE_OLD }],
			"cfg:wtr01c2-f04-old",
		)
		const authorityNew = approveFixture(
			[binNew],
			[{ tool: "node", executable: exeNew, expectedVersion: NODE_NEW }],
			"cfg:wtr01c2-f04-new",
		)
		declare(ws, {
			configurationRevision: "local:f04d1-old",
			tools: [{ tool: "node", executable: exeOld, expectedVersion: NODE_OLD }],
		})
		// An ambient substitute of the SAME NAME is reachable if the facade entry
		// ever disappears from the composed path.
		process.env.PATH = `${ambientBin}:/usr/bin:/bin:/usr/sbin:/sbin`

		// The generation the old launch is admitted under.
		const firstResolution = await resolveWorkspaceToolchain(ws, { authority: authorityOld })
		expect(firstResolution.kind).toBe("ready")
		const oldFacadeRoot = firstResolution.kind === "ready" ? firstResolution.pathProjection[0] : undefined
		expect(oldFacadeRoot).toBeDefined()
		expect(fs.existsSync(oldFacadeRoot as string)).toBe(true)

		const manager = newManager(ws, authorityOld)
		const jobPromise = startManaged(manager, "node orchestrate", ws)
		await waitForPath(started)

		// AUTHORIZED GENERATION REFRESH while the admitted launch is still running.
		declare(ws, {
			configurationRevision: "local:f04d1-new",
			tools: [{ tool: "node", executable: exeNew, expectedVersion: NODE_NEW }],
		})
		const refreshed = await refreshWorkspaceToolchain(ws, { authority: authorityNew })
		expect(refreshed.kind).toBe("ready")
		const newFacadeRoot = refreshed.kind === "ready" ? refreshed.pathProjection[0] : undefined
		expect(newFacadeRoot).toBeDefined()
		expect(newFacadeRoot).not.toBe(oldFacadeRoot)

		// THE LOAD-BEARING ASSERTION (a): the retired facade is STILL PRESENT
		// because the admitted launch still owns it.
		expect(fs.existsSync(oldFacadeRoot as string)).toBe(true)

		// Let the admitted launch perform its NESTED lookup by tool name.
		fs.writeFileSync(proceed, "go\n", { encoding: "utf8" })
		const outcome = await jobPromise
		await manager.dispose()

		expect(outcome.state).toBe("exited")
		// THE LOAD-BEARING ASSERTION (b): the nested lookup resolved the launch's
		// EXACT authorized mapping — never the ambient substitute.
		expect(lines(nestedResult)).toEqual([NODE_OLD])
		expect(lines(ambientMarker)).toEqual([])

		// (c) A NEW launch uses only the new authorized generation.
		const newManagerInstance = newManager(ws, authorityNew)
		const newOutcome = await startManaged(newManagerInstance, "node --version", ws)
		await newManagerInstance.dispose()
		expect(newOutcome.stdout).toBe(NODE_NEW)

		// (d) The retired facade is disposed only AFTER the dependent ownership
		// settled.
		expect(await waitUntilGone(oldFacadeRoot as string)).toBe(true)
		expect(fs.existsSync(newFacadeRoot as string)).toBe(true)
	})
})
