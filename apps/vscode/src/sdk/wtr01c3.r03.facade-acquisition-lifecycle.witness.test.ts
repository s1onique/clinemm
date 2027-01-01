/**
 * ACT-CLINEMM-WTR-01-C3 — R03 EXECUTABLE LIFECYCLE WITNESSES (W3-A … W3-D).
 *
 * R03 (residual F04, P0) — ATOMIC FACADE ACQUISITION VERSUS RETIREMENT.
 *
 * The entry subject acquired via `facadeOwnershipOf(root)`, which CREATES an
 * ownership record when one is absent, and incremented `holders` even for a
 * retired root. `disposeRetiredFacade` deleted the ownership entry BEFORE the
 * asynchronous removal completed. Acquisition could therefore resurrect a
 * retired/disposed facade or obtain a retired one, and the receiving function
 * could proceed without a valid lease.
 *
 * Evidence class: REAL_PRODUCTION_SEAM (real resolver module, real exported
 * lease API, real `CommandJobManager`, real child process) + SYNTHETIC
 * executable identity.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import type { HostToolchainSelection, ToolchainRequirement } from "./toolchain-dependency-binding"
import {
	acquireWorkspaceToolchainFacadeLease,
	refreshWorkspaceToolchain,
	resetWorkspaceToolchainDiagnostics,
	resetWorkspaceToolchainSnapshots,
	resolveWorkspaceToolchain,
	WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME,
	type WorkspaceToolchainAuthorityContext,
	type WorkspaceToolchainResolution,
} from "./workspace-toolchain-resolution"

const NODE_IDENTITY = "v26.0.0"
const AMBIENT_IDENTITY = "AMBIENT-SUBSTITUTE"

let root = ""
let savedPath: string | undefined
let savedSandboxMode: string | undefined

function mkdir(...segments: string[]): string {
	const dir = path.join(root, ...segments)
	fs.mkdirSync(dir, { recursive: true })
	return dir
}

function writeMarkerShim(dir: string, name: string, identity: string, markerFile: string): string {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	const lines = [
		"#!/bin/sh",
		`printf '%s\\n' '${identity}' >> '${markerFile}'`,
		'if [ "$1" = "--version" ]; then',
		`  printf '%s\\n' '${identity}'`,
		"  exit 0",
		"fi",
		`printf 'ran:%s\\n' '${identity}'`,
	]
	fs.writeFileSync(file, `${lines.join("\n")}\n`, { encoding: "utf8", mode: 0o755 })
	fs.chmodSync(file, 0o755)
	return file
}

function declare(workspace: string, configuration: unknown): void {
	fs.mkdirSync(workspace, { recursive: true })
	fs.writeFileSync(
		path.join(workspace, WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME),
		`${JSON.stringify(configuration, null, 2)}\n`,
		{ encoding: "utf8" },
	)
}

function contentIdentity(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

function approveFixture(
	admittedDirectories: readonly string[],
	pins: readonly { readonly tool: string; readonly executable: string; readonly expectedVersion: string }[],
	configurationRevision = "cfg:wtr01c3-w3-witness",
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

function facadeRootOf(resolution: WorkspaceToolchainResolution): string {
	return resolution.kind === "ready" ? (resolution.pathProjection[0] ?? "") : ""
}

async function settle(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 250))
}

/** A bounded wait on an observed filesystem fact (never a timing-only race proof). */
async function waitForPath(file: string, timeoutMs = 10_000): Promise<void> {
	const deadline = Date.now() + timeoutMs
	for (;;) {
		if (fs.existsSync(file)) return
		if (Date.now() > deadline) throw new Error(`handshake barrier not reached: ${path.basename(file)}`)
		await new Promise((resolve) => setTimeout(resolve, 5))
	}
}

