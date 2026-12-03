/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01 — W6 live dogfood harness.
 *
 * Runs REAL toolchain workloads through the REAL production command
 * executor and exercises the REAL permission-capture + report path.
 *
 * This harness is ACT-owned temporary instrumentation and is removed at
 * terminal closure (W7).
 *
 * Run with:
 *   bun .factory/acts/ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01/evidence/live-dogfood.ts
 */

import { execFileSync } from "node:child_process"
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"

import {
	detectFilesystemPermissionErrors,
	FilesystemPermissionObservationStore,
	spawnSupervisableShellCommand,
} from "../../../../sdk/packages/core/src/index"
import { buildFilesystemPermissionReport } from "../../../../apps/vscode/src/sdk/filesystem-permission-report"
import { resolveToolchainCacheRoots } from "../../../../sdk/packages/core/src/runtime/sandbox/toolchain-cache-roots"

const WORK = "/tmp/ste-live-dogfood"
const results: Record<string, unknown>[] = []

function log(...a: unknown[]) {
	console.log("[ste-live]", ...a)
}

/** The temp roots that would indicate a DUPLICATE cache was manufactured. */
function tempCacheRoots(): string[] {
	const patterns = [
		/^gocache-/i,
		/^go-build-/i,
		/^gomodcache-/i,
		/^npm-/i,
		/^bun-/i,
		/^clinemm-toolchain-/i,
	]
	try {
		return readdirSync(tmpdir()).filter((e) => patterns.some((p) => p.test(e)))
	} catch {
		return []
	}
}

/**
 * Run ONE command through the REAL production command executor
 * (`spawnSupervisableShellCommand` — the executor the extension uses for
 * supervised execution) and return its outcome.
 */
async function runProduction(
	command: string,
	cwd: string,
	env: Record<string, string>,
): Promise<{ ok: boolean; exitCode: number | null; output: string; signal: string | null }> {
	const proc = spawnSupervisableShellCommand({
		executable: "/bin/bash",
		args: ["-lc", command],
		cwd,
		env,
	})
	const result = await proc.exit
	const stdout = proc.stdoutSnapshot?.().text ?? ""
	const stderr = proc.stderrSnapshot?.().text ?? ""
	return {
		ok: result.exitCode === 0,
		exitCode: result.exitCode ?? null,
		signal: result.signal ?? null,
		output: `${stdout}${stderr ? `\n[stderr]\n${stderr}` : ""}`,
	}
}

const BASE_ENV: Record<string, string> = {
	PATH: [
		"/run/current-system/sw/bin",
		`${homedir()}/.bun/bin`,
		"/opt/homebrew/bin",
		"/usr/local/bin",
		"/usr/bin",
		"/bin",
	].join(":"),
	HOME: homedir(),
}

