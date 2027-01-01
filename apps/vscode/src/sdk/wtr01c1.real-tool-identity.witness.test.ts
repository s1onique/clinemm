/**
 * ACT-CLINEMM-WTR-01-C1 — W2: REAL INSTALLED TOOL IDENTITIES AT THE RECEIVING SEAM.
 *
 * DISTINCT FROM THE FIXTURE WITNESSES. Every executable named here is an
 * actually-installed binary at a location recovered from tracked repository
 * evidence — the repository toolchain pins (.tool-versions / package.json
 * engines / .nvmrc) and the incumbent gate's own receipts
 * (tools/formal-verification/verification/tdi01.c3-w6-native-route-evidence.md,
 * tools/formal-verification/flake.nix). Nothing here is installed, upgraded or
 * guessed, no disk sweep is performed, and no ambient PATH is modified.
 *
 * The point of this witness is the RECEIVING SEAM: each real executable is
 * declared by a workspace configuration file, approved by an operator authority
 * context pinning its exact version AND exact content identity, and then
 * actually launched through CommandJobManager — the same managed command
 * lifecycle an ordinary command uses.
 *
 * Dafny's solver is NOT assumed. The selected Dafny distribution is
 * /nix/store/...-Dafny-4.11.0 and carries no bundled z3 directory, so the
 * effective solver is read out of Boogie's own trace, separately from the
 * verifier exit status.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import type { HostToolchainSelection, ToolchainRequirement } from "./toolchain-dependency-binding"
import {
	resetWorkspaceToolchainSnapshots,
	WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME,
	type WorkspaceToolchainAuthorityContext,
} from "./workspace-toolchain-resolution"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(HERE, "../../../..")

/** Observed installed identities (provenance in the file header). */
const INSTALLED = {
	node: { path: "/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node", version: "v22.22.3" },
	bun: { path: path.join(REPO_ROOT, "node_modules/.bin/bun"), version: "1.4.4" },
	dafny: { path: "/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny", version: "4.11.0" },
	z3: { path: "/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3", version: "Z3 version 4.16.0 - 64 bit" },
} as const

const TOOL_NAMES = ["node", "bun", "dafny", "z3"] as const

/** A small EXISTING legitimate model, verified as delivered. */
const MODEL = path.join(REPO_ROOT, "tools/formal-verification/verification/mcp-static-connection-routing.dfy")

let root = ""
let workspaceDir = ""
let savedSandboxMode: string | undefined

function contentIdentity(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

/**
 * The operator approval for the INSTALLED toolchain: exact canonical
 * executable, exact version pin and exact content identity pin for each tool.
 */
function approveInstalledToolchain(): WorkspaceToolchainAuthorityContext {
	const required: ToolchainRequirement[] = TOOL_NAMES.map((tool) => ({
		tool,
		expectedVersion: INSTALLED[tool].version,
		expectedIdentity: contentIdentity(INSTALLED[tool].path),
	}))
	const selection: HostToolchainSelection = {
		configurationRevision: "cfg:w2-installed-toolchain",
		// The operator admits the CANONICAL directory of each validated
		// executable. A nix store path may be a symlink chain (node declares
		// ./bin/node which resolves into a different store directory), so the
		// admitted directory is the directory of the RESOLVED executable, not
		// the realpath of the declared directory.
		pathProjection: [...new Set(TOOL_NAMES.map((tool) => path.dirname(fs.realpathSync(INSTALLED[tool].path))))],
		required,
	}
	return { workspaceTrusted: true, operator: { kind: "configured", selection, revision: "cfg:w2-installed-toolchain" } }
}

function declareInstalledToolchain(): void {
	fs.writeFileSync(
		path.join(workspaceDir, WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME),
		`${JSON.stringify(
			{
				configurationRevision: "local:w2-installed-toolchain",
				tools: TOOL_NAMES.map((tool) => ({
					tool,
					executable: INSTALLED[tool].path,
					expectedVersion: INSTALLED[tool].version,
				})),
			},
			null,
			2,
		)}\n`,
		{ encoding: "utf8" },
	)
}

interface ManagedOutcome {
	readonly state: string
	readonly stdout: string
	readonly stderr: string
	readonly exitCode: number | null | undefined
	readonly signal: string | undefined
}

async function runManaged(command: string, budgetMs: number): Promise<ManagedOutcome> {
	const manager = new CommandJobManager({
		experimentalSandboxWorkspaceRoots: [workspaceDir],
		workspaceToolchainAuthority: approveInstalledToolchain(),
	})
	try {
		const start = await manager.start({
			command,
			cwd: workspaceDir,
			waitBudgetMs: budgetMs,
			executionDeadlineMs: budgetMs,
		})
		return {
			state: start.state,
			stdout: `${start.stdout ?? ""}`.trim(),
			stderr: `${start.stderr ?? ""}`.trim(),
			exitCode: start.exitCode,
			signal: start.signal,
		}
	} finally {
		await manager.dispose()
	}
}

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "wtr01c1-w2-"))
	workspaceDir = path.join(root, "workspace")
	fs.mkdirSync(workspaceDir, { recursive: true })
	declareInstalledToolchain()
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