/** A bounded wait for an asynchronous retirement/disposal to complete. */
async function waitUntilGone(target: string, timeoutMs = 8_000): Promise<boolean> {
	const deadline = Date.now() + timeoutMs
	for (;;) {
		if (!fs.existsSync(target)) return true
		if (Date.now() > deadline) return false
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
}

/** The facade root (first PATH entry) of a composed PATH actually observed in a launch. */
function facadeRootFromPath(pathValue: string): string {
	return pathValue.split(path.delimiter).filter((entry) => entry.length > 0)[0] ?? ""
}

/**
 * An INERT fixture executable for a REAL MANAGED LAUNCH.
 *
 * `--version` answers immediately so a NESTED lookup by tool name can resolve.
 * Any other invocation IS a launch: it records the EXACT composed PATH it was
 * really spawned with — so the facade a launched job owns is an OBSERVED fact
 * and never a separately resolved facade that merely shares the workspace — it
 * announces itself with a per-tag handshake, blocks until the test releases it,
 * and then performs a nested lookup of its own tool name through THAT launch
 * environment.
 */
function writeLaunchShim(
	dir: string,
	name: string,
	identity: string,
	spec: { readonly handshakeDir: string; readonly pathDir: string },
): string {
	fs.mkdirSync(dir, { recursive: true })
	fs.mkdirSync(spec.handshakeDir, { recursive: true })
	fs.mkdirSync(spec.pathDir, { recursive: true })
	const file = path.join(dir, name)
	const lines = [
		"#!/bin/sh",
		'if [ "$1" = "--version" ]; then',
		`  printf '%s\\n' '${identity}'`,
		"  exit 0",
		"fi",
		'tag="$1"',
		`printf '%s\\n' "\${PATH-<unset>}" > '${spec.pathDir}/path-'"$tag"`,
		`: > '${spec.handshakeDir}/started-'"$tag"`,
		"i=0",
		`while [ ! -f '${spec.handshakeDir}/proceed-'"$tag" ] && [ $i -lt 4000 ]; do i=$((i+1)); sleep 0.01; done`,
		`nested=$(${name} --version 2>&1)`,
		`printf '%s\\n' "$nested" >> '${spec.handshakeDir}/nested-'"$tag"`,
		"exit 0",
	]
	fs.writeFileSync(file, `${lines.join("\n")}\n`, { encoding: "utf8", mode: 0o755 })
	fs.chmodSync(file, 0o755)
	return file
}

/**
 * A workspace whose declared tool is the REAL LAUNCH fixture above, with an
 * AMBIENT substitute of the SAME NAME reachable from the inherited PATH so a
 * fall-through out of the composed projection is observable.
 */
function managedFixture(name: string): {
	readonly ws: string
	readonly approved: WorkspaceToolchainAuthorityContext
	readonly ambientMarker: string
	readonly handshakeDir: string
	readonly pathDir: string
} {
	const bin = mkdir(name, "bin")
	const ws = mkdir(name, "workspace")
	const ambientBin = mkdir(name, "ambient")
	const ambientMarker = path.join(root, `${name}.ambient.marker`)
	const handshakeDir = mkdir(name, "handshake")
	const pathDir = mkdir(name, "path")
	const executable = writeLaunchShim(bin, "node", NODE_IDENTITY, { handshakeDir, pathDir })
	writeMarkerShim(ambientBin, "node", AMBIENT_IDENTITY, ambientMarker)
	process.env.PATH = `${ambientBin}${path.delimiter}${savedPath ?? ""}`
	const approved = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
	declare(ws, {
		configurationRevision: `local:${name}`,
		tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
	})
	return { ws, approved, ambientMarker, handshakeDir, pathDir }
}

/** The ACTUAL launch environment recorded by one tagged launch. */
function launchPathOf(pathDir: string, tag: string): string {
	return (
		fs
			.readFileSync(path.join(pathDir, `path-${tag}`), { encoding: "utf8" })
			.split("\n")
			.filter((line) => line.length > 0)[0] ?? ""
	)
}

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "wtr01c3-w3-"))
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

beforeEach(() => {
	savedPath = process.env.PATH
	savedSandboxMode = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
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
	resetWorkspaceToolchainSnapshots()
})

/** One admitted fixture workspace with an optional ambient substitute on PATH. */
function fixture(
	name: string,
	withAmbient = false,
): {
	readonly ws: string
	readonly marker: string
	readonly ambientMarker: string
	readonly approved: WorkspaceToolchainAuthorityContext
} {
	const bin = mkdir(name, "bin")
	const ws = mkdir(name, "workspace")
	const marker = path.join(root, `${name}.marker`)
	const ambientMarker = path.join(root, `${name}.ambient.marker`)
	const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, marker)
	if (withAmbient) {
		const ambientBin = mkdir(name, "ambient")
		writeMarkerShim(ambientBin, "node", AMBIENT_IDENTITY, ambientMarker)
		process.env.PATH = `${ambientBin}${path.delimiter}${savedPath ?? ""}`
	}
	const approved = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
	declare(ws, {
		configurationRevision: `local:${name}`,
		tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
	})
	return { ws, marker, ambientMarker, approved }
}

