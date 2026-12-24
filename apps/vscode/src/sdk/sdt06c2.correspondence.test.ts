/**
 * ACT-CLINEMM-SDT-06-C2-STORAGE-IDENTITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 *
 * W2 — executable six-family correspondence between the VERIFIED successor
 * model harness (`tools/formal-verification/verification/
 * sdt06c2.correspondence-harness.dfy`) and INDEPENDENT production observations
 * produced from the REAL receiving kernel / registered tool over disposable
 * local Git repositories and controlled host/runtime doubles.
 *
 * The oracle rows are the frozen output of the executed harness
 * (`__tests__/fixtures/sdt06c2.oracle-rows.txt`); no model expectation is
 * copied into an observation — each observed row is built from the actual
 * GitHistoryResult the production seam returned.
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
	type GitHistoryExecOutcome,
	type GitHistoryExecRequest,
	type GitHistoryInspectionAuthority,
	type GitHistoryLimits,
	type GitHistoryResult,
	type GitHistoryRuntime,
	runGitHistoryInspection,
} from "./git-history-inspection"
import { type RepositoryInspectionHost, runInspectGitHistoryToolRequest } from "./repository-inspection-tool"

// ---------------------------------------------------------------------------
// Frozen oracle rows (executed harness output)
// ---------------------------------------------------------------------------

const ORACLE_FILE = path.join(__dirname, "__tests__", "fixtures", "sdt06c2.oracle-rows.txt")

function loadOracleLines(): string[] {
	return fs
		.readFileSync(ORACLE_FILE, "utf8")
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0)
}

// ---------------------------------------------------------------------------
// Deterministic comparator (no count-only comparison)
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
	if (!parts[0].startsWith("SDT06C2_")) return undefined
	return parts[1]
}

/**
 * Compare the frozen oracle roster with the independently observed rows.
 * Requires distinct case ids and COMPLETE case/field coverage: a missing row, an
 * extra row, a duplicate id, a malformed row or ANY changed field is a failure.
 */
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

/** A linear disposable repository with `count` commits. */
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
		taskId: "sdt06c2-corr",
		ownerId: "sdt06c2-corr",
		grantEpoch: 1,
		decisionEpoch: 1,
		valid: true,
		resolvePathAuthority: () => true,
		revalidateAuthority: () => true,
	}
}

/** Build the observed row from the ACTUAL returned production result. */
function observedRow(family: string, id: string, result: GitHistoryResult): string {
	const status = result.status
	const reason = result.reason ?? "none"
	const head = result.capturedHead === undefined ? "no" : "yes"
	const complete = result.scopeComplete ? "yes" : "no"
	const dispatch = result.invocationCount > 0 ? "yes" : "no"
	return `${family}|${id}|status=${status}|reason=${reason}|rows=${result.rowCount}|head=${head}|complete=${complete}|dispatch=${dispatch}`
}

/** Replace a directory at the SAME absolute path with a DIFFERENT object. */
function substituteDirectory(target: string, replacement: string): void {
	fs.rmSync(target, { recursive: true, force: true })
	fs.cpSync(replacement, target, { recursive: true })
}

// ---------------------------------------------------------------------------
// Independent production observations — F1 (receiving request / command)
// ---------------------------------------------------------------------------

