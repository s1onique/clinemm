/**
 * ACT-CLINEMM-WTR-01-C1 — AUTHORITY, IDENTITY, ASYNC RESOLUTION AND LATENCY CLOSURE.
 *
 * THE ISOLATED DISCRIMINATORS FOR THE FOUR WTR-01 REVIEW P0s AND P1 (R1-R5).
 *
 * Each test names the finding it discriminates and asserts the CORRECTED
 * contract at the ACTUAL implicated boundary (the resolver the launch seam
 * calls, and the real managed command launch). Every fixture executable is
 * INERT: a shell shim that records its own invocation and prints an identity.
 * No fixture performs an unintended action, reads a secret or touches the
 * operator's environment.
 *
 * Evidence class: REAL_PRODUCTION_SEAM (real resolver module, real
 * `CommandJobManager`, real child process). The fixture identities are NOT
 * installed-tool identities.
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
	workspaceToolchainDiagnostics,
} from "./workspace-toolchain-resolution"

const NODE_IDENTITY = "v26.0.0"
const BUN_IDENTITY = "1.4.4"
const AMBIENT_IDENTITY = "AMBIENT-SUBSTITUTE"
const WRONG_IDENTITY = "v0.0.0-unintended"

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
 * An INERT fixture executable that records EVERY invocation (including the
 * `--version` probe) into `markerFile`. The marker is the observable proof of
 * "executed N times" — it does not depend on the resolver's own counters.
 */
