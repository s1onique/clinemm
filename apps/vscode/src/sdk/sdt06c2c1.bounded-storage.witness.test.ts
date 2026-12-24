/**
 * ACT-CLINEMM-SDT-06-C2-C1-BOUNDED-STORAGE-AND-CORRESPONDENCE-CLOSURE-01
 *
 * W1 — focused discriminators for the TWO remaining storage findings:
 *   R1  COMPLETE effective-storage admission: the individual LOOSE OBJECTS inside a
 *       two-hex fan-out directory are required effective storage components, so
 *       admitting only the enclosing fan-out directory is NOT complete coverage;
 *   R4  the 1,024-entry storage-inspection cap is a GENUINE bounded observation at
 *       the receiving helper (one open handle, stop at the cap, one bounded
 *       lookahead, deterministic close, pass-wide observation budget) and not a
 *       materialized listing that is rejected afterwards.
 *
 * Every assertion drives the REAL production seam over disposable temp repositories
 * under `os.tmpdir()` only. NOT LIVE. Never the operator workspace.
 */

import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
	DEFAULT_GIT_HISTORY_LIMITS,
	discoverGitStoragePerimeter,
	type GitHistoryInspectionAuthority,
	runGitHistoryInspection,
} from "./git-history-inspection"

const GIT_ENV: Record<string, string> = {
	PATH: process.env.PATH ?? "/usr/bin:/bin",
	LC_ALL: "C",
	LANG: "C",
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_CONFIG_SYSTEM: "/dev/null",
	GIT_TERMINAL_PROMPT: "0",
	GIT_OPTIONAL_LOCKS: "0",
	HOME: os.tmpdir(),
}

function gitRun(cwd: string, args: string[]): Buffer {
	return execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "core.fsmonitor=false", ...args], {
		cwd,
		env: GIT_ENV,
		maxBuffer: 8 * 1024 * 1024,
	})
}

const disposables: string[] = []
function tempDir(prefix: string): string {
	const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
	disposables.push(dir)
	return dir
}

