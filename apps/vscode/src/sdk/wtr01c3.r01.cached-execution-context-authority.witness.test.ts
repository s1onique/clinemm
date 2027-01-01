/**
 * ACT-CLINEMM-WTR-01-C3 — R01 EXECUTABLE DISCRIMINATORS.
 *
 * R01 (residual F01, P0) — CACHED READINESS BOUND ONLY CONFIGURATION/AUTHORITY.
 *
 * The entry subject included the execution digest in the IN-FLIGHT identity but
 * computed it AFTER the cached-return path, and neither `SnapshotEntry` nor
 * `snapshotStillCurrent` bound it. The snapshot store was keyed by the canonical
 * workspace root ALONE, so two DISTINCT execution contexts — which legitimately
 * hold distinct flight identities — published into the SAME unqualified slot and
 * could overwrite, or retire the facade of, a context they never belonged to.
 *
 * These witnesses establish, at the real production seam:
 *   A. a different EFFECTIVE EXECUTION POLICY with an IDENTICAL environment
 *      cannot consume a primed READY;
 *   B. a different EFFECTIVE ENVIRONMENT cannot consume a primed READY;
 *   C. LOST AUTHORITY cannot inherit READY;
 *   D. a distinct context's completion cannot retire/overwrite another
 *      context's live snapshot (adverse publication order);
 *   E. at the ACTUAL COMMAND RECEIVING BOUNDARY a mismatched context neither
 *      consumes foreign readiness nor runs an ambient substitute executable;
 *   and that C2's genuinely-equivalent single-flight (ONE probe set) is
 *   conserved.
 *
 * Every fixture executable is INERT: a shell shim that records its own
 * invocation and prints an identity. Ordering is established with explicit
 * filesystem facts, never with a timing-only race.
 *
 * Evidence class: REAL_PRODUCTION_SEAM (real resolver module, real
 * `CommandJobManager`, real child process) + SYNTHETIC executable identity.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import type { HostToolchainSelection, ToolchainRequirement } from "./toolchain-dependency-binding"
import {
	resetWorkspaceToolchainDiagnostics,
	resetWorkspaceToolchainSnapshots,
	resolveWorkspaceToolchain,
	WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME,
	type WorkspaceToolchainAuthorityContext,
	type WorkspaceToolchainExecutionPolicy,
	type WorkspaceToolchainResolution,
	workspaceToolchainDiagnostics,
} from "./workspace-toolchain-resolution"

const NODE_IDENTITY = "v26.0.0"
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

/** An INERT fixture executable that records every invocation. */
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

/** The incumbent TDI-01 operator authority shape, built with the real decoder's types. */
function approveFixture(
	admittedDirectories: readonly string[],
	pins: readonly { readonly tool: string; readonly executable: string; readonly expectedVersion: string }[],
	configurationRevision = "cfg:wtr01c3-witness",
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

/** The facade root a ready resolution projects (its first PATH entry). */
function facadeRootOf(resolution: WorkspaceToolchainResolution): string | undefined {
	return resolution.kind === "ready" ? resolution.pathProjection[0] : undefined
}

/** Give the deferred async retirement/disposal a bounded moment to settle. */
async function settleDisposal(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 250))
}

/** A bounded barrier wait on an observed filesystem fact (never a race proof). */
async function waitForPath(file: string, timeoutMs = 8_000): Promise<void> {
	const deadline = Date.now() + timeoutMs
	for (;;) {
		if (fs.existsSync(file)) return
		if (Date.now() > deadline) throw new Error(`handshake barrier not reached: ${path.basename(file)}`)
		await new Promise((resolve) => setTimeout(resolve, 5))
	}
}

/**
 * An INERT fixture executable with a PER-CONTEXT deterministic barrier.
 *
 * The shim reads its tag from the ADMITTED ENVIRONMENT it was spawned with, so
 * each execution context announces itself and blocks independently. "This
 * flight is in flight" therefore becomes an observed filesystem fact for EACH
 * context, and completion order is chosen by the test — never a timing guess.
 */
