/**
 * ACT-CLINEMM-WTR-01-C1 — W3 MATCHED LATENCY CAMPAIGN, SUBJECT C (CORRECTED).
 *
 * Structurally MATCHED to the baseline twin (w3/baseline.measure.test.ts, run
 * in an isolated detached worktree at the C1 entry commit b98b06a2c): same
 * fixture shape, same commands, same sample counts (5 cold / 20 warm), same
 * measurement boundaries, same monotonic timer (performance.now), same reduced
 * PATH and sandbox lane.
 *
 * The one intended difference is the CORRECTED CONTRACT under measurement:
 *   - the resolver is ASYNC and single-flight,
 *   - a workspace DECLARATION is a REQUEST, so an operator authority context
 *     pins each tool's exact version + exact content identity and admits the
 *     canonical executable directory,
 *   - the projection is the confined exact-identity facade.
 *
 * Fixtures are INERT shell shims; their identity strings are synthetic and are
 * never presented as installed-tool execution.
 */

import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { performance } from "node:perf_hooks"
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

const NODE_IDENTITY = "v26.0.0-CORRECTED-FIXTURE"
const BUN_IDENTITY = "1.4.4-CORRECTED-FIXTURE"
const COLD_SAMPLES = 5
const WARM_SAMPLES = 20
const DELAY_SECONDS = 0.4

const OUT = process.env.WTR01C1_W3_OUT ?? "/tmp/wtr01c1-w3-corrected-c.json"

let root = ""
let binDir = ""
let savedPath: string | undefined
let savedSandboxMode: string | undefined

interface Cardinality {
	resolutions: number
	versionProbes: number
}

interface Samples {
	subject: string
	coldResolveMs: number[]
	coldCardinality: Cardinality[]
	warmResolveMs: number[]
	warmResolveCardinality: Cardinality
	warmLaunchMs: number[]
	warmLaunchOutcomes: { ok: number; failed: number }
	warmLaunchCardinality: Cardinality
	eventLoop: { delaySeconds: number; ticksDuringResolve: number }
	notes: string[]
}

function writeShim(dir: string, name: string, identity: string, delaySeconds = 0): string {
	fs.mkdirSync(dir, { recursive: true })
	const file = path.join(dir, name)
	const sleep = delaySeconds > 0 ? `sleep ${delaySeconds}\n` : ""
	fs.writeFileSync(
		file,
		`#!/bin/sh\nif [ "$1" = "--version" ]; then\n${sleep}printf '%s\\n' '${identity}'\nexit 0\nfi\nexit 0\n`,
		{ encoding: "utf8" },
	)
	fs.chmodSync(file, 0o755)
	return file
}

function declare(workspace: string, tools: readonly { tool: string; executable: string; expectedVersion: string }[]): void {
	fs.mkdirSync(workspace, { recursive: true })
	fs.writeFileSync(
		path.join(workspace, WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME),
		`${JSON.stringify({ configurationRevision: "local:w3c", tools }, null, 2)}\n`,
		{ encoding: "utf8" },
	)
}

function identity(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

function approve(
	executables: readonly { tool: string; executable: string; expectedVersion: string }[],
): WorkspaceToolchainAuthorityContext {
	const required: ToolchainRequirement[] = executables.map((entry) => ({
		tool: entry.tool,
		expectedVersion: entry.expectedVersion,
		expectedIdentity: identity(entry.executable),
	}))
	const selection: HostToolchainSelection = {
		configurationRevision: "cfg:w3c",
		pathProjection: [...new Set(executables.map((entry) => path.dirname(fs.realpathSync(entry.executable))))],
		required,
	}
	return { workspaceTrusted: true, operator: { kind: "configured", selection, revision: "cfg:w3c" } }
}

function declaration(): { tool: string; executable: string; expectedVersion: string }[] {
	return [
		{ tool: "node", executable: path.join(binDir, "node"), expectedVersion: NODE_IDENTITY },
		{ tool: "bun", executable: path.join(binDir, "bun"), expectedVersion: BUN_IDENTITY },
	]
}

function cardinality(): Cardinality {
	const d = workspaceToolchainDiagnostics()
	return { resolutions: d.resolutions, versionProbes: d.versionProbes }
}

function delta(before: Cardinality, after: Cardinality): Cardinality {
	return {
		resolutions: after.resolutions - before.resolutions,
		versionProbes: after.versionProbes - before.versionProbes,
	}
}

async function runManaged(
	workspace: string,
	authority: WorkspaceToolchainAuthorityContext,
	command: string,
	budgetMs: number,
): Promise<number | undefined> {
	const manager = new CommandJobManager({
		experimentalSandboxWorkspaceRoots: [workspace],
		workspaceToolchainAuthority: authority,
	})
	try {
		const start = await manager.start({
			command,
			cwd: workspace,
			waitBudgetMs: budgetMs,
			executionDeadlineMs: budgetMs,
		})
		return start.exitCode
	} finally {
		await manager.dispose()
	}
}

beforeAll(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "wtr01c1-w3c-"))
	binDir = path.join(root, "operator-toolchain", "bin")
	writeShim(binDir, "node", NODE_IDENTITY)
	writeShim(binDir, "bun", BUN_IDENTITY)
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

