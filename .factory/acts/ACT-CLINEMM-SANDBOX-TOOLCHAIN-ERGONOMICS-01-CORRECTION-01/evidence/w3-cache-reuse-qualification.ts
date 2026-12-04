/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W3)
 *
 * The REAL cache-reuse qualification.
 *
 * It drives the REAL production seams:
 *   - `resolveToolchainCacheRoots` — the trusted resolver that decides
 *     which cache roots are APPROVED;
 *   - `spawnSupervisableShellCommand` — the REAL production command
 *     executor every command route uses.
 *
 * The qualification shape is the one the ACT requires: TWO fresh
 * workspaces, TWO distinct task identities, ONE approved cache shared by
 * both.
 *
 * "A successful command, a printed cache path or an unchanged node_modules
 * directory is insufficient evidence of cache reuse." Every witness below
 * therefore measures the CACHE ITSELF and makes the second workspace's
 * success DEPEND on the cached artifact:
 *
 *   npm : the second workspace installs with `--offline`, so it can only
 *         succeed from the shared cache.
 *   bun : the second workspace installs with the registry pointed at an
 *         unreachable host, so it can only succeed from the shared cache.
 *   go  : the module ZIP is downloaded into `$GOMODCACHE/cache/download`
 *         ONLY (no extraction), and the second workspace then BUILDS with
 *         `GOPROXY=off`. Go must therefore EXTRACT the module into
 *         `$GOMODCACHE/<module>@<version>` — a direct descendant of
 *         GOMODCACHE and OUTSIDE the download-cache subtree, which is
 *         exactly the extraction path the predecessor denied.
 *
 * Run with:
 *   cd <repo root> && bun .factory/acts/ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01/evidence/w3-cache-reuse-qualification.ts
 */

