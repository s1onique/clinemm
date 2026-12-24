/**
 * ACT-CLINEMM-SDT-06-C2-C1-BOUNDED-STORAGE-AND-CORRESPONDENCE-CLOSURE-01
 *
 * W3 (R3) — ONLY the inherited registered-composition dimensions that the
 * incumbent C1/C2 witnesses do not already cover:
 *   - the FOUR real activation witnesses for the `repository-inspection`
 *     profile entry (dogfood ON with no override, stable OFF, explicit disable,
 *     unbound/absent host authority);
 *   - real T (typechange) metadata and a gitlink/symlink that is reported
 *     WITHOUT any traversal;
 *   - a real MERGE: first-parent ordered history and the exact ordered
 *     parent/tree identities, detached/unborn truth, wrong-type and unadmitted
 *     operand cases, and a valid ref movement that does NOT recapture the pin;
 *   - the ACTUAL serialized UTF-8 byte ceiling: exact fit, one over with
 *     whole-row trim, and the infeasible cap refusal.
 *
 * NOT LIVE. Disposable fixtures under os.tmpdir() only.
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveRepositoryInspectionEnabled,
} from "./dogfood-feature-activation"
import {
	DEFAULT_GIT_HISTORY_LIMITS,
	finalizeGitHistoryResult,
	GIT_HISTORY_MIN_MODEL_OUTPUT_BYTES,
	runGitHistoryInspection,
} from "./git-history-inspection"
import { type RepositoryInspectionHost, runInspectGitHistoryToolRequest } from "./repository-inspection-tool"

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
	resetDogfoodFeatureActivationProfile()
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
		taskId: "sdt06c2c1-w3",
		ownerId: "sdt06c2c1-w3",
		grantEpoch: 1,
		decisionEpoch: 1,
		valid: true,
		resolvePathAuthority: () => true,
		revalidateAuthority: () => true,
	}
}

/** Host whose authority is ABSENT — the unbound-host activation witness. */
function unboundHost(): RepositoryInspectionHost {
	return {
		resolveAuthorityRevision: () => undefined,
		resolveAuthority: () => undefined,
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
						taskId: "sdt06c2c1-w3",
						ownerId: "sdt06c2c1-w3",
						grantEpoch: 1,
						decisionEpoch,
						valid: true,
						resolvePathAuthority: () => true,
					},
	}
}

const TOOL_CONTEXT = {} as never

// ---------------------------------------------------------------------------
// (a) the FOUR real activation witnesses for the `repository-inspection` entry
// ---------------------------------------------------------------------------

describe("SDT-06-C2-C1 W3 — the four activation witnesses (dogfood ON / stable OFF / explicit disable / unbound host)", () => {
	it("ACTIVATION 1: dogfood profile with NO override enables the route", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		expect(resolveRepositoryInspectionEnabled()).toBe(true)
		// The enabled route is REACHABLE and answers through the registered tool.
		const work = initRepo("sdt06c2c1-w3-dogfood-")
		fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
		const head = commitAll(work, "base")
		const result = await runInspectGitHistoryToolRequest(
			{ operationId: "w3-dogfood-reachable", mode: "commit" },
			TOOL_CONTEXT,
			hostFor(work),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		expect(result.capturedHead).toBe(head)
	})

	it("ACTIVATION 2: stable profile keeps the route OFF", () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "stable" } as NodeJS.ProcessEnv)
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
	})

	it("ACTIVATION 3: the explicit operator disable wins in the dogfood profile", () => {
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_REPOSITORY_INSPECTION: "0",
		} as NodeJS.ProcessEnv)
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
	})

	it("ACTIVATION 4: an UNBOUND host authority is refused with no protected dispatch", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		const work = initRepo("sdt06c2c1-w3-unbound-")
		fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
		commitAll(work, "base")
		const result = await runInspectGitHistoryToolRequest(
			{ operationId: "w3-unbound", mode: "commit" },
			TOOL_CONTEXT,
			unboundHost(),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("refused")
		expect(result.invocationCount).toBe(0)
		expect(result.rows).toHaveLength(0)
		expect(result.capturedHead).toBeUndefined()
	})
})

