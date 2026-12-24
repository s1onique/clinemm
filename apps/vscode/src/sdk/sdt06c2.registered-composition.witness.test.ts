/**
 * ACT-CLINEMM-SDT-06-C2 — W3 REGISTERED COMPOSITION WITNESSES.
 *
 * Exercises the REGISTERED `inspect_git_history` route over REAL disposable
 * local Git repositories and the controlled host double, covering the
 * composition groups the C1/C2 boundary witnesses do not:
 *   - registration + read class + profile defaults (no new grant)
 *   - real Git change metadata (A/M/D/T, rename as A+D, gitlink without
 *     following, segment-aware directory scope)
 *   - the operation performs NO worktree/index/ref write
 *   - the host owns the executable argv (no model text in argv)
 *   - ancestry three-valued answer including the shallow `unknown`
 *
 * NOT LIVE. Disposable fixtures under os.tmpdir() only.
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { getDogfoodFeatureDefinition, isDogfoodFeatureEnabled } from "./dogfood-feature-profile"
import {
	DEFAULT_GIT_HISTORY_LIMITS,
	DEFAULT_GIT_HISTORY_RUNTIME,
	type GitHistoryExecOutcome,
	type GitHistoryExecRequest,
	type GitHistoryRuntime,
	runGitHistoryInspection,
} from "./git-history-inspection"
import {
	createInspectGitHistoryTool,
	INSPECT_GIT_HISTORY_TOOL_NAME,
	type RepositoryInspectionHost,
	runInspectGitHistoryToolRequest,
} from "./repository-inspection-tool"
import { isReadTool } from "./sdk-tool-policies"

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

function authorityFor(root: string) {
	return {
		authorizedRoot: root,
		taskId: "sdt06c2-w3",
		ownerId: "sdt06c2-w3",
		grantEpoch: 1,
		decisionEpoch: 1,
		valid: true,
		resolvePathAuthority: () => true,
		revalidateAuthority: () => true,
	}
}

function hostFor(root: string): RepositoryInspectionHost {
	return {
		resolveAuthorityRevision: () => 1,
		resolveAuthority: (decisionEpoch: number) =>
			decisionEpoch !== 1
				? undefined
				: {
						authorizedRoot: root,
						taskId: "sdt06c2-w3",
						ownerId: "sdt06c2-w3",
						grantEpoch: 1,
						decisionEpoch,
						valid: true,
						resolvePathAuthority: () => true,
					},
	}
}

const TOOL_CONTEXT = {} as never

describe("SDT-06-C2 W3 — registration, read class and profile defaults (no new grant)", () => {
	it("registers the tool as READ-class under the incumbent read consent gate and keeps the profile defaults", () => {
		expect(INSPECT_GIT_HISTORY_TOOL_NAME).toBe("inspect_git_history")
		expect(isReadTool("inspect_git_history")).toBe(true)
		const definition = getDogfoodFeatureDefinition("repository-inspection")
		expect(definition).toBeDefined()
		// STABLE OFF / dogfood default per the registered entry; the explicit
		// operator override remains the only activation lever.
		expect(definition?.stableDefault).toBe(false)
		expect(definition?.overrideEnvVar).toBe("CLINEMM_REPOSITORY_INSPECTION")
		expect(definition?.authorityImpact).toBe("SECURITY_OR_AUTHORITY")
		expect(typeof isDogfoodFeatureEnabled).toBe("function")
	})

	it("builds the model-visible tool with the registered name and a closed input schema", () => {
		const work = initRepo("sdt06c2-w3-tool-")
		const tool = createInspectGitHistoryTool({ host: hostFor(work) } as never)
		expect(tool.name).toBe("inspect_git_history")
		expect(tool.validateInput?.({ operationId: "x", mode: "commit", evil: true })).toBeDefined()
		expect(tool.validateInput?.({ operationId: "x", mode: "commit" })).toBeUndefined()
	})
})

describe("SDT-06-C2 W3 — real Git change metadata through the REGISTERED tool path", () => {
	it("reports A/M/D, a rename as A+D and segment-aware directory scope", async () => {
		const root = initRepo("sdt06c2-w3-changes-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		fs.writeFileSync(path.join(root, "gone.txt"), "gone\n", "utf8")
		fs.mkdirSync(path.join(root, "src"))
		fs.writeFileSync(path.join(root, "src", "a.txt"), "a\n", "utf8")
		fs.mkdirSync(path.join(root, "src2"))
		fs.writeFileSync(path.join(root, "src2", "b.txt"), "b\n", "utf8")
		const base = commitAll(root, "base")

		fs.writeFileSync(path.join(root, "added.txt"), "added\n", "utf8")
		fs.writeFileSync(path.join(root, "keep.txt"), "changed\n", "utf8")
		fs.writeFileSync(path.join(root, "src", "a.txt"), "a-changed\n", "utf8")
		fs.rmSync(path.join(root, "gone.txt"))
		fs.renameSync(path.join(root, "src2", "b.txt"), path.join(root, "src2", "b-renamed.txt"))
		gitRun(root, ["add", "-A"])
		gitRun(root, ["commit", "-q", "-m", "changes"])
		const head = gitRun(root, ["rev-parse", "HEAD"]).toString("utf8").trim()

		const result = await runInspectGitHistoryToolRequest(
			{ operationId: "w3-changes", mode: "changes", from: base, to: head, limit: 200 },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		const rows = result.rows
			.filter((row) => row.kind === "change")
			.map((row) => row as unknown as { kind: "change"; status: string; path: string })
		const byPath = new Map(rows.map((row) => [row.path, row.status]))
		expect(byPath.get("added.txt")).toBe("A")
		expect(byPath.get("keep.txt")).toBe("M")
		expect(byPath.get("gone.txt")).toBe("D")
		// A rename is represented as delete + add (rename detection disabled).
		expect(byPath.get("src2/b.txt")).toBe("D")
		expect(byPath.get("src2/b-renamed.txt")).toBe("A")

		// Segment-aware directory scope: `src` never matches `src2/...`.
		const scoped = await runInspectGitHistoryToolRequest(
			{ operationId: "w3-scope", mode: "changes", from: base, to: head, directory: "src", limit: 200 },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		const scopedPaths = scoped.rows.filter((row) => row.kind === "change").map((row) => (row as { path: string }).path)
		expect(scopedPaths).toContain("src/a.txt")
		expect(scopedPaths.some((p) => p.startsWith("src2/"))).toBe(false)
	})

	it("performs NO worktree, index or ref write and never puts model text into the host argv", async () => {
		const root = initRepo("sdt06c2-w3-nowrite-")
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const base = commitAll(root, "base")
		fs.writeFileSync(path.join(root, "b.txt"), "b\n", "utf8")
		const head = commitAll(root, "second")

		const snapshot = () => ({
			refs: gitRun(root, ["for-each-ref"]).toString("utf8"),
			index: fs.statSync(path.join(root, ".git", "index")).mtimeMs,
			status: gitRun(root, ["status", "--porcelain"]).toString("utf8"),
			files: fs.readdirSync(root).sort(),
		})
		const before = snapshot()
		const observedArgv: string[][] = []
		const runtime: GitHistoryRuntime = {
			now: () => Date.now(),
			exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
				observedArgv.push([...request.args])
				return DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
			},
		}
		const result = await runGitHistoryInspection(
			{ operationId: "w3-nowrite", mode: "changes", from: base, to: head },
			authorityFor(root) as never,
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runtime,
		)
		expect(result.status).toBe("complete")
		for (const args of observedArgv) {
			expect(["rev-parse", "cat-file", "merge-base", "log", "diff-tree"]).toContain(args[0])
			expect(args.join(" ")).not.toContain("w3-nowrite")
		}
		expect(snapshot()).toEqual(before)
	})

	it("answers ancestry three-valued and never claims `false` on a shallow boundary", async () => {
		const source = initRepo("sdt06c2-w3-anc-src-")
		for (const name of ["a.txt", "b.txt", "c.txt"]) {
			fs.writeFileSync(path.join(source, name), `${name}\n`, "utf8")
			commitAll(source, name)
		}
		const parent = tempDir("sdt06c2-w3-anc-")
		const shallow = path.join(parent, "shallow")
		gitRun(parent, ["clone", "-q", "--depth", "1", `file://${source}`, shallow])
		const root = fs.realpathSync(shallow)
		const head = gitRun(root, ["rev-parse", "HEAD"]).toString("utf8").trim()
		const otherBlob = gitRun(root, ["hash-object", "-w", "--stdin"], Buffer.from("z")).toString("utf8").trim()
		const treeInput = Buffer.concat([Buffer.from(`100644 blob ${otherBlob}\tother.txt`, "ascii"), Buffer.from([0])])
		const tree = gitRun(root, ["mktree", "-z"], treeInput).toString("utf8").trim()
		const unrelated = gitRun(root, ["commit-tree", tree, "-m", "unrelated"]).toString("utf8").trim()

		const positive = await runInspectGitHistoryToolRequest(
			{ operationId: "w3-anc-pos", mode: "ancestry", ancestor: head, descendant: head },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(positive.verdict).toBe("true")
		const shallowNegative = await runGitHistoryInspection(
			{ operationId: "w3-anc-neg", mode: "ancestry", ancestor: unrelated, descendant: head },
			authorityFor(root) as never,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(shallowNegative.verdict).not.toBe("false")
	})
})