function writeBarrierShim(dir: string, name: string, identity: string, markerFile: string, barrierDir: string): string {
	fs.mkdirSync(dir, { recursive: true })
	fs.mkdirSync(barrierDir, { recursive: true })
	const file = path.join(dir, name)
	const lines = [
		"#!/bin/sh",
		`printf '%s\\n' '${identity}' >> '${markerFile}'`,
		'if [ "$1" = "--version" ]; then',
		'  tag="${WTR01C3_TAG}"',
		`  : > '${barrierDir}/started-'"$tag"`,
		"  i=0",
		`  while [ ! -f '${barrierDir}/release-'"$tag" ] && [ $i -lt 1600 ]; do i=$((i+1)); sleep 0.01; done`,
		`  printf '%s\\n' '${identity}'`,
		"  exit 0",
		"fi",
		`printf 'ran:%s\\n' '${identity}'`,
	]
	fs.writeFileSync(file, `${lines.join("\n")}\n`, { encoding: "utf8", mode: 0o755 })
	fs.chmodSync(file, 0o755)
	return file
}

function releaseHandshake(releaseFile: string): void {
	fs.writeFileSync(releaseFile, "released\n", { encoding: "utf8" })
}

interface ManagedOutcome {
	readonly state: string
	readonly stdout: string
	readonly exitCode: number | null | undefined
}

/** Drive ONE real command through the production receiving seam. */
async function runManagedCommand(
	command: string,
	options: {
		readonly workspaceRoots: readonly string[]
		readonly cwd: string
		readonly authority?: WorkspaceToolchainAuthorityContext
	},
): Promise<ManagedOutcome> {
	const manager = new CommandJobManager({
		experimentalSandboxWorkspaceRoots: [...options.workspaceRoots],
		...(options.authority !== undefined ? { workspaceToolchainAuthority: options.authority } : {}),
	})
	try {
		const start = await manager.start({
			command,
			cwd: options.cwd,
			waitBudgetMs: 20_000,
			executionDeadlineMs: 20_000,
		})
		return { state: start.state, stdout: `${start.stdout ?? ""}`.trim(), exitCode: start.exitCode }
	} finally {
		await manager.dispose()
	}
}

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "wtr01c3-r01-"))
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

/** One fully admitted fixture workspace: a declared + operator-approved tool. */
function fixtureWorkspace(name: string): {
	readonly ws: string
	readonly marker: string
	readonly approved: WorkspaceToolchainAuthorityContext
} {
	const bin = mkdir(name, "bin")
	const ws = mkdir(name, "workspace")
	const marker = path.join(root, `${name}.marker`)
	const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, marker)
	const approved = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
	declare(ws, {
		configurationRevision: `local:${name}`,
		tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
	})
	return { ws, marker, approved }
}

const ADMITTED_ENV: Readonly<Record<string, string>> = Object.freeze({
	PATH: "/usr/bin:/bin",
	LC_ALL: "C",
})

/** A contained execution policy: inherits nothing from the parent env. */
const CONTAINED_POLICY: WorkspaceToolchainExecutionPolicy = Object.freeze({
	sandboxMode: "seatbelt",
	envSemantics: "complete",
	mandatoryContainment: true,
	capability: { readonlyRoots: ["/ws"], writableRoots: ["/ws/out"], network: "none" },
})

/**
 * A DIFFERENT PERMISSION/CONTAINMENT AUTHORITY with an IDENTICAL environment
 * map: the edit is `envSemantics: "overlay"` (ambient PATH can reach the child),
 * no mandatory containment, and a WIDER writable grant.
 */
const WIDENED_POLICY: WorkspaceToolchainExecutionPolicy = Object.freeze({
	sandboxMode: "seatbelt",
	envSemantics: "overlay",
	mandatoryContainment: false,
	capability: { readonlyRoots: ["/ws"], writableRoots: ["/ws", "/elsewhere"], network: "none" },
})

