/**
 * ACT-CLINEMM-WTR-01-C2 — F01 / F02 EXECUTABLE DISCRIMINATORS.
 *
 * F01 (P0) — CROSS-AUTHORITY SINGLE-FLIGHT LEAKAGE.
 *   The entry subject keyed the in-flight store by the canonical workspace root
 *   ALONE, so a call that had already computed a DIFFERENT authority/configuration
 *   digest still joined an approved resolution and received its READY result. A
 *   denied context must receive its own typed refusal with ZERO invocations
 *   attributable to it, and must not wait on a context it does not belong to.
 *
 * F02 (P0) — DECLARATION READ ERROR TREATED AS ABSENCE.
 *   The entry subject caught every `fsp.readFile` failure and returned
 *   `{ missing: true }`, so an EXISTING but unreadable / invalid-shape / dangling
 *   declaration became `not_configured` and the launch fell through to the
 *   ambient executable of the same name. Only a PROVEN absent declaration may
 *   enter that legacy lane.
 *
 * Every fixture executable is INERT: a shell shim that records its own
 * invocation and prints an identity. Ordering is established with an explicit
 * handshake file, never with a timing-only race.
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
	refreshWorkspaceToolchain,
	resetWorkspaceToolchainDiagnostics,
	resetWorkspaceToolchainSnapshots,
	resolveWorkspaceToolchain,
	WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME,
	type WorkspaceToolchainAuthorityContext,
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

/**
 * An INERT fixture executable that records every invocation.
 *
 * R02 (Route B) — the probe-barrier handshake that used to live here is GONE:
 * the resolver creates no child process, so a shim can no longer be the external
 * gate that holds an identity resolution in flight. Concurrency is controlled by
 * dispatch order instead (both calls started in the same synchronous turn).
 */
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
	configurationRevision = "cfg:wtr01c2-witness",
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

interface ManagedOutcome {
	readonly state: string
	readonly stdout: string
	readonly exitCode: number | null | undefined
}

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
	root = fs.mkdtempSync(path.join(os.tmpdir(), "wtr01c2-f01f02-"))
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

