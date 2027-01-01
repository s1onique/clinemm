/**
 * ACT-CLINEMM-WTR-01-C2 — F03 EXECUTABLE DISCRIMINATORS.
 *
 * F03 (P0) — PROBE EXECUTION AUTHORITY, ERRORS AND CANCELLATION.
 *
 * The entry subject called
 *   execFile(executable, ["--version"], { timeout, encoding, maxBuffer }, (_error, stdout) => …)
 * with NO `env` option — so the child inherited the EXTENSION-HOST environment,
 * including the operator's ambient PATH and any inherited sensitive variable —
 * and it DISCARDED `_error`, so a nonzero exit, a deadline kill or a max-buffer
 * overflow whose stdout happened to contain the expected version was accepted
 * as an observed identity.
 *
 * Evidence class: REAL_PRODUCTION_SEAM (real resolver + real `CommandJobManager`
 * + real child process) with SYNTHETIC inert fixture identities. Only synthetic
 * sentinels are used; no real secret is read or written.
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
	workspaceToolchainDiagnostics,
} from "./workspace-toolchain-resolution"

const NODE_IDENTITY = "v26.0.0"
const AMBIENT_IDENTITY = "AMBIENT-SUBSTITUTE"
const SENTINEL_KEY = "CLINEMM_WTR01C2_SYNTHETIC_SENTINEL"
const SENTINEL_VALUE = "SYNTHETIC-SENTINEL-NOT-A-REAL-SECRET"

let root = ""

let savedPath: string | undefined
let savedSandboxMode: string | undefined
let savedTrustedToolchain: string | undefined
let savedSentinel: string | undefined

function mkdir(...segments: string[]): string {
	const dir = path.join(root, ...segments)
	fs.mkdirSync(dir, { recursive: true })
	return dir
}

interface ProbeShimSpec {
	readonly identity: string
	readonly markerFile: string
	readonly observationFile: string
	/** Print the identity FIRST, then terminate this way (F03 terminal cases). */
	readonly terminal?: { readonly exitCode?: number; readonly floodBytes?: number }
}

/**
 * An INERT fixture executable. It records its own invocation, and records the
 * EXACT environment it observed (`PATH` and the synthetic sentinel), so the
 * probe child's environment is an OBSERVED fact rather than an assumption.
 */