beforeEach(() => {
	savedSandboxMode = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	// The installed toolchain lives outside the temporary workspace root. This
	// selects the incumbent legacy overlay lane — the ordinary admitted managed
	// route whose env merge the receiving seam performs. The authority contract
	// is unchanged.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	resetWorkspaceToolchainSnapshots()
})

afterEach(() => {
	if (savedSandboxMode === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandboxMode
})

describe("ACT-CLINEMM-WTR-01-C1 W2: installed toolchain identity is real and reaches the real launch", () => {
	it("precondition: all four installed executables and the model are present and executable", () => {
		for (const tool of TOOL_NAMES) {
			expect(fs.existsSync(INSTALLED[tool].path), `${tool} absent at ${INSTALLED[tool].path}`).toBe(true)
			expect(fs.statSync(INSTALLED[tool].path).mode & 0o111).not.toBe(0)
		}
		expect(fs.existsSync(MODEL)).toBe(true)
	})

	it("real installed NODE launches through the managed receiving seam and reports its own version", async () => {
		const outcome = await runManaged("node --version", 60_000)
		expect(outcome.exitCode, JSON.stringify(outcome)).toBe(0)
		expect(outcome.stdout).toBe(INSTALLED.node.version)
	})

	it("real installed BUN launches through the managed receiving seam and reports its own version", async () => {
		const outcome = await runManaged("bun --version", 60_000)
		expect(outcome.exitCode, outcome.stderr).toBe(0)
		expect(outcome.stdout).toBe(INSTALLED.bun.version)
	})

	it("real installed Z3 launches through the managed receiving seam and reports its own version", async () => {
		const outcome = await runManaged("z3 --version", 60_000)
		expect(outcome.exitCode, outcome.stderr).toBe(0)
		expect(outcome.stdout).toBe(INSTALLED.z3.version)
	})

	it("real installed DAFNY launches through the managed receiving seam and reports its own version", async () => {
		const outcome = await runManaged("dafny --version", 120_000)
		expect(outcome.exitCode, outcome.stderr).toBe(0)
		expect(outcome.stdout).toBe(INSTALLED.dafny.version)
	})

	it("a real Dafny verification runs through the managed launch and the DELEGATED SOLVER is read from Boogie's trace, not inferred from the exit status", async () => {
		const outcome = await runManaged(`dafny verify --boogie /trace ${MODEL}`, 300_000)
		expect(outcome.exitCode, outcome.stderr).toBe(0)
		// The verifier outcome.
		expect(outcome.stdout).toContain("5 verified, 0 errors")
		// The SOLVER identity, observed independently of that outcome.
		expect(outcome.stdout).toContain(`Using prover: ${INSTALLED.z3.path}`)
		expect(outcome.stdout).not.toContain("Using prover: z3")
	})
})
