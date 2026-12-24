/**
 * ACT-CLINEMM-SDT-06-C2-C1-BOUNDED-STORAGE-AND-CORRESPONDENCE-CLOSURE-01-CONTINUATION-01
 *
 * Q2 — CORRECTED TEMPORAL WITNESSES ONLY.  PRODUCTION_DELTA = NONE.
 *
 * The C2-C1 pin-retention witness
 * (`sdt06c2c1.registered-composition-gap.witness.test.ts`, "RETAINS the pin across
 * a later ref movement") changed the fixture ref AFTER the operation had already
 * RETURNED and then re-read the returned value. That is a STATIC-RESULT
 * conservation witness, not evidence that an OUTSTANDING operation keeps its
 * first pin. This file closes exactly that temporal gap:
 *
 *   Q2a  a BENIGN fixture ref-state change happens AFTER the original
 *        admission/pin and BEFORE the SAME operation returns, driven through the
 *        incumbent counting `GitHistoryRuntime.exec` seam. The admitted storage
 *        identity and the original host binding are conserved, so the operation
 *        stays admissible. The ORIGINAL pin must still be conserved (no
 *        recapture) and the returned disposition truthful.
 *
 *   Q2b  within ONE original outstanding operation, in this finite order:
 *        original admitted binding -> loss observed on the receiving/continuation
 *        boundary -> the ORIGINAL admitted storage object is restored and
 *        INDEPENDENTLY observed healthy again while the operation is still
 *        outstanding -> no revival, no follow-on protected dispatch -> refusal
 *        with retained metadata and public counters suppressed at final return.
 *
 *   Q3   the accounting SCOPE of `GIT_STORAGE_AGGREGATE_ENTRY_BUDGET`: it is a
 *        PER-DISCOVERY-PASS aggregate bound (20,000 across the directories of ONE
 *        `discoverGitStoragePerimeter` call), NOT a cumulative operation-wide
 *        20,000-entry budget. The 1,024-name cap stays the per-directory bound.
 *
 * Every assertion drives the REAL production seam over disposable temp
 * repositories under `os.tmpdir()` only. NOT LIVE. Never the operator workspace.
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
	type GitHistoryRuntime,
	gitStoragePerimeterIntact,
	runGitHistoryInspection,
} from "./git-history-inspection"
import {
	type GitHistoryDecisionCeilings,
	INITIAL_GIT_HISTORY_DECISION_STATE,
	stepGitHistoryDiscovery,
} from "./git-history-inspection-decision"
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

function authorityFor(root: string): GitHistoryInspectionAuthority {
	return {
		authorizedRoot: root,
		taskId: "sdt06c2c1-cont",
		ownerId: "sdt06c2c1-cont",
		grantEpoch: 1,
		decisionEpoch: 1,
		valid: true,
		resolvePathAuthority: () => true,
		revalidateAuthority: () => true,
	}
}

/** R1/R4: an ordinary loose repository — every loose object is admitted storage. */
function looseRepo(prefix: string): { root: string; head: string } {
	const root = initRepo(prefix)
	fs.writeFileSync(path.join(root, "a.txt"), "a\n", "utf8")
	const head = commitAll(root, "loose")
	return { root, head }
}

const TOOL_CONTEXT = {} as never

/** Controlled host double: counts the incumbent authority seam calls it answers. */
interface CountedHost {
	readonly host: RepositoryInspectionHost
	readonly stats: { authorityCalls: number; pathCalls: number }
}