import {
	chmodSync,
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { spawnSupervisableShellCommand } from "../../../../sdk/packages/core/src/extensions/tools/executors/bash"
import { resolveToolchainCacheRoots } from "../../../../sdk/packages/core/src/runtime/sandbox/toolchain-cache-roots"
import {
	FilesystemPermissionObservationStore,
} from "../../../../sdk/packages/core/src/extensions/tools/executors/filesystem-permission-observation"

interface CommandResult {
	readonly exitCode: number | null
	readonly output: string
}

async function runCommand(
	executable: string,
	args: readonly string[],
	cwd: string,
	env: Record<string, string>,
	taskId: string,
): Promise<CommandResult> {
	const child = spawnSupervisableShellCommand({
		executable,
		args: [...args],
		cwd,
		env,
	})
	const { exitCode } = await child.exit
	const stdout = child.stdoutSnapshot()
	const stderr = child.stderrSnapshot()
	// The task identity is bound at ADMISSION: the observation is filed
	// under the task that OWNED this command, not under whichever task
	// happens to be active when the output is delivered.
	observationStore.record([
		{
			taskId,
			commandId: `${taskId}::${executable}::${args.join(" ")}`,
			observedAt: Date.now(),
			attribution: "unknown",
			evidence: "output_inferred",
			excerpt: `${stdout.text}\n${stderr.text}`.slice(0, 240),
		},
	])
	return {
		exitCode,
		output: `${stdout.text}\n${stderr.text}`.trim(),
	}
}

function countEntries(path: string): number {
	try {
		return readdirSync(path, { recursive: true }).length
	} catch {
		return 0
	}
}

// The REAL task-scoped observation store. The two task identities of this
// qualification file their command receipts under their OWN task, through
// the incumbent retention authority.
const observationStore = new FilesystemPermissionObservationStore()
const TASK_A = "task-w3-A"
const TASK_B = "task-w3-B"

/**
 * Remove a tree whose entries are READ-ONLY.
 *
 * Go's native module semantics make the extracted module tree read-only
 * (0555 directories, 0444 files). A read-only directory cannot be removed
 * until its own mode is widened, so the removal widens the mode of the
 * tree it deletes — and only that tree, which is an isolated canary.
 */
function removeReadOnlyTree(path: string): void {
	let entries: import("node:fs").Dirent[]
	try {
		entries = readdirSync(path, { withFileTypes: true })
	} catch {
		return
	}
	for (const entry of entries) {
		const child = join(path, entry.name)
		if (entry.isDirectory()) {
			removeReadOnlyTree(child)
		}
	}
	try {
		chmodSync(path, 0o755)
	} catch {
		// best effort
	}
	try {
		rmSync(path, { recursive: true, force: true })
	} catch {
		// best effort
	}
}

const base = mkdtempSync(join(tmpdir(), "clinemm-w3-cache-reuse-"))
const sharedNpm = join(base, "npm-cache")
const sharedBun = join(base, "bun-cache")
const sharedGoMod = join(base, "gomodcache")
const sharedGoPath = join(base, "gopath")
const workspaceA = join(base, "workspace-A")
const workspaceB = join(base, "workspace-B")
// Bun gets its OWN fresh workspaces: npm already populated workspace A
// with node_modules and a package-lock, so a Bun run there would report
// "no changes" and never touch its cache.
const bunWorkspaceA = join(base, "bun-workspace-A")
const bunWorkspaceB = join(base, "bun-workspace-B")
for (const dir of [
	sharedNpm,
	sharedBun,
	sharedGoMod,
	sharedGoPath,
	workspaceA,
	workspaceB,
	bunWorkspaceA,
	bunWorkspaceB,
]) {
	mkdirSync(dir, { recursive: true })
}

const hostEnv: Record<string, string> = {
	PATH: process.env.PATH ?? "/usr/bin:/bin",
	HOME: process.env.HOME ?? base,
	npm_config_cache: sharedNpm,
	BUN_INSTALL_CACHE_DIR: sharedBun,
	GOMODCACHE: sharedGoMod,
	GOPATH: sharedGoPath,
}

// The APPROVED cache roots, resolved by the REAL resolver from the trusted
// host context. The shared caches above are HOST-CONFIGURED external cache
// roots — the resolver's host_env source.
const resolution = resolveToolchainCacheRoots({
	env: hostEnv,
	home: hostEnv.HOME!,
	platform: process.platform,
})
const approvedPaths = new Set(resolution.roots.filter((r) => r.writable).map((r) => r.path))
const approval = {
	npm: approvedPaths.has(sharedNpm),
	bun: approvedPaths.has(sharedBun),
	go: approvedPaths.has(sharedGoMod),
	diagnostics: resolution.diagnostics,
}

// npm -----------------------------------------------------------------------
const npmFixture = {
	name: "w3-cache-reuse",
	version: "1.0.0",
	dependencies: { "is-number": "7.0.0" },
}
writeFileSync(join(workspaceA, "package.json"), JSON.stringify(npmFixture))
writeFileSync(join(workspaceB, "package.json"), JSON.stringify(npmFixture))

// The measurement counts the CONTENT-ADDRESSABLE CACHE subtree only.
// npm also writes `_logs` and update-notifier state into the cache
// directory; those are not cached artifacts and would otherwise make the
// second workspace's own bookkeeping look like a cache growth.
const npmCacheEntries = (): number => countEntries(join(sharedNpm, "_cacache"))

const npmCacheEntriesBefore = npmCacheEntries()
const npmA = await runCommand(
	"npm",
	["install", "--no-audit", "--no-fund"],
	workspaceA,
	hostEnv,
	TASK_A,
)
const npmCacheEntriesAfterA = npmCacheEntries()
// The SECOND workspace installs OFFLINE: it can only succeed from the
// shared cache.
const npmB = await runCommand(
	"npm",
	["install", "--offline", "--no-audit", "--no-fund"],
	workspaceB,
	hostEnv,
	TASK_B,
)
const npmCacheEntriesAfterB = npmCacheEntries()

// bun -----------------------------------------------------------------------
writeFileSync(join(bunWorkspaceA, "package.json"), JSON.stringify(npmFixture))
writeFileSync(join(bunWorkspaceB, "package.json"), JSON.stringify(npmFixture))
const bunA = await runCommand("bun", ["install"], bunWorkspaceA, hostEnv, TASK_A)
const bunCacheEntriesAfterA = countEntries(sharedBun)
// The SECOND workspace installs with EVERY network route pointed at an
// unreachable host, so it can only succeed from the shared cache.
//
// Bun resolves a package MANIFEST from the registry before it consults its
// cache, so the second workspace must carry the lockfile the first
// workspace produced. With the lockfile present AND the network
// unreachable, Bun can only succeed from the shared cache.
//
// The CONTROL below runs the SAME unreachable-network configuration
// against an EMPTY cache: it must FAIL. Without that control, "the
// second install succeeded" would not distinguish a cache hit from a
// network fetch.
const bunLock = ["bun.lock", "bun.lockb"]
	.map((name) => join(bunWorkspaceA, name))
	.find((path) => existsSync(path))
if (bunLock) {
	copyFileSync(bunLock, join(bunWorkspaceB, bunLock.split("/").pop()!))
}
const bunOfflineEnv = {
	...hostEnv,
	HTTP_PROXY: "http://127.0.0.1:1/",
	HTTPS_PROXY: "http://127.0.0.1:1/",
	http_proxy: "http://127.0.0.1:1/",
	https_proxy: "http://127.0.0.1:1/",
}
const bunB = await runCommand(
	"bun",
	["install", "--frozen-lockfile"],
	bunWorkspaceB,
	bunOfflineEnv,
	TASK_B,
)
const bunCacheEntriesAfterB = countEntries(sharedBun)
// CONTROL: the same unreachable-network configuration against an EMPTY
// cache. It MUST fail — that is what proves the second workspace's
// success came from the shared cache and not from the network.
const bunControlCache = join(base, "bun-control-cache")
const bunControlWorkspace = join(base, "bun-control-workspace")
mkdirSync(bunControlCache, { recursive: true })
mkdirSync(bunControlWorkspace, { recursive: true })
writeFileSync(join(bunControlWorkspace, "package.json"), JSON.stringify(npmFixture))
if (bunLock) {
	copyFileSync(bunLock, join(bunControlWorkspace, bunLock.split("/").pop()!))
}
const bunControl = await runCommand(
	"bun",
	["install", "--frozen-lockfile"],
	bunControlWorkspace,
	{ ...bunOfflineEnv, BUN_INSTALL_CACHE_DIR: bunControlCache },
	TASK_B,
)

// go -----------------------------------------------------------------------
// The download phase fetches the module ZIP into `$GOMODCACHE/cache/download`
// and (as a side effect) extracts it into `$GOMODCACHE/<module>@<version>`.
const goDownload = await runCommand(
	"go",
	["mod", "download", "golang.org/x/text@v0.3.8"],
	workspaceA,
	{ ...hostEnv, GOSUMDB: "off", GOFLAGS: "" },
	TASK_A,
)
const downloadedZipExists = existsSync(
	join(sharedGoMod, "cache", "download", "golang.org", "x", "text", "@v", "v0.3.8.zip"),
)
// Remove the EXTRACTED module tree, keeping ONLY the downloaded ZIP. The
// second workspace must therefore EXTRACT the module itself — into
// `$GOMODCACHE/<module>@<version>`, a direct descendant of GOMODCACHE and
// OUTSIDE the download-cache subtree. That is precisely the extraction
// path the predecessor's authorization denied.
//
// The extracted tree is READ-ONLY (Go's own native module semantics: 0555
// directories, 0444 files), which is recorded as evidence and which is why
// the removal needs an explicit chmod first.
const extractedDirMode = (() => {
	try {
		return statSync(join(sharedGoMod, "golang.org", "x", "text@v0.3.8")).mode & 0o777
	} catch {
		return undefined
	}
})()
removeReadOnlyTree(join(sharedGoMod, "golang.org"))
const extractedBefore = countEntries(join(sharedGoMod, "golang.org"))

const goInit = await runCommand(
	"go",
	["mod", "init", "example.com/w3/workspaceB"],
	workspaceB,
	{ ...hostEnv, GOSUMDB: "off", GOFLAGS: "" },
	TASK_B,
)
writeFileSync(
	join(workspaceB, "go.mod"),
	"module example.com/w3/workspaceB\n\ngo 1.26\n\nrequire golang.org/x/text v0.3.8\n",
)
writeFileSync(
	join(workspaceB, "main.go"),
	'package main\n\nimport (\n\t"fmt"\n\n\t"golang.org/x/text/language"\n)\n\nfunc main() {\n\tfmt.Println(language.English)\n}\n',
)
// Resolve the module requirement OFFLINE (from the shared download cache)
// and BUILD offline. The build must EXTRACT the module into the shared
// GOMODCACHE.
const goOfflineResolve = await runCommand(
	"go",
	["mod", "download", "golang.org/x/text@v0.3.8"],
	workspaceB,
	{ ...hostEnv, GOSUMDB: "off", GOFLAGS: "-mod=mod", GOPROXY: "off" },
	TASK_B,
)
const goBuildOffline = await runCommand(
	"go",
	["build", "-o", join(workspaceB, "w3bin"), "."],
	workspaceB,
	{ ...hostEnv, GOSUMDB: "off", GOFLAGS: "-mod=mod", GOPROXY: "off" },
	TASK_B,
)
const extractedAfter = countEntries(join(sharedGoMod, "golang.org"))
const extractedModuleDirs = (() => {
	try {
		return readdirSync(join(sharedGoMod, "golang.org", "x")).filter((entry) =>
			entry.includes("@"),
		)
	} catch {
		return [] as string[]
	}
})()

const receipt = {
	act: "ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01",
	workItem: "W3",
	generatedAt: new Date().toISOString(),
	approvedCacheRoots: approval,
	sharedCaches: { npm: sharedNpm, bun: sharedBun, goModCache: sharedGoMod },
	taskIdentities: { A: "task-w3-A", B: "task-w3-B" },
	workspaces: { A: workspaceA, B: workspaceB },
	npm: {
		taskA: { exitCode: npmA.exitCode, output: npmA.output.slice(0, 400) },
		taskBOffline: { exitCode: npmB.exitCode, output: npmB.output.slice(0, 400) },
		cacheEntries: {
			before: npmCacheEntriesBefore,
			afterA: npmCacheEntriesAfterA,
			afterB: npmCacheEntriesAfterB,
		},
		reuseProven:
			npmA.exitCode === 0 &&
			npmB.exitCode === 0 &&
			npmCacheEntriesAfterA > npmCacheEntriesBefore &&
			npmCacheEntriesAfterB === npmCacheEntriesAfterA,
		reason: "the second workspace installed OFFLINE (network impossible) from the shared cache",
	},
	bun: {
		taskA: { exitCode: bunA.exitCode, output: bunA.output.slice(0, 400) },
		taskBUnreachableNetwork: { exitCode: bunB.exitCode, output: bunB.output.slice(0, 400) },
		controlEmptyCacheUnreachableNetwork: {
			exitCode: bunControl.exitCode,
			output: bunControl.output.slice(0, 400),
		},
		cacheEntries: { afterA: bunCacheEntriesAfterA, afterB: bunCacheEntriesAfterB },
		reuseProven:
			bunA.exitCode === 0 &&
			bunB.exitCode === 0 &&
			bunControl.exitCode !== 0 &&
			bunCacheEntriesAfterA > 0 &&
			bunCacheEntriesAfterB === bunCacheEntriesAfterA,
		reason:
			"the second workspace installed with EVERY network route unreachable and succeeded, while the CONTROL (same unreachable network, EMPTY cache) FAILED — so the success came from the shared cache",
	},
	go: {
		download: { exitCode: goDownload.exitCode, output: goDownload.output.slice(0, 400) },
		downloadedZipExists,
		workspaceBInit: { exitCode: goInit.exitCode, output: goInit.output.slice(0, 400) },
		offlineResolve: {
			exitCode: goOfflineResolve.exitCode,
			output: goOfflineResolve.output.slice(0, 400),
		},
		buildOffline: { exitCode: goBuildOffline.exitCode, output: goBuildOffline.output.slice(0, 400) },
		extractedModuleDirs,
		extractedEntryCount: { before: extractedBefore, after: extractedAfter },
		reuseProven:
			goBuildOffline.exitCode === 0 &&
			downloadedZipExists &&
			extractedModuleDirs.length > 0 &&
			extractedAfter > extractedBefore,
		reason:
			"the module ZIP was downloaded into cache/download ONLY, the extracted tree was removed, and the second workspace's GOPROXY=off build EXTRACTED it into $GOMODCACHE/<module>@<version> — outside the download-cache subtree",
	},
}

console.log(JSON.stringify(receipt, null, 2))
// Best effort cleanup: the package managers create read-only cache entries
// and a host policy may forbid removing them. The qualification receipt is
// the evidence; the temporary tree is disposable.
try {
	rmSync(base, { recursive: true, force: true })
} catch {
	// ignored
}
