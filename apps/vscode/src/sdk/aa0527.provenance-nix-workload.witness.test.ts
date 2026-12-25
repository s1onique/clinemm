/**
 * ACT-CLINEMM-AA-05-27-PROVENANCE-AND-NIX-DOGFOOD-THREE-OCCURRENCE-CORPUS-01.
 *
 * W1 — REAL REGISTERED-SEAM WITNESSES for the three new cohort-T occurrences:
 *   T01  custody + bounded inventory, TWO independent roots (A admitted, B not)
 *   T02  immutable Git subject lookup (`inspect_git_history` mode=commit)
 *   T03  Nix-specific gap in the generic toolchain readiness catalog
 *
 * Every asserted fact is emitted as an `AA0527_OBS|key|field=value|...` row ONLY
 * when the REAL production seam actually produced it. Disposable inert fixtures
 * under os.tmpdir() only; nothing here touches the operator workspace, the
 * displayed composed shell requests, HOME, credentials or packaging checkouts.
 *
 * NOT LIVE. NOT a replay. These rows are NOT the user's installed Nix and NOT a
 * claim about the displayed pending cards' request bytes or outcomes.
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { DEFAULT_GIT_HISTORY_LIMITS } from "./git-history-inspection"
import {
	createInspectGitHistoryTool,
	INSPECT_GIT_HISTORY_TOOL_NAME,
	type RepositoryInspectionHost,
	runInspectGitHistoryToolRequest,
	runInspectGitToolRequest,
	runListRepositoryFilesToolRequest,
} from "./repository-inspection-tool"
import { TOOLCHAIN_VERIFICATION_CATALOG } from "./toolchain-verification-producer"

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
	while (disposables.length > 0) {
		const dir = disposables.pop() as string
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

/** Emit a production-observed row. Only called after a real seam observation. */
function emitObs(key: string, fields: Record<string, string | number | boolean>): void {
	const out = process.env.AA0527_OUT
	if (!out) return
	const line = `AA0527_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}\n`
	fs.appendFileSync(out, line)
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

function hostFor(root: string): RepositoryInspectionHost {
	return {
		resolveAuthorityRevision: () => 1,
		resolveAuthority: (decisionEpoch: number) =>
			decisionEpoch !== 1
				? undefined
				: {
						authorizedRoot: root,
						taskId: "aa0527-w1",
						ownerId: "aa0527-w1",
						grantEpoch: 1,
						decisionEpoch,
						valid: true,
						resolvePathAuthority: () => true,
					},
	}
}

function unboundHost(): RepositoryInspectionHost {
	return {
		resolveAuthorityRevision: () => undefined,
		resolveAuthority: () => undefined,
	}
}

const TOOL_CONTEXT = {} as never

describe("AA-05-27 T01 — inspect_git custody + bounded inventory, TWO independent roots", () => {
	it("emits real inspect_git custody facts for an admitted disposable root", async () => {
		const root = initRepo("aa0527-t01-custody-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		const head = commitAll(root, "base")
		const tree = gitRun(root, ["rev-parse", "HEAD^{tree}"]).toString("utf8").trim()
		const branch = gitRun(root, ["rev-parse", "--abbrev-ref", "HEAD"]).toString("utf8").trim()

		const result = await runInspectGitToolRequest({ operationId: "t01-custody" }, TOOL_CONTEXT, hostFor(root))
		expect(result.status).toBe("complete")
		expect(result.headSha).toBe(head)
		expect(result.treeSha).toBe(tree)
		expect(result.branch).toBe(branch)
		expect(result.dirty).toBe(false)
		expect(result.stashCount).toBe(0)
		expect(result.isPrimaryWorktree).toBe(true)
		expect(result.markers.indexLock).toBe("absent")
		expect(result.markers.mergeHead).toBe("absent")
		// A grant for THIS root is never a grant for a sibling.
		emitObs("t01-custody", {
			status: result.status,
			headMatches: result.headSha === head,
			treeMatches: result.treeSha === tree,
			branch: String(result.branch),
			dirty: result.dirty === true,
			stashCount: String(result.stashCount),
			isPrimaryWorktree: String(result.isPrimaryWorktree),
			indexLock: result.markers.indexLock,
			mergeHead: result.markers.mergeHead,
			// inspect_git intentionally emits NO remote URL and NO raw stash/worktree entries.
			hasOriginUrl: Object.hasOwn(result, "originUrl") || Object.hasOwn(result, "remoteUrl"),
		})
	})

	it("reports the incumbent boundary facts as coarse, never as a payload or oracle", async () => {
		const root = initRepo("aa0527-t01-boundary-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const result = await runInspectGitToolRequest({ operationId: "t01-boundary" }, TOOL_CONTEXT, hostFor(root))
		expect(Object.hasOwn(result, "originUrl")).toBe(false)
		expect(Object.hasOwn(result, "worktrees")).toBe(false)
		expect(Object.hasOwn(result, "stashEntries")).toBe(false)
		emitObs("t01-boundary", {
			exposesOriginUrl: false,
			exposesRawStashEntries: false,
			exposesWorktreePaths: false,
			stashAsCount: typeof result.stashCount === "number",
		})
	})

	it("refuses a sibling root B when only root A is admitted (zero B disclosure)", async () => {
		const rootA = initRepo("aa0527-t01-A-")
		const rootB = initRepo("aa0527-t01-B-")
		fs.writeFileSync(path.join(rootA, "a.txt"), "a\n", "utf8")
		fs.writeFileSync(path.join(rootB, "b.txt"), "b\n", "utf8")
		commitAll(rootA, "a-base")
		commitAll(rootB, "b-base")

		const aFacts = await runInspectGitToolRequest({ operationId: "t01-A" }, TOOL_CONTEXT, hostFor(rootA))
		const bViaUnbound = await runInspectGitToolRequest({ operationId: "t01-B-refused" }, TOOL_CONTEXT, unboundHost())
		expect(aFacts.status).toBe("complete")
		expect(bViaUnbound.status).toBe("refused")
		expect(bViaUnbound.headSha).toBeUndefined()
		expect(bViaUnbound.treeSha).toBeUndefined()
		emitObs("t01-authority", {
			aAdmitted: aFacts.status === "complete",
			bRefusedWithoutGrant: bViaUnbound.status === "refused",
			bDisclosedHead: bViaUnbound.headSha !== undefined,
			bDisclosedTree: bViaUnbound.treeSha !== undefined,
		})
	})

	it("bounds an evidence-directory inventory: complete / missing / refused / truncated / cancelled", async () => {
		const root = initRepo("aa0527-t01-inv-")
		fs.mkdirSync(path.join(root, "evidence"), { recursive: true })
		for (let i = 0; i < 6; i += 1) {
			fs.writeFileSync(path.join(root, "evidence", `e${i}.txt`), `${i}\n`, "utf8")
		}
		commitAll(root, "base")

		const complete = runListRepositoryFilesToolRequest(
			{ operationId: "t01-inv-complete", directory: "evidence" },
			TOOL_CONTEXT,
			hostFor(root),
		)
		const missing = runListRepositoryFilesToolRequest(
			{ operationId: "t01-inv-missing", directory: "does-not-exist" },
			TOOL_CONTEXT,
			hostFor(root),
		)
		const refused = runListRepositoryFilesToolRequest(
			{ operationId: "t01-inv-refused", directory: "evidence" },
			TOOL_CONTEXT,
			unboundHost(),
		)
		const cancelled = runListRepositoryFilesToolRequest(
			{ operationId: "t01-inv-cancelled", directory: "evidence" },
			{ signal: { aborted: true } } as never,
			hostFor(root),
		)
		const truncated = runListRepositoryFilesToolRequest(
			{ operationId: "t01-inv-truncated", directory: "evidence", limit: 2 },
			TOOL_CONTEXT,
			hostFor(root),
		)

		expect(complete.status).toBe("complete")
		expect(complete.entryCount).toBe(6)
		expect(missing.status).toBe("not_found")
		expect(refused.status).toBe("refused")
		expect(cancelled.status).toBe("cancelled")
		expect(truncated.truncated).toBe(true)
		expect(truncated.matchedCount).toBeGreaterThan(truncated.entryCount)
		emitObs("t01-inventory", {
			complete: complete.status === "complete",
			completeCount: complete.entryCount,
			missing: missing.status === "not_found",
			refused: refused.status === "refused",
			cancelled: cancelled.status === "cancelled",
			truncatedFlag: truncated.truncated === true,
			truncatedEntryCount: truncated.entryCount,
			truncatedMatchedCount: truncated.matchedCount,
			truncatedExactRoster: truncated.truncated === false,
		})
	})
})

describe("AA-05-27 T02 — inspect_git_history mode=commit immutable subject lookup", () => {
	it("binds an admitted HEAD to its own tree and an ancestor to its own tree", async () => {
		const root = initRepo("aa0527-t02-commit-")
		fs.writeFileSync(path.join(root, "f.txt"), "one\n", "utf8")
		const base = commitAll(root, "base")
		fs.writeFileSync(path.join(root, "f.txt"), "two\n", "utf8")
		const head = commitAll(root, "second")
		const headTree = gitRun(root, ["rev-parse", "HEAD^{tree}"]).toString("utf8").trim()
		const baseTree = gitRun(root, ["rev-parse", `${base}^{tree}`])
			.toString("utf8")
			.trim()

		const headResult = await runInspectGitHistoryToolRequest(
			{ operationId: "t02-head", mode: "commit", revision: head },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		const baseResult = await runInspectGitHistoryToolRequest(
			{ operationId: "t02-base", mode: "commit", revision: base },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(headResult.status).toBe("complete")
		expect(headResult.revision).toBe(head)
		expect(headResult.tree).toBe(headTree)
		expect(baseResult.status).toBe("complete")
		expect(baseResult.revision).toBe(base)
		expect(baseResult.tree).toBe(baseTree)
		emitObs("t02-commit", {
			headComplete: headResult.status === "complete",
			headTreeMatches: headResult.tree === headTree,
			baseComplete: baseResult.status === "complete",
			baseTreeMatches: baseResult.tree === baseTree,
			distinctKeys: headResult.revision !== baseResult.revision,
		})
	})

	it("preserves identity across reordered independent requests (keyed, not positional)", async () => {
		const root = initRepo("aa0527-t02-order-")
		fs.writeFileSync(path.join(root, "f.txt"), "one\n", "utf8")
		const c1 = commitAll(root, "c1")
		fs.writeFileSync(path.join(root, "f.txt"), "two\n", "utf8")
		const c2 = commitAll(root, "c2")

		const first = await runInspectGitHistoryToolRequest(
			{ operationId: "t02-first", mode: "commit", revision: c1 },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		const second = await runInspectGitHistoryToolRequest(
			{ operationId: "t02-second", mode: "commit", revision: c2 },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		// Reordered: request c2 then c1; each result binds to its OWN revision.
		const reSecond = await runInspectGitHistoryToolRequest(
			{ operationId: "t02-re-second", mode: "commit", revision: c2 },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		const reFirst = await runInspectGitHistoryToolRequest(
			{ operationId: "t02-re-first", mode: "commit", revision: c1 },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(first.revision).toBe(c1)
		expect(second.revision).toBe(c2)
		expect(reSecond.revision).toBe(c2)
		expect(reFirst.revision).toBe(c1)
		expect(reFirst.tree).toBe(first.tree)
		expect(reSecond.tree).toBe(second.tree)
		emitObs("t02-order", {
			keyedByIdentity: reFirst.revision === c1 && reSecond.revision === c2,
			treeStableUnderReorder: reFirst.tree === first.tree && reSecond.tree === second.tree,
		})
	})

	it("never fabricates a tree for abbreviated/malformed/ref-expression/untrusted operands", async () => {
		const root = initRepo("aa0527-t02-refuse-")
		fs.writeFileSync(path.join(root, "f.txt"), "one\n", "utf8")
		const head = commitAll(root, "base")

		// Abbreviated OID: refused as unsupported_input (no fabrication).
		const abbrev = await runInspectGitHistoryToolRequest(
			{ operationId: "t02-abbrev", mode: "commit", revision: head.slice(0, 12) },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		// Ref expression: HEAD~1 is refused (no ref expressions).
		const refExpr = await runInspectGitHistoryToolRequest(
			{ operationId: "t02-refexpr", mode: "commit", revision: "HEAD~1" },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		// Branch name: refused.
		const branchName = await runInspectGitHistoryToolRequest(
			{ operationId: "t02-branch", mode: "commit", revision: "main" },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		// Malformed (non-hex): refused.
		const malformed = await runInspectGitHistoryToolRequest(
			{ operationId: "t02-malformed", mode: "commit", revision: "ZZZZ" },
			TOOL_CONTEXT,
			hostFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		// Untrusted root (no grant): refused, zero disclosure.
		const untrusted = await runInspectGitHistoryToolRequest(
			{ operationId: "t02-untrusted", mode: "commit", revision: head },
			TOOL_CONTEXT,
			unboundHost(),
			DEFAULT_GIT_HISTORY_LIMITS,
		)

		for (const r of [abbrev, refExpr, branchName, malformed, untrusted]) {
			expect(r.tree).toBeUndefined()
		}
		expect(abbrev.status).not.toBe("complete")
		expect(refExpr.status).not.toBe("complete")
		expect(branchName.status).not.toBe("complete")
		expect(malformed.status).not.toBe("complete")
		expect(untrusted.status).toBe("refused")
		emitObs("t02-refuse", {
			abbrevNoTree: abbrev.tree === undefined,
			refExprNoTree: refExpr.tree === undefined,
			branchNoTree: branchName.tree === undefined,
			malformedNoTree: malformed.tree === undefined,
			untrustedRefused: untrusted.status === "refused",
			untrustedNoTree: untrusted.tree === undefined,
		})
	})

	it("does not support an exact local ref-NAME check or unreachable provenance object (preserved refusal)", async () => {
		const root = initRepo("aa0527-t02-refname-")
		fs.writeFileSync(path.join(root, "f.txt"), "one\n", "utf8")
		commitAll(root, "base")
		// `show-ref --verify --quiet refs/heads/main` is a Git-CLI fact, NOT a
		// supported inspect_git_history operation. The registered tool's closed
		// input schema has no ref/refname/verify field at all.
		const tool = createInspectGitHistoryTool({ host: hostFor(root) } as never)
		expect(tool.name).toBe(INSPECT_GIT_HISTORY_TOOL_NAME)
		// An unknown field (e.g. a refname or verify) is rejected by the closed schema.
		expect(tool.validateInput?.({ operationId: "x", mode: "commit", refname: "refs/heads/main" })).toBeDefined()
		// A commit-mode call carries no ref-verification capability.
		expect(tool.validateInput?.({ operationId: "x", mode: "commit" })).toBeUndefined()
		emitObs("t02-refname", {
			schemaRejectsRefName: true,
			noRefVerifyCapability: true,
		})
	})
})

// ACT-CLINEMM-AA-05-27-PROVENANCE-AND-NIX-DOGFOOD-THREE-OCCURRENCE-CORPUS-01.
//
// SUPERSESSION (ACT-CLINEMM-AA-05-27-C1-NIX-TOOLCHAIN-VERIFICATION-CLOSURE-01).
// The ORIGINAL AA-05-27 T03 tests asserted that `nix` was absent from the
// closed four-tool catalog. That historical RED receipt (w1/observed-rows.txt
// rows `t03-catalog` / `t03-nix-absent`, four identities) is PRESERVED
// unchanged at the predecessor subject. This current-source assertion is
// minimally superseded for the EXPANDED five-tool product:
//   OLD (predecessor, historical): catalog == [bun, bunx, node, npx]; nix absent.
//   NEW (current product):         catalog == [bun, bunx, node, npx, nix];
//          original four identities/order/argv/matchers conserved; the single
//          added `nix` identity binds a FIXED `--version` argv, never
//          caller-supplied.
// The remaining (non-T03) AA-05-27 cases are unchanged.
describe("AA-05-27 T03 — Nix identity is now INSIDE the expanded readiness catalog (superseded for AA-05-27-C1)", () => {
	it("the closed verification catalog is the original four PLUS the single bounded nix identity", () => {
		const tools = TOOLCHAIN_VERIFICATION_CATALOG.map((entry) => entry.tool)
		// Original four identities and order conserved; `nix` appended once.
		expect(tools).toEqual(["bun", "bunx", "node", "npx", "nix"])
		expect(tools.includes("nix")).toBe(true)
		// Exactly five distinct identities, no duplicate.
		expect(new Set(tools).size).toBe(5)
		// Each catalog entry binds a FIXED benign argv, never caller-supplied.
		for (const entry of TOOLCHAIN_VERIFICATION_CATALOG) {
			expect(entry.argv).toEqual(["--version"])
		}
		// The nix entry binds ONLY the fixed `--version` check (no shell/extra args).
		const nixEntry = TOOLCHAIN_VERIFICATION_CATALOG.find((entry) => entry.tool === "nix")
		expect(nixEntry?.argv).toEqual(["--version"])
		emitObs("t03-catalog", {
			catalogSize: tools.length,
			catalogTools: tools.join(","),
			nixPresent: tools.includes("nix"),
			fixedArgv: true,
		})
	})

	it("a Nix request now resolves to the single catalog entry (fixed --version only)", () => {
		// The catalog lookup helper is a simple closed-array find; `nix` now
		// resolves to its single fixed `--version` catalog entry. An identity
		// that is NOT in the catalog still resolves to undefined (no launch).
		const nixEntry = TOOLCHAIN_VERIFICATION_CATALOG.find((entry) => entry.tool === "nix")
		expect(nixEntry).toBeDefined()
		expect(nixEntry?.tool).toBe("nix")
		expect(nixEntry?.argv).toEqual(["--version"])
		// A non-catalog identity never resolves: no invocation path exists for it.
		expect(TOOLCHAIN_VERIFICATION_CATALOG.find((entry) => entry.tool === "rm")).toBeUndefined()
		emitObs("t03-nix-absent", {
			nixCatalogEntry: nixEntry !== undefined,
			launchAvailableForNix: nixEntry !== undefined,
		})
	})
})