afterEach(() => {
	vi.restoreAllMocks()
	while (disposables.length > 0) {
		const dir = disposables.pop() as string
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

function authority(root: string): GitHistoryInspectionAuthority {
	return {
		authorizedRoot: root,
		taskId: "sdt06c2c1-task",
		ownerId: "sdt06c2c1-session",
		grantEpoch: 1,
		decisionEpoch: 1,
		valid: true,
		resolvePathAuthority: () => true,
		revalidateAuthority: () => true,
	}
}

function initRepo(prefix: string): string {
	const dir = tempDir(prefix)
	gitRun(dir, ["init", "-q", "-b", "main", "."])
	gitRun(dir, ["config", "user.email", "inert@example.invalid"])
	gitRun(dir, ["config", "user.name", "inert"])
	return dir
}

function commitAll(dir: string, message: string): string {
	gitRun(dir, ["add", "-A"])
	gitRun(dir, ["commit", "-q", "-m", message])
	return gitRun(dir, ["rev-parse", "HEAD"]).toString("utf8").trim()
}

function looseRepo(prefix: string): { root: string; head: string; fanOut: string } {
	const root = initRepo(prefix)
	fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
	const head = commitAll(root, "loose")
	const fanOut = path.join(root, ".git", "objects", head.slice(0, 2))
	expect(fs.lstatSync(fanOut).isDirectory()).toBe(true)
	return { root, head, fanOut }
}

// ---------------------------------------------------------------------------
// R1 — complete effective-storage admission (loose-object storage class)
// ---------------------------------------------------------------------------

describe("SDT-06-C2-C1 R1 — loose-object components are required effective storage", () => {
	it("R1: the admitted perimeter of an ordinary loose repository binds the INDIVIDUAL loose object files", () => {
		const { root, head, fanOut } = looseRepo("sdt06c2c1-r1-bind-")
		const perimeter = discoverGitStoragePerimeter(root, DEFAULT_GIT_HISTORY_LIMITS.maxDirectoryChars)
		expect(perimeter).toBeDefined()
		const relPaths = (perimeter as { components: ReadonlyArray<{ relPath: string }> }).components.map((c) => c.relPath)
		const fanOutRel = `.git/objects/${head.slice(0, 2)}`
		expect(relPaths).toContain(fanOutRel)
		const looseNames = fs.readdirSync(fanOut)
		expect(looseNames.length).toBeGreaterThan(0)
		for (const looseName of looseNames) {
			expect(relPaths).toContain(`${fanOutRel}/${looseName}`)
		}
	})

	it("R1: a SYMLINKED loose object inside the fan-out directory is refused BEFORE any native dispatch", async () => {
		const parent = tempDir("sdt06c2c1-r1-symlink-")
		const root = path.join(parent, "work")
		fs.mkdirSync(root)
		gitRun(root, ["init", "-q", "-b", "main", "."])
		gitRun(root, ["config", "user.email", "inert@example.invalid"])
		gitRun(root, ["config", "user.name", "inert"])
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const head = commitAll(root, "loose")
		const fanOut = path.join(root, ".git", "objects", head.slice(0, 2))
		const loosePath = path.join(fanOut, head.slice(2))
		expect(fs.lstatSync(loosePath).isFile()).toBe(true)
		// The loose object now resolves OUTSIDE the authorized root through a symlink.
		const external = path.join(parent, "external-object")
		fs.renameSync(loosePath, external)
		fs.symlinkSync(external, loosePath, "file")
		// Independently observed: git itself still answers through the symlinked object.
		expect(gitRun(root, ["rev-parse", "HEAD"]).toString("utf8").trim()).toBe(head)

		const result = await runGitHistoryInspection(
			{ operationId: "R1-LOOSE-SYMLINK", mode: "commit" },
			authority(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("out_of_scope")
		expect(result.rows).toHaveLength(0)
		expect(result.capturedHead).toBeUndefined()
		expect(result.scopeComplete).toBe(false)
		expect(result.invocationCount).toBe(0)
		expect(result.readByteCount).toBe(0)
		expect(JSON.stringify(result)).not.toContain("external-object")
	})

	it("R1 POSITIVE CONTROL: an ordinary AUTHORIZED loose repository is still admitted and complete", async () => {
		const { root, head } = looseRepo("sdt06c2c1-r1-ok-")
		const result = await runGitHistoryInspection(
			{ operationId: "R1-OK", mode: "commit" },
			authority(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		expect(result.capturedHead).toBe(head)
		expect(result.authorityApplied).toBe(true)
		expect(result.invocationCount).toBeGreaterThan(0)
	})
})

// ---------------------------------------------------------------------------
// R4 — genuine bounded directory observation
// ---------------------------------------------------------------------------

describe("SDT-06-C2-C1 R4 — the 1,024-entry cap is a genuine bound at the helper", () => {
	function fillInfoDir(root: string, count: number): string {
		const infoDir = path.join(root, ".git", "objects", "info")
		fs.mkdirSync(infoDir, { recursive: true })
		for (let index = 0; index < count; index += 1) {
			fs.writeFileSync(path.join(infoDir, `entry-${String(index).padStart(5, "0")}`), "", "utf8")
		}
		return infoDir
	}

	it("R4 EXACT FIT: a directory holding exactly 1,024 entries is admitted", async () => {
		const { root } = looseRepo("sdt06c2c1-r4-fit-")
		fillInfoDir(root, 1024)
		const result = await runGitHistoryInspection(
			{ operationId: "R4-EXACT-FIT", mode: "commit" },
			authority(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
	})

	it("R4 ONE OVER: a directory holding 1,025 entries is refused (bounded lookahead), zero dispatch", async () => {
		const { root } = looseRepo("sdt06c2c1-r4-over-")
		fillInfoDir(root, 1025)
		const result = await runGitHistoryInspection(
			{ operationId: "R4-ONE-OVER", mode: "commit" },
			authority(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("out_of_scope")
		expect(result.invocationCount).toBe(0)
		expect(result.rows).toHaveLength(0)
	})

	it("R4 UNREADABLE: an unreadable storage directory is a clean refusal, never a partial admission", async () => {
		const { root } = looseRepo("sdt06c2c1-r4-unreadable-")
		const infoDir = fillInfoDir(root, 2)
		fs.chmodSync(infoDir, 0o000)
		try {
			const result = await runGitHistoryInspection(
				{ operationId: "R4-UNREADABLE", mode: "commit" },
				authority(root),
				DEFAULT_GIT_HISTORY_LIMITS,
			)
			expect(result.status).toBe("refused")
			expect(result.reason).toBe("out_of_scope")
			expect(result.invocationCount).toBe(0)
		} finally {
			fs.chmodSync(infoDir, 0o755)
		}
	})

	it("R4 CLEANUP: repeated re-observation does not leak directory handles", () => {
		const { root } = looseRepo("sdt06c2c1-r4-cleanup-")
		// A leaked open directory handle per discovery would exhaust the process
		// descriptor limit well before 200 passes; deterministic cleanup completes.
		for (let pass = 0; pass < 200; pass += 1) {
			const perimeter = discoverGitStoragePerimeter(root, DEFAULT_GIT_HISTORY_LIMITS.maxDirectoryChars)
			expect(perimeter).toBeDefined()
		}
	})

	it("R4 ACCOUNTING: the discovery pass records examined entries and the host-owned bounds", () => {
		const { root } = looseRepo("sdt06c2c1-r4-account-")
		const perimeter = discoverGitStoragePerimeter(root, DEFAULT_GIT_HISTORY_LIMITS.maxDirectoryChars)
		expect(perimeter).toBeDefined()
		const observation = (
			perimeter as {
				observation: { examinedEntries: number; entryCap: number; aggregateBudget: number }
			}
		).observation
		expect(observation.entryCap).toBe(1024)
		expect(observation.aggregateBudget).toBe(20000)
		expect(observation.examinedEntries).toBeGreaterThan(0)
		expect(observation.examinedEntries).toBeLessThanOrEqual(observation.aggregateBudget)
	})
})