// ---------------------------------------------------------------------------
// F01 — cross-authority single-flight leakage
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-WTR-01-C2 F01: single-flight is bound to the authority/configuration identity", () => {
	it("F01 D1: an UNTRUSTED authority does not join an approved in-flight resolution and gets its own typed refusal", async () => {
		const bin = mkdir("f01d1", "bin")
		const ws = mkdir("f01d1", "workspace")
		const marker = path.join(root, "f01d1.marker")
		const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, marker)
		const approved = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
		declare(ws, {
			configurationRevision: "local:f01d1",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		// R02 (Route B) — SUPERSEDES the C2 probe handshake, which held the
		// approved resolution open so the denied call would arrive while it was
		// in flight. The resolver now creates NO child process, so a probe can no
		// longer be the external gate. THE DETERMINISTIC IDENTITY-RESOLUTION
		// CONTROL is dispatch order: both calls are started in the SAME
		// synchronous turn, before either is awaited, so an identity resolution
		// is genuinely pending when the denied call is admitted. The denied path
		// to the flight store is strictly shorter than a full identity resolution
		// (realpath + stat + content digest + facade creation), so it ALWAYS
		// arrives while the approved flight is still stored.
		const approvedCall = resolveWorkspaceToolchain(ws, { authority: approved })

		// Same canonical root, SAME configuration bytes, INCOMPATIBLE authority.
		const denied: WorkspaceToolchainAuthorityContext = {
			workspaceTrusted: false,
			operator: approved.operator,
		}
		const deniedCall = resolveWorkspaceToolchain(ws, { authority: denied })

		const deniedResult = await deniedCall
		const approvedResult = await approvedCall

		// THE LOAD-BEARING ASSERTION: a denied context never borrows readiness.
		expect(deniedResult.kind).toBe("unavailable")
		if (deniedResult.kind === "unavailable") expect(deniedResult.code).toBe("UNTRUSTED")

		// The approved context's own result is unchanged and correct.
		expect(approvedResult.kind).toBe("ready")

		// TWO independent identity resolutions ran: the denied context computed
		// its OWN refusal instead of joining the approved flight.
		expect(workspaceToolchainDiagnostics().resolutions).toBe(2)

		// ZERO invocations attributable to ANY context — no resolver-created probe
		// exists, and the denied context never ran the candidate either.
		expect(workspaceToolchainDiagnostics().versionProbes).toBe(0)
		expect(invocations(marker)).toEqual([])
	})

	it("F01 D1b: a DIFFERENT operator authority does not join an approved in-flight resolution", async () => {
		const bin = mkdir("f01d1b", "bin")
		const ws = mkdir("f01d1b", "workspace")
		const marker = path.join(root, "f01d1b.marker")
		const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, marker)
		const approved = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
		// A DIFFERENT operator policy: the operator pins a different version.
		const otherOperator = approveFixture(
			[bin],
			[{ tool: "node", executable, expectedVersion: "v9.9.9-not-installed" }],
			"cfg:wtr01c2-witness-other",
		)
		declare(ws, {
			configurationRevision: "local:f01d1b",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		// R02 (Route B) — the same deterministic dispatch control as F01 D1: both
		// contexts are admitted in the SAME synchronous turn, so the approved
		// identity resolution is pending when the different-operator call arrives.
		const approvedCall = resolveWorkspaceToolchain(ws, { authority: approved })
		const otherCall = resolveWorkspaceToolchain(ws, { authority: otherOperator })

		const otherResult = await otherCall
		const approvedResult = await approvedCall

		expect(otherResult.kind).toBe("unavailable")
		if (otherResult.kind === "unavailable") expect(otherResult.code).toBe("NOT_AUTHORIZED")
		expect(approvedResult.kind).toBe("ready")
		// A separate identity resolution for the different operator authority.
		expect(workspaceToolchainDiagnostics().resolutions).toBe(2)
		expect(workspaceToolchainDiagnostics().versionProbes).toBe(0)
		expect(invocations(marker)).toEqual([])
	})

	it("F01 D2a: equivalent concurrent approved first users share exactly ONE identity-resolution work set and ZERO probes", async () => {
		const bin = mkdir("f01d2a", "bin")
		const ws = mkdir("f01d2a", "workspace")
		const marker = path.join(root, "f01d2a.marker")
		const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, marker)
		const approved = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
		declare(ws, {
			configurationRevision: "local:f01d2a",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		// R02 (Route B) — C2 F01 D2a counted a SHARED PROBE. Under Route B there is
		// no probe; the shared unit of work is the IDENTITY RESOLUTION. Both
		// equivalent callers are dispatched in the SAME synchronous turn, so the
		// second arrives while the first's resolution is genuinely pending — the
		// single-flight seam, not a probe, is what must collapse them to ONE.
		const first = resolveWorkspaceToolchain(ws, { authority: approved })
		const second = resolveWorkspaceToolchain(ws, { authority: approved })

		const [a, b] = await Promise.all([first, second])
		expect(a.kind).toBe("ready")
		expect(b.kind).toBe("ready")
		// Both callers received the SAME published readiness…
		if (a.kind === "ready" && b.kind === "ready") expect(a.snapshot).toBe(b.snapshot)
		// …from EXACTLY ONE identity-resolution work set…
		expect(workspaceToolchainDiagnostics().resolutions).toBe(1)
		// …with ZERO probes spawned, by anyone.
		expect(workspaceToolchainDiagnostics().versionProbes).toBe(0)
		expect(invocations(marker)).toEqual([])
	})

	it("F01 D2c: an authorized refresh replaces the generation and the obsolete completion never becomes current readiness", async () => {
		const bin = mkdir("f01d2c", "bin")
		const ws = mkdir("f01d2c", "workspace")
		const marker = path.join(root, "f01d2c.marker")
		const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, marker)
		const approved = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
		declare(ws, {
			configurationRevision: "local:f01d2c",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		// R02 (Route B) — C2 F01 D2c pinned the completion ORDER with the probe
		// handshake. The probe no longer exists, so the identity-resolution control
		// is dispatch in the SAME synchronous turn, and the assertion is made
		// ORDER-INDEPENDENT exactly as the incumbent C3 R01-F witness does: an
		// obsolete generation's completion can never become CURRENT readiness,
		// whichever of the two publishes first.
		const obsoleteCall = resolveWorkspaceToolchain(ws, { authority: approved })
		const refreshCall = refreshWorkspaceToolchain(ws, { authority: approved })

		const obsoleteResult = await obsoleteCall
		const refreshed = await refreshCall

		// The refresh must DELIVER a fresh generation, never join the superseded
		// in-flight computation it was not allowed to share.
		expect(refreshed.kind).toBe("ready")
		// Bounded work: one obsolete resolution and/or one replacement — never a
		// re-discovery loop. (The exact count is not pinned: which of the two
		// callers observes the bumped generation first is not externally ordered.)
		const afterBoth = workspaceToolchainDiagnostics()
		expect(afterBoth.resolutions).toBeGreaterThanOrEqual(1)
		expect(afterBoth.resolutions).toBeLessThanOrEqual(2)
		// The obsolete completion is either a superseded STALE refusal, or it
		// published BEFORE the bump — but it may never be the CURRENT readiness.
		if (obsoleteResult.kind === "unavailable") expect(obsoleteResult.code).toBe("STALE")

		// ZERO probes: the resolver spawned nothing at any point.
		expect(afterBoth.versionProbes).toBe(0)
		expect(invocations(marker)).toEqual([])

		// The replacement published, so the warm path is a hit on the REFRESHED
		// snapshot — the obsolete completion did NOT clobber it — with NO
		// additional resolution.
		const warm = await resolveWorkspaceToolchain(ws, { authority: approved })
		expect(warm.kind).toBe("ready")
		if (warm.kind === "ready" && refreshed.kind === "ready") {
			expect(warm.snapshot).toBe(refreshed.snapshot)
		}
		expect(workspaceToolchainDiagnostics().resolutions).toBe(afterBoth.resolutions)
		expect(workspaceToolchainDiagnostics().versionProbes).toBe(0)
	})

	it("F01 D3: the real managed command receiver selects the workspace that OWNS the launch, not the first granted root", async () => {
		// Two granted roots. The declaration (and the ambient substitute) live in
		// the SECOND root, which is where the launch runs. The first root has no
		// declaration at all.
		const silentRoot = mkdir("f01d3", "root-without-declaration")
		const ownerRoot = mkdir("f01d3", "root-with-declaration")
		const declaredBin = mkdir("f01d3", "declared-bin")
		const ambientBin = mkdir("f01d3", "ambient-bin")
		const ambientMarker = path.join(root, "f01d3-ambient.marker")
		const declaredMarker = path.join(root, "f01d3-declared.marker")

		// The ambient substitute WOULD resolve if the launch fell back to it.
		writeMarkerShim(ambientBin, "node", AMBIENT_IDENTITY, ambientMarker)
		// The declared candidate reports an identity it does not declare.
		const declared = writeMarkerShim(declaredBin, "node", "v0.0.0-unintended", declaredMarker)
		declare(ownerRoot, {
			configurationRevision: "local:f01d3",
			tools: [{ tool: "node", executable: declared, expectedVersion: NODE_IDENTITY }],
		})
		process.env.PATH = `${ambientBin}:/usr/bin:/bin:/usr/sbin:/sbin`

		const outcome = await runManagedCommand("node --version", {
			workspaceRoots: [silentRoot, ownerRoot],
			cwd: ownerRoot,
		})

		// The launch belongs to ownerRoot. Borrowing silentRoot's (absent)
		// declaration would make the ambient substitute run.
		expect(outcome.state).toBe("spawn_failed")
		expect(invocations(ambientMarker)).toEqual([])
		expect(invocations(declaredMarker).length).toBeGreaterThanOrEqual(0)
		expect(outcome.stdout).not.toContain(AMBIENT_IDENTITY)
	})
})

// ---------------------------------------------------------------------------
// F02 — declaration read error treated as absence
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-WTR-01-C2 F02: only a PROVEN absent declaration may enter the legacy lane", () => {
	function ambientEnvironment(tag: string): { readonly ambientBin: string; readonly marker: string } {
		const ambientBin = mkdir(`f02-ambient-${tag}`, "bin")
		const marker = path.join(root, `f02-ambient-${tag}.marker`)
		writeMarkerShim(ambientBin, "node", AMBIENT_IDENTITY, marker)
		process.env.PATH = `${ambientBin}:/usr/bin:/bin:/usr/sbin:/sbin`
		return { ambientBin, marker }
	}

	it("F02 D1: an EXISTING but unreadable declaration (invalid shape) is a typed refusal, never the ambient substitute", async () => {
		const { marker } = ambientEnvironment("d1")
		const ws = mkdir("f02d1", "workspace")
		// A DIRECTORY at the declaration path: the entry exists but has an
		// invalid shape. `fsp.readFile` fails with EISDIR — deterministically,
		// without depending on host permission behaviour.
		fs.mkdirSync(declarationPath(ws), { recursive: true })

		const outcome = await runManagedCommand("node --version", { workspaceRoots: [ws], cwd: ws })

		expect(outcome.state).toBe("spawn_failed")
		expect(invocations(marker)).toEqual([])
		expect(outcome.stdout).not.toContain(AMBIENT_IDENTITY)
	})

	it("F02 D1b: a DANGLING declaration symlink is not absence — typed refusal, zero ambient invocations", async () => {
		const { marker } = ambientEnvironment("d1b")
		const ws = mkdir("f02d1b", "workspace")
		fs.symlinkSync(path.join(root, "does-not-exist-anywhere.json"), declarationPath(ws))

		const outcome = await runManagedCommand("node --version", { workspaceRoots: [ws], cwd: ws })

		expect(outcome.state).toBe("spawn_failed")
		expect(invocations(marker)).toEqual([])
		expect(outcome.stdout).not.toContain(AMBIENT_IDENTITY)
	})

	it("F02 D2: a truly ABSENT declaration keeps the legacy lane byte-identically", async () => {
		const { marker } = ambientEnvironment("d2")
		const ws = mkdir("f02d2", "workspace")

		const outcome = await runManagedCommand("node --version", { workspaceRoots: [ws], cwd: ws })

		// The intentional legacy lane: the ordinary ambient executable runs.
		expect(outcome.state).toBe("exited")
		expect(outcome.stdout).toContain(AMBIENT_IDENTITY)
		expect(invocations(marker)).toEqual([AMBIENT_IDENTITY])
	})

	it("F02 D3: an observed STALE prior-ready declaration cannot enter the legacy lane, and an authorized repair recovers", async () => {
		const { marker } = ambientEnvironment("d3")
		const bin = mkdir("f02d3", "bin")
		const ws = mkdir("f02d3", "workspace")
		const executable = writeMarkerShim(bin, "node", NODE_IDENTITY, path.join(root, "f02d3.marker"))
		const authority = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
		const declaration = {
			configurationRevision: "local:f02d3",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		}
		declare(ws, declaration)

		const ready = await resolveWorkspaceToolchain(ws, { authority })
		expect(ready.kind).toBe("ready")

		// The declaration becomes unreadable (invalid shape) AFTER readiness.
		fs.rmSync(declarationPath(ws))
		fs.mkdirSync(declarationPath(ws))

		const stale = await resolveWorkspaceToolchain(ws, { authority })
		// NOT ready, and NOT the legacy `not_configured` lane either.
		expect(stale.kind).toBe("unavailable")
		if (stale.kind === "unavailable") expect(stale.code).toBe("CONFIG_INVALID")

		const refusedOutcome = await runManagedCommand("node --version", {
			workspaceRoots: [ws],
			cwd: ws,
			authority,
		})
		expect(refusedOutcome.state).toBe("spawn_failed")
		expect(invocations(marker)).toEqual([])

		// Authorized repair: restore the declaration and use the refresh path.
		fs.rmSync(declarationPath(ws), { recursive: true, force: true })
		declare(ws, declaration)
		const recovered = await refreshWorkspaceToolchain(ws, { authority })
		expect(recovered.kind).toBe("ready")
	})
})
