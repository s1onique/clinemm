/**
 * ACT-CLINEMM-SDT-06-C1-GIT-BOUNDARY-INTEGRITY-AND-MANDATORY-FORMAL-CLOSURE-01
 *
 * W0/W1/W3 — focused boundary-integrity witness for the four reproduced Git
 * boundary defects of the already-committed `inspect_git_history` route:
 *   F1 lossless path identity (default runner -> parser -> authority -> row)
 *   F2 metadata storage authority (git-dir / common-dir admission)
 *   F3 strict NUL frame termination
 *   F4 shallow parent truth (display-rewritten `%P` vs raw commit header)
 *
 * Every assertion drives the REAL production seams: `runGitHistoryInspection`
 * over the REAL default Git transport, the exported strict frame parsers and
 * the registered `inspect_git_history` tool request.
 *
 * The ONLY fixtures are disposable temp repositories under `os.tmpdir()`.
 * NOT LIVE. Never the operator workspace.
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
	parseGitNameStatusRecords,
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

/** Inert authority double that records every path authority was asked about. */
function recordingAuthority(root: string): { authority: GitHistoryInspectionAuthority; checked: string[] } {
	const checked: string[] = []
	const authority: GitHistoryInspectionAuthority = {
		authorizedRoot: root,
		taskId: "sdt06c1-task",
		ownerId: "sdt06c1-session",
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

// ---------------------------------------------------------------------------
// F1 — lossless path identity, authentic raw Git bytes
// ---------------------------------------------------------------------------

/** Build a tree entry whose pathname is RAW bytes (never via a JS filename API). */
function rawEntry(mode: string, type: string, oid: string, rawPath: Buffer): Buffer {
	return Buffer.concat([Buffer.from(`${mode} ${type} ${oid}\t`, "ascii"), rawPath, Buffer.from([0])])
}

/**
 * Disposable repository whose second commit has ONE tree entry named with the
 * RAW byte sequence `invalid-\xff.txt` (invalid UTF-8), written through real
 * Git object commands (`hash-object`, `mktree -z`).
 */
function buildRawByteRepo(): { root: string; baseCommit: string; rawCommit: string } {
	const root = initRepo("sdt06c1-f1-")
	fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
	const baseCommit = commitAll(root, "base")
	const aBlob = gitRun(root, ["rev-parse", "HEAD:a.txt"]).toString("utf8").trim()
	const rawBlob = gitRun(root, ["hash-object", "-w", "--stdin"], Buffer.from("x")).toString("utf8").trim()
	const rawPath = Buffer.concat([Buffer.from("invalid-", "ascii"), Buffer.from([0xff]), Buffer.from(".txt", "ascii")])
	const treeInput = Buffer.concat([
		rawEntry("100644", "blob", aBlob, Buffer.from("a.txt", "ascii")),
		rawEntry("100644", "blob", rawBlob, rawPath),
	])
	const rawTree = gitRun(root, ["mktree", "-z"], treeInput).toString("utf8").trim()
	const rawCommit = gitRun(root, ["commit-tree", rawTree, "-p", baseCommit, "-m", "raw"]).toString("utf8").trim()
	gitRun(root, ["update-ref", "refs/heads/main", rawCommit])
	return { root, baseCommit, rawCommit }
}

describe("SDT-06-C1 F1 — lossless path identity before authority and disclosure", () => {
	it("F1: an authentic invalid-UTF-8 Git pathname is NEVER disclosed as a substituted spelling and never becomes complete", async () => {
		const { root, baseCommit, rawCommit } = buildRawByteRepo()
		const { authority, checked } = recordingAuthority(root)
		const result = await runGitHistoryInspection(
			{ operationId: "F1-RAW", mode: "changes", from: baseCommit, to: rawCommit },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		// The substituted spelling (`invalid-<U+FFFD>.txt`) must never be produced.
		expect(result.rows.some((row) => row.kind === "change" && row.path.includes("\ufffd"))).toBe(false)
		expect(checked.some((abs) => abs.includes("\ufffd"))).toBe(false)
		// An unrepresentable record stream is a typed malformed frame, never success.
		expect(result.status).toBe("truncated")
		expect(result.truncatedBy).toBe("malformed_frame")
		expect(result.scopeComplete).toBe(false)
		expect(result.rows).toHaveLength(0)
		// The raw malformed spelling is not echoed in any diagnostic note either.
		expect(JSON.stringify(result)).not.toContain("invalid-")
	})

	it("F1 POSITIVE CONTROL: valid UTF-8 names (spaces, non-ASCII, real U+FFFD, leading BOM char, tabs, newlines) round-trip exactly", async () => {
		const root = initRepo("sdt06c1-f1pos-")
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const baseCommit = commitAll(root, "base")
		// All of these are VALID UTF-8, so the ordinary filesystem creates them.
		const names = [
			"dir with space/na\u00efve.txt",
			"real\ufffdreplacement.txt",
			"\ufeffleading-bom.txt",
			"tab\there.txt",
			"newline\nhere.txt",
			"\u65e5\u672c\u8a9e/\u30d5\u30a1\u30a4\u30eb.txt",
		]
		for (const name of names) {
			const abs = path.join(root, ...name.split("/"))
			fs.mkdirSync(path.dirname(abs), { recursive: true })
			fs.writeFileSync(abs, name, "utf8")
		}
		const head = commitAll(root, "utf8")
		const { authority } = recordingAuthority(root)
		const result = await runGitHistoryInspection(
			{ operationId: "F1-POS", mode: "changes", from: baseCommit, to: head, limit: 200 },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		const changed = result.rows.filter((row) => row.kind === "change").map((row) => (row as { path: string }).path)
		for (const name of names) {
			expect(changed).toContain(name)
		}
	})

	it("F1 POSITIVE CONTROL: an ordinary valid UTF-8 workspace repository still answers `complete` (no over-refusal)", async () => {
		const root = initRepo("sdt06c1-pos-")
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const baseCommit = commitAll(root, "base")
		fs.writeFileSync(path.join(root, "b.txt"), "b\n", "utf8")
		const head = commitAll(root, "second")
		const { authority } = recordingAuthority(root)
		const commitResult = await runGitHistoryInspection(
			{ operationId: "PC1", mode: "commit" },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(commitResult.status).toBe("complete")
		expect(commitResult.capturedHead).toBe(head)
		const changesResult = await runGitHistoryInspection(
			{ operationId: "PC2", mode: "changes", from: baseCommit, to: head },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(changesResult.status).toBe("complete")
		expect(changesResult.rows.map((row) => (row as { path?: string }).path)).toContain("b.txt")
	})
})

// ---------------------------------------------------------------------------
// F3 — strict NUL frame termination
// ---------------------------------------------------------------------------

describe("SDT-06-C1 F3 — complete NUL framing and honest exhaustion", () => {
	it("F3: a record stream missing its terminal NUL is MALFORMED (never one accepted record)", () => {
		const missingTerminal = Buffer.from("M\u0000src/x", "utf8")
		expect(parseGitNameStatusRecords(missingTerminal)).toBeUndefined()
	})

	it("F3: malformed / bad-status / empty-path / trailing-token / invalid-UTF-8 streams are all rejected", () => {
		expect(parseGitNameStatusRecords(Buffer.from("", "utf8"))).toEqual([])
		expect(parseGitNameStatusRecords(Buffer.from("\u0000", "utf8"))).toBeUndefined()
		expect(parseGitNameStatusRecords(Buffer.from("M\u0000src/x\u0000M", "utf8"))).toBeUndefined()
		expect(parseGitNameStatusRecords(Buffer.from("X\u0000src/x\u0000", "utf8"))).toBeUndefined()
		expect(parseGitNameStatusRecords(Buffer.from("M\u0000\u0000", "utf8"))).toBeUndefined()
		expect(
			parseGitNameStatusRecords(
				Buffer.concat([Buffer.from("M\u0000bad-", "ascii"), Buffer.from([0xff]), Buffer.from("\u0000", "ascii")]),
			),
		).toBeUndefined()
	})

	it("F3: valid one/multi-row frames and real U+FFFD / leading BOM characters are preserved exactly", () => {
		expect(parseGitNameStatusRecords(Buffer.from("M\u0000src/x\u0000", "utf8"))).toEqual([{ status: "M", path: "src/x" }])
		expect(
			parseGitNameStatusRecords(Buffer.from("A\u0000a\u0000D\u0000b\u0000T\u0000c\u0000M\u0000d\u0000", "utf8")),
		).toEqual([
			{ status: "A", path: "a" },
			{ status: "D", path: "b" },
			{ status: "T", path: "c" },
			{ status: "M", path: "d" },
		])
		// A REAL U+FFFD encoded as valid UTF-8 is a distinct, legal name.
		expect(parseGitNameStatusRecords(Buffer.from("M\u0000real\ufffdname\u0000", "utf8"))).toEqual([
			{ status: "M", path: "real\ufffdname" },
		])
		// A leading U+FEFF must NOT be stripped by the decoder.
		expect(parseGitNameStatusRecords(Buffer.from("M\u0000\ufeffbomname\u0000", "utf8"))).toEqual([
			{ status: "M", path: "\ufeffbomname" },
		])
	})

	it("F3: an incomplete frame delivered by the transport never becomes complete/no_changes", async () => {
		const root = initRepo("sdt06c1-f3-")
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const base = commitAll(root, "base")
		fs.writeFileSync(path.join(root, "b.txt"), "b\n", "utf8")
		const head = commitAll(root, "second")
		const { authority } = recordingAuthority(root)
		const runtime: GitHistoryRuntime = {
			now: () => Date.now(),
			exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
				const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
				if (outcome.kind === "exit" && request.args[0] === "diff-tree") {
					const raw = Buffer.from(outcome.stdout as unknown as Uint8Array)
					const truncated = raw.subarray(0, raw.length - 1)
					return { ...outcome, stdout: truncated, stdoutBytes: truncated.length }
				}
				return outcome
			},
		}
		const result = await runGitHistoryInspection(
			{ operationId: "F3-TR", mode: "changes", from: base, to: head },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runtime,
		)
		expect(result.status).toBe("truncated")
		expect(result.truncatedBy).toBe("malformed_frame")
		expect(result.rows).toHaveLength(0)
		expect(result.scopeComplete).toBe(false)
	})
})

// ---------------------------------------------------------------------------
// F2 — metadata storage authority (git-dir / common-dir / object store)
// ---------------------------------------------------------------------------

describe("SDT-06-C1 F2 — metadata storage authority", () => {
	it("F2: a separate git dir OUTSIDE the authorized root is refused BEFORE any object read", async () => {
		// ACT-owned sibling fixture metadata root (never real operator data).
		const parent = tempDir("sdt06c1-f2-parent-")
		const work = path.join(parent, "work")
		const outsideMeta = path.join(parent, "external-meta")
		fs.mkdirSync(work)
		gitRun(parent, ["init", "-q", "-b", "main", `--separate-git-dir=${outsideMeta}`, work])
		fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
		gitRun(work, ["config", "user.email", "inert@example.invalid"])
		gitRun(work, ["config", "user.name", "inert"])
		gitRun(work, ["add", "-A"])
		gitRun(work, ["commit", "-q", "-m", "c1"])
		const { authority, checked } = recordingAuthority(work)

		const result = await runGitHistoryInspection(
			{ operationId: "F2-EXT", mode: "commit" },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("refused")
		expect(result.rows).toHaveLength(0)
		expect(result.scopeComplete).toBe(false)
		// NO native dispatch at all — the refusal is decided before Git is asked.
		expect(result.invocationCount).toBe(0)
		expect(result.readByteCount).toBe(0)
		// The external metadata path is never disclosed in the model-visible result.
		expect(JSON.stringify(result)).not.toContain("external-meta")
		expect(checked.some((abs) => abs.includes("external-meta"))).toBe(false)
	})

	it("F2: an ordinary in-root repository is NOT over-refused (positive control)", async () => {
		const root = initRepo("sdt06c1-f2-ok-")
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const head = commitAll(root, "c1")
		const { authority } = recordingAuthority(root)
		const result = await runGitHistoryInspection(
			{ operationId: "F2-OK", mode: "commit" },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		expect(result.capturedHead).toBe(head)
		expect(result.invocationCount).toBeGreaterThan(0)
	})

	it("F2: a commondir redirect outside the authorized root is refused", async () => {
		const parent = tempDir("sdt06c1-f2-common-")
		const work = path.join(parent, "work")
		const outsideMeta = path.join(parent, "external-common")
		fs.mkdirSync(work)
		gitRun(parent, ["init", "-q", "-b", "main", work])
		fs.mkdirSync(outsideMeta)
		// A commondir marker that escapes the authorized root.
		fs.writeFileSync(path.join(work, ".git", "commondir"), `${outsideMeta}\n`, "utf8")
		const { authority } = recordingAuthority(work)
		const result = await runGitHistoryInspection(
			{ operationId: "F2-COM", mode: "commit" },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("refused")
		expect(result.rows).toHaveLength(0)
		expect(result.invocationCount).toBe(0)
		expect(JSON.stringify(result)).not.toContain("external-common")
	})

	it("F2: retargeting the worktree git dir to another store AFTER admission is an authority loss that suppresses everything", async () => {
		const root = initRepo("sdt06c1-f2-re-")
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		commitAll(root, "c1")
		fs.writeFileSync(path.join(root, "b.txt"), "b\n", "utf8")
		commitAll(root, "c2")
		const { authority } = recordingAuthority(root)
		let calls = 0
		const runtime: GitHistoryRuntime = {
			now: () => Date.now(),
			exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
				const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
				calls += 1
				if (calls === 1) {
					// Observed storage retargeting between native invocations.
					fs.rmSync(path.join(root, ".git"), { recursive: true, force: true })
					fs.writeFileSync(path.join(root, ".git"), "gitdir: /nonexistent-elsewhere\n", "utf8")
				}
				return outcome
			},
		}
		const result = await runGitHistoryInspection(
			{ operationId: "F2-RE", mode: "history", limit: 5 },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runtime,
		)
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("authority_unavailable")
		expect(result.rows).toHaveLength(0)
		expect(result.capturedHead).toBeUndefined()
		expect(result.scopeComplete).toBe(false)
		// No further native dispatch after the observed loss.
		expect(calls).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// F4 — shallow history parent truth
// ---------------------------------------------------------------------------

describe("SDT-06-C1 F4 — shallow parent truth and real-root control", () => {
	/** Build a 3-commit linear repository. */
	function buildLinear(prefix: string): string {
		const root = initRepo(prefix)
		for (const name of ["a.txt", "b.txt", "c.txt"]) {
			fs.writeFileSync(path.join(root, name), `${name}\n`, "utf8")
			commitAll(root, name)
		}
		return root
	}

	it("F4: in a depth-1 shallow clone the display-rewritten %P never asserts a real root", async () => {
		const source = buildLinear("sdt06c1-f4-src-")
		const parent = tempDir("sdt06c1-f4-parent-")
		const shallow = path.join(parent, "shallow")
		// Fully local disposable shallow construction — no network.
		gitRun(parent, ["clone", "-q", "--depth", "1", `file://${source}`, shallow])
		// Independently observed facts: traversal hides the parent, the admitted
		// commit object still carries a raw `parent` header.
		const traversal = gitRun(shallow, ["log", "--first-parent", "--format=%H %T %P", "HEAD"]).toString("utf8").trim()
		expect(traversal.split(/\s+/).length).toBe(2)
		const rawHeader = gitRun(shallow, ["cat-file", "commit", "HEAD"]).toString("utf8")
		expect(rawHeader.split("\n").some((line) => line.startsWith("parent "))).toBe(true)
		expect(gitRun(shallow, ["rev-parse", "--is-shallow-repository"]).toString("utf8").trim()).toBe("true")

		const root = fs.realpathSync(shallow)
		const { authority } = recordingAuthority(root)
		const result = await runGitHistoryInspection(
			{ operationId: "F4-SH", mode: "history", limit: 10 },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		// Honest incomplete status, never complete/no_changes.
		expect(result.status).toBe("truncated")
		expect(result.truncatedBy).toBe("incomplete_graph")
		expect(result.scopeComplete).toBe(false)
		expect(result.rows.length).toBeGreaterThan(0)
		for (const row of result.rows) {
			expect(row.kind).toBe("commit")
			expect((row as { parentsComplete: boolean }).parentsComplete).toBe(false)
		}
		// `commit` mode uses the admitted raw commit header, so it CAN report the
		// exact parent list of that same commit.
		const commitResult = await runGitHistoryInspection(
			{ operationId: "F4-RAW", mode: "commit" },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(commitResult.status).toBe("complete")
		const commitRow = commitResult.rows[0] as unknown as { parents: string[]; parentsComplete: boolean }
		expect(commitRow.parents.length).toBe(1)
		expect(commitRow.parentsComplete).toBe(true)
	})

	it("F4 POSITIVE CONTROL: a full graph reports the real root with parentsComplete true and status complete", async () => {
		const root = buildLinear("sdt06c1-f4-full-")
		const { authority } = recordingAuthority(root)
		const result = await runGitHistoryInspection(
			{ operationId: "F4-FULL", mode: "history", limit: 10 },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		expect(result.scopeComplete).toBe(true)
		const rows = result.rows as unknown as { parents: string[]; parentsComplete: boolean }[]
		expect(rows).toHaveLength(3)
		expect(rows[0].parents).toHaveLength(1)
		expect(rows[2].parents).toHaveLength(0)
		expect(rows.every((row) => row.parentsComplete)).toBe(true)
	})
})
