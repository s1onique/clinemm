/**
 * ACT-CLINEMM-WTR-01-C1 — W3 MATCHED LATENCY CAMPAIGN, SUBJECT B (BASELINE).
 *
 * SUBJECT B = the C1 entry commit b98b06a2ce0ffe2a3f99d3aebde579028739fa73 (the
 * WTR-01 source as delivered). This file is COPIED into an isolated detached
 * worktree of that commit and run there. It uses INERT shell shims only; the
 * defective declaration-as-authority selection is never activated in the
 * operator's dogfood environment.
 *
 * The corrected twin (wtr01c1.w3.corrected.measure.test.ts) is structurally
 * matched: same fixture shape, same commands, same sample counts, same
 * measurement boundaries, same monotonic timer (performance.now).
 */

import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { performance } from "node:perf_hooks"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import {
	resetWorkspaceToolchainDiagnostics,
	resetWorkspaceToolchainSnapshots,
	resolveWorkspaceToolchain,
	WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME,
	workspaceToolchainDiagnostics,
} from "./workspace-toolchain-resolution"

const NODE_IDENTITY = "v26.0.0-BASELINE-FIXTURE"
const BUN_IDENTITY = "1.4.4-BASELINE-FIXTURE"
const COLD_SAMPLES = 5
const WARM_SAMPLES = 20
const DELAY_SECONDS = 0.4

const OUT = process.env.WTR01C1_W3_OUT ?? "/tmp/wtr01c1-w3-baseline-b.json"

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

function declare(
	workspace: string,
	tools: readonly { tool: string; executable: string; expectedVersion: string }[],
): void {
	fs.mkdirSync(workspace, { recursive: true })
	fs.writeFileSync(
		path.join(workspace, WORKSPACE_TOOLCHAIN_CONFIGURATION_FILENAME),
		`${JSON.stringify({ configurationRevision: "local:w3b", tools }, null, 2)}\n`,
		{ encoding: "utf8" },
	)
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

async function runManaged(workspace: string, command: string, budgetMs: number): Promise<number | undefined> {
	const manager = new CommandJobManager({ experimentalSandboxWorkspaceRoots: [workspace] })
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
	root = fs.mkdtempSync(path.join(os.tmpdir(), "wtr01c1-w3b-"))
	binDir = path.join(root, "operator-toolchain", "bin")
	writeShim(binDir, "node", NODE_IDENTITY)
	writeShim(binDir, "bun", BUN_IDENTITY)
})

afterAll(() => {
	fs.rmSync(root, { recursive: true, force: true })
})

describe("ACT-CLINEMM-WTR-01-C1 W3 baseline B", () => {
	it("measures cold resolution, warm repeats, warm real managed launch, cardinality and event-loop progress", async () => {
		savedPath = process.env.PATH
		savedSandboxMode = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		process.env.PATH = "/usr/bin:/bin"
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"

		const samples: Samples = {
			subject: "B:b98b06a2ce0ffe2a3f99d3aebde579028739fa73",
			coldResolveMs: [],
			coldCardinality: [],
			warmResolveMs: [],
			warmResolveCardinality: { resolutions: 0, versionProbes: 0 },
			warmLaunchMs: [],
			warmLaunchOutcomes: { ok: 0, failed: 0 },
			warmLaunchCardinality: { resolutions: 0, versionProbes: 0 },
			eventLoop: { delaySeconds: DELAY_SECONDS, ticksDuringResolve: 0 },
			notes: [
				"subject B is the C1 entry commit (WTR-01 as delivered)",
				"fixtures are inert shell shims; identities are synthetic",
				"timer: performance.now (monotonic)",
				"cold = a fresh canonical workspace root per sample (snapshot store is per canonical root)",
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
			const resolution = resolveWorkspaceToolchain(ws)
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
		expect(resolveWorkspaceToolchain(warm).kind).toBe("ready")
		const warmBefore = cardinality()
		for (let i = 0; i < WARM_SAMPLES; i += 1) {
			const t0 = performance.now()
			const resolution = resolveWorkspaceToolchain(warm)
			samples.warmResolveMs.push(performance.now() - t0)
			expect(resolution.kind).toBe("ready")
		}
		samples.warmResolveCardinality = delta(warmBefore, cardinality())

		// 3. WARM REAL MANAGED LAUNCH.
		const launchBefore = cardinality()
		for (let i = 0; i < WARM_SAMPLES; i += 1) {
			const t0 = performance.now()
			const exitCode = await runManaged(warm, "node --version", 30_000)
			samples.warmLaunchMs.push(performance.now() - t0)
			if (exitCode === 0) samples.warmLaunchOutcomes.ok += 1
			else samples.warmLaunchOutcomes.failed += 1
		}
		samples.warmLaunchCardinality = delta(launchBefore, cardinality())

		// 4. EVENT LOOP under a bounded delayed probe.
		const slowBin = path.join(root, "slow-toolchain", "bin")
		const slowNode = writeShim(slowBin, "node", NODE_IDENTITY, DELAY_SECONDS)
		const slowWs = path.join(root, "slow")
		declare(slowWs, [{ tool: "node", executable: slowNode, expectedVersion: NODE_IDENTITY }])
		resetWorkspaceToolchainSnapshots()
		let ticks = 0
		const interval = setInterval(() => {
			ticks += 1
		}, 20)
		resolveWorkspaceToolchain(slowWs)
		clearInterval(interval)
		samples.eventLoop.ticksDuringResolve = ticks

		fs.writeFileSync(OUT, `${JSON.stringify(samples, null, 2)}\n`, { encoding: "utf8" })

		// 5. Emit the raw samples to stdout too, so the run itself carries them.
		console.log(`W3_SUBJECT_B_RAW ${JSON.stringify(samples)}`)
	})
})