import { execFile } from "node:child_process"

function invocations(markerFile: string): string[] {
	try {
		return fs
			.readFileSync(markerFile, "utf8")
			.split("\n")
			.filter((line) => line.length > 0)
	} catch {
		return []
	}
}

async function runManaged(
	command: string,
	ws: string,
	authority: WorkspaceToolchainAuthorityContext,
): Promise<{ readonly state: string; readonly stdout: string }> {
	const manager = new CommandJobManager({
		experimentalSandboxWorkspaceRoots: [ws],
		workspaceToolchainAuthority: authority,
	})
	try {
		const start = await manager.start({
			command,
			cwd: ws,
			waitBudgetMs: 20_000,
			executionDeadlineMs: 20_000,
		})
		return { state: start.state, stdout: `${start.stdout ?? ""}`.trim() }
	} finally {
		await manager.dispose()
	}
}

describe("ACT-CLINEMM-WTR-01-C3 R03: atomic facade acquisition versus retirement", () => {
	it("W3-A: a RETIRED facade cannot be re-acquired — acquisition never resurrects ownership", async () => {
		// An AMBIENT substitute of the same name is reachable on the inherited
		// PATH: if a retired projection were resurrected the launch could fall
		// through to it.
		const { ws, approved, ambientMarker } = fixture("w3a", true)
		const ready = await resolveWorkspaceToolchain(ws, { authority: approved })
		if (ready.kind !== "ready") throw new Error(`expected ready, got ${ready.kind}`)
		const facadeRoot = facadeRootOf(ready)
		expect(fs.existsSync(facadeRoot)).toBe(true)

		// RETIRE (supersede) BEFORE any acquisition.
		await refreshWorkspaceToolchain(ws)
		await settle()

		// THE LOAD-BEARING ASSERTION: the already-published projection can no
		// longer acquire a lease. The entry subject resurrected the ownership
		// record and handed back a usable lease for a retired root.
		expect(acquireWorkspaceToolchainFacadeLease(ready)).toBeUndefined()
		// The retired root is not resurrected on disk either.
		expect(fs.existsSync(facadeRoot)).toBe(false)

		// The ACTUAL RECEIVER still launches — against the CURRENT authorized
		// generation — and reaches the EXACT approved identity, never the ambient
		// substitute of the same name.
		const outcome = await runManaged("node", ws, approved)
		expect(outcome.stdout).toContain(`ran:${NODE_IDENTITY}`)
		expect(outcome.stdout).not.toContain(AMBIENT_IDENTITY)

		// ZERO ambient substitute launches, at any point.
		expect(invocations(ambientMarker)).toEqual([])
	})

	it("W3-B: two REAL MANAGED launches share ONE facade across retirement — the first settles, the second still reaches its EXACT approved identity, and only the FINAL dependent settlement removes the old root", async () => {
		const { ws, approved, ambientMarker, handshakeDir, pathDir } = managedFixture("w3b")

		// The approved context/generation both launches are admitted under.
		const ready = await resolveWorkspaceToolchain(ws, { authority: approved })
		if (ready.kind !== "ready") throw new Error(`expected ready, got ${ready.kind}`)
		const oldFacadeRoot = facadeRootOf(ready)
		expect(fs.existsSync(oldFacadeRoot)).toBe(true)

		const manager = new CommandJobManager({
			experimentalSandboxWorkspaceRoots: [ws],
			workspaceToolchainAuthority: approved,
		})
		try {
			// TWO REAL MANAGED LAUNCHES under the SAME approved context/generation.
			const jobOne = await manager.start({
				command: "node job-one",
				cwd: ws,
				waitBudgetMs: 400,
				executionDeadlineMs: 30_000,
			})
			const jobTwo = await manager.start({
				command: "node job-two",
				cwd: ws,
				waitBudgetMs: 400,
				executionDeadlineMs: 30_000,
			})
			expect(jobOne.state).toBe("running")
			expect(jobTwo.state).toBe("running")

			// Hold BOTH with a deterministic handshake before anything retires.
			await waitForPath(path.join(handshakeDir, "started-job-one"))
			await waitForPath(path.join(handshakeDir, "started-job-two"))

			// THE EXACT FACADE EACH ACTUAL LAUNCHED JOB OWNS. Observed from the
			// composed PATH each job was REALLY spawned with — never a separately
			// resolved facade that merely shares the workspace.
			expect(facadeRootFromPath(launchPathOf(pathDir, "job-one"))).toBe(oldFacadeRoot)
			expect(facadeRootFromPath(launchPathOf(pathDir, "job-two"))).toBe(oldFacadeRoot)

			// AN AUTHORIZED GENERATION REFRESH retires their root while BOTH hold it.
			const refreshed = await refreshWorkspaceToolchain(ws, { authority: approved })
			expect(refreshed.kind).toBe("ready")
			const newFacadeRoot = facadeRootOf(refreshed)
			expect(newFacadeRoot).not.toBe(oldFacadeRoot)
			// The retired root SURVIVES: two dependent jobs still own it.
			expect(fs.existsSync(oldFacadeRoot)).toBe(true)

			// The FIRST dependent job reaches its TERMINAL SETTLEMENT.
			fs.writeFileSync(path.join(handshakeDir, "proceed-job-one"), "go\n", { encoding: "utf8" })
			const terminalOne = await jobOne.terminalPromise
			expect(terminalOne.terminalState).toBe("exited")
			expect(invocations(path.join(handshakeDir, "nested-job-one"))).toEqual([NODE_IDENTITY])
			// ONE holder still remains, so the retired root is STILL retained.
			expect(fs.existsSync(oldFacadeRoot)).toBe(true)

			// The SECOND dependent job now performs an ACTUAL NESTED PATH LOOKUP
			// through its EXISTING launch environment.
			fs.writeFileSync(path.join(handshakeDir, "proceed-job-two"), "go\n", { encoding: "utf8" })
			const terminalTwo = await jobTwo.terminalPromise
			expect(terminalTwo.terminalState).toBe("exited")
			// It reached the EXACT approved executable, never the ambient substitute
			// of the same name that is reachable from the inherited PATH.
			expect(invocations(path.join(handshakeDir, "nested-job-two"))).toEqual([NODE_IDENTITY])

			// FINAL dependent job terminal settlement removes the retired root.
			expect(await waitUntilGone(oldFacadeRoot)).toBe(true)
			// ZERO ambient substitute invocations, at ANY point.
			expect(invocations(ambientMarker)).toEqual([])

			// A NEW APPROVED-GENERATION LAUNCH uses its OWN mapping.
			const jobThree = await manager.start({
				command: "node job-three",
				cwd: ws,
				waitBudgetMs: 400,
				executionDeadlineMs: 30_000,
			})
			expect(jobThree.state).toBe("running")
			await waitForPath(path.join(handshakeDir, "started-job-three"))
			expect(facadeRootFromPath(launchPathOf(pathDir, "job-three"))).toBe(newFacadeRoot)
			fs.writeFileSync(path.join(handshakeDir, "proceed-job-three"), "go\n", { encoding: "utf8" })
			await jobThree.terminalPromise
			expect(invocations(path.join(handshakeDir, "nested-job-three"))).toEqual([NODE_IDENTITY])
			expect(invocations(ambientMarker)).toEqual([])
		} finally {
			await manager.dispose()
		}
	})

	it("W3-C: REAL MANAGED CANCELLATION of one of two held dependent jobs keeps the other holder's mapping and leaves no orphan", async () => {
		const { ws, approved, ambientMarker, handshakeDir, pathDir } = managedFixture("w3c")
		const ready = await resolveWorkspaceToolchain(ws, { authority: approved })
		if (ready.kind !== "ready") throw new Error(`expected ready, got ${ready.kind}`)
		const oldFacadeRoot = facadeRootOf(ready)

		const manager = new CommandJobManager({
			experimentalSandboxWorkspaceRoots: [ws],
			workspaceToolchainAuthority: approved,
		})
		try {
			const jobOne = await manager.start({
				command: "node job-one",
				cwd: ws,
				waitBudgetMs: 400,
				executionDeadlineMs: 30_000,
			})
			const jobTwo = await manager.start({
				command: "node job-two",
				cwd: ws,
				waitBudgetMs: 400,
				executionDeadlineMs: 30_000,
			})
			await waitForPath(path.join(handshakeDir, "started-job-one"))
			await waitForPath(path.join(handshakeDir, "started-job-two"))
			expect(facadeRootFromPath(launchPathOf(pathDir, "job-one"))).toBe(oldFacadeRoot)
			expect(facadeRootFromPath(launchPathOf(pathDir, "job-two"))).toBe(oldFacadeRoot)

			// The old generation is RETIRED while both dependent jobs hold it.
			await refreshWorkspaceToolchain(ws, { authority: approved })
			expect(fs.existsSync(oldFacadeRoot)).toBe(true)

			// THE ACTUAL INCUMBENT CANCELLATION — ONE managed job only.
			const cancelled = await manager.cancel({ jobId: jobOne.jobId })
			expect(cancelled.ok).toBe(true)
			if (cancelled.ok) expect(cancelled.state).toBe("cancelled")
			const terminalOne = await jobOne.terminalPromise
			expect(terminalOne.terminalState).toBe("cancelled")
			// The cancelled job left the active set under the incumbent ownership.
			expect(manager.getActiveJobIds()).not.toContain(jobOne.jobId)

			// The OTHER still-authorized holder is NOT prematurely deprived of its
			// mapping: the retired root survives, and its nested lookup still
			// reaches the EXACT approved executable.
			expect(fs.existsSync(oldFacadeRoot)).toBe(true)
			fs.writeFileSync(path.join(handshakeDir, "proceed-job-two"), "go\n", { encoding: "utf8" })
			const terminalTwo = await jobTwo.terminalPromise
			expect(terminalTwo.terminalState).toBe("exited")
			expect(invocations(path.join(handshakeDir, "nested-job-two"))).toEqual([NODE_IDENTITY])

			// FINAL holder settlement removes the old root — no orphan.
			expect(await waitUntilGone(oldFacadeRoot)).toBe(true)
			expect(manager.getActiveJobIds()).toEqual([])

			// EXACTLY-ONCE effect: cancelling the SAME already-terminal job again is
			// a no-op and neither resurrects nor re-disposes anything.
			const repeat = await manager.cancel({ jobId: jobOne.jobId })
			expect(repeat.ok).toBe(true)
			if (repeat.ok) expect(repeat.state).toBe("cancelled")
			expect(fs.existsSync(oldFacadeRoot)).toBe(false)
			expect(invocations(ambientMarker)).toEqual([])
		} finally {
			await manager.dispose()
		}
	})

	it("W3-D: an actual SPAWN FAILURE after the receiver acquired the exact lease releases it once — zero ambient substitution, zero leaked holder, no false success", async () => {
		const { ws, approved, ambientMarker, pathDir } = managedFixture("w3d")
		const ready = await resolveWorkspaceToolchain(ws, { authority: approved })
		if (ready.kind !== "ready") throw new Error(`expected ready, got ${ready.kind}`)
		const oldFacadeRoot = facadeRootOf(ready)

		// The EXISTING supervisor injection seam. It observes the EXACT env the
		// receiver had ALREADY composed (so acquisition is an observed fact) and
		// then fails the spawn. No shell is ever launched, so the exit status 127
		// of a SUCCESSFULLY SPAWNED shell cannot be mistaken for a spawn failure.
		// Evidence class: real lifecycle seam with a controlled fixture — NOT a
		// live installed-extension run.
		let composedEnv: Readonly<Record<string, string>> | undefined
		const manager = new CommandJobManager({
			experimentalSandboxWorkspaceRoots: [ws],
			workspaceToolchainAuthority: approved,
			spawnFactory: (config) => {
				composedEnv = { ...(config.env ?? {}) }
				throw new Error("wtr01c3 injected synchronous supervisor failure")
			},
		})
		try {
			await expect(
				manager.start({
					command: "node job-x",
					cwd: ws,
					waitBudgetMs: 20_000,
					executionDeadlineMs: 20_000,
				}),
			).rejects.toThrow(/wtr01c3 injected synchronous supervisor failure/)

			// ACQUISITION happened BEFORE the spawn failure: the env the receiver
			// handed the supervisor carried the EXACT approved facade projection.
			expect(composedEnv).toBeDefined()
			expect(facadeRootFromPath(String(composedEnv?.PATH ?? ""))).toBe(oldFacadeRoot)
			// The fixture executable was NEVER launched.
			expect(fs.existsSync(path.join(pathDir, "path-job-x"))).toBe(false)

			// NO FALSE SUCCESS: no job was admitted to the active set…
			expect(manager.getActiveJobIds()).toEqual([])
			// …and nothing ran, so there is ZERO ambient substitution.
			expect(invocations(ambientMarker)).toEqual([])

			// The lease was RELEASED exactly once: retiring the root now disposes it,
			// so NO holder is leaked.
			await refreshWorkspaceToolchain(ws, { authority: approved })
			expect(await waitUntilGone(oldFacadeRoot)).toBe(true)
		} finally {
			await manager.dispose()
		}
	})
})

