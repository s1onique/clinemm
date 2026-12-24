/**
 * ACT-CLINEMM-SDT-06-C2-C1-BOUNDED-STORAGE-AND-CORRESPONDENCE-CLOSURE-01
 *
 * W2 (R2) — CORRECTED executable correspondence. The C2 row schema derived its
 * `dispatch` field from the model-visible `invocationCount`, which is SUPPRESSED
 * on authority loss, so actual dispatch and the reported counter were conflated.
 *
 * The successor schema separates them:
 *   <FAMILY>|<case-id>|status=..|reason=..|rows=..|head=..|complete=..|actual=<n>|reported=<n>
 * where `actual` is the number of runner invocations INDEPENDENTLY OBSERVED at the
 * receiving runtime seam (a counting `GitHistoryRuntime.exec` delegate) and
 * `reported` is the model-visible `invocationCount` the production result returned.
 *
 * C2 superseded schema mapping: C2 `dispatch=yes` == `reported>0`; the successor
 * keeps that meaning in `reported=` and ADDS the independent `actual=` count.
 *
 * NOT LIVE. Disposable fixtures under os.tmpdir() only.
 */

import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import {
	DEFAULT_GIT_HISTORY_LIMITS,
	DEFAULT_GIT_HISTORY_RUNTIME,
	discoverGitStoragePerimeter,
	type GitHistoryExecOutcome,
	type GitHistoryExecRequest,
	type GitHistoryInspectionAuthority,
	type GitHistoryLimits,
	type GitHistoryResult,
	type GitHistoryRuntime,
	runGitHistoryInspection,
} from "./git-history-inspection"
import { type RepositoryInspectionHost, runInspectGitHistoryToolRequest } from "./repository-inspection-tool"

const ORACLE_FILE = path.join(__dirname, "__tests__", "fixtures", "sdt06c2c1.oracle-rows.txt")

function loadOracleLines(): string[] {
	return fs
		.readFileSync(ORACLE_FILE, "utf8")
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0)
}

// ---------------------------------------------------------------------------
// Deterministic comparator
// ---------------------------------------------------------------------------

export interface CorrespondenceProblem {
	readonly kind: "duplicate" | "missing" | "extra" | "mismatch" | "malformed"
	readonly id: string
	readonly detail: string
}

export interface CorrespondenceResult {
	readonly ok: boolean
	readonly problems: CorrespondenceProblem[]
	readonly familyDenominators: Record<string, number>
}

function rowId(row: string): string | undefined {
	const parts = row.split("|")
	if (parts.length < 3) return undefined
	if (!parts[0].startsWith("SDT06")) return undefined
	return parts[1]
}

export function compareCorrespondence(oracleLines: string[], observedLines: string[]): CorrespondenceResult {
	const problems: CorrespondenceProblem[] = []
	const familyDenominators: Record<string, number> = {}
	const oracleById = new Map<string, string>()
	for (const row of oracleLines) {
		const id = rowId(row)
		if (id === undefined) {
			problems.push({ kind: "malformed", id: row, detail: "unparseable oracle row" })
			continue
		}
		if (oracleById.has(id)) {
			problems.push({ kind: "duplicate", id, detail: "duplicate oracle case id" })
			continue
		}
		oracleById.set(id, row)
		const family = row.split("|")[0]
		familyDenominators[family] = (familyDenominators[family] ?? 0) + 1
	}
	const observedById = new Map<string, string>()
	for (const row of observedLines) {
		const id = rowId(row)
		if (id === undefined) {
			problems.push({ kind: "malformed", id: row, detail: "unparseable observed row" })
			continue
		}
		if (observedById.has(id)) {
			problems.push({ kind: "duplicate", id, detail: "duplicate observed case id" })
			continue
		}
		observedById.set(id, row)
	}
	for (const [id, expected] of oracleById) {
		const observed = observedById.get(id)
		if (observed === undefined) {
			problems.push({ kind: "missing", id, detail: "no independent production observation" })
			continue
		}
		if (observed !== expected) {
			problems.push({ kind: "mismatch", id, detail: `oracle=${expected} observed=${observed}` })
		}
	}
	for (const id of observedById.keys()) {
		if (!oracleById.has(id)) {
			problems.push({ kind: "extra", id, detail: "observation not present in the frozen oracle" })
		}
	}
	return { ok: problems.length === 0, problems, familyDenominators }
}

// ---------------------------------------------------------------------------
// Fixture helpers — disposable local Git repositories only
// ---------------------------------------------------------------------------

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