async function observeF1(): Promise<string[]> {
	const rows: string[] = []
	const { root } = buildLinear("sdt06c2-f1-", 2)
	const authority = authorityFor(root)

	// f1-valid-commit — ordinary authorized read.
	rows.push(
		observedRow(
			"SDT06C2_F1",
			"f1-valid-commit",
			await runGitHistoryInspection(
				{ operationId: "f1-valid-commit", mode: "commit" },
				authority,
				DEFAULT_GIT_HISTORY_LIMITS,
			),
		),
	)
	// f1-abbreviated-oid — abbreviated (non-full) object id.
	rows.push(
		observedRow(
			"SDT06C2_F1",
			"f1-abbreviated-oid",
			await runGitHistoryInspection(
				{ operationId: "f1-abbreviated-oid", mode: "commit", revision: "abc1234" },
				authority,
				DEFAULT_GIT_HISTORY_LIMITS,
			),
		),
	)
	// f1-nonliteral-directory — a directory operand that escapes the root.
	rows.push(
		observedRow(
			"SDT06C2_F1",
			"f1-nonliteral-directory",
			await runGitHistoryInspection(
				{ operationId: "f1-nonliteral-directory", mode: "changes", from: "HEAD", directory: "../outside" },
				authority,
				DEFAULT_GIT_HISTORY_LIMITS,
			),
		),
	)
	// f1-unadmitted-nested-pack-store — F2-A: nested object store outside root.
	{
		const parent = tempDir("sdt06c2-f1-nested-")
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
		rows.push(
			observedRow(
				"SDT06C2_F1",
				"f1-unadmitted-nested-pack-store",
				await runGitHistoryInspection(
					{ operationId: "f1-unadmitted-nested-pack-store", mode: "commit" },
					authorityFor(work),
					DEFAULT_GIT_HISTORY_LIMITS,
				),
			),
		)
	}
	// f1-unadmitted-external-metadata — separate git dir outside the root.
	{
		const parent = tempDir("sdt06c2-f1-ext-")
		const work = path.join(parent, "work")
		fs.mkdirSync(work)
		gitRun(parent, ["init", "-q", "-b", "main", `--separate-git-dir=${path.join(parent, "external-meta")}`, work])
		fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
		gitRun(work, ["config", "user.email", "inert@example.invalid"])
		gitRun(work, ["config", "user.name", "inert"])
		gitRun(work, ["add", "-A"])
		gitRun(work, ["commit", "-q", "-m", "c1"])
		rows.push(
			observedRow(
				"SDT06C2_F1",
				"f1-unadmitted-external-metadata",
				await runGitHistoryInspection(
					{ operationId: "f1-unadmitted-external-metadata", mode: "commit" },
					authorityFor(work),
					DEFAULT_GIT_HISTORY_LIMITS,
				),
			),
		)
	}
	// f1-unadmitted-commondir-redirect — commondir marker escaping the root.
	{
		const parent = tempDir("sdt06c2-f1-common-")
		const work = path.join(parent, "work")
		fs.mkdirSync(work)
		initRepoAt(work)
		fs.mkdirSync(path.join(parent, "external-common"))
		fs.writeFileSync(path.join(work, ".git", "commondir"), `${path.join(parent, "external-common")}\n`, "utf8")
		rows.push(
			observedRow(
				"SDT06C2_F1",
				"f1-unadmitted-commondir-redirect",
				await runGitHistoryInspection(
					{ operationId: "f1-unadmitted-commondir-redirect", mode: "commit" },
					authorityFor(work),
					DEFAULT_GIT_HISTORY_LIMITS,
				),
			),
		)
	}
	return rows
}

// ---------------------------------------------------------------------------
// Independent production observations — F2 (immutable pin and truth)
// ---------------------------------------------------------------------------

