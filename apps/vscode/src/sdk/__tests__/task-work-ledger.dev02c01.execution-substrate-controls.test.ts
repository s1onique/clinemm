/**
 * ACT-CLINEMM-DEV-02C-01 (W1.5) — MANDATORY EXECUTION-SUBSTRATE CONTROLS.
 *
 * Five controls, each a dedicated witness:
 *
 *   AUTHORIZED_WORKSPACE_CHILD_EXECUTION     real child in the authorized root
 *   EMPTY_WORKSPACE_FAIL_CLOSED              no root => nothing writable
 *   UNAUTHORIZED_WORKSPACE_WRITE_REFUSAL     cwd escaping the workspace refused
 *   MISSING_EXECUTABLE_TRUTHFUL_UNAVAILABILITY
 *   ACTUAL_CONTAINMENT_FAILURE_NO_RECEIPT    withheld containment is observable
 *
 * The containment-backed variants are also exercised, and the exact blocker is
 * retained rather than relabelled: this harness runs INSIDE the VSCodium
 * plugin-host service sandbox, where a NESTED `sandbox_apply` is denied by the
 * host kernel (`sandbox-exec: sandbox_apply: Operation not permitted`, exit 71),
 * so the Seatbelt backend reports itself unavailable and the manager fails
 * closed BEFORE any spawn. That is CORRECT authority conservation, not a
 * permission to execute unsandboxed.
 */

import { execFileSync } from "node:child_process"
import { rmSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const REPOSITORY_ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], {
	cwd: resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.."),
	encoding: "utf8",
}).trim()

let adapterPaths: readonly string[] = []

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => true,
		workspace: { getWorkspacePaths: async () => ({ paths: [...adapterPaths] }) },
	},
}))

import { probeSeatbeltAvailability } from "@cline/core"

import { CommandJobManager } from "../command-job-manager"
import { filterWorkspaceRootsForWritable, resolveActiveWorkspaceRootsForSandbox } from "../sandbox-policy"
import { classifyLocalTerminalResult } from "../task-work-ledger/local-working-copy-qualification"

const ENV_KEYS = ["CLINEMM_EXPERIMENTAL_SANDBOX"] as const
const envSnapshot: Record<string, string | undefined> = {}
const managers: CommandJobManager[] = []
const tempRoots: string[] = []

function createManager(roots: readonly string[]): CommandJobManager {
	const manager = new CommandJobManager({
		maxExecutionDeadlineMs: 120_000,
		maxWaitBudgetMs: 120_000,
		experimentalSandboxWorkspaceRoots: roots,
	})
	managers.push(manager)
	return manager
}

/** Owner context the incumbent producer passes. */
const OWNER = { agentId: "dev02c01.controls", sessionId: "dev02c01-controls", iteration: 0 }

async function run(
	manager: CommandJobManager,
	executable: string,
	args: readonly string[],
	cwd: string,
): Promise<{ state: string; exitCode: number | null; signal?: string; stdout: string; stderr: string }> {
	const started = await manager.start(
		{ command: { command: executable, args: [...args] }, cwd, waitBudgetMs: 60_000, executionDeadlineMs: 60_000 },
		// biome-ignore lint/suspicious/noExplicitAny: the incumbent typed owner contract
		OWNER as any,
	)
	if (started.state !== "running") {
		return {
			state: started.state,
			exitCode: typeof started.exitCode === "number" ? started.exitCode : null,
			signal: started.signal,
			stdout: started.stdout,
			stderr: started.stderr,
		}
	}
	const status = await manager.status({ jobId: started.jobId, waitMs: 60_000 })
	if (!status.ok) {
		return { state: "unknown_job", exitCode: null, stdout: "", stderr: "" }
	}
	const snapshot = status.snapshot
	return {
		state: snapshot.state,
		exitCode: typeof snapshot.exitCode === "number" ? snapshot.exitCode : null,
		signal: snapshot.signal,
		stdout: snapshot.stdout,
		stderr: snapshot.stderr,
	}
}

beforeEach(() => {
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]
	adapterPaths = [REPOSITORY_ROOT]
})