beforeEach(() => {
	savedPath = process.env.PATH
	savedSandboxMode = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
})

afterEach(() => {
	if (savedPath === undefined) delete process.env.PATH
	else process.env.PATH = savedPath
	if (savedSandboxMode === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = savedSandboxMode
})

describe("ACT-CLINEMM-WTR-01-C1 W3 corrected C", () => {
	it("measures cold resolution, warm repeats, warm real managed launch, cardinality and event-loop progress", async () => {
		process.env.PATH = "/usr/bin:/bin"
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		const authority = approve(declaration())

		const samples: Samples = {
			subject: "C:corrected working tree on b98b06a2c",
			coldResolveMs: [],
			coldCardinality: [],
			warmResolveMs: [],
			warmResolveCardinality: { resolutions: 0, versionProbes: 0 },
			warmLaunchMs: [],
			warmLaunchOutcomes: { ok: 0, failed: 0 },
			warmLaunchCardinality: { resolutions: 0, versionProbes: 0 },
			eventLoop: { delaySeconds: DELAY_SECONDS, ticksDuringResolve: 0 },
			notes: [
				"subject C is the corrected working tree (async single-flight resolver + operator authority + exact-identity facade)",
				"fixtures are inert shell shims; identities are synthetic",
				"timer: performance.now (monotonic)",
				"cold = a fresh canonical workspace root per sample (snapshot store is per canonical root)",
				"matched to subject B: same shim shape, same commands, same n=5/n=20, same boundaries, same reduced PATH",
			],
		}

		// 1. COLD: one fresh workspace root per sample.
		for (let i = 0; i < COLD_SAMPLES; i += 1) {
			const ws = path.join(root, `cold-${i}`)
			declare(ws, declaration())
			resetWorkspaceToolchainSnapshots()
			resetWorkspaceToolchainDiagnostics()
			const before = cardinality()
			const t0 = performance.now()
			const resolution = await resolveWorkspaceToolchain(ws, { authority })
			const elapsed = performance.now() - t0
			samples.coldResolveMs.push(elapsed)
			samples.coldCardinality.push(delta(before, cardinality()))
			expect(resolution.kind).toBe("ready")
		}

		// 2. WARM resolver repeats on one warm workspace.
		const warm = path.join(root, "warm")
		declare(warm, declaration())
		resetWorkspaceToolchainSnapshots()
		resetWorkspaceToolchainDiagnostics()
		expect((await resolveWorkspaceToolchain(warm, { authority })).kind).toBe("ready")
		const warmBefore = cardinality()
		for (let i = 0; i < WARM_SAMPLES; i += 1) {
			const t0 = performance.now()
			const resolution = await resolveWorkspaceToolchain(warm, { authority })
			samples.warmResolveMs.push(performance.now() - t0)
			expect(resolution.kind).toBe("ready")
		}
		samples.warmResolveCardinality = delta(warmBefore, cardinality())

		// 3. WARM REAL MANAGED LAUNCH.
		const launchBefore = cardinality()
		for (let i = 0; i < WARM_SAMPLES; i += 1) {
			const t0 = performance.now()
			const exitCode = await runManaged(warm, authority, "node --version", 30_000)
			samples.warmLaunchMs.push(performance.now() - t0)
			if (exitCode === 0) samples.warmLaunchOutcomes.ok += 1
			else samples.warmLaunchOutcomes.failed += 1
		}
		samples.warmLaunchCardinality = delta(launchBefore, cardinality())

		// 4. EVENT LOOP under the SAME bounded delayed probe.
		const slowBin = path.join(root, "slow-toolchain", "bin")
		const slowNode = writeShim(slowBin, "node", NODE_IDENTITY, DELAY_SECONDS)
		const slowWs = path.join(root, "slow")
		const slowDeclaration = [{ tool: "node", executable: slowNode, expectedVersion: NODE_IDENTITY }]
		declare(slowWs, slowDeclaration)
		const slowAuthority = approve(slowDeclaration)
		resetWorkspaceToolchainSnapshots()
		let ticks = 0
		const interval = setInterval(() => {
			ticks += 1
		}, 20)
		await resolveWorkspaceToolchain(slowWs, { authority: slowAuthority })
		clearInterval(interval)
		samples.eventLoop.ticksDuringResolve = ticks

		fs.writeFileSync(OUT, `${JSON.stringify(samples, null, 2)}\n`, { encoding: "utf8" })
		console.log(`W3_SUBJECT_C_RAW ${JSON.stringify(samples)}`)
	})
})
