/**
 * ACT-CLINEMM-AA-05-21-MODEL-CALLABLE-REPOSITORY-INSPECTION-01
 *
 * W0/W1/W2 — REAL_PRODUCTION_SEAM / SYNTHETIC_INERT witness for the two new
 * model-callable repository inspection tools.
 *
 * Every assertion drives the REAL production composition:
 *   dogfood feature activation -> `createVscodeExtraTools` (registration) ->
 *   the REAL `list_repository_files` / `inspect_git` tools -> the REAL host
 *   adapter (`createVscodeRepositoryInspectionHost`) -> the REAL incumbent read
 *   authority (`.clineignore` via ClineIgnoreController).
 *
 * The ONLY fixture is an inert temp repository under os.tmpdir(); never the
 * operator's workspace, credentials or packaging checkout. NOT LIVE.
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveRepositoryInspectionEnabled,
} from "./dogfood-feature-activation"

import type { InspectGitResult, ListRepositoryFilesResult } from "./repository-inspection"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "aa0521-witness", iteration: 1, ...overrides } as AgentToolContext
}

/** Independently declared expectations — defined BEFORE any observation. */
const EXPECTED_DHP_EVIDENCE = ["ACT-INERT-DHP-02-C6-COHORT", "ACT-INERT-DHP-03-05"]
const EXPECTED_DHP_ACTS = ["ACT-INERT-DHP-03-05"]
const EXPECTED_C6_FILES = ["README.md", "SHA256SUMS", "qualification.json"]
const EXPECTED_HOST_TESTS = ["local-runtime-host.fixture.test.ts", "runtime-host-support.fixture.test.ts"]

let workspace: string
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>
let headBefore: string
let indexMtimeBefore: number

const git = (args: string[]) =>
	execFileSync("git", ["-c", "commit.gpgsign=false", "-c", `core.hooksPath=${join_nohooks(workspace)}`, ...args], {
		cwd: workspace,
		encoding: "utf8",
	})

function join_nohooks(root: string): string {
	return path.join(root, "no-hooks")
}

beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "aa0521-witness-")))
	const files: Record<string, string> = {
		"package.json": '{ "name": "aa0521-inert-fixture", "private": true }\n',
		".gitignore": "",
		"secret.txt": "inert-secret-placeholder\n",
		".clineignore": "secret.txt\n",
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
		const abs = path.join(workspace, rel)
		fs.mkdirSync(path.dirname(abs), { recursive: true })
		fs.writeFileSync(abs, body, "utf8")
	}
	// An inert, disposable git repository rooted AT the authorized workspace.
	git(["init", "-q", "-b", "main"])
	git(["add", "-A"])
	git(["-c", "user.email=inert@example.invalid", "-c", "user.name=inert", "commit", "-q", "-m", "inert"])
	headBefore = git(["rev-parse", "HEAD"]).trim()
	indexMtimeBefore = fs.statSync(path.join(workspace, ".git", "index")).mtimeMs

	authority = createSessionCodeIntelligenceReadAuthority(workspace)
	await authority.initialize()
	// ACT-CLINEMM-AA-05-21-C1: the capability is EXPLICIT_OPT_IN (an unqualified
	// default activation was the AA-05-21 defect). The two tools become
	// REACHABLE only through the SEPARATE operator consent
	// `CLINEMM_REPOSITORY_INSPECTION`; the dogfood profile alone confers nothing.
	applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_REPOSITORY_INSPECTION: "1" })
})

afterEach(async () => {
	resetDogfoodFeatureActivationProfile()
	await authority.dispose().catch(() => undefined)
	fs.rmSync(workspace, { recursive: true, force: true })
})

function buildHost(auth = authority) {
	return createVscodeRepositoryInspectionHost({
		authority: auth,
		workspaceRoot: workspace,
		resolveActiveOwner: () => ({ sessionId: "inert-session", taskId: "inert-task" }),
		resolveWorkspaceTrust: () => true,
	})
}

async function buildTools(auth = authority): Promise<AgentTool[]> {
	return createVscodeExtraTools(mcpHubStub, {
		cwd: workspace,
		resolveWorkspaceTrust: () => true,
		repositoryInspectionHost: buildHost(auth),
	})
}

function findTool(tools: AgentTool[], name: string): AgentTool {
	const tool = tools.find((candidate) => candidate.name === name)
	expect(tool, `registered tool ${name}`).toBeDefined()
	return tool as AgentTool
}

async function list(tools: AgentTool[], input: Record<string, unknown>): Promise<ListRepositoryFilesResult> {
	const tool = findTool(tools, "list_repository_files")
	return (await tool.execute(input, context())) as ListRepositoryFilesResult
}

async function gitInspect(tools: AgentTool[], input: Record<string, unknown>): Promise<InspectGitResult> {
	const tool = findTool(tools, "inspect_git")
	return (await tool.execute(input, context())) as InspectGitResult
}

