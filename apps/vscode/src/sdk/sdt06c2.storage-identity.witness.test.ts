/**
 * ACT-CLINEMM-SDT-06-C2-STORAGE-IDENTITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 *
 * W1 — focused discriminators for the TWO remaining F2 P0 storage-authority
 * defects of the already-committed `inspect_git_history` route:
 *   F2-A  effective STORAGE perimeter (nested object storage), not enclosing
 *         object-directory equality;
 *   F2-B  original FILESYSTEM STORAGE IDENTITY across observed operation
 *         boundaries, not canonical pathname equality.
 *
 * Every assertion drives the REAL production receiving seam
 * (`runGitHistoryInspectionKernel`) over disposable temp repositories under
 * `os.tmpdir()` only. NOT LIVE. Never the operator workspace.
 */

import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import {
	DEFAULT_GIT_HISTORY_LIMITS,
	DEFAULT_GIT_HISTORY_RUNTIME,
	type GitHistoryExecOutcome,
	type GitHistoryExecRequest,
	type GitHistoryInspectionAuthority,
	type GitHistoryRuntime,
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

function gitRun(cwd: string, args: string[], input?: Buffer): Buffer {
	return execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "core.fsmonitor=false", ...args], {
		cwd,
		input,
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
	while (disposables.length > 0) {
		const dir = disposables.pop() as string
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

/** Inert authority double for ONE disposable root (never grants outside it). */
function recordingAuthority(root: string): { authority: GitHistoryInspectionAuthority; checked: string[] } {
	const checked: string[] = []
	const authority: GitHistoryInspectionAuthority = {
		authorizedRoot: root,
		taskId: "sdt06c2-task",
		ownerId: "sdt06c2-session",
		grantEpoch: 1,
		decisionEpoch: 1,
		valid: true,
		resolvePathAuthority: (abs: string) => {
			checked.push(abs)
			return true
		},
		revalidateAuthority: () => true,
	}
	return { authority, checked }
}

function initRepoAt(dir: string): void {
	gitRun(dir, ["init", "-q", "-b", "main", "."])
	gitRun(dir, ["config", "user.email", "inert@example.invalid"])
	gitRun(dir, ["config", "user.name", "inert"])
}

function initRepo(prefix: string): string {
	const dir = tempDir(prefix)
	initRepoAt(dir)
	return dir
}

function commitAll(dir: string, message: string): string {
	gitRun(dir, ["add", "-A"])
	gitRun(dir, ["commit", "-q", "-m", message])
	return gitRun(dir, ["rev-parse", "HEAD"]).toString("utf8").trim()
}

/** A disposable packed repository (all objects in `objects/pack`). */
function buildPackedRepo(prefix: string): { root: string; head: string; packDir: string } {
	const root = initRepo(prefix)
	fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
	const head = commitAll(root, "packed")
	gitRun(root, ["gc", "-q"])
	return { root, head, packDir: path.join(root, ".git", "objects", "pack") }
}

// ---------------------------------------------------------------------------
// F2-A — EFFECTIVE storage perimeter (nested object storage)
// ---------------------------------------------------------------------------

describe("SDT-06-C2 F2-A — effective nested object-storage admission", () => {
	it("F2-A: a NESTED object store (objects/pack) redirected outside the authorized root is refused BEFORE any native dispatch", async () => {
		const parent = tempDir("sdt06c2-f2a-pack-")
		const root = path.join(parent, "work")
		fs.mkdirSync(root)
		initRepoAt(root)
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const head = commitAll(root, "packed")
		gitRun(root, ["gc", "-q"])
		const packDir = path.join(root, ".git", "objects", "pack")
		const external = path.join(parent, "external-pack")
		// The effective nested object storage now lives OUTSIDE the admitted root.
		fs.renameSync(packDir, external)
		fs.symlinkSync(external, packDir, "dir")
		// Independently observed: git itself still answers through the symlinked
		// nested store, so this is a REAL effective-storage redirection.
		expect(gitRun(root, ["rev-parse", "HEAD"]).toString("utf8").trim()).toBe(head)

		const { authority, checked } = recordingAuthority(root)
		const result = await runGitHistoryInspection(
			{ operationId: "F2A-PACK", mode: "commit" },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("out_of_scope")
		expect(result.rows).toHaveLength(0)
		expect(result.scopeComplete).toBe(false)
		expect(result.capturedHead).toBeUndefined()
		expect(result.invocationCount).toBe(0)
		expect(result.readByteCount).toBe(0)
		// The unadmitted external storage path is never disclosed.
		expect(JSON.stringify(result)).not.toContain("external-pack")
		expect(checked.some((abs) => abs.includes("external-pack"))).toBe(false)
	})

	it("F2-A: a symlinked LOOSE fan-out object directory escaping the root is refused", async () => {
		const parent = tempDir("sdt06c2-f2a-loose-")
		const root = path.join(parent, "work")
		fs.mkdirSync(root)
		initRepoAt(root)
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const head = commitAll(root, "loose")
		const fanOutName = gitRun(root, ["rev-parse", head]).toString("utf8").trim().slice(0, 2)
		const fanOut = path.join(root, ".git", "objects", fanOutName)
		expect(fs.lstatSync(fanOut).isDirectory()).toBe(true)
		const external = path.join(parent, `external-${fanOutName}`)
		fs.renameSync(fanOut, external)
		fs.symlinkSync(external, fanOut, "dir")
		expect(gitRun(root, ["rev-parse", "HEAD"]).toString("utf8").trim()).toBe(head)

		const { authority } = recordingAuthority(root)
		const result = await runGitHistoryInspection(
			{ operationId: "F2A-LOOSE", mode: "commit" },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("refused")
		expect(result.rows).toHaveLength(0)
		expect(result.invocationCount).toBe(0)
		expect(JSON.stringify(result)).not.toContain("external-")
	})

	it("F2-A POSITIVE CONTROL: an ordinary AUTHORIZED loose repository is still admitted and complete", async () => {
		const root = initRepo("sdt06c2-f2a-loose-ok-")
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const head = commitAll(root, "loose")
		const { authority } = recordingAuthority(root)
		const result = await runGitHistoryInspection(
			{ operationId: "F2A-OK-LOOSE", mode: "commit" },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		expect(result.capturedHead).toBe(head)
		expect(result.authorityApplied).toBe(true)
		expect(result.invocationCount).toBeGreaterThan(0)
	})

	it("F2-A POSITIVE CONTROL: an ordinary AUTHORIZED packed repository is still admitted and complete", async () => {
		const { root, head } = buildPackedRepo("sdt06c2-f2a-pack-ok-")
		const { authority } = recordingAuthority(root)
		const result = await runGitHistoryInspection(
			{ operationId: "F2A-OK-PACK", mode: "history", limit: 5 },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		expect(result.capturedHead).toBe(head)
		expect(result.scopeComplete).toBe(true)
	})
})

// ---------------------------------------------------------------------------
// F2-B — original FILESYSTEM STORAGE IDENTITY across observed boundaries
// ---------------------------------------------------------------------------

describe("SDT-06-C2 F2-B — original storage identity is not canonical pathname equality", () => {
	/** Replace a directory at the SAME absolute path with a DIFFERENT object. */
	function substituteDirectory(target: string, replacement: string): void {
		fs.rmSync(target, { recursive: true, force: true })
		fs.cpSync(replacement, target, { recursive: true })
	}

	it("F2-B: substituting the storage at the SAME canonical path between native invocations is terminal authority loss", async () => {
		const parent = tempDir("sdt06c2-f2b-")
		const root = path.join(parent, "work")
		fs.mkdirSync(root)
		initRepoAt(root)
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const originalHead = commitAll(root, "original")
		// A SECOND disposable fixture whose .git is a DIFFERENT storage object.
		const other = path.join(parent, "other")
		fs.mkdirSync(other)
		initRepoAt(other)
		fs.writeFileSync(path.join(other, "z.txt"), "z\n", "utf8")
		const otherHead = commitAll(other, "substituted")
		expect(otherHead).not.toBe(originalHead)

		const { authority } = recordingAuthority(root)
		let calls = 0
		const runtime: GitHistoryRuntime = {
			now: () => Date.now(),
			exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
				const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
				calls += 1
				if (calls === 1) substituteDirectory(path.join(root, ".git"), path.join(other, ".git"))
				return outcome
			},
		}
		const result = await runGitHistoryInspection(
			{ operationId: "F2B-SWAP", mode: "commit" },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runtime,
		)
		// The canonical pathname still compares EQUAL — only the filesystem
		// storage object identity changed. That must be terminal authority loss.
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("authority_unavailable")
		expect(result.rows).toHaveLength(0)
		expect(result.capturedHead).toBeUndefined()
		expect(result.scopeComplete).toBe(false)
		expect(result.invocationCount).toBe(0)
		expect(result.readByteCount).toBe(0)
		// NO follow-on dispatch, and the substituted fixture's HEAD is NEVER
		// adopted, echoed or returned.
		expect(calls).toBe(1)
		expect(JSON.stringify(result)).not.toContain(otherHead)
	})

	it("F2-B: substituting the OBJECT STORE at the same path is terminal authority loss", async () => {
		const parent = tempDir("sdt06c2-f2b-objects-")
		const root = path.join(parent, "work")
		fs.mkdirSync(root)
		initRepoAt(root)
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const originalHead = commitAll(root, "original")
		const other = path.join(parent, "other")
		fs.mkdirSync(other)
		initRepoAt(other)
		fs.writeFileSync(path.join(other, "z.txt"), "z\n", "utf8")
		const otherHead = commitAll(other, "other-objects")
		expect(otherHead).not.toBe(originalHead)

		const { authority } = recordingAuthority(root)
		let calls = 0
		const runtime: GitHistoryRuntime = {
			now: () => Date.now(),
			exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
				const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
				calls += 1
				if (calls === 1) {
					substituteDirectory(path.join(root, ".git", "objects"), path.join(other, ".git", "objects"))
				}
				return outcome
			},
		}
		const result = await runGitHistoryInspection(
			{ operationId: "F2B-OBJ", mode: "history", limit: 5 },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runtime,
		)
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("authority_unavailable")
		expect(result.rows).toHaveLength(0)
		expect(result.capturedHead).toBeUndefined()
		expect(calls).toBe(1)
		expect(JSON.stringify(result)).not.toContain(otherHead)
	})
})