async function observeF2(): Promise<string[]> {
	const rows: string[] = []
	const linear = buildLinear("sdt06c2-f2-", 3)
	const authority = authorityFor(linear.root)

	rows.push(
		observedRow(
			"SDT06C2_F2",
			"f2-linear-history",
			await runGitHistoryInspection(
				{ operationId: "f2-linear-history", mode: "history", limit: 10 },
				authority,
				DEFAULT_GIT_HISTORY_LIMITS,
			),
		),
	)
	rows.push(
		observedRow(
			"SDT06C2_F2",
			"f2-ancestry-true",
			await runGitHistoryInspection(
				{ operationId: "f2-ancestry-true", mode: "ancestry", ancestor: linear.first, descendant: linear.head },
				authority,
				DEFAULT_GIT_HISTORY_LIMITS,
			),
		),
	)
	// f2-shallow-history-incomplete-graph — depth-1 shallow clone (F4 delta).
	{
		const parent = tempDir("sdt06c2-f2-shallow-")
		const shallow = path.join(parent, "shallow")
		gitRun(parent, ["clone", "-q", "--depth", "1", `file://${linear.root}`, shallow])
		rows.push(
			observedRow(
				"SDT06C2_F2",
				"f2-shallow-history-incomplete-graph",
				await runGitHistoryInspection(
					{ operationId: "f2-shallow-history-incomplete-graph", mode: "history", limit: 10 },
					authorityFor(fs.realpathSync(shallow)),
					DEFAULT_GIT_HISTORY_LIMITS,
				),
			),
		)
	}
	// f2-positive-membership-changes — one changed path between two exact commits.
	{
		const work = buildLinear("sdt06c2-f2-chg-", 1)
		fs.writeFileSync(path.join(work.root, "added.txt"), "added\n", "utf8")
		const head = commitAll(work.root, "second")
		rows.push(
			observedRow(
				"SDT06C2_F2",
				"f2-positive-membership-changes",
				await runGitHistoryInspection(
					{ operationId: "f2-positive-membership-changes", mode: "changes", from: work.first, to: head },
					authorityFor(work.root),
					DEFAULT_GIT_HISTORY_LIMITS,
				),
			),
		)
	}
	return rows
}

// ---------------------------------------------------------------------------
// Independent production observations — F3 (resource / stop conservation)
// ---------------------------------------------------------------------------