describe("AA-05-21 W1 — registration through the ordinary production tool projection", () => {
	it("GREEN: list_repository_files and inspect_git are registered and callable; the legacy list_files name is NOT registered", async () => {
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(true)
		expect(tools.some((t) => t.name === "inspect_git")).toBe(true)
		// The legacy collision is preserved: no model-facing `list_files` tool.
		expect(tools.some((t) => t.name === "list_files")).toBe(false)
		const listTool = findTool(tools, "list_repository_files")
		expect(typeof listTool.description).toBe("string")
		expect(listTool.description.length).toBeGreaterThan(0)
		expect(listTool.inputSchema).toBeDefined()
	})

	it("RED / NECESSITY (ablation): with the registry bit OFF the two tools are ABSENT from the production tool set", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "stable" })
		const tools = await buildTools()
		expect(tools.some((t) => t.name === "list_repository_files")).toBe(false)
		expect(tools.some((t) => t.name === "inspect_git")).toBe(false)
	})

	it("ACTIVATION QUALIFICATION INVARIANT: the dogfood profile ALONE does not enable the unqualified capability; only the separate operator consent does", async () => {
		// The AA-05-21 defect: DOGFOOD_DEFAULT_ON_QUALIFIED + dogfoodDefault true
		// made the two tools reachable in dogfood with NO qualification receipt.
		// AA-05-21-C1 corrects it to EXPLICIT_OPT_IN; the profile label must not
		// act as a receipt.
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
		const withoutConsent = await buildTools()
		expect(withoutConsent.some((t) => t.name === "list_repository_files")).toBe(false)
		expect(withoutConsent.some((t) => t.name === "inspect_git")).toBe(false)
		// The separate operator consent makes them REACHABLE (never authoritative).
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_REPOSITORY_INSPECTION: "1" })
		expect(resolveRepositoryInspectionEnabled()).toBe(true)
		// An explicit disable wins in dogfood too.
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_REPOSITORY_INSPECTION: "0" })
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
	})
})

describe("AA-05-21 W2 — O01..O05 material checks on the real seam", () => {
	it("O01 CUSTODY: inspect_git reports the inert repo's exact finite facts (6 checks) and discloses nothing unauthorized", async () => {
		const tools = await buildTools()
		const r = await gitInspect(tools, { operationId: "O01" })
		expect(r.status).toBe("complete")
		expect(r.authorityApplied).toBe(true)
		let checks = 0
		if (/^[0-9a-f]{40}$/u.test(String(r.headSha)) && r.headSha === headBefore) checks++
		if (/^[0-9a-f]{40}$/u.test(String(r.treeSha))) checks++
		if (r.branch === "main") checks++
		if (r.dirty === false) checks++
		if (r.staged === false && r.unstaged === false) checks++
		if (r.markers.mergeHead === "absent" && r.markers.indexLock === "absent") checks++
		expect(checks).toBe(6)
		// Stash/worktree are COUNTS only; no secret/remote/credential is exposed.
		expect(r.stashCount).toBe(0)
		expect(typeof r.worktreeCount).toBe("number")
		expect(JSON.stringify(r)).not.toContain("secret.txt")
	})

	it("O02 DHP discovery: evidence + act DHP directories discovered; unrelated excluded (3 checks)", async () => {
		const tools = await buildTools()
		const ev = await list(tools, {
			operationId: "O02-ev",
			directory: ".factory/evidence",
			nameContains: "DHP",
			type: "directory",
		})
		const acts = await list(tools, {
			operationId: "O02-acts",
			directory: ".factory/acts",
			nameContains: "DHP",
			type: "directory",
		})
		const evNames = ev.entries.map((e) => e.name)
		const actNames = acts.entries.map((e) => e.name)
		expect(evNames).toEqual(EXPECTED_DHP_EVIDENCE)
		expect(actNames).toEqual(EXPECTED_DHP_ACTS)
		expect(evNames).not.toContain("ACT-INERT-UNRELATED-01")
		let checks = 0
		if (evNames.length === 2) checks++
		if (actNames.length === 1) checks++
		if (!evNames.includes("ACT-INERT-UNRELATED-01")) checks++
		expect(checks).toBe(3)
	})

	it("O03 C6 inventory: the named evidence directory's file set is complete and stable-sorted (3 checks)", async () => {
		const tools = await buildTools()
		const r = await list(tools, {
			operationId: "O03",
			directory: ".factory/evidence/ACT-INERT-DHP-02-C6-COHORT",
			type: "file",
		})
		const names = r.entries.map((e) => e.name)
		expect(names).toEqual(EXPECTED_C6_FILES)
		expect(r.status).toBe("complete")
		expect(r.truncated).toBe(false)
		expect(names.length).toBeLessThanOrEqual(40)
	})

	it("O04 DHP-03 discovery: DHP-03 dirs are the expected subset (1 check)", async () => {
		const tools = await buildTools()
		const r = await list(tools, {
			operationId: "O04",
			directory: ".factory/evidence",
			nameContains: "DHP-03",
			type: "directory",
		})
		expect(r.entries.map((e) => e.name)).toEqual(["ACT-INERT-DHP-03-05"])
	})

	it("O05 runtime-host test inventory: .test.ts files complete, non-test excluded (2 checks)", async () => {
		const tools = await buildTools()
		const r = await list(tools, {
			operationId: "O05",
			directory: "sdk/packages/core/src/runtime/host",
			nameContains: ".test.ts",
			type: "file",
		})
		const names = r.entries.map((e) => e.name)
		expect(names).toEqual(EXPECTED_HOST_TESTS)
		expect(names).not.toContain("history.ts")
		expect(names.length).toBeLessThanOrEqual(60)
	})
})