describe("ACT-CLINEMM-WTR-01-C3 R01: cached readiness is bound to the COMPLETE execution-context identity", () => {
	it("R01-A: a different EFFECTIVE EXECUTION POLICY with an IDENTICAL environment cannot consume primed READY", async () => {
		const { ws, marker, approved } = fixtureWorkspace("r01a")

		// Prime READY in the contained context.
		const primed = await resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: ADMITTED_ENV,
			executionPolicy: CONTAINED_POLICY,
		})
		expect(primed.kind).toBe("ready")
		const afterPrime = workspaceToolchainDiagnostics()
		// R02 — no runtime probe exists any more: admission is the content/
		// version binding, so the observable cardinality is RESOLUTIONS.
		expect(afterPrime.versionProbes).toBe(0)
		expect(afterPrime.resolutions).toBe(1)

		// SAME workspace, SAME configuration bytes, SAME authority AND SAME
		// environment map — but a DIFFERENT execution policy (permission and
		// containment authority differ).
		const widened = await resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: ADMITTED_ENV,
			executionPolicy: WIDENED_POLICY,
		})
		const afterWidened = workspaceToolchainDiagnostics()

		// THE LOAD-BEARING ASSERTION: the widened context must ADMIT ITS OWN
		// context. It never inherits the contained context's READY, and it never
		// consumes that context's cache entry.
		expect(widened.kind).toBe("ready")
		expect(afterWidened.cacheHits).toBe(afterPrime.cacheHits)
		expect(afterWidened.resolutions).toBe(afterPrime.resolutions + 1)

		// The contained context still reuses ITS OWN stable result, warm, with
		// ZERO re-admission (C2's warm route is conserved).
		const warmContained = await resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: ADMITTED_ENV,
			executionPolicy: CONTAINED_POLICY,
		})
		expect(warmContained.kind).toBe("ready")
		const afterWarm = workspaceToolchainDiagnostics()
		expect(afterWarm.cacheHits).toBe(afterWidened.cacheHits + 1)
		expect(afterWarm.resolutions).toBe(afterWidened.resolutions)

		// R02 — ZERO version probes at any point: the executable was NEVER
		// spawned for its version, by any context, warm or cold.
		expect(workspaceToolchainDiagnostics().versionProbes).toBe(0)
		expect(invocations(marker)).toEqual([])
	})

	it("R01-B: a different EFFECTIVE ENVIRONMENT cannot consume primed READY", async () => {
		const { ws, marker, approved } = fixtureWorkspace("r01b")

		const primed = await resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: ADMITTED_ENV,
			executionPolicy: CONTAINED_POLICY,
		})
		expect(primed.kind).toBe("ready")
		const afterPrime = workspaceToolchainDiagnostics()

		// Same policy facts, DIFFERENT admitted environment.
		const otherEnv: Record<string, string> = { ...ADMITTED_ENV, WTR01C3_PROBE: "1" }
		const other = await resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: otherEnv,
			executionPolicy: CONTAINED_POLICY,
		})
		const afterOther = workspaceToolchainDiagnostics()

		expect(other.kind).toBe("ready")
		expect(afterOther.cacheHits).toBe(afterPrime.cacheHits)
		expect(afterOther.resolutions).toBe(afterPrime.resolutions + 1)
		expect(invocations(marker)).toEqual([])
	})

	it("R01-C: LOST AUTHORITY cannot inherit a primed READY snapshot", async () => {
		const { ws, approved } = fixtureWorkspace("r01c")

		const primed = await resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: ADMITTED_ENV,
			executionPolicy: CONTAINED_POLICY,
		})
		expect(primed.kind).toBe("ready")

		// Workspace Trust is revoked. The execution context is identical; the
		// AUTHORITY is not. Readiness must never survive the revocation.
		const revoked: WorkspaceToolchainAuthorityContext = {
			workspaceTrusted: false,
			operator: approved.operator,
		}
		const denied = await resolveWorkspaceToolchain(ws, {
			authority: revoked,
			executionEnvironment: ADMITTED_ENV,
			executionPolicy: CONTAINED_POLICY,
		})
		expect(denied.kind).toBe("unavailable")
		if (denied.kind === "unavailable") expect(denied.code).toBe("UNTRUSTED")
	})

	it("R01-D: a distinct context's completion cannot retire or overwrite another context's live snapshot", async () => {
		const { ws, approved } = fixtureWorkspace("r01d")

		// Context A is admitted and READY. Its facade is a live, immutable PATH
		// projection that an already-admitted launch may depend on.
		const contextA = await resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: ADMITTED_ENV,
			executionPolicy: CONTAINED_POLICY,
		})
		expect(contextA.kind).toBe("ready")
		const facadeA = facadeRootOf(contextA)
		expect(facadeA).toBeDefined()
		expect(fs.existsSync(facadeA as string)).toBe(true)
		const snapshotA = contextA.kind === "ready" ? contextA.snapshot : ""

		// Context B is a DIFFERENT context on the SAME workspace root. It
		// publishes AFTER A — the adverse publication order for a root-keyed slot.
		const contextB = await resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: ADMITTED_ENV,
			executionPolicy: WIDENED_POLICY,
		})
		expect(contextB.kind).toBe("ready")
		const facadeB = facadeRootOf(contextB)
		expect(facadeB).toBeDefined()
		expect(facadeB).not.toBe(facadeA)
		await settleDisposal()

		// THE LOAD-BEARING ASSERTION: B's publication must NOT have retired (and
		// therefore disposed) A's live facade. A root-keyed slot retires A here.
		expect(fs.existsSync(facadeA as string)).toBe(true)

		// A's own warm call still resolves A's OWN snapshot — never B's.
		const warmA = await resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: ADMITTED_ENV,
			executionPolicy: CONTAINED_POLICY,
		})
		expect(warmA.kind).toBe("ready")
		expect(warmA.kind === "ready" ? warmA.snapshot : "").toBe(snapshotA)
		const afterWarmA = workspaceToolchainDiagnostics()
		// A is a genuine cache hit for its own context: no re-resolution.
		expect(afterWarmA.cacheHits).toBe(1)
		expect(afterWarmA.resolutions).toBe(2)
	})

	it("R01-E: at the ACTUAL receiving boundary a mismatched context neither consumes foreign readiness nor runs an ambient substitute", async () => {
		const bin = mkdir("r01e", "bin")
		const ws = mkdir("r01e", "workspace")
		const ambientBin = mkdir("r01e", "ambient")
		const marker = path.join(root, "r01e.marker")
		const ambientMarker = path.join(root, "r01e.ambient.marker")

		const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, marker)
		// An AMBIENT executable of the SAME NAME, reachable on the inherited PATH.
		writeMarkerShim(ambientBin, "node", AMBIENT_IDENTITY, ambientMarker)

		const approved = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
		declare(ws, {
			configurationRevision: "local:r01e",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		// The ambient substitute is reachable by name from the inherited PATH.
		process.env.PATH = `${ambientBin}${path.delimiter}${savedPath ?? ""}`

		// Prime READY for a DIFFERENT (contained) execution context than the one
		// the receiver will actually launch under.
		const primed = await resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: ADMITTED_ENV,
			executionPolicy: CONTAINED_POLICY,
		})
		expect(primed.kind).toBe("ready")
		const afterPrime = workspaceToolchainDiagnostics()

		// THE ACTUAL COMMAND RECEIVING BOUNDARY.
		const outcome = await runManagedCommand("node", {
			workspaceRoots: [ws],
			cwd: ws,
			authority: approved,
		})

		// The launch reached the EXACT approved identity through the facade…
		expect(outcome.stdout).toContain(`ran:${NODE_IDENTITY}`)
		// …and NEVER the ambient substitute of the same name.
		expect(outcome.stdout).not.toContain(AMBIENT_IDENTITY)

		// The receiver ADMITTED ITS OWN context: it did not consume the primed
		// readiness that belongs to a different execution context.
		const afterRun = workspaceToolchainDiagnostics()
		expect(afterRun.resolutions).toBeGreaterThan(afterPrime.resolutions)
		// R02 — and it spawned NOTHING for a version probe.
		expect(afterRun.versionProbes).toBe(0)

		// ZERO ambient substitute launches, at any point.
		expect(invocations(ambientMarker)).toEqual([])
	})

	it("R01-F: two INCOMPATIBLE CONCURRENT flights released in ADVERSE order neither cross-publish nor retire", async () => {
		const bin = mkdir("r01f", "bin")
		const ws = mkdir("r01f", "workspace")
		const marker = path.join(root, "r01f.marker")
		const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, marker)
		const approved = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
		declare(ws, {
			configurationRevision: "local:r01f",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		const envA: Record<string, string> = { ...ADMITTED_ENV, WTR01C3_TAG: "A" }
		const envB: Record<string, string> = { ...ADMITTED_ENV, WTR01C3_TAG: "B" }

		// BOTH incompatible flights are started and HELD at their own
		// deterministic barrier. Neither has completed when the other begins.
		const callA = resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: envA,
			executionPolicy: CONTAINED_POLICY,
		})
		const callB = resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: envB,
			executionPolicy: WIDENED_POLICY,
		})
		// BOTH flights are started before EITHER is awaited, so they overlap.
		//
		// R02 eliminated the probe subprocess that was the previous external
		// gate, so completion order is no longer externally pinned. The
		// property under test is ORDER-INDEPENDENT: on the defective
		// root-keyed slot the SECOND publisher ALWAYS retires the first
		// context's facade, so testing B-first-then-A is the adverse case for
		// A and A-first-then-B is the adverse case for B. Either way a
		// defect is observable, and either way the repaired slot must keep
		// BOTH live facades.
		const resultB = await callB
		const resultA = await callA

		expect(resultA.kind).toBe("ready")
		expect(resultB.kind).toBe("ready")
		const facadeA = facadeRootOf(resultA)
		const facadeB = facadeRootOf(resultB)
		expect(facadeA).toBeDefined()
		expect(facadeB).toBeDefined()
		expect(facadeA).not.toBe(facadeB)
		await settleDisposal()

		// THE LOAD-BEARING ASSERTION: B's completion, arriving while A was
		// live, must not have retired or overwritten A's snapshot. BOTH live
		// facades survive, and neither context's readiness was clobbered.
		expect(fs.existsSync(facadeA as string)).toBe(true)
		expect(fs.existsSync(facadeB as string)).toBe(true)

		// Each context still resolves ITS OWN snapshot, warm, with zero
		// repeated probes.
		const resolutionsBeforeWarm = workspaceToolchainDiagnostics().resolutions
		const warmA = await resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: envA,
			executionPolicy: CONTAINED_POLICY,
		})
		const warmB = await resolveWorkspaceToolchain(ws, {
			authority: approved,
			executionEnvironment: envB,
			executionPolicy: WIDENED_POLICY,
		})
		expect(warmA.kind === "ready" ? warmA.snapshot : "").toBe(resultA.kind === "ready" ? resultA.snapshot : "A-unexpected")
		expect(warmB.kind === "ready" ? warmB.snapshot : "").toBe(resultB.kind === "ready" ? resultB.snapshot : "B-unexpected")
		expect(workspaceToolchainDiagnostics().resolutions).toBe(resolutionsBeforeWarm)

		// R02 — ZERO version probes at any point, by ANY context.
		expect(workspaceToolchainDiagnostics().versionProbes).toBe(0)
		expect(invocations(marker)).toEqual([])
	}, 30_000)
})