function writeMarkerShim(dir: string, name: string, identity: string, markerFile: string, versionDelayMs = 0): string {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	const sleep = versionDelayMs > 0 ? `  sleep ${(versionDelayMs / 1000).toFixed(3)}` : undefined
	const lines = [
		"#!/bin/sh",
		`printf '%s\\n' '${identity}' >> '${markerFile}'`,
		'if [ "$1" = "--version" ]; then',
		...(sleep !== undefined ? [sleep] : []),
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

/** The exact content identity (SHA-256 hex) of a fixture executable. */
function contentIdentity(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

/**
 * An OPERATOR-APPROVED authority context — the incumbent TDI-01 authority
 * shape (exact version pin + exact content identity pin + admitted directory
 * projection) plus the editor's Workspace Trust fact.
 *
 * This is a POSITIVE CONTROL fixture: absent it, the corrected contract refuses
 * the lane (see the R1 discriminator). It is built with the same decoder the
 * production path uses, never a bespoke test-side policy.
 */
function approveFixture(
	admittedDirectories: readonly string[],
	pins: readonly { readonly tool: string; readonly executable: string; readonly expectedVersion: string }[],
): WorkspaceToolchainAuthorityContext {
	const required: ToolchainRequirement[] = pins.map((pin) => ({
		tool: pin.tool,
		expectedVersion: pin.expectedVersion,
		expectedIdentity: contentIdentity(pin.executable),
	}))
	const selection: HostToolchainSelection = {
		configurationRevision: "cfg:wtr01c1-witness",
		pathProjection: admittedDirectories.map((dir) => fs.realpathSync(dir)),
		required,
	}
	return {
		workspaceTrusted: true,
		operator: { kind: "configured", selection, revision: "cfg:wtr01c1-witness" },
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

interface ManagedOutcome {
	readonly state: string
	readonly stdout: string
	readonly stderr: string
	readonly exitCode: number | null | undefined
}

async function runOrdinaryManagedCommand(
	command: string,
	workspace: string,
	authority?: WorkspaceToolchainAuthorityContext,
): Promise<ManagedOutcome> {
	const manager = new CommandJobManager({
		experimentalSandboxWorkspaceRoots: [workspace],
		...(authority !== undefined ? { workspaceToolchainAuthority: authority } : {}),
	})
	try {
		const start = await manager.start({
			command,
			cwd: workspace,
			waitBudgetMs: 20_000,
			executionDeadlineMs: 20_000,
		})
		return {
			state: start.state,
			stdout: `${start.stdout ?? ""}`.trim(),
			stderr: `${start.stderr ?? ""}`.trim(),
			exitCode: start.exitCode,
		}
	} finally {
		await manager.dispose()
	}
}

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "wtr01c1-witness-"))
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

beforeEach(() => {
	savedPath = process.env.PATH
	savedSandboxMode = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	savedTrustedToolchain = process.env.CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION
	// NO operator approval is provisioned for these RED discriminators: the
	// whole point of R1 is that a workspace DECLARATION is not authority.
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

describe("ACT-CLINEMM-WTR-01-C1 R1 / P0-1: authority precedes any executable probe or projection", () => {
	it("R1 RED: an unauthorized, exactly version-declaring inert candidate executes ZERO times and is not ready", async () => {
		const bin = mkdir("r1-unauthorized", "bin")
		const marker = path.join(root, "r1-unauthorized.marker")
		const ws = mkdir("r1-unauthorized", "workspace")
		// Syntactically valid, exactly version-declaring, executable, not
		// world-writable — every property the flawed resolver checked. The ONLY
		// thing absent is OPERATOR AUTHORIZATION.
		const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, marker)
		declare(ws, {
			configurationRevision: "local:r1-unauthorized",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		const resolution = await Promise.resolve(resolveWorkspaceToolchain(ws))

		// ZERO unauthorized invocations — proven by the fixture's own marker.
		expect(invocations(marker)).toEqual([])
		// And an unapproved candidate must never become a projection.
		expect(resolution.kind).not.toBe("ready")
	})
})

describe("ACT-CLINEMM-WTR-01-C1 R2 / P0-2: typed failure at actual launch, no ambient fallback", () => {
	it("R2 RED: a mismatched declared executable is REJECTED at the real managed call; the ambient substitute never runs", async () => {
		const ambientDir = mkdir("r2", "ambient")
		const declaredDir = mkdir("r2", "declared")
		const ws = mkdir("r2", "workspace")
		const ambientMarker = path.join(root, "r2-ambient.marker")
		const declaredMarker = path.join(root, "r2-declared.marker")

		// The AUTHORIZED ambient alternative: a real, working executable of the
		// same name that the host lookup path WOULD find.
		writeMarkerShim(ambientDir, "node", AMBIENT_IDENTITY, ambientMarker)
		// The DECLARED candidate declares an identity it does not report.
		const declared = writeMarkerShim(declaredDir, "node", WRONG_IDENTITY, declaredMarker)
		declare(ws, {
			configurationRevision: "local:r2-mismatch",
			tools: [{ tool: "node", executable: declared, expectedVersion: NODE_IDENTITY }],
		})

		// The ambient substitute is genuinely reachable by ordinary lookup.
		process.env.PATH = `${ambientDir}:/usr/bin:/bin:/usr/sbin:/sbin`

		const outcome = await runOrdinaryManagedCommand("node --version", ws)

		// The launch is REJECTED with a typed outcome at the real managed call.
		expect(outcome.state).toBe("spawn_failed")
		// The ambient substitute executed ZERO times.
		expect(invocations(ambientMarker)).toEqual([])
		expect(outcome.stdout).not.toContain(AMBIENT_IDENTITY)
	})
})

describe("ACT-CLINEMM-WTR-01-C1 R3 / P0-3: actual selected executable identity, not directory identity", () => {
	it("R3 RED: an unintended executable shadowing a later validated candidate is never the launched identity", async () => {
		const dirA = mkdir("r3", "dir-a")
		const dirB = mkdir("r3", "dir-b")
		const ws = mkdir("r3", "workspace")
		const intendedMarker = path.join(root, "r3-intended.marker")
		const shadowMarker = path.join(root, "r3-shadow.marker")

		// dirA holds the FIRST declared tool (`bun`) AND an unintended `node`.
		const bun = writeMarkerShim(dirA, "bun", BUN_IDENTITY, path.join(root, "r3-bun.marker"))
		writeMarkerShim(dirA, "node", WRONG_IDENTITY, shadowMarker)
		// dirB holds the LATER validated `node` candidate.
		const node = writeMarkerShim(dirB, "node", NODE_IDENTITY, intendedMarker)

		// Declaration order: bun (dirA) first, node (dirB) second. A directory
		// projection [dirA, dirB] would let dirA's unintended `node` win.
		declare(ws, {
			configurationRevision: "local:r3-shadow",
			tools: [
				{ tool: "bun", executable: bun, expectedVersion: BUN_IDENTITY },
				{ tool: "node", executable: node, expectedVersion: NODE_IDENTITY },
			],
		})

		const outcome = await runOrdinaryManagedCommand(
			"node --version",
			ws,
			approveFixture(
				[dirA, dirB],
				[
					{ tool: "bun", executable: bun, expectedVersion: BUN_IDENTITY },
					{ tool: "node", executable: node, expectedVersion: NODE_IDENTITY },
				],
			),
		)

		// The LAUNCHED identity is the validated candidate, proven by stdout and
		// by which fixture actually recorded an invocation.
		expect(outcome.stdout).toBe(NODE_IDENTITY)
		expect(invocations(shadowMarker)).toEqual([])
	})
})

describe("ACT-CLINEMM-WTR-01-C1 R4 / P0-4: freshness and context isolation", () => {
	it("R4a RED: a SAME-REVISION configuration content edit does not reuse a stale validation", async () => {
		const binA = mkdir("r4a", "bin-a")
		const ws = mkdir("r4a", "workspace")
		const exeA = writeMarkerShim(binA, "node", NODE_IDENTITY, path.join(root, "r4a-a.marker"))
		const revision = "local:r4a-unchanged-revision"
		const authority = approveFixture([binA], [{ tool: "node", executable: exeA, expectedVersion: NODE_IDENTITY }])

		declare(ws, {
			configurationRevision: revision,
			tools: [{ tool: "node", executable: exeA, expectedVersion: NODE_IDENTITY }],
		})
		const first = await resolveWorkspaceToolchain(ws, { authority })
		expect(first.kind).toBe("ready")
		const firstSnapshot = first.kind === "ready" ? first.snapshot : ""
		const afterFirst = workspaceToolchainDiagnostics()

		// Edit the configuration CONTENT but KEEP the declared revision AND the
		// approved tool identity — so the ONLY thing that changed is the bytes.
		declare(ws, {
			configurationRevision: revision,
			tools: [{ tool: "node", executable: exeA, expectedVersion: NODE_IDENTITY }],
			required: ["node"],
		})

		const second = await resolveWorkspaceToolchain(ws, { authority })
		// R01 — THE QUALIFIED SNAPSHOT SLOT binds the declaration CONTENT digest,
		// so an edited declaration occupies a DIFFERENT slot and can never be
		// served from the validation computed for the old bytes. The load-bearing
		// property is "the stale validation is NOT REUSED"; on the qualified slot
		// the observable is a FRESH validation in its own slot rather than a
		// root-keyed STALE refusal.
		expect(second.kind).toBe("ready")
		if (second.kind === "ready") {
			// A DIFFERENT validation identity: the old one was not reused.
			expect(second.snapshot).not.toBe(firstSnapshot)
		}
		const afterSecond = workspaceToolchainDiagnostics()
		// It was RECOMPUTED, never served from the old entry…
		expect(afterSecond.resolutions).toBe(afterFirst.resolutions + 1)
		// …and it was NOT a cache hit.
		expect(afterSecond.cacheHits).toBe(afterFirst.cacheHits)

		// And a supported authorized refresh establishes the new approved identity.
		const refreshed = await refreshWorkspaceToolchain(ws, { authority })
		expect(refreshed.kind).toBe("ready")
		if (refreshed.kind === "ready") expect(refreshed.tools[0]?.executable).toBe(fs.realpathSync(exeA))
	})

	it("R4c RED: replacing the validated executable at the SAME path invalidates the snapshot", async () => {
		const bin = mkdir("r4c", "bin")
		const ws = mkdir("r4c", "workspace")
		const marker = path.join(root, "r4c.marker")
		const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, marker)
		const authority = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
		declare(ws, {
			configurationRevision: "local:r4c",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		const first = await resolveWorkspaceToolchain(ws, { authority })
		expect(first.kind).toBe("ready")

		// Replace the validated bytes at the SAME path with a different identity.
		writeMarkerShim(bin, "node", WRONG_IDENTITY, marker)

		const second = await resolveWorkspaceToolchain(ws, { authority })
		expect(second.kind).not.toBe("ready")
	})
})

describe("ACT-CLINEMM-WTR-01-C1 R5 / P1: asynchronous, single-flight, bounded resolution", () => {
	it("R5 (Route B): identity resolution is ASYNCHRONOUS — it yields to the host event loop and creates ZERO probes", async () => {
		const bin = mkdir("r5", "bin")
		const ws = mkdir("r5", "workspace")
		const marker = path.join(root, "r5.marker")
		// R02 (Route B) — SUPERSEDES the C1 probe-delay timing predicate. The
		// resolver creates NO child process, so there is no delayed probe to time
		// and no probe-timing synchronization to rely on. The PRESERVED property
		// is that resolution is ASYNCHRONOUS and never blocks the host event
		// loop, observed deterministically as an event-loop yield rather than as
		// an elapsed-millisecond measurement.
		const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, marker)
		const authority = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
		declare(ws, {
			configurationRevision: "local:r5-delay",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		let settled = false
		const resolution = resolveWorkspaceToolchain(ws, { authority }).then((value) => {
			settled = true
			return value
		})
		// A macrotask queued BEFORE the resolution completes is processed while
		// the resolution is still in flight, because the resolver suspends on
		// real asynchronous filesystem work. This is an observed yield, not a
		// timing guess and not an arbitrary sleep.
		let yieldedBeforeSettle = false
		setImmediate(() => {
			if (!settled) yieldedBeforeSettle = true
		})

		const value = await resolution
		expect(value.kind).toBe("ready")
		// The host event loop kept making progress while resolution ran.
		expect(yieldedBeforeSettle).toBe(true)

		// R02 — and it did so with ZERO resolver-created subprocesses.
		expect(workspaceToolchainDiagnostics().versionProbes).toBe(0)
		expect(invocations(marker)).toEqual([])
	})

	it("R5 cardinality: stable repeated resolutions add zero discovery or version probes", async () => {
		const bin = mkdir("r5b", "bin")
		const ws = mkdir("r5b", "workspace")
		const marker = path.join(root, "r5b.marker")
		const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, marker)
		declare(ws, {
			configurationRevision: "local:r5b",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		await Promise.resolve(resolveWorkspaceToolchain(ws))
		const afterCold = workspaceToolchainDiagnostics()
		for (let i = 0; i < 10; i += 1) {
			await Promise.resolve(resolveWorkspaceToolchain(ws))
		}
		const afterWarm = workspaceToolchainDiagnostics()

		expect(afterWarm.resolutions).toBe(afterCold.resolutions)
		expect(afterWarm.versionProbes).toBe(afterCold.versionProbes)
	})
})