describe("AA-05-21 W1/W2 — negative controls, protection conservation and read-only noninterference", () => {
	it("PROTECTED PATH: a .clineignore-protected entry is excluded from enumeration and never disclosed", async () => {
		const tools = await buildTools()
		const r = await list(tools, { operationId: "neg-protected" })
		expect(r.entries.map((e) => e.name)).not.toContain("secret.txt")
		expect(r.filteredProtectedCount).toBeGreaterThanOrEqual(1)
	})

	it("OUT OF SCOPE: absolute or '..' targets are refused without traversal", async () => {
		const tools = await buildTools()
		const abs = await list(tools, { operationId: "neg-abs", directory: "/etc" })
		expect(abs.status).toBe("refused")
		expect(abs.reason).toBe("out_of_scope")
		const parent = await list(tools, { operationId: "neg-parent", directory: "../" })
		expect(parent.status).toBe("refused")
		expect(parent.reason).toBe("out_of_scope")
	})

	it("DISTINGUISHED OUTCOMES: no_matches, not_found, unsupported_input and truncation are each truthful", async () => {
		const tools = await buildTools()
		const none = await list(tools, {
			operationId: "neg-none",
			directory: ".factory/evidence",
			nameContains: "DHP-99",
			type: "directory",
		})
		expect(none.status).toBe("no_matches")
		expect(none.entries).toEqual([])
		const missing = await list(tools, { operationId: "neg-missing", directory: "does-not-exist" })
		expect(missing.status).toBe("not_found")
		const unsupported = await list(tools, { operationId: "neg-badtype", type: "bogus" })
		expect(unsupported.status).toBe("unsupported_input")
		const truncated = await list(tools, {
			operationId: "neg-trunc",
			directory: "sdk/packages/core/src/runtime/host",
			limit: 1,
		})
		expect(truncated.status).toBe("truncated")
		expect(truncated.truncated).toBe(true)
		expect(truncated.entryCount).toBe(1)
		expect(truncated.matchedCount).toBeGreaterThan(1)
	})

	it("REVOKED AUTHORITY: after authority revocation the tools refuse (authority_unbound), fail-closed", async () => {
		const revokedAuthority = createSessionCodeIntelligenceReadAuthority(workspace)
		await revokedAuthority.initialize()
		await revokedAuthority.dispose()
		const tools = await buildTools(revokedAuthority)
		const l = await list(tools, { operationId: "neg-revoked-list" })
		expect(l.status).toBe("refused")
		expect(l.reason).toBe("authority_unbound")
		const g = await gitInspect(tools, { operationId: "neg-revoked-git" })
		expect(g.status).toBe("refused")
		expect(g.reason).toBe("authority_unbound")
	})

	it("READ-ONLY NONINTERFERENCE: inspect_git leaves repository state and index metadata unchanged", async () => {
		const tools = await buildTools()
		const indexFile = path.join(workspace, ".git", "index")
		// Capture the baseline status BEFORE measuring the index mtime, because a
		// plain `git status` (this harness's own call, without GIT_OPTIONAL_LOCKS=0)
		// is exactly the operation that may refresh the index. Any mtime movement
		// after this point is attributable to inspect_git alone.
		const beforeStatus = git(["status", "--porcelain=v2", "--branch"])
		const beforeIndexMtime = fs.statSync(indexFile).mtimeMs
		await gitInspect(tools, { operationId: "noninterference" })
		// Measure index metadata immediately after inspect_git, before any
		// further harness git call.
		const afterIndexMtime = fs.statSync(indexFile).mtimeMs
		const afterHead = git(["rev-parse", "HEAD"]).trim()
		expect(afterHead).toBe(headBefore)
		expect(afterIndexMtime).toBe(beforeIndexMtime)
		expect(git(["status", "--porcelain=v2", "--branch"])).toBe(beforeStatus)
	})
})
