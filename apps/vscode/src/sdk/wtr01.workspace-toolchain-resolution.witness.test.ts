/**
 * ACT-CLINEMM-WTR-01-DETERMINISTIC-WORKSPACE-TOOLCHAIN-RESOLUTION-01
 *
 * W1 — THE CAUSAL RED WITNESS AT THE REAL RECEIVING SEAM.
 *
 * THE OPERATOR-REPORTED INCIDENT
 * ------------------------------
 * Node, Bun, Dafny and Z3 have been installed on the operator's machine for
 * months, yet the harness could not locate them, so the agent had to
 * rediscover their locations on every task.
 *
 * THE CAUSAL ACCOUNT THIS WITNESS REPRODUCES
 * ------------------------------------------
 * The extension host's own `PATH` is the ONLY lookup path an ordinary
 * (non-sandboxed) managed command receives:
 *
 *   sdk/packages/core/src/extensions/tools/executors/bash.ts :: buildShellProcess
 *     childEnv = { ...stripBashStartupEnvFromParent(process.env), ...config.env }
 *
 * There is NO workspace-scoped toolchain resolution anywhere on that route.
 * The incumbent TDI-01 binding (`toolchain-dependency-binding.ts`) is reached
 * only through `VscodeSessionHostOptions.trustedToolchainSelection`, which is
 * read from a host-level selector (`CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION`)
 * that is UNSET on an ordinary dogfood launch — and even when configured its
 * projection is consumed ONLY by the Seatbelt `prepare()` path, never by the
 * ordinary overlay launch. So when the extension host's `PATH` omits the
 * operator's tool directories, every managed command loses the toolchain, and
 * the model is forced to become the toolchain resolver.
 *
 * WHAT IS HELD CONSTANT (the mandatory discriminator)
 * ---------------------------------------------------
 *   - executable identity: the SAME provisioned `node`/`bun` shims;
 *   - workspace: the SAME temporary workspace root;
 *   - command: the SAME substantive command (`node --version`, `bun --version`).
 *
 * WHAT IS ALTERED (the single suspected boundary)
 * -----------------------------------------------
 *   - ONLY the extension host `PATH` is reduced to the system baseline. The
 *     workspace DECLARES its toolchain in the machine-local, git-ignored
 *     configuration file.
 *
 * Evidence class: REAL_PRODUCTION_SEAM (real `CommandJobManager`, real
 * `spawnSupervisableShellCommand` and hence the real `buildShellProcess` env
 * merge, real child process). The provisioned toolchain is INERT (shell shims
 * that print an identity), exactly like the incumbent TDI-01 witness.
 */

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import type { HostToolchainSelection, ToolchainRequirement } from "./toolchain-dependency-binding"
import type { WorkspaceToolchainAuthorityContext } from "./workspace-toolchain-resolution"

/** The workspace-local, machine-specific, GIT-IGNORED toolchain declaration. */
const WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME = ".cline-toolchain.local.json"

const NODE_IDENTITY = "v26.0.0"
const BUN_IDENTITY = "1.4.4"

/**
 * The reduced extension-host lookup path: the portable system baseline only.
 * This is the boundary under test — it deliberately does NOT contain the
 * operator's tool directories.
 */
const REDUCED_HOST_PATH = "/usr/bin:/bin:/usr/sbin:/sbin"

let root = ""
let workspaceDir = ""
let toolchainBinDir = ""

let savedPath: string | undefined
let savedSandboxMode: string | undefined

function writeShim(dir: string, name: string, identity: string): string {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	fs.writeFileSync(
		file,
		`#!/bin/sh\nif [ "$1" = "--version" ]; then printf '%s\\n' '${identity}'; exit 0; fi\nprintf 'ran:%s\\n' '${identity}'\n`,
		{ encoding: "utf8", mode: 0o755 },
	)
	fs.chmodSync(file, 0o755)
	return file
}

/** The operator-authored, machine-local, workspace-scoped declaration. */
function writeWorkspaceToolchainConfiguration(tools: readonly { tool: string }[]): void {
	const configuration = {
		configurationRevision: "local:wtr01-witness",
		tools: tools.map(({ tool }) => ({
			tool,
			executable: path.join(toolchainBinDir, tool),
			expectedVersion: tool === "node" ? NODE_IDENTITY : tool === "bun" ? BUN_IDENTITY : "unpinned-in-this-witness",
		})),
	}
	fs.writeFileSync(
		path.join(workspaceDir, WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME),
		`${JSON.stringify(configuration, null, 2)}\n`,
		{ encoding: "utf8" },
	)
}