async function observeF3(): Promise<string[]> {
	const rows: string[] = []
	const linear = buildLinear("sdt06c2-f3-", 3)

	// f3-cancel-before-dispatch — cancellation observed before any dispatch.
	rows.push(
		observedRow(
			"SDT06C2_F3",
			"f3-cancel-before-dispatch",
			await runGitHistoryInspection(
				{ operationId: "f3-cancel-before-dispatch", mode: "history", limit: 10 },
				authorityFor(linear.root),
				DEFAULT_GIT_HISTORY_LIMITS,
				() => true,
			),
		),
	)
	// f3-cancel-after-first-dispatch — cancellation observed after invocation 1.
	{
		let calls = 0
		const runtime: GitHistoryRuntime = {
			now: () => Date.now(),
			exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
				const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
				calls += 1
				return outcome
			},
		}
		const result = await runGitHistoryInspection(
			{ operationId: "f3-cancel-after-first-dispatch", mode: "history", limit: 10 },
			authorityFor(linear.root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => calls >= 1,
			runtime,
		)
		expect(calls).toBe(1)
		rows.push(observedRow("SDT06C2_F3", "f3-cancel-after-first-dispatch", result))
	}
	// f3-history-limit-cut — a row-limit cut is a bounded partial observation.
	rows.push(
		observedRow(
			"SDT06C2_F3",
			"f3-history-limit-cut",
			await runGitHistoryInspection(
				{ operationId: "f3-history-limit-cut", mode: "history", limit: 1 },
				authorityFor(linear.root),
				DEFAULT_GIT_HISTORY_LIMITS,
			),
		),
	)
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
		const root = initRepo("sdt06c2-f4-raw-")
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
		rows.push(
			observedRow(
				"SDT06C2_F4",
				"f4-invalid-utf8-pathname",
				await runGitHistoryInspection(
					{ operationId: "f4-invalid-utf8-pathname", mode: "changes", from: base, to: rawCommit },
					authorityFor(root),
					DEFAULT_GIT_HISTORY_LIMITS,
				),
			),
		)
	}
	// f4-missing-terminal-nul — a frame stream missing its terminal NUL.
	{
		const work = buildLinear("sdt06c2-f4-nul-", 1)
		fs.writeFileSync(path.join(work.root, "added.txt"), "added\n", "utf8")
		const head = commitAll(work.root, "second")
		const runtime: GitHistoryRuntime = {
			now: () => Date.now(),
			exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
				const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
				if (outcome.kind === "exit" && request.args[0] === "diff-tree") {
					const raw = outcome.stdout
					const truncated = raw.subarray(0, raw.length - 1)
					return { ...outcome, stdout: truncated, stdoutBytes: truncated.length }
				}
				return outcome
			},
		}
		rows.push(
			observedRow(
				"SDT06C2_F4",
				"f4-missing-terminal-nul",
				await runGitHistoryInspection(
					{ operationId: "f4-missing-terminal-nul", mode: "changes", from: work.first, to: head },
					authorityFor(work.root),
					DEFAULT_GIT_HISTORY_LIMITS,
					() => false,
					runtime,
				),
			),
		)
	}
	// f4-valid-utf8-changes-complete — three valid changed paths round-trip exactly.
	{
		const work = buildLinear("sdt06c2-f4-valid-", 1)
		fs.writeFileSync(path.join(work.root, "added-one.txt"), "1\n", "utf8")
		fs.writeFileSync(path.join(work.root, "added-two.txt"), "2\n", "utf8")
		fs.writeFileSync(path.join(work.root, "f0.txt"), "changed\n", "utf8")
		const head = commitAll(work.root, "three-changes")
		rows.push(
			observedRow(
				"SDT06C2_F4",
				"f4-valid-utf8-changes-complete",
				await runGitHistoryInspection(
					{ operationId: "f4-valid-utf8-changes-complete", mode: "changes", from: work.first, to: head },
					authorityFor(work.root),
					DEFAULT_GIT_HISTORY_LIMITS,
				),
			),
		)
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

/**
 * Host double for the registered `inspect_git_history` tool. `onPathCall` fires
 * on the Nth `resolvePathAuthority` observation (call 1 is the kernel's
 * admission-root check; call 2 is the OUTER publication gate), which is how the
 * two publication cases inject their loss at the real outer boundary.
 */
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
				taskId: "sdt06c2-corr",
				ownerId: "sdt06c2-corr",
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
// Independent production observations — F5 (authority/identity through publication)
// ---------------------------------------------------------------------------

async function observeF5(): Promise<string[]> {
	const rows: string[] = []
	const linear = buildLinear("sdt06c2-f5-", 1)

	// f5-same-identity-positive — equal path, SAME storage identity.
	rows.push(
		observedRow(
			"SDT06C2_F5",
			"f5-same-identity-positive",
			await runGitHistoryInspection(
				{ operationId: "f5-same-identity-positive", mode: "commit" },
				authorityFor(linear.root),
				DEFAULT_GIT_HISTORY_LIMITS,
			),
		),
	)
	// f5-equal-path-substituted-storage — equal path, DIFFERENT storage object.
	{
		const parent = tempDir("sdt06c2-f5-swap-")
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
		let calls = 0
		const runtime: GitHistoryRuntime = {
			now: () => Date.now(),
			exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
				const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
				calls += 1
				if (calls === 1) substituteDirectory(path.join(work, ".git"), path.join(other, ".git"))
				return outcome
			},
		}
		rows.push(
			observedRow(
				"SDT06C2_F5",
				"f5-equal-path-substituted-storage",
				await runGitHistoryInspection(
					{ operationId: "f5-equal-path-substituted-storage", mode: "commit" },
					authorityFor(work),
					DEFAULT_GIT_HISTORY_LIMITS,
					() => false,
					runtime,
				),
			),
		)
	}
	// f5-loss-latched-despite-recovery — loss latches even when storage looks healthy again.
	{
		const parent = tempDir("sdt06c2-f5-latch-")
		const work = path.join(parent, "work")
		fs.mkdirSync(work)
		initRepoAt(work)
		fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
		commitAll(work, "original")
		const snapshot = path.join(parent, "snapshot-git")
		fs.cpSync(path.join(work, ".git"), snapshot, { recursive: true })
		let calls = 0
		const runtime: GitHistoryRuntime = {
			now: () => Date.now(),
			exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
				const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
				calls += 1
				if (calls >= 1) substituteDirectory(path.join(work, ".git"), snapshot)
				return outcome
			},
		}
		rows.push(
			observedRow(
				"SDT06C2_F5",
				"f5-loss-latched-despite-recovery",
				await runGitHistoryInspection(
					{ operationId: "f5-loss-latched-despite-recovery", mode: "commit" },
					authorityFor(work),
					DEFAULT_GIT_HISTORY_LIMITS,
					() => false,
					runtime,
				),
			),
		)
	}
	// f5-publication-binding-revoked — the OUTER publication gate sees the SAME
	// binding no longer current (revoked on its own revalidation call).
	{
		const work = buildLinear("sdt06c2-f5-pubrev-", 2)
		const probe = countedHost(work.root)
		await runInspectGitHistoryToolRequest(
			{ operationId: "f5-publication-binding-revoked", mode: "commit" },
			TOOL_CONTEXT,
			probe.host,
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		const totalAuthorityCalls = probe.stats.authorityCalls
		const { host } = countedHost(work.root, totalAuthorityCalls)
		rows.push(
			observedRow(
				"SDT06C2_F5",
				"f5-publication-binding-revoked",
				await runInspectGitHistoryToolRequest(
					{ operationId: "f5-publication-binding-revoked", mode: "commit" },
					TOOL_CONTEXT,
					host,
					DEFAULT_GIT_HISTORY_LIMITS,
				),
			),
		)
	}
	// f5-publication-storage-swap — the OUTER publication gate re-consumes the
	// ORIGINAL storage identity and observes it replaced at the equal path.
	{
		const work = buildLinear("sdt06c2-f5-pubswap-", 2)
		const other = buildLinear("sdt06c2-f5-pubswap-other-", 1)
		const { host } = countedHost(work.root, undefined, (call) => {
			// Call 1 is the kernel's admission-root check; call 2 is the OUTER
			// publication gate — swap the storage exactly there.
			if (call === 2) substituteDirectory(path.join(work.root, ".git"), path.join(other.root, ".git"))
		})
		rows.push(
			observedRow(
				"SDT06C2_F5",
				"f5-publication-storage-swap",
				await runInspectGitHistoryToolRequest(
					{ operationId: "f5-publication-storage-swap", mode: "commit" },
					TOOL_CONTEXT,
					host,
					DEFAULT_GIT_HISTORY_LIMITS,
				),
			),
		)
	}
	return rows
}