function buildLinear(prefix: string, count: number): { root: string; head: string; first: string } {
	const root = initRepo(prefix)
	let first = ""
	for (let index = 0; index < count; index += 1) {
		fs.writeFileSync(path.join(root, `f${index}.txt`), `${index}\n`, "utf8")
		const head = commitAll(root, `c${index}`)
		if (index === 0) first = head
	}
	const head = gitRun(root, ["rev-parse", "HEAD"]).toString("utf8").trim()
	return { root, head, first }
}

function authorityFor(root: string): GitHistoryInspectionAuthority {
	return {
		authorizedRoot: root,
		taskId: "sdt06c2c1-corr",
		ownerId: "sdt06c2c1-corr",
		grantEpoch: 1,
		decisionEpoch: 1,
		valid: true,
		resolvePathAuthority: () => true,
		revalidateAuthority: () => true,
	}
}

function substituteDirectory(target: string, replacement: string): void {
	fs.rmSync(target, { recursive: true, force: true })
	fs.cpSync(replacement, target, { recursive: true })
}

// ---------------------------------------------------------------------------
// INDEPENDENT ACTUAL-DISPATCH OBSERVATION
//
// The model-visible `invocationCount` is SUPPRESSED on authority loss. These
// helpers count ACTUAL runner invocations at the receiving runtime seam, so the
// two properties are observed independently and never inferred from each other.
// ---------------------------------------------------------------------------

interface ActualRunner {
	readonly runtime: GitHistoryRuntime
	readonly stats: { invocations: number }
}

function actualRunner(onInvocation?: (count: number) => void): ActualRunner {
	const stats = { invocations: 0 }
	const runtime: GitHistoryRuntime = {
		now: () => Date.now(),
		exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
			stats.invocations += 1
			const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
			onInvocation?.(stats.invocations)
			return outcome
		},
	}
	return { runtime, stats }
}

/** Build the observed row from the ACTUAL production result plus the INDEPENDENT actual count. */
function observedRow(family: string, id: string, result: GitHistoryResult, actualInvocations: number): string {
	const status = result.status
	const reason = result.reason ?? "none"
	const head = result.capturedHead === undefined ? "no" : "yes"
	const complete = result.scopeComplete ? "yes" : "no"
	return `${family}|${id}|status=${status}|reason=${reason}|rows=${result.rowCount}|head=${head}|complete=${complete}|actual=${actualInvocations}|reported=${result.invocationCount}`
}

// ---------------------------------------------------------------------------
// Independent production observations — F1 (receiving request / command)
// ---------------------------------------------------------------------------

async function observeF1(): Promise<string[]> {
	const rows: string[] = []
	const { root } = buildLinear("sdt06c2c1-f1-", 2)
	const authority = authorityFor(root)

	{
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f1-valid-commit", mode: "commit" },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F1", "f1-valid-commit", result, runner.stats.invocations))
	}
	{
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f1-abbreviated-oid", mode: "commit", revision: "abc1234" },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F1", "f1-abbreviated-oid", result, runner.stats.invocations))
	}
	{
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f1-nonliteral-directory", mode: "changes", from: "HEAD", directory: "../outside" },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F1", "f1-nonliteral-directory", result, runner.stats.invocations))
	}
	// f1-unadmitted-nested-pack-store — nested object store outside the root.
	{
		const parent = tempDir("sdt06c2c1-f1-nested-")
		const work = path.join(parent, "work")
		fs.mkdirSync(work)
		initRepoAt(work)
		fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
		commitAll(work, "packed")
		gitRun(work, ["gc", "-q"])
		const packDir = path.join(work, ".git", "objects", "pack")
		const external = path.join(parent, "external-pack")
		fs.renameSync(packDir, external)
		fs.symlinkSync(external, packDir, "dir")
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f1-unadmitted-nested-pack-store", mode: "commit" },
			authorityFor(work),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F1", "f1-unadmitted-nested-pack-store", result, runner.stats.invocations))
	}
	// f1-unadmitted-external-metadata — separate git dir outside the root.
	{
		const parent = tempDir("sdt06c2c1-f1-ext-")
		const work = path.join(parent, "work")
		fs.mkdirSync(work)
		gitRun(parent, ["init", "-q", "-b", "main", `--separate-git-dir=${path.join(parent, "external-meta")}`, work])
		fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
		gitRun(work, ["config", "user.email", "inert@example.invalid"])
		gitRun(work, ["config", "user.name", "inert"])
		gitRun(work, ["add", "-A"])
		gitRun(work, ["commit", "-q", "-m", "c1"])
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f1-unadmitted-external-metadata", mode: "commit" },
			authorityFor(work),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F1", "f1-unadmitted-external-metadata", result, runner.stats.invocations))
	}
	// f1-unadmitted-commondir-redirect — commondir marker escaping the root.
	{
		const parent = tempDir("sdt06c2c1-f1-common-")
		const work = path.join(parent, "work")
		fs.mkdirSync(work)
		initRepoAt(work)
		fs.mkdirSync(path.join(parent, "external-common"))
		fs.writeFileSync(path.join(work, ".git", "commondir"), `${path.join(parent, "external-common")}\n`, "utf8")
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f1-unadmitted-commondir-redirect", mode: "commit" },
			authorityFor(work),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F1", "f1-unadmitted-commondir-redirect", result, runner.stats.invocations))
	}
	return rows
}

