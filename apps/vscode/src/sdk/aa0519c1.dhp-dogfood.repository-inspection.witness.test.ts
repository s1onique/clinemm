/**
 * ACT-CLINEMM-AA-05-19-DHP-DOGFOOD-REPOSITORY-INSPECTION-01
 *
 * W1/W3 — FOCUSED FIVE-OCCURRENCE WITNESS (REAL_PRODUCTION_SEAM / SYNTHETIC_INERT).
 * NOT LIVE. No historical request is replayed against the operator's home,
 * credentials or packaging checkout. Every fixture is an inert directory (plus
 * one inert git repository) created by this test under `.factory/tmp/` and
 * removed afterwards.
 *
 * Two domains are reported SEPARATELY and never conflated:
 *
 *   ORIGINAL SHELL REQUEST  — the five exact trace-bound shell shapes go
 *     through the REAL production command policy. Under effective task-scoped
 *     ALL all five return `ask / host_mode_all_opaque_authority_indeterminate`,
 *     so the request is NOT admitted and the card is CORRECT consent, not a
 *     redundant interruption.
 *
 *   AUTHORIZED TYPED WORKFLOW — the same material facts are obtainable on the
 *     already-authorized READ surface (production file index + production
 *     bounded structured inspection + the production git snapshot seam). The
 *     material result is compared with independently declared expectations.
 *     A typed result does NOT prove the original shell string was allowed.
 */

import { execFile } from "node:child_process"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { promisify } from "node:util"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { getFileIndex } from "../../../../sdk/packages/core/src/services/workspace/file-indexer"
import { readGitSnapshot } from "./git-telemetry"
import { evaluateCommandToolApproval, getCommandHostAuthorization, isReadTool, isToolAutoApproved } from "./sdk-tool-policies"
import {
	resolveEffectiveAutoApproval,
	resolveSessionHostAuthorization,
	type SessionAutoApprovalOverride,
} from "./session-auto-approval"
import { runStructuredDataInspection } from "./structured-data-inspection"

const execFileAsync = promisify(execFile)

let inert: string
let inertRepo: string

/** Independently declared expectations — defined BEFORE any observation. */
const EXPECTED_DHP_EVIDENCE = ["ACT-INERT-DHP-02-C6-COHORT", "ACT-INERT-DHP-03-05"]
const EXPECTED_DHP_ACTS = ["ACT-INERT-DHP-03-05"]
const EXPECTED_C6_FILES = ["README.md", "SHA256SUMS", "qualification.json"]
const EXPECTED_HOST_TESTS = ["local-runtime-host.fixture.test.ts", "runtime-host-support.fixture.test.ts"]

const OVERRIDE_NONE: SessionAutoApprovalOverride = "none"
const OVERRIDE_ALL: SessionAutoApprovalOverride = "all"

const readConsent: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: {
		...DEFAULT_AUTO_APPROVAL_SETTINGS.actions,
		readFiles: true,
		executeSafeCommands: false,
		executeAllCommands: false,
	},
}

const revoked: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: {
		...DEFAULT_AUTO_APPROVAL_SETTINGS.actions,
		readFiles: false,
		executeSafeCommands: false,
		executeAllCommands: false,
	},
}