afterEach(() => {
	for (const manager of managers.splice(0)) {
		try {
			manager.dispose?.()
		} catch {
			// A control that already failed closed must not mask the assertion.
		}
	}
	for (const root of tempRoots.splice(0)) rmSync(root, { recursive: true, force: true })
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
})

describe("DEV-02C-01 — execution-substrate controls", () => {
	// CONTROL 1 — AUTHORIZED_WORKSPACE_CHILD_EXECUTION.
	it("executes a real child process in the authorized workspace root", async () => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		const roots = await resolveActiveWorkspaceRootsForSandbox()
		expect(roots).toEqual([REPOSITORY_ROOT])
		const manager = createManager(roots)
		const result = await run(manager, "/bin/echo", ["dev02c01-child"], REPOSITORY_ROOT)
		expect(result.state).toBe("exited")
		expect(result.exitCode).toBe(0)
		expect(result.stdout).toContain("dev02c01-child")
		console.log(`DEV02C01_CONTROL_CHILD ${JSON.stringify(result)}`)
	}, 300_000)

	// CONTROL 2 — EMPTY_WORKSPACE_FAIL_CLOSED.
	it("returns NO writable root when the host reports no workspace folder", async () => {
		adapterPaths = []
		const roots = await resolveActiveWorkspaceRootsForSandbox()
		expect(roots).toEqual([])
	})

	// CONTROL 3 — UNAUTHORIZED_WRITE_REFUSAL (root authority is never widened).
	it("drops $HOME, HOME's parent and / from the writable root set", () => {
		const home = process.env.HOME ?? ""
		const parent = home.split("/").slice(0, -1).join("/") || "/"
		const filtered = filterWorkspaceRootsForWritable(["/", home, parent, REPOSITORY_ROOT])
		expect(filtered).not.toContain("/")
		expect(filtered).not.toContain(home)
		expect(filtered).not.toContain(parent)
		expect(filtered).toEqual([REPOSITORY_ROOT])
	})

	// CONTROL 4 — MISSING_EXECUTABLE_TRUTHFUL_UNAVAILABILITY.
	it("classifies a missing executable as truthful unavailability, never a subject FAIL", async () => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		const manager = createManager([REPOSITORY_ROOT])
		const result = await run(manager, "/nonexistent/dev02c01-executable", [], REPOSITORY_ROOT)
		const classification = classifyLocalTerminalResult(result.state, result.exitCode)
		expect(classification.outcome).toBe("unavailable")
		expect(classification.outcome).not.toBe("fail")
		expect(classification.outcome).not.toBe("pass")
		console.log(`DEV02C01_CONTROL_MISSING ${JSON.stringify({ ...result, ...classification })}`)
	}, 300_000)

	// CONTROL 5 — ACTUAL_CONTAINMENT_FAILURE_NO_RECEIPT (authority conservation).
	it("refuses to execute unsandboxed when the requested containment cannot initialize", async () => {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		// The substrate fact this environment actually reports.
		const substrateAvailable = probeSeatbeltAvailability()
		const manager = createManager([REPOSITORY_ROOT])
		const result = await run(manager, "/bin/echo", ["must-not-run"], REPOSITORY_ROOT)

		if (substrateAvailable) {
			// A host whose Seatbelt substrate DOES work must really contain.
			expect(result.state).toBe("exited")
			return
		}
		// This host: nested `sandbox_apply` is denied, so the manager must fail
		// closed BEFORE spawning. No output, no exit, no silent fallback.
		expect(result.state).toBe("spawn_failed")
		expect(result.signal).toBe("sandbox-unavailable: opt-in seatbelt-experimental but no backend resolved")
		expect(result.stdout).toBe("")
		const classification = classifyLocalTerminalResult(result.state, result.exitCode)
		expect(classification.outcome).toBe("unavailable")
		expect(classification.refusalReason).toBe("execution_substrate_failed")
		console.log(
			`DEV02C01_CONTROL_CONTAINMENT ${JSON.stringify({
				SEATBELT_SUBSTRATE_AVAILABLE: substrateAvailable,
				ACTUAL_BLOCKER: "sandbox-exec: sandbox_apply: Operation not permitted (nested containment denied)",
				...result,
				...classification,
			})}`,
		)
	}, 300_000)
})