// ---------------------------------------------------------------------------
// Independent production observations — F2 (immutable pin and truth)
// ---------------------------------------------------------------------------

async function observeF2(): Promise<string[]> {
	const rows: string[] = []
	const linear = buildLinear("sdt06c2c1-f2-", 3)
	const authority = authorityFor(linear.root)

	{
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f2-linear-history", mode: "history", limit: 10 },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F2", "f2-linear-history", result, runner.stats.invocations))
	}
	{
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f2-ancestry-true", mode: "ancestry", ancestor: linear.first, descendant: linear.head },
			authority,
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F2", "f2-ancestry-true", result, runner.stats.invocations))
	}
	// f2-shallow-history-incomplete-graph — depth-1 shallow clone.
	{
		const parent = tempDir("sdt06c2c1-f2-shallow-")
		const shallow = path.join(parent, "shallow")
		gitRun(parent, ["clone", "-q", "--depth", "1", `file://${linear.root}`, shallow])
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f2-shallow-history-incomplete-graph", mode: "history", limit: 10 },
			authorityFor(fs.realpathSync(shallow)),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F2", "f2-shallow-history-incomplete-graph", result, runner.stats.invocations))
	}
	// f2-positive-membership-changes — one changed path between two exact commits.
	{
		const work = buildLinear("sdt06c2c1-f2-chg-", 1)
		fs.writeFileSync(path.join(work.root, "added.txt"), "added\n", "utf8")
		const head = commitAll(work.root, "second")
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f2-positive-membership-changes", mode: "changes", from: work.first, to: head },
			authorityFor(work.root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F2", "f2-positive-membership-changes", result, runner.stats.invocations))
	}
	return rows
}

// ---------------------------------------------------------------------------
// Independent production observations — F3 (resource / stop conservation)
// ---------------------------------------------------------------------------