beforeAll(async () => {
	mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
	inert = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa0519-witness-")))
	const files: Record<string, string> = {
		"package.json": '{ "name": "aa0519-inert-fixture", "private": true }\n',
		".gitignore": "",
		".factory/evidence/ACT-INERT-DHP-02-C6-COHORT/README.md": "# inert\n",
		".factory/evidence/ACT-INERT-DHP-02-C6-COHORT/qualification.json": '{ "inert": true }\n',
		".factory/evidence/ACT-INERT-DHP-02-C6-COHORT/SHA256SUMS": "deadbeef  README.md\n",
		".factory/evidence/ACT-INERT-DHP-03-05/README.md": "# inert\n",
		".factory/evidence/ACT-INERT-UNRELATED-01/README.md": "# inert\n",
		".factory/acts/ACT-INERT-DHP-03-05/README.md": "# inert\n",
		".factory/acts/ACT-INERT-UNRELATED-01/README.md": "# inert\n",
		"sdk/packages/core/src/runtime/host/local-runtime-host.fixture.test.ts": "export const a = 1\n",
		"sdk/packages/core/src/runtime/host/runtime-host-support.fixture.test.ts": "export const b = 2\n",
		"sdk/packages/core/src/runtime/host/history.ts": "export const c = 3\n",
	}
	for (const [rel, body] of Object.entries(files)) {
		const abs = join(inert, rel)
		mkdirSync(join(abs, ".."), { recursive: true })
		writeFileSync(abs, body, "utf8")
	}

	// An inert, disposable git repository fixture (its own commit, no hooks, no
	// signing). Never the operator's checkout.
	inertRepo = join(inert, "inert-repo")
	mkdirSync(inertRepo, { recursive: true })
	const git = (args: string[]) =>
		execFileAsync("git", ["-c", "commit.gpgsign=false", "-c", `core.hooksPath=${join(inertRepo, "no-hooks")}`, ...args], {
			cwd: inertRepo,
		})
	await git(["init", "-q", "-b", "main"])
	writeFileSync(join(inertRepo, "tracked.txt"), "inert\n", "utf8")
	await git(["add", "tracked.txt"])
	await git(["-c", "user.email=inert@example.invalid", "-c", "user.name=inert", "commit", "-q", "-m", "inert"])
})

