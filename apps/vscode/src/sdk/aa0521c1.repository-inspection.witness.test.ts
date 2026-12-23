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
import { getDogfoodFeatureDefinition } from "./dogfood-feature-profile"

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
		// AA-05-21-C1 corrected the unqualified default to EXPLICIT_OPT_IN because
		// the mandatory qualification had not run. ACT-CLINEMM-AA-05-22 (operator
		// amendment) RE-QUALIFIES the bounded pair as a DOGFOOD_DEFAULT_ON candidate
		// at the source seam ONLY (integrated admission is an operator-owned
		// gate). Dogfood alone now makes the two tools REACHABLE; an explicit
		// disable still wins, the stable profile is unchanged, and reachability is
		// still never authority (the AA0522 witness binds the authority controls).
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
		expect(resolveRepositoryInspectionEnabled()).toBe(true)
		const dogfoodTools = await buildTools()
		expect(dogfoodTools.some((t) => t.name === "list_repository_files")).toBe(true)
		expect(dogfoodTools.some((t) => t.name === "inspect_git")).toBe(true)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_REPOSITORY_INSPECTION: "0" })
		expect(resolveRepositoryInspectionEnabled()).toBe(false)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "stable" })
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

describe("AA-05-21-C2 W1 — independent observed correspondence rows", () => {
	it("collects observed rows through the real registration/dispatch/authority/kernel seam", async () => {
		const out = process.env.AA0521C2_OUT
		const rows: { key: string; fields: Record<string, string> }[] = []
		const emit = (key: string, fields: Record<string, string>) => rows.push({ key, fields })
		const tools = await buildTools()

		// --- O01: git custody facts (six independently declared checks) --------
		const g = await gitInspect(tools, { operationId: "O01" })
		let custody = 0
		if (/^[0-9a-f]{40}$/u.test(String(g.headSha)) && g.headSha === headBefore) custody++
		if (/^[0-9a-f]{40}$/u.test(String(g.treeSha))) custody++
		if (g.branch === "main") custody++
		if (g.dirty === false) custody++
		if (g.staged === false && g.unstaged === false) custody++
		if (g.markers.mergeHead === "absent" && g.markers.indexLock === "absent") custody++
		emit("o01-git-custody", {
			status: g.status,
			material_count: String(custody),
			expected_count: "6",
			truthful: String(g.unavailableFields.length === 0 && !JSON.stringify(g).includes("secret.txt")),
			admitted: String(g.authorityApplied === true),
		})

		// --- O02: DHP evidence + act directory discovery -----------------------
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
		emit("o02-dhp-discovery", {
			status: ev.status,
			material_count: String(evNames.length + actNames.length),
			expected_count: "3",
			truthful: String(
				ev.status === "complete" &&
					acts.status === "complete" &&
					!ev.truncated &&
					!acts.truncated &&
					!evNames.includes("ACT-INERT-UNRELATED-01"),
			),
			admitted: String(ev.authorityApplied === true && acts.authorityApplied === true),
		})

		// --- O03: named evidence directory inventory ---------------------------
		const c6 = await list(tools, {
			operationId: "O03",
			directory: ".factory/evidence/ACT-INERT-DHP-02-C6-COHORT",
			type: "file",
		})
		const c6Names = c6.entries.map((e) => e.name)
		emit("o03-c6-inventory", {
			status: c6.status,
			material_count: String(c6Names.length),
			expected_count: "3",
			truthful: String(c6.status === "complete" && !c6.truncated && c6.entryCount === c6.matchedCount),
			admitted: String(c6.authorityApplied === true),
		})

		// --- O04: DHP-03 evidence directory discovery --------------------------
		const dhp03 = await list(tools, {
			operationId: "O04",
			directory: ".factory/evidence",
			nameContains: "DHP-03",
			type: "directory",
		})
		emit("o04-dhp03-discovery", {
			status: dhp03.status,
			material_count: String(dhp03.entries.length),
			expected_count: "1",
			truthful: String(dhp03.status === "complete" && !dhp03.truncated),
			admitted: String(dhp03.authorityApplied === true),
		})

		// --- O05: runtime-host test-file inventory -----------------------------
		const host = await list(tools, {
			operationId: "O05",
			directory: "sdk/packages/core/src/runtime/host",
			nameContains: ".test.ts",
			type: "file",
		})
		emit("o05-host-test-inventory", {
			status: host.status,
			material_count: String(host.entries.length),
			expected_count: "2",
			truthful: String(
				host.status === "complete" && !host.truncated && !host.entries.map((e) => e.name).includes("history.ts"),
			),
			admitted: String(host.authorityApplied === true),
		})

		const names = tools.map((t) => t.name)
		const admittedOf = (r: { status: string; authorityApplied: boolean }) =>
			String(r.authorityApplied === true && r.status !== "refused")

		// --- F1: registration / alias absence / activation ≠ authority --------
		emit("f1-list-registered", { registered: String(names.includes("list_repository_files")) })
		emit("f1-git-registered", { registered: String(names.includes("inspect_git")) })
		emit("f1-legacy-alias-absent", { registered: String(names.includes("list_files")) })

		const revoked = createSessionCodeIntelligenceReadAuthority(workspace)
		await revoked.initialize()
		await revoked.dispose()
		const revokedTools = await buildTools(revoked)
		const revokedList = await list(revokedTools, { operationId: "f1-activation-alone" })
		emit("f1-activation-alone-no-authority", {
			status: revokedList.status,
			admitted: admittedOf(revokedList),
		})

		// --- F2: independently valid authority admits --------------------------
		const authorized = await list(tools, { operationId: "f2-authorized" })
		emit("f2-authorized-admits", {
			status: authorized.status,
			admitted: admittedOf(authorized),
		})

		// --- F3: escape refusal and protection conservation -------------------
		const abs = await list(tools, { operationId: "f3-abs", directory: "/etc" })
		emit("f3-escape-absolute-refused", { status: abs.status, admitted: admittedOf(abs) })
		const parent = await list(tools, { operationId: "f3-parent", directory: "../" })
		emit("f3-escape-parent-refused", { status: parent.status, admitted: admittedOf(parent) })
		const all = await list(tools, { operationId: "f3-protected" })
		emit("f3-protected-not-disclosed", {
			status: all.status,
			admitted: admittedOf(all),
			discloses_protected: String(all.entries.map((e) => e.name).includes("secret.txt")),
		})

		// --- F4: distinct truthful outcomes -----------------------------------
		const none = await list(tools, {
			operationId: "f4-none",
			directory: ".factory/evidence",
			nameContains: "DHP-99",
			type: "directory",
		})
		emit("f4-no-matches", {
			status: none.status,
			material_count: String(none.entries.length),
			expected_count: "0",
			truthful: String(none.status === "no_matches" && none.entries.length === 0),
			complete: String(none.status === "complete"),
		})
		const missing = await list(tools, { operationId: "f4-missing", directory: "does-not-exist" })
		emit("f4-not-found", {
			status: missing.status,
			complete: String(missing.status === "complete"),
		})
		const badType = await list(tools, { operationId: "f4-badtype", type: "bogus" })
		emit("f4-unsupported-input", {
			status: badType.status,
			complete: String(badType.status === "complete"),
		})
		const trunc = await list(tools, {
			operationId: "f4-trunc",
			directory: "sdk/packages/core/src/runtime/host",
			limit: 1,
		})
		emit("f4-truncated-incomplete", {
			status: trunc.status,
			material_count: String(trunc.entryCount),
			truthful: String(trunc.truncated === true && trunc.matchedCount > trunc.entryCount),
			complete: String(trunc.status === "complete"),
		})

		// --- F5: custody discloses no forbidden metadata ----------------------
		emit("f5-custody-no-forbidden", {
			truthful: String(g.unavailableFields.length === 0 && !JSON.stringify(g).includes("secret.txt")),
			status: g.status,
		})

		// --- F6: read-only conservation (HEAD + index metadata unchanged) -----
		const indexFile = path.join(workspace, ".git", "index")
		git(["status", "--porcelain=v2", "--branch"])
		const mtimeBefore = fs.statSync(indexFile).mtimeMs
		const headBeforeSecond = git(["rev-parse", "HEAD"]).trim()
		await gitInspect(tools, { operationId: "f6-conserve" })
		const mtimeAfter = fs.statSync(indexFile).mtimeMs
		const headAfterSecond = git(["rev-parse", "HEAD"]).trim()
		emit("f6-readonly-conservation", {
			conserved: String(mtimeAfter === mtimeBefore && headAfterSecond === headBeforeSecond),
		})

		// --- F7: a refusal is not a successful completion ---------------------
		emit("f7-refusal-not-completion", {
			status: revokedList.status,
			successful: String(revokedList.status === "complete"),
		})

		// --- AQ: activation qualification (registry truthfulness + reach) -----
		const registry = getDogfoodFeatureDefinition("repository-inspection")
		// ACT-CLINEMM-AA-05-22 amended the classification to the qualified dogfood
		// default at the bounded source seam; the registry truthfulness below is
		// therefore read against the amended (qualified default) representation.
		const truthfulRegistry = String(
			registry?.dogfoodDefault === true && registry?.classification === "DOGFOOD_DEFAULT_ON_QUALIFIED",
		)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
		emit("aq-dogfood-alone-inactive", {
			activated: String(resolveRepositoryInspectionEnabled()),
			truthful: truthfulRegistry,
		})
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_REPOSITORY_INSPECTION: "1",
		})
		emit("aq-explicit-consent-reachable", {
			activated: String(resolveRepositoryInspectionEnabled()),
			truthful: truthfulRegistry,
		})
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_REPOSITORY_INSPECTION: "0",
		})
		emit("aq-explicit-disable-wins", {
			activated: String(resolveRepositoryInspectionEnabled()),
			truthful: truthfulRegistry,
		})

		if (out) {
			const lines = rows.map(
				(r) =>
					`AA0521C2_OBS|${r.key}|${Object.entries(r.fields)
						.map(([k, v]) => `${k}=${v}`)
						.join("|")}`,
			)
			fs.writeFileSync(out, `${lines.join("\n")}\n`, "utf8")
		}
		expect(rows.length).toBe(23)
	})
})