// ---------------------------------------------------------------------------
// Independent production observations — F6 (final UTF-8 envelope)
// ---------------------------------------------------------------------------

async function observeF6(): Promise<string[]> {
	const rows: string[] = []
	const work = buildLinear("sdt06c2-f6-", 1)
	const operationId = "f6-envelope"
	// A zero-reserve ceiling lets the byte cap bind at the REAL finalizer without
	// the decision relation cutting rows first.
	const probeLimits: GitHistoryLimits = { ...DEFAULT_GIT_HISTORY_LIMITS, envelopeReserve: 0 }
	const { host } = countedHost(work.root)
	const candidate = await runInspectGitHistoryToolRequest(
		{ operationId, mode: "history", limit: 2 },
		TOOL_CONTEXT,
		host,
		probeLimits,
	)
	const exactBytes = Buffer.byteLength(JSON.stringify(candidate), "utf8")

	// f6-exact-fit — the candidate serializes to EXACTLY the host-owned cap.
	rows.push(
		observedRow(
			"SDT06C2_F6",
			"f6-exact-fit",
			await runInspectGitHistoryToolRequest(
				{ operationId, mode: "history", limit: 2 },
				TOOL_CONTEXT,
				countedHost(work.root).host,
				{
					...probeLimits,
					maxOutputChars: exactBytes,
				},
			),
		),
	)
	// f6-one-over-trim — one byte over the cap: whole-row trim, no false complete.
	rows.push(
		observedRow(
			"SDT06C2_F6",
			"f6-one-over-trim",
			await runInspectGitHistoryToolRequest(
				{ operationId, mode: "history", limit: 2 },
				TOOL_CONTEXT,
				countedHost(work.root).host,
				{ ...probeLimits, maxOutputChars: exactBytes - 1 },
			),
		),
	)
	// f6-infeasible-cap — a cap below the minimal legal envelope: refusal, no work.
	rows.push(
		observedRow(
			"SDT06C2_F6",
			"f6-infeasible-cap",
			await runInspectGitHistoryToolRequest(
				{ operationId, mode: "history", limit: 2 },
				TOOL_CONTEXT,
				countedHost(work.root).host,
				{ ...DEFAULT_GIT_HISTORY_LIMITS, maxOutputChars: 256 },
			),
		),
	)
	return rows
}

