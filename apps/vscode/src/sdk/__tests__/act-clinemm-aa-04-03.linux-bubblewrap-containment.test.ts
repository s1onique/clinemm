/**
 * ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01 — W2
 * executable production-seam qualification (B1..B6).
 *
 * Drives the REAL production chain:
 *
 *   ClineMM selector (resolveExperimentalSandboxMode)
 *     -> backend resolution (defaultSandboxBackendResolver | injected)
 *     -> CommandJobManager.start() admission
 *     -> backend.prepare() over the production factory
 *     -> structural spawn binding
 *
 * The ONLY injected seam is the `spawnFactory` capture, so no shell
 * process is ever launched and no Linux kernel is exercised here.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL.
 * NOT an OS enforcement witness: whether the Linux kernel actually
 * confines an operation is measured separately on an authorized Linux
 * test environment.
 */
import { mkdtempSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	BUBBLEWRAP_BACKEND_ID,
	commandHostAuthorization,
	createBubblewrapSandboxBackend,
	type SandboxBackend,
	type SupervisableShellProcess,
} from "@cline/core"
import { afterEach, describe, expect, it } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import {
	defaultSandboxBackendResolver,
	InvalidSandboxConfigurationError,
	resolveExperimentalSandboxMode,
} from "../sandbox-policy"
import { evaluateCommandToolApproval } from "../sdk-tool-policies"

const SANDBOX_OPTIN_ENV = "CLINEMM_EXPERIMENTAL_SANDBOX"
const ORIGINAL_OPTIN = process.env[SANDBOX_OPTIN_ENV]
const ORIGINAL_PLATFORM = process.platform