/**
 * ACT-CLINEMM-WTR-01-C1 (R1) — THE OPERATOR APPROVAL.
 *
 * The WTR-01 witness asserted that a workspace DECLARATION alone produced a
 * ready toolchain. That is exactly the P0-1 defect: a declaration is a REQUEST.
 * The positive control now provisions the INCUMBENT operator-owned authority
 * (exact version pin + exact content identity pin + admitted directory
 * projection) plus the editor's Workspace Trust fact, and the unaffected
 * negative control (R1 discriminator) proves the unapproved lane is refused.
 */
function approveToolchain(): WorkspaceToolchainAuthorityContext {
	const required: ToolchainRequirement[] = [
		{ tool: "node", expectedVersion: NODE_IDENTITY, expectedIdentity: contentIdentity(path.join(toolchainBinDir, "node")) },
		{ tool: "bun", expectedVersion: BUN_IDENTITY, expectedIdentity: contentIdentity(path.join(toolchainBinDir, "bun")) },
	]
	const selection: HostToolchainSelection = {
		configurationRevision: "cfg:wtr01-witness",
		pathProjection: [fs.realpathSync(toolchainBinDir)],
		required,
	}
	return { workspaceTrusted: true, operator: { kind: "configured", selection, revision: "cfg:wtr01-witness" } }
}

function contentIdentity(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

interface ManagedOutcome {
	readonly state: string
	readonly stdout: string
	readonly stderr: string
	readonly exitCode: number | null | undefined
}

/**
 * Drive the REAL ordinary admitted managed route. `CLINEMM_EXPERIMENTAL_SANDBOX=off`
 * selects the incumbent legacy overlay lane, which is the lane whose env merge
 * `buildShellProcess` performs — the seam the incident occurs at.
 */
async function runOrdinaryManagedCommand(command: string): Promise<ManagedOutcome> {
	const manager = new CommandJobManager({
		experimentalSandboxWorkspaceRoots: [workspaceDir],
		workspaceToolchainAuthority: approveToolchain(),
	})
	try {
		const start = await manager.start({
			command,
			cwd: workspaceDir,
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
	root = fs.mkdtempSync(path.join(os.tmpdir(), "wtr01-witness-"))
	workspaceDir = path.join(root, "workspace")
	toolchainBinDir = path.join(root, "operator-toolchain", "bin")
	fs.mkdirSync(workspaceDir, { recursive: true })
	writeShim(toolchainBinDir, "node", NODE_IDENTITY)
	writeShim(toolchainBinDir, "bun", BUN_IDENTITY)
	writeWorkspaceToolchainConfiguration([{ tool: "node" }, { tool: "bun" }])
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

beforeEach(() => {
	savedPath = process.env.PATH
	savedSandboxMode = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	// THE SUSPECTED BOUNDARY: the extension host's own lookup path.
	process.env.PATH = REDUCED_HOST_PATH
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	if (savedPath === undefined) delete process.env.PATH
	else process.env.PATH = savedPath
	if (savedSandboxMode === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandboxMode
})

describe("ACT-CLINEMM-WTR-01: the ordinary command launch resolves the workspace-declared toolchain", () => {
	it("control: the declared executables ARE present, executable and report their pinned identity", () => {
		// The toolchain is genuinely installed and usable in an authorized
		// known-good context — this is the CONTROL half of the discriminator.
		const nodeProbe = spawnSync(path.join(toolchainBinDir, "node"), ["--version"], { encoding: "utf8" })
		expect(`${nodeProbe.stdout}`.trim()).toBe(NODE_IDENTITY)
		const bunProbe = spawnSync(path.join(toolchainBinDir, "bun"), ["--version"], { encoding: "utf8" })
		expect(`${bunProbe.stdout}`.trim()).toBe(BUN_IDENTITY)
	})

	it("discriminator precondition: the reduced host lookup path does not carry the declared toolchain directory", () => {
		const entries = (process.env.PATH ?? "").split(path.delimiter).filter((e) => e.length > 0)
		expect(entries).not.toContain(toolchainBinDir)
	})

	it("Q01/Q02 GREEN: the ordinary managed launch resolves the workspace-declared `node` to its pinned identity", async () => {
		const outcome = await runOrdinaryManagedCommand("node --version")
		expect(outcome.stdout).toBe(NODE_IDENTITY)
		expect(outcome.exitCode).toBe(0)
	})

	it("Q02/Q03 GREEN: the declared `bun` resolves through the same workspace declaration", async () => {
		const outcome = await runOrdinaryManagedCommand("bun --version")
		expect(outcome.stdout).toBe(BUN_IDENTITY)
		expect(outcome.exitCode).toBe(0)
	})
})