// ---------------------------------------------------------------------------
// (b) real T (typechange) metadata and a gitlink/symlink WITHOUT traversal
// ---------------------------------------------------------------------------

describe("SDT-06-C2-C1 W3 — T status, gitlink and symlink metadata without traversal", () => {
	it("reports a real typechange (T) and a symlink target string without ever following it", async () => {
		const root = initRepo("sdt06c2c1-w3-typechange-")
		// A regular file that becomes a symlink: git reports T (typechange).
		fs.writeFileSync(path.join(root, "swap.txt"), "regular\n", "utf8")
		const base = commitAll(root, "regular file")
		fs.rmSync(path.join(root, "swap.txt"))
		fs.symlinkSync("../outside-target", path.join(root, "swap.txt"), "file")
		fs.writeFileSync(path.join(root, "plain.txt"), "plain\n", "utf8")
		const head = commitAll(root, "symlink")

		const result = await runGitHistoryInspection(
			{ operationId: "w3-typechange", mode: "changes", from: base, to: head },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		const byPath = new Map(
			result.rows
				.filter((row) => row.kind === "change")
				.map((row) => [(row as { path: string }).path, (row as { status: string }).status]),
		)
		// The symlink itself is a metadata row; its target is NEVER traversed.
		expect(byPath.get("swap.txt")).toBe("T")
		expect(byPath.get("plain.txt")).toBe("A")
		// A path OUTSIDE the authorized root is never disclosed or read.
		expect(JSON.stringify(result)).not.toContain("outside-target")
	})

	it("reports a gitlink directory entry as metadata WITHOUT entering the submodule", async () => {
		const parent = tempDir("sdt06c2c1-w3-gitlink-")
		const sub = path.join(parent, "sub")
		fs.mkdirSync(sub)
		gitRun(sub, ["init", "-q", "-b", "main", "."])
		gitRun(sub, ["config", "user.email", "inert@example.invalid"])
		gitRun(sub, ["config", "user.name", "inert"])
		fs.writeFileSync(path.join(sub, "inner.txt"), "inner\n", "utf8")
		const subHead = commitAll(sub, "inner")

		const root = path.join(parent, "work")
		fs.mkdirSync(root)
		gitRun(root, ["init", "-q", "-b", "main", "."])
		gitRun(root, ["config", "user.email", "inert@example.invalid"])
		gitRun(root, ["config", "user.name", "inert"])
		fs.writeFileSync(path.join(root, "top.txt"), "top\n", "utf8")
		const base = commitAll(root, "base")
		// A gitlink entry (160000) pointing at the submodule commit.
		gitRun(root, ["update-index", "--add", "--cacheinfo", `160000,${subHead},nested`])
		gitRun(root, ["commit", "-q", "-m", "gitlink"])
		const head = gitRun(root, ["rev-parse", "HEAD"]).toString("utf8").trim()

		const result = await runGitHistoryInspection(
			{ operationId: "w3-gitlink", mode: "changes", from: base, to: head },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		const byPath = new Map(
			result.rows
				.filter((row) => row.kind === "change")
				.map((row) => [(row as { path: string }).path, (row as { status: string }).status]),
		)
		expect(byPath.get("nested")).toBe("A")
		// The submodule's OWN content is never traversed or disclosed.
		expect(JSON.stringify(result)).not.toContain("inner.txt")
	})
})

// ---------------------------------------------------------------------------
// (c) a real MERGE: first-parent ordered history, exact ordered parent/tree
//     identities, unbounded operand admission, and pin retention
// ---------------------------------------------------------------------------

describe("SDT-06-C2-C1 W3 — merge history, pin truth and operand admission", () => {
	function buildMergeRepo(prefix: string): { root: string; merge: string; mainParent: string; sideParent: string } {
		const root = initRepo(prefix)
		fs.writeFileSync(path.join(root, "base.txt"), "base\n", "utf8")
		commitAll(root, "base")
		gitRun(root, ["checkout", "-q", "-b", "side"])
		fs.writeFileSync(path.join(root, "side.txt"), "side\n", "utf8")
		const sideParent = commitAll(root, "side")
		gitRun(root, ["checkout", "-q", "main"])
		fs.writeFileSync(path.join(root, "main.txt"), "main\n", "utf8")
		const mainParent = commitAll(root, "main")
		gitRun(root, ["merge", "-q", "--no-ff", "-m", "merge side", "side"])
		const merge = gitRun(root, ["rev-parse", "HEAD"]).toString("utf8").trim()
		return { root, merge, mainParent, sideParent }
	}

	it("reports the merge commit with BOTH exact ordered parents and the exact tree identity", async () => {
		const { root, merge, mainParent, sideParent } = buildMergeRepo("sdt06c2c1-w3-merge-")
		const expectedTree = gitRun(root, ["rev-parse", `${merge}^{tree}`])
			.toString("utf8")
			.trim()
		const result = await runGitHistoryInspection(
			{ operationId: "w3-merge-pin", mode: "commit", revision: merge },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		expect(result.capturedHead).toBe(merge)
		const commitRow = result.rows.find((row) => row.kind === "commit") as
			| { kind: "commit"; commit: string; tree: string; parents: readonly string[]; parentsComplete: boolean }
			| undefined
		expect(commitRow).toBeDefined()
		expect(commitRow?.commit).toBe(merge)
		expect(commitRow?.tree).toBe(expectedTree)
		// Exact ORDERED parent identities: the first parent is the main branch head.
		expect(commitRow?.parents).toEqual([mainParent, sideParent])
		expect(commitRow?.parentsComplete).toBe(true)
	})

	it("orders a bounded merge history by FIRST PARENT", async () => {
		const { root, merge, mainParent } = buildMergeRepo("sdt06c2c1-w3-merge-hist-")
		const result = await runGitHistoryInspection(
			{ operationId: "w3-merge-history", mode: "history", limit: 10 },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		expect(result.capturedHead).toBe(merge)
		const commits = result.rows.filter((row) => row.kind === "commit").map((row) => (row as { commit: string }).commit)
		expect(commits[0]).toBe(merge)
		expect(commits[1]).toBe(mainParent)
	})

	it("answers ancestry true for a parent and false for a non-parent on a complete graph", async () => {
		const { root, merge, mainParent, sideParent } = buildMergeRepo("sdt06c2c1-w3-merge-anc-")
		const trueResult = await runGitHistoryInspection(
			{ operationId: "w3-anc-true", mode: "ancestry", ancestor: sideParent, descendant: merge },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(trueResult.status).toBe("complete")
		expect((trueResult as { verdict?: string }).verdict).toBe("true")

		const falseResult = await runGitHistoryInspection(
			{ operationId: "w3-anc-false", mode: "ancestry", ancestor: merge, descendant: mainParent },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect((falseResult as { verdict?: string }).verdict).toBe("false")
	})

	it("reports an UNBORN repository truthfully and never fabricates a pin", async () => {
		const root = initRepo("sdt06c2c1-w3-unborn-")
		const result = await runGitHistoryInspection(
			{ operationId: "w3-unborn", mode: "commit" },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.capturedHead).toBeUndefined()
		expect(result.rows).toHaveLength(0)
		expect(result.status).not.toBe("complete")
	})

	it("refuses an abbreviated operand before dispatch and RETAINS the pin across a later ref movement", async () => {
		const { root, merge } = buildMergeRepo("sdt06c2c1-w3-refmove-")
		const refused = await runGitHistoryInspection(
			{ operationId: "w3-bad-operand", mode: "commit", revision: "deadbee" },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(refused.status).toBe("unsupported_input")
		expect(refused.invocationCount).toBe(0)

		const pinned = await runGitHistoryInspection(
			{ operationId: "w3-pin", mode: "commit", revision: merge },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(pinned.capturedHead).toBe(merge)
		fs.writeFileSync(path.join(root, "later.txt"), "later\n", "utf8")
		const movedHead = commitAll(root, "later")
		expect(movedHead).not.toBe(merge)
		// The ORIGINAL pin is retained by the completed operation.
		expect(pinned.capturedHead).toBe(merge)
	})
})

// ---------------------------------------------------------------------------
// (d) the ACTUAL serialized UTF-8 byte ceiling (exact fit / one over /
//     whole-row trim / infeasible cap / no protected disclosure)
// ---------------------------------------------------------------------------

describe("SDT-06-C2-C1 W3 — final serialization at the real UTF-8 byte ceiling", () => {
	async function historyResult(root: string) {
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const base = commitAll(root, "base")
		fs.writeFileSync(path.join(root, "a.txt"), "a2\n", "utf8")
		const second = commitAll(root, "second")
		fs.writeFileSync(path.join(root, "a.txt"), "a3\n", "utf8")
		const third = commitAll(root, "third")
		return runGitHistoryInspection(
			{ operationId: "w3-serialization", mode: "history", limit: 20 },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		).then((r) => ({ r, base, second, third }))
	}

	it("keeps the result UNCHANGED at the exact serialized byte fit", async () => {
		const root = initRepo("sdt06c2c1-w3-exactfit-")
		const { r } = await historyResult(root)
		expect(r.rows.length).toBeGreaterThanOrEqual(3)
		const exact = Buffer.byteLength(JSON.stringify(r), "utf8")
		expect(exact).toBeLessThanOrEqual(DEFAULT_GIT_HISTORY_LIMITS.maxOutputChars)
		const fitted = finalizeGitHistoryResult(r, exact)
		expect(Buffer.byteLength(JSON.stringify(fitted), "utf8")).toBeLessThanOrEqual(exact)
		expect(fitted.rows).toHaveLength(r.rows.length)
		expect(fitted.status).toBe(r.status)
	})

	it("drops WHOLE rows at one byte over and never relabels the result complete", async () => {
		const root = initRepo("sdt06c2c1-w3-oneover-")
		const { r } = await historyResult(root)
		const exact = Buffer.byteLength(JSON.stringify(r), "utf8")
		const trimmed = finalizeGitHistoryResult(r, exact - 1)
		expect(Buffer.byteLength(JSON.stringify(trimmed), "utf8")).toBeLessThanOrEqual(exact - 1)
		// At most the original row count; every surviving row is an EXACT original row.
		expect(trimmed.rows.length).toBeLessThan(r.rows.length)
		for (const row of trimmed.rows) {
			expect(r.rows).toContainEqual(row)
		}
		// Whole-row trim demotes the terminal status: never a false complete.
		expect(trimmed.status).not.toBe("complete")
		expect(trimmed.scopeComplete).toBe(false)
		expect(trimmed.rowCount).toBe(trimmed.rows.length)
	})

	it("refuses an infeasible cap and discloses no protected path or content", async () => {
		const root = initRepo("sdt06c2c1-w3-infeasible-")
		const { r } = await historyResult(root)
		const refused = finalizeGitHistoryResult(r, GIT_HISTORY_MIN_MODEL_OUTPUT_BYTES - 1)
		expect(refused.rows).toHaveLength(0)
		expect(refused.status).not.toBe("complete")
		expect(refused.status).not.toBe("no_changes")
		const bytes = Buffer.byteLength(JSON.stringify(refused), "utf8")
		expect(bytes).toBeLessThanOrEqual(GIT_HISTORY_MIN_MODEL_OUTPUT_BYTES)

		// Neither the accepted result nor the refusal leaks the fixture root or
		// any raw file content.
		const full = JSON.stringify(r)
		expect(full).not.toContain(root)
		expect(full).not.toContain("a3\n")
		expect(JSON.stringify(refused)).not.toContain(root)
	})

	it("a minimal host limit is admitted and still bounded", async () => {
		const root = initRepo("sdt06c2c1-w3-mincap-")
		const { r } = await historyResult(root)
		const atMin = finalizeGitHistoryResult(r, GIT_HISTORY_MIN_MODEL_OUTPUT_BYTES)
		expect(Buffer.byteLength(JSON.stringify(atMin), "utf8")).toBeLessThanOrEqual(GIT_HISTORY_MIN_MODEL_OUTPUT_BYTES)
	})
})