/**
 * MANUAL LEASE CONSERVATION CHECKS — UNIT/CONSERVATION ONLY.
 *
 * These drive the exported lease API directly. They are retained because they
 * are useful exactly-once and holder-count invariants, but they are NOT the
 * three managed-lifecycle witnesses above: they acquire leases BY HAND rather
 * than through the real `CommandJobManager` acquisition/launch/finalize seams.
 */
describe("ACT-CLINEMM-WTR-01-C3 R03: manual lease conservation (unit, not a managed witness)", () => {
	it("W3-B-unit: two hand-acquired holders survive retirement; only the FINAL release removes the retired root", async () => {
		const { ws, approved } = fixture("w3bu")
		const ready = await resolveWorkspaceToolchain(ws, { authority: approved })
		if (ready.kind !== "ready") throw new Error(`expected ready, got ${ready.kind}`)
		const facadeRoot = facadeRootOf(ready)

		const lease1 = acquireWorkspaceToolchainFacadeLease(ready)
		const lease2 = acquireWorkspaceToolchainFacadeLease(ready)
		expect(lease1).toBeDefined()
		expect(lease2).toBeDefined()

		// Refresh supersedes/retires the facade while BOTH holders are live.
		await refreshWorkspaceToolchain(ws)
		await settle()
		// NOT disposed while holders remain.
		expect(fs.existsSync(facadeRoot)).toBe(true)

		lease1?.release()
		await settle()
		expect(fs.existsSync(facadeRoot)).toBe(true)

		// The SECOND holder still reaches its exact approved identity through the
		// retired-but-retained projection (nested lookup must not fall through to
		// an ambient executable).
		const nested = await new Promise<string>((resolve) => {
			execFile(path.join(facadeRoot, "node"), [], { encoding: "utf8" }, (_e, out) => resolve(`${out ?? ""}`.trim()))
		})
		expect(nested).toContain(`ran:${NODE_IDENTITY}`)

		// Only the FINAL release removes the retired root.
		lease2?.release()
		await settle()
		expect(fs.existsSync(facadeRoot)).toBe(false)
	})

	it("W3-C-unit: a double release does not drive the holder count negative and leaves no orphan", async () => {
		const { ws, approved } = fixture("w3cu")
		const ready = await resolveWorkspaceToolchain(ws, { authority: approved })
		if (ready.kind !== "ready") throw new Error(`expected ready, got ${ready.kind}`)
		const facadeRoot = facadeRootOf(ready)

		const lease1 = acquireWorkspaceToolchainFacadeLease(ready)
		const lease2 = acquireWorkspaceToolchainFacadeLease(ready)
		expect(lease1).toBeDefined()
		expect(lease2).toBeDefined()

		await refreshWorkspaceToolchain(ws)
		await settle()

		// A double release must NOT drive the holder count negative and must not
		// dispose while another holder is still live.
		lease1?.release()
		lease1?.release()
		await settle()
		expect(fs.existsSync(facadeRoot)).toBe(true)

		// After the last holder settles there is NO orphan: the retired root is gone.
		lease2?.release()
		await settle()
		expect(fs.existsSync(facadeRoot)).toBe(false)
	})
})