async function observeF3(): Promise<string[]> {
	const rows: string[] = []
	const linear = buildLinear("sdt06c2c1-f3-", 3)

	// f3-cancel-before-dispatch — cancellation observed before any dispatch.
	{
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f3-cancel-before-dispatch", mode: "history", limit: 10 },
			authorityFor(linear.root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => true,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F3", "f3-cancel-before-dispatch", result, runner.stats.invocations))
	}
	// f3-cancel-after-first-dispatch — cancellation after the first ACTUAL invocation.
	{
		let cancelled = false
		const runner = actualRunner((count) => {
			if (count >= 1) cancelled = true
		})
		const result = await runGitHistoryInspection(
			{ operationId: "f3-cancel-after-first-dispatch", mode: "history", limit: 10 },
			authorityFor(linear.root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => cancelled,
			runner.runtime,
		)
		expect(runner.stats.invocations).toBe(1)
		rows.push(observedRow("SDT06C2C1_F3", "f3-cancel-after-first-dispatch", result, runner.stats.invocations))
	}
	// f3-history-limit-cut — a row-limit cut is a bounded partial observation.
	{
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f3-history-limit-cut", mode: "history", limit: 1 },
			authorityFor(linear.root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F3", "f3-history-limit-cut", result, runner.stats.invocations))
	}
	return rows
}

// ---------------------------------------------------------------------------
// Independent production observations — F4 (transport / framing / completeness)
// ---------------------------------------------------------------------------

function rawEntry(mode: string, type: string, oid: string, rawPath: Buffer): Buffer {
	return Buffer.concat([Buffer.from(`${mode} ${type} ${oid}\t`, "ascii"), rawPath, Buffer.from([0])])
}

async function observeF4(): Promise<string[]> {
	const rows: string[] = []
	// f4-invalid-utf8-pathname — authentic raw Git bytes with an invalid-UTF-8 name.
	{
		const root = initRepo("sdt06c2c1-f4-raw-")
		fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
		const base = commitAll(root, "base")
		const aBlob = gitRun(root, ["rev-parse", "HEAD:a.txt"]).toString("utf8").trim()
		const rawBlob = gitRun(root, ["hash-object", "-w", "--stdin"], Buffer.from("x")).toString("utf8").trim()
		const rawPath = Buffer.concat([Buffer.from("invalid-", "ascii"), Buffer.from([0xff]), Buffer.from(".txt", "ascii")])
		const treeInput = Buffer.concat([
			rawEntry("100644", "blob", aBlob, Buffer.from("a.txt", "ascii")),
			rawEntry("100644", "blob", rawBlob, rawPath),
		])
		const rawTree = gitRun(root, ["mktree", "-z"], treeInput).toString("utf8").trim()
		const rawCommit = gitRun(root, ["commit-tree", rawTree, "-p", base, "-m", "raw"]).toString("utf8").trim()
		gitRun(root, ["update-ref", "refs/heads/main", rawCommit])
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f4-invalid-utf8-pathname", mode: "changes", from: base, to: rawCommit },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F4", "f4-invalid-utf8-pathname", result, runner.stats.invocations))
	}
	// f4-missing-terminal-nul — a frame stream missing its terminal NUL.
	{
		const work = buildLinear("sdt06c2c1-f4-nul-", 1)
		fs.writeFileSync(path.join(work.root, "added.txt"), "added\n", "utf8")
		const head = commitAll(work.root, "second")
		const stats = { invocations: 0 }
		const runtime: GitHistoryRuntime = {
			now: () => Date.now(),
			exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
				stats.invocations += 1
				const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
				if (outcome.kind === "exit" && request.args[0] === "diff-tree") {
					const raw = outcome.stdout
					const truncated = raw.subarray(0, raw.length - 1)
					return { ...outcome, stdout: truncated, stdoutBytes: truncated.length }
				}
				return outcome
			},
		}
		const result = await runGitHistoryInspection(
			{ operationId: "f4-missing-terminal-nul", mode: "changes", from: work.first, to: head },
			authorityFor(work.root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runtime,
		)
		rows.push(observedRow("SDT06C2C1_F4", "f4-missing-terminal-nul", result, stats.invocations))
	}
	// f4-valid-utf8-changes-complete — three valid changed paths round-trip exactly.
	{
		const work = buildLinear("sdt06c2c1-f4-valid-", 1)
		fs.writeFileSync(path.join(work.root, "added-one.txt"), "1\n", "utf8")
		fs.writeFileSync(path.join(work.root, "added-two.txt"), "2\n", "utf8")
		fs.writeFileSync(path.join(work.root, "f0.txt"), "changed\n", "utf8")
		const head = commitAll(work.root, "three-changes")
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f4-valid-utf8-changes-complete", mode: "changes", from: work.first, to: head },
			authorityFor(work.root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F4", "f4-valid-utf8-changes-complete", result, runner.stats.invocations))
	}
	return rows
}

// ---------------------------------------------------------------------------
// Controlled host double for the REGISTERED tool path (publication gate)
// ---------------------------------------------------------------------------

interface CountedHost {
	readonly host: RepositoryInspectionHost
	readonly stats: { authorityCalls: number; pathCalls: number }
}

function countedHost(root: string, revokeAtAuthorityCall?: number, onPathCall?: (call: number) => void): CountedHost {
	const stats = { authorityCalls: 0, pathCalls: 0 }
	let live = true
	const host: RepositoryInspectionHost = {
		resolveAuthorityRevision: () => (live ? 1 : undefined),
		resolveAuthority: (decisionEpoch: number) => {
			stats.authorityCalls += 1
			if (revokeAtAuthorityCall !== undefined && stats.authorityCalls >= revokeAtAuthorityCall) live = false
			if (!live) return undefined
			if (decisionEpoch !== 1) return undefined
			return {
				authorizedRoot: root,
				taskId: "sdt06c2c1-corr",
				ownerId: "sdt06c2c1-corr",
				grantEpoch: 1,
				decisionEpoch,
				valid: true,
				resolvePathAuthority: () => {
					stats.pathCalls += 1
					onPathCall?.(stats.pathCalls)
					return true
				},
			}
		},
	}
	return { host, stats }
}

const TOOL_CONTEXT = {} as never

// ---------------------------------------------------------------------------
// Independent production observations — F5 (authority/identity/publication)
//
// TEMPORAL CORRECTION: `f5-loss-latched-despite-recovery` now performs a REAL
// independently observed recovery observation (the ORIGINAL storage object is
// restored to the SAME path and re-observed), then asserts no revival, no
// follow-on ACTUAL dispatch and the final refusal.
// ---------------------------------------------------------------------------

async function observeF5(): Promise<string[]> {
	const rows: string[] = []
	const linear = buildLinear("sdt06c2c1-f5-", 1)

	// f5-same-identity-positive — equal path, SAME storage identity.
	{
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f5-same-identity-positive", mode: "commit" },
			authorityFor(linear.root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F5", "f5-same-identity-positive", result, runner.stats.invocations))
	}
	// f5-equal-path-substituted-storage — equal path, DIFFERENT storage object.
	{
		const parent = tempDir("sdt06c2c1-f5-swap-")
		const work = path.join(parent, "work")
		fs.mkdirSync(work)
		initRepoAt(work)
		fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
		commitAll(work, "original")
		const other = path.join(parent, "other")
		fs.mkdirSync(other)
		initRepoAt(other)
		fs.writeFileSync(path.join(other, "z.txt"), "z\n", "utf8")
		commitAll(other, "substituted")
		const runner = actualRunner((count) => {
			if (count === 1) substituteDirectory(path.join(work, ".git"), path.join(other, ".git"))
		})
		const result = await runGitHistoryInspection(
			{ operationId: "f5-equal-path-substituted-storage", mode: "commit" },
			authorityFor(work),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		// ACTUAL dispatch happened ONCE; the reported counter is suppressed.
		expect(runner.stats.invocations).toBe(1)
		expect(result.invocationCount).toBe(0)
		rows.push(observedRow("SDT06C2C1_F5", "f5-equal-path-substituted-storage", result, runner.stats.invocations))
	}
	// f5-loss-latched-despite-recovery — loss latches, THEN the ORIGINAL admitted
	// storage object is genuinely restored (real healthy later observation), and
	// the operation still does not revive, does not dispatch again and refuses.
	{
		const parent = tempDir("sdt06c2c1-f5-latch-")
		const work = path.join(parent, "work")
		fs.mkdirSync(work)
		initRepoAt(work)
		fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
		commitAll(work, "original")
		const originalGit = path.join(work, ".git")
		// The ADMITTED storage identity is the ORIGINAL one.
		const admitted = discoverGitStoragePerimeter(work, DEFAULT_GIT_HISTORY_LIMITS.maxDirectoryChars)
		expect(admitted).toBeDefined()
		const snapshot = path.join(parent, "snapshot-git")
		fs.cpSync(originalGit, snapshot, { recursive: true })
		const hold = path.join(parent, "hold")
		let substituted = false
		const runner = actualRunner((count) => {
			if (count === 1 && !substituted) {
				substituted = true
				// Loss: the storage object at the SAME path becomes a DIFFERENT
				// object (identity changes, pathname is unchanged).
				fs.renameSync(originalGit, hold)
				fs.cpSync(snapshot, originalGit, { recursive: true })
			}
		})
		const result = await runGitHistoryInspection(
			{ operationId: "f5-loss-latched-despite-recovery", mode: "commit" },
			authorityFor(work),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		expect(substituted).toBe(true)
		// REAL RECOVERY after the observed loss: put the ORIGINAL admitted
		// storage object BACK at the same path (its original filesystem identity).
		fs.rmSync(originalGit, { recursive: true, force: true })
		fs.renameSync(hold, originalGit)
		// INDEPENDENT healthy later observation of the ORIGINAL admitted identity.
		const recovered = discoverGitStoragePerimeter(work, DEFAULT_GIT_HISTORY_LIMITS.maxDirectoryChars)
		expect(recovered).toBeDefined()
		const recoveredComponents = (
			recovered as { components: ReadonlyArray<{ relPath: string; identity: { dev: string; ino: string } }> }
		).components
		const admittedComponents = (
			admitted as { components: ReadonlyArray<{ relPath: string; identity: { dev: string; ino: string } }> }
		).components
		expect(recoveredComponents.length).toBe(admittedComponents.length)
		expect(
			recoveredComponents.every(
				(c, i) =>
					c.relPath === admittedComponents[i].relPath &&
					c.identity.ino === admittedComponents[i].identity.ino &&
					c.identity.dev === admittedComponents[i].identity.dev,
			),
		).toBe(true)
		// The RECOVERED storage is genuinely healthy: a NEW operation on it
		// completes and really dispatches. That makes the later observation a
		// real healthy observation, not a mere replacement observation.
		{
			const healthRunner = actualRunner()
			const health = await runGitHistoryInspection(
				{ operationId: "f5-recovery-health-probe", mode: "commit" },
				authorityFor(work),
				DEFAULT_GIT_HISTORY_LIMITS,
				() => false,
				healthRunner.runtime,
			)
			expect(health.status).toBe("complete")
			expect(health.invocationCount).toBeGreaterThan(0)
			expect(healthRunner.stats.invocations).toBeGreaterThan(0)
		}
		// NO revival, NO follow-on ACTUAL dispatch, final refusal.
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("authority_unavailable")
		expect(result.invocationCount).toBe(0)
		expect(result.capturedHead).toBeUndefined()
		expect(runner.stats.invocations).toBe(1)
		rows.push(observedRow("SDT06C2C1_F5", "f5-loss-latched-despite-recovery", result, runner.stats.invocations))
	}
	// f5-publication-binding-revoked — the OUTER publication gate sees the SAME
	// binding no longer current; the underlying kernel really DID dispatch.
	{
		const work = buildLinear("sdt06c2c1-f5-pubrev-", 2)
		const probe = countedHost(work.root)
		await runInspectGitHistoryToolRequest(
			{ operationId: "f5-publication-binding-revoked", mode: "commit" },
			TOOL_CONTEXT,
			probe.host,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		const { host } = countedHost(work.root, probe.stats.authorityCalls)
		const runner = actualRunner()
		const result = await runInspectGitHistoryToolRequest(
			{ operationId: "f5-publication-binding-revoked", mode: "commit" },
			TOOL_CONTEXT,
			host,
			DEFAULT_GIT_HISTORY_LIMITS,
			runner.runtime,
		)
		expect(result.status).toBe("refused")
		expect(result.invocationCount).toBe(0)
		expect(runner.stats.invocations).toBeGreaterThan(0)
		rows.push(observedRow("SDT06C2C1_F5", "f5-publication-binding-revoked", result, runner.stats.invocations))
	}
	// f5-publication-storage-swap — the OUTER publication gate re-consumes the
	// ORIGINAL storage identity and observes it replaced at the equal path.
	{
		const work = buildLinear("sdt06c2c1-f5-pubswap-", 2)
		const other = buildLinear("sdt06c2c1-f5-pubswap-other-", 1)
		const { host } = countedHost(work.root, undefined, (call) => {
			if (call === 2) substituteDirectory(path.join(work.root, ".git"), path.join(other.root, ".git"))
		})
		const runner = actualRunner()
		const result = await runInspectGitHistoryToolRequest(
			{ operationId: "f5-publication-storage-swap", mode: "commit" },
			TOOL_CONTEXT,
			host,
			DEFAULT_GIT_HISTORY_LIMITS,
			runner.runtime,
		)
		expect(result.status).toBe("refused")
		expect(result.invocationCount).toBe(0)
		expect(runner.stats.invocations).toBeGreaterThan(0)
		rows.push(observedRow("SDT06C2C1_F5", "f5-publication-storage-swap", result, runner.stats.invocations))
	}
	return rows
}

// ---------------------------------------------------------------------------
// Independent production observations — F6 (final UTF-8 envelope)
// ---------------------------------------------------------------------------

async function observeF6(): Promise<string[]> {
	const rows: string[] = []
	const work = buildLinear("sdt06c2c1-f6-", 1)
	const operationId = "f6-envelope"
	const probeLimits: GitHistoryLimits = { ...DEFAULT_GIT_HISTORY_LIMITS, envelopeReserve: 0 }
	const candidate = await runInspectGitHistoryToolRequest(
		{ operationId, mode: "history", limit: 2 },
		TOOL_CONTEXT,
		countedHost(work.root).host,
		probeLimits,
	)
	const exactBytes = Buffer.byteLength(JSON.stringify(candidate), "utf8")

	// f6-exact-fit — the candidate serializes to EXACTLY the host-owned cap.
	{
		const runner = actualRunner()
		const result = await runInspectGitHistoryToolRequest(
			{ operationId, mode: "history", limit: 2 },
			TOOL_CONTEXT,
			countedHost(work.root).host,
			{ ...probeLimits, maxOutputChars: exactBytes },
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F6", "f6-exact-fit", result, runner.stats.invocations))
	}
	// f6-one-over-trim — one byte over the cap: whole-row trim, no false complete.
	{
		const runner = actualRunner()
		const result = await runInspectGitHistoryToolRequest(
			{ operationId, mode: "history", limit: 2 },
			TOOL_CONTEXT,
			countedHost(work.root).host,
			{ ...probeLimits, maxOutputChars: exactBytes - 1 },
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F6", "f6-one-over-trim", result, runner.stats.invocations))
	}
	// f6-infeasible-cap — a cap below the minimal legal envelope: refusal, no work.
	{
		const runner = actualRunner()
		const result = await runInspectGitHistoryToolRequest(
			{ operationId, mode: "history", limit: 2 },
			TOOL_CONTEXT,
			countedHost(work.root).host,
			{ ...DEFAULT_GIT_HISTORY_LIMITS, maxOutputChars: 256 },
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F6", "f6-infeasible-cap", result, runner.stats.invocations))
	}
	return rows
}

// ---------------------------------------------------------------------------
// Independent production observations — F7 (R1/R4 bounded storage admission)
// ---------------------------------------------------------------------------

async function observeF7(): Promise<string[]> {
	const rows: string[] = []
	const loose = buildLinear("sdt06c2c1-f7-loose-", 1)

	// f7-loose-object-components-complete — ordinary loose storage, every loose
	// object component observed non-following.
	{
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f7-loose-object-components-complete", mode: "commit" },
			authorityFor(loose.root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F7", "f7-loose-object-components-complete", result, runner.stats.invocations))
	}
	// f7-loose-object-symlink-refused — a loose object is a symlink to outside.
	{
		const parent = tempDir("sdt06c2c1-f7-symlink-")
		const work = path.join(parent, "work")
		fs.mkdirSync(work)
		initRepoAt(work)
		fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
		const head = commitAll(work, "loose")
		const fanOut = path.join(work, ".git", "objects", head.slice(0, 2))
		const loosePath = path.join(fanOut, head.slice(2))
		const external = path.join(parent, "external-object")
		fs.renameSync(loosePath, external)
		fs.symlinkSync(external, loosePath, "file")
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f7-loose-object-symlink-refused", mode: "commit" },
			authorityFor(work),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F7", "f7-loose-object-symlink-refused", result, runner.stats.invocations))
	}
	// f7-bounded-exact-fit — a storage directory holding EXACTLY the 1,024 cap.
	{
		const work = buildLinear("sdt06c2c1-f7-fit-", 1)
		const infoDir = path.join(work.root, ".git", "objects", "info")
		fs.mkdirSync(infoDir, { recursive: true })
		for (let index = 0; index < 1024; index += 1) {
			fs.writeFileSync(path.join(infoDir, `e-${String(index).padStart(5, "0")}`), "", "utf8")
		}
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f7-bounded-exact-fit", mode: "commit" },
			authorityFor(work.root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F7", "f7-bounded-exact-fit", result, runner.stats.invocations))
	}
	// f7-bounded-one-over — one entry beyond the cap: bounded refusal, no dispatch.
	{
		const work = buildLinear("sdt06c2c1-f7-over-", 1)
		const infoDir = path.join(work.root, ".git", "objects", "info")
		fs.mkdirSync(infoDir, { recursive: true })
		for (let index = 0; index < 1025; index += 1) {
			fs.writeFileSync(path.join(infoDir, `e-${String(index).padStart(5, "0")}`), "", "utf8")
		}
		const runner = actualRunner()
		const result = await runGitHistoryInspection(
			{ operationId: "f7-bounded-one-over", mode: "commit" },
			authorityFor(work.root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runner.runtime,
		)
		rows.push(observedRow("SDT06C2C1_F7", "f7-bounded-one-over", result, runner.stats.invocations))
	}
	return rows
}

// ---------------------------------------------------------------------------
// W2 — the corrected executable correspondence gate
// ---------------------------------------------------------------------------

describe("SDT-06-C2-C1 W2 (R2) — corrected executable correspondence", () => {
	it("separates ACTUAL dispatch from the REPORTED counter and matches the frozen oracle field-for-field", async () => {
		const observed = [
			...(await observeF1()),
			...(await observeF2()),
			...(await observeF3()),
			...(await observeF4()),
			...(await observeF5()),
			...(await observeF6()),
			...(await observeF7()),
		]
		const oracle = loadOracleLines()
		const result = compareCorrespondence(oracle, observed)
		if (!result.ok) {
			throw new Error(
				`correspondence mismatch: ${JSON.stringify(result.problems, null, 2)}\nOBSERVED:\n${observed.join("\n")}`,
			)
		}
		expect(result.problems).toEqual([])
		expect(result.familyDenominators).toEqual({
			SDT06C2C1_F1: 6,
			SDT06C2C1_F2: 4,
			SDT06C2C1_F3: 3,
			SDT06C2C1_F4: 3,
			SDT06C2C1_F5: 5,
			SDT06C2C1_F6: 3,
			SDT06C2C1_F7: 4,
		})
		expect(oracle).toHaveLength(28)
		expect(observed).toHaveLength(28)
		// ACT-CLINEMM-SDT-06-C2-C1 ... -CONTINUATION-01 (Q4) — OPT-IN, TEST-ONLY
		// CAPTURE of the rows the comparator above ACTUALLY consumed. These are the
		// rows produced by the independent production observations, not regenerated
		// from the expected oracle and not inferred from the fact that the
		// comparison succeeded. When the env vars are unset (the default suite)
		// nothing is written and every assertion above is unchanged.
		const captureReceipt = process.env.SDT06C2C1_CONTINUATION_CAPTURE
		if (captureReceipt !== undefined && captureReceipt.length > 0) {
			fs.writeFileSync(
				captureReceipt,
				`${JSON.stringify(
					{
						schema: "family|id|status|reason|rows|head|complete|actual|reported",
						oracleRowCount: oracle.length,
						observedRowCount: observed.length,
						comparatorOk: result.ok,
						comparatorProblems: result.problems,
						familyDenominators: result.familyDenominators,
						observed,
					},
					null,
					2,
				)}\n`,
				"utf8",
			)
			const captureRows = process.env.SDT06C2C1_CONTINUATION_CAPTURE_ROWS
			if (captureRows !== undefined && captureRows.length > 0) {
				fs.writeFileSync(captureRows, `${observed.join("\n")}\n`, "utf8")
			}
		}
	})
})

// ---------------------------------------------------------------------------
// Comparator controls — a changed ACTUAL dispatch observation must be refused
// independently of an UNCHANGED suppressed public counter.
// ---------------------------------------------------------------------------

describe("SDT-06-C2-C1 W2 (R2) — comparator controls detect actual-vs-reported changes", () => {
	const oracle = [
		"SDT06C2C1_F1|case-a|status=complete|reason=none|rows=1|head=yes|complete=yes|actual=3|reported=3",
		"SDT06C2C1_F5|case-loss|status=refused|reason=authority_unavailable|rows=0|head=no|complete=no|actual=1|reported=0",
	]

	it("accepts an exact roster", () => {
		expect(compareCorrespondence(oracle, [...oracle]).ok).toBe(true)
	})

	it("detects a CHANGED ACTUAL dispatch observation while the suppressed public counter is UNCHANGED", () => {
		// `reported=0` is byte-identical; ONLY the independent actual count changed.
		const changedActual = oracle[1].replace("actual=1", "actual=0")
		expect(changedActual).toContain("reported=0")
		const result = compareCorrespondence(oracle, [oracle[0], changedActual])
		expect(result.ok).toBe(false)
		expect(result.problems.map((problem) => problem.kind)).toEqual(["mismatch"])
		expect(result.problems[0].id).toBe("case-loss")
	})

	it("detects a changed REPORTED counter independently of an unchanged actual count", () => {
		const changedReported = oracle[1].replace("reported=0", "reported=1")
		const result = compareCorrespondence(oracle, [oracle[0], changedReported])
		expect(result.ok).toBe(false)
		expect(result.problems.map((problem) => problem.kind)).toEqual(["mismatch"])
	})

	it("refuses an OMITTED row", () => {
		const result = compareCorrespondence(oracle, [oracle[0]])
		expect(result.ok).toBe(false)
		expect(result.problems.map((problem) => problem.kind)).toEqual(["missing"])
	})

	it("refuses an EXTRA row", () => {
		const result = compareCorrespondence(oracle, [
			...oracle,
			"SDT06C2C1_F1|case-c|status=complete|reason=none|rows=1|head=yes|complete=yes|actual=3|reported=3",
		])
		expect(result.ok).toBe(false)
		expect(result.problems.map((problem) => problem.kind)).toEqual(["extra"])
	})

	it("refuses a DUPLICATE case id", () => {
		const result = compareCorrespondence(oracle, [oracle[0], oracle[0], oracle[1]])
		expect(result.ok).toBe(false)
		expect(result.problems.map((problem) => problem.kind)).toContain("duplicate")
	})

	it("refuses a MALFORMED row", () => {
		const result = compareCorrespondence(oracle, ["garbage", oracle[0], oracle[1]])
		expect(result.ok).toBe(false)
		expect(result.problems.map((problem) => problem.kind)).toEqual(["malformed"])
	})
})