afterEach(() => {
	if (ORIGINAL_OPTIN === undefined) delete process.env[SANDBOX_OPTIN_ENV]
	else process.env[SANDBOX_OPTIN_ENV] = ORIGINAL_OPTIN
	Object.defineProperty(process, "platform", { value: ORIGINAL_PLATFORM, configurable: true })
	for (const d of createdDirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

const createdDirs: string[] = []
function tempDir(prefix: string): string {
	const d = mkdtempSync(join(tmpdir(), prefix))
	createdDirs.push(d)
	return realpathSync(d)
}

/**
 * Select Linux as the platform for the duration of `fn`. Mirrors the
 * incumbent selector-matrix convention (a restored property descriptor);
 * the production selector reads `process.platform`.
 */
function setPlatform(platform: NodeJS.Platform): void {
	Object.defineProperty(process, "platform", { value: platform, configurable: true })
}

function setOptIn(value: string | undefined): void {
	if (value === undefined) delete process.env[SANDBOX_OPTIN_ENV]
	else process.env[SANDBOX_OPTIN_ENV] = value
}

const READY = {
	kind: "ready" as const,
	binaryPath: "/usr/bin/bwrap",
	version: "bubblewrap 0.8.0",
}

/** The production factory with an injected linux platform + ready probe. */
function realBubblewrapBackend(): SandboxBackend {
	return createBubblewrapSandboxBackend({
		platform: "linux",
		binaryPath: "/usr/bin/bwrap",
		probeReadiness: () => READY,
	})
}

interface CapturedSpawn {
	readonly executable: string
	readonly args: readonly string[]
	readonly cwd: string
	readonly env: Record<string, string>
	readonly envSemantics?: "complete" | "overlay"
}

/** Intercepted spawn boundary: records config, launches nothing. */
function captureSpawn(): {
	captured: CapturedSpawn[]
	factory: (
		config: Parameters<typeof import("@cline/core").spawnSupervisableShellCommand>[0],
		options?: Parameters<typeof import("@cline/core").spawnSupervisableShellCommand>[1],
	) => SupervisableShellProcess
} {
	const captured: CapturedSpawn[] = []
	let pid = 91000
	const factory = (
		config: Parameters<typeof import("@cline/core").spawnSupervisableShellCommand>[0],
	): SupervisableShellProcess => {
		captured.push({
			executable: config.executable,
			args: config.args,
			cwd: config.cwd,
			env: config.env,
			envSemantics: config.envSemantics,
		})
		pid += 1
		const myPid = pid
		return Object.freeze({
			exit: Promise.resolve({ exitCode: 0, signal: null }),
			pid: myPid,
			pgid: myPid,
			killTree: async () => {},
			terminateTree: async () => ({
				treeTerminated: true,
				escalatedToKill: false,
				epermDetected: false,
			}),
			stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
			stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		})
	}
	return { captured, factory }
}

const CMD = () => `/bin/sh -c 'echo hi'`

describe("AA-04-03 B1 — Linux selection resolves the expected backend and carries constraint/identity evidence to admission", () => {
	it("selects bubblewrap-experimental on linux for the exact 'bubblewrap' token and keeps classic for unset/off", () => {
		setPlatform("linux")
		setOptIn("bubblewrap")
		expect(resolveExperimentalSandboxMode()).toBe("bubblewrap-experimental")
		// NO secure-by-default on linux: unset / off stay classic.
		setOptIn(undefined)
		expect(resolveExperimentalSandboxMode()).toBeUndefined()
		setOptIn("off")
		expect(resolveExperimentalSandboxMode()).toBeUndefined()
	})

	it("admits a contained launch only through the resolved backend: the prepared invocation IS the spawn shape", async () => {
		setPlatform("linux")
		setOptIn("bubblewrap")
		expect(resolveExperimentalSandboxMode()).toBe("bubblewrap-experimental")

		const ws = tempDir("aa0403-b1-")
		const { captured, factory } = captureSpawn()
		const seenModes: string[] = []
		const backend = realBubblewrapBackend()

		const manager = new CommandJobManager({
			sandboxBackendResolver: async (mode) => {
				seenModes.push(mode)
				return backend
			},
			spawnFactory: factory,
			experimentalSandboxWorkspaceRoots: [ws],
		})
		try {
			const start = await manager.start(
				{ command: CMD(), cwd: ws, waitBudgetMs: 5_000, executionDeadlineMs: 5_000 },
				{ agentId: "agent", iteration: 1 },
			)
			expect(seenModes).toEqual(["bubblewrap-experimental"])
			expect(start.state).not.toBe("spawn_failed")
			expect(captured).toHaveLength(1)
			const spawn = captured[0]

			// Backend identity + trusted binary reached the admission boundary.
			expect(spawn.executable).toBe("/usr/bin/bwrap")
			expect(spawn.args.slice(0, 3)).toEqual(["--ro-bind", "/", "/"])
			expect(spawn.args).toContain("--unshare-net")
			expect(spawn.args).toContain("--unshare-pid")
			// The authorized workspace root is the read/write bind.
			const bindIndex = spawn.args.findIndex((a, i) => a === "--bind" && spawn.args[i + 1] === ws)
			expect(bindIndex).toBeGreaterThan(-1)
			// The original command bytes survive untouched after the separator.
			// The executor wraps the command in the platform shell; the sandbox
			// must forward that exact invocation (never re-quote or re-parse it).
			const sep = spawn.args.indexOf("--")
			const tail = spawn.args.slice(sep + 1)
			expect(tail).toHaveLength(3)
			expect(tail[1]).toBe("-c")
			expect(tail[2]).toBe(CMD())
			// Sanitized env is COMPLETE, not an overlay.
			expect(spawn.envSemantics).toBe("complete")
			expect(spawn.cwd).toBe(ws)
		} finally {
			await manager.dispose()
		}
	})

	it("the dispatcher itself fails closed on this host: the real Linux backend is not ready without bwrap", async () => {
		// The real shared dispatcher on a darwin host must NOT resolve a
		// Linux backend (the readiness probe reports the platform gate).
		const viaDispatcher = await defaultSandboxBackendResolver("bubblewrap-experimental")
		expect(viaDispatcher).toBeUndefined()
	})
})

describe("AA-04-03 B2 — unavailability, error and invalid configuration are refused with ZERO uncontained launches", () => {
	it("no backend resolved => spawn_failed sandbox-unavailable, zero spawns", async () => {
		setPlatform("linux")
		setOptIn("bubblewrap")
		const ws = tempDir("aa0403-b2-nobackend-")
		const { captured, factory } = captureSpawn()
		const manager = new CommandJobManager({
			sandboxBackendResolver: async () => undefined,
			spawnFactory: factory,
			experimentalSandboxWorkspaceRoots: [ws],
		})
		try {
			const start = await manager.start(
				{ command: CMD(), cwd: ws, waitBudgetMs: 5_000, executionDeadlineMs: 5_000 },
				{ agentId: "agent", iteration: 1 },
			)
			expect(start.state).toBe("spawn_failed")
			expect(start.signal ?? "").toContain("sandbox-unavailable")
			expect(captured).toHaveLength(0)
		} finally {
			await manager.dispose()
		}
	})

	it("activation/preparation error => spawn_failed sandbox-prepare-failed, zero spawns", async () => {
		setPlatform("linux")
		setOptIn("bubblewrap")
		const ws = tempDir("aa0403-b2-preparefail-")
		const { captured, factory } = captureSpawn()
		// The REAL production factory with an UNREADY probe: prepare() must
		// refuse with backend-unavailable (a failed preparation is not an
		// admitted contained execution).
		const unreadyBackend = createBubblewrapSandboxBackend({
			platform: "linux",
			binaryPath: "/usr/bin/bwrap",
			probeReadiness: () => ({ kind: "rejected", reason: "kernel refused the minimal launch" }),
		})
		const manager = new CommandJobManager({
			sandboxBackendResolver: async () => unreadyBackend,
			spawnFactory: factory,
			experimentalSandboxWorkspaceRoots: [ws],
		})
		try {
			const start = await manager.start(
				{ command: CMD(), cwd: ws, waitBudgetMs: 5_000, executionDeadlineMs: 5_000 },
				{ agentId: "agent", iteration: 1 },
			)
			expect(start.state).toBe("spawn_failed")
			expect(start.signal ?? "").toContain("sandbox-prepare-failed")
			expect(start.signal ?? "").toContain("rejected")
			expect(captured).toHaveLength(0)
			// Truthful terminal: the never-spawned result reports spawn_failed,
			// not a successful admitted terminal.
			await expect(start.terminalPromise).resolves.toMatchObject({
				terminalState: "spawn_failed",
				becameIdle: true,
			})
			expect(start.becameActive).toBe(false)
		} finally {
			await manager.dispose()
		}
	})

	it("invalid configuration on linux (seatbelt / typo) fails closed before any dispatch", () => {
		setPlatform("linux")
		for (const bad of ["seatbelt", "bubblewrap2", "true", "1"]) {
			setOptIn(bad)
			expect(() => resolveExperimentalSandboxMode()).toThrow(InvalidSandboxConfigurationError)
		}
		setPlatform("darwin")
		for (const bad of ["bubblewrap", "typo"]) {
			setOptIn(bad)
			expect(() => resolveExperimentalSandboxMode()).toThrow(InvalidSandboxConfigurationError)
		}
	})
})

const R5_CATASTROPHIC = 'rm -rf "$HOME"'
const R5_INPUT = { command: R5_CATASTROPHIC, requires_approval: false }

describe("AA-04-03 B3/B4 — ASK/DENY and genuine manual approval are conserved irrespective of backend selection; a backend name cannot authorize", () => {
	it("ASK and DENY decisions are identical whether or not the Linux backend is selected", () => {
		const cases = [
			{
				label: "manual",
				auth: commandHostAuthorization({ mode: "manual" }),
			},
			{
				label: "all+hard-deny",
				auth: commandHostAuthorization({
					mode: "all",
					explicitDenyRules: [{ source: "unit_test_deny", pattern: /^\s*rm\s+-rf/u }],
				}),
			},
		]
		setPlatform("linux")
		const results: Array<[string, string, string]> = []
		for (const c of cases) {
			setOptIn(undefined)
			const classic = evaluateCommandToolApproval(R5_INPUT, c.auth)
			setOptIn("bubblewrap")
			// Selecting a sandbox changes nothing about the policy decision.
			expect(resolveExperimentalSandboxMode()).toBe("bubblewrap-experimental")
			const withLinux = evaluateCommandToolApproval(R5_INPUT, c.auth)
			expect(withLinux.decision.kind).toBe(classic.decision.kind)
			expect(withLinux.decision.source).toBe(classic.decision.source)
			expect(withLinux.approved).toBe(classic.approved)
			results.push([c.label, withLinux.decision.kind, withLinux.decision.source])
		}
		// manual => ask; explicit deny => deny. Neither is an admission.
		expect(results).toEqual([
			["manual", "ask", results[0][2]],
			["all+hard-deny", "deny", "host_hard_deny"],
		])
	})

	it("a resolved Linux backend confers NO authority: an unapproved command never reaches the executor", () => {
		setPlatform("linux")
		setOptIn("bubblewrap")
		const backend = realBubblewrapBackend()
		// The backend object exists and is available, but the policy
		// decision is manual ASK — the backend's presence is not consent.
		expect(backend.id).toBe(BUBBLEWRAP_BACKEND_ID)
		const ask = evaluateCommandToolApproval(R5_INPUT, commandHostAuthorization({ mode: "manual" }))
		expect(ask.approved).toBe(false)
		expect(ask.mandatorySeatbeltExecution).toBe(false)
	})

	it("the incumbent approved positive control preserves the plan and the mandatory containment obligation at admission", async () => {
		const auth = commandHostAuthorization({ mode: "all", mandatorySeatbelt: true })
		const approval = evaluateCommandToolApproval(R5_INPUT, auth)
		expect(approval.approved).toBe(true)
		expect(approval.decision.source).toBe("host_mode_all_seatbelt_required")
		expect(approval.mandatorySeatbeltExecution).toBe(true)

		// Drive the real executor with the mandatory obligation and the
		// Linux backend resolved. On this darwin host the selector yields
		// the seatbelt mode; the point here is that the OBLIGATION is
		// preserved at admission (containment required) and the approved
		// plan is what reaches the boundary.
		const ws = tempDir("aa0403-b4-")
		const { captured, factory } = captureSpawn()
		const backend = realBubblewrapBackend()
		const manager = new CommandJobManager({
			sandboxBackendResolver: async () => backend,
			spawnFactory: factory,
			experimentalSandboxWorkspaceRoots: [ws],
		})
		try {
			const start = await manager.start(
				{ command: CMD(), cwd: ws, waitBudgetMs: 5_000, executionDeadlineMs: 5_000 },
				{
					agentId: "agent",
					iteration: 1,
					mandatorySeatbeltExecution: approval.mandatorySeatbeltExecution,
				},
			)
			expect(start.state).not.toBe("spawn_failed")
			// The containment obligation is honored: the prepared (contained)
			// invocation is the only spawn shape — never the raw host shell.
			expect(captured).toHaveLength(1)
			expect(captured[0].executable).not.toBe("/bin/sh")
			expect(captured[0].executable).toBe("/usr/bin/bwrap")
		} finally {
			await manager.dispose()
		}
	})
})

describe("AA-04-03 B5 — contained launch failure never falls back and never masquerades as a successful admitted terminal", () => {
	it("a failed contained launch yields a truthful spawn_failed terminal, zero executor invocations, no host-shell fallback", async () => {
		setPlatform("linux")
		setOptIn("bubblewrap")
		const ws = tempDir("aa0403-b5-")
		const { captured, factory } = captureSpawn()
		// A capability the projection cannot express => prepare() refuses.
		const backend = createBubblewrapSandboxBackend({
			platform: "linux",
			binaryPath: "/usr/bin/bwrap",
			probeReadiness: () => READY,
		})
		// Force the refusal through the real executor seam by requiring the
		// unprojectable createOnlyRoots channel.
		const manager = new CommandJobManager({
			sandboxBackendResolver: async () => backend,
			spawnFactory: factory,
			experimentalSandboxWorkspaceRoots: [ws],
		})
		try {
			const start = await manager.start(
				{ command: CMD(), cwd: ws, waitBudgetMs: 5_000, executionDeadlineMs: 5_000 },
				{
					agentId: "agent",
					iteration: 1,
					perCommandExecutionCapability: { kind: "filesystem-create-only", roots: [ws] },
				},
			)
			// The unprojectable channel is refused — never approximated.
			expect(start.state).toBe("spawn_failed")
			expect(start.signal ?? "").toContain("sandbox-prepare-failed")
			expect(captured).toHaveLength(0)
			await expect(start.terminalPromise).resolves.toMatchObject({
				terminalState: "spawn_failed",
			})
			expect(start.becameActive).toBe(false)
		} finally {
			await manager.dispose()
		}
	})
})

describe("AA-04-03 B6 — platform selection and opt-in conservation", () => {
	it("the Linux mode is NOT reachable without an explicit opt-in (opt-in gate conserved)", async () => {
		// The shared dispatcher gates both experimental modes identically.
		const { getSandboxBackend } = await import("@cline/core")
		expect(await getSandboxBackend("bubblewrap-experimental")).toBeUndefined()
		// A WRONG opt-in mode cannot authorize the other backend either.
		expect(await getSandboxBackend("bubblewrap-experimental", { mode: "seatbelt-experimental" })).toBeUndefined()
		expect(await getSandboxBackend("seatbelt-experimental", { mode: "bubblewrap-experimental" })).toBeUndefined()
	})

	it("darwin selection semantics are unchanged (secure-by-default seatbelt preserved)", () => {
		setPlatform("darwin")
		setOptIn(undefined)
		expect(resolveExperimentalSandboxMode()).toBe("seatbelt-experimental")
		setOptIn("")
		expect(resolveExperimentalSandboxMode()).toBe("seatbelt-experimental")
		setOptIn("seatbelt")
		expect(resolveExperimentalSandboxMode()).toBe("seatbelt-experimental")
		setOptIn("off")
		expect(resolveExperimentalSandboxMode()).toBeUndefined()
	})

	it("a non-linux, non-darwin platform keeps the classic/legacy contract (no new containment claim)", () => {
		setPlatform("win32")
		setOptIn(undefined)
		expect(resolveExperimentalSandboxMode()).toBeUndefined()
		setOptIn("off")
		expect(resolveExperimentalSandboxMode()).toBeUndefined()
		setOptIn("bubblewrap")
		expect(() => resolveExperimentalSandboxMode()).toThrow(InvalidSandboxConfigurationError)
	})
})