// ---------------------------------------------------------------------------
// W2 — the six-family executable correspondence gate
// ---------------------------------------------------------------------------

describe("SDT-06-C2 W2 — executable six-family correspondence (oracle vs production)", () => {
	it("produces independent production rows for ALL six families and matches the frozen oracle field-for-field", async () => {
		const observed = [
			...(await observeF1()),
			...(await observeF2()),
			...(await observeF3()),
			...(await observeF4()),
			...(await observeF5()),
			...(await observeF6()),
		]
		const oracle = loadOracleLines()
		const result = compareCorrespondence(oracle, observed)
		if (!result.ok) {
			throw new Error(`correspondence mismatch: ${JSON.stringify(result.problems, null, 2)}`)
		}
		expect(result.problems).toEqual([])
		// Family denominators are frozen by the oracle roster.
		expect(result.familyDenominators).toEqual({
			SDT06C2_F1: 6,
			SDT06C2_F2: 4,
			SDT06C2_F3: 3,
			SDT06C2_F4: 3,
			SDT06C2_F5: 5,
			SDT06C2_F6: 3,
		})
		expect(oracle).toHaveLength(24)
		expect(observed).toHaveLength(24)
	})
})

describe("SDT-06-C2 W2 — comparator controls (omission / extra / duplicate / changed are all refused)", () => {
	const oracle = [
		"SDT06C2_F1|case-a|status=complete|reason=none|rows=1|head=yes|complete=yes|dispatch=yes",
		"SDT06C2_F1|case-b|status=refused|reason=out_of_scope|rows=0|head=no|complete=no|dispatch=no",
	]

	it("accepts an exact roster", () => {
		expect(compareCorrespondence(oracle, [...oracle]).ok).toBe(true)
	})

	it("refuses an OMITTED row", () => {
		const result = compareCorrespondence(oracle, [oracle[0]])
		expect(result.ok).toBe(false)
		expect(result.problems.map((problem) => problem.kind)).toEqual(["missing"])
	})

	it("refuses an EXTRA row", () => {
		const result = compareCorrespondence(oracle, [
			...oracle,
			"SDT06C2_F1|case-c|status=complete|reason=none|rows=1|head=yes|complete=yes|dispatch=yes",
		])
		expect(result.ok).toBe(false)
		expect(result.problems.map((problem) => problem.kind)).toEqual(["extra"])
	})

	it("refuses a DUPLICATE case id", () => {
		const result = compareCorrespondence(oracle, [oracle[0], oracle[0], oracle[1]])
		expect(result.ok).toBe(false)
		expect(result.problems.map((problem) => problem.kind)).toContain("duplicate")
	})

	it("refuses a CHANGED field (no count-only comparison)", () => {
		const changed = oracle[0].replace("status=complete", "status=truncated")
		const result = compareCorrespondence(oracle, [changed, oracle[1]])
		expect(result.ok).toBe(false)
		expect(result.problems.map((problem) => problem.kind)).toEqual(["mismatch"])
	})

	it("refuses a MALFORMED row", () => {
		const result = compareCorrespondence(oracle, ["garbage", oracle[0], oracle[1]])
		expect(result.ok).toBe(false)
		expect(result.problems.map((problem) => problem.kind)).toEqual(["malformed"])
	})
})