function writeProbeShim(dir: string, name: string, spec: ProbeShimSpec): string {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	const lines = [
		"#!/bin/sh",
		`printf '%s\\n' "$1" >> '${spec.markerFile}'`,
		`printf 'role=%s path=%s sentinel=%s\\n' "$1" "\${PATH-<unset>}" "\${${SENTINEL_KEY}-<unset>}" >> '${spec.observationFile}'`,
		'if [ "$1" = "--version" ]; then',
		`  printf '%s\\n' '${spec.identity}'`,
		...(spec.terminal?.floodBytes !== undefined
			? [`  /usr/bin/head -c ${spec.terminal.floodBytes} /dev/zero | /usr/bin/tr '\\0' 'x'`]
			: []),
		`  exit ${spec.terminal?.exitCode ?? 0}`,
		"fi",
		`printf 'ran:%s\\n' '${spec.identity}'`,
		"exit 0",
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

function approveFixture(
	admittedDirectories: readonly string[],
	pins: readonly {
		readonly tool: string
		readonly executable: string
		readonly expectedVersion: string
		/** R02 — pin a DIFFERENT (incorrect/changed) content identity. */
		readonly expectedIdentityOverride?: string
		/** R02 — omit the version binding entirely (unpinned requirement). */
		readonly omitVersion?: boolean
	}[],
): WorkspaceToolchainAuthorityContext {
	const required: ToolchainRequirement[] = pins.map((pin) => ({
		tool: pin.tool,
		...(pin.omitVersion === true ? {} : { expectedVersion: pin.expectedVersion }),
		expectedIdentity: pin.expectedIdentityOverride ?? contentIdentity(pin.executable),
	}))
	const selection: HostToolchainSelection = {
		configurationRevision: "cfg:wtr01c2-f03",
		pathProjection: admittedDirectories.map((dir) => fs.realpathSync(dir)),
		required,
	}
	return {
		workspaceTrusted: true,
		operator: { kind: "configured", selection, revision: "cfg:wtr01c2-f03" },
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

/** The observation recorded for one role (`--version` = the probe, `run` = the launch). */
function observationFor(observationFile: string, role: string): string | undefined {
	return lines(observationFile).find((line) => line.startsWith(`role=${role} `))
}

interface ManagedOutcome {
	readonly state: string
	readonly stdout: string
}

async function runManagedCommand(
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
		return { state: start.state, stdout: `${start.stdout ?? ""}`.trim() }
	} finally {
		await manager.dispose()
	}
}

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "wtr01c2-f03-"))
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

beforeEach(() => {
	savedPath = process.env.PATH
	savedSandboxMode = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	savedTrustedToolchain = process.env.CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION
	savedSentinel = process.env[SENTINEL_KEY]
	delete process.env.CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	// The extension-host environment carries BOTH a synthetic secret sentinel and
	// an ambient PATH the operator never admitted to a probe.
	process.env[SENTINEL_KEY] = SENTINEL_VALUE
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
	if (savedSentinel === undefined) delete process.env[SENTINEL_KEY]
	else process.env[SENTINEL_KEY] = savedSentinel
	resetWorkspaceToolchainSnapshots()
})

describe("ACT-CLINEMM-WTR-01-C2 F03: the version probe carries the admitted execution context and requires a successful terminal outcome", () => {
	it("F03 D1: an admissible context probes ONCE in the admitted environment — the extension-host sentinel and ambient PATH never reach the probe child", async () => {
		const bin = mkdir("f03d1", "bin")
		const ambientBin = mkdir("f03d1", "ambient")
		const ws = mkdir("f03d1", "workspace")
		const marker = path.join(root, "f03d1.marker")
		const observation = path.join(root, "f03d1.obs")
		const executable = writeProbeShim(bin, "node", {
			identity: NODE_IDENTITY,
			markerFile: marker,
			observationFile: observation,
		})
		const authority = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
		declare(ws, {
			configurationRevision: "local:f03d1",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})
		// An AMBIENT executable of the SAME NAME that would win if the launch fell
		// back to the inherited ambient PATH the extension host hands a child.
		const ambientMarker = path.join(root, "f03d1.ambient.marker")
		writeProbeShim(ambientBin, "node", {
			identity: AMBIENT_IDENTITY,
			markerFile: ambientMarker,
			observationFile: path.join(root, "f03d1.ambient.obs"),
		})
		// The ambient PATH is what the extension host would hand an inheriting child.
		process.env.PATH = `${ambientBin}:/usr/bin:/bin:/usr/sbin:/sbin`

		// R02 (Route B) — SUPERSEDES C2 F03 D1. C2 F03 D1 asserted the environment
		// of a resolver-created PROBE child. Route B creates no probe subprocess at
		// all, so the equivalent executable predicate is: the exact trusted
		// version/content binding produces READY with correct provenance and ZERO
		// resolver invocations, and the ordinary admitted managed command then
		// reaches the EXACT mapped identity.
		const resolution = await resolveWorkspaceToolchain(ws, { authority })
		expect(resolution.kind).toBe("ready")
		if (resolution.kind !== "ready") return

		// PROVENANCE: a TRUSTED ASSERTION with an explicit discriminator — never an
		// observed `--version` result.
		expect(resolution.tools[0].trustedVersion).toBe(NODE_IDENTITY)
		expect(resolution.tools[0].versionProvenance).toBe("trusted_operator_binding")
		expect("observedVersion" in resolution.tools[0]).toBe(false)
		// EXACT EXECUTABLE CORRESPONDENCE: the canonical approved bytes.
		expect(resolution.tools[0].executable).toBe(fs.realpathSync(executable))
		expect(resolution.tools[0].digest).toBe(contentIdentity(executable))

		// ZERO resolver-created subprocesses for the cold identity resolution.
		expect(workspaceToolchainDiagnostics().versionProbes).toBe(0)
		expect(lines(marker)).toEqual([])
		expect(lines(observation)).toEqual([])

		const outcome = await runManagedCommand("node run", ws, authority)

		// The approved control ran through the real managed receiver…
		expect(outcome.state).toBe("exited")
		expect(outcome.stdout).toContain(`ran:${NODE_IDENTITY}`)
		// …reaching the EXACT mapped identity, never an ambient substitute.
		expect(outcome.stdout).not.toContain(AMBIENT_IDENTITY)
		// And the launch was an ordinary managed command, not a probe.
		expect(lines(marker).filter((role) => role === "--version")).toHaveLength(0)
		expect(workspaceToolchainDiagnostics().versionProbes).toBe(0)
	})

	it("F03 D2: a DENIED probe context performs ZERO invocations and projects nothing", async () => {
		const bin = mkdir("f03d2", "bin")
		const ws = mkdir("f03d2", "workspace")
		const marker = path.join(root, "f03d2.marker")
		const observation = path.join(root, "f03d2.obs")
		const executable = writeProbeShim(bin, "node", {
			identity: NODE_IDENTITY,
			markerFile: marker,
			observationFile: observation,
		})
		const approved = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
		const denied: WorkspaceToolchainAuthorityContext = {
			workspaceTrusted: false,
			operator: approved.operator,
		}
		declare(ws, {
			configurationRevision: "local:f03d2",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		const resolution = await resolveWorkspaceToolchain(ws, { authority: denied })
		expect(resolution.kind).toBe("unavailable")
		if (resolution.kind === "unavailable") expect(resolution.code).toBe("UNTRUSTED")

		const outcome = await runManagedCommand("node run", ws, denied)
		expect(outcome.state).toBe("spawn_failed")

		// ZERO probe invocations attributable to the denied context.
		expect(lines(marker)).toEqual([])
		expect(lines(observation)).toEqual([])
	})

	it("F03 D3 (Route B): a MISSING trusted version binding refuses READY even though the approved content identity matches — zero resolver invocations", async () => {
		const bin = mkdir("f03d3", "bin")
		const ws = mkdir("f03d3", "workspace")
		const marker = path.join(root, "f03d3.marker")
		const observation = path.join(root, "f03d3.obs")
		const executable = writeProbeShim(bin, "node", {
			identity: NODE_IDENTITY,
			markerFile: marker,
			observationFile: observation,
		})
		// R02 — SUPERSEDES C2 F03 D3. C2 F03 D3 asserted the terminal status of a
		// resolver-created probe whose stdout happened to contain the expected
		// version. Under Route B no probe runs, so the equivalent predicate is:
		// an INCOMPLETE trusted binding (content identity pinned, version binding
		// ABSENT) cannot authorize READY — and the resolver still spawns NOTHING.
		const authority = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY, omitVersion: true }])
		declare(ws, {
			configurationRevision: "local:f03d3",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		const resolution = await resolveWorkspaceToolchain(ws, { authority })
		expect(resolution.kind).toBe("unavailable")
		if (resolution.kind === "unavailable") {
			// The operator authority refuses a requirement it cannot bind; it is
			// never silently treated as an unpinned name-only lookup.
			expect(resolution.code).toBe("NOT_AUTHORIZED")
			expect(resolution.reason).toContain("tool_not_authorized:node")
		}

		// The inert candidate was NEVER executed: no probe, no version print.
		expect(workspaceToolchainDiagnostics().versionProbes).toBe(0)
		expect(lines(marker)).toEqual([])
		expect(lines(observation)).toEqual([])

		// And the real managed launch refuses rather than running the candidate.
		const outcome = await runManagedCommand("node run", ws, authority)
		expect(outcome.state).toBe("spawn_failed")
		expect(lines(marker)).toEqual([])
	})

	it("F03 D4 (Route B): a CHANGED approved content identity refuses READY even though the candidate can still print the exact expected version — zero resolver invocations", async () => {
		const bin = mkdir("f03d4", "bin")
		const ws = mkdir("f03d4", "workspace")
		const marker = path.join(root, "f03d4.marker")
		const observation = path.join(root, "f03d4.obs")
		const executable = writeProbeShim(bin, "node", {
			identity: NODE_IDENTITY,
			markerFile: marker,
			observationFile: observation,
		})
		// R02 — SUPERSEDES C2 F03 D4. C2 F03 D4 asserted a resolver-created probe's
		// max-buffer termination. Under Route B no probe runs, so the equivalent
		// predicate is: the executable's CURRENT bytes must equal the operator's
		// pinned CONTENT identity. The operator approved a DIFFERENT identity, and
		// the inert candidate is still perfectly capable of printing the expected
		// version — that self-report is not provenance and never authorizes READY.
		const approvedDigest = contentIdentity(executable)
		const authority = approveFixture(
			[bin],
			[
				{
					tool: "node",
					executable,
					expectedVersion: NODE_IDENTITY,
					// A DIFFERENT pinned content identity: the approved bytes are not
					// the bytes on disk.
					expectedIdentityOverride: "0".repeat(64),
				},
			],
		)
		declare(ws, {
			configurationRevision: "local:f03d4",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		const resolution = await resolveWorkspaceToolchain(ws, { authority })
		expect(resolution.kind).toBe("unavailable")
		if (resolution.kind === "unavailable") {
			expect(resolution.code).toBe("NOT_AUTHORIZED")
			expect(resolution.reason).toContain("tool_identity_not_authorized:node")
			// The refusal reports the COMPUTED current content digest, not a
			// version string the candidate volunteered.
			expect(resolution.observed).toBe(approvedDigest)
			expect(resolution.observed).not.toBe("0".repeat(64))
		}

		// ZERO resolver invocations: nothing was spawned to "check" the version.
		expect(workspaceToolchainDiagnostics().versionProbes).toBe(0)
		expect(lines(marker)).toEqual([])
		expect(lines(observation)).toEqual([])

		// And the real managed launch refuses rather than running the candidate.
		const outcome = await runManagedCommand("node run", ws, authority)
		expect(outcome.state).toBe("spawn_failed")
		expect(lines(marker)).toEqual([])
	})

	it("F03 D5 (Route B): same-context concurrent resolution performs ONE identity-resolution work set with ZERO probes, and per-caller cancellation preserves the valid other waiter", async () => {
		const bin = mkdir("f03d5", "bin")
		const ws = mkdir("f03d5", "workspace")
		const marker = path.join(root, "f03d5.marker")
		const observation = path.join(root, "f03d5.obs")
		const executable = writeProbeShim(bin, "node", {
			identity: NODE_IDENTITY,
			markerFile: marker,
			observationFile: observation,
		})
		const authority = approveFixture([bin], [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }])
		declare(ws, {
			configurationRevision: "local:f03d5",
			tools: [{ tool: "node", executable, expectedVersion: NODE_IDENTITY }],
		})

		// R02 — SUPERSEDES C2 F03 D5. C2 F03 D5 counted resolver-created probe
		// invocations shared by concurrent same-context callers. Under Route B
		// there are no probe invocations at all; the shared unit of work is the
		// IDENTITY RESOLUTION. Both callers are dispatched in the same turn, so
		// they genuinely overlap.
		const controller = new AbortController()
		const cancelled = resolveWorkspaceToolchain(ws, { authority, signal: controller.signal })
		const kept = resolveWorkspaceToolchain(ws, { authority })
		controller.abort()

		const cancelledResult = await cancelled
		const keptResult = await kept

		expect(cancelledResult.kind).toBe("unavailable")
		if (cancelledResult.kind === "unavailable") expect(cancelledResult.code).toBe("CANCELLED")
		// The valid other waiter is unaffected and still gets readiness.
		expect(keptResult.kind).toBe("ready")

		// ONE identity-resolution work set for the shared context — whether the
		// second caller joined the in-flight work or consumed the published
		// snapshot, the resolution ran EXACTLY once…
		const diagnostics = workspaceToolchainDiagnostics()
		expect(diagnostics.resolutions).toBe(1)
		// …and ZERO probes were spawned, by anyone.
		expect(diagnostics.versionProbes).toBe(0)
		expect(lines(marker)).toEqual([])
		expect(lines(observation)).toEqual([])
	})
})