function countedHost(root: string, onPathCall?: (call: number) => void): CountedHost {
	const stats = { authorityCalls: 0, pathCalls: 0 }
	const host: RepositoryInspectionHost = {
		resolveAuthorityRevision: () => 1,
		resolveAuthority: (decisionEpoch: number) => {
			stats.authorityCalls += 1
			if (decisionEpoch !== 1) return undefined
			return {
				authorizedRoot: root,
				taskId: "sdt06c2c1-cont",
				ownerId: "sdt06c2c1-cont",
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

// ---------------------------------------------------------------------------
// Q2a — the ORIGINAL pin is conserved while the SAME operation is outstanding
// ---------------------------------------------------------------------------

describe("SDT-06-C2-C1 continuation Q2a — pin conservation DURING the outstanding operation", () => {
	/**
	 * REAL_PRODUCTION_SEAM: `runGitHistoryInspection` over the incumbent counting
	 * `GitHistoryRuntime.exec` delegate. The ref move is a BENIGN fixture
	 * ref-state change: `update-ref refs/heads/main <existing commit>` creates no
	 * new object and no new storage directory, so every admitted storage component
	 * keeps its original dev/ino and the original host binding stays current. The
	 * move happens AFTER the pin-capture invocation returned and BEFORE the same
	 * operation returns.
	 */
	it("Q2a: a benign ref move mid-operation does NOT recapture the pin and the disposition stays truthful", async () => {
		const root = initRepo("sdt06c2c1-q2a-")
		fs.writeFileSync(path.join(root, "base.txt"), "base\n", "utf8")
		const base = commitAll(root, "base")
		// A side commit that EXISTS BEFORE admission (so moving to it adds NO object).
		gitRun(root, ["checkout", "-q", "-b", "side"])
		fs.writeFileSync(path.join(root, "side.txt"), "side\n", "utf8")
		const sideCommit = commitAll(root, "side")
		gitRun(root, ["checkout", "-q", "main"])
		fs.writeFileSync(path.join(root, "main.txt"), "main\n", "utf8")
		const pinCommit = commitAll(root, "main")
		expect(sideCommit).not.toBe(pinCommit)
		expect(sideCommit).not.toBe(base)

		const admitted = discoverGitStoragePerimeter(root, DEFAULT_GIT_HISTORY_LIMITS.maxDirectoryChars)
		expect(admitted).toBeDefined()
		const admittedPerimeter = admitted as NonNullable<typeof admitted>

		const events: string[] = []
		const stats = { invocations: 0 }
		let pinInvocationArgs: readonly string[] | undefined
		let movedDuringOperation = false
		let storageIntactAtMove: boolean | undefined
		const runtime: GitHistoryRuntime = {
			now: () => Date.now(),
			exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
				stats.invocations += 1
				const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
				// Q2A_PIN_HOOK: invocation 2 is the ONCE-ONLY pin capture.
				if (stats.invocations === 2) {
					pinInvocationArgs = request.args
					events.push("pin-capture-invocation-returned")
					gitRun(root, ["update-ref", "refs/heads/main", sideCommit])
					movedDuringOperation = true
					storageIntactAtMove = gitStoragePerimeterIntact(
						root,
						DEFAULT_GIT_HISTORY_LIMITS.maxDirectoryChars,
						admittedPerimeter,
					)
					events.push("benign-ref-move-during-outstanding-operation")
				}
				return outcome
			},
		}

		const result = await runGitHistoryInspection(
			{ operationId: "q2a-pin-in-flight", mode: "history", limit: 10 },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
			() => false,
			runtime,
		)
		events.push("operation-returned")

		// --- event order: the move happened INSIDE the outstanding operation ---
		expect(events).toEqual([
			"pin-capture-invocation-returned",
			"benign-ref-move-during-outstanding-operation",
			"operation-returned",
		])
		expect(pinInvocationArgs).toEqual(["rev-parse", "--verify", "--quiet", "HEAD"])
		expect(movedDuringOperation).toBe(true)

		// --- the admitted storage identity was conserved, so this is a genuine
		//     same-identity ref move (not a changed storage context) ---
		expect(storageIntactAtMove).toBe(true)
		expect(gitStoragePerimeterIntact(root, DEFAULT_GIT_HISTORY_LIMITS.maxDirectoryChars, admittedPerimeter)).toBe(true)

		// --- an INDEPENDENT later ref-state observation (fixture, after the fact) ---
		const observedHeadAfter = gitRun(root, ["rev-parse", "HEAD"]).toString("utf8").trim()
		expect(observedHeadAfter).toBe(sideCommit)
		expect(observedHeadAfter).not.toBe(pinCommit)

		// --- subsequent eligible receiving actions DID occur, on the ORIGINAL pin ---
		expect(stats.invocations).toBeGreaterThan(2)

		// --- ORIGINAL pin conserved: no recapture ---
		expect(result.status).toBe("complete")
		expect(result.capturedHead).toBe(pinCommit)
		const commits = result.rows.filter((row) => row.kind === "commit").map((row) => (row as { commit: string }).commit)
		expect(commits[0]).toBe(pinCommit)
		expect(commits).not.toContain(sideCommit)
		// --- truthful disposition ---
		expect(result.authorityApplied).toBe(true)
		expect(result.invocationCount).toBe(stats.invocations)
	})
})

// ---------------------------------------------------------------------------
// Q2b — loss is absorbed within ONE outstanding operation, even though the
//       storage is independently observed healthy again before final return
// ---------------------------------------------------------------------------

describe("SDT-06-C2-C1 continuation Q2b — same-operation loss absorption", () => {
	/**
	 * REAL_PRODUCTION_SEAM: the actual registered tool continuation
	 * `runInspectGitHistoryToolRequest` (kernel + final publication boundary) over
	 * a controlled host double and the incumbent counting runtime delegate.
	 *
	 * The finite order established for ONE original operation is:
	 *   1. original admitted binding + permissible actions (the admission invoke runs)
	 *   2. loss observed on the receiving/continuation boundary (the storage object
	 *      at the SAME pathname becomes a DIFFERENT object -> identity loss -> the
	 *      incumbent transition latches an authority loss)
	 *   3. the ORIGINAL admitted storage object is restored and INDEPENDENTLY
	 *      observed HEALTHY again while this operation is still outstanding (at the
	 *      ACTUAL final publication boundary, before the storage observation is
	 *      re-consumed)
	 *   4. no revival and no follow-on protected dispatch
	 *   5. refusal with retained metadata and public counters suppressed at final return
	 */
	it("Q2b: a latched loss is NOT revived by a healthy later observation inside the SAME operation", async () => {
		const parent = tempDir("sdt06c2c1-q2b-")
		const work = path.join(parent, "work")
		fs.mkdirSync(work)
		gitRun(work, ["init", "-q", "-b", "main", "."])
		gitRun(work, ["config", "user.email", "inert@example.invalid"])
		gitRun(work, ["config", "user.name", "inert"])
		fs.writeFileSync(path.join(work, "a.txt"), "a\n", "utf8")
		commitAll(work, "original")

		const originalGit = path.join(work, ".git")
		const admitted = discoverGitStoragePerimeter(work, DEFAULT_GIT_HISTORY_LIMITS.maxDirectoryChars)
		expect(admitted).toBeDefined()
		const admittedPerimeter = admitted as NonNullable<typeof admitted>
		const snapshot = path.join(parent, "snapshot-git")
		fs.cpSync(originalGit, snapshot, { recursive: true })
		const hold = path.join(parent, "hold")

		const events: string[] = []
		const stats = { invocations: 0 }
		let substituted = false
		let healthyAtPublicationBoundary: boolean | undefined

		const runtime: GitHistoryRuntime = {
			now: () => Date.now(),
			exec: async (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> => {
				stats.invocations += 1
				const outcome = await DEFAULT_GIT_HISTORY_RUNTIME.exec(request)
				// Q2B_LOSS_HOOK: loss on the receiving boundary at the SAME pathname.
				if (stats.invocations === 1 && !substituted) {
					substituted = true
					fs.renameSync(originalGit, hold)
					fs.cpSync(snapshot, originalGit, { recursive: true })
					events.push("loss-observed-on-receiving-boundary")
				}
				return outcome
			},
		}

		const { host } = countedHost(work, (call) => {
			// Path call 1 is the kernel's root admission; path call 2 is the outer
			// publication gate's `usable(authorizedRoot)` — INSIDE this same
			// outstanding operation, AFTER the kernel returned and BEFORE the
			// publication gate re-consumes the storage observation.
			if (call === 2) {
				// (3) Restore the ORIGINAL admitted storage object (its original
				// filesystem identity) BEFORE the storage observation is re-consumed.
				fs.rmSync(originalGit, { recursive: true, force: true })
				fs.renameSync(hold, originalGit)
				healthyAtPublicationBoundary = gitStoragePerimeterIntact(
					work,
					DEFAULT_GIT_HISTORY_LIMITS.maxDirectoryChars,
					admittedPerimeter,
				)
				events.push("storage-healthy-at-publication-boundary")
			}
		})

		const result = await runInspectGitHistoryToolRequest(
			{ operationId: "q2b-same-operation-loss-recovery", mode: "commit" },
			TOOL_CONTEXT,
			host,
			DEFAULT_GIT_HISTORY_LIMITS,
			runtime,
		)
		events.push("operation-returned")

		// (2) the loss really happened, INSIDE the operation.
		expect(substituted).toBe(true)
		// (3) the healthy later premise really was observed, INSIDE the same
		// operation, at the ACTUAL publication boundary — not after return and not
		// by a replacement fixture.
		expect(healthyAtPublicationBoundary).toBe(true)
		expect(events).toEqual([
			"loss-observed-on-receiving-boundary",
			"storage-healthy-at-publication-boundary",
			"operation-returned",
		])

		// (4) NO follow-on protected dispatch: the real receiving action count is 1.
		expect(stats.invocations).toBe(1)

		// (5) refusal, retained metadata and public counters suppressed.
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("authority_unavailable")
		expect(result.invocationCount).toBe(0)
		expect(result.capturedHead).toBeUndefined()
		expect(result.rows).toHaveLength(0)
		expect(result.rowCount).toBe(0)
		expect(result.scopeComplete).toBe(false)
	})
})

describe("SDT-06-C2-C1 continuation Q2b — explicit composition premise", () => {
	/**
	 * REAL_PRODUCTION_SEAM (composition): the kernel's own `settleAuthority()`
	 * short-circuits once a loss is latched, so the kernel does not consult the
	 * healthy later observation again. The absorption property itself is therefore
	 * established directly on the frozen pure transition the kernel uses, with the
	 * real host ceilings. No synthetic promotion: the premise is labelled as an
	 * explicit composition of the frozen incumbent transition.
	 */
	it("Q2b COMPOSITION: the incumbent transition absorbs every later event after an authority loss", () => {
		const ceilings: GitHistoryDecisionCeilings = {
			rowLimit: 2,
			maxInvocations: DEFAULT_GIT_HISTORY_LIMITS.maxInvocations,
			maxExaminedRecords: DEFAULT_GIT_HISTORY_LIMITS.maxExaminedRecords,
			maxAggregateBytes: DEFAULT_GIT_HISTORY_LIMITS.maxAggregateBytes,
			maxOutputChars: DEFAULT_GIT_HISTORY_LIMITS.maxOutputChars,
			envelopeReserve: DEFAULT_GIT_HISTORY_LIMITS.envelopeReserve,
		}
		// A healthy admissible event BEFORE the loss is admitted...
		const healthyBefore = stepGitHistoryDiscovery(
			INITIAL_GIT_HISTORY_DECISION_STATE,
			{ kind: "invocation_reserved" },
			ceilings,
		)
		expect(healthyBefore.admitted).toBe(true)
		expect(healthyBefore.state.invocations).toBe(1)
		expect(healthyBefore.state.authorityLost).toBe(false)

		// ...then the loss is observed and latches...
		const lost = stepGitHistoryDiscovery(healthyBefore.state, { kind: "authority_loss" }, ceilings)
		expect(lost.admitted).toBe(false)
		expect(lost.state.authorityLost).toBe(true)

		// ...and an otherwise-admissible later event (a healthy observation) is
		// ABSORBED: no state change, no admission, the latch survives.
		const absorbed = stepGitHistoryDiscovery(lost.state, { kind: "invocation_reserved" }, ceilings)
		expect(absorbed.admitted).toBe(false)
		expect(absorbed.state).toEqual(lost.state)
		expect(absorbed.state.invocations).toBe(1)
		expect(absorbed.state.authorityLost).toBe(true)

		// A second authority loss is idempotent too.
		const relost = stepGitHistoryDiscovery(absorbed.state, { kind: "authority_loss" }, ceilings)
		expect(relost.state.authorityLost).toBe(true)
	})
})

// ---------------------------------------------------------------------------
// Q3 — the accounting SCOPE of the storage observation budget
// ---------------------------------------------------------------------------

describe("SDT-06-C2-C1 continuation Q3 — GIT_STORAGE_AGGREGATE_ENTRY_BUDGET is PER DISCOVERY PASS", () => {
	/**
	 * REAL_PRODUCTION_SEAM: `discoverGitStoragePerimeter` reports its own
	 * finite-observation accounting for ONE discovery pass. The budget is
	 * initialized fresh inside that call and shared across every directory the
	 * pass observes — it is NOT a cumulative 20,000-entry allowance for all
	 * re-observations in an operation.
	 */
	it("Q3: one pass reports 20000 as a fresh aggregate budget shared across its directories; independent passes re-arm it", () => {
		const { root } = looseRepo("sdt06c2c1-q3-")
		const infoDir = path.join(root, ".git", "objects", "info")
		fs.mkdirSync(infoDir, { recursive: true })
		for (let index = 0; index < 100; index += 1) {
			fs.writeFileSync(path.join(infoDir, `e-${String(index).padStart(5, "0")}`), "", "utf8")
		}

		const observations = [0, 1, 2].map((pass) => {
			const perimeter = discoverGitStoragePerimeter(root, DEFAULT_GIT_HISTORY_LIMITS.maxDirectoryChars)
			expect(perimeter).toBeDefined()
			return (
				perimeter as {
					observation: { examinedEntries: number; entryCap: number; aggregateBudget: number }
				}
			).observation
		})

		// Per-directory bound stays 1,024; the pass-wide budget is 20,000 every pass.
		for (const observation of observations) {
			expect(observation.entryCap).toBe(1024)
			expect(observation.aggregateBudget).toBe(20000)
			expect(observation.examinedEntries).toBeLessThanOrEqual(observation.aggregateBudget)
		}
		// The pass examined MORE entries than the single large directory holds, so
		// the count is genuinely AGGREGATE across the directories of one pass.
		expect(observations[0].examinedEntries).toBeGreaterThan(100)

		// Independent passes each report the SAME examined count: nothing carries
		// over from a previous pass, so there is no operation-wide cumulative pool.
		expect(observations[1].examinedEntries).toBe(observations[0].examinedEntries)
		expect(observations[2].examinedEntries).toBe(observations[0].examinedEntries)
	})

	it("Q3: an actual operation completes over that storage — repeated re-observations are each independently bounded", async () => {
		const { root, head } = looseRepo("sdt06c2c1-q3-op-")
		const infoDir = path.join(root, ".git", "objects", "info")
		fs.mkdirSync(infoDir, { recursive: true })
		for (let index = 0; index < 100; index += 1) {
			fs.writeFileSync(path.join(infoDir, `e-${String(index).padStart(5, "0")}`), "", "utf8")
		}
		const result = await runGitHistoryInspection(
			{ operationId: "q3-bounded-op", mode: "commit" },
			authorityFor(root),
			DEFAULT_GIT_HISTORY_LIMITS,
		)
		expect(result.status).toBe("complete")
		expect(result.capturedHead).toBe(head)
	})
})