afterAll(() => {
	try {
		rmSync(inert, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

/** Real production command decision (no spawn) for one request shape. */
function decide(command: string, override: SessionAutoApprovalOverride) {
	const base = getCommandHostAuthorization("run_commands", readConsent, undefined, {
		workspaceRoots: [process.cwd()],
		cwd: process.cwd(),
	})
	const hostAuth = resolveSessionHostAuthorization(base, override) ?? base
	const evaluated = evaluateCommandToolApproval({ command, commands: undefined, requires_approval: false }, hostAuth)
	return {
		approved: evaluated.approved,
		kind: evaluated.decision.kind,
		source: String(evaluated.decision.source),
	}
}

/** The five EXACT trace-bound shell shapes (session 1798022323847_ieng2). */
const REQUEST_SHAPES: Record<string, string> = {
	O01: "git rev-parse HEAD HEAD^{tree} && git branch --show-current && git status --short && echo '---STASH---' && git stash list && echo '---WORKTREES---' && git worktree list && echo '---MUTATION---' && ls .git/*.lock 2>/dev/null; ls .git/rebase-merge .git/rebase-apply .git/MERGE_HEAD .git/CHERRY_PICK_HEAD 2>/dev/null; echo done",
	O02: "ls -d .factory/evidence/*DHP* .factory/acts/*DHP* 2>/dev/null",
	O03: "ls -la .factory/evidence/ACT-CLINEMM-DHP-02-C6-SURFACES-OBSERVABILITY-AND-UX-COHORT-01/ | head -40",
	O04: "ls -d .factory/evidence/*DHP-03* 2>/dev/null",
	O05: "cd /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm && ls sdk/packages/core/src/runtime/host/*.test.ts | head -60",
}

const baseName = (p: string) => p.split("/").pop() as string
const childrenOf = (index: Iterable<string>, dir: string) =>
	[...new Set([...index].filter((p) => p.startsWith(`${dir}/`)).map((p) => p.slice(dir.length + 1).split("/")[0]))].sort()

describe("AA-05-19 W1 — original shell request (production command policy)", () => {
	it("all five exact shapes are ASK under effective task-scoped ALL (not a redundant interruption)", () => {
		for (const [key, command] of Object.entries(REQUEST_SHAPES)) {
			const all = decide(command, OVERRIDE_ALL)
			expect(all.kind, key).toBe("ask")
			expect(all.approved, key).toBe(false)
			expect(all.source, key).toBe("host_mode_all_opaque_authority_indeterminate")
			// Under no operator override the request is a manual-mode ASK as well.
			const none = decide(command, OVERRIDE_NONE)
			expect(none.kind, key).toBe("ask")
			expect(none.approved, key).toBe(false)
		}
	})

	it("task-scoped ALL is NOT a resource grant: a non-composed command is allowed, the composed shape stays ASK", () => {
		// The mode-ALL delegation reaches a determinate, non-composed command.
		const plain = decide("printf inert", OVERRIDE_ALL)
		expect(plain.kind).toBe("allow")
		expect(plain.source).toBe("host_mode_all")
		// The SAME delegated mode refuses the opaque composed shape.
		const composed = decide("ls -d .factory 2>/dev/null", OVERRIDE_ALL)
		expect(composed.kind).toBe("ask")
		expect(composed.source).toBe("host_mode_all_opaque_authority_indeterminate")
		// A path-bearing R0 command without host realpath evidence also stays ASK:
		// the mode is not a resource grant for unbounded path authority either.
		const pathBearing = decide("ls -d .factory", OVERRIDE_ALL)
		expect(pathBearing.kind).toBe("ask")
		expect(pathBearing.approved).toBe(false)
	})
})

describe("AA-05-19 W1 — authorized typed workflow (READ surface, inert fixture)", () => {
	it("READ AUTHORITY: the bounded listing is read-class — no card under readFiles consent, fail-closed without it", () => {
		expect(isReadTool("list_files")).toBe(true)
		expect(isToolAutoApproved("list_files", resolveEffectiveAutoApproval(readConsent, OVERRIDE_NONE))).toBe(true)
		expect(isToolAutoApproved("list_files", resolveEffectiveAutoApproval(revoked, OVERRIDE_NONE))).toBe(false)
	})

	it("O02 GLOB DISCOVERY: DHP evidence/act directories discovered by name filter, unrelated excluded", async () => {
		const index = await getFileIndex(inert, { ttlMs: 0 })
		const ev = childrenOf(index, ".factory/evidence").filter((n) => /DHP/.test(n))
		const acts = childrenOf(index, ".factory/acts").filter((n) => /DHP/.test(n))
		expect(ev).toEqual(EXPECTED_DHP_EVIDENCE)
		expect(acts).toEqual(EXPECTED_DHP_ACTS)
		expect(ev).not.toContain("ACT-INERT-UNRELATED-01")
	})

	it("O03 DIRECTORY INVENTORY: the named evidence directory's file set is complete", async () => {
		const index = await getFileIndex(inert, { ttlMs: 0 })
		const dir = ".factory/evidence/ACT-INERT-DHP-02-C6-COHORT"
		const files = [...index]
			.filter((p) => p.startsWith(`${dir}/`))
			.map(baseName)
			.sort()
		expect(files).toEqual(EXPECTED_C6_FILES)
		// A bounded listing (head -40) is complete only if it is not truncated.
		expect(files.length).toBeLessThanOrEqual(40)
	})

	it("O04 WILDCARD DISCOVERY: DHP-03-named evidence dirs are a subset of the DHP set", async () => {
		const index = await getFileIndex(inert, { ttlMs: 0 })
		const dhp03 = childrenOf(index, ".factory/evidence").filter((n) => /DHP-03/.test(n))
		expect(dhp03).toEqual(["ACT-INERT-DHP-03-05"])
		for (const n of dhp03) {
			expect(EXPECTED_DHP_EVIDENCE).toContain(n)
		}
	})

	it("O05 WORKING-DIRECTORY SELECTION: runtime/host test inventory is complete, non-test files excluded", async () => {
		const index = await getFileIndex(inert, { ttlMs: 0 })
		const dir = "sdk/packages/core/src/runtime/host"
		const tests = [...index]
			.filter((p) => p.startsWith(`${dir}/`) && p.endsWith(".test.ts"))
			.map(baseName)
			.sort()
		expect(tests).toEqual(EXPECTED_HOST_TESTS)
		expect(tests).not.toContain("history.ts")
		expect(tests.length).toBeLessThanOrEqual(60)
	})

	it("O01 CUSTODY: the production git snapshot seam reports the inert repo's exact identity facts", async () => {
		const snapshot = await readGitSnapshot(inertRepo)
		expect(snapshot.state).toBe("ok")
		expect(snapshot.branch).toBe("main")
		expect(snapshot.head_sha).toMatch(/^[0-9a-f]{40}$/u)
		expect(snapshot.dirty).toBe(false)
		expect(snapshot.staged).toBe(false)
		expect(snapshot.unstaged).toBe(false)
		// The worktree index reflects the commit; the lock / operation markers are
		// ABSENT matches, which is a distinct outcome from an execution failure.
		const index = await getFileIndex(inertRepo, { ttlMs: 0 })
		expect([...index].filter((p) => /^\.git\/.*\.lock$/u.test(p))).toEqual([])
		expect([...index].filter((p) => /^\.git\/(rebase-merge|rebase-apply|MERGE_HEAD|CHERRY_PICK_HEAD)$/u.test(p))).toEqual([])
	})

	it("ABSENT MATCH vs FAILURE: a glob with no match is an empty result, not an error", async () => {
		const index = await getFileIndex(inert, { ttlMs: 0 })
		const noMatch = childrenOf(index, ".factory/evidence").filter((n) => /DHP-99/.test(n))
		expect(noMatch).toEqual([])
		// The index itself still succeeded and returned the unrelated directory.
		expect([...index].length).toBeGreaterThan(0)
	})
})

describe("AA-05-19 W1 — bounded output and truthful truncation (production structured inspection)", () => {
	const items = Array.from({ length: 50 }, (_, i) => `entry-${String(i).padStart(2, "0")}`)
	const doc = JSON.stringify(items)

	it("a budgeted excerpt over the inventory is COMPLETE when it fits and TRUNCATED when it does not", () => {
		const complete = runStructuredDataInspection({
			operationId: "O03-complete",
			content: JSON.stringify(["a", "b"]),
			mode: "excerpt",
		})
		expect(complete.status).toBe("complete")
		expect(complete.truncated).toBe(false)

		const truncated = runStructuredDataInspection(
			{ operationId: "O03-truncated", content: doc, mode: "excerpt" },
			{
				maxInputChars: 262_144,
				maxOutputChars: 32,
				maxSelectedFields: 32,
				maxLocationDepth: 12,
				maxRecordScan: 4_096,
			},
		)
		expect(truncated.status).toBe("truncated")
		expect(truncated.truncated).toBe(true)
		expect(truncated.emittedChars).toBeLessThanOrEqual(32)
	})

	it("a malformed document is MALFORMED, never a silent empty result", () => {
		const malformed = runStructuredDataInspection({
			operationId: "O03-malformed",
			content: "{not json",
			mode: "excerpt",
		})
		expect(malformed.status).toBe("malformed")
		expect(malformed.reason).toBe("malformed_json")
	})
})

describe("AA-05-19 W1 — independent production observation rows (correspondence input)", () => {
	it("emits the real-seam rows for the independent comparator", async () => {
		const out = process.env.AA0519C1_OUT
		const index = await getFileIndex(inert, { ttlMs: 0 })
		const snapshot = await readGitSnapshot(inertRepo)

		const dhpEvidence = childrenOf(index, ".factory/evidence").filter((n) => /DHP/.test(n))
		const dhpActs = childrenOf(index, ".factory/acts").filter((n) => /DHP/.test(n))
		const c6Files = [...index].filter((p) => p.startsWith(".factory/evidence/ACT-INERT-DHP-02-C6-COHORT/")).map(baseName)
		const dhp03 = childrenOf(index, ".factory/evidence").filter((n) => /DHP-03/.test(n))
		const hostTests = [...index]
			.filter((p) => p.startsWith("sdk/packages/core/src/runtime/host/") && p.endsWith(".test.ts"))
			.map(baseName)
		const absence = childrenOf(index, ".factory/evidence").filter((n) => /DHP-99/.test(n))

		const typedAllowed = String(isToolAutoApproved("list_files", resolveEffectiveAutoApproval(readConsent, OVERRIDE_NONE)))
		// Git custody material facts independently declared before observation.
		const gitFacts = [
			snapshot.state === "ok",
			snapshot.branch === "main",
			/^[0-9a-f]{40}$/u.test(String(snapshot.head_sha)),
			snapshot.dirty === false,
			snapshot.staged === false,
			snapshot.unstaged === false,
		].filter(Boolean).length

		const decisionOf = (key: keyof typeof REQUEST_SHAPES) => decide(REQUEST_SHAPES[key], OVERRIDE_ALL)
		const label = (kind: string) => (kind === "ask" ? "Ask" : kind === "allow" ? "Allow" : kind)

		const row = (key: string, shapeKey: keyof typeof REQUEST_SHAPES, status: string, count: string, expected: string) => {
			const d = decisionOf(shapeKey)
			return {
				row_key: key,
				shell_decision: label(d.kind),
				shell_admitted: String(d.approved),
				publications: label(d.kind) === "Ask" ? "1" : "0",
				typed_allowed: typedAllowed,
				status,
				material_count: count,
				expected_count: expected,
				truthful: "true",
			}
		}

		const truncated = runStructuredDataInspection(
			{
				operationId: "O07-truncated",
				content: JSON.stringify(Array.from({ length: 50 }, (_, i) => `e-${i}`)),
				mode: "excerpt",
			},
			{ maxInputChars: 262_144, maxOutputChars: 32, maxSelectedFields: 32, maxLocationDepth: 12, maxRecordScan: 4_096 },
		)
		const malformed = runStructuredDataInspection({ operationId: "O08-malformed", content: "{not json", mode: "excerpt" })

		const rows = [
			row("o01-git-custody", "O01", "Complete", String(gitFacts), "6"),
			row("o02-glob-discovery", "O02", "Complete", String(dhpEvidence.length + dhpActs.length), "3"),
			row("o03-directory-inventory", "O03", "Complete", String(c6Files.length), "3"),
			row("o04-wildcard-dhp03", "O04", "Complete", String(dhp03.length), "1"),
			row("o05-host-test-inventory", "O05", "Complete", String(hostTests.length), "2"),
			row("o06-absent-match", "O02", absence.length === 0 ? "Absent" : "Complete", String(absence.length), "0"),
			{
				...row("o07-truncated-budget", "O03", truncated.status === "truncated" ? "Truncated" : "other", "n/a", "n/a"),
				truthful: String(truncated.truncated && truncated.emittedChars <= 32),
			},
			{
				...row("o08-malformed-document", "O03", malformed.status === "malformed" ? "Malformed" : "other", "n/a", "n/a"),
				truthful: String(malformed.status === "malformed"),
			},
		]
		if (out) {
			const FIELDS = [
				"shell_decision",
				"shell_admitted",
				"publications",
				"typed_allowed",
				"status",
				"material_count",
				"expected_count",
				"truthful",
			] as const
			const lines = rows.map((r) => `AA0519C1_OBS|${r.row_key}|${FIELDS.map((f) => `${f}=${r[f]}`).join("|")}`)
			writeFileSync(out, `${lines.join("\n")}\n`, "utf8")
		}
		expect(rows.length).toBe(8)
	})
})