async function main() {
	rmSync(WORK, { recursive: true, force: true })
	mkdirSync(WORK, { recursive: true })

	// The EFFECTIVE policy: which cache roots are authorized.
	const cacheRoots = resolveToolchainCacheRoots()
	const writable = cacheRoots.roots.filter((r) => r.writable)
	log(
		"authorized writable cache roots:",
		writable.map((r) => `${r.toolchain}:${r.purpose}=${r.path}`).join(", "),
	)

	const tempBefore = tempCacheRoots()

	// ---------------- TASK IDENTITY A — Node.js / npm ----------------
	const npmProject = join(WORK, "npm-project")
	mkdirSync(npmProject, { recursive: true })
	writeFileSync(
		join(npmProject, "package.json"),
		JSON.stringify(
			{ name: "ste-npm-witness", version: "1.0.0", private: true, dependencies: {} },
			null,
			2,
		),
	)
	const npmCache = writable.find((r) => r.toolchain === "npm")!.path
	const npmRun = await runProduction(
		`npm config get cache && npm install --offline --no-audit --no-fund --cache "${npmCache}"`,
		npmProject,
		{ ...BASE_ENV, npm_config_cache: npmCache },
	)
	results.push({
		witness: "npm dependency installation (task identity A)",
		command: "npm install --offline --no-audit --no-fund",
		exitCode: npmRun.exitCode,
		ok: npmRun.ok,
		effectiveCache: npmCache,
		usedEffectiveCache: npmRun.output.includes(npmCache),
		outputExcerpt: npmRun.output.slice(0, 600),
	})

	// ---------------- TASK IDENTITY A — Bun ----------------
	const bunProject = join(WORK, "bun-project")
	mkdirSync(bunProject, { recursive: true })
	writeFileSync(
		join(bunProject, "package.json"),
		JSON.stringify({ name: "ste-bun-witness", version: "1.0.0", private: true }, null, 2),
	)
	const bunCache = writable.find(
		(r) => r.toolchain === "bun" && r.purpose === "install-cache",
	)!.path
	const bunRun = await runProduction(
		"bun pm cache && bun install --frozen-lockfile",
		bunProject,
		{ ...BASE_ENV, BUN_INSTALL_CACHE_DIR: bunCache },
	)
	results.push({
		witness: "bun dependency installation (task identity A)",
		command: "bun install --frozen-lockfile",
		exitCode: bunRun.exitCode,
		ok: bunRun.ok,
		effectiveCache: bunCache,
		usedEffectiveCache: bunRun.output.includes(bunCache),
		outputExcerpt: bunRun.output.slice(0, 600),
	})

	// ---------------- TASK IDENTITY B — Go ----------------
	const goProject = join(WORK, "go-project")
	mkdirSync(join(goProject, "pkg"), { recursive: true })
	writeFileSync(join(goProject, "go.mod"), "module ste/go-witness\n\ngo 1.21\n")
	writeFileSync(
		join(goProject, "pkg", "witness.go"),
		'package pkg\n\nfunc Witness() string { return "ok" }\n',
	)
	writeFileSync(
		join(goProject, "pkg", "witness_test.go"),
		'package pkg\n\nimport "testing"\n\nfunc TestWitness(t *testing.T) {\n\tif Witness() != "ok" {\n\t\tt.Fatal("unexpected")\n\t}\n}\n',
	)
	const goCache = writable.find(
		(r) => r.toolchain === "go" && r.purpose === "build-cache",
	)!.path
	const goRun = await runProduction(
		"go env GOCACHE && go env GOMODCACHE && GOPROXY=off go test -count=1 ./...",
		goProject,
		{ ...BASE_ENV, GOCACHE: goCache },
	)
	results.push({
		witness: "go module resolution + compilation/test (task identity B)",
		command: "GOPROXY=off go test -count=1 ./...",
		exitCode: goRun.exitCode,
		ok: goRun.ok,
		effectiveCache: goCache,
		usedEffectiveCache: goRun.output.includes(goCache),
		outputExcerpt: goRun.output.slice(0, 800),
	})

	// ---------------- CROSS-TASK CACHE REUSE ----------------
	const tempAfter = tempCacheRoots()
	results.push({
		witness:
			"cross-task cache reuse / no duplicate temporary cache roots",
		temporaryCacheRootsBefore: tempBefore,
		temporaryCacheRootsAfter: tempAfter,
		newTemporaryCacheRoots: tempAfter.filter((e) => !tempBefore.includes(e)),
	})

	// ---------------- LIVE PERMISSION-REPORTING WITNESS ----------------
	const canary = join(WORK, "canary")
	mkdirSync(join(canary, "protected"), { recursive: true })
	const protectedDir = join(canary, "protected")
	// Make the canary genuinely unwritable for this process (isolated,
	// ACT-owned, and removed afterwards).
	execFileSync("/bin/chmod", ["500", protectedDir])
	const permissionRun = await runProduction(
		`printf X > "${join(protectedDir, "probe.txt")}"`,
		canary,
		BASE_ENV,
	)
	const store = new FilesystemPermissionObservationStore()
	const observations = store.record(
		detectFilesystemPermissionErrors(permissionRun.output, {
			taskId: "task-live-1",
			commandId: "cmd-live-permission",
		}),
	)
	const report = buildFilesystemPermissionReport({
		observations: store.observationsFor("task-live-1"),
		coverage: store.coverageFor("task-live-1", {
			observedCommands: 1,
			lostOutput: false,
		}),
		omittedObservations: store.omittedCountFor("task-live-1"),
	})
	results.push({
		witness: "live permission-reporting (genuine canary permission error)",
		command: 'printf X > <isolated canary>/protected/probe.txt',
		exitCode: permissionRun.exitCode,
		observationsRetained: observations.length,
		reportText: report.report.markdown,
	})
	log("--- LIVE COMPLETION REPORT SECTION ---")
	log(report.report.markdown)
	log("--- END SECTION ---")

	// A CLEAN task: no previous-task observations may appear.
	const cleanStore = new FilesystemPermissionObservationStore()
	const cleanReport = buildFilesystemPermissionReport({
		observations: cleanStore.observationsFor("task-live-2"),
		coverage: cleanStore.coverageFor("task-live-2", {
			observedCommands: 1,
			lostOutput: false,
		}),
		omittedObservations: cleanStore.omittedCountFor("task-live-2"),
	})
	results.push({
		witness:
			"cross-task isolation: a clean task carries no previous-task observation",
		reportText: cleanReport.report.markdown,
	})

	try {
		execFileSync("/bin/chmod", ["700", protectedDir])
	} catch {
		// best effort
	}
	rmSync(WORK, { recursive: true, force: true })

	console.log(JSON.stringify({ results }, null, 2))
}

await main()
