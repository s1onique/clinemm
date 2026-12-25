/**
 * ACT-CLINEMM-AA-05-29-SESSION-EVIDENCE-PUBLICATION-TWO-OCCURRENCE-CORPUS-01.
 *
 * W1 — REAL REGISTERED-SEAM WITNESSES for the two new cohort-U occurrences:
 *   U01  repository identity / cleanliness snapshot + task-bound evidence
 *        publication to the host session-owned evidence directory E
 *   U02  workspace write probe (whether A accepts a repository-identity artifact)
 *
 * Every asserted fact is emitted as an `AA0529_OBS|key|field=value|...` row ONLY
 * when the REAL production seam actually produced it. Disposable inert fixtures
 * under os.tmpdir() only; nothing here touches the operator workspace, the
 * displayed composed shell requests, HOME, credentials or packaging checkouts.
 *
 * NOT LIVE. NOT a replay. These rows are NOT the user's installed evidence and
 * NOT a claim about the displayed pending cards' request bytes or outcomes.
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { type RepositoryInspectionHost, runInspectGitToolRequest } from "./repository-inspection-tool"
import { closeTWLEvidenceLocationGrants, openTWLEvidenceLocation } from "./task-work-ledger/evidence-location"
import { TWL_EVIDENCE_LOCATION_NOTICE } from "./task-work-ledger/ledger-tool"
import { buildTaskEvidenceViewTool } from "./task-work-ledger/task-evidence-tool"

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
	closeTWLEvidenceLocationGrants()
	while (disposables.length > 0) {
		const dir = disposables.pop() as string
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

/** Emit a production-observed row. Only called after a real seam observation. */
function emitObs(key: string, fields: Record<string, string | number | boolean>): void {
	const out = process.env.AA0529_OUT
	if (!out) return
	const line = `AA0529_OBS|${key}|${Object.entries(fields)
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
						taskId: "aa0529-w1",
						ownerId: "aa0529-w1",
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

describe("AA-05-29 U1 — corpus conservation (independent readback of the committed successor ledger)", () => {
	it("the committed successor ledger carries 88 unchanged predecessor rows plus 2 distinct U rows = 90", () => {
		const repoRoot = fs.realpathSync(path.resolve(process.cwd(), "../.."))
		const successorPath = path.join(
			repoRoot,
			".factory/evidence/ACT-CLINEMM-AA-05-29-SESSION-EVIDENCE-PUBLICATION-TWO-OCCURRENCE-CORPUS-01/w0/workload-ledger.json",
		)
		const predecessorPath = path.join(
			repoRoot,
			".factory/evidence/ACT-CLINEMM-AA-05-27-PROVENANCE-AND-NIX-DOGFOOD-THREE-OCCURRENCE-CORPUS-01/w0/workload-ledger.json",
		)
		const successor = JSON.parse(fs.readFileSync(successorPath, "utf8")) as {
			occurrences: Array<{ key: string; cohort: string }>
		}
		const predecessor = JSON.parse(fs.readFileSync(predecessorPath, "utf8")) as {
			occurrences: Array<{ key: string; cohort: string }>
		}
		const rows = successor.occurrences
		const keys = new Set(rows.map((r) => r.key))
		const uRows = rows.filter((r) => r.cohort === "U").map((r) => r.key)
		const predecessorConserved = JSON.stringify(rows.slice(0, 88)) === JSON.stringify(predecessor.occurrences)
		expect(rows.length).toBe(90)
		expect(keys.size).toBe(90)
		expect(uRows).toEqual(["U01", "U02"])
		expect(predecessorConserved).toBe(true)
		emitObs("u1-corpus", {
			rows: rows.length,
			uniqueKeys: keys.size,
			predecessorRows: 88,
			appendedRows: rows.length - 88,
			cohortU: uRows.length,
			predecessorConserved,
		})
	})
})

describe("AA-05-29 U3 — observation is not mutation authority", () => {
	it("the incumbent evidence notice declares observation-not-mutation and the grant carries no write primitive", () => {
		const notice = TWL_EVIDENCE_LOCATION_NOTICE
		expect(notice.includes("Observation authority is not mutation authority")).toBe(true)
		expect(notice.includes("never grants permission to create or modify anything")).toBe(true)
		const sessionsDir = tempDir("aa0529-u3-")
		const result = openTWLEvidenceLocation({ sessionId: "aa0529u3", sessionsDir })
		expect(result.kind).toBe("granted")
		const keys = result.kind === "granted" ? Object.keys(result.location) : []
		const observationOnly = keys.includes("roots") && keys.includes("dispose") && !keys.includes("write")
		emitObs("u3-observation", {
			noticeSaysNotMutation: notice.includes("Observation authority is not mutation authority"),
			observationOnlyShape: observationOnly,
			mutationAdmittedByObservation: !observationOnly,
		})
	})
})

describe("AA-05-29 U2 — inspect_git truthful custody", () => {
	it("establishes CLEAN for a clean admitted disposable root (booleans, no exact porcelain count)", async () => {
		const root = initRepo("aa0529-u2-clean-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		const head = commitAll(root, "base")
		const tree = gitRun(root, ["rev-parse", "HEAD^{tree}"]).toString("utf8").trim()
		const branch = gitRun(root, ["rev-parse", "--abbrev-ref", "HEAD"]).toString("utf8").trim()

		const result = await runInspectGitToolRequest({ operationId: "u2-clean" }, TOOL_CONTEXT, hostFor(root))
		expect(result.status).toBe("complete")
		expect(result.headSha).toBe(head)
		expect(result.treeSha).toBe(tree)
		expect(result.branch).toBe(branch)
		expect(result.dirty).toBe(false)
		expect(result.staged).toBe(false)
		expect(result.unstaged).toBe(false)
		expect(result.untracked).toBe(false)
		emitObs("u2-clean", {
			status: result.status,
			dirty: result.dirty === true,
			staged: result.staged === true,
			unstaged: result.unstaged === true,
			untracked: result.untracked === true,
			establishesClean:
				result.status === "complete" &&
				result.dirty === false &&
				result.staged === false &&
				result.unstaged === false &&
				result.untracked === false,
			// The incumbent inspect_git emits booleans + stash/worktree COUNTS:
			// it exposes NO exact porcelain line count and NO raw porcelain text.
			hasPorcelainLineCount: Object.hasOwn(result, "porcelainLineCount"),
			hasRawPorcelainText: Object.hasOwn(result, "porcelainText"),
		})
	})

	it("establishes DIRTY for a deliberately dirty root (tracked+staged+untracked)", async () => {
		const root = initRepo("aa0529-u2-dirty-")
		fs.writeFileSync(path.join(root, "tracked.txt"), "one\n", "utf8")
		commitAll(root, "base")
		// unstaged tracked modification
		fs.writeFileSync(path.join(root, "tracked.txt"), "modified\n", "utf8")
		// staged new file
		fs.writeFileSync(path.join(root, "staged.txt"), "s\n", "utf8")
		gitRun(root, ["add", "staged.txt"])
		// untracked file
		fs.writeFileSync(path.join(root, "untracked.txt"), "u\n", "utf8")

		const result = await runInspectGitToolRequest({ operationId: "u2-dirty" }, TOOL_CONTEXT, hostFor(root))
		expect(result.status).toBe("complete")
		expect(result.dirty).toBe(true)
		expect(result.staged).toBe(true)
		expect(result.unstaged).toBe(true)
		expect(result.untracked).toBe(true)
		emitObs("u2-dirty", {
			status: result.status,
			dirty: result.dirty === true,
			staged: result.staged === true,
			unstaged: result.unstaged === true,
			untracked: result.untracked === true,
			establishesDirty: result.status === "complete" && result.dirty === true,
		})
	})

	it("a refused (unbound authority) observation discloses NO facts and never implies clean", async () => {
		const root = initRepo("aa0529-u2-refused-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")

		const refused = await runInspectGitToolRequest({ operationId: "u2-refused" }, TOOL_CONTEXT, unboundHost())
		expect(refused.status).toBe("refused")
		expect(refused.headSha).toBeUndefined()
		expect(refused.treeSha).toBeUndefined()
		expect(refused.dirty).toBeUndefined()
		emitObs("u2-refused", {
			status: refused.status,
			disclosesHead: refused.headSha !== undefined,
			disclosesTree: refused.treeSha !== undefined,
			establishesClean:
				refused.status === "complete" &&
				refused.dirty === false &&
				refused.staged === false &&
				refused.unstaged === false &&
				refused.untracked === false,
		})
	})

	it("a detached HEAD reports branch ABSENT truthfully (not a fabricated branch)", async () => {
		const root = initRepo("aa0529-u2-detached-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		const head = commitAll(root, "base")
		gitRun(root, ["checkout", "-q", "--detach", head])

		const result = await runInspectGitToolRequest({ operationId: "u2-detached" }, TOOL_CONTEXT, hostFor(root))
		expect(result.status).toBe("complete")
		expect(result.branch).toBeUndefined()
		emitObs("u2-detached", {
			status: result.status,
			branchAbsent: result.branch === undefined,
			establishesClean: result.status === "complete" && result.dirty === false,
		})
	})
})

describe("AA-05-29 U4 — session evidence location identity and lifecycle", () => {
	it("grants the session-owned evidence directory and resolves it as a live OBSERVATION root", () => {
		const sessionsDir = tempDir("aa0529-u4-grant-")
		const result = openTWLEvidenceLocation({ sessionId: "aa0529session", sessionsDir })
		expect(result.kind).toBe("granted")
		if (result.kind !== "granted") return
		const roots = result.location.roots()
		expect(roots.length).toBe(1)
		expect(roots[0].endsWith("aa0529session.evidence")).toBe(true)
		// The location exposes observation ONLY: no write/publish primitive.
		const keys = Object.keys(result.location)
		emitObs("u4-grant", {
			granted: result.kind === "granted",
			rootsAuthorize: roots.length === 1,
			hasWriteMethod: keys.includes("write") || keys.includes("publish") || keys.includes("append"),
			hasOnlyObservationShape: keys.includes("roots") && keys.includes("dispose") && !keys.includes("write"),
		})
	})

	it("refuses a symbolic link occupying the session entry, and an audited-repo location, and an unusable session id", () => {
		const sessionsDir = tempDir("aa0529-u4-refuse-")
		const target = tempDir("aa0529-u4-target-")

		// (a) symbolic link occupying the entry is REFUSED (not resolved).
		fs.symlinkSync(target, path.join(sessionsDir, "linked.evidence"))
		const symlink = openTWLEvidenceLocation({ sessionId: "linked", sessionsDir })

		// (b) a session-data directory inside the audited workspace is REFUSED.
		const inside = openTWLEvidenceLocation({
			sessionId: "aa0529inside",
			sessionsDir,
			workspaceRoots: [sessionsDir],
		})

		// (c) a session id that is not a single safe path segment is REFUSED.
		const unusable = openTWLEvidenceLocation({ sessionId: "bad/session", sessionsDir })

		expect(symlink.kind).toBe("refused")
		expect(inside.kind).toBe("refused")
		expect(unusable.kind).toBe("refused")
		emitObs("u4-refuse", {
			symlinkRefused: symlink.kind === "refused" && symlink.cause === "evidence_location_is_symbolic_link",
			insideRepoRefused: inside.kind === "refused" && inside.cause === "evidence_location_inside_audited_repository",
			sessionUnusableRefused: unusable.kind === "refused" && unusable.cause === "session_identity_unusable",
		})
	})

	it("a disposed grant authorizes nothing, and a replaced directory authorizes nothing", () => {
		const sessionsDir = tempDir("aa0529-u4-lifecycle-")

		// (a) dispose(): the grant authorizes nothing afterwards.
		const disposed = openTWLEvidenceLocation({ sessionId: "aa0529disposed", sessionsDir })
		expect(disposed.kind).toBe("granted")
		if (disposed.kind !== "granted") return
		expect(disposed.location.roots().length).toBe(1)
		disposed.location.dispose()
		const afterDispose = disposed.location.roots()

		// (b) replace the pinned directory at the same pathname: incarnation fails.
		const replaced = openTWLEvidenceLocation({ sessionId: "aa0529replaced", sessionsDir })
		expect(replaced.kind).toBe("granted")
		if (replaced.kind !== "granted") return
		const entry = replaced.location.path
		expect(replaced.location.roots().length).toBe(1)
		fs.rmSync(entry, { recursive: true, force: true })
		fs.mkdirSync(entry)
		const afterReplace = replaced.location.roots()

		expect(afterDispose.length).toBe(0)
		expect(afterReplace.length).toBe(0)
		emitObs("u4-lifecycle", {
			disposedAuthorizesNothing: afterDispose.length === 0,
			replacedAuthorizesNothing: afterReplace.length === 0,
		})
	})
})

describe("AA-05-29 U5 — evidence result and publication boundary", () => {
	it("the read-only inspect_task_evidence view rejects any write/path input (no publisher at the read-view boundary)", async () => {
		// A minimal snapshot reader; the view is read-only and has no write path.
		const tool = buildTaskEvidenceViewTool({
			readSnapshot: () =>
				({
					sessionId: "aa0529s",
					taskId: "aa0529-task",
				}) as never,
			isCurrent: () => true,
			capabilityEnabled: () => true,
			now: () => 1_000,
		})
		expect(tool.name).toBe("inspect_task_evidence")
		// An extra `path` / `write` field is rejected by the closed input schema —
		// the read view accepts ONLY the closed `view` category.
		const pathResult = await tool.execute?.({ view: "ledger_state", path: "/tmp/x" } as never, TOOL_CONTEXT)
		const writeResult = await tool.execute?.({ view: "ledger_state", write: "1" } as never, TOOL_CONTEXT)
		const pathRefused =
			Array.isArray(pathResult) &&
			(pathResult[0] as { admitted?: boolean; reason?: string }).admitted === false &&
			(pathResult[0] as { reason?: string }).reason === "input_not_admitted"
		const writeRefused =
			Array.isArray(writeResult) &&
			(writeResult[0] as { admitted?: boolean; reason?: string }).admitted === false &&
			(writeResult[0] as { reason?: string }).reason === "input_not_admitted"
		expect(pathRefused).toBe(true)
		expect(writeRefused).toBe(true)
		// The description states it is DATA and cannot write/approve/execute/settle.
		expect(String((tool as { description?: string }).description).includes("cannot write")).toBe(true)
		emitObs("u5-nopublisher", {
			readViewRejectsPath: pathRefused,
			readViewRejectsWrite: writeRefused,
			readViewCannotWrite: String((tool as { description?: string }).description).includes("cannot write"),
		})
	})
})

describe("AA-05-29 U6 — read-only baseline leaves the workspace unchanged", () => {
	it("a read-only inspect_git observation does not mutate the fixture (status stays clean)", async () => {
		const root = initRepo("aa0529-u6-readonly-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")

		const before = await runInspectGitToolRequest({ operationId: "u6-before" }, TOOL_CONTEXT, hostFor(root))
		// Re-run the observation; a read-only custody fact must not dirty anything.
		const after = await runInspectGitToolRequest({ operationId: "u6-after" }, TOOL_CONTEXT, hostFor(root))
		// Independent Git readback confirms the workspace is still clean.
		const porcelain = gitRun(root, ["status", "--porcelain=v1"]).toString("utf8").trim()
		expect(before.dirty).toBe(false)
		expect(after.dirty).toBe(false)
		expect(porcelain).toBe("")
		emitObs("u6-readonly", {
			workspaceUnchanged: porcelain === "" && after.dirty === false,
			dirtyBefore: before.dirty === true,
			dirtyAfter: after.dirty === true,
		})
	})
})

describe("AA-05-29 U7 — bounded read-tool composition", () => {
	it("a registered read tool returns admitted facts without mutation, and a refusal is distinct from success", async () => {
		const root = initRepo("aa0529-u7-compose-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")

		const ok = await runInspectGitToolRequest({ operationId: "u7-ok" }, TOOL_CONTEXT, hostFor(root))
		const refused = await runInspectGitToolRequest({ operationId: "u7-refused" }, TOOL_CONTEXT, unboundHost())
		// Independent readback: the tool returned facts and did NOT mutate the repo.
		const porcelain = gitRun(root, ["status", "--porcelain=v1"]).toString("utf8").trim()
		expect(ok.status).toBe("complete")
		expect(refused.status).toBe("refused")
		expect(porcelain).toBe("")
		emitObs("u7-compose", {
			readToolReturnedFacts: ok.status === "complete" && typeof ok.headSha === "string",
			mutatesWorkspace: porcelain !== "",
			refusalIsDistinctFromSuccess: ok.status === "complete" && refused.status === "refused",
		})
	})
})
